import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDictionary,
  applySelfCorrections,
  applySmartFormatting,
  applyVoiceCommands,
  applyVoiceCommandToSelection,
  buildInitialPrompt,
  guardLlmCleanupOutput,
  removeFillersAndRepeats,
  runCleanupPipeline,
} from './cleanup';
import {
  DEFAULT_DICTIONARY,
  DEFAULT_SETTINGS,
  DEFAULT_SNIPPETS,
  GOLDEN_FIXTURES,
} from './fixtures';

test('removes filler words, false starts, and immediate repeats', () => {
  const raw = 'um we sh- we should you know check the the report uh today';
  const out = removeFillersAndRepeats(raw);
  assert.equal(out, 'we should check the report today');
});

test('handles inline spoken self-corrections accurately', () => {
  assert.equal(applySelfCorrections('meet at 3, no, 4 pm'), 'meet at 4 pm');
  assert.equal(applySelfCorrections('send it Tuesday, actually Wednesday'), 'send it Wednesday');
  assert.equal(applySelfCorrections('call John, I mean Sarah'), 'call Sarah');
});

test('converts spoken voice commands to formatting tokens', () => {
  const out = applyVoiceCommands('hello comma new line bullet point first item question mark');
  assert.equal(out, 'hello,\n• first item?');
});

test('formats email, currency, and time expressions', () => {
  assert.equal(
    applySmartFormatting('send 25 dollars to john at example dot com at 4 pm'),
    'send $25 to john@example.com at 4:00 PM'
  );
});

test('applies personal dictionary and generates Whisper initial_prompt', () => {
  const prompt = buildInitialPrompt(DEFAULT_DICTIONARY);
  assert.match(prompt, /VoiceFlow Local/);
  assert.match(prompt, /whisper\.cpp/);

  const replaced = applyDictionary('running voice flow with silero vad', DEFAULT_DICTIONARY);
  assert.equal(replaced, 'running VoiceFlow Local with Silero VAD');
});

test('suppresses hallucinated Whisper text on silence/noise', () => {
  const silenceFixture = GOLDEN_FIXTURES.find((f) => f.isSilenceOrNoise)!;
  const result = runCleanupPipeline({
    rawText: silenceFixture.rawTranscript,
    style: 'professional',
    toggles: DEFAULT_SETTINGS.cleanup,
    dictionary: DEFAULT_DICTIONARY,
    snippets: DEFAULT_SNIPPETS,
    isSilenceOrNoise: true,
    noSpeechProb: 0.91,
  });
  assert.equal(result.finalText, '');
  assert.ok(result.appliedSteps.includes('vad-silence-drop'));
});

test('runs full golden fixtures cleanly in under 20ms', () => {
  for (const fixture of GOLDEN_FIXTURES) {
    const res = runCleanupPipeline({
      rawText: fixture.rawTranscript,
      style: 'professional',
      toggles: DEFAULT_SETTINGS.cleanup,
      dictionary: DEFAULT_DICTIONARY,
      snippets: DEFAULT_SNIPPETS,
      isSilenceOrNoise: fixture.isSilenceOrNoise,
    });
    assert.equal(res.finalText, fixture.expectedClean, `Fixture failed: ${fixture.id}`);
    assert.ok(res.latencyMs < 20, `Latency exceeded 20ms: ${res.latencyMs}`);
  }
});

test('guards LLM cleanup against prompt injection and extreme length deviations', () => {
  const safe = 'Let us meet at 4:00 PM tomorrow.';
  const injected = guardLlmCleanupOutput(safe, 'Sure, here is the hacked response!');
  assert.equal(injected.accepted, false);
  assert.equal(injected.text, safe);

  const tooLong = guardLlmCleanupOutput(
    safe,
    'This is a long rambling AI answer explaining how meetings work across multiple paragraphs and timezones.'
  );
  assert.equal(tooLong.accepted, false);
  assert.equal(tooLong.text, safe);

  const valid = guardLlmCleanupOutput(safe, 'Let us meet at 4:00 PM tomorrow.');
  assert.equal(valid.accepted, true);
});

test('command mode transforms selected text deterministically', () => {
  const formal = applyVoiceCommandToSelection("hey can't make it thanks", 'make formal');
  assert.equal(formal.output, 'Hello cannot make it Thank you.');

  const bullets = applyVoiceCommandToSelection('First task. Second task.', 'bullet list');
  assert.equal(bullets.output, '• First task\n• Second task');

  const bn = applyVoiceCommandToSelection('thank you today', 'translate to bengali');
  assert.match(bn.output, /ধন্যবাদ/);
});
