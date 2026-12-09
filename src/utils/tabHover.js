const mangaScreens = new Set(['manga', 'preview', 'reader']);
const noMatches = new Set();

function mangaWorkKey(manga) {
  if (!manga) return null;
  return manga.workGroup?.id ? `work:${manga.workGroup.id}` : `edition:${manga.id}`;
}

export function matchHoveredMangaTabs(manga, tabContents, { incognito, visiblePrivateIds }) {
  if (!manga || (manga.isPrivate && !visiblePrivateIds.has(manga.id))) return noMatches;

  const matches = new Set();
  const workKey = mangaWorkKey(manga);
  for (const { tab, view, manga: tabManga } of tabContents) {
    if (Boolean(tab.incognito) !== incognito || !tabManga) continue;
    if (!mangaScreens.has(view.screen) || (tabManga.isPrivate && !visiblePrivateIds.has(tabManga.id))) continue;
    if (workKey === mangaWorkKey(tabManga)) matches.add(tab.id);
  }
  return matches.size ? matches : noMatches;
}
