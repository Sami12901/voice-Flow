$ErrorActionPreference = "Stop"

Write-Host "===============================================" -ForegroundColor Cyan
Write-Host " VoiceFlow Local - Windows Installer Builder" -ForegroundColor Cyan
Write-Host "===============================================" -ForegroundColor Cyan

function Ensure-Command($cmd, $wingetId, $label) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
        Write-Host "[Missing] $label -> Installing via winget ($wingetId)..." -ForegroundColor Yellow
        winget install --id $wingetId -e --accept-source-agreements --accept-package-agreements
    } else {
        Write-Host "[OK] $label found." -ForegroundColor Green
    }
}

Ensure-Command "node" "OpenJS.NodeJS.LTS" "Node.js LTS"
Ensure-Command "rustc" "Rustlang.Rustup" "Rust Toolchain"

# Refresh PATH after potential installs
$env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")

# Check MSVC link.exe / VS Build Tools
$vsWhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
if (-not (Test-Path $vsWhere)) {
    Write-Host "[Notice] Installing Visual Studio 2022 C++ Build Tools (required by Tauri/Rust on Windows)..." -ForegroundColor Yellow
    winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--quiet --wait --norestart --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended" --accept-source-agreements --accept-package-agreements
}

Write-Host "`nInstalling Node dependencies..." -ForegroundColor Cyan
npm install

Write-Host "`nBuilding VoiceFlow Local Windows Installers (.exe NSIS + .msi)..." -ForegroundColor Cyan
npx --yes @tauri-apps/cli@2 build --bundles nsis,msi

$nsisDir = Join-Path $PSScriptRoot "..\src-tauri\target\release\bundle\nsis"
$msiDir  = Join-Path $PSScriptRoot "..\src-tauri\target\release\bundle\msi"

Write-Host "`nBuild Complete!" -ForegroundColor Green
if (Test-Path $nsisDir) {
    Write-Host "NSIS Setup (.exe): $((Resolve-Path $nsisDir).Path)" -ForegroundColor Green
    explorer.exe (Resolve-Path $nsisDir).Path
}
if (Test-Path $msiDir) {
    Write-Host "MSI Installer (.msi): $((Resolve-Path $msiDir).Path)" -ForegroundColor Green
}
