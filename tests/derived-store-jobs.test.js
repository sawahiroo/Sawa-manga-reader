import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const {
  JOB_HISTORY_TTL_MS,
  MAX_TERMINAL_JOBS,
  selectTerminalJobIdsToPrune
} = require('../electron/services/derivedStore.cjs');

describe('derived job history retention', () => {
  it('rebuilds OCR terms and clears only expendable media while keeping jobs and source imports', () => {
    const root = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'sawa-derived-rebuild-'));
    const previous = process.env.SAWA_USER_DATA_PATH;
    process.env.SAWA_USER_DATA_PATH = root;
    const derived = require('../electron/services/derivedStore.cjs');
    const storage = require('../electron/services/storage.cjs');
    try {
      derived.upsertJob({ id: 'continued-job', kind: 'scan', status: 'interrupted', requeueable: true });
      derived.upsertOcrPage({ id: 'durable-ocr', pageRef: 'p001', textBody: 'periwinkle archive' });
      derived.removeSearchDocument('ocr:durable-ocr');
      const thumbnail = path.join(storage.getThumbnailDir(), 'thumb.png');
      const expanded = path.join(storage.getCbzCacheDir(), 'page.png');
      const source = path.join(storage.getCacheDir(), 'source-runtime', 'imports', 'pending.txt');
      fs.mkdirSync(path.dirname(source), { recursive: true });
      for (const file of [thumbnail, expanded, source]) fs.writeFileSync(file, 'fixture');
      storage.clearMediaCaches();
      const allMangas = ['first', 'second'].map((id) => ({
        id, locationId: id, contentId: 'identical-series', name: `Shared title ${id}`,
        chapters: [{ id: `chapter-${id}`, locationId: `chapter-${id}`, contentId: 'identical-chapter', name: id }]
      }));
      derived.syncLibrarySnapshot({ allMangas, categories: [] });
      expect(derived.getJob('continued-job')).toMatchObject({ status: 'interrupted', requeueable: true });
      expect(derived.listOcrPages()).toHaveLength(1);
      expect(derived.searchDocuments('periwinkle')).toContainEqual(expect.objectContaining({ id: 'ocr:durable-ocr' }));
      const locations = derived.searchDocuments('shared').filter((doc) => doc.docType === 'manga')
        .map((doc) => doc.itemLocationId).sort();
      expect(locations).toEqual(['first', 'second']);
      expect(derived.readLibrarySnapshot().allMangas).toHaveLength(2);
      expect(fs.existsSync(source)).toBe(true);
      expect(fs.existsSync(thumbnail)).toBe(false);
      expect(fs.existsSync(expanded)).toBe(false);
    } finally {
      derived.closeDerivedStore();
      if (previous === undefined) delete process.env.SAWA_USER_DATA_PATH;
      else process.env.SAWA_USER_DATA_PATH = previous;
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('keeps active jobs and bounds recent terminal history by age and count', () => {
    const now = Date.now();
    const recentTerminal = Array.from({ length: MAX_TERMINAL_JOBS + 5 }, (_, index) => ({
      id: `recent-${index}`,
      status: index % 2 ? 'done' : 'failed',
      endedAt: new Date(now - index * 1_000).toISOString()
    }));
    const expired = {
      id: 'expired',
      status: 'interrupted',
      endedAt: new Date(now - JOB_HISTORY_TTL_MS - 1).toISOString()
    };
    const active = [
      { id: 'running-old', status: 'running', updatedAt: expired.endedAt },
      { id: 'queued-old', status: 'queued', updatedAt: expired.endedAt }
    ];

    const removed = selectTerminalJobIdsToPrune(
      [...recentTerminal, expired, ...active],
      { now, maxTerminalJobs: MAX_TERMINAL_JOBS, maxAgeMs: JOB_HISTORY_TTL_MS }
    );

    expect(removed).toContain('expired');
    expect(removed).not.toContain('running-old');
    expect(removed).not.toContain('queued-old');
    expect(recentTerminal.filter((job) => !removed.includes(job.id))).toHaveLength(MAX_TERMINAL_JOBS);
  });
});
