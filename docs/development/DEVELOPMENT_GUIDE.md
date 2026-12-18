# Développer et vérifier Sawa

`npm run test:e2e -- sawa-5-0-phase7-vision --output <répertoire-isolé>` vérifie le panneau Vision, les corrections persistantes, les variantes, les lots, le cache et le filtrage de l’incognito. Pour inclure le test natif, renseigner `SAWA_E2E_VISION_MODEL_DIR` et `SAWA_VISION_RUNTIME_DIR` avec les dossiers décrits dans [Vision](../architecture/VISION.md#activer-le-modèle-local-facultatif). Un passage DirectML sous Windows ajoute `SAWA_E2E_VISION_PROVIDER=gpu` et `SAWA_E2E_VISION_EXPECT_PROVIDER=DML`. Le benchmark Node se lance avec `node intelligence/measure_runtime.mjs intelligence/generated/corpus intelligence/generated/model` dans un environnement où `onnxruntime-node` est accessible à Node. [Corpus et mesures Python](../testing/VISION_CORPUS.md)

L’environnement de référence de cette migration utilise Node.js 22.20.0. `npm ci` installe les workspaces depuis le verrou racine. `npm exec --no -- install-electron` prépare le binaire avant les tests dans un environnement neuf. Sous Linux, prévoir le compilateur C++, Make et Python pour reconstruire SQLite. Ubuntu 24.04 fournit une base de build compatible avec la libc de Linux Mint 22.3. Le chemin pnpm est qualifié avec `pnpm install --frozen-lockfile` et la version 11.25.0.

| Commande | Utilisation |
| --- | --- |
| `npm run dev` | Vite et application Electron |
| `npm test` | Vitest depuis la racine |
| `npm run typecheck` | Vérification TypeScript stricte des modules IPC migrés |
| `npm run build:web` | Bundle renderer |
| `npm run build:native` | Compile le module Rust expérimental et vérifie que Node charge le contrat v1 |
| `npm run test:e2e -- --output <répertoire-isolé>` | Parcours Electron Playwright et répertoire de résultats distinct |
| `npm run test:perf -- --output <répertoire-isolé>` | Mesures de démarrage et d’interaction |
| `npm run pack:dir` | Build unpacked |
| `npm run dist:exe` / `npm run dist:linux` | NSIS Windows / paquet Debian |
| `node scripts/build-installer.mjs` | Assistant Windows habillé, backend NSIS et exécutable final. `SAWA_INSTALLER_OUTPUT` permet d’isoler la sortie |
| `npm audit --omit=dev` et `npm audit` | Vulnérabilités des dépendances de production et de développement |

Pour les mesures synthétiques, pointer `SAWA_E2E_SOURCE_PROFILE` vers un chemin de référence inexistant ou un profil synthétique explicite. Sans cette variable, le scénario de démarrage tente de lire une copie du profil de l’application. Préférer un `--output` distinct de `test-results/` pour préserver l’état local. `SAWA_PACKAGED_EXE` active les smokes de l’application empaquetée. `SAWA_INSTALLER_UI_EXE` active le smoke de l’assistant distinct.

Le binaire et les langues Tesseract ainsi que Java/Suwayomi sont des prérequis fonctionnels selon les scénarios. Consulter l’[audit Mint et Windows](../audit-sawa-fiabilite-linux.md) pour les parcours historiques. Garder les fixtures dérivées et ressources autorisées hors des données réelles.

`npm run test:e2e -- read-002-playback --output <répertoire-isolé>` vérifie le clavier et injecte des états de manette standard dans le renderer Electron. Pour traverser le pilote Windows, publier `tests/fixtures/windows-gamepad/WindowsGamepad.csproj` dans un dossier temporaire avec .NET 9 sur un poste où ViGEmBus est déjà actif. Pointer `SAWA_E2E_GAMEPAD_EXE` vers `WindowsGamepad.exe` issu de cette publication et relancer les mêmes scénarios. Le programme ouvre une manette DualShock 4 virtuelle le temps du test. [Fixture de qualification](../../tests/fixtures/windows-gamepad/Program.cs) [Client ViGEm](https://www.nuget.org/packages/Nefarius.ViGEm.Client/1.21.256)

`npm run test:e2e -- read-003-accessibility --output <répertoire-isolé>` vérifie le clavier, les libellés, les préférences d’affichage et la confidentialité du texte OCR. Ajouter `SAWA_TEST_READER_UIA=1` sous Windows pour interroger le focus et le rôle exposés à UI Automation. Ajouter `SAWA_TEST_READER_OCR=1` avec une langue OCR française locale pour exécuter le corpus et relever le taux d’erreur par caractère. Le rapport sépare le texte net, les bulles, le faible contraste, le lettrage tourné et l’image sans texte. [Corpus](../../tests/fixtures/reader-accessibility/ocrCorpus.js) [Scénarios](../../tests/e2e/sawa-5-0-read-003-accessibility.spec.js)

Les types `.cts` de la garde IPC et du contrat média sont vérifiés avec le CommonJS existant. `tsc` n’émet aucun fichier. Electron charge les modules `.cjs` directement.

Le parcours `sawa-5-0-profile-progress` couvre le Core 3, deux profils sur un même dossier physique, la restauration, le coffre et le changement de profil. Lancer `npm run test:e2e -- sawa-5-0-profile-progress --output <répertoire-isolé>` avec une fixture. Pour reproduire la qualification Linux sans bureau, lancer Playwright sous Xvfb avec Node 22.20.0 et le module SQLite construit pour Linux. [Procédure de données](../migration/DATA_MIGRATION.md)

Le workspace Cargo déclare Rust 1.93 comme minimum pour `sevenz-rust2`. Sous Windows, prévoir la chaîne de compilation MSVC. `cargo test --locked --workspace` teste le catalogue et l’extraction hors Node. `npm run build:native` place le module local dans `packages/native/archive.node`. Le lecteur l’utilise automatiquement pour RAR et 7z. `SAWA_NATIVE_ARCHIVE=1` sélectionne le catalogue Rust pour CBZ et ZIP, qui disposent aussi du moteur Node. Les tests natifs Electron s’activent avec `SAWA_TEST_NATIVE_ARCHIVE=1` et se lancent avec `npm run test:e2e -- sawa-5-0-archive-formats sawa-5-0-native-cbz --output <répertoire-isolé>`.

Le format dépend de l’extension du chapitre. CBR et RAR utilisent le même décodeur, comme CB7 et 7z. Les fichiers chiffrés, les RAR multivolumes, les RAR4 solides et les variantes de compression non reconnues sont refusés. Les limites s’appliquent également aux aperçus et aux miniatures. [Résultats et budgets](../testing/TEST_RESULTS.md#native-core--formats-fmt-001--11-décembre-2026)

Les scripts de packaging compilent le module Rust pour la plateforme locale et l’installent dans `app.asar.unpacked/packages/native/archive.node`. Le dossier de ressources contient les notices Rust. Pour vérifier le paquet installé, lancer les scénarios Electron avec `SAWA_PACKAGED_EXE` pointant sur l’exécutable installé et `SAWA_TEST_NATIVE_ARCHIVE=1`. Les archives EPUB, ZIP, CBZ, RAR et 7z proposent **Vérifier l’archive** dans l’aperçu du chapitre. Cette opération lit les données sur une place de fond du worker. [Périmètre du rendu EPUB](../adr/ADR-010-epub-fixed-static.md)

Sous Windows, le module Rust est lié statiquement au runtime C de MSVC. La validation NSIS se fait sur une VM vierge qui ne possède pas le redistribuable C++ ajouté par les outils de développement. [Checkpoint de stabilisation](../audit/PHASE_8_CHECKPOINT.md)

Pour générer le `.deb`, préparer les sources et les dépendances sur un système de fichiers Linux local. Une copie depuis un volume Windows partagé peut transmettre les modes du montage aux ressources distribuées. Vérifier les fichiers du staging avec `stat` et remettre les données concernées en `0644` avant le build, notamment l'icône, le JAR Suwayomi et les notices. Examiner `dpkg-deb -c` pour contrôler les modes avant installation, puis lancer `dpkg -V sawa-manga-library` dans la VM de qualification. [Archive et contrôles d'installation](../audit/INSTALLATION_QUALIFICATION.md)
