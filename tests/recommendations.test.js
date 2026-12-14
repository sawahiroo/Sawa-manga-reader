import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { rankRecommendations } = require('../packages/domain/recommendations.cjs');
const { resolveRecommendationGenres } = require('../electron/services/libraryOverlay.cjs');
const { parseComicInfoXml } = require('../electron/services/archive.cjs');
const now = Date.parse('2026-12-12T12:00:00Z');
const entry = (id, genres, flags = {}) => ({ id, title: id, genres, readable: true, ...flags });
const event = (mangaId, chapterId, days = 1, activeMs = 2_000) => ({
  mangaId, chapterId, occurredAt: new Date(now - days * 86_400_000).toISOString(), activeMs
});

describe('prochaines lectures', () => {
  it('retrieves the held-out genre matches for two profiles with distinct favorites and active reading', () => {
    const catalogue = [
      entry('Le Caravanier', ['Aventure', 'Fantaisie']),
      entry('Le Journal du juge', ['Mystère', 'Policier']),
      entry('Station Arcturus', ['Science-fiction'], { started: true }),
      entry('Sur le quai', ['Romance'], { started: true }),
      entry('Les Cartes de brume', ['Fantaisie', 'Aventure']),
      entry('Forêt des songes', [' FANTAISIE ']),
      entry('Orbite basse', ['SCIENCE-FICTION']),
      entry('L’Enquête du canal', ['Mystère', 'Policier']),
      entry('Le Train disparu', ['Mystere']),
      entry('Une lettre en hiver', ['Romance']),
      entry('Le Buteur', ['Sport']),
      entry('Sans genre', [])
    ];
    const forProfile = (favoriteId, seriesId) => rankRecommendations(
      catalogue.map(manga => ({ ...manga, favorite: manga.id === favoriteId })),
      { activity: [event(seriesId, 'ch1'), event(seriesId, 'ch2')], now, limit: 3 }
    );
    const main = forProfile('Le Caravanier', 'Station Arcturus');
    const guest = forProfile('Le Journal du juge', 'Sur le quai');
    expect(main.map(result => result.mangaId)).toEqual(['Les Cartes de brume', 'Forêt des songes', 'Orbite basse']);
    expect(guest.map(result => result.mangaId)).toEqual(['L’Enquête du canal', 'Le Train disparu', 'Une lettre en hiver']);
    expect(main[0].reasons).toContainEqual({ kind: 'favorite', genre: 'Aventure', title: 'Le Caravanier' });
    expect(main[2].reasons).toEqual([{ kind: 'reading', genre: 'SCIENCE-FICTION' }]);
    expect(guest[1].reasons).toEqual([{ kind: 'favorite', genre: 'Mystere', title: 'Le Journal du juge' }]);
  });

  it('combines both explanations and removes the favorite, read series, unavailable series and grouped alternatives', () => {
    const catalogue = [
      entry('fav', ['Aventure'], { favorite: true }), entry('fav-alt', ['Aventure']),
      entry('history', ['Aventure'], { started: true }), entry('started', ['Aventure'], { started: true }),
      entry('alt', ['Aventure']), entry('preferred', ['Aventure']), entry('offline', ['Aventure'], { readable: false })
    ];
    const groups = {
      source: { id: 'source', editionIds: ['fav', 'fav-alt'] },
      target: { id: 'target', editionIds: ['alt', 'preferred'], preferredEditionId: 'preferred' }
    };
    expect(rankRecommendations(catalogue, { groups, now, activity: [event('history', 'one'), event('history', 'two')] })).toEqual([
      { mangaId: 'preferred', reasons: [{ kind: 'favorite', genre: 'Aventure', title: 'fav' }, { kind: 'reading', genre: 'Aventure' }] }
    ]);
  });

  it('requires repeated active observations and ignores absent, stale, future and zero-duration history', () => {
    const catalogue = [entry('seed', ['Polar'], { started: true }), entry('new', ['Polar'])];
    const activity = [
      event('seed', 'ch1'), event('seed', 'ch1'), event('seed', 'ch0', 91), event('seed', 'ch4', -1),
      event('seed', 'ch3', 1, 0), event('private', 'ch1'), event('private', 'ch2')
    ];
    expect(rankRecommendations(catalogue, { activity, now })).toEqual([]);
    expect(rankRecommendations(catalogue, { activity: [...activity, event('seed', 'ch1', 2)], now }))
      .toEqual([{ mangaId: 'new', reasons: [{ kind: 'reading', genre: 'Polar' }] }]);
  });

  it('returns a stable short list across input ordering and avoids arbitrary cold-start suggestions', () => {
    const catalogue = [entry('2', ['Essai']), entry('10', ['Essai']), entry('other', ['Fantaisie'])];
    expect(rankRecommendations(catalogue, { now })).toEqual([]);
    const withFavorite = [...catalogue, entry('fav', ['Essai'], { favorite: true })];
    expect(rankRecommendations(withFavorite, { now, limit: 1 }).map(result => result.mangaId)).toEqual(['2']);
    expect(rankRecommendations(withFavorite.toReversed(), { now })).toEqual(rankRecommendations(withFavorite, { now }));
  });

  it('reads local and imported genres and respects the preference for explicit sources', () => {
    const comicInfo = parseComicInfoXml('<ComicInfo><Genre>Aventure; Histoire, Fantaisie</Genre><Tags>À ranger</Tags></ComicInfo>');
    const manga = { id: 'series', locationId: 'path', chapters: [{ comicInfo }] };
    const metadata = { path: { genres: ['Histoire'], onlineGenres: ['Genre masqué'], onlineSource: 'imhentai' } };
    expect(resolveRecommendationGenres(manga, { metadata })).toEqual(['Histoire', 'Aventure', 'Fantaisie']);
    expect(resolveRecommendationGenres(manga, { metadata, ui: { allowNsfwSources: true } }))
      .toContain('Genre masqué');
  });
});
