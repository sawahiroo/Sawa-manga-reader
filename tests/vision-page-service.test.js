import { describe, expect, it, vi } from 'vitest';
import service from '../electron/services/visionPageService.cjs';
import contracts from '../packages/contracts/vision.cjs';

const { createVisionPageService, findManualPage, saveManualPage } = service;
const { parsePanels } = contracts;

const request = {
  requestId: 'test-vision-page', operation: 'panels', chapterId: 'chapter_id', pageIndex: 0,
  options: { direction: 'rtl' }, model: { enabled: false }
};

describe('Vision page service', () => {
  it('caches a result for the exact media, chapter and parameters', async () => {
    const runTask = vi.fn(async () => ({ panels: [] }));
    const vision = createVisionPageService({ runTask });
    const input = { ...request, resolveRaster: async () => ({ binary: new Uint8Array([0, 1]) }) };
    expect(await vision.process(input)).toMatchObject({ cached: false });
    expect(await vision.process(input)).toMatchObject({ cached: true });
    expect(await vision.process({ ...input, options: { direction: 'ltr' } })).toMatchObject({ cached: false });
    expect(await vision.process({ ...input, resolveRaster: async () => ({ binary: new Uint8Array([0, 2]) }) }))
      .toMatchObject({ cached: false });
    expect(runTask).toHaveBeenCalledTimes(3);
  });

  it('interrupts the active request and skips stale cache writes', async () => {
    let start;
    const ready = new Promise(resolve => { start = resolve; });
    const runTask = vi.fn((_operation, _data, { signal }) => new Promise((resolve, reject) => {
      start();
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }));
    const vision = createVisionPageService({ runTask });
    const input = { ...request, resolveRaster: async () => ({ binary: new Uint8Array([8]) }) };
    const pending = vision.process(input);
    await ready;
    const rejected = expect(pending).rejects.toHaveProperty('name', 'AbortError');
    vision.cancel(input.requestId);
    await rejected;
    runTask.mockResolvedValueOnce({ panels: [] });
    expect(await vision.process(input)).toMatchObject({ cached: false });
  });

  it('keeps an explicit empty correction and rejects conflicting revisions', () => {
    const chapter = { id: 'local', contentId: 'legacy' };
    const panel = { id: 'panel1', x: 2, y: 3, width: 30, height: 20 };
    const state = { readerPrefs: { guidedView: { panelMaps: { legacy: { pages: { 0: [panel] } } } } } };
    expect(findManualPage(state, chapter, 0)).toEqual({ panels: [panel], revision: 0, manualOrder: false });
    expect(parsePanels([panel])).toHaveLength(1);
    expect(parsePanels([panel, panel])).toBeNull();
    expect(parsePanels([{ ...panel, x: 90 }])).toBeNull();
    const correction = saveManualPage(state, chapter, 0, { panels: [], revision: 0, manualOrder: true });
    expect(correction).toEqual({ panels: [], revision: 1, manualOrder: true });
    expect(saveManualPage(state, chapter, 0, { panels: [panel], revision: 0, manualOrder: false })).toBe(null);
    expect(findManualPage(state, chapter, 0)).toEqual(correction);
  });
});
