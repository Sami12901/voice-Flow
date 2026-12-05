export type DictationStyle =
  | 'raw'
  | 'casual'
  | 'professional'
  | 'email'
  | 'chat'
  | 'code_comment';

export type LanguageMode = 'auto' | 'en' | 'bn' | 'mixed' | 'hi' | 'ar' | 'es';

export type InsertionMethod = 'sendinput_unicode' | 'clipboard_paste' | 'slow_typing';

export type HistoryRetention = 'off' | '7d' | 'forever';

export type HardwareTier = 'low' | 'mid' | 'high';

export type OverlayState = 'idle' | 'listening' | 'processing' | 'done' | 'error';

export type OverlayPosition = 'bottom_center' | 'bottom_right' | 'top_center';

export interface CleanupToggles {
  removeFillers: boolean;
  selfCorrection: boolean;
  voiceCommands: boolean;
  smartFormatting: boolean;
  punctuationAndCaps: boolean;
  expandSnippets: boolean;
  applyDictionary: boolean;
  llmPolishEnabled: boolean;
}

export interface DictionaryEntry {
  id: string;
  term: string;
  replacement: string;
  weight: number;
  category: 'name' | 'jargon' | 'acronym' | 'bengali';
}

export interface SnippetEntry {
  id: string;
  trigger: string;
  expansion: string;
  usageCount: number;
}

export interface AppProfile {
  id: string;
  appName: string;
  processName: string;
  style: DictationStyle;
  insertionMethod: InsertionMethod;
  notes: string;
}

export interface HistoryEntry {
  id: string;
  ts: number;
  appName: string;
  style: DictationStyle;
  language: LanguageMode;
  modelId: string;
  rawText: string;
  finalText: string;
  durationMs: number;
  wordCount: number;
  wpm: number;
  cleanupLatencyMs: number;
}

export interface ModelSpec {
  id: string;
  name: string;
  family: 'whisper.cpp' | 'vad' | 'llm';
  quantization: string;
  sizeMb: number;
  ramMb: number;
  sha256: string;
  englishQuality: string;
  bengaliQuality: string;
  recommendedTier: HardwareTier;
  downloaded: boolean;
  active: boolean;
}

export interface SettingsConfig {
  theme: 'light' | 'dark';
  pushToTalkHotkey: string;
  commandModeHotkey: string;
  handsFreeDoubleTapMs: number;
  holdThresholdMs: number;
  preRollMs: number;
  vadThresholdDb: number;
  audioFeedback: boolean;
  activeLanguage: LanguageMode;
  translationTarget: 'none' | 'en' | 'bn';
  defaultStyle: DictationStyle;
  insertionMethod: InsertionMethod;
  historyRetention: HistoryRetention;
  encryptHistory: boolean;
  autoStartWindows: boolean;
  overlayPosition: OverlayPosition;
  overlayScale: 'compact' | 'standard';
  modelIdleUnloadMinutes: number;
  ollamaEndpoint: string;
  ollamaModel: string;
  llmTimeoutMs: number;
  cleanup: CleanupToggles;
  onboardingCompleted: boolean;
}

export interface SystemDiagnostics {
  os: string;
  arch: string;
  cpuModel: string;
  cpuCores: number;
  totalRamGb: number;
  freeRamGb: number;
  gpuName: string | null;
  vramGb: number | null;
  recommendedTier: HardwareTier;
  recommendedModelId: string;
  tools: {
    name: string;
    requiredFor: string;
    installed: boolean;
    version: string | null;
    installCommand: string;
  }[];
  checkedAt: string;
}

export interface GoldenFixture {
  id: string;
  title: string;
  category: 'english' | 'bengali' | 'mixed' | 'self_correction' | 'commands' | 'silence' | 'security';
  language: LanguageMode;
  durationMs: number;
  rawTranscript: string;
  expectedClean: string;
  isSilenceOrNoise?: boolean;
  simulatedAudioRms?: number;
}
