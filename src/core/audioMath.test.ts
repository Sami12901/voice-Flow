import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRmsDb,
  evaluateVadFrame,
  linearResample,
  RingAudioBuffer,
} from './audioMath';
import { computeWer } from './wer';

test('computeRmsDb returns -90 dB for pure silence and > -20 dB for loud tone', () => {
  const silence = new Float32Array(512);
  assert.equal(computeRmsDb(silence).db, -90);

  const tone = new Float32Array(512);
  for (let i = 0; i < tone.length; i++) {
    tone[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / 16000);
  }
  const res = computeRmsDb(tone);
  assert.ok(res.db > -15 && res.db < -5);
});

test('evaluateVadFrame detects speech tone and rejects silence', () => {
  const silence = new Float32Array(512);
  const silentVad = evaluateVadFrame(silence, -42);
  assert.equal(silentVad.isSpeech, false);
  assert.ok(silentVad.noSpeechProb > 0.75);

  const speechLike = new Float32Array(512);
  for (let i = 0; i < speechLike.length; i++) {
    speechLike[i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / 16000);
  }
  const activeVad = evaluateVadFrame(speechLike, -42);
  assert.equal(activeVad.isSpeech, true);
  assert.ok(activeVad.noSpeechProb < 0.45);
});

test('RingAudioBuffer retains exact 300ms pre-roll order on wrap-around', () => {
  const ring = new RingAudioBuffer(4);
  ring.push(new Float32Array([1, 2, 3]));
  ring.push(new Float32Array([4, 5, 6]));
  const drained = Array.from(ring.drainOrdered());
  assert.deepEqual(drained, [3, 4, 5, 6]);
});

test('linearResample downsamples 48kHz to 16kHz preserving length ratio', () => {
  const input48k = new Float32Array(4800).fill(0.25);
  const out16k = linearResample(input48k, 48000, 16000);
  assert.equal(out16k.length, 1600);
  assert.ok(Math.abs(out16k[0] - 0.25) < 1e-5);
});

test('computeWer handles exact match, substitutions, and Bengali Unicode words', () => {
  const exact = computeWer('Meet at 4 PM.', 'meet at 4 pm');
  assert.equal(exact.wer, 0);

  const oneSub = computeWer('hello world today', 'hello earth today');
  assert.equal(oneSub.substitutions, 1);
  assert.ok(Math.abs(oneSub.wer - 1 / 3) < 0.001);

  const bn = computeWer('আজকে বিকেল ৫টায় দেখা হবে', 'আজকে বিকেল ৫টায় দেখা হবে');
  assert.equal(bn.wer, 0);
});
