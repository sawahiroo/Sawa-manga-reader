import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { createNamingPlan } = require('../electron/services/namingPlan.cjs');
const { scanLibrary, makeId } = require('../electron/services/libraryScanner.cjs');

let root;
let source;
let destination;
let edition;
let categories;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'sawa-naming-'));
  source = path.join(root, 'Bibliothèque');
  destination = path.join(root, 'Éditions 日本語');
  edition = path.join(source, 'Étoiles 月');
  await Promise.all([fs.mkdir(edition, { recursive: true }), fs.mkdir(destination)]);
  categories = [{ id: 'source', name: 'Source', path: source }, { id: 'target', name: 'Destination', path: destination }];
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true, maxRetries: 3 });
});

async function addChapter(name) {
  const chapter = path.join(edition, name);
  await fs.mkdir(chapter);
  await fs.writeFile(path.join(chapter, '001.png'), Buffer.from([1, 2, 3, 4]));
  return chapter;
}

function fromCatalog(input, options) {
  const library = scanLibrary({ categories });
  return createNamingPlan(library, { mangaId: library.allMangas[0].id, scope: 'chapters', ...input }, options);
}

describe('simulation de nommage en lecture seule', () => {
  it('preserves Unicode and archive extensions, previews ComicInfo and derives exact scanner references', async () => {
    const archive = path.join(edition, 'Chapitre 01,50.CBZ');
    const comicInfo = path.join(edition, 'Chapitre 01,50.ComicInfo.xml');
    await fs.writeFile(archive, Buffer.from([1, 2, 3]));
    await fs.writeFile(comicInfo, '<ComicInfo />');
    const template = 'Cafe\u0301 月 {numero}';
    const result = await fromCatalog({ template });
    const target = path.join(edition, 'Café 月 1.5.CBZ');
    expect(result.plan.counts).toEqual({ ready: 1, blocked: 0, unchanged: 0 });
    expect(result.plan.rows[0]).toMatchObject({
      source: archive, destination: target, references: [{ fromId: makeId('chapter', archive), toId: makeId('chapter', target) }],
      companions: [{ source: comicInfo, destination: path.join(edition, 'Café 月 1.5.ComicInfo.xml') }]
    });
    expect(await fs.readdir(edition)).toEqual(expect.arrayContaining(['Chapitre 01,50.CBZ', 'Chapitre 01,50.ComicInfo.xml']));
    expect(await fs.readFile(archive)).toEqual(Buffer.from([1, 2, 3]));
    expect((await fromCatalog({ template })).plan.fingerprint).toBe(result.plan.fingerprint);
  });

  it('blocks occupied Unicode/case-equivalent targets and duplicate proposals', async () => {
    await addChapter('Chapitre 1.5');
    await addChapter('Chapitre 1,50 - copie');
    await fs.writeFile(path.join(edition, 'CAFE\u0301 1.5'), 'unindexed collision');
    const { plan } = await fromCatalog({ template: 'Café {numero}' });
    expect(plan.counts).toEqual({ ready: 0, blocked: 2, unchanged: 0 });
    for (const row of plan.rows) expect(row.issues.map(issue => issue.code)).toEqual(expect.arrayContaining(['EXISTING_COLLISION', 'BATCH_COLLISION']));
    expect(await fs.readFile(path.join(edition, 'CAFE\u0301 1.5'), 'utf8')).toBe('unindexed collision');
  });

  it('rejects traversal, reserved names, missing values and linked paths', async () => {
    const chapter = await addChapter('Prologue');
    expect(await fromCatalog({ template: '../{nom}' })).toEqual({ ok: false, error: 'INVALID_TEMPLATE' });
    expect((await fromCatalog({ template: 'CON' })).plan.rows[0].issues).toContainEqual({ code: 'INVALID_NAME' });
    expect((await fromCatalog({ template: 'Chapitre {numero}' })).plan.rows[0].issues).toContainEqual({ code: 'MISSING_VALUE', detail: 'numero' });
    const link = path.join(edition, 'Chapitre 8');
    await fs.symlink(chapter, link, process.platform === 'win32' ? 'junction' : 'dir');
    const library = scanLibrary({ categories });
    const manga = library.allMangas[0];
    manga.chapters[0] = { ...manga.chapters[0], path: link };
    const { plan } = await createNamingPlan(library, { mangaId: manga.id, scope: 'chapters', template: 'Nouveau {nom}' });
    expect(plan.rows[0].issues).toContainEqual({ code: 'LINK' });
  });

  it('reports the cross-volume capacity and maps a whole series without changing its original tree', async () => {
    const chapter = await addChapter('Chapitre 1');
    const io = { ...fs, lstat: async (target) => {
      const stat = await fs.lstat(target);
      if (target === destination) stat.dev += 1;
      return stat;
    }, statfs: async () => ({ bsize: 1n, bavail: 3n }) };
    const { plan } = await fromCatalog({ scope: 'series', template: 'Tome japonais 月', destinationCategoryId: 'target' }, { io });
    const target = path.join(destination, 'Tome japonais 月');
    expect(plan.rows[0]).toMatchObject({ crossVolume: true, status: 'blocked', issues: [{ code: 'INSUFFICIENT_SPACE' }], references: [
      { kind: 'manga', fromPath: edition, toPath: target },
      { kind: 'chapter', fromPath: chapter, toPath: path.join(target, 'Chapitre 1') }
    ] });
    expect(plan.space).toEqual([{ directory: await fs.realpath(destination), requiredBytes: '4', availableBytes: '3' }]);
    expect(await fs.readdir(destination)).toEqual([]);
    expect(await fs.readFile(path.join(chapter, '001.png'))).toEqual(Buffer.from([1, 2, 3, 4]));
  });

  it('marks a case-only candidate, treats an identical path as unchanged and keeps private entries out of the plan', async () => {
    await addChapter('Chapitre 1');
    const casePlan = (await fromCatalog({ template: 'CHAPITRE {numero}' })).plan;
    expect(casePlan.rows[0]).toMatchObject({ caseOnly: true, status: 'ready' });
    const samePlan = (await fromCatalog({ template: '{nom}' })).plan;
    expect(samePlan.rows[0]).toMatchObject({ status: 'unchanged', references: [] });
    const library = scanLibrary({ categories });
    const manga = library.allMangas[0];
    manga.isPrivate = true;
    await expect(createNamingPlan(library, { mangaId: manga.id, scope: 'series', template: '{nom}' }))
      .resolves.toEqual({ ok: false, error: 'SELECTION_UNAVAILABLE' });
  });
});
