# VoiceFlow Local

Offline-first AI voice dictation studio for **Windows 10/11** (`.exe` / `.msi` via Tauri 2 + Rust) and **Android Mobile** (`.apk` via Capacitor), with push-to-talk, hands-free mode, live VAD metering, deterministic cleanup, personal dictionary, snippets, Command Mode, and English/Bengali support.

---

## Automatic Windows + Mobile Builds on GitHub (গিটহাব পাবলিশ গাইড)

Publishing this repository to GitHub automatically compiles **both** the Windows installers and the Android APK using GitHub Actions (`.github/workflows/build-release.yml`).

### Step 1 — Push to GitHub
```bash
git init
git add .
git commit -m "Initial VoiceFlow Local release"
git branch -M main
git remote add origin https://github.com/<YOUR_USERNAME>/voiceflow-local.git
git push -u origin main
```

### Step 2 — Download Built Installers from GitHub
- **Every push to `main`**: Open your GitHub repo → **Actions** → **Build Windows (.exe/.msi) & Android (.apk)** → download:
  - `VoiceFlow-Local-Windows-Installer` (`VoiceFlow Local_0.1.0_x64-setup.exe` & `.msi`)
  - `VoiceFlow-Local-Android-APK` (`VoiceFlow-Local-0.1.0-android.apk`)
- **Automatic GitHub Release (recommended)**: Push a version tag to publish a public/private Release page with `.exe`, `.msi`, and `.apk` attached directly:
  ```bash
  git tag v0.1.0
  git push origin v0.1.0
  ```

---

## Repository Structure

```text
voiceflow-local/
├── .github/workflows/
│   ├── ci.yml                 # Unit tests, TypeScript check, Vite build
│   └── build-release.yml      # Auto-builds Windows (.exe/.msi) + Android (.apk) + GitHub Release
├── src/                       # React 19 + TypeScript + Tailwind UI + deterministic cleanup/VAD/WER engine
├── src-tauri/                 # Native Windows Tauri 2 + Rust backend (WH_KEYBOARD_LL, SendInput, Tray, Overlay)
├── scripts/
│   ├── build-windows.ps1      # Local Windows .exe / .msi compiler
│   ├── Start-VoiceFlow-Windows.bat # Instant local Windows app launcher
│   └── prepare-android.mjs    # Configures Android RECORD_AUDIO permissions, WebView bridge & launcher icons
├── public/                    # PWA manifest & app icons (192x192, 512x512)
├── capacitor.config.json      # Android Capacitor mobile configuration
├── server.ts                  # Local Express + Node SQLite API server
└── Docs/                      # ARCHITECTURE.md, PERFORMANCE.md, CREDITS.md, CHANGELOG.md
```

---

## Local Development

```bash
npm install
npm test        # Run deterministic cleanup, VAD, and WER unit tests
npm run lint    # TypeScript check
npm run dev     # Start local studio at http://localhost:3000
```

### Local Windows Installer Build (Optional)
Run in PowerShell on Windows 10/11:
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-windows.ps1
```

---

## License
MIT — see [LICENSE](./LICENSE) and [Docs/CREDITS.md](./Docs/CREDITS.md).
