const MAX_ACTIVE_INTERVAL_MS = 30_000;
const EVENT_ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function createReadingEventTracker({ now = () => performance.now(), utcNow = () => new Date().toISOString() } = {}) {
  let context = null;
  let last = null;
  let activityAt = null;
  const recentIds = new Set();
  return {
    setContext(value) {
      const next = value?.mangaId && value?.chapterId && !value.incognito
        ? { mangaId: value.mangaId, chapterId: value.chapterId, tabId: value.tabId, workspaceId: value.workspaceId }
        : null;
      if (!next?.tabId || context?.tabId !== next.tabId || context.workspaceId !== next.workspaceId
        || context.mangaId !== next.mangaId) {
        last = null;
        activityAt = next?.tabId ? now() : null;
      }
      context = next;
    },
    activity() {
      if (!context?.tabId) return;
      const time = now();
      if (activityAt === null || time - activityAt > MAX_ACTIVE_INTERVAL_MS) last = null;
      activityAt = time;
    },
    pause() {
      last = null;
    },
    observe(payload) {
      const { eventId, mangaId, chapterId, pageIndex, tabId, workspaceId } = payload;
      if (!EVENT_ID.test(eventId || '') || recentIds.has(eventId)
        || context?.mangaId !== mangaId || context?.chapterId !== chapterId
        || (context.tabId && (context.tabId !== tabId || context.workspaceId !== workspaceId))
        || !Number.isSafeInteger(pageIndex) || pageIndex < 0) return null;

      const time = now();
      if (context.tabId && (activityAt === null || time - activityAt > MAX_ACTIVE_INTERVAL_MS)) return null;
      const elapsed = last ? Math.round(time - last.observedAt) : 0;
      if (last?.chapterId === chapterId && last.pageIndex === pageIndex && elapsed >= 0 && elapsed <= MAX_ACTIVE_INTERVAL_MS) return null;
      return {
        id: eventId, mangaId, chapterId, pageIndex, occurredAt: utcNow(), observedAt: time,
        activeMs: elapsed > 0 && elapsed <= MAX_ACTIVE_INTERVAL_MS ? elapsed : 0
      };
    },
    committed(event) {
      if (!event) return;
      last = event;
      recentIds.add(event.id);
      if (recentIds.size > 1024) recentIds.delete(recentIds.values().next().value);
    }
  };
}

module.exports = { createReadingEventTracker };
