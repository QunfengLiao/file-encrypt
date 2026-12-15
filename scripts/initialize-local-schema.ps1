param(
    [Parameter(Mandatory)][string]$Mysql,
    [Parameter(Mandatory)][string]$ClientConfig,
    [string]$TargetDatabase = 'medilink_local',
    [string]$PreviousDatabase,
    [string]$CloudDatabase = 'medilink_cloud'
)

$ErrorActionPreference = 'Stop'
$OutputEncoding = [Text.UTF8Encoding]::new($false)
function Invoke-SchemaSql([string]$Sql) {
    $Sql | & $Mysql "--defaults-extra-file=$ClientConfig" --batch --skip-column-names --default-character-set=utf8mb4
    if ($LASTEXITCODE -ne 0) { throw 'MySQL schema initialization failed.' }
}

function Get-Identifier([string]$Name) {
    if ($Name -notmatch '^[a-zA-Z0-9_]+$') { throw "Unsupported database identifier: $Name" }
    return ('{0}{1}{0}' -f [char]96, $Name)
}

function Get-Definitions([string]$File) {
    $sql = Get-Content -LiteralPath $File -Raw -Encoding UTF8
    $map = @{}
    foreach ($ddl in [regex]::Matches($sql, '(?ms)^CREATE TABLE `(?<table>ml_[a-z_]+)`\s*\(.*?^\)[^\r\n]*;')) {
        $map.Add($ddl.Groups['table'].Value, $ddl.Value)
    }
    return $map
}

# Compare the constraints and column semantics used by the application. Ignore live
# AUTO_INCREMENT counters, table comments and extra non-unique performance indexes.
function Get-TableShapes([string]$Database) {
    $rows = Invoke-SchemaSql @"
SELECT TABLE_NAME, CONCAT_WS('|','C',ORDINAL_POSITION,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,
    IFNULL(COLUMN_DEFAULT,'<NULL>'),EXTRA,IFNULL(COLLATION_NAME,'')) AS definition
FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='$Database'
UNION ALL
SELECT TABLE_NAME, CONCAT('K|',IF(INDEX_NAME='PRIMARY','PRIMARY','UNIQUE'),'|',
    GROUP_CONCAT(CONCAT(COLUMN_NAME,IFNULL(CONCAT('(',SUB_PART,')'),'')) ORDER BY SEQ_IN_INDEX))
FROM information_schema.STATISTICS WHERE TABLE_SCHEMA='$Database' AND NON_UNIQUE=0 GROUP BY TABLE_NAME,INDEX_NAME
UNION ALL
SELECT t.TABLE_NAME,CONCAT('CHECK|',t.ENFORCED,'|',c.CHECK_CLAUSE)
FROM information_schema.TABLE_CONSTRAINTS t JOIN information_schema.CHECK_CONSTRAINTS c
  ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME
WHERE t.TABLE_SCHEMA='$Database' AND t.CONSTRAINT_TYPE='CHECK'
UNION ALL
SELECT TABLE_NAME,CONCAT('ENGINE|',IFNULL(ENGINE,'VIEW')) FROM information_schema.TABLES WHERE TABLE_SCHEMA='$Database'
ORDER BY TABLE_NAME,definition;
"@
    $result = @{}
    foreach ($row in $rows) {
        $name,$spec = $row.Split([char]9,2)
        $result[$name] += "$spec`n"
    }
    return $result
}

$target = Get-Identifier $TargetDatabase
$cloud = Get-Identifier $CloudDatabase
if ($target -eq $cloud) { throw 'Trusted and cloud database names must differ.' }
$localDdl = Get-Definitions (Join-Path (Split-Path -Parent $PSScriptRoot) 'fileEncryptSystem.sql')
$cloudDdl = Get-Definitions (Join-Path $PSScriptRoot 'schema/privacy-cloud.sql')
$suffixes = 'attribute','error_log','file','file_chunk','share','share_file','share_to','user','user_attribute','user_file','user_search_history'
$baseline = @($suffixes | ForEach-Object { "ml_$_" })
$expected = $baseline + @('ml_key_version','ml_clinical_record','ml_privacy_grant','ml_appointment_request','ml_archive_identity','ml_archive_record','ml_archive_consent')
$cloudExpected = 'ml_cloud_package','ml_cloud_open_history','ml_cloud_archive'
if ((Compare-Object $expected @($localDdl.Keys)) -or (Compare-Object $cloudExpected @($cloudDdl.Keys))) {
    throw 'The distribution DDL does not match the trusted/cloud table lists.'
}
Invoke-SchemaSql "CREATE DATABASE IF NOT EXISTS $target CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;"
$present = @(Invoke-SchemaSql "SHOW TABLES FROM $target;")
foreach ($name in $present) {
    if ($name -notin $expected -and $name -ne 'ml_privacy_audit_log') { throw "Unexpected table $target.$name" }
}
if ($present.Count -and @($baseline | Where-Object { $_ -notin $present }).Count) {
    throw "The baseline in $target is incomplete. No application tables were changed."
}
Invoke-SchemaSql "CREATE DATABASE IF NOT EXISTS $cloud CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;"
$cloudPresent = @(Invoke-SchemaSql "SHOW TABLES FROM $cloud;")
foreach ($name in $cloudPresent) {
    if ($name -notin $cloudExpected) { throw "Unexpected table $cloud.$name" }
}

# Discover previous installations only on the project instance. An explicit source can disambiguate them.
$sourceFilter = "TABLE_SCHEMA NOT IN ('information_schema','performance_schema','mysql','sys','$TargetDatabase') AND LEFT(TABLE_SCHEMA,16) <> 'medilink_import_'"
if ($PreviousDatabase) {
    $null = Get-Identifier $PreviousDatabase
    $sourceFilter = "TABLE_SCHEMA = '$PreviousDatabase'"
}
$anchor = 'user_search_history'
$sources = @()
if (!$present.Count) {
    $sources = @(Invoke-SchemaSql "SELECT TABLE_SCHEMA,TABLE_NAME FROM information_schema.TABLES WHERE $sourceFilter AND RIGHT(TABLE_NAME,$($anchor.Length))='$anchor';")
}
if ($sources.Count -gt 1) { throw 'More than one previous installation was found. Select its database with -PreviousDatabase.' }
if ($PreviousDatabase -and !$present.Count -and !$sources.Count) { throw 'The specified database has no matching application tables.' }
if ($sources.Count) {
    $sourceName, $anchorTable = $sources[0].Split([char]9)
    $source = Get-Identifier $sourceName
    $prefix = $anchorTable.Substring(0, $anchorTable.Length - $anchor.Length)
    $oldTables = @($suffixes | ForEach-Object { "$prefix$_" })
    $sourceTables = @(Invoke-SchemaSql "SHOW TABLES FROM $source;")
    if (Compare-Object $oldTables $sourceTables) { throw "The source schema $source has unexpected tables. No data was copied." }
}

# Build in a private staging schema. One atomic RENAME publishes all tables after the consistent copy.
$stageName = 'medilink_import_' + [guid]::NewGuid().ToString('N')
$stage = Get-Identifier $stageName
Invoke-SchemaSql "CREATE DATABASE $stage CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;"
try {
    $allDdl = (@($localDdl.Values) + @($cloudDdl.Values)) -join [Environment]::NewLine
    Invoke-SchemaSql "USE $stage; $allDdl"
    # Only accept the two known pre-range layouts. Never infer a cutoff for existing single-report grants.
    $legacyCheck = "CHECK (status <> 'ACTIVE' OR (rid IS NOT NULL AND cid IS NOT NULL AND registration IS NOT NULL AND consent IS NOT NULL))"
    $oldDdl = $localDdl.ml_archive_consent.Replace('ml_archive_consent','old_consent') -replace '(?m)^.*cutoff_ms. BIGINT NULL,\r?\n','' -replace '(?m)^  CONSTRAINT .ck_archive_target.*$', $legacyCheck
    Invoke-SchemaSql "USE $stage; CREATE TABLE old_record LIKE ml_archive_record; ALTER TABLE old_record DROP COLUMN archived_ms; $oldDdl"
    $shapes = Get-TableShapes $stageName
    $upgrade = @()
    foreach ($database in $TargetDatabase,$CloudDatabase) {
        $existing = Get-TableShapes $database
        foreach ($name in $existing.Keys) {
            if ($name -ne 'ml_privacy_audit_log' -and $shapes[$name] -cne $existing[$name]) {
                if ($database -eq $TargetDatabase -and $name -eq 'ml_archive_record' -and $existing[$name] -ceq $shapes.old_record) {
                    $upgrade += "ALTER TABLE $target.ml_archive_record ADD archived_ms BIGINT NULL;"
                } elseif ($database -eq $TargetDatabase -and $name -eq 'ml_archive_consent' -and $existing[$name] -ceq $shapes.old_consent) {
                    $check = Invoke-SchemaSql "SELECT CONSTRAINT_NAME FROM information_schema.CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA='$TargetDatabase' AND CONSTRAINT_NAME LIKE 'ml_archive_consent_%' AND CHECK_CLAUSE LIKE '%registration%';"
                    if (!$check -or $check -notmatch '^ml_archive_consent_chk_[0-9]+$') { throw 'Unexpected archive consent constraint.' }
                    $updatedCheck = [regex]::Match($localDdl.ml_archive_consent, '(?m)^  CONSTRAINT .ck_archive_target.*$').Value.Trim()
                    $upgrade += "ALTER TABLE $target.ml_archive_consent DROP CHECK $check, ADD cutoff_ms BIGINT NULL, ADD $updatedCheck;"
                } else { throw "Incompatible table $database.$name. Existing data was preserved." }
            }
        }
    }
    foreach ($sql in $upgrade) { Invoke-SchemaSql $sql }
    if ($upgrade.Count) {
        $after = Get-TableShapes $TargetDatabase
        foreach ($name in 'ml_archive_record','ml_archive_consent') {
            if ($after[$name] -and $after[$name] -cne $shapes[$name]) { throw "Unexpected shape after upgrading $name" }
        }
    }
    if ($sources.Count) {
        $copies = foreach ($suffix in $suffixes) {
            $definition = $localDdl["ml_$suffix"]
            $to = Get-Identifier "ml_$suffix"
            $from = Get-Identifier "$prefix$suffix"
            $columns = ([regex]::Matches($definition, '(?m)^\s*`[a-zA-Z0-9_]+`') | ForEach-Object { $_.Value.Trim() }) -join ','
            if (!$columns) { throw "No columns found in $to." }
            "INSERT INTO $stage.$to ($columns) SELECT $columns FROM $source.$from;"
        }
        Invoke-SchemaSql ("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ; START TRANSACTION WITH CONSISTENT SNAPSHOT;" + ($copies -join [Environment]::NewLine) + 'COMMIT;')
        $sequences = @(Invoke-SchemaSql "SELECT TABLE_NAME,AUTO_INCREMENT FROM information_schema.TABLES WHERE TABLE_SCHEMA='$sourceName' AND AUTO_INCREMENT IS NOT NULL;")
        foreach ($sequence in $sequences) {
            $oldName,$nextId = $sequence.Split([char]9)
            $destName = Get-Identifier ('ml_' + $oldName.Substring($prefix.Length))
            if ($nextId -notmatch '^[0-9]+$') { throw 'Invalid auto-increment counter.' }
            Invoke-SchemaSql "ALTER TABLE $stage.$destName AUTO_INCREMENT=$nextId;"
        }
    }
    $renames = @(foreach ($name in $expected) { if ($name -notin $present) { "$stage.$name TO $target.$name" } })
    if ($renames.Count) { Invoke-SchemaSql ('RENAME TABLE ' + ($renames -join ', ') + ';') }
    $renames = @(foreach ($name in $cloudExpected) { if ($name -notin $cloudPresent) { "$stage.$name TO $cloud.$name" } })
    if ($renames.Count) { Invoke-SchemaSql ('RENAME TABLE ' + ($renames -join ', ') + ';') }
    if ($sources.Count) { Write-Host "Copied $($baseline.Count) legacy tables to $target. The source schema remains available." }
    $historyIndexColumns = Invoke-SchemaSql "SELECT GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA='$CloudDatabase' AND TABLE_NAME='ml_cloud_open_history' AND INDEX_NAME='ix_open_code_scheme' GROUP BY INDEX_NAME;"
    if (!$historyIndexColumns) {
        Invoke-SchemaSql "ALTER TABLE $cloud.ml_cloud_open_history ADD INDEX ix_open_code_scheme (share_code,scheme_type), ALGORITHM=INPLACE, LOCK=NONE;"
    } elseif ($historyIndexColumns -ne 'share_code,scheme_type') {
        throw "Incompatible index $CloudDatabase.ml_cloud_open_history.ix_open_code_scheme"
    }
} finally {
    Invoke-SchemaSql "DROP DATABASE $stage;"
}
