# Changelog

## 1.0.0 — GitHub Automated Release (Windows + Android)
- Bumped package, Tauri desktop bundle, and Android APK release targets to `1.0.0`.
- Configured `.github/workflows/build-release.yml` to automatically compile and publish a GitHub Release (`make_latest: true`) with Windows NSIS `.exe`, Windows `.msi`, and Android `.apk` attached on pushes to `main`/`master` or `v*` tags.
- Resolved `package.json` `esbuild` peer dependency conflict so CI and release `npm install` runs cleanly on GitHub runners.
- Added Capacitor Android build pipeline (`capacitor.config.json`, `scripts/prepare-android.mjs`), PWA manifest, and native Win32 Tauri 2 desktop integration (`WH_KEYBOARD_LL`, `SendInput`, System Tray, transparent overlay).

## 0.1.0 — Studio Workspace, Core Pipeline & SQLite Persistence
- Completed Step 0 hardware and build environment probe (`/api/system-check` + Models & Setup view).
- Implemented deterministic cleanup pipeline, VAD math, pre-roll ring buffer, Unicode WER scorer, and local SQLite persistence (`data/voiceflow.db`).
