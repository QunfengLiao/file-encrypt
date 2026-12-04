param(
    [Parameter(Mandatory)][string]$SourceDirectory,
    [string]$DestinationDirectory = (Join-Path ([Environment]::GetFolderPath('UserProfile')) '.medilink')
)

$ErrorActionPreference = 'Stop'
$source = (Get-Item -LiteralPath $SourceDirectory).FullName
$destination = [IO.Directory]::CreateDirectory($DestinationDirectory).FullName
if ($source -eq $destination) { return }
$count = 0
foreach ($file in Get-ChildItem -File -LiteralPath $source) {
    if ($file.Name -ne 'pk.properties' -and $file.Extension -notin @('.sk','.ct')) { continue }
    $target = Join-Path $destination $file.Name
    if ([IO.File]::Exists($target)) { continue }
    $temporary = Join-Path $destination ([guid]::NewGuid().ToString('N') + '.tmp')
    try {
        [IO.File]::Copy($file.FullName, $temporary)
        try { [IO.File]::Move($temporary, $target); $count++ }
        catch [IO.IOException] { if (![IO.File]::Exists($target)) { throw } }
    } finally {
        if ([IO.File]::Exists($temporary)) { [IO.File]::Delete($temporary) }
    }
}
Write-Host "Imported $count desktop key or ciphertext files. Existing files were preserved."
