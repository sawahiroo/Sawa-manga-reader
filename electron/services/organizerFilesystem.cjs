const fs = require('node:fs');
const io = fs.promises;
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const { createHash, randomUUID } = require('node:crypto');
const { Transform } = require('node:stream');
const { isPathInside, normalizePath } = require('./relocation.cjs');
const { portableNameKey } = require('../../packages/domain/namingTemplate.cjs');

const MAX_TREE_ENTRIES = 50000;

function identity(stat) {
  return stat ? [stat.dev, stat.ino] : null;
}

function matches(stat, expected) {
  return Boolean(stat && expected && stat.dev === expected[0] && stat.ino === expected[1]);
}

async function statIfPresent(target) {
  try { return await io.lstat(target); } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

async function exactStat(target) {
  const stat = await statIfPresent(target);
  if (!stat || process.platform !== 'win32') return stat;
  return (await io.readdir(path.dirname(target))).includes(path.basename(target)) ? stat : null;
}

async function sealRoot(root) {
  const stat = await io.lstat(root);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Une catégorie a été redirigée.');
  return { path: root, real: await io.realpath(root), identity: identity(stat) };
}

async function checkParent(root, target) {
  const directory = path.dirname(target);
  if (!path.isAbsolute(target) || !isPathInside(directory, root.path)) throw new Error('Chemin hors de la catégorie approuvée.');
  const sealed = await sealRoot(root.path);
  if (sealed.identity[0] !== root.identity[0] || sealed.identity[1] !== root.identity[1]
    || normalizePath(sealed.real) !== normalizePath(root.real)) throw new Error('Le volume ou la catégorie a changé.');
  let current = root.path;
  for (const segment of path.relative(root.path, directory).split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    const stat = await io.lstat(current);
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('Un dossier du plan est redirigé ou indisponible.');
  }
}

async function checkVacant(target) {
  const key = portableNameKey(path.basename(target));
  if ((await io.readdir(path.dirname(target))).some(name => portableNameKey(name) === key)) {
    throw new Error('Une destination du plan est déjà occupée.');
  }
}

async function syncDirectory(directory) {
  if (process.platform === 'win32') return;
  const handle = await io.open(directory, 'r');
  try { await handle.sync(); } finally { await handle.close(); }
}

function loadExclusiveRename() {
  let rename;
  try { rename = require('../../packages/native/archive.node').renameWithoutReplace; } catch (_error) {}
  if (typeof rename !== 'function') throw new Error('Le module natif de déplacement Sawa est indisponible.');
  return (source, destination) => rename(path.toNamespacedPath(source), path.toNamespacedPath(destination));
}

async function atomicJson(file, record) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  const handle = await io.open(temporary, 'wx', 0o600);
  try {
    await handle.writeFile(JSON.stringify(record));
    await handle.sync();
  } finally { await handle.close(); }
  await io.rename(temporary, file);
  await syncDirectory(path.dirname(file));
}

async function treeDigest(root, { target, checkCancelled = () => {} } = {}) {
  const manifest = createHash('sha256');
  let count = 0;
  let bytes = 0;
  async function visit(relative) {
    checkCancelled();
    if (++count > MAX_TREE_ENTRIES) throw new Error('L’arborescence dépasse la limite de vérification.');
    const source = path.join(root, relative);
    const stat = await io.lstat(source);
    const destination = target ? path.join(target, relative) : null;
    if (stat.isSymbolicLink()) throw new Error('Un lien est présent dans la copie intervolume.');
    if (stat.isDirectory()) {
      manifest.update(JSON.stringify(['directory', relative]));
      if (destination) await io.mkdir(destination, { mode: 0o700 });
      for (const child of (await io.readdir(source)).sort()) await visit(path.join(relative, child));
      if (destination) {
        await io.utimes(destination, stat.atime, stat.mtime);
        await syncDirectory(destination);
        if (process.platform !== 'win32') await io.chmod(destination, stat.mode & 0o777);
      }
      return;
    }
    if (!stat.isFile()) throw new Error('Type de fichier non pris en charge dans la copie.');
    const handle = await io.open(source, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
    const digest = createHash('sha256');
    let length = 0;
    try {
      if (!matches(await handle.stat(), identity(stat))) throw new Error('Un fichier a changé pendant la vérification.');
      const readable = handle.createReadStream({ autoClose: false });
      if (destination) {
        const hashing = new Transform({ transform(chunk, _encoding, done) {
          try { checkCancelled(); digest.update(chunk); length += chunk.length; done(null, chunk); }
          catch (error) { done(error); }
        } });
        await pipeline(readable, hashing, fs.createWriteStream(destination, { flags: 'wx', mode: 0o600 }));
        const output = await io.open(destination, 'r+');
        try { await output.utimes(stat.atime, stat.mtime); await output.sync(); } finally { await output.close(); }
        if (process.platform !== 'win32') await io.chmod(destination, stat.mode & 0o777);
      } else {
        for await (const chunk of readable) {
          checkCancelled();
          digest.update(chunk);
          length += chunk.length;
        }
      }
      const after = await handle.stat();
      if (length !== stat.size || after.size !== stat.size || after.mtimeMs !== stat.mtimeMs || after.ctimeMs !== stat.ctimeMs) {
        throw new Error('Un fichier a changé pendant la vérification.');
      }
    } finally { await handle.close(); }
    bytes += length;
    manifest.update(JSON.stringify(['file', relative, length, digest.digest('hex')]));
  }
  await visit('');
  return { hash: manifest.digest('hex'), entries: count, bytes };
}

module.exports = { identity, matches, exactStat, statIfPresent, sealRoot, checkParent, checkVacant, syncDirectory, loadExclusiveRename, atomicJson, treeDigest };
