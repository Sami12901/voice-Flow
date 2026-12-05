# Changelog

## 0.1.0 — Studio Workspace, Core Pipeline & SQLite Persistence
- Completed Step 0 hardware and build environment probe (`/api/system-check` + Models & Setup view).
- Implemented deterministic cleanup pipeline (`removeFillersAndRepeats`, `applySelfCorrections`, `applyVoiceCommands`, `applySmartFormatting`, `applyDictionary`, `expandSnippets`, `guardLlmCleanupOutput`, and `applyVoiceCommandToSelection`).
- Implemented DSP audio math (`computeRmsDb`, `evaluateVadFrame`, `RingAudioBuffer` 300ms pre-roll, `linearResample` 48kHz->16kHz) and Unicode WER scorer (`computeWer`).
- Added SQLite persistence (`node:sqlite` in `data/voiceflow.db`) for history, dictionary, snippets, app profiles, model catalog, and settings with retention & one-click wipe.
- Built interactive Dictation Studio with live Web Audio waveform, push-to-talk (`Ctrl+Space`), hands-free double-tap, `Esc` cancel, floating overlay pill, Command Mode, and Onboarding Wizard.
