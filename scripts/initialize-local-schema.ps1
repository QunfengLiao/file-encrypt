param(
    [Parameter(Mandatory)][string]$Mysql,
    [Parameter(Mandatory)][string]$ClientConfig,
    [string]$TargetDatabase = 'medilink_local',
    [string]$PreviousDatabase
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

$target = Get-Identifier $TargetDatabase
$schema = Get-Content -LiteralPath (Join-Path (Split-Path -Parent $PSScriptRoot) 'fileEncryptSystem.sql') -Raw -Encoding UTF8
$definitions = [regex]::Matches($schema, '(?ms)^CREATE TABLE .ml_(?<suffix>[a-z_]+).\s*\(.*?^\)[^\r\n]*;')
$suffixes = @($definitions | ForEach-Object { $_.Groups['suffix'].Value })
if ($suffixes.Count -ne 11) { throw 'Expected eleven table definitions in the distribution schema.' }
$expected = @($suffixes | ForEach-Object { "ml_$_" })
Invoke-SchemaSql "CREATE DATABASE IF NOT EXISTS $target CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;"
$present = @(Invoke-SchemaSql "SHOW TABLES FROM $target;")
if ($present.Count) {
    if (Compare-Object $expected $present) { throw "The target schema $target has unexpected tables. Existing records have been preserved." }
    return
}

# Discover previous installations only on the project instance. An explicit source can disambiguate them.
$sourceFilter = "TABLE_SCHEMA NOT IN ('information_schema','performance_schema','mysql','sys','$TargetDatabase') AND LEFT(TABLE_SCHEMA,16) <> 'medilink_import_'"
if ($PreviousDatabase) {
    $null = Get-Identifier $PreviousDatabase
    $sourceFilter = "TABLE_SCHEMA = '$PreviousDatabase'"
}
$anchor = 'user_search_history'
$sources = @(Invoke-SchemaSql "SELECT TABLE_SCHEMA,TABLE_NAME FROM information_schema.TABLES WHERE $sourceFilter AND RIGHT(TABLE_NAME,$($anchor.Length))='$anchor';")
if ($sources.Count -gt 1) { throw 'More than one previous installation was found. Select its database with -PreviousDatabase.' }
if ($PreviousDatabase -and !$sources.Count) { throw 'The specified database has no matching application tables.' }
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
    $ddl = ($definitions | ForEach-Object { $_.Value }) -join [Environment]::NewLine
    Invoke-SchemaSql "USE $stage; $ddl"
    if ($sources.Count) {
        $copies = foreach ($definition in $definitions) {
            $suffix = $definition.Groups['suffix'].Value
            $to = Get-Identifier "ml_$suffix"
            $from = Get-Identifier "$prefix$suffix"
            $columns = ([regex]::Matches($definition.Value, '(?m)^\s*`[a-zA-Z0-9_]+`') | ForEach-Object { $_.Value.Trim() }) -join ','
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
    $renames = foreach ($name in $expected) { "$stage.$name TO $target.$name" }
    Invoke-SchemaSql ('RENAME TABLE ' + ($renames -join ', ') + ';')
    if ($sources.Count) { Write-Host "Copied all $($expected.Count) application tables to $target. The source schema remains available." }
} finally {
    Invoke-SchemaSql "DROP DATABASE $stage;"
}
