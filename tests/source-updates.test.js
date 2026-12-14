import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const { createSourceUpdates, normalizePreferences } = require('../packages/application/sourceUpdates.cjs');
const START = Date.parse('2026-12-12T10:00:00Z');
const MINUTE = 60_000;

function record(mangaId, connectorId = 'mangadex', language = 'multi', seriesId = mangaId) {
  return { mangaId, connectorId, language, seriesId, title: `Titre de ${mangaId}` };
}

function fixture(initialCandidates, check, options = {}) {
  let time = START;
  let values = initialCandidates;
  let stored = options.state || {};
  const callbacks = new Map();
  let nextTimer = 0;
  const timers = {
    setTimeout: (callback, delay) => {
      const handle = ++nextTimer;
      callbacks.set(handle, { callback, due: time + delay });
      return handle;
    },
    clearTimeout: handle => callbacks.delete(handle)
  };
  const notify = vi.fn();
  const service = createSourceUpdates({
    readState: () => stored,
    writeState: state => { stored = structuredClone(state); },
    getCandidates: () => values,
    check, notify, now: () => time, timers, requestGapMs: 0, ...options
  });
  return {
    service, notify, timers,
    stored: () => stored,
    setCandidates: next => { values = next; },
    advance(milliseconds) {
      time += milliseconds;
      for (const [handle, task] of callbacks) {
        if (task.due <= time) {
          callbacks.delete(handle);
          task.callback();
        }
      }
    }
  };
}

describe('centre de mises à jour', () => {
  it('does not request on construction and applies source and language preferences to manual checks', async () => {
    const check = vi.fn(async () => ({ chapters: [
      { id: 'fr', language: 'FR' }, { id: 'fr', language: 'fr' },
      { id: 'existing', language: 'fr', imported: true }, { id: 'eng', language: 'en' },
      { id: 'unknown' }, { id: 'fr-ca', language: 'fr_CA' }
    ] }));
    const { service, notify } = fixture([record('papier'), record('ed', 'mangadex', 'multi', 'papier'),
      record('en', 'mangadex', 'en'), record('elsewhere', 'other')], check);
    service.start();
    expect(check).not.toHaveBeenCalled();
    expect(service.getState().nextCheckAt).toBeNull();
    service.configure({ connectorIds: ['mangadex'], languages: ['FR'], notifications: true });
    const result = await service.run({ manual: true });
    expect(check).toHaveBeenCalledTimes(1);
    expect(check.mock.calls[0][0].mangaId).toBe('papier');
    expect(result.entries).toEqual([expect.objectContaining({ mangaId: 'papier', status: 'ok', newCount: 2 })]);
    expect(result.history).toEqual([{ checkedAt: '2026-12-12T10:00:00.000Z', manual: true, checked: 1, succeeded: 1, failed: 0, newCount: 2 }]);
    expect(notify).toHaveBeenCalledWith({ newCount: 2, seriesCount: 1 });
    service.configure({ languages: ['en'] });
    expect(service.getState().entries).toEqual([]);
    service.stop();
  });

  it('schedules automatic bounded batches, rotates unvisited series and pauses when disabled', async () => {
    const check = vi.fn(async () => ({ newCount: 1 }));
    const { service, advance } = fixture([record('a'), record('b'), record('c')], check, { batchSize: 2 });
    const settings = service.configure({ enabled: true, intervalMinutes: 1 });
    expect(settings.preferences.intervalMinutes).toBe(15);
    service.start();
    expect(service.getState().nextCheckAt).toBe('2026-12-12T10:15:00.000Z');
    advance(15 * MINUTE - 1);
    expect(check).not.toHaveBeenCalled();
    advance(1);
    await service.run();
    expect(check.mock.calls.map(([candidate]) => candidate.mangaId)).toEqual(['a', 'b']);
    expect(service.getState().nextCheckAt).toBe('2026-12-12T10:30:00.000Z');
    advance(15 * MINUTE);
    await service.run();
    expect(check.mock.calls.map(([candidate]) => candidate.mangaId)).toEqual(['a', 'b', 'c', 'a']);
    service.configure({ enabled: false });
    expect(service.getState().nextCheckAt).toBeNull();
    advance(30 * MINUTE);
    expect(check).toHaveBeenCalledTimes(4);
    service.stop();
  });

  it('shares single-flight work and ignores a late answer after shutdown or authorization removal', async () => {
    let release;
    const check = vi.fn(() => new Promise(resolve => { release = resolve; }));
    const { service, notify, setCandidates, stored } = fixture([record('public')], check);
    service.configure({ notifications: true });
    const first = service.run({ manual: true });
    expect(service.run({ manual: true })).toBe(first);
    await vi.waitFor(() => expect(check).toHaveBeenCalledTimes(1));
    setCandidates([]);
    release({ newCount: 7 });
    expect((await first).entries).toEqual([]);
    expect(stored().history).toHaveLength(0);
    expect(notify).not.toHaveBeenCalled();

    setCandidates([record('public')]);
    const again = service.run({ manual: true });
    await vi.waitFor(() => expect(check).toHaveBeenCalledTimes(2));
    const [, { signal }] = check.mock.calls.at(-1);
    service.stop();
    expect(signal.aborted).toBe(true);
    release({ newCount: 8 });
    expect((await again).entries).toEqual([]);
    expect(stored().entries).toEqual({});
  });

  it('persists connector backoff across controller restarts and redacts transport errors', async () => {
    const check = vi.fn(async ({ connectorId }) => {
      if (connectorId === 'limited') throw Object.assign(new Error('private@example.com bearer secret'), { status: 429, retryAfter: '900' });
      return { newCount: 1 };
    });
    const sample = [record('a', 'limited'), record('b', 'limited'), record('c', 'other')];
    const first = fixture(sample, check);
    const view = await first.service.run({ manual: true });
    expect(check.mock.calls.map(([candidate]) => candidate.mangaId)).toEqual(['a', 'c']);
    expect(view.entries).toContainEqual(expect.objectContaining({
      mangaId: 'a', status: 'error', errorCode: 'rate-limit', nextEligibleAt: '2026-12-12T10:15:00.000Z'
    }));
    expect(JSON.stringify(view)).not.toContain('secret');
    const second = fixture(sample, check, { state: first.stored() });
    await second.service.run({ manual: true });
    expect(check).toHaveBeenCalledTimes(2);
    second.advance(15 * MINUTE);
    await second.service.run({ manual: true });
    expect(check.mock.calls.slice(2).map(([candidate]) => candidate.mangaId)).toEqual(['b', 'c']);
  });

  it('notifies for a different chapter at an unchanged count and removes private entries and history from the public view', async () => {
    const check = vi.fn().mockResolvedValueOnce({ chapters: [{ id: 'old', language: 'fr' }] })
      .mockResolvedValueOnce({ chapters: [{ id: 'old', language: 'fr' }] })
      .mockResolvedValueOnce({ chapters: [{ id: 'new', language: 'fr' }] });
    const { service, notify, advance, setCandidates } = fixture([record('a')], check);
    service.configure({ notifications: true });
    await service.run({ manual: true });
    advance(MINUTE);
    await service.run({ manual: true });
    advance(MINUTE);
    await service.run({ manual: true });
    expect(notify).toHaveBeenCalledTimes(2);
    expect(notify.mock.calls).toEqual([[{ newCount: 1, seriesCount: 1 }], [{ newCount: 1, seriesCount: 1 }]]);
    expect(service.getState().history.map(entry => entry.newCount)).toEqual([1, 0, 1]);
    setCandidates([]);
    expect(service.getState()).toMatchObject({ entries: [], history: [], lastCheckAt: null });
  });

  it('normalizes interval and settings and excludes uncontrolled options', () => {
    expect(normalizePreferences({ enabled: true, intervalMinutes: 9e12, languages: ['FR-CA', 'fr_ca'], token: 'secret' }))
      .toEqual({ enabled: true, intervalMinutes: 10_080, connectorIds: [], languages: ['fr-ca'], notifications: false });
  });
});
