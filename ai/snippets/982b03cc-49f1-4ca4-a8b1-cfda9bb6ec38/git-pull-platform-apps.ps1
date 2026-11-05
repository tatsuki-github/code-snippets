$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'platform-apps.ps1')

Write-Host "Updating app repositories (git pull)..."
Invoke-GitPullForAvailableApps
