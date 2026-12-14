import { normalizeSearchState, SEARCH_PRIVACY_VERSION } from './searchSession.js';
import { normalizeScrollPositions } from './scrollPositions.js';

export function sanitizeReaderState(state = null) {
  if (!state || typeof state !== 'object') return null;
  const zoom = Number(state.zoom);
  const scrollTop = Number(state.scrollTop);
  const scrollRatio = Number(state.scrollRatio);
  const anchorPageIndex = state.anchorPageIndex == null ? NaN : Number(state.anchorPageIndex);
  const intraPageOffset = Number(state.intraPageOffset);
  const furthestPageIndex = Number(state.furthestPageIndex);
  return {
    mode: typeof state.mode === 'string' ? state.mode : null,
    fitMode: typeof state.fitMode === 'string' ? state.fitMode : null,
    zoom: Number.isFinite(zoom) ? zoom : null,
    scrollTop: Number.isFinite(scrollTop) ? scrollTop : 0,
    scrollRatio: Number.isFinite(scrollRatio) ? scrollRatio : 0,
    anchorPageIndex: Number.isFinite(anchorPageIndex) ? Math.max(0, Math.floor(anchorPageIndex)) : null,
    intraPageOffset: Number.isFinite(intraPageOffset) ? Math.max(0, intraPageOffset) : 0,
    furthestPageIndex: Number.isFinite(furthestPageIndex) ? Math.max(0, Math.floor(furthestPageIndex)) : null
  };
}

export function sanitizeReaderIntent(intent = null) {
  if (!intent || typeof intent !== 'object') return null;
  const kind = ['normal', 'exact-page', 'restart'].includes(intent.kind) ? intent.kind : 'normal';
  return {
    kind,
    pageIndex: Math.max(0, Math.floor(Number(intent.pageIndex) || 0)),
    token: typeof intent.token === 'string' && intent.token ? intent.token : `${kind}-restored`
  };
}

export function normalizeView(view = {}) {
  const normalizedReaderState = sanitizeReaderState(view?.readerState);
  return {
    screen: 'library',
    mangaId: null,
    chapterId: null,
    pageIndex: 0,
    ...view,
    readerState: normalizedReaderState,
    readerIntent: sanitizeReaderIntent(view?.readerIntent),
    readerNotice: typeof view?.readerNotice === 'string' ? view.readerNotice : null
  };
}

const TAB_SCREEN_KEYS = new Set([
  'library', 'dashboard', 'favorites', 'recents', 'collections',
  'maintenance', 'workbench', 'vault', 'sources'
]);

export function normalizeTabScreen(screen) {
  const value = String(screen || '').trim();
  return TAB_SCREEN_KEYS.has(value) ? value : 'library';
}

export function normalizeVaultCategoryFilterId(value) {
  const normalized = String(value || '').trim();
  return normalized || null;
}

let tabSequence = 0;
export function createTab(initialView, seedStack = [], options = {}) {
  tabSequence += 1;
  return {
    id: `tab-${Date.now()}-${tabSequence}`,
    screen: normalizeTabScreen(options?.screen),
    vaultCategoryFilterId: normalizeVaultCategoryFilterId(options?.vaultCategoryFilterId),
    pinned: false,
    incognito: Boolean(options?.incognito),
    searchPrivate: Boolean(options?.searchPrivate),
    searchState: normalizeSearchState(options?.searchState),
    stack: [...seedStack.map(normalizeView), normalizeView(initialView)]
  };
}

export const INITIAL_TAB = createTab(normalizeView());
export const MAX_WORKSPACES = 8;
const WORKSPACE_ICON_KEYS = ['home', 'library', 'layout', 'scroll', 'heart', 'sparkles', 'layers', 'book'];
let workspaceSequence = 0;

function defaultWorkspaceName(index) {
  return `Espace ${index + 1}`;
}

function nextWorkspaceId() {
  workspaceSequence += 1;
  return `workspace-${Date.now()}-${workspaceSequence}`;
}

export function sanitizeTab(candidate, fallbackIdPrefix = 'restored') {
  const stack = Array.isArray(candidate?.stack) && candidate.stack.length > 0
    ? candidate.stack.map(normalizeView)
    : [normalizeView()];

  return {
    id: typeof candidate?.id === 'string' && candidate.id.trim()
      ? candidate.id
      : `${fallbackIdPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    screen: normalizeTabScreen(candidate?.screen),
    vaultCategoryFilterId: normalizeVaultCategoryFilterId(candidate?.vaultCategoryFilterId),
    pinned: Boolean(candidate?.pinned),
    incognito: Boolean(candidate?.incognito),
    searchPrivate: Boolean(candidate?.searchPrivate),
    searchState: normalizeSearchState(candidate?.searchState, candidate?.search),
    stack
  };
}

function sanitizeWorkspace(candidate, index = 0) {
  const id = typeof candidate?.id === 'string' && candidate.id.trim()
    ? candidate.id
    : nextWorkspaceId();

  const name = typeof candidate?.name === 'string' && candidate.name.trim()
    ? candidate.name.trim()
    : defaultWorkspaceName(index);

  const iconKey = WORKSPACE_ICON_KEYS.includes(candidate?.iconKey)
    ? candidate.iconKey
    : WORKSPACE_ICON_KEYS[index % WORKSPACE_ICON_KEYS.length];

  const tabs = Array.isArray(candidate?.tabs) && candidate.tabs.length > 0
    ? candidate.tabs.map((tab, tabIndex) => sanitizeTab(tab, `${id}-${tabIndex}`))
    : [createTab(normalizeView())];

  const activeTabId = tabs.some((tab) => tab.id === candidate?.activeTabId)
    ? candidate.activeTabId
    : tabs[0].id;

  return {
    id,
    name,
    iconKey,
    tabs,
    activeTabId
  };
}

export function createWorkspace(index = 0, overrides = {}) {
  return sanitizeWorkspace({
    id: nextWorkspaceId(),
    name: defaultWorkspaceName(index),
    iconKey: WORKSPACE_ICON_KEYS[index % WORKSPACE_ICON_KEYS.length],
    tabs: [createTab(normalizeView())],
    ...overrides
  }, index);
}

export const INITIAL_WORKSPACE = createWorkspace(0, {
  tabs: [INITIAL_TAB],
  activeTabId: INITIAL_TAB.id
});

export function restoreSessionModel(session) {
  const requiresSearchPrivacyMigration = Number(session?.searchPrivacyVersion || 0) < SEARCH_PRIVACY_VERSION;
  const migrateWorkspaceSearchPrivacy = (workspace) => {
    if (!requiresSearchPrivacyMigration) return workspace;
    return {
      ...workspace,
      tabs: workspace.tabs.map((tab) => ({
        ...tab,
        searchPrivate: false,
        searchState: normalizeSearchState(null)
      }))
    };
  };

  if ([2, 3, 4, 5, 6, 7, 8].includes(Number(session?.version)) && Array.isArray(session?.workspaces) && session.workspaces.length > 0) {
    const restoredWorkspaces = session.workspaces
      .slice(0, MAX_WORKSPACES)
      .map((workspace, index) => migrateWorkspaceSearchPrivacy(sanitizeWorkspace(workspace, index)));

    return {
      searchPrivacyVersion: SEARCH_PRIVACY_VERSION,
      version: 8,
      workspaces: restoredWorkspaces,
      activeWorkspaceId: restoredWorkspaces.some((workspace) => workspace.id === session?.activeWorkspaceId)
        ? session.activeWorkspaceId
        : restoredWorkspaces[0].id,
      scrollPositions: Number(session?.version) >= 3 ? normalizeScrollPositions(session.scrollPositions) : {}
    };
  }

  const restoredTabs = Array.isArray(session?.tabs) && session.tabs.length > 0
    ? session.tabs.map((tab, index) => sanitizeTab(tab, `restored-${index}`))
    : [createTab(normalizeView())];
  const privacySafeTabs = requiresSearchPrivacyMigration
    ? restoredTabs.map((tab) => ({
        ...tab,
        searchPrivate: false,
        searchState: normalizeSearchState(null)
      }))
    : restoredTabs;

  const restoredActiveTabId = privacySafeTabs.some((tab) => tab.id === session?.activeTabId)
    ? session.activeTabId
    : privacySafeTabs[0].id;

  const defaultWorkspace = sanitizeWorkspace({
    id: nextWorkspaceId(),
    name: defaultWorkspaceName(0),
    iconKey: WORKSPACE_ICON_KEYS[0],
    tabs: privacySafeTabs,
    activeTabId: restoredActiveTabId
  }, 0);

  return {
    searchPrivacyVersion: SEARCH_PRIVACY_VERSION,
    version: 8,
    workspaces: [defaultWorkspace],
    activeWorkspaceId: defaultWorkspace.id,
    scrollPositions: {}
  };
}

export function getTabView(tab) {
  return tab?.stack?.[tab.stack.length - 1] ?? normalizeView();
}
