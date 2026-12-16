. "$PSScriptRoot/local-common.ps1"
$tools = Get-Content -LiteralPath (Join-Path $LocalRoot 'tools.json') -Raw | ConvertFrom-Json
$env:JAVA_HOME = Split-Path -Parent (Split-Path -Parent $tools.java)
$mavenArgs = @('-B','-s',(Join-Path $PSScriptRoot 'maven-settings.xml'),"-Dmaven.repo.local=$($tools.mavenRepository)")
Push-Location $RepoRoot
try {
    foreach ($artifact in @('jpbc-api','jpbc-plaf')) {
        & $tools.maven @mavenArgs '-q' 'org.apache.maven.plugins:maven-install-plugin:2.5.2:install-file' "-Dfile=crypto/fame/lab/$artifact-2.0.0.jar" '-DgroupId=it.unisa.dia.gas' "-DartifactId=$artifact" '-Dversion=2.0.0' '-Dpackaging=jar' '-DgeneratePom=true'
        if ($LASTEXITCODE -ne 0) { throw "Cannot install $artifact." }
    }
    & $tools.maven @mavenArgs '-f' 'crypto/fame/pom.xml' 'clean' 'package' *> (Join-Path $LocalRoot 'logs/build-cpabe.log')
    if ($LASTEXITCODE -ne 0) {
        Get-Content -LiteralPath (Join-Path $LocalRoot 'logs/build-cpabe.log') -Tail 50
        throw 'CPABE build failed.'
    }
    Copy-Item -LiteralPath (Join-Path $RepoRoot 'crypto/fame/target/CPABE-1.0-SNAPSHOT-jar-with-dependencies.jar') -Destination (Join-Path $RepoRoot 'desktop-client/electron/res/CPABE.jar') -Force
    Write-Host 'CPABE built and desktop resource updated.'
    & $tools.maven @mavenArgs '-f' 'server/pom.xml' 'clean' 'package' '-DskipTests' *> (Join-Path $LocalRoot 'logs/build-server.log')
    if ($LASTEXITCODE -ne 0) {
        Get-Content -LiteralPath (Join-Path $LocalRoot 'logs/build-server.log') -Tail 50
        throw 'Backend build failed.'
    }
    Write-Host 'Backend build passed.'
} finally { Pop-Location }
