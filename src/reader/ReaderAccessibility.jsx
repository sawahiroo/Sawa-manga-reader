import { useEffect, useState } from 'react';
import { ScanText } from 'lucide-react';
import './readerAccessibility.css';

export function ReaderPosition({ pageIndex, pageCount, frame, paged, announce }) {
  const position = paged && frame.end > frame.start
    ? `Pages ${frame.start + 1} et ${frame.end + 1} sur ${pageCount}`
    : `Page ${pageIndex + 1} sur ${pageCount}`;
  return <div className="reader-announcement" role="status" aria-live={announce ? 'polite' : 'off'}>{pageCount > 0 ? position : ''}</div>;
}

export function ReaderOcrButton({ className = '', open, onClick }) {
  return (
    <button type="button" className={`reader-ocr-button ${className}`} title="Texte OCR de la page" aria-label="Texte OCR de la page"
      aria-expanded={open} aria-controls={open ? 'reader-ocr-panel' : undefined} onClick={onClick}>
      <ScanText size={17} aria-hidden="true" />
    </button>
  );
}

export function ReaderOcrPanel({ chapterId, pageIndex, onClose }) {
  const [result, setResult] = useState({ loading: true, text: '' });
  useEffect(() => {
    let active = true;
    setResult({ loading: true, text: '' });
    async function read() {
      try {
        const page = await window.mangaAPI.getReaderOcrText(chapterId, pageIndex);
        if (active) setResult({ loading: false, text: page?.text || '' });
      } catch {
        if (active) setResult({ loading: false, error: true, text: '' });
      }
    }
    void read();
    return () => { active = false; };
  }, [chapterId, pageIndex]);

  return (
    <aside className="reader-ocr-panel" id="reader-ocr-panel" aria-labelledby="reader-ocr-title">
      <header>
        <h2 id="reader-ocr-title">Texte OCR · page {pageIndex + 1}</h2>
        <button type="button" className="ghost-button" data-reader-panel-start onClick={onClose}>Fermer le texte OCR</button>
      </header>
      {result.loading ? <p role="status">Recherche du texte indexé…</p>
        : result.error ? <p role="status">Impossible de lire le texte OCR.</p>
          : result.text ? (
            <section aria-label="Transcription automatique" tabIndex={0} className="reader-ocr-transcript">{result.text}</section>
          ) : <p role="status">Aucun texte indexé pour cette page. Lancez l’OCR depuis Entretien.</p>}
    </aside>
  );
}
