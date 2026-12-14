import { useEffect, useId, useState } from 'react';

export default function ProfileSettings() {
  const formId = useId();
  const [data, setData] = useState(null);
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function select(profile, avatars = data?.avatars) {
    setId(profile?.id || '');
    setName(profile?.name || '');
    setAvatar(profile?.avatar || avatars?.[0] || '');
  }

  useEffect(() => {
    let active = true;
    window.mangaAPI.listProfiles().then((result) => {
      if (!active) return;
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setData(result);
      select(result.profiles.find((profile) => profile.id === result.activeId), result.avatars);
    }).catch((failure) => {
      if (active) setError(failure.message);
    });
    return () => { active = false; };
  }, []);

  async function act(operation, { switchProfile = false } = {}) {
    setError('');
    setBusy(true);
    try {
      const result = await operation();
      if (!result.ok) throw new Error(result.error);
      if (switchProfile && result.switching) return;
      const refreshed = await window.mangaAPI.listProfiles();
      if (!refreshed.ok) throw new Error(refreshed.error);
      setData(refreshed);
      select(refreshed.profiles.find((profile) => profile.id === (result.profile?.id || refreshed.activeId)), refreshed.avatars);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function save(event) {
    event.preventDefault();
    const details = { name, avatar };
    void act(() => id ? window.mangaAPI.editProfile(id, details) : window.mangaAPI.createProfile(details));
  }

  function archive() {
    if (window.confirm(`Retirer le profil « ${name} » de la liste ? Ses données seront conservées dans l’espace de travail.`)) {
      void act(() => window.mangaAPI.archiveProfile(id));
    }
  }

  return (
    <section className="settings-section profile-settings" aria-label="Profils">
      <h4>Profils</h4>
      {data && (
        <form className="profile-settings-form" onSubmit={save}>
          <div className="profile-settings-field">
            <label htmlFor={`${formId}-profile`}>Profil</label>
            <select id={`${formId}-profile`} value={id} disabled={busy} onChange={(event) => select(data.profiles.find((profile) => profile.id === event.target.value))}>
              {data.profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.avatar} {profile.name}{profile.id === data.activeId ? ' (actif)' : ''}
                </option>
              ))}
              <option value="">Nouveau profil</option>
            </select>
          </div>
          <div className="profile-settings-field">
            <label htmlFor={`${formId}-name`}>Nom du profil</label>
            <input id={`${formId}-name`} value={name} onChange={(event) => setName(event.target.value)} maxLength={64} required disabled={busy} />
          </div>
          <div className="profile-settings-field">
            <label htmlFor={`${formId}-avatar`}>Avatar</label>
            <select id={`${formId}-avatar`} value={avatar} disabled={busy} onChange={(event) => setAvatar(event.target.value)}>
              {data.avatars.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </div>
          <div className="profile-settings-actions">
            <button type="submit" className="ghost-button" disabled={busy}>{id ? 'Enregistrer' : 'Créer le profil'}</button>
            {id && id !== data.activeId && (
              <button type="button" className="ghost-button" disabled={busy} onClick={() => void act(() => window.mangaAPI.switchProfile(id), { switchProfile: true })}>
                Ouvrir ce profil
              </button>
            )}
            {id && id !== data.activeId && id !== 'main' && (
              <button type="button" className="ghost-button" disabled={busy} onClick={archive}>Retirer le profil</button>
            )}
          </div>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
