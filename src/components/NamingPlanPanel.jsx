import { useEffect, useId, useMemo, useState } from 'react';
import { paginateItems } from '../utils/paginateItems.js';

const defaults = { chapters: 'Chapitre {numero}', series: '{serie}' };
const messages = {
  INVALID_REQUEST: 'Sélection ou demande invalide.',
  INVALID_TEMPLATE: 'Utilisez les variables indiquées et un nom sans séparateur de chemin.',
  MISSING_VALUE: 'Valeur de nommage manquante ou ambiguë',
  INVALID_NAME: 'Nom interdit ou réservé.',
  NAME_TOO_LONG: 'Nom ou chemin trop long.',
  SELECTION_UNAVAILABLE: 'Cette série ou cette catégorie est indisponible.',
  SIMULATION_UNAVAILABLE: 'La simulation a échoué. Vérifiez que la bibliothèque est accessible.',
  PLAN_LIMIT: 'Cette série dépasse la limite de 1 000 chapitres par simulation.',
  EXISTING_COLLISION: 'La destination existe déjà.',
  BATCH_COLLISION: 'Plusieurs éléments du plan ont la même destination.',
  SIDECAR_COLLISION: 'Plusieurs fichiers ComicInfo correspondent au chapitre.',
  REFERENCE_COLLISION: 'Un identifiant de bibliothèque entrerait en collision.',
  REFERENCE_OUTSIDE_SERIES: 'Une référence de chapitre se trouve hors de la série.',
  SOURCE_PERMISSION: 'Permission refusée sur la source.',
  DESTINATION_PERMISSION: 'Permission refusée sur la destination.',
  PERMISSIONS_UNKNOWN: 'Permissions impossibles à vérifier.',
  SOURCE_MISSING: 'Source introuvable.',
  DESTINATION_MISSING: 'Dossier de destination introuvable.',
  SOURCE_UNAVAILABLE: 'Source inaccessible.',
  DESTINATION_UNAVAILABLE: 'Destination inaccessible.',
  PATH_BUSY: 'Un fichier ou un dossier est utilisé par un autre processus.',
  SOURCE_MOUNT_POINT: 'La source est un point de montage.',
  INSUFFICIENT_SPACE: 'Espace disque insuffisant.',
  SPACE_UNKNOWN: 'Espace disponible impossible à vérifier.',
  TREE_LIMIT: 'Arborescence trop grande pour estimer la copie.',
  LINK: 'Lien symbolique ou jonction sur le chemin contrôlé.',
  OUTSIDE_ROOT: 'Chemin hors de la catégorie ou destination située dans la source.',
  UNSUPPORTED_ENTRY: 'Type de fichier ou de dossier inattendu.',
  SINGLE_CHAPTER_FOLDER: 'Ce chapitre correspond au dossier de la série. Sélectionnez « Dossier de la série ».'
};

const statusNames = { ready: 'Prêt', unchanged: 'Identique', blocked: 'Bloqué' };
const validationMessages = {
  validated: 'Plan validé en simulation.',
  stale: 'Le plan a changé. Vérifiez cette nouvelle simulation avant de la valider.',
  blocked: 'Le plan comporte des blocages ou aucune modification à préparer.'
};

const operationLabels = {
  queued: 'En attente', running: 'Déplacement en cours', committing: 'Mise à jour des références',
  completed: 'Terminé', cancelled: 'Annulé', interrupted: 'Interrompu puis restauré',
  'rolling-back': 'Restauration en cours', attention: 'Récupération requise',
  undoing: 'Annulation en cours', undone: 'Annulé et restauré', failed: 'Échec, sources restaurées'
};

function OperationHistory({ records, commandPending, onAction }) {
  if (!records.length) return null;
  return (
    <div className="naming-plan-history" aria-label="Journal des déplacements">
      <h3>Journal des déplacements</h3>
      <ul>
        {records.map((record) => (
          <li key={record.id}>
            <p><strong>{operationLabels[record.status] || record.status}</strong> · {record.completed}/{record.total} déplacement(s)
              {record.retainedOriginals ? ` · ${record.retainedOriginals} original(aux) conservé(s) pour l’annulation` : ''}</p>
            <small>{new Date(record.updatedAt).toLocaleString('fr-FR')}</small>
            {record.error ? <p>{record.error}</p> : null}
            <div className="naming-plan-actions">
              {record.canCancel ? <button className="ghost-button" type="button" disabled={commandPending} onClick={() => onAction('cancel', record.id)}>Annuler l’opération</button> : null}
              {record.canRecover ? <button className="ghost-button" type="button" disabled={commandPending} onClick={() => onAction('recover', record.id)}>Relancer la récupération</button> : null}
              {record.canUndo ? <button className="ghost-button" type="button" disabled={commandPending} onClick={() => onAction('undo', record.id)}>Annuler le déplacement terminé</button> : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function displayBytes(value) {
  return value == null ? 'indisponible' : `${new Intl.NumberFormat('fr-FR').format(BigInt(value))} octets`;
}

function PlanRows({ plan, page, setPage }) {
  const pagination = paginateItems(plan.rows, page, 25);
  return (
    <>
      <p>{plan.counts.ready} prêt(s) · {plan.counts.blocked} bloqué(s) · {plan.counts.unchanged} identique(s)</p>
      {plan.space.map(({ directory, requiredBytes, availableBytes }) => (
        <p key={directory}>Copie intervolume · {displayBytes(requiredBytes)} à copier · {displayBytes(availableBytes)} disponibles</p>
      ))}
      {plan.rows.length > 0 ? (
        <div className="naming-plan-results" role="region" aria-label="Résultats de la simulation" tabIndex={0}>
          <table>
            <thead><tr><th scope="col">Source</th><th scope="col">Destination proposée</th><th scope="col">Vérification</th></tr></thead>
            <tbody>{pagination.items.map((row) => (
              <tr key={row.id}>
                <td>{row.source}</td>
                <td>{row.destination || '—'}</td>
                <td>
                  <strong>{statusNames[row.status]}</strong>
                  {row.issues.length ? <ul>{row.issues.map(({ code, detail }) => (
                    <li key={`${code}:${detail || ''}`}>{messages[code]}{detail ? ` · {${detail}}` : ''}</li>
                  ))}</ul> : null}
                  {row.caseOnly ? <small>Différence de casse ou de normalisation.</small> : null}
                  {row.crossVolume ? <small>Copie intervolume.</small> : null}
                  {row.references.length || row.companions.length ? (
                    <details>
                      <summary>{row.references.length} référence(s) concernée(s){row.companions.length ? ' · ComicInfo associé' : ''}</summary>
                      <ul>
                        {row.references.map((reference) => <li key={`${reference.kind}:${reference.fromId}`}>{reference.fromId} → {reference.toId}</li>)}
                        {row.companions.map((companion) => <li key={companion.source}>{companion.source} → {companion.destination}</li>)}
                      </ul>
                    </details>
                  ) : null}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <p>Aucun chapitre à simuler.</p>}
      {pagination.totalPages > 1 ? (
        <div className="naming-plan-actions" aria-label="Pagination du plan">
          <button type="button" className="ghost-button" disabled={pagination.page === 0} onClick={() => setPage(pagination.page - 1)}>Précédents</button>
          <span>{pagination.start + 1}–{pagination.end} sur {plan.rows.length}</span>
          <button type="button" className="ghost-button" disabled={pagination.page + 1 >= pagination.totalPages} onClick={() => setPage(pagination.page + 1)}>Suivants</button>
        </div>
      ) : null}
    </>
  );
}

export default function NamingPlanPanel({ library }) {
  const heading = useId();
  const [mangaId, setMangaId] = useState('');
  const [scope, setScope] = useState('chapters');
  const [template, setTemplate] = useState(defaults.chapters);
  const [destinationCategoryId, setDestinationCategoryId] = useState('');
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(null);
  const [records, setRecords] = useState([]);
  const [commandPending, setCommandPending] = useState(false);
  const [commandError, setCommandError] = useState('');
  const [confirmation, setConfirmation] = useState(false);
  const [page, setPage] = useState(0);
  const eligible = useMemo(() => (library?.allMangas || []).filter(manga => !manga.isPrivate && !manga.readOnly && !manga.categoryUnavailable)
    .sort((left, right) => left.displayTitle.localeCompare(right.displayTitle, 'fr')), [library?.allMangas]);
  const availableCategories = (library?.categories || []).filter(category => !category.unavailable && category.exists !== false);

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const result = await window.mangaAPI.listNamingOperations();
        if (active) setRecords(result.records);
      } catch (_error) { /* A pending operation keeps its durable journal. */ }
    }
    void refresh();
    const timer = setInterval(refresh, 800);
    return () => { active = false; clearInterval(timer); };
  }, []);

  function update(setter, value) {
    setter(value);
    setReport(null);
    setConfirmation(false);
  }

  async function run(mode, id) {
    setCommandPending(true);
    setCommandError('');
    setConfirmation(false);
    try {
      const result = mode === 'cancel' ? await window.mangaAPI.cancelNamingOperation(id)
        : await window.mangaAPI.runNamingOperation({ mode, id, fingerprint: report?.plan?.fingerprint });
      if (!result.ok) setCommandError(result.error || 'L’opération n’a pas pu démarrer.');
      if (result.ok && mode === 'execute') setReport(null);
      setRecords((await window.mangaAPI.listNamingOperations()).records);
    } catch (_error) {
      setCommandError('Le journal est temporairement indisponible.');
    } finally { setCommandPending(false); }
  }

  async function simulate(confirmationFingerprint) {
    setBusy(true);
    try {
      setReport(await window.mangaAPI.simulateNaming({ mangaId, scope, template,
        ...(scope === 'series' && destinationCategoryId ? { destinationCategoryId } : {}), confirmationFingerprint }));
      setPage(0);
    } catch (_error) {
      setReport({ ok: false, error: 'SIMULATION_UNAVAILABLE' });
    } finally {
      setBusy(false);
    }
  }

  const plan = report?.plan;
  return (
    <section className="naming-plan" aria-labelledby={heading}>
      <h2 id={heading}>Plan de nommage</h2>
      <p>Prévisualisez les renommages et les déplacements sans modifier les fichiers.</p>
      <form onSubmit={(event) => { event.preventDefault(); void simulate(); }}>
        <fieldset className="naming-plan-fields" disabled={busy}>
          <div>
            <label htmlFor={`${heading}-series`}>Série</label>
            <select id={`${heading}-series`} value={mangaId} onChange={(event) => update(setMangaId, event.target.value)} required>
              <option value="">Sélectionner une série</option>
              {eligible.map((manga) => <option key={manga.id} value={manga.id}>{manga.displayTitle} · {manga.categoryName}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={`${heading}-scope`}>Périmètre</label>
            <select id={`${heading}-scope`} value={scope} onChange={(event) => {
              update(setScope, event.target.value);
              setTemplate(defaults[event.target.value]);
              setDestinationCategoryId('');
            }}>
              <option value="chapters">Chapitres de la série</option>
              <option value="series">Dossier de la série</option>
            </select>
          </div>
          {scope === 'series' ? <div>
            <label htmlFor={`${heading}-destination`}>Catégorie de destination</label>
            <select id={`${heading}-destination`} value={destinationCategoryId} onChange={(event) => update(setDestinationCategoryId, event.target.value)}>
              <option value="">Catégorie actuelle</option>
              {availableCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </div> : null}
          <div>
            <label htmlFor={`${heading}-template`}>Modèle de nom</label>
            <input id={`${heading}-template`} maxLength={240} value={template} onChange={(event) => update(setTemplate, event.target.value)} aria-describedby={`${heading}-tokens`} required />
          </div>
        </fieldset>
        <p id={`${heading}-tokens`}><code>{scope === 'series' ? '{serie} {nom} {titre}' : '{serie} {nom} {titre} {numero} {tome} {langue} {partie}'}</code></p>
        <div className="naming-plan-actions">
          <button type="submit" className="primary-button" disabled={busy || !mangaId}>{busy ? 'Vérification…' : 'Simuler le plan'}</button>
          {plan?.counts.ready > 0 && plan.counts.blocked === 0 && report.validation !== 'validated' ? (
            <button type="button" className="ghost-button" disabled={busy} onClick={() => simulate(plan.fingerprint)}>Valider la simulation</button>
          ) : null}
        </div>
      </form>
      {report?.ok === false ? <p role="alert">{messages[report.error] || messages.SIMULATION_UNAVAILABLE}</p> : null}
      {report?.validation ? <p role="status">{validationMessages[report.validation]}</p> : null}
      {plan ? <PlanRows plan={plan} page={page} setPage={setPage} /> : null}
      {report?.validation === 'validated' && !confirmation ? (
        <button type="button" className="ghost-button" disabled={commandPending} onClick={() => setConfirmation(true)}>Exécuter le plan validé</button>
      ) : null}
      {confirmation ? (
        <div className="naming-plan-confirm" aria-label="Confirmation du déplacement">
          <p>Les fichiers seront déplacés selon le plan affiché. Pour un déplacement intervolume, l’original est conservé dans le dossier de récupération après vérification.</p>
          <div className="naming-plan-actions">
            <button type="button" className="primary-button" onClick={() => run('execute')}>Confirmer le déplacement des fichiers</button>
            <button type="button" className="ghost-button" onClick={() => setConfirmation(false)}>Revenir au plan</button>
          </div>
        </div>
      ) : null}
      {commandError ? <p role="alert">{commandError}</p> : null}
      <OperationHistory records={records} commandPending={commandPending} onAction={run} />
    </section>
  );
}
