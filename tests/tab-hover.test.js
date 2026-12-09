import { describe, expect, it } from 'vitest';
import { matchHoveredMangaTabs } from '../src/utils/tabHover.js';
import { attachWorkGroupMetadata } from '../src/utils/workGroups.js';

const [paper, color, homonym, vault] = attachWorkGroupMetadata([
  { id: 'paper', displayTitle: 'Étoile' },
  { id: 'color', displayTitle: 'Étoile en couleurs' },
  { id: 'homonym', displayTitle: 'Étoile' },
  { id: 'vault', displayTitle: 'Étoile — édition privée', isPrivate: true }
], { star: { id: 'star', editionIds: ['paper', 'color', 'vault'], preferredEditionId: 'paper' } });

function tabContent(id, screen, manga, incognito = false) {
  return { tab: { id, incognito }, view: { screen }, manga };
}

const tabs = [
  tabContent('paper-series', 'manga', paper),
  tabContent('color-preview', 'preview', color),
  tabContent('color-reader', 'reader', color),
  tabContent('homonym', 'manga', homonym),
  tabContent('history', 'library', paper),
  tabContent('unresolved', 'reader', null),
  tabContent('vault-edition', 'manga', vault),
  tabContent('incognito', 'reader', color, true)
];

const publicView = { incognito: false, visiblePrivateIds: new Set() };

describe('onglets correspondant au manga survolé', () => {
  it('inclut la fiche et les chapitres de toutes les éditions accessibles', () => {
    expect([...matchHoveredMangaTabs(paper, tabs, publicView)]).toEqual(['paper-series', 'color-preview', 'color-reader']);
    expect([...matchHoveredMangaTabs(homonym, tabs, publicView)]).toEqual(['homonym']);
    expect(matchHoveredMangaTabs(null, tabs, publicView).size).toBe(0);
  });

  it('respecte le mode incognito et la visibilité du Coffre', () => {
    expect([...matchHoveredMangaTabs(paper, tabs, { ...publicView, incognito: true })]).toEqual(['incognito']);
    const vaultVisible = { ...publicView, visiblePrivateIds: new Set(['vault']) };
    expect(matchHoveredMangaTabs(vault, tabs, vaultVisible)).toContain('vault-edition');
    expect(matchHoveredMangaTabs(vault, tabs, publicView).size).toBe(0);
    expect(matchHoveredMangaTabs(paper, tabs, publicView)).not.toContain('vault-edition');
  });
});
