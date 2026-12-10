# Architecture des données

Chemins relatifs au `userData` isolable par `SAWA_USER_DATA_PATH`, sauf bibliothèque et runtime explicitement situés ailleurs. Les clés des segments sont déclarées dans `electron/services/storage.cjs`.

| Données | Propriétaire de référence | Destination et règle de transition |
| --- | --- | --- |
| Réglages, session, catégories, coffre et marqueurs de schéma | `state.json` | Bibliothèques, préférences et sessions en SQLite. Configuration JSON réduite au démarrage. Migrer clés de confidentialité et références, préserver la valeur brute dans l’instantané |
| Métadonnées, verrous, valeurs d’origine et couvertures | `user-data/metadata.json` et `managed-covers/` | Métadonnées et références canoniques dans SQLite, conserver les fichiers de couverture gérés |
| Favoris, tags, collections, règles, annotations, Atelier et file d’attente | `user-data/organization.json` | Tables par profil et relations vers les identifiants stables, règles et annotations préservées |
| Progressions, états par chapitre, récents et préférences lecteur | `user-data/reader.json` | Données par profil, conservation des ancres et de `furthestPageIndex`, pas d’inférence de temps de lecture historique |
| Groupements d’éditions, alias, journal, tombstones | `user-data/identity.json` | Identités et journal canoniques. Suggestions régénérables à traiter après validation |
| Catalogue répliqué et recherches V2 | `sawa-core-v2.db`, schéma 1, `coreStore.cjs` | Étendre le Core à la canonisation par domaine. Vérifier la priorité réelle entre instantané Core, projection JSON et fallback historique |
| Instantanés, recherche plein texte, OCR, empreintes et jobs | `derived/library.db`, schéma 2, `derivedStore.cjs` | Reconstituer FTS et index avec données sources. Sauvegarder les états de tâches nécessaires à la reprise. Décider du transfert des résultats OCR et empreintes à partir du coût de reconstruction et de la disponibilité des originaux |
| Index de scan et comptage PDF | `scanIndex`, `pdfMeta` dans le JSON d’état | Index dérivés à reconstruire seulement à partir de chemins accessibles et vérifiés |
| Dépôts, préférences, liens, imports et provenance | `user-data/sources.json`, `sawa-source.json` près des œuvres, runtime/cache Suwayomi | SQLite pour préférences et historique d’import, conserver les sidecars d’identité, inventorier le stockage propre de Suwayomi indépendamment |
| Miniatures et extractions | `cache/thumbnails/`, `cache/cbz/` | Conservation facultative selon durée de vie et isolation du profil |
| Originaux, métadonnées locales et corbeille | Dossiers déclarés, CBZ/PDF/images, `ComicInfo.xml`, `.sawa-corbeille/` | Lier les fichiers physiques à un catalogue commun et garder les manifestes de récupération |
| Protection du coffre, futurs secrets de suivi | `state.json` avec PIN protégé sur Windows lorsque disponible, condition logicielle historique | Métadonnées de la politique en SQLite, secrets dans le stockage OS. Prévoir un comportement explicitement documenté selon le système |
| Sauvegardes, journaux de diagnostic et anciens JSON | `backups/`, exports ZIP/JSON, snapshot de fiabilité, `sawa-manga-state(-v2).json` | Sauvegarde versionnée et restaurable de tous les éléments faisant autorité avant toute activation |
| Marqueur de premier scan | `first-run-scan.json` | Marqueur consommable d’installation, préserver le comportement au premier démarrage |

`coreStore.cjs` projette bibliothèques, séries, chapitres, pages, tags, collections, filtres, progression et annotations depuis le profil. Le schéma comporte un manifeste de migration et une recherche. Des handlers utilisent la nouvelle lecture et gardent un fallback. Les mutations métier actives se fondent encore largement sur `storage.cjs`. L’existence d’une table Core ne suffit donc pas à établir l’autorité des écritures.
