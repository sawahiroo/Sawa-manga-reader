# Développement de Sawa

Sawa est une application desktop locale basée sur Electron, React et Node.js. Préserver Horizon, Classic et Kavita. Le mandat de migration couvre l’architecture modulaire, TypeScript par étapes, SQLite canonique, les profils d’une bibliothèque physique commune et les fonctionnalités listées dans le [registre](docs/roadmap/FEATURE_REGISTRY.md). Les [ADR](docs/adr/INDEX.md) consignent les décisions.

## Reprise

1. Lire la [roadmap](docs/roadmap/ROADMAP.md), la [checklist](docs/roadmap/MASTER_CHECKLIST.md), l’[avancement](docs/roadmap/PROGRESS.md), les [prochaines tâches](docs/roadmap/NEXT_STEPS.md) et les dernières entrées du [journal](docs/development/SESSION_LOG.md).
2. Vérifier la branche, le commit et les modifications locales avec Git. Préserver les travaux utilisateur.
3. Vérifier les dépendances dans le [registre des tâches](docs/roadmap/TASK_REGISTRY.md), fixer les critères du lot et reprendre la prochaine tâche exécutable.
4. Mettre à jour registres, checklist, résultats, changements, risques et journal avant un changement de phase ou un commit, puis après chaque changement significatif, validation, échec, blocage ou changement de périmètre.

## Conventions

- L’IPC garde des canaux nommés, un preload explicite et des validations côté main. Le domaine reste indépendant d’Electron et des implémentations de stockage.
- Isoler les traitements lourds dans les mécanismes existants, réutiliser l’orchestrateur et donner la priorité à la lecture. Évaluer Rust sur des opérations ciblées, à bénéfice mesurable ou pour un nouveau format. N-API est le candidat initial.
- Suwayomi est le composant JVM. L’expérimentation visuelle se fait en Python, avec ONNX privilégié pour la production et CPU disponible lorsque le modèle est validé. Les modèles et variantes sont facultatifs.
- Le mandat couvre la préparation de Sawa Connect. Le serveur, les applications distantes, la synchronisation entre appareils, Tauri et un second backend JVM sont hors périmètre.
- Garder un seul propriétaire des écritures métier. Préserver les originaux, contrôler les permissions côté serveur local et protéger les fichiers, journaux, secrets, caches et index privés.
- Tester les migrations sur des fixtures ou des copies isolées. Vérifier le retour arrière avant de changer la source de vérité. Les opérations réelles de l’organisateur exigent une validation explicite du plan.
- Garder les paramètres et formats historiques lisibles jusqu’à validation de la parité. Associer chaque tâche à des tests exécutés et à leurs résultats. Ne jamais cocher une tâche sur la seule présence de code.
- Réserver tout push, fusion sur main et publication à une autorisation explicite. Garder hors Git les bibliothèques privées, secrets, caches lourds et modèles non autorisés.

## Vérification

Commandes, profils isolés et packaging dans le [guide](docs/development/DEVELOPMENT_GUIDE.md). Pour une question sur une bibliothèque ou un outil, utiliser Context7 selon les instructions de la session, avec résolution de la bibliothèque suivie de la consultation de la documentation. Pour la validation, lire la [stratégie](docs/testing/TEST_STRATEGY.md) et enregistrer les résultats dans [TEST_RESULTS](docs/testing/TEST_RESULTS.md).
