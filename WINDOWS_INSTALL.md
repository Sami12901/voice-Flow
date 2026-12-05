# VoiceFlow Local — Windows Installation Guide (বাংলা + English)

## Option 1: Build Native Windows Installer (`VoiceFlow Local_0.1.0_x64-setup.exe` & `.msi`)
1. Extract `voiceflow-local-windows-kit.zip` into a folder (for example `C:\VoiceFlowLocal`).
2. Right-click `scripts\build-windows.ps1` -> **Run with PowerShell** (or open PowerShell in that folder and run `powershell -ExecutionPolicy Bypass -File .\scripts\build-windows.ps1`).
3. The script checks and installs Node.js LTS, Rust (`rustup`), and VS C++ Build Tools if missing, then compiles the native Windows installers:
   - `src-tauri\target\release\bundle\nsis\VoiceFlow Local_0.1.0_x64-setup.exe`
   - `src-tauri\target\release\bundle\msi\VoiceFlow Local_0.1.0_x64_en-US.msi`
4. Double-click the `.exe` or `.msi` installer to install VoiceFlow Local with Start Menu shortcut, System Tray icon, `WH_KEYBOARD_LL` global push-to-talk hotkey (`Ctrl+Space`), and Win32 `SendInput` text insertion!

## Option 2: Instant Launch on Windows (No Rust Compile Needed)
1. Double-click `scripts\Start-VoiceFlow-Windows.bat`.
2. It runs the local Node/SQLite VoiceFlow studio and opens it in a standalone desktop window.

## Option 3: Free Cloud Build via GitHub Actions
Push this extracted folder to a GitHub repository and run the **Build Windows Installer** workflow under **Actions** to download the compiled `.exe` and `.msi` directly.
