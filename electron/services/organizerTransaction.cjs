const io = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { DIRECTORY } = require('./organizerPaths.cjs');
const { normalizePath } = require('./relocation.cjs');
const { portableNameKey } = require('../../packages/domain/namingTemplate.cjs');
const {
  identity, matches, exactStat, statIfPresent, sealRoot, checkParent, checkVacant,
  syncDirectory, loadExclusiveRename, atomicJson, treeDigest
} = require('./organizerFilesystem.cjs');

const ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const TERMINAL = new Set(['completed', 'undone', 'cancelled', 'interrupted', 'failed']);
const version = 1;

function interrupted() {
  return Object.assign(new Error('Plan annulé.'), { interrupted: true });
}

function publicRecord(record) {
  return {
    id: record.id, status: record.status, updatedAt: record.updatedAt,
    completed: record.completed || 0, total: record.operations.length, error: record.error || null,
    canCancel: ['queued', 'running'].includes(record.status),
    canRecover: record.status === 'attention', canUndo: record.status === 'completed',
    retainedOriginals: record.status === 'completed' ? record.operations.filter(operation => operation.crossVolume).length : 0
  };
}

function organizerTransactions({ workspace, owner, remap, validateRoots, rename = null }) {
  const journal = path.join(workspace, 'organizer-journal');
  let running = null;

  async function ensureJournal() {
    await io.mkdir(journal, { mode: 0o700 }).catch(error => { if (error.code !== 'EEXIST') throw error; });
    const stat = await io.lstat(journal);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Dossier du journal de nommage redirigé.');
  }

  async function read(id) {
    if (!ID.test(id)) throw new Error('Identifiant de plan invalide.');
    const file = path.join(journal, `${id}.json`);
    const stat = await statIfPresent(file);
    if (!stat) return null;
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('Journal de nommage redirigé.');
    const record = JSON.parse(await io.readFile(file, 'utf8'));
    if (record.version !== version || record.id !== id || !Array.isArray(record.operations)
      || !Array.isArray(record.moves) || !record.roots?.source || !record.roots?.destination) {
      throw new Error('Journal de nommage incompatible.');
    }
    return record;
  }

  async function records() {
    if (!(await statIfPresent(journal))) return [];
    await ensureJournal();
    const names = (await io.readdir(journal)).filter(name => name.endsWith('.json') && ID.test(name.slice(0, -5)));
    const history = [];
    for (const name of names) {
      const record = await read(name.slice(0, -5));
      if (record) history.push(record);
    }
    return history.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async function save(record) {
    record.updatedAt = new Date().toISOString();
    await atomicJson(path.join(journal, `${record.id}.json`), record);
  }

  async function prepare(execution) {
    await ensureJournal();
    const roots = { source: await sealRoot(execution.roots.source), destination: await sealRoot(execution.roots.destination) };
    const id = randomUUID();
    const record = { version, id, owner, roots, status: 'queued', categoryIds: [execution.sourceCategoryId, execution.destinationCategoryId],
      references: execution.references, operations: execution.operations.map((entry, index) => ({
        ...entry,
        hold: path.join(roots.source.path, DIRECTORY, id, `original-${index}`),
        stage: path.join(roots.destination.path, DIRECTORY, id, `copy-${index}`)
      })), moves: [], pending: null, scratch: {} };
    await save(record);
    return publicRecord(record);
  }

  async function scratch(record, side) {
    const root = record.roots[side];
    const directory = path.join(root.path, DIRECTORY, record.id);
    await checkParent(root, path.dirname(directory));
    for (const folder of [path.dirname(directory), directory]) {
      await io.mkdir(folder, { mode: 0o700 }).catch(error => { if (error.code !== 'EEXIST') throw error; });
      await checkParent(root, path.join(folder, 'entry'));
      await syncDirectory(path.dirname(folder));
    }
    const stat = await io.lstat(directory);
    if (stat.dev !== root.identity[0] || (record.scratch[side] && !matches(stat, record.scratch[side]))) {
      throw new Error('Le dossier de récupération ou son volume a changé.');
    }
    record.scratch[side] = identity(stat);
    await save(record);
  }

  async function checkScratch(record, side, target) {
    const root = record.roots[side];
    await checkParent(root, target);
    const directory = path.join(root.path, DIRECTORY, record.id);
    if (path.dirname(target) === directory && !matches(await io.lstat(directory), record.scratch[side])) {
      throw new Error('Le dossier de récupération ne correspond plus au journal.');
    }
  }

  async function determineIntent(record) {
    if (!record.pending) return;
    const { action, reverse } = record.pending;
    const [from, to, origin, destination] = reverse ? [action.to, action.from, action.toRoot, action.fromRoot]
      : [action.from, action.to, action.fromRoot, action.toRoot];
    await checkScratch(record, origin, from);
    await checkScratch(record, destination, to);
    const [before, after] = await Promise.all([exactStat(from), exactStat(to)]);
    if (!before && matches(after, action.identity)) {
      await syncDirectory(path.dirname(from));
      if (path.dirname(from) !== path.dirname(to)) await syncDirectory(path.dirname(to));
      if (reverse) record.moves.pop();
      else record.moves.push(action);
    } else if (!matches(before, action.identity) || matches(after, action.identity)) {
      throw new Error('Impossible de localiser l’élément du journal avec certitude. Les chemins ont été préservés.');
    }
    record.pending = null;
    await save(record);
  }

  async function move(record, action, reverse = false) {
    const [from, to, origin, destination] = reverse ? [action.to, action.from, action.toRoot, action.fromRoot]
      : [action.from, action.to, action.fromRoot, action.toRoot];
    await checkScratch(record, origin, from);
    await checkScratch(record, destination, to);
    if (!matches(await exactStat(from), action.identity)) throw new Error('L’élément à déplacer n’est plus celui du plan.');
    await checkVacant(to);
    record.pending = { action, reverse };
    await save(record);
    const atomicMove = rename || loadExclusiveRename();
    await atomicMove(from, to);
    await determineIntent(record);
  }

  function fromStamp(entry) {
    return entry.stamp.slice(0, 2);
  }

  async function checkApprovedSource(record, entry) {
    await checkParent(record.roots.source, entry.source);
    const stat = await exactStat(entry.source);
    if (!stat || stat.isSymbolicLink() || !matches(stat, fromStamp(entry))
      || stat.mode !== entry.stamp[2] || stat.size !== entry.stamp[3]
      || stat.mtimeMs !== entry.stamp[4] || stat.ctimeMs !== entry.stamp[5]) {
      throw new Error('Une source a changé depuis la validation du plan.');
    }
  }

  async function cleanup(record) {
    for (const entry of record.operations) {
      if (!entry.crossVolume || !record.scratch.destination) continue;
      await checkScratch(record, 'destination', entry.stage);
      const stat = await statIfPresent(entry.stage);
      if (!stat) continue;
      if (entry.copyIdentity && !matches(stat, entry.copyIdentity)) continue;
      if (entry.copyHash && (await treeDigest(entry.stage)).hash !== entry.copyHash) continue;
      await io.rm(entry.stage, { recursive: true, force: false });
    }
    for (const side of ['source', 'destination']) {
      if (!record.scratch[side]) continue;
      const directory = path.join(record.roots[side].path, DIRECTORY, record.id);
      await io.rmdir(directory).catch(error => { if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error.code)) throw error; });
    }
  }

  async function finishReversal(record, terminal, undo = false) {
    await determineIntent(record);
    while (record.moves.length) await move(record, record.moves.at(-1), true);
    if (undo) await remap(record, true);
    await cleanup(record).catch(() => {});
    record.status = terminal;
    record.recovery = null;
    await save(record);
  }

  async function attention(record, intent, error) {
    record.status = 'attention';
    record.recovery = intent;
    record.error = error.message;
    await save(record);
  }

  async function commit(record) {
    await remap(record, false);
    record.status = 'completed';
    record.recovery = null;
    record.error = null;
    await save(record);
  }

  async function preflightUndo(record) {
    for (const entry of record.operations) {
      await checkParent(record.roots.destination, entry.destination);
      await checkParent(record.roots.source, entry.source);
      const expected = entry.crossVolume ? entry.copyIdentity : fromStamp(entry);
      if (!matches(await exactStat(entry.destination), expected)) throw new Error('Une destination a été déplacée ou remplacée depuis l’exécution.');
      const sourceName = portableNameKey(path.basename(entry.source));
      const isSameParent = normalizePath(path.dirname(entry.source)) === normalizePath(path.dirname(entry.destination));
      if ((await io.readdir(path.dirname(entry.source))).some(name => portableNameKey(name) === sourceName
        && !(isSameParent && name === path.basename(entry.destination)))) throw new Error('L’emplacement d’origine est désormais occupé.');
      if (entry.crossVolume) {
        await checkScratch(record, 'source', entry.hold);
        if (!matches(await exactStat(entry.hold), fromStamp(entry))
          || (await treeDigest(entry.hold)).hash !== entry.copyHash || (await treeDigest(entry.destination)).hash !== entry.copyHash) {
          throw new Error('La copie ou l’original a changé. L’annulation préserverait deux versions différentes.');
        }
      } else {
        await scratch(record, 'source');
      }
    }
  }

  async function runState(record, mode, checkCancelled, progress) {
    try {
      await validateRoots(record);
      if (!rename) loadExclusiveRename();
    } catch (error) {
      if (mode === 'recover') {
        const intent = record.recovery || (record.status === 'committing' ? 'commit' : record.status === 'undoing' ? 'undo' : 'rollback');
        await attention(record, intent, error);
      } else {
        record.error = error.message;
        if (mode === 'execute') record.status = 'failed';
        await save(record);
      }
      throw error;
    }
    if (mode === 'recover') {
      const intent = record.recovery || (record.status === 'committing' ? 'commit' : record.status === 'undoing' ? 'undo' : 'rollback');
      try {
        if (intent === 'commit') await commit(record);
        else await finishReversal(record, intent === 'undo' ? 'undone' : 'interrupted', intent === 'undo');
      } catch (error) { await attention(record, intent, error); throw error; }
      return;
    }
    if (mode === 'undo') {
      try { await preflightUndo(record); } catch (error) {
        record.error = error.message;
        await save(record);
        throw error;
      }
      record.status = 'undoing';
      record.error = null;
      await save(record);
      try { await finishReversal(record, 'undone', true); }
      catch (error) { await attention(record, 'undo', error); throw error; }
      return;
    }
    record.status = 'running';
    await save(record);
    try {
      checkCancelled();
      await scratch(record, 'source');
      if (record.operations.some(entry => entry.crossVolume)) await scratch(record, 'destination');
      for (const entry of record.operations) {
        checkCancelled();
        await checkApprovedSource(record, entry);
        if (!entry.crossVolume) continue;
        await checkScratch(record, 'destination', entry.stage);
        const copied = await treeDigest(entry.source, { target: entry.stage, checkCancelled });
        const destination = await treeDigest(entry.stage, { checkCancelled });
        if (copied.hash !== destination.hash) throw new Error('La copie intermédiaire a échoué à la vérification SHA-256.');
        entry.copyHash = copied.hash;
        entry.copyIdentity = identity(await io.lstat(entry.stage));
        await save(record);
        await progress?.({ phase: 'verified-copy', completed: record.completed || 0, total: record.operations.length });
      }
      for (const entry of record.operations) {
        checkCancelled();
        await checkApprovedSource(record, entry);
        if (entry.crossVolume) {
          await checkScratch(record, 'destination', entry.stage);
          if ((await treeDigest(entry.source, { checkCancelled })).hash !== entry.copyHash
            || (await treeDigest(entry.stage, { checkCancelled })).hash !== entry.copyHash) {
            throw new Error('La source ou la copie a changé depuis la vérification.');
          }
        }
        await move(record, { from: entry.source, to: entry.hold, fromRoot: 'source', toRoot: 'source', identity: fromStamp(entry) });
        checkCancelled();
        await move(record, { from: entry.crossVolume ? entry.stage : entry.hold, to: entry.destination,
          fromRoot: entry.crossVolume ? 'destination' : 'source', toRoot: 'destination',
          identity: entry.crossVolume ? entry.copyIdentity : fromStamp(entry) });
        record.completed = (record.completed || 0) + 1;
        await save(record);
        await progress?.({ phase: 'published', completed: record.completed, total: record.operations.length });
      }
      for (const entry of record.operations.filter(item => item.crossVolume)) {
        await checkScratch(record, 'source', entry.hold);
        await checkParent(record.roots.destination, entry.destination);
        if ((await treeDigest(entry.destination, { checkCancelled })).hash !== entry.copyHash
          || (await treeDigest(entry.hold, { checkCancelled })).hash !== entry.copyHash) {
          throw new Error('Les empreintes finales de la copie et de l’original diffèrent.');
        }
      }
      checkCancelled(true);
      record.status = 'committing';
      await save(record);
      await commit(record);
    } catch (error) {
      record.error = error.message;
      if (record.status === 'committing') {
        await attention(record, 'commit', error);
      } else {
        record.status = 'rolling-back';
        await save(record);
        try { await finishReversal(record, error.interrupted ? 'cancelled' : 'failed'); }
        catch (failure) { await attention(record, 'rollback', failure); }
      }
      throw error;
    }
  }

  async function run(id, mode = 'execute', { isCancelled = () => false, progress, startupRecovery = false } = {}) {
    if (running) throw new Error('Une opération de nommage est déjà en cours.');
    running = id;
    try {
      const record = await read(id);
      if (!record || (record.owner !== owner && !(startupRecovery && mode === 'recover')) || (mode === 'execute' && record.status !== 'queued')
        || (mode === 'undo' && record.status !== 'completed') || (mode === 'recover' && TERMINAL.has(record.status))) {
        throw new Error('Journal inaccessible ou état incompatible.');
      }
      let nextCheck = 0;
      await runState(record, mode, (force = false) => {
        if (force || Date.now() >= nextCheck) {
          nextCheck = Date.now() + 40;
          if (isCancelled()) throw interrupted();
        }
      }, async data => { nextCheck = 0; await progress?.(data); });
      return publicRecord(record);
    } finally { running = null; }
  }

  async function cancelQueued(id) {
    if (running === id) return false;
    const record = await read(id);
    if (record?.owner !== owner || record.status !== 'queued') return false;
    record.status = 'cancelled';
    await save(record);
    return true;
  }

  return {
    prepare, run, cancelQueued,
    get: async id => { const record = await read(id); return record?.owner === owner ? publicRecord(record) : null; },
    list: async () => (await records()).filter(record => record.owner === owner).map(publicRecord),
    pending: async () => (await records()).filter(record => record.owner === owner && !TERMINAL.has(record.status)).map(publicRecord),
    pendingAcrossProfiles: async () => (await records()).filter(record => !TERMINAL.has(record.status)).map(({ id, owner }) => ({ id, owner }))
  };
}

module.exports = { organizerTransactions };
