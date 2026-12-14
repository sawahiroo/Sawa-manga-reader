import { memo, useMemo, useState } from 'react';
import ProfileSettings from '../../components/ProfileSettings.jsx';
import {
  Archive,
  BookMarked,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CircleGauge,
  Database,
  Folder,
  Heart,
  Home,
  Layers,
  Library,
  Lock,
  Menu,
  Minus,
  MoreVertical,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Square,
  SlidersHorizontal,
  Star,
  Wrench,
  X
} from 'lucide-react';
import KavitaLibraryView from './KavitaLibraryView.jsx';
import KavitaSeriesView from './KavitaSeriesView.jsx';
import KavitaChapterView from './KavitaChapterView.jsx';
import KavitaToolsView from './KavitaToolsView.jsx';
import KavitaReaderShell from './KavitaReaderShell.jsx';
import KavitaTabsBar from './KavitaTabsBar.jsx';
import KavitaVaultView from './KavitaVaultView.jsx';
import PreviewDisplayControls from '../../components/PreviewDisplayControls.jsx';
import SearchExperience from '../../components/SearchExperience.jsx';
import BulkActionBar from '../../components/BulkActionBar.jsx';
import KavitaEditorDialog from './KavitaEditorDialog.jsx';
import KavitaContextMenu from './KavitaContextMenu.jsx';
import KavitaOnlineMetadataDialog from './KavitaOnlineMetadataDialog.jsx';
import { resolveEditorManga, resolveMangaCollections } from './kavitaState.js';
import { isTextContextRequest } from '../../utils/textContextMenu.js';
import './kavita.css';

const MAIN_NAV = [
  { id: 'dashboard', label: 'Accueil', icon: Home },
  { id: 'favorites', label: 'Favoris', icon: Heart },
  { id: 'collections', label: 'Collections', icon: BookMarked },
  { id: 'recents', label: 'Lectures recentes', icon: BookOpen },
  { id: 'library', label: 'Toutes les series', icon: Library }
];

const TOOL_NAV = [
  { id: 'vault', label: 'Coffre', icon: Lock },
  { id: 'sources', label: 'Sources', icon: Plus },
  { id: 'workbench', label: 'Atelier', icon: SlidersHorizontal },
  { id: 'maintenance', label: 'Maintenance', icon: Wrench }
];

const COLOR_THEMES = [
  { id: 'dark-night', label: 'Dark Night' },
  { id: 'light-paper', label: 'Light Paper' },
  { id: 'coffee-house', label: 'Coffee House' },
  { id: 'neon-city', label: 'Neon City' }
];

function NavButton({ item, active, collapsed, count, onClick }) {
  const Icon = item.icon;
  return (
    <button type="button" className={`kv-nav-button ${active ? 'is-active' : ''}`} onClick={onClick} title={collapsed ? item.label : undefined}>
      <Icon size={18} />
      {!collapsed ? <span>{item.label}</span> : null}
      {!collapsed && count > 0 ? <small>{count}</small> : null}
    </button>
  );
}

function KavitaSettingsPanel({ ui, onChange, onRequestInterfaceMode, onClose }) {
  return (
    <div className="kv-settings-backdrop" onClick={onClose}>
      <aside className="kv-settings-panel" onClick={(event) => event.stopPropagation()}>
        <header>
          <div><strong>Parametres</strong><span>Interface et lecture</span></div>
          <button type="button" className="kv-icon-button" onClick={onClose}><X size={18} /></button>
        </header>
        <ProfileSettings />
        <section>
          <h3>Interface</h3>
          <div className="kv-settings-options">
            <button type="button" className={ui.interfaceMode === 'kavita' ? 'is-active' : ''} onClick={() => onRequestInterfaceMode('kavita')}>
              <Library size={18} /><span><strong>Kavita</strong><small>Navigation plate et dense</small></span>
            </button>
            <button type="button" className={ui.interfaceMode === 'sawa' ? 'is-active' : ''} onClick={() => onRequestInterfaceMode('sawa')}>
              <Star size={18} /><span><strong>Sawa</strong><small>Interface visuelle historique</small></span>
            </button>
          </div>
        </section>
        <section>
          <h3>Theme couleur</h3>
          <div className="kv-theme-list">
            {COLOR_THEMES.map((theme) => (
              <button type="button" key={theme.id} className={ui.theme === theme.id ? 'is-active' : ''} onClick={() => onChange({ theme: theme.id })}>
                <span className={`kv-theme-swatch is-${theme.id}`} />
                {theme.label}
              </button>
            ))}
          </div>
        </section>
        <section>
          <h3>Comportement</h3>
          <label className="kv-settings-toggle"><span>Apercu avant lecture</span><input type="checkbox" checked={Boolean(ui.showPagePreviewBeforeReading)} onChange={(event) => onChange({ showPagePreviewBeforeReading: event.target.checked })} /></label>
          <label className="kv-settings-toggle"><span>Masquage auto du lecteur</span><input type="checkbox" checked={Boolean(ui.autoHideReaderUI)} onChange={(event) => onChange({ autoHideReaderUI: event.target.checked })} /></label>
          <label className="kv-settings-toggle"><span>Lecture continue</span><input type="checkbox" checked={Boolean(ui.autoNextChapter)} onChange={(event) => onChange({ autoNextChapter: event.target.checked })} /></label>
        </section>
        <section>
          <h3>Aperçus</h3>
          <PreviewDisplayControls
            kind="chapter"
            size={ui.chapterCardSize}
            quality={ui.previewQuality}
            onSizeChange={(value) => onChange({ chapterCardSize: value })}
            onQualityChange={(value) => onChange({ previewQuality: value })}
          />
          <PreviewDisplayControls
            kind="page"
            size={ui.pagePreviewSize}
            quality={ui.previewQuality}
            showQuality={false}
            onSizeChange={(value) => onChange({ pagePreviewSize: value })}
            onQualityChange={(value) => onChange({ previewQuality: value })}
          />
        </section>
      </aside>
    </div>
  );
}

function KavitaShell({ model, children }) {
  const {
    ui,
    activeView,
    activeScreen,
    library,
    mangas,
    categories,
    selectedCategoryId,
    currentManga,
    currentChapter,
    annotations,
    collections,
    collectionShowcase = collections,
    tags,
    maintenanceIssues,
    maintenanceStats,
    identitySuggestions = [],
    identityBusy = false,
    workbenchMangas,
    vault,
    vaultMangas = [],
    vaultCategories = [],
    activeVaultCategoryId = null,
    plugins,
    migrationStatus,
    syncStatus,
    scrollKey,
    initialScrollPosition,
    initialScrollTop,
    onScrollPositionChange,
    tabs,
    hoveredTabIds,
    activeTabId,
    workspaces = [],
    activeWorkspaceId,
    search,
    searchState,
    searchSuggestions = [],
    searchResultCount = 0,
    searchChips = [],
    searchStatus = null,
    searchFilterOptions = {},
    settingsOpen,
    readerInputBlocked,
    visionAllowed,
    queueCount,
    queueOpen,
    queueDisabled,
    selectionMode,
    selectedIds,
    selectionHiddenCount = 0,
    bulkTrashJobStatus = null,
    sourcesView,
    actions
  } = model;
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [editor, setEditor] = useState(null);
  const [onlineMetadataMangaId, setOnlineMetadataMangaId] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);
  const [actionError, setActionError] = useState('');
  const {
    onOpenManga,
    onOpenMangaInNewTab,
    onResumeMangaIncognito,
    onOpenSourceSeries,
    onToggleFavorite,
    onSetMangaReadStatus,
    onSearchOnlineMetadata,
    onImportOnlineMetadata,
    onImportComicInfo,
    onPickCover,
    onQueueWorkbench,
    onAddMangaToQueue,
    onAddNextToQueue,
    onSetPrivateFlag,
    onResetMangaProgress,
    onTrashManga,
    onOpenCategoryTrash,
    onOpenChapter,
    onOpenChapterInNewTab,
    onOpenChapterIncognito,
    onSetChapterReadStatus,
    onAddChapterToQueue,
    onAddNextChapterToQueue,
    onResetChapterProgress,
    onToggleCategoryHidden,
    onRemoveCategory,
    onOpenCollection,
    onToggleCollectionPin,
    onToggleTabPin,
    onDuplicateTab,
    onCloseOtherTabs,
    onCloseTabsToRight,
    onMoveTabToWorkspace
  } = actions;
  const contextActions = {
    ...actions,
    onOpenManga,
    onOpenMangaInNewTab,
    onResumeMangaIncognito,
    onOpenSourceSeries,
    onToggleFavorite,
    onSetMangaReadStatus,
    onImportComicInfo,
    onPickCover,
    onQueueWorkbench,
    onAddMangaToQueue,
    onAddNextToQueue,
    onSetPrivateFlag,
    onResetMangaProgress,
    onTrashManga,
    onOpenCategoryTrash,
    onOpenChapter,
    onOpenChapterInNewTab,
    onOpenChapterIncognito,
    onSetChapterReadStatus,
    onAddChapterToQueue,
    onAddNextChapterToQueue,
    onResetChapterProgress,
    onToggleCategoryHidden,
    onRemoveCategory,
    onOpenCollection,
    onToggleCollectionPin,
    onToggleTabPin,
    onDuplicateTab,
    onCloseOtherTabs,
    onCloseTabsToRight,
    onMoveTabToWorkspace
  };
  const collapsed = Boolean(ui.sidebarCollapsed);
  const screenTitle = activeScreen === 'favorites'
    ? 'Favoris'
    : activeScreen === 'recents'
      ? 'Lectures recentes'
      : categories.find((entry) => entry.id === selectedCategoryId)?.name || 'Bibliotheque';
  const searchResultsLabel = search ? `${mangas.length} resultat(s)` : '';
  const visibleToolNav = TOOL_NAV;
  const readerState = activeView.screen === 'reader' && currentManga && currentChapter;
  const selectedCount = selectedIds?.size || 0;
  const editorManga = useMemo(
    () => resolveEditorManga(editor?.mangaId, library)
      || resolveEditorManga(editor?.mangaId, { allMangas: currentManga ? [currentManga] : [] }),
    [currentManga, editor?.mangaId, library]
  );
  const currentMangaCollections = useMemo(
    () => resolveMangaCollections(currentManga, collections),
    [collections, currentManga]
  );
  const onlineMetadataManga = useMemo(
    () => resolveEditorManga(onlineMetadataMangaId, library)
      || resolveEditorManga(onlineMetadataMangaId, { allMangas: currentManga ? [currentManga] : [] }),
    [currentManga, library, onlineMetadataMangaId]
  );
  const openContextMenu = (event, context) => {
    if (isTextContextRequest(event)) return;
    event.preventDefault();
    event.stopPropagation();
    setContextMenu({
      x: Math.max(8, Math.min(event.clientX, window.innerWidth - 306)),
      y: Math.max(8, Math.min(event.clientY, window.innerHeight - Math.min(628, window.innerHeight - 16))),
      context
    });
  };

  const counts = useMemo(() => ({
    favorites: library.favorites?.length || 0,
    recents: library.recents?.length || 0,
    maintenance: maintenanceIssues?.totalCount || 0,
    workbench: workbenchMangas.length || 0,
    vault: vault?.locked ? 0 : vault?.privateCount || 0
  }), [library, maintenanceIssues, vault, workbenchMangas.length]);

  if (readerState) {
    return (
      <>
        <KavitaReaderShell
          key={`${activeTabId}:${currentChapter.id}:${activeView.readerIntent?.token || 'restored'}`}
          manga={currentManga}
          chapter={currentChapter}
          chapters={currentManga.chapters || []}
          annotations={annotations}
          tabs={tabs}
          activeTabId={activeTabId}
          initialPageIndex={activeView.pageIndex}
          initialReaderState={activeView.readerState}
          readerIntent={activeView.readerIntent}
          autoHideUI={ui.autoHideReaderUI}
          autoNextChapter={Boolean(ui.autoNextChapter)}
          playbackSettings={ui}
          onPlaybackSettingsChange={actions.onUpdateSettings}
          inputBlocked={readerInputBlocked}
          visionAllowed={visionAllowed}
          readerSettings={ui.kavitaReaderSettings || {}}
          shortcuts={ui.keyboardShortcuts || {}}
          overlayPinned={Boolean(contextMenu)}
          onExit={actions.onReaderExit}
          onOpenChapter={actions.onOpenReaderChapter}
          onPrefetchChapterPages={actions.onPrefetchChapterPages}
          onUpdateProgress={actions.onUpdateProgress}
          onReaderSettingsChange={actions.onReaderSettingsChange}
          onAddAnnotation={actions.onAddAnnotation}
          onDeleteAnnotation={actions.onDeleteAnnotation}
          onSelectTab={actions.onSelectTab}
          onCloseTab={actions.onCloseTab}
          onNewTab={actions.onNewTab}
          onReorderTabs={actions.onReorderTabs}
          onTabContextMenu={openContextMenu}
        />
        <KavitaContextMenu
          menu={contextMenu}
          actions={contextActions}
          workspaces={workspaces}
          activeWorkspaceId={activeWorkspaceId}
          onEdit={(type, mangaId) => setEditor({ type, mangaId })}
          onOnlineMetadata={setOnlineMetadataMangaId}
          onClose={() => setContextMenu(null)}
          onError={setActionError}
        />
        {actionError ? <div className="kv-action-error" role="alert">{actionError}</div> : null}
        {children}
      </>
    );
  }

  return (
    <div className={`kv-app theme-${ui.theme} ${collapsed ? 'is-sidebar-collapsed' : ''}`} data-interface="kavita">
      <header className="kv-topbar">
        <button type="button" className="kv-topbar-menu" onClick={() => setMobileSidebarOpen((value) => !value)} title="Menu"><Menu size={21} /></button>
        <button type="button" className="kv-brand" onClick={() => actions.onScreenChange('dashboard')}>
          <span><BookOpen size={18} /></span><strong>Sawa</strong>
        </button>
        <SearchExperience
          compact
          className="kv-shared-search"
          state={searchState || { query: search, scope: 'current', filters: [] }}
          onStateChange={actions.onSearchStateChange || ((next) => actions.onSearchChange(next.query))}
          suggestions={searchSuggestions}
          resultCount={searchResultCount}
          advancedChips={searchChips.filter((chip) => chip.kind === 'filter')}
          status={searchStatus}
          filterOptions={searchFilterOptions}
          onCommitSearch={actions.onCommitSearch}
          onSaveSearch={actions.onSaveSearch}
          onClearRecents={actions.onClearSearchRecents}
          onRemoveAdvancedToken={actions.onRemoveAdvancedSearchToken}
          privateContext={activeScreen === 'vault'}
        />
        <div className="kv-topbar-status" title={syncStatus?.task || 'Taches en arriere-plan'}>
          <CircleGauge size={17} />
          <span>{syncStatus?.running ? 'Travail en cours' : 'A jour'}</span>
        </div>
        <button
          type="button"
          className="kv-topbar-action kv-queue-toggle"
          onClick={actions.onToggleQueue}
          disabled={queueDisabled}
          title="File d’attente"
          aria-label="File d’attente"
          aria-expanded={queueOpen}
          aria-controls="reading-queue"
        >
          <Layers size={19} />
          {queueCount > 0 ? <span className="tabsbar-queue-badge" aria-hidden="true">{queueCount > 99 ? '99+' : queueCount}</span> : null}
        </button>
        <button type="button" className="kv-topbar-action" onClick={() => actions.onSettingsOpenChange(true)} title="Parametres"><Settings size={19} /></button>
        <div className="kv-window-actions">
          <button type="button" onClick={() => window.mangaAPI.minimizeWindow()} title="Minimiser"><Minus size={17} /></button>
          <button type="button" onClick={() => window.mangaAPI.toggleMaximizeWindow()} title="Agrandir"><Square size={14} /></button>
          <button type="button" className="is-close" onClick={() => window.mangaAPI.closeWindow()} title="Fermer"><X size={17} /></button>
        </div>
      </header>

      <aside className={`kv-sidebar ${mobileSidebarOpen ? 'is-mobile-open' : ''}`}>
        <button type="button" className="kv-sidebar-collapse" onClick={() => actions.onUpdateSettings({ sidebarCollapsed: !collapsed })} title={collapsed ? 'Deployer' : 'Replier'}>
          {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
        </button>
        <nav>
          {MAIN_NAV.map((item) => (
            <NavButton
              key={item.id}
              item={item}
              collapsed={collapsed}
              active={activeView.screen === 'library' && activeScreen === item.id}
              count={counts[item.id]}
              onClick={() => {
                actions.onScreenChange(item.id);
                setMobileSidebarOpen(false);
              }}
            />
          ))}
        </nav>
        <div className="kv-nav-separator" />
        {!collapsed ? <span className="kv-nav-label">Bibliotheques</span> : null}
        <nav className="kv-category-nav">
          {categories.map((category) => (
            <button
              type="button"
              key={category.id}
              className={`kv-nav-button ${selectedCategoryId === category.id && activeScreen === 'library' ? 'is-active' : ''}`}
              onContextMenu={(event) => openContextMenu(event, { type: 'category', category })}
              onClick={() => {
                actions.onSelectCategory(category.id);
                actions.onScreenChange('library');
                setMobileSidebarOpen(false);
              }}
              title={collapsed ? category.name : undefined}
            >
              <Folder size={17} />
              {!collapsed ? <span>{category.name}</span> : null}
              {!collapsed ? <small>{category.mangas?.length || 0}</small> : null}
            </button>
          ))}
        </nav>
        <div className="kv-nav-separator" />
        <nav>
          {visibleToolNav.map((item) => (
            <NavButton
              key={item.id}
              item={item}
              collapsed={collapsed}
              active={activeView.screen === 'library' && activeScreen === item.id}
              count={counts[item.id]}
              onClick={() => {
                actions.onScreenChange(item.id);
                setMobileSidebarOpen(false);
              }}
            />
          ))}
        </nav>
      </aside>

      <KavitaTabsBar
        tabs={tabs}
        hoveredTabIds={hoveredTabIds}
        activeTabId={activeTabId}
        onSelectTab={actions.onSelectTab}
        onCloseTab={actions.onCloseTab}
        onNewTab={actions.onNewTab}
        onReorderTabs={actions.onReorderTabs}
        onContextMenu={openContextMenu}
      />

      <main className="kv-main">
        {selectionMode ? (
          <BulkActionBar
            selectionCount={selectedCount}
            hiddenCount={selectionHiddenCount}
            onClear={actions.onClearSelection}
            onExit={actions.onExitSelection}
            onSelectAll={actions.onSelectAllSelection}
            onInvert={actions.onInvertSelection}
            onMarkRead={() => actions.onBulkRead(true)}
            onMarkUnread={() => actions.onBulkRead(false)}
            onFavorite={() => actions.onBulkFavorite(true)}
            onUnfavorite={() => actions.onBulkFavorite(false)}
            onOpenCollectionPicker={actions.onOpenBulkCollectionPicker}
            onOpenTagPicker={actions.onOpenBulkTagPicker}
            onQueueWorkbench={actions.onBulkQueueWorkbench}
            onVaultToggle={actions.onBulkVaultToggle}
            vaultActionLabel={actions.bulkVaultActionLabel}
            onGroupEditions={actions.onBulkGroupEditions}
            onTrash={actions.onBulkTrash}
            trashJob={bulkTrashJobStatus}
            onCancelTrash={actions.onCancelBulkTrash}
            onUndo={actions.onBulkUndo}
            undoLabel={actions.bulkUndoLabel}
          />
        ) : null}

        {activeView.screen === 'library' && ['library', 'favorites', 'recents'].includes(activeScreen) ? (
          <KavitaLibraryView
            mangas={mangas}
            title={screenTitle}
            subtitle={searchResultsLabel}
            selectionMode={selectionMode}
            selectedIds={selectedIds}
            onOpenManga={actions.onOpenManga}
            onOpenMangaInNewTab={actions.onOpenMangaInNewTab}
            onContextMenu={openContextMenu}
            onToggleFavorite={actions.onToggleFavorite}
            onToggleSelect={actions.onToggleSelect}
            scrollKey={scrollKey}
            initialScrollPosition={initialScrollPosition}
            initialScrollTop={initialScrollTop}
            onScrollPositionChange={onScrollPositionChange}
          />
        ) : null}

        {activeView.screen === 'library' && activeScreen === 'vault' ? (
          <KavitaVaultView
            vault={vault}
            mangas={vaultMangas}
            categories={vaultCategories}
            activeCategoryId={activeVaultCategoryId}
            selectionMode={selectionMode}
            selectedIds={selectedIds}
            onSetupPin={actions.onSetupVault}
            onUnlock={actions.onUnlockVault}
            onLock={actions.onLockVault}
            onSelectCategory={actions.onSelectVaultCategory}
            onToggleSelectionMode={actions.onToggleSelectionMode}
            onToggleSelect={actions.onToggleSelect}
            onOpenManga={actions.onOpenManga}
            onOpenMangaInNewTab={actions.onOpenMangaInNewTab}
            onToggleFavorite={actions.onToggleFavorite}
            onContextMenu={openContextMenu}
            onToggleBlur={actions.onToggleVaultBlur}
            onToggleStealth={actions.onToggleVaultStealth}
            scrollKey={scrollKey}
            initialScrollPosition={initialScrollPosition}
            initialScrollTop={initialScrollTop}
            onScrollPositionChange={onScrollPositionChange}
          />
        ) : null}

        {sourcesView}
        {activeView.screen === 'library' && !['library', 'favorites', 'recents', 'vault'].includes(activeScreen) && !sourcesView ? (
          <KavitaToolsView
            screen={activeScreen}
            library={library}
            collections={collectionShowcase}
            recommendations={model.recommendations}
            showRecommendations={model.showRecommendations}
            showReadingStatistics={model.showReadingStatistics}
            statisticsViewKey={model.statisticsViewKey}
            tags={model.tags}
            smartCollectionMangas={model.smartCollectionMangas}
            requestedCollectionId={model.requestedCollectionId}
            maintenanceIssues={maintenanceIssues}
            maintenanceStats={maintenanceStats}
            namingLibrary={model.namingLibrary}
            identitySuggestions={identitySuggestions}
            identityBusy={identityBusy}
            workbenchMangas={workbenchMangas}
            plugins={plugins}
            migrationStatus={migrationStatus}
            onOpenManga={actions.onOpenManga}
            onOpenMangaInNewTab={actions.onOpenMangaInNewTab}
            onResumeManga={actions.onResumeManga}
            onSaveSmartCollection={actions.onSaveSmartCollection}
            onDeleteSmartCollection={actions.onDeleteSmartCollection}
            onContextMenu={openContextMenu}
            onForceRescan={actions.onForceRescan}
            onRunDeepScan={actions.onRunDeepScan}
            onRebuildDerivedData={actions.onRebuildDerivedData}
            onAnalyzeMigration={actions.onAnalyzeMigration}
            onRunMigration={actions.onRunMigration}
            onAnalyzeIdentities={actions.onAnalyzeIdentities}
            onDecideIdentitySuggestion={actions.onDecideIdentitySuggestion}
            onOpenSettings={() => actions.onSettingsOpenChange(true)}
          />
        ) : null}

        {activeView.screen === 'manga' && currentManga ? (
          <KavitaSeriesView
            manga={currentManga}
            editionCatalogAllowed={model.editionCatalogAllowed}
            onOpenSourceSeries={actions.onOpenSourceSeries}
            annotations={annotations}
            onBack={actions.onBack}
            onResume={() => actions.onResumeManga(currentManga.id)}
            onOpenChapter={(chapterId) => actions.onOpenChapter(currentManga.id, chapterId, 0)}
            onOpenChapterInNewTab={(chapterId, options) => actions.onOpenChapterInNewTab(currentManga.id, chapterId, 0, options)}
            onToggleFavorite={actions.onToggleFavorite}
            collections={currentMangaCollections}
            onEditMetadata={() => setEditor({ type: 'metadata', mangaId: currentManga.id })}
            onManageCover={actions.onPickCover}
            onManageTags={() => setEditor({ type: 'tags', mangaId: currentManga.id })}
            onAddToCollection={() => setEditor({ type: 'collections', mangaId: currentManga.id })}
            onSelectEdition={actions.onSelectEdition}
            onSetPreferredEdition={actions.onSetPreferredEdition}
            onUngroupEditions={actions.onUngroupEditions}
            chapterCardSize={ui.chapterCardSize}
            previewQuality={ui.previewQuality}
            onPreviewSettingsChange={actions.onUpdateSettings}
            onContextMenu={openContextMenu}
          />
        ) : null}

        {activeView.screen === 'preview' && currentManga && currentChapter ? (
          <KavitaChapterView
            manga={currentManga}
            chapter={currentChapter}
            annotations={annotations}
            pagePreviewSize={ui.pagePreviewSize}
            previewQuality={ui.previewQuality}
            onPreviewSettingsChange={actions.onUpdateSettings}
            onBack={actions.onBack}
            onReadFrom={(pageIndex) => actions.onReadFrom(currentManga.id, currentChapter.id, pageIndex)}
            onReadFromInNewTab={(pageIndex, options) => actions.onReadFromInNewTab(currentManga.id, currentChapter.id, pageIndex, options)}
          />
        ) : null}
      </main>

      {settingsOpen ? (
        <KavitaSettingsPanel
          ui={ui}
          onChange={actions.onUpdateSettings}
          onRequestInterfaceMode={actions.onRequestInterfaceMode}
          onClose={() => actions.onSettingsOpenChange(false)}
        />
      ) : null}
      <KavitaEditorDialog
        editor={editor}
        manga={editorManga}
        tags={tags}
        collections={collections}
        onClose={() => setEditor(null)}
        onSaveMetadata={actions.onSaveMetadata}
        onToggleTag={actions.onToggleTag}
        onCreateTag={actions.onCreateTag}
        onDeleteTag={actions.onDeleteTag}
        onAddToCollection={actions.onAddToCollection}
        onRemoveFromCollection={actions.onRemoveFromCollection}
        onCreateCollection={actions.onCreateCollection}
        onOpenCover={actions.onPickCover}
      />
      <KavitaOnlineMetadataDialog
        manga={onlineMetadataManga}
        onClose={() => setOnlineMetadataMangaId(null)}
        onSearch={onSearchOnlineMetadata}
        onImport={onImportOnlineMetadata}
      />
      <KavitaContextMenu
        menu={contextMenu}
        actions={contextActions}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        onEdit={(type, mangaId) => setEditor({ type, mangaId })}
        onOnlineMetadata={setOnlineMetadataMangaId}
        onClose={() => setContextMenu(null)}
        onError={setActionError}
      />
      {actionError ? (
        <div className="kv-action-error" role="alert">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError('')} title="Fermer"><X size={15} /></button>
        </div>
      ) : null}
      {children}
    </div>
  );
}

export default memo(KavitaShell);
