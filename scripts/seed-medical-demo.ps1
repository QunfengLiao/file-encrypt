param([string]$Python, [switch]$Regenerate)
. "$PSScriptRoot/local-common.ps1"
if (!(Test-LocalPort 8082)) { throw 'Start the local backend first: .\scripts\start-local.ps1 -NoDesktop' }
$assetManifest = Join-Path $LocalRoot 'medical-demo/assets.json'
if ($Regenerate -or !(Test-Path -LiteralPath $assetManifest)) {
    if (!$Python) {
        $bundledPython = Join-Path ([Environment]::GetFolderPath('UserProfile')) '.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe'
        $Python = Find-LocalTool 'python.exe' @($env:MEDILINK_DEMO_PYTHON, $bundledPython)
    }
    & $Python -c 'import reportlab, PIL'
    if ($LASTEXITCODE -ne 0) { throw 'Install reportlab and Pillow in the selected Python environment, then retry.' }
    & $Python (Join-Path $PSScriptRoot 'medical-demo/generate.py')
    if ($LASTEXITCODE -ne 0) { throw 'Medical asset generation failed.' }
}
$seedTools = Get-Content -LiteralPath (Join-Path $LocalRoot 'tools.json') -Raw | ConvertFrom-Json
& $seedTools.node (Join-Path $PSScriptRoot 'medical-demo/seed.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Medical demo import or verification failed. It can be resumed by running this script again.' }
