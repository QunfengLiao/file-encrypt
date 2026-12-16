param([string]$JavaHome = $env:MEDILINK_S1_JAVA_HOME)

& "$PSScriptRoot/build-abe.ps1" -JavaHome $JavaHome
