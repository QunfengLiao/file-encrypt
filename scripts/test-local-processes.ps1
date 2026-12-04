$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/local-common.ps1"

function Assert-ProcessTest([bool]$Condition, [string]$Message) {
    if (!$Condition) { throw $Message }
}

# Isolate all fixture writes from the real service manifest; no services are started or stopped.
$fixtureRoot = Join-Path $LocalRoot ('process-test-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $fixtureRoot | Out-Null
$ManifestPath = Join-Path $fixtureRoot 'processes.json'
$self = Get-Process -Id $PID
$live = [pscustomobject]@{ name='test-live'; pid=$PID; startTicks=$self.StartTime.ToUniversalTime().Ticks }
$stale = [pscustomobject]@{ name='test-stale'; pid=$PID; startTicks=($live.startTicks - 1) }

try {
    Assert-ProcessTest (@(Get-ManagedProcesses).Count -eq 0) 'A missing manifest must return no records.'

    Write-Utf8File $ManifestPath '[]'
    Assert-ProcessTest (@(Get-ManagedProcesses).Count -eq 0) 'An empty JSON array must return no records.'

    Write-Utf8File $ManifestPath (ConvertTo-Json -InputObject @($live))
    $records = @(Get-ManagedProcesses)
    Assert-ProcessTest ($records.Count -eq 1 -and $records[0] -isnot [array]) 'A singleton array must emit one scalar record.'
    Assert-ProcessTest (Test-ManagedProcess $records[0]) 'The current process must match its saved start time.'

    Write-Utf8File $ManifestPath (ConvertTo-Json -InputObject @($live, $stale))
    $records = @(Get-ManagedProcesses)
    Assert-ProcessTest ($records.Count -eq 2) 'Multiple JSON records must be enumerated individually.'
    $matched = @($records | Where-Object { $_.name -eq 'test-live' })
    Assert-ProcessTest ($matched.Count -eq 1 -and $matched[0].startTicks -isnot [array]) 'Filtering must yield a scalar start time.'
    Assert-ProcessTest (Test-ManagedProcess $matched[0]) 'The live process must still match after filtering.'
    Assert-ProcessTest (!(Test-ManagedProcess ($records | Where-Object { $_.name -eq 'test-stale' }))) 'A reused PID with a different start time must not match.'

    # A nonexistent executable makes accidental process creation fail the test.
    $beforeReuse = Get-Content -LiteralPath $ManifestPath -Raw
    Start-ManagedProcess -Name 'test-live' -Executable (Join-Path $fixtureRoot 'must-not-start.exe') `
        -Arguments @('must-not-start') -WorkingDirectory $fixtureRoot
    Assert-ProcessTest ((Get-Content -LiteralPath $ManifestPath -Raw) -eq $beforeReuse) 'Reusing a live process must not rewrite its manifest.'

    Write-Utf8File $ManifestPath (ConvertTo-Json -InputObject $live)
    $records = @(Get-ManagedProcesses)
    Assert-ProcessTest ($records.Count -eq 1 -and (Test-ManagedProcess $records[0])) 'A legacy single-object manifest must remain supported.'
    Write-Output "PASS: process manifest parsing, PID/start-time matching and reuse (PowerShell $($PSVersionTable.PSVersion))."
} finally {
    # Delete only the known test file and then its empty directory; never recurse into .local.
    if (Test-Path -LiteralPath $ManifestPath) { Remove-Item -LiteralPath $ManifestPath }
    Remove-Item -LiteralPath $fixtureRoot
}
