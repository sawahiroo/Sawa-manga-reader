import { useLayoutEffect, useState } from 'react';
import MediaAsset from './MediaAsset.jsx';
import './ConnectedLibraryPanel.css';

const providerNames = { anilist: 'AniList', myanimelist: 'MyAnimeList' };
const remoteNames = { opds: 'OPDS', kavita: 'Kavita', komga: 'Komga', webdav: 'WebDAV' };
const statuses = {
  planned: 'À lire', reading: 'En cours', completed: 'Terminé', paused: 'En pause',
  dropped: 'Abandonné', rereading: 'En relecture'
};
const fields = { status: 'Statut', chapters: 'Chapitres lus', volumes: 'Volumes lus', score: 'Note' };
const jobStatuses = { queued: 'En attente', retry: 'Nouvelle tentative prévue', done: 'Traité', blocked: 'Bloqué', conflict: 'Conflit' };
const sections = { remote: 'Bibliothèques distantes', tracking: 'Suivi de lecture', updates: 'Mises à jour' };
const date = value => value ? new Date(value).toLocaleString() : '—';
const formValues = (form) => Object.fromEntries(new FormData(form));

async function request(method, value) {
  const response = await window.mangaAPI[method](value);
  if (!response?.ok) throw new Error(response?.error || 'Opération indisponible.');
  return response.data;
}

function Action({ children, ...props }) {
  return <button type="button" className="ghost-button" {...props}>{children}</button>;
}

function RemoteLibrary({ state, busy, run }) {
  const [kind, setKind] = useState('opds');
  const [browse, setBrowse] = useState(null);
  const [book, setBook] = useState(null);
  const runReaderAction = (action, message) => run(action, message, false);

  function load(id, collectionId, cursor, query) {
    runReaderAction(async () => {
      if (book) {
        await request('closeRemoteBook');
        setBook(null);
      }
      const result = await request('browseRemoteLibrary', { id, collectionId, cursor, query });
      setBrowse({ ...result, id, collectionId });
    });
  }

  async function loadStream(id, item, index) {
    const page = await request('readRemotePage', { id, itemId: item.id, index });
    setBook({ id, item, title: item.title, total: item.pageCount, index, page, offline: page.offline });
  }

  function open(item) {
    runReaderAction(async () => {
      setBook(null);
      if (item.pageCount) {
        await request('closeRemoteBook');
        await loadStream(browse.id, item, 0);
      } else {
        const remote = await request('readRemoteBook', { id: browse.id, itemId: item.id });
        setBook({ ...remote, title: item.title, index: 0, total: remote.pages.length });
      }
    });
  }

  const page = book && (book.pages?.[book.index] || book.page);
  return <>
    <details className="connected-card">
      <summary>Ajouter une bibliothèque distante</summary>
      <form className="connected-form" onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const config = formValues(form);
        run(async () => {
          await request('saveRemoteLibrary', { ...config, allowInsecureLocal: config.allowInsecureLocal === 'on' });
          form.reset();
          setKind('opds');
        });
      }}>
        <label>Type<select name="kind" value={kind} onChange={(event) => setKind(event.target.value)}>
          {Object.entries(remoteNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>
        <label>Nom<input name="label" maxLength={100} /></label>
        <label className="connected-wide">{kind === 'kavita' ? 'Lien OPDS personnel Kavita' : 'Adresse du catalogue ou dossier'}
          <input name="url" type="url" required maxLength={3000} placeholder="https://…" />
        </label>
        <label>Identifiant, si requis<input name="username" autoComplete="off" /></label>
        <label>Mot de passe, si requis<input name="password" type="password" autoComplete="off" /></label>
        {kind !== 'kavita' && <label>Jeton Bearer, si requis<input name="bearer" type="password" autoComplete="off" /></label>}
        <label className="connected-checkbox"><input type="checkbox" name="allowInsecureLocal" /> Autoriser HTTP sur le réseau local</label>
        <button className="ghost-button" disabled={busy}>Enregistrer la connexion</button>
      </form>
    </details>
    <ul className="connected-list">
      {state.remotes.map(remote => <li key={remote.id}>
        <span><strong>{remote.label}</strong> · {remoteNames[remote.kind]}</span>
        <Action disabled={busy} onClick={() => load(remote.id)}>Parcourir</Action>
        <Action disabled={busy} onClick={() => run(async () => {
          await request('removeRemoteLibrary', remote.id);
          if (browse?.id === remote.id) { setBrowse(null); setBook(null); }
        })}>Déconnecter</Action>
      </li>)}
    </ul>
    {state.remotes.length === 0 && <p>Aucune bibliothèque distante pour ce profil.</p>}
    {browse && <div className="connected-card">
      <div className="connected-actions">
        <Action disabled={busy} onClick={() => load(browse.id)}>Revenir au catalogue</Action>
        <form className="connected-actions" onSubmit={(event) => {
          event.preventDefault();
          load(browse.id, undefined, undefined, formValues(event.currentTarget).query);
        }}>
          <label>Recherche distante <input name="query" type="search" maxLength={200} required /></label>
          <button className="ghost-button" disabled={busy}>Rechercher</button>
        </form>
      </div>
      {browse.stale && <p>Catalogue en cache. Connexion au serveur indisponible.</p>}
      {browse.searchScope === 'loaded' && <p>Recherche parmi les éléments déjà chargés.</p>}
      <ul className="connected-list">
        {browse.items.map(item => <li key={item.id}>
          <span>{item.title}</span>
          {item.kind === 'collection' && <Action disabled={busy} onClick={() => load(browse.id, item.id)}>Ouvrir</Action>}
          {item.canRead && <Action disabled={busy} onClick={() => open(item)}>Lire</Action>}
          {item.canDownload && <Action disabled={busy} onClick={() => runReaderAction(() => request('downloadRemoteBook', {
            id: browse.id, itemId: item.id
          }), result => result?.filename && `Fichier enregistré. ${result.filename}`)}>Télécharger</Action>}
        </li>)}
      </ul>
      {browse.items.length === 0 && <p>Aucun résultat.</p>}
      {browse.nextCursor && <Action disabled={busy} onClick={() => load(browse.id, browse.collectionId, browse.nextCursor)}>Page de catalogue suivante</Action>}
    </div>}
    {page && <section className="connected-card connected-reader" aria-label="Lecture distante">
      <h3>{book.title}</h3>
      <div className="connected-actions">
        <Action disabled={busy || book.index === 0} onClick={() => turn(-1)}>Page précédente</Action>
        <span aria-live="polite">{book.index + 1} / {book.total}</span>
        <Action disabled={busy || book.index + 1 >= book.total} onClick={() => turn(1)}>Page suivante</Action>
        <Action disabled={busy} onClick={() => runReaderAction(async () => { await request('closeRemoteBook'); setBook(null); })}>Fermer la lecture</Action>
      </div>
      {book.offline && <p>Publication en cache.</p>}
      <MediaAsset className="connected-page" alt={`Page ${book.index + 1}`}
        src={page.src} filePath={page.path} mediaType={page.sourceType === 'pdf' ? 'pdf' : 'image'}
        pageNumber={page.pdfPageNumber} lazy={false} loading="eager" />
    </section>}
  </>;

  function turn(delta) {
    const index = book.index + delta;
    if (book.item) runReaderAction(() => loadStream(book.id, book.item, index));
    else setBook({ ...book, index });
  }
}

function Tracking({ state, busy, run }) {
  const [providerId, setProviderId] = useState('anilist');
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState(null);
  const account = state.accounts.find(item => item.providerId === providerId);
  const works = new Map(state.works.map(work => [work.id, work]));
  const links = state.links.filter(link => link.providerId === providerId);
  const jobs = state.jobs.filter(job => job.providerId === providerId).slice().reverse();

  function loadList(page) {
    run(async () => {
      const list = await request('listTracking', { providerId, page });
      setResult({ items: list.entries, nextPage: list.nextPage });
    });
  }

  return <>
    <label>Fournisseur <select value={providerId} disabled={busy} onChange={(event) => {
      setProviderId(event.target.value); setPending(false); setResult(null);
    }}>
      {Object.entries(providerNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select></label>
    {!account && <div className="connected-card">
      <h3>Connexion OAuth</h3>
      <form className="connected-form" onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const config = formValues(form);
        run(async () => {
          await request('beginTrackingOAuth', { providerId, ...config });
          form.reset();
          setPending(true);
        });
      }}>
        <label>Identifiant de l’application<input name="clientId" required /></label>
        <label>Secret de l’application<input name="clientSecret" type="password" autoComplete="off" /></label>
        <label>Adresse de redirection enregistrée<input name="redirectUri" type="url" required /></label>
        <button className="ghost-button" disabled={busy}>Autoriser dans le navigateur</button>
      </form>
      {pending && <form className="connected-form" onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const { callbackUrl } = formValues(form);
        form.reset();
        run(async () => { await request('finishTrackingOAuth', { providerId, callbackUrl }); setPending(false); });
      }}>
        <label>Lien complet de retour OAuth<input name="callbackUrl" type="url" required autoComplete="off" /></label>
        <button className="ghost-button" disabled={busy}>Valider la connexion</button>
      </form>}
    </div>}
    {account && <div className="connected-card">
      <div className="connected-actions">
        <strong>{account.name}</strong>
        <Action disabled={busy} onClick={() => loadList(1)}>Afficher ma liste</Action>
        <Action disabled={busy} onClick={() => run(async () => {
          await request('disconnectTracking', providerId);
          setResult(null);
        })}>Déconnecter le compte</Action>
      </div>
      <form className="connected-actions" onSubmit={(event) => {
        event.preventDefault();
        const { query } = formValues(event.currentTarget);
        run(async () => setResult({ items: (await request('searchTracking', { providerId, query })).map(media => ({ media })) }));
      }}>
        <label>Titre <input name="query" type="search" required minLength={2} maxLength={200} /></label>
        <button className="ghost-button" disabled={busy}>Rechercher sur {providerNames[providerId]}</button>
      </form>
      {result?.items.length === 0 && <p>Aucun résultat.</p>}
      {result?.items.map(({ media, entry }) => <form key={media.id} className="connected-actions" onSubmit={(event) => {
        event.preventDefault();
        const { mangaId } = formValues(event.currentTarget);
        run(() => request('linkTracking', { providerId, mangaId, remoteId: media.id }), () => 'Association enregistrée.');
      }}>
        <span>{media.title}{entry ? ` · ${statuses[entry.status]} · ${entry.chapters} ch.` : ''}</span>
        <label className="connected-work-choice">Œuvre locale <select name="mangaId" required defaultValue="">
          <option value="" disabled>Choisir une œuvre</option>
          {[...works.values()].map(work => <option key={work.id} value={work.id}>{work.title}</option>)}
        </select></label>
        <button className="ghost-button" disabled={busy}>Associer</button>
      </form>)}
      {result?.nextPage && <Action disabled={busy} onClick={() => loadList(result.nextPage)}>Page de suivi suivante</Action>}
    </div>}
    {links.map(link => <form key={link.id} className="connected-card connected-form" onSubmit={(event) => {
      event.preventDefault();
      const { status, chapters, volumes, score } = formValues(event.currentTarget);
      const desired = { status, chapters: Number(chapters) };
      if (volumes !== '') desired.volumes = Number(volumes);
      if (score !== '') desired.score = Number(score) * (providerId === 'myanimelist' ? 10 : 1);
      run(() => request('queueTracking', { linkId: link.id, desired }));
    }}>
      <h3 className="connected-wide">{works.get(link.mangaId)?.title}</h3>
      <label>Statut<select name="status" defaultValue={link.baseline?.status || 'reading'}>
        {Object.entries(statuses).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select></label>
      <label>Chapitres lus<input type="number" name="chapters" min={0} required
        defaultValue={works.get(link.mangaId)?.completedChapterCount ?? link.baseline?.chapters ?? 0} /></label>
      <label>Volumes lus<input type="number" name="volumes" min={0} /></label>
      <label>Note sur {providerId === 'myanimelist' ? '10' : '100'}<input type="number" name="score" min={0}
        max={providerId === 'myanimelist' ? 10 : 100} /></label>
      <button className="ghost-button" disabled={busy}>Envoyer au suivi</button>
    </form>)}
    {jobs.length > 0 && <div className="connected-card">
      <div className="connected-actions">
        <h3>Historique des envois</h3>
        <Action disabled={busy} onClick={() => run(() => request('retryTracking'))}>Traiter les envois en attente</Action>
      </div>
      <ul className="connected-list">{jobs.map(job => <li key={job.id}>
        <span>{works.get(job.mangaId)?.title} · {jobStatuses[job.status]} {job.error && `· ${job.error}`}</span>
        {job.nextAttemptAt && <span>{date(job.nextAttemptAt)}</span>}
        {job.conflict && <>
          <ul>{job.conflict.fields.map(field => <li key={field}>
            {fields[field]} · Distant {display(field, job.conflict.remote?.[field])} · Envoi {display(field, job.desired[field])}
          </li>)}</ul>
          <Action disabled={busy} onClick={() => resolve(job.id, 'keep-remote')}>Garder la valeur distante</Action>
          <Action disabled={busy} onClick={() => resolve(job.id, 'keep-local')}>Conserver mon envoi</Action>
        </>}
      </li>)}</ul>
    </div>}
  </>;

  function resolve(jobId, choice) {
    run(() => request('resolveTrackingConflict', { jobId, choice }));
  }

  function display(field, value) {
    if (field === 'status') return statuses[value] ?? '—';
    return value ?? '—';
  }
}

function Updates({ state, updates, connectors, busy, run, onOpenLinked, webSourcesEnabled }) {
  if (!updates) return null;
  const settings = updates.preferences;
  const supported = connectors.filter(connector => connector.capabilities?.checkUpdates);
  const works = new Map(state.works.map(work => [work.id, work.title]));
  return <>
    {!webSourcesEnabled && <p>Active le module Sources web dans les paramètres pour vérifier des séries associées.</p>}
    <form className="connected-card connected-form" onSubmit={(event) => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      run(() => request('configureSourceUpdates', {
        enabled: values.has('enabled'), notifications: values.has('notifications'), intervalMinutes: Number(values.get('interval')),
        connectorIds: values.getAll('connector'), languages: String(values.get('languages')).split(',')
      }), () => 'Préférences enregistrées.');
    }}>
      <label className="connected-checkbox"><input name="enabled" type="checkbox" defaultChecked={settings.enabled} /> Vérifications automatiques</label>
      <label>Intervalle en minutes<input name="interval" type="number" min={15} max={10080} defaultValue={settings.intervalMinutes} required /></label>
      <label>Codes de langue séparés par des virgules<input name="languages" defaultValue={settings.languages.join(', ')} placeholder="fr, en" /></label>
      <label className="connected-checkbox"><input name="notifications" type="checkbox" defaultChecked={settings.notifications} /> Notifications système</label>
      {supported.length > 0 && <fieldset className="connected-wide">
        <legend>Sources à vérifier · toutes si aucune sélection</legend>
        {supported.map(connector => <label key={connector.id} className="connected-checkbox">
          <input type="checkbox" name="connector" value={connector.id} defaultChecked={settings.connectorIds.includes(connector.id)} />
          {connector.displayName || connector.id}
        </label>)}
      </fieldset>}
      <button className="ghost-button" disabled={busy}>Enregistrer les préférences</button>
    </form>
    <div className="connected-card">
      <div className="connected-actions">
        <Action disabled={busy || updates.running || !webSourcesEnabled} onClick={() => run(() => request('checkAllSourceUpdates'))}>Vérifier maintenant</Action>
        <span>Dernière vérification · {date(updates.lastCheckAt)}</span>
        <span>Prochaine vérification · {date(updates.nextCheckAt)}</span>
      </div>
      {updates.entries.length === 0 && <p>Aucun résultat pour les séries publiques associées à ces sources.</p>}
      <ul className="connected-list">{updates.entries.map(item => <li key={`${item.connectorId}:${item.seriesId}`}>
        <span>{works.get(item.mangaId)} · {item.connectorId} · {item.newCount} chapitre(s) à importer</span>
        {item.error && <span>{item.error} {item.nextEligibleAt && date(item.nextEligibleAt)}</span>}
        <Action disabled={busy || !webSourcesEnabled} onClick={() => onOpenLinked?.(item.mangaId)}>Voir les chapitres</Action>
      </li>)}</ul>
    </div>
    {updates.history.length > 0 && <details className="connected-card">
      <summary>Historique des vérifications</summary>
      <ul>{updates.history.map(item => <li key={item.checkedAt}>
        {date(item.checkedAt)} · {item.succeeded}/{item.checked} vérifiées · {item.failed} échec(s) · {item.newCount} nouveauté(s)
      </li>)}</ul>
    </details>}
  </>;
}

export default function ConnectedLibraryPanel({ onOpenLinked, webSourcesEnabled }) {
  const [section, setSection] = useState('remote');
  const [state, setState] = useState(null);
  const [updates, setUpdates] = useState(null);
  const [connectors, setConnectors] = useState([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  useLayoutEffect(() => {
    let active = true;
    window.mangaAPI.setConnectedView(true);
    Promise.all([request('getConnectedLibrary'), request('getSourceUpdates')]).then(([status, sourceUpdates]) => {
      if (active) { setState(status); setUpdates(sourceUpdates); }
    }).catch(error => { if (active) setFeedback({ error: error.message }); });
    if (webSourcesEnabled) window.mangaAPI.listSourceConnectors().then(result => {
      if (active && Array.isArray(result?.connectors)) setConnectors(result.connectors);
    }).catch(() => {});
    return () => { active = false; window.mangaAPI.setConnectedView(false); };
  }, [webSourcesEnabled]);

  async function run(action, message, refresh = true) {
    setBusy(true);
    setFeedback(null);
    try {
      const result = await action();
      if (refresh) {
        const [status, sourceUpdates] = await Promise.all([request('getConnectedLibrary'), request('getSourceUpdates')]);
        setState(status);
        setUpdates(sourceUpdates);
      }
      const text = message?.(result);
      if (text) setFeedback({ text });
    } catch (error) {
      setFeedback({ error: error.message });
    } finally { setBusy(false); }
  }

  return <div className="connected-library">
    <div className="connected-actions" role="group" aria-label="Bibliothèque connectée">
      {Object.entries(sections).map(([id, label]) => <Action key={id} disabled={busy} aria-pressed={section === id}
        onClick={() => {
          if (section === 'remote' && id !== section) request('closeRemoteBook').catch(() => {});
          setSection(id);
        }}>{label}</Action>)}
      <Action disabled={busy || !state} onClick={() => run(() => {})}>Actualiser</Action>
    </div>
    {feedback?.error && <p role="alert">{feedback.error}</p>}
    <p role="status">{busy ? 'Opération en cours…' : feedback?.text}</p>
    {state && !state.protectedStorage && <p>Le coffre système est indisponible. Les connexions resteront utilisables pendant cette session.</p>}
    {state && section === 'remote' && <RemoteLibrary state={state} busy={busy} run={run} />}
    {state && section === 'tracking' && <Tracking state={state} busy={busy} run={run} />}
    {state && section === 'updates' && <Updates {...{ state, updates, connectors, busy, run, onOpenLinked, webSourcesEnabled }} />}
  </div>;
}
