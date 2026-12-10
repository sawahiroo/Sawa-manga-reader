# Journal des sessions

## 10 décembre 2026 · Clôture Foundation en CI

La branche `codex/sawa-architecture-migration` a été poussée sur autorisation. Les premiers passages ont identifié les alias de chemins Windows dans les fixtures, une recherche du compilateur spécifique au cache local, la perte des valeurs NSIS avec espaces et une fin d’installation machine sans écritures dans le registre. La fixture utilise la résolution native, le wrapper reprend le compilateur du backend, NSIS lit les arguments Windows parsés et l’assistant attend le résultat réel du processus élevé.

La révision `85cde35` passe les trois jobs hébergés avec 418 tests par job. Les deux VM Windows Server 2025 passent chacune le smoke de l’assistant et l’installation complète. Le test vérifie l’exécutable installé, le registre à la portée attendue, les chemins personnalisés, le raccourci et le démarrage de Sawa. Le registre de phase est à 13/13. [CI hébergée](https://github.com/sawahiroo/Sawa-manga-reader/actions/runs/48633982428)

## 10 décembre 2026 · Qualification de Foundation

Reprise sur `codex/sawa-architecture-migration` à partir de `12ae440`. Le nouveau runtime est intégré. L’assistant utilise la garde IPC commune, et le module média revérifie les autorisations après la lecture asynchrone d’un PDF. Typecheck et 417 tests réussis sous Windows et Ubuntu 24.04. La suite Electron de reprise passe 36 scénarios, dont l’assistant empaqueté. Elle laisse les deux tests spécifiques au paquet à leur campagne dédiée. Les 12 parcours Windows empaquetés réussissent lors de la campagne du 9 décembre.

Le changement de runtime a fait ressortir un problème de réorganisation au clavier. La file traite le clavier par ordre des éléments et conserve le geste de glisser-déposer à la souris. Les tests de survol attendent les dimensions utiles de la fenêtre. Une exécution interrompue au milieu du lecteur a été suivie d’une reprise réussie de ses quatre scénarios.

Le build Windows en trois étages utilise des dépendances déclarées par l’assistant et un dossier de sortie isolé. Le paquet Debian a été construit avec reconstruction de SQLite sur Ubuntu 24.04. Les épreuves qui conditionnent la clôture sont suivies dans le [checkpoint Foundation](../audit/PHASE_1_CHECKPOINT.md) et les [résultats](../testing/TEST_RESULTS.md).

La trace Chromium du benchmark a isolé une tâche de 904 ms qui contenait les 81 événements `input` synthétiques du scénario. Le test cède une frame entre les actions. La VM de qualification Mint a rencontré deux erreurs de démarrage du noyau, puis un blocage avant la session graphique. Sa configuration d’origine a été rétablie. Le système de fichiers de l’ISO Mint sert à vérifier séparément l’installation du paquet et les parcours Electron en affichage virtuel.

La campagne de mesure corrigée passe les quatre budgets. Les paquets tournent sous le système de fichiers Mint 22.3 avec 12 scénarios npm et 4 pnpm réussis. L’installateur NSIS à trois étages est construit et son lancement se termine proprement après fermeture de l’assistant. Le registre valide onze tâches sur treize. L’essai Windows avec installation et élévation et l’exécution de la CI hébergée restent nécessaires à la clôture.

## 9 décembre 2026 · Référence et fondations

Mandat de migration multi-phase. Le texte collé donne l’instruction de travail actuelle. Le PDF de 249 pages sert de référence, y compris les décisions explicites des pages 114–115 et les spécifications des pages 145–166. Voir [audit initial](../audit/INITIAL_CODE_AUDIT.md).

Le point de départ local `12ae440` était sur `codex/sawa-performance-stability`. Création de `codex/sawa-architecture-migration`. État local préexistant · `test-results/.last-run.json`, `.codex-cache/` et `.idea/`.

Référence Windows · 407 tests Vitest réussis, 35 Playwright réussis avec 3 ignorés, 4 performances réussies. Les détails et la méthode figurent dans [TEST_RESULTS](../testing/TEST_RESULTS.md) et [PERFORMANCE_BASELINE](../testing/PERFORMANCE_BASELINE.md). Voir [prochaines tâches](../roadmap/NEXT_STEPS.md) pour poursuivre à partir de la dernière preuve.

Foundation a livré le parseur XML actualisé, Sharp 0.35.6, le plafonnement de ComicInfo, la garde IPC sandboxée et le premier typecheck TypeScript. Le [journal des changements](../roadmap/CHANGE_LOG.md) lie les fichiers et les tâches. Le premier smoke Vite vérifiait une propriété à la racine du payload. La vérification corrigée a confirmé le catalogue dans `payload.library`. Le premier test de garde utilisait un matcher absent de Vitest 2. Sa correction passe la suite à 413 tests réussis. Les deux vérifications réexécutées et le paquet Windows sont consignés dans les [résultats](../testing/TEST_RESULTS.md).

La qualification du runtime futur dans une copie Windows a révélé des échecs de réordonnancement au clavier avec Electron 45.7.0. Les reprises ont confirmé le parcours Horizon sur la copie. Classic et Kavita restent à qualifier. Les changements expérimentaux de test sont restés dans la copie.

Le premier passage complet sur Ubuntu WSL2 a passé 410 tests et révélé trois hypothèses de chemins Windows. QA-001 a corrigé le watcher simulé, la lecture des noms de couvertures historiques et le test NSIS. Les reprises complètes passent 413 tests sur Windows et Ubuntu WSL2. Le build Debian a réussi et la matrice de CI a été ajoutée localement. L’installation Mint, l’exécution hébergée de la CI et la validation de l’assistant restent planifiées.

Le paquet Debian amd64 a été conservé dans `release/sawa-foundation-qa/` et son empreinte a été vérifiée. Le premier lancement depuis le paquet extrait a identifié des bibliothèques système absentes de WSL. Une reprise avec NSS, NSPR et ALSA extraits dans un répertoire temporaire a passé les deux parcours de migration et de lecture depuis un profil vierge.

Le benchmark Windows après modifications passe les quatre budgets. Les p95 de démarrage et d’interaction se comparent à la référence dans [BENCHMARK_RESULTS](../testing/BENCHMARK_RESULTS.md). La reprise de SEC-004 doit rechercher le comportement de la file au clavier sur Classic et Kavita sous Electron 45 puis vérifier les dépendances natives dans les paquets.
