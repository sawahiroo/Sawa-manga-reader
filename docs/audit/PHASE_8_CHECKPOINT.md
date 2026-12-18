# Checkpoint de stabilisation · Sawa 5.1.0

La campagne initiale de phase 8 du 13 décembre 2026 qualifie l’état de travail de `codex/sawa-architecture-migration` au-dessus de `28ceabd`. La comparaison part de la référence Sawa 5.0.2 (`12ae440`). La version mineure 5.1.0 regroupe les nouvelles fonctions de bibliothèque, de lecture, de profils, de sources et de Vision. Les paquets reconstruits le 16 décembre ont leurs propres empreintes et preuves. [Qualification finale](FINAL_RELEASE_READINESS.md) · [Registre des tâches](../roadmap/TASK_REGISTRY.md)

## Données, confidentialité et retour arrière

Les tests sauvegardent et restaurent des profils V1, V2 et V7 segmenté, activent le Core 3 et reviennent aux états historiques vérifiés par SHA-256. Un profil Core 2 enregistre désormais son instantané avant la conversion du schéma. Si la capture échoue, l’application conserve le Core 2. Un nouvel essai recapture la progression courante tant que le profil utilise ce schéma. Les tests comparent aussi le média et son `ComicInfo.xml` avant et après le parcours.

La restauration relit les états Connected et Vision de deux profils sur la même bibliothèque. Les corrections explicites, les données distantes et les observations de lecture suivent le profil sélectionné. Les secrets d’un connecteur passent par le stockage chiffré du système dans l’application. La fixture de migration contrôle leur absence en clair à l’aide d’un double de `safeStorage`. [Tests de données](../../tests/phase8-data.test.js) · [Migration et restauration](../migration/DATA_MIGRATION.md) · [Retour arrière](../migration/ROLLBACK_PROCEDURES.md)

## Reproduction

| Cible | Préparation et commande |
| --- | --- |
| Environnement propre | Node 22.20, `npm ci`, `npm exec --no -- install-electron`, Rust compatible avec le verrou Cargo |
| Windows NSIS standard | `npm run dist:exe` |
| Windows assistant graphique | `node scripts/build-installer.mjs` avec `SAWA_INSTALLER_OUTPUT` vers un répertoire distinct |
| Linux amd64 | `npm run dist:linux` sur Ubuntu 24.04, puis installation du paquet Debian sous Mint 22.3 Cinnamon |
| Vérifications | `npm run typecheck`, `npm test`, `cargo test --locked --workspace`, suites Electron et budgets de performance du guide |

Les essais Electron utilisent des bibliothèques synthétiques, des profils isolés et des sorties de test distinctes. Les installations se font dans des machines jetables. Le dossier de qualification conserve les artéfacts et leurs empreintes SHA-256. [Guide de développement](../development/DEVELOPMENT_GUIDE.md) · [Matrice de parité](FEATURE_PARITY.md) · [Résultats de tests](../testing/TEST_RESULTS.md) · [Benchmarks](../testing/BENCHMARK_RESULTS.md)

## Artefacts historiques du 13 décembre

| Cible | Fichier sous `release/phase8` | SHA-256 |
| --- | --- | --- |
| Windows x64, NSIS standard | `windows/standard/Sawa-Setup-5.1.0.exe` | `ca8adb0e4efd588f9b33edf966d5b78d3d10c6b5b0afc930106504549d71d1d7` |
| Windows x64, assistant Sawa | `windows/branded/Sawa-Setup-5.1.0.exe` | `ce68f2eded4a77f81521a69254e209bb5fb9a0e6633845e1d60ba4a7921c3fec` |
| Debian amd64 | `linux/Sawa-5.1.0-amd64.deb` | `7fc70a1a056a5d26a87296f3829529e4b4a93cb49eb679de2e61a09ec1ad8a90` |

Le module de migration dans l’archive de chaque paquet correspond au fichier qualifié. Les paquets embarquent les composants Connected, le module natif par plateforme et ses notices. Le modèle Vision facultatif se configure séparément. [Configuration du modèle](../architecture/VISION.md#activer-le-modèle-local-facultatif)

Le manifeste local `release/phase8/SHA256SUMS.txt` garde les empreintes des artefacts du 16 décembre. Le manifeste `release/phase8/SHA256SUMS-20261217-final.txt` couvre les trois paquets du dernier candidat et la carte de blocs du NSIS standard. [Empreintes et signatures du candidat actuel](FINAL_RELEASE_READINESS.md#distribution)

## Installations historiques du 13 décembre

Le NSIS standard final réalise une installation fraîche, une désinstallation et une mise à niveau de 5.0.2 vers 5.1.0 sous Windows Server 2025 Desktop x64. Neuf parcours s’exécutent depuis l’installation. Le profil de mise à niveau conserve le favori, la reprise et l’empreinte de l’image, puis lit progression et état personnel dans SQLite. Le module Rust lié statiquement charge les archives Unicode sur le système Windows vierge.

Le paquet Debian final est installé avec APT sous Mint 22.3 Cinnamon x64. Les recommandations fonctionnent dans les trois interfaces sur deux profils. La séquence 5.0.2 → 5.1.0 → 5.0.2 avec restauration de l’instantané passe sous Mint et Xvfb sur le paquet final. Les contrôles de lancement, de sandbox du bureau et de migration ont aussi été exécutés dans Cinnamon. [Résultats de stabilisation](../testing/TEST_RESULTS.md#stabilisation--phase-8--13-décembre-2026)
