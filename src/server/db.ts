import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_APP_PROFILES,
  DEFAULT_DICTIONARY,
  DEFAULT_MODELS,
  DEFAULT_SETTINGS,
  DEFAULT_SNIPPETS,
  SEED_HISTORY,
} from '../core/fixtures';
import type {
  AppProfile,
  DictionaryEntry,
  HistoryEntry,
  ModelSpec,
  SettingsConfig,
  SnippetEntry,
} from '../core/types';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'voiceflow.db');

export class VoiceFlowStore {
  private db: DatabaseSync;

  constructor(dbPath = DB_PATH) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.migrate();
    this.seedDefaults();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        k TEXT PRIMARY KEY,
        v TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS history (
        id TEXT PRIMARY KEY,
        ts INTEGER NOT NULL,
        app_name TEXT NOT NULL,
        style TEXT NOT NULL,
        language TEXT NOT NULL,
        model_id TEXT NOT NULL,
        raw_text TEXT NOT NULL,
        final_text TEXT NOT NULL,
        duration_ms INTEGER NOT NULL,
        word_count INTEGER NOT NULL,
        wpm INTEGER NOT NULL,
        cleanup_latency_ms REAL NOT NULL
      );

      CREATE TABLE IF NOT EXISTS dictionary (
        id TEXT PRIMARY KEY,
        term TEXT NOT NULL,
        replacement TEXT NOT NULL,
        weight REAL NOT NULL,
        category TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS snippets (
        id TEXT PRIMARY KEY,
        trigger TEXT NOT NULL,
        expansion TEXT NOT NULL,
        usage_count INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS app_profiles (
        id TEXT PRIMARY KEY,
        app_name TEXT NOT NULL,
        process_name TEXT NOT NULL,
        style TEXT NOT NULL,
        insertion_method TEXT NOT NULL,
        notes TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS models (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        family TEXT NOT NULL,
        quantization TEXT NOT NULL,
        size_mb INTEGER NOT NULL,
        ram_mb INTEGER NOT NULL,
        sha256 TEXT NOT NULL,
        english_quality TEXT NOT NULL,
        bengali_quality TEXT NOT NULL,
        recommended_tier TEXT NOT NULL,
        downloaded INTEGER NOT NULL,
        active INTEGER NOT NULL
      );
    `);

    const row = this.db.prepare('SELECT COUNT(*) as c FROM schema_migrations').get() as { c: number };
    if (row.c === 0) {
      this.db
        .prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')
        .run(1, Date.now());
    }
  }

  private seedDefaults(): void {
    const hasSettings = this.db
      .prepare('SELECT COUNT(*) as c FROM settings')
      .get() as { c: number };
    if (hasSettings.c === 0) {
      this.saveSettings(DEFAULT_SETTINGS);
    }

    const hasDict = this.db.prepare('SELECT COUNT(*) as c FROM dictionary').get() as { c: number };
    if (hasDict.c === 0) {
      const stmt = this.db.prepare(
        'INSERT INTO dictionary (id, term, replacement, weight, category) VALUES (?, ?, ?, ?, ?)'
      );
      for (const d of DEFAULT_DICTIONARY) {
        stmt.run(d.id, d.term, d.replacement, d.weight, d.category);
      }
    }

    const hasSnippets = this.db.prepare('SELECT COUNT(*) as c FROM snippets').get() as { c: number };
    if (hasSnippets.c === 0) {
      const stmt = this.db.prepare(
        'INSERT INTO snippets (id, trigger, expansion, usage_count) VALUES (?, ?, ?, ?)'
      );
      for (const s of DEFAULT_SNIPPETS) {
        stmt.run(s.id, s.trigger, s.expansion, s.usageCount);
      }
    }

    const hasApps = this.db
      .prepare('SELECT COUNT(*) as c FROM app_profiles')
      .get() as { c: number };
    if (hasApps.c === 0) {
      const stmt = this.db.prepare(
        'INSERT INTO app_profiles (id, app_name, process_name, style, insertion_method, notes) VALUES (?, ?, ?, ?, ?, ?)'
      );
      for (const a of DEFAULT_APP_PROFILES) {
        stmt.run(a.id, a.appName, a.processName, a.style, a.insertionMethod, a.notes);
      }
    }

    const hasModels = this.db.prepare('SELECT COUNT(*) as c FROM models').get() as { c: number };
    if (hasModels.c === 0) {
      const stmt = this.db.prepare(
        `INSERT INTO models (id, name, family, quantization, size_mb, ram_mb, sha256, english_quality, bengali_quality, recommended_tier, downloaded, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const m of DEFAULT_MODELS) {
        stmt.run(
          m.id,
          m.name,
          m.family,
          m.quantization,
          m.sizeMb,
          m.ramMb,
          m.sha256,
          m.englishQuality,
          m.bengaliQuality,
          m.recommendedTier,
          m.downloaded ? 1 : 0,
          m.active ? 1 : 0
        );
      }
    }

    const hasHistory = this.db.prepare('SELECT COUNT(*) as c FROM history').get() as { c: number };
    if (hasHistory.c === 0) {
      for (const h of SEED_HISTORY) {
        this.addHistory(h, true);
      }
    }
  }

  getSettings(): SettingsConfig {
    const row = this.db.prepare('SELECT v FROM settings WHERE k = ?').get('config') as
      | { v: string }
      | undefined;
    if (!row) return DEFAULT_SETTINGS;
    try {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(row.v) };
    } catch {
      return DEFAULT_SETTINGS;
    }
  }

  saveSettings(config: SettingsConfig): SettingsConfig {
    this.db
      .prepare(
        'INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v'
      )
      .run('config', JSON.stringify(config));
    this.enforceRetention(config.historyRetention);
    return config;
  }

  private enforceRetention(retention: SettingsConfig['historyRetention']): void {
    if (retention === 'off') {
      this.db.prepare('DELETE FROM history').run();
    } else if (retention === '7d') {
      const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
      this.db.prepare('DELETE FROM history WHERE ts < ?').run(cutoff);
    }
  }

  listHistory(): HistoryEntry[] {
    const rows = this.db
      .prepare('SELECT * FROM history ORDER BY ts DESC LIMIT 250')
      .all() as Array<{
      id: string;
      ts: number;
      app_name: string;
      style: HistoryEntry['style'];
      language: HistoryEntry['language'];
      model_id: string;
      raw_text: string;
      final_text: string;
      duration_ms: number;
      word_count: number;
      wpm: number;
      cleanup_latency_ms: number;
    }>;

    return rows.map((r) => ({
      id: r.id,
      ts: r.ts,
      appName: r.app_name,
      style: r.style,
      language: r.language,
      modelId: r.model_id,
      rawText: r.raw_text,
      finalText: r.final_text,
      durationMs: r.duration_ms,
      wordCount: r.word_count,
      wpm: r.wpm,
      cleanupLatencyMs: r.cleanup_latency_ms,
    }));
  }

  addHistory(entry: HistoryEntry, forceSeed = false): HistoryEntry | null {
    const settings = this.getSettings();
    if (!forceSeed && settings.historyRetention === 'off') {
      return null;
    }
    this.db
      .prepare(
        `INSERT INTO history (id, ts, app_name, style, language, model_id, raw_text, final_text, duration_ms, word_count, wpm, cleanup_latency_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        entry.id,
        entry.ts,
        entry.appName,
        entry.style,
        entry.language,
        entry.modelId,
        entry.rawText,
        entry.finalText,
        entry.durationMs,
        entry.wordCount,
        entry.wpm,
        entry.cleanupLatencyMs
      );
    return entry;
  }

  deleteHistory(id: string): void {
    this.db.prepare('DELETE FROM history WHERE id = ?').run(id);
  }

  listDictionary(): DictionaryEntry[] {
    return this.db.prepare('SELECT * FROM dictionary ORDER BY weight DESC, term ASC').all() as unknown as DictionaryEntry[];
  }

  upsertDictionary(entry: DictionaryEntry): DictionaryEntry {
    this.db
      .prepare(
        `INSERT INTO dictionary (id, term, replacement, weight, category)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET term = excluded.term, replacement = excluded.replacement, weight = excluded.weight, category = excluded.category`
      )
      .run(entry.id, entry.term, entry.replacement, entry.weight, entry.category);
    return entry;
  }

  deleteDictionary(id: string): void {
    this.db.prepare('DELETE FROM dictionary WHERE id = ?').run(id);
  }

  listSnippets(): SnippetEntry[] {
    const rows = this.db
      .prepare('SELECT * FROM snippets ORDER BY trigger ASC')
      .all() as Array<{
      id: string;
      trigger: string;
      expansion: string;
      usage_count: number;
    }>;
    return rows.map((r) => ({
      id: r.id,
      trigger: r.trigger,
      expansion: r.expansion,
      usageCount: r.usage_count,
    }));
  }

  upsertSnippet(entry: SnippetEntry): SnippetEntry {
    this.db
      .prepare(
        `INSERT INTO snippets (id, trigger, expansion, usage_count)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET trigger = excluded.trigger, expansion = excluded.expansion, usage_count = excluded.usage_count`
      )
      .run(entry.id, entry.trigger, entry.expansion, entry.usageCount);
    return entry;
  }

  deleteSnippet(id: string): void {
    this.db.prepare('DELETE FROM snippets WHERE id = ?').run(id);
  }

  listAppProfiles(): AppProfile[] {
    const rows = this.db.prepare('SELECT * FROM app_profiles').all() as Array<{
      id: string;
      app_name: string;
      process_name: string;
      style: AppProfile['style'];
      insertion_method: AppProfile['insertionMethod'];
      notes: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      appName: r.app_name,
      processName: r.process_name,
      style: r.style,
      insertionMethod: r.insertion_method,
      notes: r.notes,
    }));
  }

  updateAppProfile(
    id: string,
    patch: Pick<AppProfile, 'style' | 'insertionMethod'>
  ): void {
    this.db
      .prepare('UPDATE app_profiles SET style = ?, insertion_method = ? WHERE id = ?')
      .run(patch.style, patch.insertionMethod, id);
  }

  listModels(): ModelSpec[] {
    const rows = this.db.prepare('SELECT * FROM models').all() as Array<{
      id: string;
      name: string;
      family: ModelSpec['family'];
      quantization: string;
      size_mb: number;
      ram_mb: number;
      sha256: string;
      english_quality: string;
      bengali_quality: string;
      recommended_tier: ModelSpec['recommendedTier'];
      downloaded: number;
      active: number;
    }>;
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      family: r.family,
      quantization: r.quantization,
      sizeMb: r.size_mb,
      ramMb: r.ram_mb,
      sha256: r.sha256,
      englishQuality: r.english_quality,
      bengaliQuality: r.bengali_quality,
      recommendedTier: r.recommended_tier,
      downloaded: Boolean(r.downloaded),
      active: Boolean(r.active),
    }));
  }

  setModelDownloaded(id: string, downloaded: boolean): void {
    this.db
      .prepare('UPDATE models SET downloaded = ? WHERE id = ?')
      .run(downloaded ? 1 : 0, id);
  }

  activateModel(id: string): void {
    const target = this.db
      .prepare('SELECT family FROM models WHERE id = ?')
      .get(id) as { family: string } | undefined;
    if (!target) return;
    this.db
      .prepare('UPDATE models SET active = 0 WHERE family = ?')
      .run(target.family);
    this.db
      .prepare('UPDATE models SET active = 1, downloaded = 1 WHERE id = ?')
      .run(id);
  }

  wipeAllData(): void {
    this.db.exec('DELETE FROM history; DELETE FROM dictionary; DELETE FROM snippets;');
    this.saveSettings({ ...DEFAULT_SETTINGS, onboardingCompleted: true });
  }
}
