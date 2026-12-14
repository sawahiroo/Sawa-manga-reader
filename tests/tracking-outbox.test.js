import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';
const require = createRequire(import.meta.url);
const { createTrackingJob, runTrackingJob, resolveTrackingConflict } = require('../packages/application/trackingOutbox.cjs');

const now = 123_000;
const baseline = { status: 'reading', chapters: 4, volumes: 1, score: 70, updatedAt: '2026-12-01T00:00:00Z' };
const bound = { profileId: 'pilot', providerId: 'anilist', accountId: '86', mangaId: 'series-local', remoteId: '18' };
const create = (desired = { chapters: 6 }, previous = baseline) => createTrackingJob({ ...bound, baseline: previous, desired }, now);

function callbacks(readEntry, updateEntry) {
  return { profileId: bound.profileId, accountId: bound.accountId, readEntry, updateEntry, now };
}

describe('file de suivi', () => {
  it('preserves independent edits and uses a narrow patch after reading the current state', async () => {
    const remote = { ...baseline, score: 95 };
    const update = vi.fn(async (_id, patch) => ({ ...remote, ...patch }));
    const result = await runTrackingJob(create(), callbacks(async () => remote, update));
    expect(update).toHaveBeenCalledExactlyOnceWith(bound.remoteId, { chapters: 6 });
    expect(result).toMatchObject({ status: 'done', attempts: 1, result: { chapters: 6, score: 95 } });
  });

  it('blocks ambiguous chapters and remote deletion until the explicit choice is recorded', async () => {
    const update = vi.fn(async (_id, patch) => ({ ...baseline, ...patch }));
    const options = callbacks(async () => ({ ...baseline, chapters: 5 }), update);
    const result = await runTrackingJob(create(), options);
    expect(update).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: 'conflict', conflict: { fields: ['chapters'], remote: { chapters: 5 } } });
    expect(resolveTrackingConflict(result, 'keep-remote', now)).toMatchObject({ status: 'done', result: { chapters: 5 } });
    const forced = resolveTrackingConflict(result, 'keep-local', now);
    expect((await runTrackingJob(forced, options)).status).toBe('done');
    const deleted = await runTrackingJob(create(), { ...options, readEntry: async () => null });
    expect(deleted).toMatchObject({ status: 'conflict', conflict: { remote: null } });
    expect(resolveTrackingConflict(deleted, 'keep-local', now).desired).toEqual({ chapters: 6, status: 'reading' });
    const changedAgain = await runTrackingJob(forced, { ...options, readEntry: async () => ({ ...baseline, chapters: 7 }) });
    expect(changedAgain.status).toBe('conflict');
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('reconciles an accepted update whose response was lost after restart, and never retries before rate-limit expiry', async () => {
    let remote = baseline;
    const update = vi.fn(async (_id, patch) => {
      remote = { ...remote, ...patch };
      throw Object.assign(new Error('secret must not leave the provider'), { code: 'rate-limit', retryAt: now + 90_000 });
    });
    const options = callbacks(async () => remote, update);
    const result = await runTrackingJob(create(), options);
    expect(result).toMatchObject({ status: 'retry', nextAttemptAt: now + 90_000 });
    expect(JSON.stringify(result)).not.toContain('secret');
    const restored = JSON.parse(JSON.stringify(result));
    expect(await runTrackingJob(restored, { ...options, now: now + 89_999 })).toEqual(restored);
    await expect(runTrackingJob(restored, { ...options, now: now + 90_000 })).resolves.toMatchObject({ status: 'done', result: { chapters: 6 } });
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('scopes every job to its originating account and profile, and requires a status for a new remote entry', async () => {
    const effects = vi.fn();
    const options = callbacks(effects, effects);
    await expect(runTrackingJob(create(), { ...options, profileId: 'other' })).resolves.toMatchObject({ status: 'blocked' });
    await expect(runTrackingJob(create(), { ...options, accountId: '106' })).resolves.toMatchObject({ status: 'blocked' });
    expect(effects).not.toHaveBeenCalled();
    expect(() => create({ chapters: 6 }, null)).toThrow('Choisis un statut');
  });
});
