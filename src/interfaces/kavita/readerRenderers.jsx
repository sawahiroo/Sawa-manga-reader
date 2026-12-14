import { memo } from 'react';
import MediaAsset from '../../components/MediaAsset.jsx';

function PageAsset({ page, index, className = '', style, lazy = false, onLoad, part }) {
  if (!page) return <div className={`kv-reader-missing-page ${className}`}>Page indisponible</div>;
  return (
    <MediaAsset
      src={page.src}
      alt={`Page ${index + 1}${part ? ` · moitié ${part}` : ''}`}
      onLoad={onLoad}
      className={className}
      style={style}
      mediaType={page.sourceType || 'image'}
      filePath={page.path}
      pageNumber={page.pdfPageNumber || index + 1}
      maxWidth={2000}
      maxHeight={2600}
      loading={lazy ? 'lazy' : 'eager'}
      lazy={lazy}
    />
  );
}

export const SinglePageRenderer = memo(function SinglePageRenderer({ pages, pageIndex, fitMode, imageStyle, onLastPageReady }) {
  return <div className={`kv-reader-single is-${fitMode}`}><PageAsset page={pages[pageIndex]} index={pageIndex} className="kv-reader-page" style={imageStyle} onLoad={pageIndex === pages.length - 1 ? onLastPageReady : undefined} /></div>;
});

export const DoublePageRenderer = memo(function DoublePageRenderer({ pages, frame, fitMode, emulateBook = false, imageStyle, onLastPageReady }) {
  const { start, end, isRTL } = frame;
  const indexes = start === end ? [start] : isRTL ? [end, start] : [start, end];
  const entries = indexes.map(index => ({ page: pages[index], index })).filter(entry => entry.page);

  return (
    <div className={`kv-reader-double is-${fitMode} ${isRTL ? 'is-rtl' : ''} ${emulateBook ? 'is-book' : ''}`}>
      {entries.map((entry) => <PageAsset key={entry.page.id || entry.index} page={entry.page} index={entry.index} className="kv-reader-page" style={imageStyle} onLoad={entry.index === pages.length - 1 ? onLastPageReady : undefined} />)}
    </div>
  );
});

export const SplitPageRenderer = memo(function SplitPageRenderer({ pages, pageIndex, fitMode, direction = 'left', imageStyle, onLastPageReady }) {
  const page = pages[pageIndex];
  const orderedHalves = direction === 'right' ? ['right', 'left'] : ['left', 'right'];
  return (
    <div className={`kv-reader-split is-${fitMode}`}>
      {orderedHalves.map((half) => (
        <div key={half} className={`kv-reader-split-half is-${half}`}>
          <PageAsset page={page} index={pageIndex} part={half === 'left' ? 'gauche' : 'droite'} className="kv-reader-page" style={imageStyle} onLoad={half === orderedHalves[1] && pageIndex === pages.length - 1 ? onLastPageReady : undefined} />
        </div>
      ))}
    </div>
  );
});

export const WebtoonRenderer = memo(function WebtoonRenderer({ pages, fitMode, imageStyle, onLastPageReady, rootRef }) {
  return (
    <div ref={rootRef} className={`kv-reader-webtoon is-${fitMode}`} role="region" aria-label="Pages Webtoon" tabIndex={0}>
      {pages.map((page, index) => (
        <div key={page.id || index} data-kv-page-index={index} data-page-index={index}>
          <PageAsset page={page} index={index} className="kv-reader-page" style={imageStyle} lazy onLoad={index === pages.length - 1 ? onLastPageReady : undefined} />
        </div>
      ))}
    </div>
  );
});

export const ReaderRenderer = memo(function ReaderRenderer({
  pages,
  pageIndex,
  mode,
  fitMode,
  zoom,
  brightness,
  widthOverride,
  splitDirection,
  frame,
  emulateBook,
  onLastPageReady,
  webtoonRootRef
}) {
  const normalizedZoom = Number.isFinite(Number(zoom)) ? Math.max(0.5, Number(zoom)) : 1;
  const imageStyle = {
    '--kv-reader-brightness': `${brightness}%`,
    '--kv-reader-max-width': `calc(${100 * normalizedZoom}vw - ${48 * normalizedZoom}px)`,
    '--kv-reader-max-height': `calc(${100 * normalizedZoom}vh - ${48 * normalizedZoom}px)`,
    '--kv-reader-double-max-width': `calc(${50 * normalizedZoom}vw - ${25 * normalizedZoom}px)`,
    '--kv-reader-webtoon-width': `min(calc(${100 * normalizedZoom}vw - ${32 * normalizedZoom}px), ${1000 * normalizedZoom}px)`,
    ...(widthOverride > 0 ? { '--kv-reader-width': `${widthOverride}%` } : {})
  };
  const shared = { pages, pageIndex, imageStyle, onLastPageReady };
  if (mode === 'webtoon') {
    return (
      <WebtoonRenderer
        pages={pages}
        fitMode={fitMode}
        imageStyle={imageStyle}
        onLastPageReady={onLastPageReady}
        rootRef={webtoonRootRef}
      />
    );
  }
  if (mode === 'double-ltr' || mode === 'double-rtl') return <DoublePageRenderer {...shared} frame={frame} fitMode={fitMode} emulateBook={emulateBook} />;
  if (mode === 'split' || splitDirection !== 'none') return <SplitPageRenderer {...shared} fitMode={fitMode} direction={splitDirection === 'none' ? 'left' : splitDirection} />;
  return <SinglePageRenderer {...shared} fitMode={fitMode} />;
});
