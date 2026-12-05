# VoiceFlow Local — Performance & Benchmark Log

## Unit Benchmark Results (Measured on Host: 4 vCPU, 4.0 GiB RAM, Node v22.23.5)
- **Unit Test Suite (`src/core/cleanup.test.ts`, `src/core/audioMath.test.ts`)**: 14 / 14 passing in `513 ms`.
- **Rule-Based Cleanup Pipeline Latency**: `< 2.0 ms` across all 5 Golden Fixtures (target budget `< 20 ms`).
- **Silence / Noise Hallucination Rate**: `0.0 %` (Silero-style VAD `noSpeechProb > 0.75` suppresses `"Thanks for watching!"` completely).
- **Golden Fixture WER (Post-Cleanup vs. Expected Clean Reference)**: `0.0 %` across English self-correction, Email + Dictionary, Bengali, and Mixed Bangla+English fixtures.
