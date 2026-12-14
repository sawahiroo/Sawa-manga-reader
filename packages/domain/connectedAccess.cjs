const CONNECTED_CONTRACT_VERSION = 1;

function createConnectedAccess({ getLibrary, getPrivateIds, getHiddenCategories, canOpen }) {
  function publicWorks(actor) {
    if (!actor?.profileId || actor.incognito) return [];
    const library = getLibrary(actor.profileId);
    if (!library) return [];
    const privateIds = getPrivateIds(actor.profileId, library);
    const hiddenCategories = getHiddenCategories(actor.profileId);
    return (library.allMangas || []).filter(manga => !manga.categoryHidden && !privateIds.has(manga.id) && !hiddenCategories.has(manga.categoryId));
  }

  function work(actor, workId) {
    return publicWorks(actor).find(manga => manga.id === workId || manga.locationId === workId) || null;
  }

  function chapter(actor, { workId, chapterId }) {
    const item = work(actor, workId)?.chapters?.find(entry => entry.id === chapterId || entry.locationId === chapterId);
    return item && canOpen(actor.profileId, item) ? item : null;
  }

  function summary(actor, workId) {
    const item = work(actor, workId);
    if (!item) return null;
    return { version: CONNECTED_CONTRACT_VERSION, id: item.locationId || item.id,
      title: item.displayTitle, chapters: (item.chapters || []).filter(chapter => canOpen(actor.profileId, chapter))
        .map(chapter => ({ id: chapter.locationId || chapter.id, title: chapter.name })) };
  }

  return { publicWorks, work, chapter, summary };
}

module.exports = { CONNECTED_CONTRACT_VERSION, createConnectedAccess };
