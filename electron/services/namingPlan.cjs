const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { analyzeChapterSequence } = require('../../packages/domain/chapterSequence.cjs');
const { parseNamingTemplate, renderNamingTemplate, portableNameKey } = require('../../packages/domain/namingTemplate.cjs');
const { makeId, makeLocationId } = require('./libraryScanner.cjs');
const { isPathInside, normalizePath } = require('./relocation.cjs');
const { checkNamingPermissions } = require('./namingPermissions.cjs');

const MAX_CHAPTERS = 1000;
const MAX_TREE_ENTRIES = 50000;

function issue(code, detail) {
  return detail ? { code, detail } : { code };
}

function flag(row, code, detail) {
  if (!row.issues.some((item) => item.code === code && item.detail === detail)) row.issues.push(issue(code, detail));
}

function fileError(code) {
  return Object.assign(new Error(code), { code });
}

function issueForIo(error, role) {
  if (['EACCES', 'EPERM', 'EROFS'].includes(error?.code)) return `${role}_PERMISSION`;
  if (error?.code === 'ENOENT') return `${role}_MISSING`;
  if (['LINK', 'OUTSIDE_ROOT', 'UNSUPPORTED_ENTRY', 'TREE_LIMIT'].includes(error?.code)) return error.code;
  return `${role}_UNAVAILABLE`;
}

function stamp(stat) {
  return [stat.dev, stat.ino, stat.mode, stat.size, stat.mtimeMs, stat.ctimeMs];
}

function memoizeIo(operation) {
  const pending = new Map();
  return (key) => {
    if (!pending.has(key)) pending.set(key, operation(key));
    return pending.get(key);
  };
}

function inspectLibraryPaths(io) {
  const lstat = memoizeIo((target) => io.lstat(target));
  const realpath = memoizeIo((target) => io.realpath(target));
  const siblings = memoizeIo(async (parent) => {
    const index = new Map();
    for (const name of await io.readdir(parent)) {
      const key = portableNameKey(name);
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(name);
    }
    return index;
  });

  async function inspect(root, target, { allowRoot = false } = {}) {
    if (!path.isAbsolute(root) || !path.isAbsolute(target) || !isPathInside(target, root)
      || (!allowRoot && normalizePath(root) === normalizePath(target))) throw fileError('OUTSIDE_ROOT');
    const rootStat = await lstat(root);
    if (rootStat.isSymbolicLink()) throw fileError('LINK');
    if (!rootStat.isDirectory()) throw fileError('UNSUPPORTED_ENTRY');
    let cursor = root;
    let stat = rootStat;
    for (const part of path.relative(root, target).split(path.sep).filter(Boolean)) {
      cursor = path.join(cursor, part);
      stat = await lstat(cursor);
      if (stat.isSymbolicLink()) throw fileError('LINK');
    }
    const real = await realpath(target);
    if (!isPathInside(real, await realpath(root))) throw fileError('OUTSIDE_ROOT');
    return { stat, real };
  }

  return { inspect, siblings };
}

async function estimateCopy(source, io) {
  let required = 0n;
  let count = 0;
  const fingerprint = createHash('sha256');
  const pending = [source];
  while (pending.length) {
    const target = pending.pop();
    if (++count > MAX_TREE_ENTRIES) throw fileError('TREE_LIMIT');
    const stat = await io.lstat(target);
    if (stat.isSymbolicLink()) throw fileError('LINK');
    fingerprint.update(JSON.stringify([path.relative(source, target), stamp(stat)]));
    if (stat.isDirectory()) {
      const names = (await io.readdir(target)).sort();
      if (count + pending.length + names.length > MAX_TREE_ENTRIES) throw fileError('TREE_LIMIT');
      pending.push(...names.map(name => path.join(target, name)));
    } else if (stat.isFile()) {
      await io.access(target, fs.constants.R_OK);
      required += BigInt(stat.size);
    } else {
      throw fileError('UNSUPPORTED_ENTRY');
    }
  }
  return { required, stamp: fingerprint.digest('hex') };
}

function reference(kind, source, target) {
  return {
    kind, fromId: source.id, toId: makeId(kind, source.isOneShot ? `${target}::oneshot` : target),
    fromLocationId: source.locationId || makeLocationId(source.path), toLocationId: makeLocationId(target),
    contentId: source.contentId || null, fromPath: source.path, toPath: target
  };
}

function planReferences(row, entry, manga, scope) {
  if (scope === 'chapters') return [reference('chapter', entry, row.destination)];
  const refs = [reference('manga', manga, row.destination)];
  for (const chapter of manga.chapters) {
    if (!isPathInside(chapter.path, manga.path)) {
      flag(row, 'REFERENCE_OUTSIDE_SERIES');
      continue;
    }
    refs.push(reference('chapter', chapter, path.join(row.destination, path.relative(manga.path, chapter.path))));
  }
  return refs;
}

function groupedChecks(rows, occupied, keyOf, check) {
  const planned = new Map();
  for (const row of rows) {
    for (const item of check.items(row)) {
      const key = keyOf(item);
      if (!planned.has(key)) planned.set(key, []);
      planned.get(key).push(row);
      if (occupied?.has(key) && item.fromId !== item.toId) flag(row, check.existing);
    }
  }
  for (const group of planned.values()) {
    if (group.length > 1) for (const row of group) flag(row, check.duplicate);
  }
}

async function inspectOperation(row, operation, roots, inspections, io) {
  const { source, destination, directory } = operation;
  const maxPath = process.platform === 'win32' ? 32760 : 4095;
  const pathLength = process.platform === 'win32' ? destination.length : Buffer.byteLength(destination, 'utf8');
  if (pathLength > maxPath || Buffer.byteLength(path.basename(destination), 'utf8') > 255) {
    flag(row, 'NAME_TOO_LONG');
    return null;
  }
  let sourceEntry;
  let sourceParent;
  let destinationParent;
  try {
    sourceEntry = await inspections.inspect(roots.source, source);
    sourceParent = await inspections.inspect(roots.source, path.dirname(source), { allowRoot: true });
    if (directory ? !sourceEntry.stat.isDirectory() : !sourceEntry.stat.isFile()) throw fileError('UNSUPPORTED_ENTRY');
  } catch (error) {
    flag(row, issueForIo(error, 'SOURCE'));
    return null;
  }
  if (sourceEntry.stat.dev !== sourceParent.stat.dev) flag(row, 'SOURCE_MOUNT_POINT');
  try {
    destinationParent = await inspections.inspect(roots.destination, path.dirname(destination), { allowRoot: true });
    if (!destinationParent.stat.isDirectory()) throw fileError('UNSUPPORTED_ENTRY');
    if (directory && isPathInside(destinationParent.real, sourceEntry.real)) throw fileError('OUTSIDE_ROOT');
    const names = await inspections.siblings(destinationParent.real);
    const sameParent = normalizePath(sourceParent.real) === normalizePath(destinationParent.real);
    const key = portableNameKey(path.basename(destination));
    const others = (names.get(key) || []).filter(name => !(sameParent && name === path.basename(source)));
    if (others.length) flag(row, 'EXISTING_COLLISION');
    if (sameParent && portableNameKey(path.basename(source)) === key) row.caseOnly = true;
    operation.destinationKey = JSON.stringify([normalizePath(destinationParent.real), key]);
  } catch (error) {
    flag(row, issueForIo(error, 'DESTINATION'));
    return null;
  }
  operation.stamp = stamp(sourceEntry.stat);
  if (sourceEntry.stat.dev !== destinationParent.stat.dev) {
    row.crossVolume = true;
    try {
      const { required, stamp: treeStamp } = await estimateCopy(sourceEntry.real, io);
      operation.copy = { required, stamp: treeStamp, destinationParent: destinationParent.real };
    } catch (error) {
      flag(row, issueForIo(error, 'SOURCE'));
    }
  }
  return {
    row, source: sourceEntry.real, sourceParent: sourceParent.real, destinationParent: destinationParent.real, directory,
    parentStat: sourceParent.stat, sourceStat: sourceEntry.stat
  };
}

async function checkSpace(rows, io) {
  const volumes = new Map();
  for (const row of rows) {
    for (const { copy } of row.operations) {
      if (!copy) continue;
      if (!volumes.has(copy.destinationParent)) volumes.set(copy.destinationParent, { required: 0n, rows: new Set() });
      const volume = volumes.get(copy.destinationParent);
      volume.required += copy.required;
      volume.rows.add(row);
    }
  }
  const estimates = [];
  for (const [directory, volume] of volumes) {
    let available = null;
    try {
      const stat = await io.statfs(directory, { bigint: true });
      available = stat.bavail * stat.bsize;
      if (available < volume.required) for (const row of volume.rows) flag(row, 'INSUFFICIENT_SPACE');
    } catch (_error) {
      for (const row of volume.rows) flag(row, 'SPACE_UNKNOWN');
    }
    estimates.push({ directory, requiredBytes: String(volume.required), availableBytes: available === null ? null : String(available) });
  }
  return estimates;
}

async function createNamingPlan(library, input, { io = fs.promises, checkPermissions = checkNamingPermissions, forExecution = false } = {}) {
  const { mangaId, scope, template, destinationCategoryId = '' } = input || {};
  if (typeof mangaId !== 'string' || mangaId.length > 160 || !['series', 'chapters'].includes(scope)
    || typeof destinationCategoryId !== 'string' || destinationCategoryId.length > 160 || (scope === 'chapters' && destinationCategoryId)) {
    return { ok: false, error: 'INVALID_REQUEST' };
  }
  const parsed = parseNamingTemplate(template);
  if (parsed.error) return { ok: false, error: parsed.error };
  const manga = library.allMangas.find(item => item.id === mangaId && !item.isPrivate);
  const sourceCategory = library.categories.find(item => item.id === manga?.categoryId);
  const destinationCategory = destinationCategoryId ? library.categories.find(item => item.id === destinationCategoryId) : sourceCategory;
  if (!manga || !sourceCategory || !destinationCategory) return { ok: false, error: 'SELECTION_UNAVAILABLE' };
  if ([sourceCategory, destinationCategory].some(category => category.unavailable || category.exists === false)
    || manga.unavailable || manga.readOnly || manga.categoryUnavailable) return { ok: false, error: 'SELECTION_UNAVAILABLE' };
  if (manga.chapters.length > MAX_CHAPTERS) return { ok: false, error: 'PLAN_LIMIT' };

  const edition = manga.chapterNumbering ? manga : { ...manga, ...analyzeChapterSequence(manga.chapters) };
  const entries = scope === 'series' ? [edition] : edition.chapters;
  const roots = { source: sourceCategory.path, destination: destinationCategory.path };
  const inspections = inspectLibraryPaths(io);
  const rows = [];
  const checks = [];
  for (const entry of entries) {
    const row = { id: entry.id, source: entry.path, destination: null, references: [], issues: [], operations: [] };
    rows.push(row);
    if (scope === 'chapters' && (entry.isOneShot || !isPathInside(entry.path, manga.path)
      || normalizePath(manga.path) === normalizePath(entry.path))) {
      flag(row, entry.isOneShot ? 'SINGLE_CHAPTER_FOLDER' : 'OUTSIDE_ROOT');
      continue;
    }
    const numbering = entry.numbering;
    const directory = scope === 'series' || entry.containerType === 'folder';
    const extension = directory ? '' : path.extname(entry.path);
    const proposed = renderNamingTemplate(parsed, {
      serie: manga.displayTitle || manga.name, nom: entry.name, titre: scope === 'series' ? manga.displayTitle || manga.name : entry.comicInfo?.title || entry.name,
      numero: numbering?.ambiguous ? null : numbering?.number, tome: numbering?.ambiguous ? null : numbering?.volume,
      langue: numbering?.language, partie: numbering?.part
    }, extension);
    if (proposed.error) {
      flag(row, proposed.error, proposed.detail);
      continue;
    }
    const parent = scope === 'series' ? destinationCategory.path : path.dirname(entry.path);
    row.destination = path.join(parent, proposed.name);
    if (row.source === row.destination) {
      try {
        const { stat } = await inspections.inspect(roots.source, row.source);
        if (directory ? !stat.isDirectory() : !stat.isFile()) throw fileError('UNSUPPORTED_ENTRY');
      } catch (error) {
        flag(row, issueForIo(error, 'SOURCE'));
      }
      continue;
    }
    row.references = planReferences(row, entry, manga, scope);
    const operation = { source: row.source, destination: row.destination, directory };
    row.operations.push(operation);
    const check = await inspectOperation(row, operation, roots, inspections, io);
    if (!check) continue;
    checks.push(check);
    if (directory) continue;
    try {
      const names = await inspections.siblings(check.sourceParent);
      const sidecars = names.get(portableNameKey(`${path.basename(row.source, extension)}.ComicInfo.xml`)) || [];
      if (sidecars.length > 1) flag(row, 'SIDECAR_COLLISION');
      if (sidecars.length === 1) {
        const sidecar = { source: path.join(path.dirname(row.source), sidecars[0]),
          destination: path.join(parent, `${path.basename(row.destination, extension)}.ComicInfo.xml`), directory: false };
        if (sidecar.source === sidecar.destination) continue;
        row.operations.push(sidecar);
        const sidecarCheck = await inspectOperation(row, sidecar, roots, inspections, io);
        if (sidecarCheck) checks.push(sidecarCheck);
      }
    } catch (error) {
      flag(row, issueForIo(error, 'SOURCE'));
    }
  }

  groupedChecks(rows, null, item => item.destinationKey, {
    items: row => row.operations.filter(operation => operation.destinationKey), duplicate: 'BATCH_COLLISION'
  });
  const occupied = new Set(library.allMangas.flatMap(series => [`manga:${series.id}`,
    ...series.chapters.map(chapter => `chapter:${chapter.id}`)]));
  groupedChecks(rows, occupied, item => `${item.kind}:${item.toId}`, {
    items: row => row.references, existing: 'REFERENCE_COLLISION', duplicate: 'REFERENCE_COLLISION'
  });
  const permissions = await checkPermissions(checks, io);
  checks.forEach(({ row }, index) => {
    for (const code of permissions[index] || ['PERMISSIONS_UNKNOWN']) flag(row, code);
  });
  const space = await checkSpace(rows, io);
  const counts = { ready: 0, unchanged: 0, blocked: 0 };
  for (const row of rows) {
    row.status = row.issues.length ? 'blocked' : row.operations.length ? 'ready' : 'unchanged';
    counts[row.status] += 1;
  }
  const fingerprint = createHash('sha256').update(JSON.stringify([mangaId, scope, template, destinationCategoryId, rows],
    (_, value) => typeof value === 'bigint' ? String(value) : value)).digest('hex');
  return {
    ok: true,
    ...(forExecution ? { execution: { roots, scope, sourceCategoryId: sourceCategory.id, destinationCategoryId: destinationCategory.id,
      operations: rows.filter(row => row.status === 'ready').flatMap(row => row.operations.map(({ source, destination, directory, stamp, copy }) => ({
        source, destination, directory, stamp, crossVolume: Boolean(copy)
      }))),
      references: rows.filter(row => row.status === 'ready').flatMap(row => row.references)
    } } : {}),
    plan: { fingerprint, counts, space, rows: rows.map(({ operations, ...row }) => ({ ...row,
      companions: operations.slice(1).map(({ source, destination }) => ({ source, destination })) })) }
  };
}

module.exports = { createNamingPlan };
