@echo off
title VoiceFlow Local — Offline Studio Launcher
cd /d "%~dp0.."

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js LTS is required. Installing via winget...
  winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
)

if not exist "node_modules" (
  echo Installing dependencies...
  call npm install
)

echo Starting VoiceFlow Local on http://localhost:3000 ...
start "" /B cmd /c "npm run start"
timeout /t 3 /nobreak >nul

:: Launch as a dedicated borderless desktop app window in Edge or Chrome
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app=http://localhost:3000?autostart=1
) else (
  start "" "http://localhost:3000?autostart=1"
)
