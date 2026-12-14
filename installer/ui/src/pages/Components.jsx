import { InstallerShell, Notice } from '../components/Shell.jsx';
import { STEP_LABELS } from '../lib/state.js';

export function ComponentsPage({ dispatch }) {
  return (
    <InstallerShell
      steps={STEP_LABELS}
      current={3}
      header={{
        eyebrow: 'Étape 04',
        title: 'Composants installés',
        sub: 'Bibliothèque, lecteur local et moteur des Sources web',
      }}
      footer={
        <>
          <button className="btn" onClick={() => dispatch({ goto: 'prereq' })}>
            Précédent
          </button>
          <button className="btn" onClick={() => dispatch({ abort: true })}>
            Annuler
          </button>
          <button className="btn primary" onClick={() => dispatch({ goto: 'location' })}>
            Suivant
          </button>
        </>
      }
    >
      <div className="card" style={{ padding: '12px 14px' }}>
        <b>Sawa Manga Library</b>
        <p>La bibliothèque, le lecteur, les profils et les trois interfaces sont inclus.</p>
      </div>
      <div className="card" style={{ padding: '12px 14px' }}>
        <b>Suwayomi</b>
        <p>Le fichier serveur est inclus pour la recherche et l’import depuis les Sources web.</p>
      </div>
      <Notice kind="info" title="Sources web facultatives">
        Pour les utiliser, installez Java&nbsp;21 ou plus. Si nécessaire, indiquez le chemin de
        l’exécutable Java dans <span className="mono">SAWA_JAVA_PATH</span>. Le lecteur local est
        disponible dès l’installation de Sawa.
      </Notice>
    </InstallerShell>
  );
}

export default ComponentsPage;
