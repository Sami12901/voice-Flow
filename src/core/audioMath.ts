export interface VadResult {
  rms: number;
  db: number;
  isSpeech: boolean;
  noSpeechProb: number;
}

/**
 * Computes RMS level (0..1) and decibels (-90..0 dBFS) for a PCM frame.
 */
export function computeRmsDb(samples: Float32Array): { rms: number; db: number } {
  if (samples.length === 0) return { rms: 0, db: -90 };
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / samples.length);
  const db = rms > 1e-5 ? Math.max(-90, 20 * Math.log10(rms)) : -90;
  return { rms: Math.min(1, rms), db: Number(db.toFixed(2)) };
}

/**
 * Lightweight Silero-style energy + zero-crossing VAD evaluator.
 * Outputs speech boolean and an estimated noSpeechProb for Whisper hallucination suppression.
 */
export function evaluateVadFrame(
  samples: Float32Array,
  thresholdDb = -42
): VadResult {
  const { rms, db } = computeRmsDb(samples);
  if (samples.length === 0) {
    return { rms: 0, db: -90, isSpeech: false, noSpeechProb: 1 };
  }

  // Zero-crossing rate distinguishes tonal voice from broadband static hiss
  let zeroCrossings = 0;
  for (let i = 1; i < samples.length; i++) {
    if ((samples[i - 1] >= 0 && samples[i] < 0) || (samples[i - 1] < 0 && samples[i] >= 0)) {
      zeroCrossings++;
    }
  }
  const zcr = zeroCrossings / samples.length;
  const aboveEnergy = db >= thresholdDb;
  const voiceLikeZcr = zcr > 0.01 && zcr < 0.45;
  const isSpeech = aboveEnergy && voiceLikeZcr;

  // Map dB proximity to threshold into a calibrated noSpeechProb [0..1]
  const margin = db - thresholdDb;
  const noSpeechProb = isSpeech
    ? Math.max(0.02, Math.min(0.4, 0.35 - margin * 0.015))
    : Math.min(0.99, Math.max(0.65, 0.75 - margin * 0.01));

  return {
    rms,
    db,
    isSpeech,
    noSpeechProb: Number(noSpeechProb.toFixed(3)),
  };
}

/**
 * Pre-roll ring buffer (e.g. 300ms at 16kHz = 4,800 samples) so the first syllable is never clipped.
 */
export class RingAudioBuffer {
  private readonly buffer: Float32Array;
  private writeIndex = 0;
  private filled = 0;

  constructor(capacitySamples: number) {
    this.buffer = new Float32Array(Math.max(1, capacitySamples));
  }

  push(chunk: Float32Array): void {
    for (let i = 0; i < chunk.length; i++) {
      this.buffer[this.writeIndex] = chunk[i];
      this.writeIndex = (this.writeIndex + 1) % this.buffer.length;
      if (this.filled < this.buffer.length) {
        this.filled++;
      }
    }
  }

  drainOrdered(): Float32Array {
    const out = new Float32Array(this.filled);
    const start =
      this.filled < this.buffer.length ? 0 : this.writeIndex;
    for (let i = 0; i < this.filled; i++) {
      out[i] = this.buffer[(start + i) % this.buffer.length];
    }
    return out;
  }

  get length(): number {
    return this.filled;
  }
}

/**
 * Linear resampler to convert device sample rates (44.1kHz / 48kHz) down to 16kHz mono for Whisper.
 */
export function linearResample(
  samples: Float32Array,
  sourceRate: number,
  targetRate = 16000
): Float32Array {
  if (sourceRate === targetRate || samples.length === 0) {
    return samples;
  }
  const ratio = sourceRate / targetRate;
  const outLength = Math.max(1, Math.floor(samples.length / ratio));
  const out = new Float32Array(outLength);

  for (let i = 0; i < outLength; i++) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const a = samples[idx] ?? 0;
    const b = samples[Math.min(idx + 1, samples.length - 1)] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}
