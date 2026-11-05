# Ensures Narekomu Windows Terminal dev profiles exist before launching panes.
# Auto-installs when missing (e.g. first run or setup failed on Windows PowerShell 5.1).

$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'platform-apps.ps1')

function Get-WtSettingsPath {
    @(
        "$env:LOCALAPPDATA\Packages\Microsoft.WindowsTerminalPreview_8wekyb3d8bbwe\LocalState\settings.json",
        "$env:LOCALAPPDATA\Packages\Microsoft.WindowsTerminal_8wekyb3d8bbwe\LocalState\settings.json",
        "$env:LOCALAPPDATA\Microsoft\Windows Terminal\settings.json"
    ) | Where-Object { Test-Path $_ } | Select-Object -First 1
}

function Get-NarekomuProfileCount {
    param([string]$SettingsPath)

    if (-not $SettingsPath) {
        return 0
    }

    $json = Get-Content -Raw -Encoding UTF8 $SettingsPath | ConvertFrom-Json
    return @($json.profiles.list | Where-Object { $_.name -like 'Narekomu *' }).Count
}

function Get-ExpectedNarekomuProfileCount {
    $count = 0
    foreach ($app in Get-AvailablePlatformApps) {
        if ($app.ProfileBE) { $count++ }
        if ($app.ProfileFE) { $count++ }
    }
    return $count
}

$settingsPath = Get-WtSettingsPath
if (-not $settingsPath) {
    Write-Error "Windows Terminal settings.json not found. Install Windows Terminal first."
}

$expectedCount = Get-ExpectedNarekomuProfileCount
$profileCount = Get-NarekomuProfileCount -SettingsPath $settingsPath
if ($profileCount -lt $expectedCount) {
    Write-Host "Narekomu dev profiles not found ($profileCount/$expectedCount). Installing..."
    & (Join-Path $PSScriptRoot 'install-narekomu-terminal-profiles.ps1')

    $profileCount = Get-NarekomuProfileCount -SettingsPath $settingsPath
    if ($profileCount -lt $expectedCount) {
        Write-Error "Failed to install Narekomu WT profiles. Run scripts\setup-platform-dev-terminal.bat manually."
    }

    Write-Host "Installed $profileCount Narekomu dev profiles."
}
