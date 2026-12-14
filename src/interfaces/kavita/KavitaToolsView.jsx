import { lazy, memo, Suspense, useEffect, useState } from 'react';
import { Database, FolderSearch, Play, RefreshCw, Wrench } from 'lucide-react';
import { resolveTabOpenIntent } from './tabInteractions.js';
import CollectionCoverPreview from '../../components/CollectionCoverPreview.jsx';
import NamingPlanPanel from '../../components/NamingPlanPanel.jsx';
import RecommendationReasons, { RecommendationStatus } from '../../components/RecommendationReasons.jsx';
import ReadingStatisticsPanel from '../../components/ReadingStatisticsPanel.jsx';

const SmartCollectionModal = lazy(() => import('../../components/CollectionsView.jsx').then((module) => ({ default: module.SmartCollectionModal })));

function Metric({ label, value }) {
  return <div className="kv-metric"><strong>{value}</strong><span>{label}</span></div>;
}

function KavitaToolsView({
  screen,
  library,
  collections = [],
  recommendations,
  showRecommendations,
  showReadingStatistics,
  statisticsViewKey,
  smartCollectionMangas,
  requestedCollectionId,
  tags,
  maintenanceIssues,
  maintenanceStats,
  namingLibrary,
  identitySuggestions = [],
  identityBusy = false,
  workbenchMangas = [],
  plugins = [],
  migrationStatus,
  onOpenManga,
  onOpenMangaInNewTab,
  onResumeManga,
  onSaveSmartCollection,
  onDeleteSmartCollection,
  onContextMenu,
  onForceRescan,
  onRunDeepScan,
  onRebuildDerivedData,
  onAnalyzeMigration,
  onRunMigration,
  onAnalyzeIdentities,
  onDecideIdentitySuggestion,
  onOpenSettings
}) {
  const [selectedCollectionId, setSelectedCollectionId] = useState(null);
  const [editingCollection, setEditingCollection] = useState(null);

  useEffect(() => {
    setSelectedCollectionId(screen === 'collections' ? requestedCollectionId : null);
    setEditingCollection(null);
  }, [screen, requestedCollectionId]);

  function openManga(event, mangaId, openCurrent = onOpenManga) {
    const intent = resolveTabOpenIntent(event, false);
    if (intent === 'current') openCurrent?.(mangaId);
    else onOpenMangaInNewTab?.(mangaId, { activate: intent === 'foreground' });
  }

  function openMangaOnMiddleClick(event, mangaId) {
    if (event.button !== 1) return;
    event.preventDefault();
    event.stopPropagation();
    onOpenMangaInNewTab?.(mangaId, { activate: false });
  }

  if (screen === 'collections') {
    const selected = collections.find((collection) => collection.id === selectedCollectionId);
    const canEdit = selected?.isSmart && !selected.builtIn;
    const isResume = selected?.id === 'smart-continue';
    return (
      <section className="kv-tool-view">
        <header className="kv-page-heading">
          <div>
            <h1>{selected?.name || 'Collections'}</h1>
            <p>{selected ? selected.description : `${collections.length} collection(s)`}</p>
          </div>
          <div className="kv-inline-actions">
            {selected ? (
              <button type="button" className="kv-secondary-action" onClick={() => setSelectedCollectionId(null)}>Retour aux collections</button>
            ) : (
              <button type="button" className="kv-secondary-action" onClick={() => setEditingCollection({})}>Nouvelle collection intelligente</button>
            )}
            {canEdit ? (
              <>
                <button type="button" onClick={() => setEditingCollection(selected)}>Modifier</button>
                <button type="button" onClick={() => {
                  onDeleteSmartCollection?.(selected.id);
                  setSelectedCollectionId(null);
                }}>Supprimer</button>
              </>
            ) : null}
          </div>
        </header>
        {selected ? (
          <div className="kv-flat-list" data-collection-results>
            {selected.mangas.length === 0 ? <p>Aucun manga dans cette collection.</p> : selected.mangas.map((manga) => (
              <button key={manga.id} data-manga-id={manga.id} type="button"
                onClick={(event) => openManga(event, manga.id, isResume ? onResumeManga : onOpenManga)}
                onMouseDown={(event) => { if (event.button === 1) event.preventDefault(); }}
                onAuxClick={(event) => openMangaOnMiddleClick(event, manga.id)}
                onContextMenu={(event) => onContextMenu?.(event, { type: 'manga', manga })}>
                <strong>{manga.displayTitle}</strong>
                <span>{isResume ? 'Reprendre' : 'Ouvrir'}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="kv-collection-showcase">
            {collections.map((collection) => (
              <article key={collection.id} data-collection-id={collection.id} onContextMenu={(event) => onContextMenu?.(event, { type: 'collection', collection })}>
                <CollectionCoverPreview collection={collection} mangas={collection.mangas || []} compact />
                <button type="button" className="kv-collection-open" onClick={() => setSelectedCollectionId(collection.id)}>
                  <strong>{collection.name}</strong>
                  <span>{collection.mangaIds?.length || 0} manga(s)</span>
                </button>
                {collection.description ? <span>{collection.description}</span> : null}
              </article>
            ))}
          </div>
        )}
        {editingCollection ? (
          <Suspense fallback={null}>
            <SmartCollectionModal initial={editingCollection.id ? editingCollection : null} tags={tags}
              collections={collections.filter((collection) => !collection.isSmart)} mangas={smartCollectionMangas}
              onClose={() => setEditingCollection(null)} onSubmit={onSaveSmartCollection} />
          </Suspense>
        ) : null}
      </section>
    );
  }

  if (screen === 'maintenance') {
    return (
      <section className="kv-tool-view">
        <header className="kv-page-heading"><div><h1>Maintenance</h1><p>Diagnostic, index et migration locale</p></div></header>
        <div className="kv-metric-strip">
          <Metric label="Couvertures manquantes" value={maintenanceIssues?.missingCoverCount || 0} />
          <Metric label="Metadata incompletes" value={maintenanceIssues?.missingMetadataCount || 0} />
          <Metric label="Groupes dupliques" value={maintenanceIssues?.duplicateGroupCount || 0} />
          <Metric label="Series indexees" value={maintenanceStats?.mangaCount || library.allMangas?.length || 0} />
          {maintenanceStats?.diagnostics?.enabled ? (
            <Metric label="Latence p95" value={`${maintenanceStats?.diagnostics?.eventLoop?.p95Ms || 0} ms`} />
          ) : null}
        </div>
        {namingLibrary ? <NamingPlanPanel library={namingLibrary} /> : null}
        <div className="kv-action-table">
          <button type="button" onClick={onForceRescan}><RefreshCw size={17} /><span><strong>Rescan rapide</strong><small>Relit les bibliotheques configurees.</small></span></button>
          <button type="button" onClick={onRunDeepScan}><FolderSearch size={17} /><span><strong>Analyse profonde</strong><small>Recalcule les informations de fichiers.</small></span></button>
          <button type="button" onClick={onRebuildDerivedData}><Database size={17} /><span><strong>Reconstruire les index</strong><small>Reconstruit les donnees derivees.</small></span></button>
          <button type="button" onClick={onAnalyzeMigration}><Wrench size={17} /><span><strong>Analyser la migration</strong><small>Etat: {migrationStatus?.status || 'non analysee'}.</small></span></button>
          <button type="button" onClick={onRunMigration}><Play size={17} /><span><strong>Lancer la migration v2</strong><small>Backup et transaction avant ecriture.</small></span></button>
          <button type="button" disabled={identityBusy} onClick={onAnalyzeIdentities}><FolderSearch size={17} /><span><strong>Déplacements et éditions</strong><small>{identitySuggestions.length} suggestion(s) à vérifier.</small></span></button>
        </div>
        {identitySuggestions.length ? (
          <div className="kv-flat-list">
            {identitySuggestions.slice(0, 20).map((suggestion) => (
              <article key={suggestion.id}>
                <div>
                  <strong>{suggestion.kind === 'edition' ? 'Éditions alternatives' : 'Déplacement probable'}</strong>
                  <span>{Math.round(Number(suggestion.score || 0) * 100)}% · {(suggestion.reasons || []).join(' · ')}</span>
                </div>
                <div className="kv-inline-actions">
                  <button type="button" onClick={() => onOpenManga?.(suggestion.toMangaId)}>Vérifier</button>
                  <button type="button" onClick={() => onDecideIdentitySuggestion?.(suggestion.id, 'reject')}>Refuser</button>
                  <button type="button" onClick={() => onDecideIdentitySuggestion?.(suggestion.id, 'accept')}>Confirmer</button>
                </div>
              </article>
            ))}
          </div>
        ) : null}
      </section>
    );
  }

  if (screen === 'workbench') {
    return (
      <section className="kv-tool-view">
        <header className="kv-page-heading"><div><h1>Atelier metadata</h1><p>{workbenchMangas.length} element(s) en attente</p></div></header>
        <div className="kv-flat-list">
          {workbenchMangas.map((manga) => (
            <button
              key={manga.id}
              type="button"
              onClick={(event) => openManga(event, manga.id)}
              onMouseDown={(event) => {
                if (event.button === 1) event.preventDefault();
              }}
              onAuxClick={(event) => openMangaOnMiddleClick(event, manga.id)}
            >
              <div><strong>{manga.displayTitle}</strong><span>{manga.author || 'Auteur non renseigne'}</span></div>
              <span>Ouvrir</span>
            </button>
          ))}
        </div>
      </section>
    );
  }

  if (screen === 'sources') {
    return (
      <section className="kv-tool-view">
        <header className="kv-page-heading"><div><h1>Sources</h1><p>Extensions et imports web</p></div><button type="button" className="kv-secondary-action" onClick={onOpenSettings}>Gerer</button></header>
        <div className="kv-flat-list">
          {plugins.map((plugin) => (
            <article key={plugin.id}>
              <div><strong>{plugin.name || plugin.id}</strong><span>{plugin.description || 'Extension Sawa'}</span></div>
              <span>{plugin.enabled ? 'Active' : plugin.installed ? 'Desactivee' : 'Non installee'}</span>
            </article>
          ))}
        </div>
      </section>
    );
  }

  const recentCount = library.recents?.length || 0;
  return (
    <section className="kv-tool-view">
      <header className="kv-page-heading"><div><h1>Accueil</h1><p>Vue d ensemble de la bibliotheque</p></div></header>
      <div className="kv-metric-strip">
        <Metric label="Series" value={library.allMangas?.length || 0} />
        <Metric label="Favoris" value={library.favorites?.length || 0} />
        <Metric label="Lectures recentes" value={recentCount} />
        <Metric label="Collections" value={collections.length} />
      </div>
      {showReadingStatistics ? <ReadingStatisticsPanel key={statisticsViewKey} /> : null}
      {showRecommendations ? (
        <section className="kv-recommendations" aria-labelledby="kavita-recommendations-title">
          <div className="kv-section-heading"><h2 id="kavita-recommendations-title">Suggestions de lecture</h2></div>
          {recommendations?.entries.length ? (
            <div className="kv-flat-list">
              {recommendations.entries.map(({ manga, reasons }) => (
                <button key={manga.id} data-manga-id={manga.id} type="button"
                  onClick={(event) => openManga(event, manga.id)}
                  onMouseDown={(event) => { if (event.button === 1) event.preventDefault(); }}
                  onAuxClick={(event) => openMangaOnMiddleClick(event, manga.id)}>
                  <span><strong>{manga.displayTitle}</strong><RecommendationReasons reasons={reasons} /></span>
                </button>
              ))}
            </div>
          ) : <RecommendationStatus recommendations={recommendations} />}
        </section>
      ) : null}
      <div className="kv-section-heading"><h2>Reprendre la lecture</h2></div>
      <div className="kv-flat-list">
        {(library.recents || []).slice(0, 12).map((entry) => (
          <button
            key={`${entry.mangaId}-${entry.chapterId}`}
            type="button"
            onClick={(event) => openManga(event, entry.mangaId)}
            onMouseDown={(event) => {
              if (event.button === 1) event.preventDefault();
            }}
            onAuxClick={(event) => openMangaOnMiddleClick(event, entry.mangaId)}
          >
            <div><strong>{entry.mangaTitle}</strong><span>{entry.chapterName || 'Derniere lecture'}</span></div>
            <span>Page {Number(entry.pageIndex || 0) + 1}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export default memo(KavitaToolsView);
