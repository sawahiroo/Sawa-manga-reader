const path = require('node:path');
const { version } = require('../package.json');
const { CORE_DB_FILE, createCoreStore } = require('../electron/services/coreStore.cjs');
const { readLegacyProgress } = require('../electron/services/storage.cjs');
const {
  captureMigrationSnapshot,
  restoreMigrationSnapshot
} = require('../electron/services/migrationSnapshot.cjs');

async function main([command, source, destination, ...extra]) {
  if (!['backup', 'restore', 'prepare-progress'].includes(command) || !source || !destination || extra.length) {
    throw new Error('Usage: node scripts/data-migration.cjs <backup|restore|prepare-progress> <source> <nouvelle-destination>');
  }
  if (command === 'backup') return captureMigrationSnapshot(source, destination, version);
  const restored = await restoreMigrationSnapshot(source, destination);
  if (command === 'restore') return restored;

  const progress = readLegacyProgress(restored.path);
  const core = createCoreStore({
    dbPath: path.join(restored.path, CORE_DB_FILE),
    prepareProfileProgress: true
  });
  try {
    return { ...restored, format: progress.format, ...core.readingProgress.importLegacy(progress) };
  } finally {
    core.close();
  }
}

main(process.argv.slice(2)).then((result) => {
  process.stdout.write(`${JSON.stringify(result)}\n`);
}).catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
