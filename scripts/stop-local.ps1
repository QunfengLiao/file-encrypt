. "$PSScriptRoot/local-common.ps1"
$records = @(Get-ManagedProcesses)
foreach ($name in @('desktop','vite','server','privacy-cloud','broker','namesrv','redis','mysql')) {
    $record = $records | Where-Object { $_.name -eq $name }
    if (!$record -or !(Test-ManagedProcess $record)) { continue }
    if ($name -eq 'mysql') {
        $tools = Get-Content -LiteralPath (Join-Path $LocalRoot 'tools.json') -Raw | ConvertFrom-Json
        & (Join-Path (Split-Path -Parent $tools.mysqld) 'mysqladmin.exe') "--defaults-extra-file=$(Join-Path $LocalRoot 'mysql-client.ini')" shutdown
        if ($LASTEXITCODE -ne 0) { throw 'MySQL shutdown failed.' }
    } else {
        $children = @(Get-CimInstance Win32_Process -Filter "ParentProcessId=$($record.pid)" -ErrorAction SilentlyContinue)
        Stop-Process -Id $record.pid -ErrorAction SilentlyContinue
        foreach ($child in $children) {
            if ($child.CreationDate.ToUniversalTime().Ticks -ge [long]$record.startTicks) {
                Stop-Process -Id $child.ProcessId -ErrorAction SilentlyContinue
            }
        }
    }
    Write-Host "$name stopped."
}
Write-Utf8File $ManifestPath '[]'
