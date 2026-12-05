# VoiceFlow Local — Architecture & Step 0 Environment Report

## 1. Environment & Hardware Audit (Step 0)
- **Sandbox Host OS**: Linux 4.19.0-gvisor (`x86_64`)
- **CPU / RAM**: 4 vCPU cores · 4.0 GiB RAM · CPU-only (no NVIDIA CUDA or Vulkan GPU device)
- **Installed Tools**: `git` 2.34.1, `node` v22.23.5, `npm` 10.9.9, `python3` 3.11.2, `ffmpeg` 4.4.2
- **Missing for Native Windows Desktop Compilation**: Windows 10/11 OS, `rustc`/`cargo` (Rust toolchain), MSVC Build Tools, WebView2 runtime, `pnpm`
- **Recommended Hardware Tier**: **Low Tier (CPU-only, 4 GiB RAM)** -> `whisper.cpp` `ggml-base-q5_1` (57 MB disk / ~210 MB RAM) + deterministic rule-based cleanup (< 2 ms).

## 2. Implemented Full-Stack Architecture (Running Studio)
- **Frontend (`src/`)**: React 19 + TypeScript + Tailwind CSS v4 (`@custom-variant dark`).
  - `src/core/cleanup.ts`: Deterministic cleanup pipeline (self-correction, filler removal, voice commands, snippets, smart formatting, personal dictionary, style rules, Command Mode, prompt-injection guard).
  - `src/core/audioMath.ts`: RMS/dB meter, Silero-style energy + zero-crossing VAD evaluator, 300 ms `RingAudioBuffer` pre-roll, 48kHz -> 16kHz linear resampler.
  - `src/core/wer.ts`: Unicode-aware Word Error Rate (WER) calculator supporting English and Bengali scripts.
  - `src/hooks/useDictationEngine.ts`: Web Audio API (`AudioContext` + `AnalyserNode`) 60fps mic visualizer, Web Speech API streaming bridge, push-to-talk + double-tap hands-free + `Esc` cancel, and Golden Audio Fixture playback.
- **Backend (`server.ts`, `src/server/`)**:
  - Express server on port `3000` with Vite middleware in dev and static `dist/` serving in production.
  - `src/server/db.ts`: Local SQLite persistence via Node 22 built-in `node:sqlite` (`data/voiceflow.db`) with versioned migrations and privacy retention (`off`, `7d`, `forever`, plus one-click wipe).
  - `src/server/diagnostics.ts`: Live Step 0 hardware and toolchain probe (`/api/system-check`).

## 3. Native Windows Tauri 2 Target Architecture
When compiled on a Windows 10/11 machine with Rust + MSVC Build Tools:
- **Shell**: Tauri 2 (`src-tauri/`) with non-focus-stealing overlay window (`WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_TRANSPARENT`).
- **Audio**: `cpal` 16 kHz mono capture -> 300 ms ring buffer -> `ort` (Silero VAD v5 ONNX).
- **STT**: `SttEngine` trait wrapping `whisper-rs` (`whisper.cpp` with CUDA/Vulkan/CPU int8 auto-fallback) and optional `faster-whisper` Python sidecar.
- **Global Hotkey**: Dedicated Win32 thread running `SetWindowsHookExW(WH_KEYBOARD_LL)` posting events over an unbounded channel (< 1 ms callback) with stuck-modifier watchdog on focus/UAC/lock-screen.
- **Text Insertion**: `SendInput` (`KEYEVENTF_UNICODE`) for short insertions; multi-format clipboard backup + `Ctrl+V` + 300 ms restore for long insertions; `Ctrl+Shift+V` / slow-typing override for terminals.
