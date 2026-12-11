param([string]$JavaHome = $env:MEDILINK_S1_JAVA_HOME)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
if (!$JavaHome) {
    $JavaHome = Split-Path -Parent (Split-Path -Parent (Get-Command javac -ErrorAction Stop).Source)
}
$previousJava = $env:JAVA_HOME
try {
    $env:JAVA_HOME = $JavaHome
    $maven = 'mvn'
    $options = @('-B', '-f', (Join-Path $repo 'crypto-cli/scheme-one/pom.xml'))
    $localTools = Join-Path $repo '.local/tools.json'
    if (Test-Path -LiteralPath $localTools) {
        $config = Get-Content -LiteralPath $localTools -Raw | ConvertFrom-Json
        $maven = $config.maven
        $options += @('-s', (Join-Path $PSScriptRoot 'maven-settings.xml'), "-Dmaven.repo.local=$($config.mavenRepository)")
    }
    & $maven @options 'package'
    if ($LASTEXITCODE -ne 0) { throw 'Scheme one build failed. Use JDK 11 or later.' }
} finally {
    $env:JAVA_HOME = $previousJava
}
