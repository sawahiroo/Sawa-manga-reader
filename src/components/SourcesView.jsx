import SourcesExplorer from './SourcesExplorer.jsx';
import SourcesAddonManager from './SourcesAddonManager.jsx';
import ConnectedLibraryPanel from './ConnectedLibraryPanel.jsx';
import { SearchIcon, RefreshIcon } from './Icons.jsx';

export default function SourcesView({
  plugin,
  webSourcesEnabled,
  connectedAllowed,
  section = 'explorer',
  categories = [],
  defaultCategoryId = '',
  context = null,
  recentSeries = [],
  linkedSeries = [],
  initialScrollTop = 0,
  onSectionChange,
  onImported,
  onOpenLinked,
  onScrollPositionChange
}) {
  const activeSection = webSourcesEnabled ? section : 'connected';
  return (
    <section
      className="sources-view"
      onScroll={(event) => onScrollPositionChange?.(event.currentTarget.scrollTop)}
      ref={(node) => {
        if (node && typeof initialScrollTop === 'number') {
          node.scrollTop = initialScrollTop;
        }
      }}
    >
      <div className="sources-view-topbar">
        <div className="sources-view-topbar-copy">
          <h1>Sources</h1>
        </div>

        <div className="sources-view-topbar-actions">
          {webSourcesEnabled && <button
            type="button"
            className={`ghost-button ${section === 'explorer' ? 'active' : ''}`}
            onClick={() => onSectionChange?.('explorer')}
          >
            <SearchIcon size={16} /> Explorer
          </button>}
          {webSourcesEnabled && <button
            type="button"
            className={`ghost-button ${section === 'catalogue' ? 'active' : ''}`}
            onClick={() => onSectionChange?.('catalogue')}
          >
            <RefreshIcon size={16} /> Dépôts et extensions
          </button>}
          <button type="button" className={`ghost-button ${activeSection === 'connected' ? 'active' : ''}`}
            onClick={() => onSectionChange?.('connected')}>
            Bibliothèque connectée
          </button>
        </div>
      </div>

      <div className="sources-view-panel">
        {activeSection === 'connected' ? (
          connectedAllowed
            ? <ConnectedLibraryPanel webSourcesEnabled={webSourcesEnabled} onOpenLinked={onOpenLinked} />
            : <p>Ouvre un onglet public pour accéder à la bibliothèque connectée.</p>
        ) : activeSection === 'catalogue' ? (
          <SourcesAddonManager plugin={plugin} onOpenSources={() => onSectionChange?.('explorer')} />
        ) : (
          <SourcesExplorer
            categories={categories}
            defaultCategoryId={defaultCategoryId}
            initialContext={context}
            initialRecentSeries={recentSeries}
            initialLinkedSeries={linkedSeries}
            onImported={onImported}
          />
        )}
      </div>
    </section>
  );
}
