param([Parameter(Mandatory)][string]$LocalRoot, [Parameter(Mandatory)][string]$RedisCli, [int]$RedisPort = 16379)

$ErrorActionPreference = 'Stop'
$marker = Join-Path $LocalRoot 'medilink-state-v1'
if (Test-Path -LiteralPath $marker) { return }
$client = Join-Path $LocalRoot 'client'
$destination = Join-Path $client '.medilink'
$previous = @(Get-ChildItem -Force -Directory -LiteralPath $client | Where-Object {
    $_.FullName -ne $destination -and (Test-Path -LiteralPath (Join-Path $_.FullName 'pk.properties'))
})
if ($previous.Count -gt 1) { throw 'More than one desktop key directory exists. Use import-client-keys.ps1 to select the source.' }
if ($previous.Count) {
    & "$PSScriptRoot/import-client-keys.ps1" -SourceDirectory $previous[0].FullName -DestinationDirectory $destination
}

# Transfer opaque login sessions with their TTLs. Object caches are rebuilt from MySQL under the new classes.
$connection = @('-h','127.0.0.1','-p',$RedisPort,'-n','1','--raw')
$sessionKeys = @(& $RedisCli @connection --scan --pattern '*::USER_LOGIN_*')
if ($LASTEXITCODE -ne 0) { throw 'Cannot enumerate sessions on the project Redis instance.' }
$oldKeys = @($sessionKeys | Where-Object { $_ -cmatch '^[^:]+::USER_LOGIN_[0-9]+$' -and !$_.StartsWith('MEDILINK_CACHE::') })
$namespaces = @($oldKeys | ForEach-Object { ($_ -split '::', 2)[0] } | Sort-Object -Unique)
if ($namespaces.Count -gt 1) { throw 'The project Redis instance contains ambiguous session namespaces.' }
$transfer = "if redis.call('EXISTS',KEYS[1])==0 then return 0 end if redis.call('RENAMENX',KEYS[1],KEYS[2])==0 then redis.call('DEL',KEYS[1]) end return 1"
foreach ($key in $oldKeys) {
    $target = 'MEDILINK_CACHE::' + ($key -split '::', 2)[1]
    $reply = & $RedisCli @connection EVAL $transfer 2 $key $target
    if ($LASTEXITCODE -ne 0 -or $reply -notin @('0','1')) { throw 'Could not migrate the active Redis session.' }
}
[IO.File]::WriteAllText($marker, 'complete')
Write-Host "Migrated $($oldKeys.Count) project login sessions."
