# Dette technique identifiée

| Zone | Couplage réel | Premier axe d’extraction |
| --- | --- | --- |
| `electron/main.cjs` | Création des fenêtres, lifecycle, protocole, plus de 170 requêtes, mutations et filtrage mêlés | Garde IPC, cycle de vie et contrôleurs de lecture par contrats |
| `src/App.jsx` | Données, onglets, session, UI, navigation et recherche partagés par plusieurs modes | Composition du shell, stores de session, projets de recherche et préférences |
| `ReaderView.jsx` et Kavita | Deux chemins pour viewport, commandes, PDF/progression et modes de lecture | Moteur testable, commandes et mesure Webtoon communs quand le comportement coïncide |
| `SettingsDrawer.jsx` | Préférences visuelles et techniques réunies | Schémas et sections indépendants, préserver le focus et la sauvegarde |
| `sourceRuntime.cjs` | Persistance, URL réseau, dépôts, état d’import et extensions | Repositories sources, politique réseau et capacités par fournisseur |
| `storage.cjs` | Chargement des anciens formats, écritures asynchrones, migration, défauts et opérations métier | Chargement historique en lecture, snapshot cohérent, repos par domaine |
| `coreStore.cjs` et `derivedStore.cjs` | Schémas, migration, requêtes, projection, OCR et états de jobs | Repositories ciblés, migrations numérotées et contrats de reconstruction |

Les risques pour chaque extraction figurent dans le [registre des tâches](../roadmap/TASK_REGISTRY.md). Les gros fichiers ne sont pas un indicateur suffisant de lenteur. Le remplacement de workers ou dépendances natives exige une mesure comparative et un chemin de repli.
