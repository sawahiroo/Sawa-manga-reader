const { createHash } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');

const MAIN_PROFILE_ID = 'main';
const PROGRESS_MIGRATION_VERSION = 1;
const ACTIVE_KEY = 'reading_progress_active';

function createReadingProgressSchema(db) {
  db.exec(`
    CREATE TABLE profiles (
      id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
      name TEXT NOT NULL CHECK (length(trim(name)) > 0)
    ) STRICT;

    CREATE TABLE profile_reading_progress (
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      chapter_ref TEXT NOT NULL,
      payload_json TEXT NOT NULL CHECK (
        json_valid(payload_json)
        AND json_type(payload_json) = 'object'
        AND coalesce(json_type(payload_json, '$.pageIndex') = 'integer', 0)
        AND json_extract(payload_json, '$.pageIndex') >= 0
        AND coalesce(json_type(payload_json, '$.furthestPageIndex') = 'integer', 0)
        AND json_extract(payload_json, '$.furthestPageIndex') >= json_extract(payload_json, '$.pageIndex')
      ),
      PRIMARY KEY (profile_id, chapter_ref)
    ) STRICT;

    CREATE TABLE profile_progress_import (
      profile_id TEXT PRIMARY KEY NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      version INTEGER NOT NULL CHECK (version > 0),
      source_format TEXT NOT NULL,
      source_sha256 TEXT NOT NULL CHECK (length(source_sha256) = 64),
      record_count INTEGER NOT NULL CHECK (record_count >= 0),
      imported_at TEXT NOT NULL
    ) STRICT;
  `);
}

function createReadingProgressStore(db) {
  const selectProgress = db.prepare(`
    SELECT chapter_ref, payload_json FROM profile_reading_progress WHERE profile_id = ?
  `);
  const read = db.transaction((profileId) => Object.fromEntries(
    selectProgress.all(profileId).map((row) => [row.chapter_ref, JSON.parse(row.payload_json)])
  ));
  const selectImport = db.prepare('SELECT * FROM profile_progress_import WHERE profile_id = ?');
  const insertProfile = db.prepare('INSERT INTO profiles (id, name) VALUES (?, ?) ON CONFLICT(id) DO NOTHING');
  const insertProgress = db.prepare(`
    INSERT INTO profile_reading_progress (profile_id, chapter_ref, payload_json) VALUES (?, ?, ?)
    ON CONFLICT (profile_id, chapter_ref) DO UPDATE SET payload_json = excluded.payload_json
  `);
  const deleteProgress = db.prepare('DELETE FROM profile_reading_progress WHERE profile_id = ? AND chapter_ref = ?');
  const clearProgress = db.prepare('DELETE FROM profile_reading_progress WHERE profile_id = ?');
  const clearImport = db.prepare('DELETE FROM profile_progress_import WHERE profile_id = ?');
  const insertImport = db.prepare(`
    INSERT INTO profile_progress_import (
      profile_id, version, source_format, source_sha256, record_count, imported_at
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);
  const importLegacy = db.transaction(({ format, sha256, progress }) => {
    const previous = selectImport.get(MAIN_PROFILE_ID);
    if (previous) {
      if (previous.version !== PROGRESS_MIGRATION_VERSION || previous.source_sha256 !== sha256
        || previous.source_format !== format || !isDeepStrictEqual(read(MAIN_PROFILE_ID), progress)) {
        throw new Error('La progression déjà importée diffère de cette source.');
      }
      return { imported: false, count: previous.record_count, profileId: MAIN_PROFILE_ID };
    }

    insertProfile.run(MAIN_PROFILE_ID, 'Principal');
    for (const [chapterRef, entry] of Object.entries(progress)) {
      insertProgress.run(MAIN_PROFILE_ID, chapterRef, JSON.stringify(entry));
    }
    if (!isDeepStrictEqual(read(MAIN_PROFILE_ID), progress)) {
      throw new Error('La vérification de la progression importée a échoué.');
    }
    const count = Object.keys(progress).length;
    insertImport.run(MAIN_PROFILE_ID, PROGRESS_MIGRATION_VERSION, format, sha256, count, new Date().toISOString());
    return { imported: true, count, profileId: MAIN_PROFILE_ID };
  });

  const isActive = () => db.prepare('SELECT value FROM core_meta WHERE key = ?').get(ACTIVE_KEY)?.value === '1';
  const activate = db.transaction((source) => {
    if (isActive()) return;
    // The prepared Core 2 could have been opened while JSON was still authoritative.
    // Re-import from the verified pre-cutover snapshot before marking SQLite active.
    clearProgress.run(MAIN_PROFILE_ID);
    clearImport.run(MAIN_PROFILE_ID);
    importLegacy(source);
    db.prepare('INSERT INTO core_meta (key, value) VALUES (?, ?)').run(ACTIVE_KEY, '1');
  });
  const write = db.transaction((profileId, before, after) => {
    for (const [chapterRef, entry] of Object.entries(after)) {
      if (!isDeepStrictEqual(before[chapterRef], entry)) {
        insertProgress.run(profileId, chapterRef, JSON.stringify(entry));
      }
    }
    for (const chapterRef of Object.keys(before)) {
      if (!Object.hasOwn(after, chapterRef)) deleteProgress.run(profileId, chapterRef);
    }
  });

  function withSourceHash({ format, rawProgress, progress }) {
    const sha256 = createHash('sha256').update(JSON.stringify(rawProgress)).digest('hex');
    return { format, sha256, progress };
  }

  return {
    read,
    importLegacy: (source) => importLegacy.immediate(withSourceHash(source)),
    isActive,
    activate: (source) => activate.immediate(withSourceHash(source)),
    openProfile(profileId) {
      insertProfile.run(profileId, profileId === MAIN_PROFILE_ID ? 'Principal' : profileId);
      return {
        read: () => read(profileId),
        write: (before, after) => write.immediate(profileId, before, after)
      };
    }
  };
}

module.exports = { MAIN_PROFILE_ID, createReadingProgressSchema, createReadingProgressStore };
