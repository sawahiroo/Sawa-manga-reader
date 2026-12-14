import { useMemo, useState } from 'react';

export function ChapterVolumeHeading({ volume }) {
  return <h3 className="chapter-volume-heading">{volume == null ? 'Sans volume' : `Tome ${volume.replace('.', ',')}`}</h3>;
}

export function ChapterNumberingNotice({ numbering }) {
  if (!numbering) return null;
  const labels = [
    numbering.kind === 'prologue' && 'Prologue',
    numbering.kind === 'special' && 'Spécial',
    numbering.ambiguous && 'Numérotation à vérifier',
    numbering.duplicateCount > 1 && `Doublon possible · ${numbering.duplicateCount} chapitres`
  ].filter(Boolean);
  return labels.length ? <span className="chapter-numbering-notice">{labels.join(' · ')}</span> : null;
}

export function ChapterNumberingGaps({ gaps }) {
  if (!gaps?.length) return null;
  return (
    <details className="chapter-numbering-gaps">
      <summary>Ruptures de numérotation locales ({gaps.length})</summary>
      <ul>
        {gaps.map(({ volume, language, from, to }) => (
          <li key={JSON.stringify([volume, language, from, to])}>
            {volume != null ? `Tome ${volume.replace('.', ',')} · ` : ''}
            {language ? `${language.toUpperCase()} · ` : ''}
            {from === to ? `Numéro ${from} sans chapitre reconnu` : `Numéros ${from} à ${to} sans chapitre reconnu`}
          </li>
        ))}
      </ul>
    </details>
  );
}

const unavailableReasons = {
  disabled: 'L’extension ou la source de cette édition est désactivée.',
  incomplete: 'Le catalogue reçu est incomplet. Les ruptures restent estimées.',
  'unverified-source': 'Cette source ne fournit pas de catalogue vérifiable par langue.',
  default: 'Catalogue indisponible. Réessayez la vérification.'
};

function CatalogLanguage({ edition }) {
  const language = edition.language.toUpperCase();
  if (edition.status === 'contradictory') {
    return <p><strong>{language}</strong> · Numérotation contradictoire avec le catalogue. Vérifiez le tome, le numéro et l’édition associés.</p>;
  }
  if (edition.status === 'unverified') {
    return <p><strong>{language}</strong> · Correspondance insuffisante. Vérifiez la langue des chapitres locaux.</p>;
  }
  const { present, expected, missing, uncertainCount } = edition;
  return (
    <div className="chapter-completeness-language">
      <p><strong>{language}</strong> · {present}/{expected} chapitres numérotés
        {uncertainCount ? ` · ${uncertainCount} à vérifier` : ` · ${Math.round(100 * present / expected)} %`}</p>
      {missing.length ? (
        <details>
          <summary>{missing.length === 1 ? '1 chapitre manquant confirmé' : `${missing.length} chapitres manquants confirmés`}</summary>
          <ul>{missing.map(({ id, volume, number, part }) => (
            <li key={id}>{volume == null ? '' : `Tome ${volume.replace('.', ',')} · `}Chapitre {number.replace('.', ',')}{part ? ` (${part})` : ''}</li>
          ))}</ul>
        </details>
      ) : <p>{uncertainCount ? 'Aucun manque confirmé parmi les positions comparables.' : 'Tous les chapitres numérotés du catalogue sont présents.'}</p>}
    </div>
  );
}

export function ChapterCompleteness({ manga, allowCatalog, onOpenSourceSeries }) {
  const [check, setCheck] = useState(null);
  const evidence = useMemo(() => JSON.stringify([manga.id,
    (manga.chapters || []).map(({ id, numbering }) => [id, numbering])]), [manga.id, manga.chapters]);
  const sourceIdentity = manga.sourceWeb?.linked ? JSON.stringify([manga.sourceWeb.connectorId, manga.sourceWeb.seriesId]) : null;
  const checkedIdentity = check?.result?.sourceIdentity || check?.sourceIdentity;
  const sourceChanged = sourceIdentity && checkedIdentity && sourceIdentity !== checkedIdentity;
  const report = check?.evidence === evidence && allowCatalog && !sourceChanged ? check.result : null;
  const canCheck = allowCatalog && manga.sourceWeb?.linked;
  const gaps = report?.gaps ?? manga.chapterNumbering?.gaps;
  if (!allowCatalog) return <ChapterNumberingGaps gaps={gaps} />;

  async function checkCatalog() {
    setCheck({ evidence, sourceIdentity, result: { status: 'loading' } });
    try {
      const result = await window.mangaAPI.getEditionCompleteness(manga.id);
      setCheck(current => current?.evidence === evidence ? { evidence, sourceIdentity, result } : current);
    } catch (_error) {
      setCheck(current => current?.evidence === evidence ? { evidence, sourceIdentity, result: { status: 'unavailable' } } : current);
    }
  }

  const status = report?.status ?? (canCheck ? 'unchecked' : 'absent');
  const statusText = {
    absent: report && report.reason !== 'unlinked' ? 'Catalogue sans chapitre disponible pour cette édition.' : 'Aucun catalogue lié à cette édition.',
    unchecked: 'Catalogue de cette édition à vérifier.',
    loading: 'Comparaison du catalogue en cours…',
    contradictory: 'Catalogue contradictoire. Vérifiez le lien de cette édition.',
    unavailable: unavailableReasons[report?.reason] || unavailableReasons.default
  }[status];
  const hasMissing = report?.editions?.some((edition) => edition.missing?.length);
  return (
    <section className="chapter-completeness" aria-label="Complétude de cette édition">
      <details>
        <summary>Complétude de cette édition</summary>
        <div className="chapter-completeness-catalog">
          <div aria-live="polite">
            {report?.sourceLabel ? <strong>{report.sourceLabel}</strong> : null}
            {statusText ? <p>{statusText}</p> : null}
            {report?.editions?.map((edition) => <CatalogLanguage key={edition.language} edition={edition} />)}
            {status === 'available' && !report.editions.length ? <p>Aucune numérotation comparable par langue.</p> : null}
          </div>
          <button className="ghost-button" type="button" disabled={status === 'loading'} onClick={checkCatalog}>
            {report ? 'Revérifier le catalogue' : 'Comparer au catalogue'}
          </button>
          {hasMissing && canCheck && onOpenSourceSeries ? <button className="ghost-button" type="button" onClick={() => onOpenSourceSeries(manga)}>Voir les chapitres dans Sources</button> : null}
        </div>
      </details>
      <ChapterNumberingGaps gaps={gaps} />
      {gaps?.length ? <small className="chapter-completeness-estimate">Ces ruptures sont des estimations locales.</small> : null}
    </section>
  );
}
