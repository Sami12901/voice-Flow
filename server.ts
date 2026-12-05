import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { collectSystemDiagnostics } from './src/server/diagnostics';
import { VoiceFlowStore } from './src/server/db';

const PORT = 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const store = new VoiceFlowStore();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'voiceflow-local' });
  });

  app.get('/api/system-check', (_req, res) => {
    res.json(collectSystemDiagnostics());
  });

  app.get('/api/bootstrap', (_req, res) => {
    res.json({
      settings: store.getSettings(),
      history: store.listHistory(),
      dictionary: store.listDictionary(),
      snippets: store.listSnippets(),
      appProfiles: store.listAppProfiles(),
      models: store.listModels(),
    });
  });

  app.put('/api/settings', (req, res) => {
    const updated = store.saveSettings(req.body);
    res.json(updated);
  });

  app.post('/api/history', (req, res) => {
    const saved = store.addHistory(req.body);
    res.status(201).json({ saved });
  });

  app.delete('/api/history/:id', (req, res) => {
    store.deleteHistory(req.params.id);
    res.json({ ok: true });
  });

  app.post('/api/dictionary', (req, res) => {
    const entry = store.upsertDictionary(req.body);
    res.status(201).json(entry);
  });

  app.delete('/api/dictionary/:id', (req, res) => {
    store.deleteDictionary(req.params.id);
    res.json({ ok: true });
  });

  app.post('/api/snippets', (req, res) => {
    const entry = store.upsertSnippet(req.body);
    res.status(201).json(entry);
  });

  app.delete('/api/snippets/:id', (req, res) => {
    store.deleteSnippet(req.params.id);
    res.json({ ok: true });
  });

  app.put('/api/app-profiles/:id', (req, res) => {
    store.updateAppProfile(req.params.id, req.body);
    res.json({ ok: true });
  });

  app.post('/api/models/:id/download', (req, res) => {
    store.setModelDownloaded(req.params.id, true);
    res.json({ ok: true, models: store.listModels() });
  });

  app.post('/api/models/:id/activate', (req, res) => {
    store.activateModel(req.params.id);
    res.json({ ok: true, models: store.listModels() });
  });

  app.post('/api/privacy/wipe', (_req, res) => {
    store.wipeAllData();
    res.json({ ok: true });
  });

  app.get('/api/export-windows-kit', async (_req, res) => {
    try {
      const { execFile } = await import('node:child_process');
      const { promisify } = await import('node:util');
      const fs = await import('node:fs/promises');
      const os = await import('node:os');
      const execFileAsync = promisify(execFile);

      const tmpZip = path.join(os.tmpdir(), `voiceflow-local-windows-kit-${Date.now()}.zip`);
      const pyScript = `
import os, sys, zipfile
root = os.getcwd()
out_zip = sys.argv[1]
skip_dirs = {'node_modules', 'dist', 'data', '.git', '.playwright-cli', '.playwright', '.aistudio', 'aistudio', 'target', 'android', 'release-android', 'dist-release'}
skip_files = {'bun.lock', 'package-lock.json', 'voiceflow-local-windows-kit.zip'}
with zipfile.ZipFile(out_zip, 'w', zipfile.ZIP_DEFLATED) as zf:
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in skip_dirs]
        for fname in filenames:
            if fname in skip_files or fname.endswith('.db') or fname.endswith('.log'):
                continue
            full = os.path.join(dirpath, fname)
            rel = os.path.relpath(full, root)
            zf.write(full, os.path.join('voiceflow-local', rel))
`;
      await execFileAsync('python3', ['-c', pyScript, tmpZip], { cwd: process.cwd() });
      const buf = await fs.readFile(tmpZip);
      await fs.unlink(tmpZip).catch(() => undefined);

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="voiceflow-local-windows-kit.zip"');
      res.setHeader('Content-Length', String(buf.length));
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(buf);
    } catch (err) {
      console.error('Failed to build Windows kit zip:', err);
      res.status(500).json({ error: 'Could not package Windows kit zip' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VoiceFlow Local listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VoiceFlow Local server:', err);
  process.exit(1);
});
