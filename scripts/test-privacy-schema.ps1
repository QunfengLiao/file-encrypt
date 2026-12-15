param([string]$Mysqld)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
if (!$Mysqld) {
    $manifest = Join-Path $repo '.local/tools.json'
    if (Test-Path -LiteralPath $manifest) { $Mysqld = (Get-Content -Raw -LiteralPath $manifest | ConvertFrom-Json).mysqld }
    else { $Mysqld = (Get-Command mysqld -ErrorAction Stop).Source }
}
$bin = Split-Path -Parent $Mysqld
$mysql = Join-Path $bin 'mysql.exe'
$admin = Join-Path $bin 'mysqladmin.exe'
$parent = [IO.Path]::GetFullPath((Join-Path $repo '.local'))
$work = Join-Path $parent ('privacy-schema-' + [guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $work
$clientConfig = Join-Path $work 'client.ini'
$config = Join-Path $work 'server.ini'
$log = Join-Path $work 'mysql.log'
$portProbe = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0)
$portProbe.Start()
$port = $portProbe.LocalEndpoint.Port
$portProbe.Stop()
$utf8 = [Text.UTF8Encoding]::new($false)
$OutputEncoding = $utf8
[IO.File]::WriteAllText($clientConfig,"[client]`nhost=127.0.0.1`nprotocol=tcp`nport=$port`nuser=root`n",$utf8)
[IO.File]::WriteAllText($config,@"
[mysqld]
basedir="$( (Split-Path -Parent $bin).Replace('\','/') )"
datadir="$($work.Replace('\','/'))/data"
log-error="$($log.Replace('\','/'))"
bind-address=127.0.0.1
port=$port
mysqlx=0
skip-log-bin
innodb-buffer-pool-size=64M
"@,$utf8)

function Sql([string]$query) {
    $query | & $mysql "--defaults-extra-file=$clientConfig" --default-character-set=utf8mb4 --batch --skip-column-names
    if ($LASTEXITCODE -ne 0) { throw 'Test SQL failed.' }
}
function Install([string]$db,[string]$cloud,[string]$source) {
    & (Join-Path $PSScriptRoot 'initialize-local-schema.ps1') -Mysql $mysql -ClientConfig $clientConfig -TargetDatabase $db -CloudDatabase $cloud -PreviousDatabase $source
}
function Expect([string]$query,[string]$expected) {
    $value = Sql $query
    if ($value -cne $expected) { throw "Expected $expected, received $value." }
}
function ExpectRefusal([scriptblock]$action,[string]$message) {
    try { & $action } catch { if ($_.Exception.Message.Contains($message)) { return }; throw }
    throw "Expected refusal: $message"
}

$instance = $null
$owned = $false
try {
    $arg = '--defaults-file="' + $config + '"'
    $init = Start-Process -FilePath $Mysqld -ArgumentList @($arg,'--initialize-insecure') -Wait -PassThru -WindowStyle Hidden
    if ($init.ExitCode -ne 0) { throw "MySQL initialization failed. See $log" }
    $instance = Start-Process -FilePath $Mysqld -ArgumentList $arg -PassThru -WindowStyle Hidden
    for ($i=0; $i -lt 60; $i++) {
        if ($instance.HasExited) { throw "MySQL startup failed. See $log" }
        & $admin "--defaults-extra-file=$clientConfig" --silent ping *> $null
        if ($LASTEXITCODE -eq 0) { break }
        Start-Sleep -Milliseconds 500
    }
    $dataPath = [IO.Path]::GetFullPath((Sql "SELECT REPLACE(@@datadir,CHAR(92),'/')")).TrimEnd('\','/')
    if ($dataPath -ne (Join-Path $work 'data')) { throw 'Unexpected MySQL instance.' }
    $owned = $true
    Write-Host "MySQL $(Sql 'SELECT VERSION()')"
    Install 'fresh' 'cloud'
    Expect "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='fresh'" 18
    Expect "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='cloud'" 3
    Write-Host 'PASS clean database: 11 legacy, 7 trusted, 3 cloud tables'
    Sql "DROP TABLE fresh.ml_appointment_request, fresh.ml_archive_identity, fresh.ml_archive_record, fresh.ml_archive_consent, cloud.ml_cloud_archive; INSERT INTO fresh.ml_key_version (user_id,subject_ref,scheme_type,scope_ref,key_no,params_id,status,live_slot,key_meta_json,expires_at) VALUES (17,'existing-doctor','CPABE_S1','DOCTOR',3,'fixture','VALID',1,JSON_ARRAY(),UTC_TIMESTAMP() + INTERVAL 1 DAY);"
    Sql "ALTER TABLE cloud.ml_cloud_open_history DROP INDEX ix_open_code_scheme; INSERT INTO cloud.ml_cloud_open_history (scheme_type,subject_ref,share_code,version_no,first_opened_at,last_opened_at) VALUES ('CPABE_S1','fixture','test-code',1,NOW(),NOW());"
    Install 'fresh' 'cloud'
    Sql "INSERT INTO fresh.ml_appointment_request (doctor_user_id,hospital,kind,initiator_user_id,request_ref,expected_key_no,expected_status,status,created_at) VALUES (17,'fixture','LEAVE',17,'test-leave',3,'VALID','PENDING',UTC_TIMESTAMP());"
    Install 'fresh' 'cloud'
    Expect "SELECT COUNT(*) FROM fresh.ml_appointment_request WHERE request_ref='test-leave' AND status='PENDING'" 1
    Expect "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='fresh'" 18
    Expect "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='cloud'" 3
    Expect "SELECT key_no FROM fresh.ml_key_version WHERE subject_ref='existing-doctor' AND status='VALID'" 3
    Write-Host 'PASS existing 14-table trusted database gains appointments and repeat install preserves the key and request'
    Expect "SELECT COUNT(*) FROM cloud.ml_cloud_open_history WHERE share_code='test-code'" 1
    Expect "SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema='cloud' AND table_name='ml_cloud_open_history' AND index_name='ix_open_code_scheme'" 'share_code,scheme_type'
    Write-Host 'PASS existing cloud history gains the lookup index and retains its receipt'

    Sql "ALTER TABLE fresh.ml_archive_record DROP COLUMN archived_ms; ALTER TABLE fresh.ml_archive_consent DROP CHECK ck_archive_target, DROP COLUMN cutoff_ms, ADD CHECK (status <> 'ACTIVE' OR (rid IS NOT NULL AND cid IS NOT NULL AND registration IS NOT NULL AND consent IS NOT NULL));"
    Sql "INSERT INTO fresh.ml_archive_record (rid,doctor_id,patient_id,hospital_id,report_no,version_no,labels,pin) VALUES ('legacy',1,2,3,'legacy',1,JSON_ARRAY(),JSON_OBJECT()); INSERT INTO fresh.ml_archive_consent(ref,patient_id,recipient_id,rid,policy,status,cid,consent,registration,expires) VALUES ('legacy',2,1,'legacy',JSON_ARRAY(),'ACTIVE','old',JSON_OBJECT(),JSON_OBJECT(),1);"
    Install 'fresh' 'cloud'
    Install 'fresh' 'cloud'
    Expect "SELECT COUNT(*) FROM fresh.ml_archive_consent c JOIN fresh.ml_archive_record r ON r.rid=c.rid WHERE c.cid='old' AND c.cutoff_ms IS NULL AND r.archived_ms IS NULL" 1
    Write-Host 'PASS previous single-report records, grants and ciphertext links survive the range upgrade'

    $tables = @(Sql "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA='fresh' AND TABLE_NAME NOT IN ('ml_key_version','ml_clinical_record','ml_privacy_grant','ml_appointment_request','ml_archive_identity','ml_archive_record','ml_archive_consent')")
    Sql 'CREATE DATABASE previous_install; CREATE DATABASE upgraded;'
    foreach ($name in $tables) {
        $suffix = $name.Substring(3)
        Sql "CREATE TABLE previous_install.old_$suffix LIKE fresh.$name; CREATE TABLE upgraded.$name LIKE fresh.$name;"
    }
    foreach ($spec in 'upgraded.ml_error_log','previous_install.old_error_log') {
        Sql "INSERT INTO $spec(id,log_content,create_user,update_user) VALUES (9,'sentinel',123,123); ALTER TABLE $spec AUTO_INCREMENT=93;"
    }
    Install 'upgraded' 'cloud'
    Install 'upgraded' 'cloud'
    Expect "SELECT log_content FROM upgraded.ml_error_log WHERE id=9" 'sentinel'
    Expect "SELECT AUTO_INCREMENT FROM information_schema.TABLES WHERE TABLE_SCHEMA='upgraded' AND TABLE_NAME='ml_error_log'" 93
    Write-Host 'PASS populated legacy schema and repeated execution preserve rows, IDs and sequences'

    Install 'imported' 'cloud' 'previous_install'
    Install 'imported' 'cloud' 'previous_install'
    Expect 'SELECT log_content FROM imported.ml_error_log WHERE id=9' 'sentinel'
    Expect 'SELECT log_content FROM previous_install.old_error_log WHERE id=9' 'sentinel'
    Expect "SELECT AUTO_INCREMENT FROM information_schema.TABLES WHERE TABLE_SCHEMA='imported' AND TABLE_NAME='ml_error_log'" 93
    Write-Host 'PASS old names migrate only legacy data'

    Sql 'CREATE TABLE upgraded.extra(id INT);'
    ExpectRefusal { Install 'upgraded' 'cloud' } 'Unexpected table'
    Sql 'DROP TABLE upgraded.extra; ALTER TABLE cloud.ml_cloud_package DROP INDEX uk_package_code;'
    ExpectRefusal { Install 'upgraded' 'cloud' } 'Incompatible table cloud.ml_cloud_package'
    Expect 'SELECT log_content FROM upgraded.ml_error_log WHERE id=9' 'sentinel'
    Write-Host 'PASS unexpected table and incompatible unique index preserve existing records'
} finally {
    if ($owned) {
        & $admin "--defaults-extra-file=$clientConfig" shutdown
        if ($LASTEXITCODE -ne 0) { throw "Cannot shut down the temporary MySQL instance at $work" }
        $instance.WaitForExit()
    } elseif ($instance -and !$instance.HasExited) {
        throw "Check the temporary MySQL startup log at $log"
    }
    $resolved = [IO.Path]::GetFullPath($work)
    if ([IO.Path]::GetDirectoryName($resolved) -eq $parent -and [IO.Path]::GetFileName($resolved) -match '^privacy-schema-[a-f0-9]{32}$') {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
