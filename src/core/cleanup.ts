import type {
  CleanupToggles,
  DictationStyle,
  DictionaryEntry,
  SnippetEntry,
} from './types';

export interface CleanupResult {
  rawText: string;
  ruleCleanedText: string;
  finalText: string;
  appliedSteps: string[];
  latencyMs: number;
  fallbackTriggered: boolean;
  fallbackReason?: string;
}

export interface CleanupPipelineInput {
  rawText: string;
  style: DictationStyle;
  toggles: CleanupToggles;
  dictionary: DictionaryEntry[];
  snippets: SnippetEntry[];
  isSilenceOrNoise?: boolean;
  noSpeechProb?: number;
}

const FILLER_PHRASES = [
  'you know',
  'sort of',
  'kind of',
  'basically',
  'literally',
  'actually wait',
];

const SINGLE_FILLERS = new Set(['um', 'uh', 'umm', 'uhh', 'er', 'erm', 'ah', 'hmm']);

const SPOKEN_NUMBER_WORDS: Record<string, string> = {
  zero: '0',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  eleven: '11',
  twelve: '12',
  fifteen: '15',
  twenty: '20',
  thirty: '30',
  forty: '40',
  fifty: '50',
  hundred: '100',
};

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Generates Whisper initial_prompt bias string from the personal dictionary.
 */
export function buildInitialPrompt(dictionary: DictionaryEntry[]): string {
  if (dictionary.length === 0) return '';
  const sorted = [...dictionary].sort((a, b) => b.weight - a.weight);
  const terms = sorted.slice(0, 24).map((d) => d.replacement);
  return `Vocabulary: ${terms.join(', ')}.`;
}

/**
 * Removes false starts, stammered fragments, and standalone hesitation fillers.
 */
export function removeFillersAndRepeats(input: string): string {
  let text = input;

  // Remove hyphenated false starts like "we sh- we should" -> "we should"
  text = text.replace(/\b([a-zA-Z]{1,6})-\s+(?=[a-zA-Z])/g, '');

  // Remove multi-word hesitation fillers bounded by commas or word boundaries
  for (const phrase of FILLER_PHRASES) {
    const rx = new RegExp(`(?:^|\\s|,)${escapeRegExp(phrase)}(?:\\s|,|$)`, 'gi');
    text = text.replace(rx, (match) => (match.startsWith(' ') && match.endsWith(' ') ? ' ' : ' '));
  }

  // Token pass for single-word fillers ("um", "uh") and immediate word repeats ("the the")
  const tokens = text.split(/\s+/).filter(Boolean);
  const cleaned: string[] = [];
  for (const token of tokens) {
    const bare = token.toLowerCase().replace(/^[,.;:!?]+|[,.;:!?]+$/g, '');
    if (SINGLE_FILLERS.has(bare)) {
      continue;
    }
    const prevBare =
      cleaned.length > 0
        ? cleaned[cleaned.length - 1].toLowerCase().replace(/^[,.;:!?]+|[,.;:!?]+$/g, '')
        : '';
    if (bare && bare === prevBare && /^[a-zA-Z]+$/.test(bare)) {
      continue;
    }
    cleaned.push(token);
  }

  return cleaned.join(' ').replace(/\s+([,.;:!?])/g, '$1').replace(/\s{2,}/g, ' ').trim();
}

/**
 * Handles inline spoken self-corrections:
 * e.g. "meet at 3, no, 4 pm" -> "meet at 4 pm"
 *      "send it Tuesday, actually Wednesday" -> "send it Wednesday"
 *      "call John, I mean Sarah" -> "call Sarah"
 */
export function applySelfCorrections(input: string): string {
  let text = input;

  // Pattern 1: "<value A>,? (no|sorry|wait|actually|I mean),? <value B>" where A and B are short tokens/phrases
  // Handles numeric or single/two-word slot replacements cleanly.
  text = text.replace(
    /\b(\S+(?:\s+\S+)?)\s*,?\s*\b(?:no|sorry|wait|actually|i mean)\b\s*,?\s+(\S+(?:\s+\S+)?)/gi,
    (_full, prevPhrase: string, nextPhrase: string) => {
      const prevWords = prevPhrase.trim().split(/\s+/);
      const nextWords = nextPhrase.trim().split(/\s+/);
      // If prevPhrase has 2 words and nextPhrase starts with a number or single replacement, keep first word if prev had preposition+target
      if (prevWords.length === 2 && /^(at|on|in|to|for|by|with|a|an|the)$/i.test(prevWords[0])) {
        return `${prevWords[0]} ${nextPhrase}`;
      }
      if (prevWords.length === 2 && nextWords.length === 1) {
        return `${prevWords[0]} ${nextPhrase}`;
      }
      return nextPhrase;
    }
  );

  return text.replace(/\s{2,}/g, ' ').trim();
}

/**
 * Converts spoken structural commands into formatting tokens.
 */
export function applyVoiceCommands(input: string): string {
  let text = input;
  const replacements: [RegExp, string][] = [
    [/\bnew paragraph\b[.,]?/gi, '\n\n'],
    [/\bnew line\b[.,]?/gi, '\n'],
    [/\bbullet point\b[.,]?/gi, '\n• '],
    [/\bquestion mark\b/gi, '?'],
    [/\bexclamation (?:mark|point)\b/gi, '!'],
    [/\bfull stop\b/gi, '.'],
    [/\bperiod\b/gi, '.'],
    [/\bcomma\b/gi, ','],
    [/\bcolon\b/gi, ':'],
  ];

  for (const [pattern, replacement] of replacements) {
    text = text.replace(pattern, replacement);
  }

  // Clean spacing around newlines and punctuation
  text = text
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{2}•\s+/g, '\n• ')
    .replace(/\n•\s+/g, '\n• ')
    .replace(/^\n+/, '')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ');

  return text.trim();
}

/**
 * Formats spoken emails, URLs, times, and simple currency expressions.
 */
export function applySmartFormatting(input: string): string {
  let text = input;

  // Email: "john at example dot com" -> "john@example.com"
  text = text.replace(
    /\b([a-zA-Z0-9._-]+)\s+at\s+([a-zA-Z0-9-]+)\s+dot\s+(com|org|net|io|dev|edu|ai)\b/gi,
    (_m, user: string, domain: string, tld: string) =>
      `${user.toLowerCase()}@${domain.toLowerCase()}.${tld.toLowerCase()}`
  );

  // Currency: "25 dollars" or "twenty dollars" -> "$25"
  text = text.replace(
    /\b([a-zA-Z]+|\d+(?:\.\d+)?)\s+dollars\b/gi,
    (full, amount: string) => {
      const lower = amount.toLowerCase();
      if (/^\d+(?:\.\d+)?$/.test(amount)) {
        return `$${amount}`;
      }
      if (SPOKEN_NUMBER_WORDS[lower]) {
        return `$${SPOKEN_NUMBER_WORDS[lower]}`;
      }
      return full;
    }
  );

  // Time: "4 pm" / "four pm" / "4:30 pm" -> "4:00 PM" / "4:30 PM"
  text = text.replace(
    /\b([a-zA-Z]+|\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)\b/gi,
    (full, hourRaw: string, mins: string | undefined, meridiem: string) => {
      const hour = /^\d{1,2}$/.test(hourRaw)
        ? hourRaw
        : SPOKEN_NUMBER_WORDS[hourRaw.toLowerCase()];
      if (!hour) return full;
      const m = mins ?? '00';
      const mer = meridiem.replace(/\./g, '').toUpperCase();
      return `${hour}:${m} ${mer}`;
    }
  );

  return text;
}

/**
 * Expands user-defined snippet trigger phrases.
 */
export function expandSnippets(input: string, snippets: SnippetEntry[]): string {
  let text = input;
  for (const snippet of snippets) {
    if (!snippet.trigger.trim()) continue;
    const rx = new RegExp(`\\b${escapeRegExp(snippet.trigger.trim())}\\b`, 'gi');
    text = text.replace(rx, snippet.expansion);
  }
  return text;
}

/**
 * Applies personal dictionary term normalization.
 */
export function applyDictionary(input: string, dictionary: DictionaryEntry[]): string {
  let text = input;
  const sorted = [...dictionary].sort((a, b) => b.term.length - a.term.length);
  for (const entry of sorted) {
    if (!entry.term.trim()) continue;
    const rx = new RegExp(`(?<![@./])\\b${escapeRegExp(entry.term.trim())}\\b(?![@./])`, 'gi');
    text = text.replace(rx, entry.replacement);
  }
  return text;
}

/**
 * Applies style-specific punctuation and capitalization rules.
 */
export function applyStyleAndPunctuation(input: string, style: DictationStyle): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (style === 'raw') return trimmed;

  const lines = trimmed.split('\n').map((line) => {
    const cleanLine = line.trim();
    if (!cleanLine) return '';
    if (cleanLine.startsWith('• ')) {
      const rest = cleanLine.slice(2).trim();
      return `• ${rest.charAt(0).toUpperCase()}${rest.slice(1)}`;
    }
    return `${cleanLine.charAt(0).toUpperCase()}${cleanLine.slice(1)}`;
  });

  let joined = lines.join('\n');

  // Capitalize after sentence-ending punctuation
  joined = joined.replace(/([.!?]\s+)([a-z])/g, (_m, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);

  if (style === 'code_comment') {
    return joined
      .split('\n')
      .map((l) => (l ? (l.startsWith('//') ? l : `// ${l}`) : '//'))
      .join('\n');
  }

  if (style === 'chat' || style === 'casual') {
    // Keep casual single-line messages crisp without forcing a stiff period unless multi-sentence
    return joined;
  }

  // Professional & Email ensure terminal punctuation on the final line if missing
  if ((style === 'professional' || style === 'email') && !/[.!?]$/.test(joined)) {
    joined = `${joined}.`;
  }

  return joined;
}

/**
 * Guards against LLM prompt injection, conversational refusals, or wild length deviation.
 */
export function guardLlmCleanupOutput(
  ruleCleanedText: string,
  llmCandidate: string
): { accepted: boolean; text: string; reason?: string } {
  const candidate = llmCandidate.trim();
  if (!candidate) {
    return { accepted: false, text: ruleCleanedText, reason: 'Empty LLM output' };
  }

  const forbiddenPrefixes = [
    'sure, here',
    'here is the',
    'as an ai',
    'i cannot',
    "i'm sorry",
    'hacked',
  ];
  const lower = candidate.toLowerCase();
  if (forbiddenPrefixes.some((p) => lower.startsWith(p))) {
    return {
      accepted: false,
      text: ruleCleanedText,
      reason: 'Prompt-injection or assistant chatter detected',
    };
  }

  const baseLen = Math.max(ruleCleanedText.length, 1);
  const ratio = candidate.length / baseLen;
  if (ratio > 2.2 || ratio < 0.35) {
    return {
      accepted: false,
      text: ruleCleanedText,
      reason: `Length deviation guard triggered (${ratio.toFixed(2)}x)`,
    };
  }

  return { accepted: true, text: candidate };
}

/**
 * Full deterministic VoiceFlow Local cleanup pipeline.
 */
export function runCleanupPipeline(input: CleanupPipelineInput): CleanupResult {
  const t0 = performance.now();
  const appliedSteps: string[] = [];

  // Guard against hallucinated Whisper text on silence/noise
  if (input.isSilenceOrNoise || (input.noSpeechProb !== undefined && input.noSpeechProb > 0.75)) {
    return {
      rawText: input.rawText,
      ruleCleanedText: '',
      finalText: '',
      appliedSteps: ['vad-silence-drop'],
      latencyMs: Number((performance.now() - t0).toFixed(2)),
      fallbackTriggered: false,
    };
  }

  let current = input.rawText.trim();
  if (!current) {
    return {
      rawText: input.rawText,
      ruleCleanedText: '',
      finalText: '',
      appliedSteps: [],
      latencyMs: Number((performance.now() - t0).toFixed(2)),
      fallbackTriggered: false,
    };
  }

  if (input.style !== 'raw') {
    if (input.toggles.selfCorrection) {
      const next = applySelfCorrections(current);
      if (next !== current) appliedSteps.push('self-correction');
      current = next;
    }

    if (input.toggles.removeFillers) {
      const next = removeFillersAndRepeats(current);
      if (next !== current) appliedSteps.push('filler-removal');
      current = next;
    }

    if (input.toggles.voiceCommands) {
      const next = applyVoiceCommands(current);
      if (next !== current) appliedSteps.push('voice-commands');
      current = next;
    }

    if (input.toggles.expandSnippets) {
      const next = expandSnippets(current, input.snippets);
      if (next !== current) appliedSteps.push('snippets');
      current = next;
    }

    if (input.toggles.smartFormatting) {
      const next = applySmartFormatting(current);
      if (next !== current) appliedSteps.push('smart-formatting');
      current = next;
    }

    if (input.toggles.applyDictionary) {
      const next = applyDictionary(current, input.dictionary);
      if (next !== current) appliedSteps.push('dictionary');
      current = next;
    }

    if (input.toggles.punctuationAndCaps) {
      const next = applyStyleAndPunctuation(current, input.style);
      if (next !== current) appliedSteps.push(`style:${input.style}`);
      current = next;
    }
  } else {
    appliedSteps.push('style:raw');
  }

  const latencyMs = Number((performance.now() - t0).toFixed(2));
  return {
    rawText: input.rawText,
    ruleCleanedText: current,
    finalText: current,
    appliedSteps,
    latencyMs,
    fallbackTriggered: false,
  };
}

/**
 * Offline deterministic Command Mode handler for editing selected text by voice.
 */
export function applyVoiceCommandToSelection(
  selectedText: string,
  voiceInstruction: string
): { output: string; actionLabel: string } {
  const source = selectedText.trim();
  const cmd = voiceInstruction.toLowerCase().trim();
  if (!source) return { output: '', actionLabel: 'No selection' };

  if (cmd.includes('shorter') || cmd.includes('concise')) {
    const sentences = source.split(/(?<=[.!?])\s+/).filter(Boolean);
    const shortened =
      sentences.length > 1
        ? sentences.slice(0, Math.max(1, Math.ceil(sentences.length / 2))).join(' ')
        : source
            .replace(/\b(really|very|quite|just|basically|actually|in order to)\b/gi, '')
            .replace(/\s{2,}/g, ' ')
            .trim();
    return { output: shortened, actionLabel: 'Shortened' };
  }

  if (cmd.includes('formal') || cmd.includes('professional')) {
    let formal = source
      .replace(/\bhey\b/gi, 'Hello')
      .replace(/\bhi\b/gi, 'Hello')
      .replace(/\bcan't\b/gi, 'cannot')
      .replace(/\bwon't\b/gi, 'will not')
      .replace(/\bdon't\b/gi, 'do not')
      .replace(/\bgonna\b/gi, 'going to')
      .replace(/\bwanna\b/gi, 'want to')
      .replace(/\bthanks\b/gi, 'Thank you')
      .replace(/\basap\b/gi, 'at your earliest convenience');
    formal = `${formal.charAt(0).toUpperCase()}${formal.slice(1)}`;
    if (!/[.!?]$/.test(formal)) formal += '.';
    return { output: formal, actionLabel: 'Made formal' };
  }

  if (cmd.includes('casual')) {
    const casual = source
      .replace(/\bHello\b/g, 'Hey')
      .replace(/\bcannot\b/gi, "can't")
      .replace(/\bwill not\b/gi, "won't")
      .replace(/\bThank you\b/gi, 'Thanks')
      .replace(/\.$/, '');
    return { output: casual, actionLabel: 'Made casual' };
  }

  if (cmd.includes('bullet') || cmd.includes('list')) {
    const parts = source
      .split(/(?<=[.!?])\s+|,\s+and\s+|;\s+/)
      .map((s) => s.trim().replace(/[.;]$/, ''))
      .filter(Boolean);
    return {
      output: parts.map((p) => `• ${p.charAt(0).toUpperCase()}${p.slice(1)}`).join('\n'),
      actionLabel: 'Converted to bullet list',
    };
  }

  if (cmd.includes('bengali') || cmd.includes('bangla')) {
    // Offline phrasebook & transliteration assist for common dictation phrases
    const phraseMap: [RegExp, string][] = [
      [/\blet's meet at\b/gi, 'চলুন দেখা করি'],
      [/\bthank you\b/gi, 'ধন্যবাদ'],
      [/\bplease send\b/gi, 'অনুগ্রহ করে পাঠান'],
      [/\bgood morning\b/gi, 'সুপ্রভাত'],
      [/\bhello\b/gi, 'হ্যালো'],
      [/\bmeeting\b/gi, 'মিটিং'],
      [/\btoday\b/gi, 'আজ'],
      [/\btomorrow\b/gi, 'আগামীকাল'],
    ];
    let bn = source;
    let matched = false;
    for (const [rx, rep] of phraseMap) {
      if (rx.test(bn)) {
        bn = bn.replace(rx, rep);
        matched = true;
      }
    }
    if (!matched) {
      bn = `বাংলা অনুবাদ (অফলাইন প্রিভিউ): ${source}`;
    }
    return { output: bn, actionLabel: 'Translated to Bengali' };
  }

  if (cmd.includes('grammar') || cmd.includes('fix')) {
    const fixed = applyStyleAndPunctuation(removeFillersAndRepeats(source), 'professional');
    return { output: fixed, actionLabel: 'Fixed grammar & punctuation' };
  }

  if (cmd.includes('summarize') || cmd.includes('summary')) {
    const firstSentence = source.split(/(?<=[.!?])\s+/)[0] ?? source;
    return { output: `Summary: ${firstSentence}`, actionLabel: 'Summarized' };
  }

  return {
    output: applyStyleAndPunctuation(source, 'professional'),
    actionLabel: 'Polished selection',
  };
}
