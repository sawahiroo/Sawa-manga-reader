const fs = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const TRASH_DIRECTORY = '.sawa-corbeille';
const BUSY_CODES = new Set(['EBUSY', 'EACCES', 'EPERM']);

function isTrashDirectoryName(name) {
  const value = String(name);
  return (process.platform === 'win32' ? value.toLowerCase() : value) === TRASH_DIRECTORY;
}

async function validateTrashDirectory(directory) {
  const stat = await fs.lstat(directory);
  const real = await fs.realpath(directory);
  const samePath = process.platform === 'win32' ? real.toLowerCase() === directory.toLowerCase() : real === directory;
  if (!stat.isDirectory() || stat.isSymbolicLink() || !samePath) {
    throw new Error('Le dossier de la corbeille Sawa est inaccessible ou redirigé.');
  }
  return stat;
}

async function moveToLocalTrash(target, { canonicalRoot, revalidate }) {
  const trashDirectory = path.join(canonicalRoot, TRASH_DIRECTORY);
  const relativePath = path.relative(canonicalRoot, target);
  if (isTrashDirectoryName(relativePath.split(path.sep)[0])) {
    throw new Error('Ce chemin se trouve déjà dans la corbeille Sawa.');
  }

  await fs.mkdir(trashDirectory).catch((error) => {
    if (error.code !== 'EEXIST') throw error;
  });
  const trashStat = await validateTrashDirectory(trashDirectory);
  const entry = await fs.mkdtemp(path.join(trashDirectory, 's-'));
  const manifest = path.join(entry, 'Restauration.json');
  const content = path.join(entry, 'Contenu');
  try {
    await fs.mkdir(content);
    const destination = path.join(content, path.basename(target));
    await fs.writeFile(manifest, JSON.stringify({
      emplacementRelatif: relativePath,
      date: new Date().toISOString(),
      restauration: 'Déplacez l’élément du dossier Contenu vers son emplacement relatif à la catégorie. Sur Windows, utilisez un outil compatible avec les chemins longs ou les noms se terminant par un point ou un espace si nécessaire.'
    }, null, 2), { flag: 'wx' });
    for (let attempt = 0; ; attempt += 1) {
      await revalidate();
      const currentTrash = await validateTrashDirectory(trashDirectory);
      if (currentTrash.dev !== trashStat.dev || currentTrash.ino !== trashStat.ino) {
        throw new Error('Le dossier de la corbeille Sawa a changé pendant la suppression.');
      }
      const entryStat = await validateTrashDirectory(entry);
      const contentStat = await validateTrashDirectory(content);
      if (entryStat.dev !== trashStat.dev || contentStat.dev !== trashStat.dev) {
        throw new Error('La corbeille Sawa doit rester sur le volume de la catégorie.');
      }
      try {
        await fs.rename(target, destination);
        return { trashDirectory };
      } catch (error) {
        if (!BUSY_CODES.has(error.code)) throw error;
        if (attempt === 2) {
          throw new Error('Le système bloque le déplacement. Fermez le chapitre, l’aperçu ou l’application qui utilise le fichier, puis réessayez.', { cause: error });
        }
        await delay(150 * (attempt + 1));
      }
    }
  } catch (error) {
    // Remove only the recovery entry we created, and only while it is still empty.
    await fs.rmdir(content).then(() => fs.unlink(manifest)).catch(() => {});
    await fs.rmdir(entry).catch(() => {});
    throw error;
  }
}

module.exports = { TRASH_DIRECTORY, isTrashDirectoryName, moveToLocalTrash, validateTrashDirectory };
