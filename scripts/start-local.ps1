param([switch]$Build, [switch]$NoDesktop, [switch]$InfrastructureOnly, [switch]$ForIdea, [string]$PreviousDatabase)
. "$PSScriptRoot/local-common.ps1"
$OutputEncoding = $Utf8

$toolsFile = Join-Path $LocalRoot 'tools.json'
if (!(Test-Path -LiteralPath $toolsFile)) {
    $tools = [ordered]@{
        java = Find-LocalTool 'java.exe' @($env:MEDILINK_JAVA, 'D:\develop_tools\jdk8\bin\java.exe')
        maven = Find-LocalTool 'mvn.cmd' @($env:MEDILINK_MAVEN, 'D:\develop_tools\apache-maven-3.6.3\bin\mvn.cmd')
        mysqld = Find-LocalTool 'mysqld.exe' @($env:MEDILINK_MYSQLD, 'D:\develop_tools\mysql-8.0.37-winx64\mysql-8.0.37-winx64\bin\mysqld.exe', 'D:\develop_tools\mysql-8.0.37-winx64\bin\mysqld.exe')
        redis = Find-LocalTool 'redis-server.exe' @($env:MEDILINK_REDIS, 'D:\develop_tools\Redis-x64-3.2.100\redis-server.exe')
        node = Find-LocalTool 'node.exe' @($env:MEDILINK_NODE)
        mavenRepository = if (Test-Path -LiteralPath 'D:\develop_tools\repository') { 'D:\develop_tools\repository' } else { Join-Path ([Environment]::GetFolderPath('UserProfile')) '.m2/repository' }
    }
    Write-Utf8File $toolsFile ($tools | ConvertTo-Json)
}
$tools = Get-Content -LiteralPath $toolsFile -Raw | ConvertFrom-Json
if (!$env:MEDILINK_S1_JAVA_HOME) {
    $compiler = Get-Command javac -ErrorAction SilentlyContinue
    if ($compiler) {
        $compilerHome = Split-Path -Parent (Split-Path -Parent $compiler.Source)
        $release = Get-Content -LiteralPath (Join-Path $compilerHome 'release') -ErrorAction SilentlyContinue |
            Select-String '^JAVA_VERSION="(\d+)'
        if ($release -and [int]$release.Matches[0].Groups[1].Value -ge 11) { $env:MEDILINK_S1_JAVA_HOME = $compilerHome }
    }
}
$env:JAVA_HOME = Split-Path -Parent (Split-Path -Parent $tools.java)
$env:PATH = "$(Split-Path -Parent $tools.java);$(Split-Path -Parent $tools.node);$env:PATH"
$env:MEDILINK_LOCAL_DIR = $LocalRoot.Replace('\', '/')
$env:MEDILINK_CLIENT_HOME = Join-Path $LocalRoot 'client'
$env:MEDILINK_CLIENT_DATA = Join-Path $LocalRoot 'client/config'
$env:MEDILINK_DOWNLOADS = Join-Path $LocalRoot 'downloads'
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
foreach ($folder in @('tools','mysql','redis','rocketmq','crypto','files','chunks','client','client/config','downloads')) {
    New-Item -ItemType Directory -Path (Join-Path $LocalRoot $folder) -Force | Out-Null
}

$secretFile = Join-Path $LocalRoot 'local-secrets.json'
function New-LocalSecret([int]$Bytes) {
    $random = New-Object byte[] $Bytes
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($random) } finally { $rng.Dispose() }
    return [Convert]::ToBase64String($random)
}
if (!(Test-Path -LiteralPath $secretFile)) {
    if (Test-Path -LiteralPath (Join-Path $LocalRoot 'mysql/auto.cnf')) { throw 'Restore the existing local-secrets.json for this database before starting.' }
    $new = [ordered]@{
        databasePassword = (New-LocalSecret 24)
        demoPassword = 'MediLinkLocal123!'
        jwtKey = (New-LocalSecret 32)
        idVector = (New-LocalSecret 12)
    }
    Write-Utf8File $secretFile ($new | ConvertTo-Json)
}
$secrets = Get-Content -LiteralPath $secretFile -Raw -Encoding UTF8 | ConvertFrom-Json
$cloudSecretsFile = Join-Path $LocalRoot 'privacy-cloud-secrets.json'
if (!(Test-Path -LiteralPath $cloudSecretsFile)) {
    $newCloud = [ordered]@{ databasePassword = (New-LocalSecret 32); serviceToken = (New-LocalSecret 32) }
    Write-Utf8File $cloudSecretsFile ($newCloud | ConvertTo-Json)
}
$cloudSecrets = Get-Content -LiteralPath $cloudSecretsFile -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($setting in @(@('jwtKey','MEDILINK_JWT_KEY'), @('idVector','MEDILINK_ID_VECTOR'))) {
    $value = [Environment]::GetEnvironmentVariable($setting[1])
    if (!$value) { $value = $secrets.($setting[0]) }
    if (!$value) { throw "Set $($setting[1]) to the previous installation's value before migrating existing data." }
    [Environment]::SetEnvironmentVariable($setting[1], $value, 'Process')
}
if ([Text.Encoding]::UTF8.GetByteCount($env:MEDILINK_ID_VECTOR) -ne 16) { throw 'MEDILINK_ID_VECTOR must be 16 UTF-8 bytes.' }
$env:MEDILINK_DB_PASSWORD = $secrets.databasePassword
$env:MEDILINK_DEMO_PASSWORD = $secrets.demoPassword

# IDEA reads the same local values without storing passwords in shared run configurations.
$redisConfig = Join-Path $LocalRoot 'redis.conf'
$redisRecord = Get-ManagedProcesses | Where-Object { $_.name -eq 'redis' }
if ($redisRecord -and (Test-ManagedProcess $redisRecord)) {
    $redisPort = [int](Select-String -Path $redisConfig -Pattern '^port (\d+)$').Matches[0].Groups[1].Value
} else {
    $redisPort = 16379,26379 | Where-Object { Test-LocalBind $_ } | Select-Object -First 1
    if (!$redisPort) { throw 'Local Redis ports 16379 and 26379 are unavailable.' }
}
$env:MEDILINK_REDIS_PORT = $redisPort
$ideaProperties = [ordered]@{
    MEDILINK_REDIS_PORT = $redisPort
    MEDILINK_S1_SERVICE_TOKEN = $cloudSecrets.serviceToken
    MEDILINK_JWT_KEY = $env:MEDILINK_JWT_KEY
    MEDILINK_ID_VECTOR = $env:MEDILINK_ID_VECTOR
    MEDILINK_DB_PASSWORD = $secrets.databasePassword
    MEDILINK_DEMO_PASSWORD = $secrets.demoPassword
    MEDILINK_LOCAL_DIR = $LocalRoot.Replace('\', '/')
}
$propertyLines = foreach ($entry in $ideaProperties.GetEnumerator()) {
    $value = [string]$entry.Value
    $escaped = [regex]::Replace($value, '[^a-zA-Z0-9_./:-]', {
        param($match)
        '\u{0:x4}' -f [int][char]$match.Value
    })
    "$($entry.Key)=$escaped"
}
Write-Utf8File (Join-Path $LocalRoot 'idea-local.properties') ($propertyLines -join "`n")

$mysqlBin = Split-Path -Parent $tools.mysqld
$mysqlBase = Split-Path -Parent $mysqlBin
$mysql = Join-Path $mysqlBin 'mysql.exe'
$mysqlConfig = Join-Path $LocalRoot 'mysql.ini'
Write-Utf8File $mysqlConfig @"
[mysqld]
basedir=$($mysqlBase.Replace('\','/'))
datadir=$($LocalRoot.Replace('\','/'))/mysql
bind-address=127.0.0.1
port=13306
mysqlx=0
innodb-buffer-pool-size=128M
log-error=$($LocalRoot.Replace('\','/'))/logs/mysql.log
pid-file=$($LocalRoot.Replace('\','/'))/mysql/mysql.pid
"@
if (!(Test-Path -LiteralPath (Join-Path $LocalRoot 'mysql/auto.cnf'))) {
    Write-Host 'Initializing the project MySQL instance on port 13306...'
    & $tools.mysqld "--defaults-file=$mysqlConfig" --initialize-insecure
    if ($LASTEXITCODE -ne 0) { throw 'MySQL initialization failed. Read .local/logs/mysql.log.' }
}
Start-ManagedProcess 'mysql' $tools.mysqld @("--defaults-file=$mysqlConfig") $LocalRoot 13306

$mysqlClientConfig = Join-Path $LocalRoot 'mysql-client.ini'
Write-Utf8File $mysqlClientConfig @"
[client]
host=127.0.0.1
port=13306
protocol=TCP
user=root
password=$($secrets.databasePassword)
default-character-set=utf8mb4
"@
$secured = Join-Path $LocalRoot 'mysql-secured'
if (!(Test-Path -LiteralPath $secured)) {
    # This is the new, project-owned server; no existing system MySQL account is changed.
    $bootstrap = "ALTER USER 'root'@'localhost' IDENTIFIED BY '$($secrets.databasePassword)';"
    $bootstrap | & $mysql --no-defaults --host=127.0.0.1 --port=13306 --user=root --password=
    if ($LASTEXITCODE -ne 0) { throw 'Cannot secure the new local MySQL instance.' }
    Write-Utf8File $secured 'ready'
}
@"
CREATE DATABASE IF NOT EXISTS medilink_local CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;
CREATE USER IF NOT EXISTS 'medilink_local'@'127.0.0.1' IDENTIFIED BY '$($secrets.databasePassword)';
GRANT ALL PRIVILEGES ON medilink_local.* TO 'medilink_local'@'127.0.0.1';
CREATE USER IF NOT EXISTS 'medilink_cloud'@'127.0.0.1' IDENTIFIED BY '$($cloudSecrets.databasePassword)';
GRANT SELECT, INSERT, UPDATE ON medilink_cloud.* TO 'medilink_cloud'@'127.0.0.1';
"@ | & $mysql "--defaults-extra-file=$mysqlClientConfig"
if ($LASTEXITCODE -ne 0) { throw 'Local database creation failed.' }
& "$PSScriptRoot/initialize-local-schema.ps1" -Mysql $mysql -ClientConfig $mysqlClientConfig -PreviousDatabase $PreviousDatabase

Write-Utf8File $redisConfig @"
bind 127.0.0.1
port $redisPort
dir "$($LocalRoot.Replace('\','/'))/redis"
appendonly yes
maxmemory 128mb
"@
Start-ManagedProcess 'redis' $tools.redis @($redisConfig) $LocalRoot $redisPort
Write-Host "Local Redis: 127.0.0.1:$redisPort"
& "$PSScriptRoot/migrate-local-state.ps1" -LocalRoot $LocalRoot -RedisPort $redisPort -RedisCli (Join-Path (Split-Path -Parent $tools.redis) 'redis-cli.exe')

$rocketHome = Join-Path $LocalRoot 'tools/rocketmq-all-4.9.8-bin-release'
if (!(Test-Path -LiteralPath (Join-Path $rocketHome 'lib'))) {
    $zip = Join-Path $LocalRoot 'tools/rocketmq-4.9.8.zip'
    $url = 'https://downloads.apache.org/rocketmq/4.9.8/rocketmq-all-4.9.8-bin-release.zip'
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $zip
    $checksum = (Invoke-WebRequest -UseBasicParsing -Uri "$url.sha512").Content
    $expected = [regex]::Replace(($checksum -split ':',2)[-1], '\s', '').ToLowerInvariant()
    $actual = (Get-FileHash -LiteralPath $zip -Algorithm SHA512).Hash.ToLowerInvariant()
    if ($expected -notmatch $actual) { throw 'RocketMQ checksum mismatch.' }
    Expand-Archive -LiteralPath $zip -DestinationPath (Join-Path $LocalRoot 'tools') -Force
}
$env:ROCKETMQ_HOME = $rocketHome
$namesrvConfig = Join-Path $LocalRoot 'namesrv.conf'
Write-Utf8File $namesrvConfig "listenPort=19876`nbindAddress=127.0.0.1`n"
$brokerConfig = Join-Path $LocalRoot 'broker.conf'
# Windows may reserve the original broker port range for Hyper-V/WSL.
$brokerRecord = Get-ManagedProcesses | Where-Object { $_.name -eq 'broker' }
if ($brokerRecord -and (Test-ManagedProcess $brokerRecord)) {
    $brokerPort = [int]((Select-String '^listenPort=(\d+)$' $brokerConfig).Matches[0].Groups[1].Value)
} else {
    $brokerPort = @(11911,21911 | Where-Object { Test-LocalBind @(($_ - 2), $_, ($_ + 1)) ([Net.IPAddress]::Any) } | Select-Object -First 1)[0]
    if (!$brokerPort) { throw 'The local broker, fast-remoting, and replication ports are unavailable.' }
}
Write-Utf8File $brokerConfig @"
brokerClusterName=MediLinkLocal
brokerName=medilink-local
brokerId=0
brokerIP1=127.0.0.1
brokerIP2=127.0.0.1
bindAddress=127.0.0.1
namesrvAddr=127.0.0.1:19876
listenPort=$brokerPort
haListenPort=$($brokerPort + 1)
storePathRootDir=$($LocalRoot.Replace('\','/'))/rocketmq/store
storePathCommitLog=$($LocalRoot.Replace('\','/'))/rocketmq/store/commitlog
mappedFileSizeCommitLog=16777216
brokerRole=ASYNC_MASTER
flushDiskType=ASYNC_FLUSH
autoCreateTopicEnable=true
autoCreateSubscriptionGroup=true
"@
$mqArgs = @('-Xms128m','-Xmx256m','-XX:ActiveProcessorCount=4',"-Drocketmq.home.dir=$rocketHome", "-Duser.home=$(Join-Path $LocalRoot 'rocketmq')",'-cp',"$rocketHome/conf;$rocketHome/lib/*")
Start-ManagedProcess 'namesrv' $tools.java ($mqArgs + @('org.apache.rocketmq.namesrv.NamesrvStartup','-c',$namesrvConfig)) $LocalRoot 19876
Start-ManagedProcess 'broker' $tools.java ($mqArgs + @('org.apache.rocketmq.broker.BrokerStartup','-c',$brokerConfig)) $LocalRoot $brokerPort
if ($InfrastructureOnly) { return }

$serverJar = Join-Path $RepoRoot 'server/hospital-server/target/medilink-server.jar'
$cloudJar = Join-Path $RepoRoot 'server/privacy-cloud/target/medilink-privacy-cloud.jar'
$abeJar = Join-Path $RepoRoot 'crypto/cli/target/medilink-abe.jar'
if ($env:MEDILINK_S1_JAVA_HOME -and ($Build -or !(Test-Path -LiteralPath $abeJar))) { & "$PSScriptRoot/build-abe.ps1" }
if ($Build -or !(Test-Path -LiteralPath $cloudJar) -or (!$ForIdea -and !(Test-Path -LiteralPath $serverJar))) { & "$PSScriptRoot/build-local.ps1" }
$cloudRoot = Join-Path $LocalRoot 'privacy-cloud'
New-Item -ItemType Directory -Path $cloudRoot -Force | Out-Null
# 只给云进程其自身的数据库账号和服务凭据。
$hospitalEnv = @{}
foreach ($setting in @('MEDILINK_JWT_KEY','MEDILINK_ID_VECTOR','MEDILINK_DEMO_PASSWORD','MEDILINK_DB_PASSWORD','MEDILINK_LOCAL_DIR')) {
    $hospitalEnv[$setting] = [Environment]::GetEnvironmentVariable($setting)
    [Environment]::SetEnvironmentVariable($setting,$null,'Process')
}
try {
    $env:MEDILINK_CLOUD_DB_PASSWORD = $cloudSecrets.databasePassword
    $savedS1Jar = $env:MEDILINK_S1_JAR
    $env:MEDILINK_S1_JAR = $abeJar
    $env:MEDILINK_S1_SERVICE_TOKEN = $cloudSecrets.serviceToken
    Start-ManagedProcess 'privacy-cloud' $tools.java @('-Xmx256m','-XX:ActiveProcessorCount=2','-Dfile.encoding=UTF-8','-jar',$cloudJar) $cloudRoot 8083
} finally {
    foreach ($setting in $hospitalEnv.Keys) { [Environment]::SetEnvironmentVariable($setting,$hospitalEnv[$setting],'Process') }
    $env:MEDILINK_S1_JAR = $savedS1Jar
    Remove-Item Env:MEDILINK_CLOUD_DB_PASSWORD, Env:MEDILINK_S1_SERVICE_TOKEN -ErrorAction SilentlyContinue
}
if (!$ForIdea) {
    try {
        $env:MEDILINK_S1_SERVICE_TOKEN = $cloudSecrets.serviceToken
        Start-ManagedProcess 'server' $tools.java @('-Xmx512m','-XX:ActiveProcessorCount=4','-Dfile.encoding=UTF-8',"-Dmedilink.data-dir=$(Join-Path $LocalRoot 'crypto')",'-jar',$serverJar,'--spring.profiles.active=local') (Join-Path $RepoRoot 'server') 8082
    } finally { Remove-Item Env:MEDILINK_S1_SERVICE_TOKEN -ErrorAction SilentlyContinue }
    $readyDeadline = [DateTime]::UtcNow.AddSeconds(120)
    while (!(Select-String -LiteralPath (Join-Path $LocalRoot 'logs/server.stdout.log') -Pattern 'MediLink server has started successfully!' -Quiet)) {
        $serverRecord = Get-ManagedProcesses | Where-Object { $_.name -eq 'server' }
        if (!(Test-ManagedProcess $serverRecord) -or [DateTime]::UtcNow -gt $readyDeadline) {
            throw 'Backend initialization did not finish. See .local/logs/server.stdout.log.'
        }
        Start-Sleep -Milliseconds 500
    }
}

$clientDir = Join-Path $RepoRoot 'desktop-client'
if (!(Test-Path -LiteralPath (Join-Path $clientDir 'node_modules/electron/dist/electron.exe'))) {
    Push-Location $clientDir
    try {
        & npm.cmd ci --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
    } finally { Pop-Location }
}
Start-ManagedProcess 'vite' $tools.node @((Join-Path $clientDir 'node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port','3000','--strictPort') $clientDir 3000
if (!$NoDesktop) {
    Start-ManagedProcess 'desktop' (Join-Path $clientDir 'node_modules/electron/dist/electron.exe') @($clientDir) $clientDir -Interactive
}
Write-Host 'MediLink: http://localhost:3000   API docs: http://127.0.0.1:8082/doc.html'
Write-Host 'Test accounts: see LOCAL-RUN.md.'
if ($ForIdea) { Write-Host 'Ready for IDEA: run or debug "MediLink Backend Local". Port 8082 must be free before starting it.' }
