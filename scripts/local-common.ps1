$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot
$LocalRoot = Join-Path $RepoRoot '.local'
$ManifestPath = Join-Path $LocalRoot 'processes.json'
New-Item -ItemType Directory -Path $LocalRoot,(Join-Path $LocalRoot 'logs') -Force | Out-Null
$Utf8 = New-Object System.Text.UTF8Encoding($false)

function Write-Utf8File([string]$Path, [string]$Content) {
    [IO.File]::WriteAllText($Path, $Content, $Utf8)
}

function Get-ManagedProcesses {
    if (Test-Path -LiteralPath $ManifestPath) {
        # Windows PowerShell 5.1 emits a JSON array as one pipeline item.
        # Enumerate after assignment so callers receive individual records on both 5.1 and 7.
        $records = Get-Content -LiteralPath $ManifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
        foreach ($record in $records) { $record }
        return
    }
    return @()
}

function Test-ManagedProcess($Record) {
    $running = Get-Process -Id $Record.pid -ErrorAction SilentlyContinue
    return $running -and $running.StartTime.ToUniversalTime().Ticks -eq [long]$Record.startTicks
}

function Test-LocalPort([int]$Port) {
    $client = New-Object Net.Sockets.TcpClient
    try { return $client.ConnectAsync('127.0.0.1', $Port).Wait(500) -and $client.Connected }
    catch { return $false }
    finally { $client.Dispose() }
}

function Test-LocalBind([int[]]$Ports, [Net.IPAddress]$Address = [Net.IPAddress]::Loopback) {
    $listeners = @()
    try {
        foreach ($number in $Ports) {
            $listener = [Net.Sockets.TcpListener]::new($Address, $number)
            $listeners += $listener
            $listener.Start()
        }
        return $true
    } catch [Net.Sockets.SocketException] {
        return $false
    } finally {
        foreach ($listener in $listeners) { $listener.Stop() }
    }
}

function Wait-LocalPort([int]$Port, [int]$Timeout = 180, [int]$ProcessId = 0) {
    $deadline = [DateTime]::UtcNow.AddSeconds($Timeout)
    while ([DateTime]::UtcNow -lt $deadline) {
        if (Test-LocalPort $Port) { return }
        if ($ProcessId -and !(Get-Process -Id $ProcessId -ErrorAction SilentlyContinue)) {
            throw "Process $ProcessId exited before port $Port became ready. See $LocalRoot\logs."
        }
        Start-Sleep -Milliseconds 500
    }
    throw "Port $Port did not become ready. See $LocalRoot\logs."
}

function Start-ManagedProcess([string]$Name, [string]$Executable, [string[]]$Arguments,
                              [string]$WorkingDirectory, [int]$Port = 0, [switch]$Interactive) {
    $records = @(Get-ManagedProcesses)
    $existing = $records | Where-Object { $_.name -eq $Name }
    if ($existing -and (Test-ManagedProcess $existing)) {
        Write-Host "$Name already running (PID $($existing.pid))."
        return
    }
    if ($Port -and (Test-LocalPort $Port)) { throw "Port $Port is used by another process; $Name was not started." }
    $quoted = ($Arguments | ForEach-Object { '"' + $_.Replace('"', '\"') + '"' }) -join ' '
    $windowStyle = if ($Interactive) { 'Normal' } else { 'Hidden' }
    $process = Start-Process -FilePath $Executable -ArgumentList $quoted -WorkingDirectory $WorkingDirectory `
        -WindowStyle $windowStyle -PassThru -RedirectStandardOutput (Join-Path $LocalRoot "logs/$Name.stdout.log") `
        -RedirectStandardError (Join-Path $LocalRoot "logs/$Name.stderr.log")
    $record = [pscustomobject]@{name=$Name; pid=$process.Id; startTicks=$process.StartTime.ToUniversalTime().Ticks; executable=$Executable}
    $records = @($records | Where-Object { $_.name -ne $Name }) + @($record)
    Write-Utf8File $ManifestPath (ConvertTo-Json -InputObject @($records))
    Write-Host "$Name started (PID $($process.Id))."
    if ($Port) { Wait-LocalPort -Port $Port -ProcessId $process.Id }
}

function Find-LocalTool([string]$Command, [string[]]$Candidates) {
    foreach ($candidate in $Candidates) {
        if ($candidate -and (Test-Path -LiteralPath $candidate)) { return (Resolve-Path -LiteralPath $candidate).Path }
    }
    $found = Get-Command $Command -ErrorAction SilentlyContinue
    if ($found) { return $found.Source }
    throw "Cannot find $Command. Install it or set its MEDILINK_* environment variable; see LOCAL-RUN.md."
}
