const { randomUUID } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { MAIN_PROFILE_ID } = require('./readingProgressStore.cjs');

const PROFILE_AVATARS = ['📚', '🌙', '⭐', '🐱', '🌸', '🍵', '🎮', '🦊'];

function createProfileStateSchema(db) {
  db.exec(`
    ALTER TABLE profiles ADD COLUMN avatar TEXT NOT NULL DEFAULT '📚';
    ALTER TABLE profiles ADD COLUMN archived_at TEXT;

    CREATE TABLE profile_state (
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      property TEXT NOT NULL CHECK (length(property) > 0),
      value_json TEXT NOT NULL CHECK (json_valid(value_json)),
      PRIMARY KEY (profile_id, property)
    ) STRICT;

    CREATE TABLE profile_state_import (
      profile_id TEXT PRIMARY KEY NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      source_format TEXT NOT NULL,
      property_count INTEGER NOT NULL CHECK (property_count >= 0),
      imported_at TEXT NOT NULL
    ) STRICT;

    CREATE TABLE reading_events (
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      event_id TEXT NOT NULL,
      version INTEGER NOT NULL CHECK (version = 1),
      series_ref TEXT NOT NULL CHECK (length(series_ref) > 0),
      chapter_ref TEXT NOT NULL CHECK (length(chapter_ref) > 0),
      page_index INTEGER NOT NULL CHECK (page_index >= 0),
      occurred_at TEXT NOT NULL,
      active_ms INTEGER NOT NULL CHECK (active_ms BETWEEN 0 AND 30000),
      PRIMARY KEY (profile_id, event_id)
    ) STRICT;
    CREATE INDEX reading_events_profile_date ON reading_events(profile_id, occurred_at);
  `);
}

function createProfileStateStore(db) {
  const selectState = db.prepare('SELECT property, value_json FROM profile_state WHERE profile_id = ?');
  const setProperty = db.prepare(`
    INSERT INTO profile_state (profile_id, property, value_json) VALUES (?, ?, ?)
    ON CONFLICT (profile_id, property) DO UPDATE SET value_json = excluded.value_json
  `);
  const removeProperty = db.prepare('DELETE FROM profile_state WHERE profile_id = ? AND property = ?');
  const selectImport = db.prepare('SELECT 1 FROM profile_state_import WHERE profile_id = ?');
  const recordImport = db.prepare('INSERT INTO profile_state_import VALUES (?, ?, ?, ?)');
  const read = (id) => Object.fromEntries(selectState.all(id).map((row) => [row.property, JSON.parse(row.value_json)]));
  const activate = db.transaction((id, { format, state }) => {
    if (selectImport.get(id)) return;
    const entries = Object.entries(state);
    for (const [property, value] of entries) setProperty.run(id, property, JSON.stringify(value));
    if (!isDeepStrictEqual(read(id), state)) throw new Error('Vérification de la migration des données personnelles impossible.');
    recordImport.run(id, format, entries.length, new Date().toISOString());
  });
  const list = db.prepare('SELECT id, name, avatar FROM profiles WHERE archived_at IS NULL ORDER BY id <> ?, name, id');
  const activeProfile = db.prepare('SELECT id, name, avatar FROM profiles WHERE id = ? AND archived_at IS NULL');
  const create = db.prepare('INSERT INTO profiles (id, name, avatar) VALUES (?, ?, ?)');
  const edit = db.prepare('UPDATE profiles SET name = ?, avatar = ? WHERE id = ? AND archived_at IS NULL');
  const archive = db.prepare('UPDATE profiles SET archived_at = ? WHERE id = ? AND archived_at IS NULL');
  const addEvent = db.prepare(`
    INSERT INTO reading_events (profile_id, event_id, version, series_ref, chapter_ref, page_index, occurred_at, active_ms)
    VALUES (?, ?, 1, ?, ?, ?, ?, ?) ON CONFLICT (profile_id, event_id) DO NOTHING
  `);
  const recentActiveEvents = db.prepare(`
    SELECT series_ref AS mangaId, chapter_ref AS chapterId, occurred_at AS occurredAt, active_ms AS activeMs
    FROM reading_events
    WHERE profile_id = ? AND occurred_at BETWEEN ? AND ? AND active_ms > 0
    ORDER BY occurred_at DESC, event_id DESC LIMIT 4000
  `);
  const statisticsEvents = db.prepare(`
    SELECT series_ref AS mangaId, chapter_ref AS chapterId, page_index AS pageIndex,
      occurred_at AS occurredAt, active_ms AS activeMs
    FROM reading_events WHERE profile_id = ? AND occurred_at >= ? AND occurred_at < ?
    ORDER BY occurred_at, rowid
  `);
  const selectSources = db.prepare("SELECT value_json FROM profile_state WHERE profile_id = ? AND property = 'sources'");
  const selectConnected = db.prepare("SELECT value_json FROM profile_state WHERE profile_id = ? AND property = 'connectedLibrary'");
  const allProfileIds = db.prepare('SELECT id FROM profiles');
  const changeSeriesEvent = db.prepare('UPDATE reading_events SET series_ref = ? WHERE series_ref = ?');
  const changeChapterEvent = db.prepare('UPDATE reading_events SET chapter_ref = ? WHERE chapter_ref = ?');

  function displayDetails(input) {
    const name = typeof input?.name === 'string' ? input.name.trim() : '';
    const avatar = input?.avatar ?? PROFILE_AVATARS[0];
    if (!name || name.length > 64 || /[\u0000-\u001f\u007f]/.test(name) || !PROFILE_AVATARS.includes(avatar)) {
      throw new Error('Nom ou avatar de profil invalide.');
    }
    return { name, avatar };
  }

  return {
    hasImport: (id) => Boolean(selectImport.get(id)),
    activate: (id, source) => activate.immediate(id, source),
    list: () => list.all(MAIN_PROFILE_ID),
    find: (id) => activeProfile.get(id) || null,
    readOrganizationScope(id) {
      if (!selectImport.get(id)) return null;
      const { categories, vault } = read(id);
      return { categories, vault };
    },
    remapOtherProfiles(activeId, readingProgress, references) {
      db.transaction(() => {
        for (const { id } of allProfileIds.all()) {
          if (id === activeId || !selectImport.get(id)) continue;
          const progress = readingProgress.openProfile(id);
          const beforeProgress = progress.read();
          const before = read(id);
          const after = references.rewriteState({ ...structuredClone(before), progress: structuredClone(beforeProgress) });
          progress.write(beforeProgress, after.progress);
          if (after.sources) references.rewriteSources(after.sources);
          const properties = new Set([...Object.keys(before), ...(after.identityAliases ? ['identityAliases'] : [])]);
          for (const property of properties) {
            if (!isDeepStrictEqual(before[property], after[property])) setProperty.run(id, property, JSON.stringify(after[property]));
          }
        }
        for (const { fromId, toId } of references.manga) changeSeriesEvent.run(toId, fromId);
        for (const { fromId, toId } of references.chapters) changeChapterEvent.run(toId, fromId);
      }).immediate();
    },
    create(input, state) {
      const { name, avatar } = displayDetails(input);
      const id = randomUUID();
      db.transaction(() => {
        create.run(id, name, avatar);
        activate(id, { format: 'new-profile', state });
      }).immediate();
      return activeProfile.get(id);
    },
    edit(id, input) {
      const { name, avatar } = displayDetails(input);
      if (!edit.run(name, avatar, id).changes) throw new Error('Profil introuvable.');
      return activeProfile.get(id);
    },
    archive(id, currentId) {
      if (id === MAIN_PROFILE_ID || id === currentId) throw new Error('Le profil principal ou courant ne peut pas être retiré.');
      if (!archive.run(new Date().toISOString(), id).changes) throw new Error('Profil introuvable.');
    },
    openProfile(id, properties, progress) {
      const write = db.transaction((before, after, event) => {
        if (after.progress !== before.progress) progress.write(before.progress, after.progress);
        for (const property of properties) {
          if (before[property] === after[property]) continue;
          if (after[property] === undefined) removeProperty.run(id, property);
          else setProperty.run(id, property, JSON.stringify(after[property]));
        }
        if (event) addEvent.run(id, event.id, event.mangaId, event.chapterId, event.pageIndex, event.occurredAt, event.activeMs);
      });
      return {
        read: () => {
          const state = read(id);
          delete state.sources;
          delete state.connectedLibrary;
          return state;
        },
        write: (before, after, event) => write.immediate(before, after, event),
        readRecentActiveEvents: (since, until) => recentActiveEvents.all(id, since, until),
        iterateStatisticsEvents: (since, until) => statisticsEvents.iterate(id, since, until),
        readSources: () => {
          const row = selectSources.get(id);
          return row ? JSON.parse(row.value_json) : null;
        },
        writeSources: (state) => setProperty.run(id, 'sources', JSON.stringify(state)),
        readConnected: () => {
          const row = selectConnected.get(id);
          return row ? JSON.parse(row.value_json) : {};
        },
        writeConnected: (state) => setProperty.run(id, 'connectedLibrary', JSON.stringify(state))
      };
    }
  };
}

module.exports = { createProfileStateSchema, createProfileStateStore, PROFILE_AVATARS };
