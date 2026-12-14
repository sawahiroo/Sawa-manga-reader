# Parité des fonctions de référence

Les fonctions ci-dessous sont accessibles ou câblées dans la référence 5.0.2. La colonne Tests indique des vérifications existantes. Les résultats effectivement exécutés figurent dans [TEST_RESULTS](../testing/TEST_RESULTS.md). La version d’introduction est attestée ici comme « présente en 5.0.2 » pour l’ensemble. Les noms historiques des suites repèrent certains jalons sans fournir l’origine de chaque fonctionnalité.

| ID | Parcours | Comportement à préserver | Modules | Tests ou preuves | Limite de validation |
| --- | --- | --- | --- | --- | --- |
| BASE-01 | Catalogue local et import | Import/scan, watcher, indisponibilité, vues et index | libraryScanner, watcher, App | main-scan-off-thread et first-run-scan | Disques externes, chemins Unicode et durées |
| BASE-02 | Navigation et interfaces | Horizon, Classic et Kavita, thème, tailles, commandes et onglets | App, KavitaShell, SettingsDrawer | sawa-5-0-horizon, interface-transition et tab-hover | Vérifier résolutions et échelles |
| BASE-03 | Identité et relocalisation | Œuvres, éditions, alias, doublons, favoris et progression après déplacement | identityService, identityWorks, relocation | identity-work, sawa-4-1-identity et sawa-4-3-relocation | Cas ambigus et volumes externes |
| BASE-04 | Formats actuels | Média local, images, CBZ et PDF | archive, bookSource, libraryScanner, pdf.js | archive-catalog, pdf-document-source, validation Mint | Vérifier AVIF/WebP/TIFF selon les moteurs |
| BASE-05 | Lecture et progression | Simple, double, japonais, Webtoon, zoom, recadrage, entrée/retour, chapitre suivant | ReaderView, KavitaReaderShell, useContinuousReading | sawa-4-3-reader et sawa-5-0-reading-flow | Conserver modes, ancres et progression par onglet |
| BASE-06 | File d’attente et annotations | Ordre, épinglage, lancement, signets, annotations, guidage manuel | ReadingQueueDrawer, ReaderView, guidedView, storage | sawa-5-0-reading-flow et guided-view | Éviter l’écrasement des choix manuels |
| BASE-07 | Organisation et recherche | Favoris, tags, collections, règles, filtres, recherche accentuée et palette | CollectionsView, searchIndex, reader.js, derivedStore | sawa-4-1-search-selection, covers-collections et search-index | Maintenir incognito et filtrage du Coffre |
| BASE-08 | Métadonnées, couvertures et export | Atelier, sources de métadonnées, verrous, cadrages, ComicInfo et export CBZ | metadataWorkbench, coverManager, comicInfo, archiveExport | workbench, cover-manager, archive-export et comic-info | Variabilité des fournisseurs et préservation de l’original |
| BASE-09 | Sources et imports | Add-on, recherche série/chapitres, mises à jour, file, annulation et provenance | sourceRuntime, suwayomiRuntime, webSources, SourcesView | source-runtime et parcours historiques MangaDex/Pepper&Carrot | Couverture des catalogues communautaires ciblée |
| BASE-10 | Confidentialité et sessions | Coffre/PIN, verrouillage d’urgence, onglets privés, persistance filtrée | privacySanitizer, searchPrivacy, storage, App, Kavita | privacy-sanitizer, search-privacy et E2E coffre | Protection disque indépendante |
| BASE-11 | Maintenance et fiabilité | Sauvegarde/restauration, corbeille, migration, diagnostics et jobs | coreStore, backupPackage, localTrash, appReliability, jobOrchestrator | core-store-migration, backup-package, app-reliability et bulk-trash | Restauration cohérente nécessaire en phase 2 |
| BASE-12 | OCR, empreintes et miniatures | Tesseract/Windows OCR, index texte, détection de proximité et miniatures | ocrService, identityWorker, thumbnailUtilityWorker | thumbnail-utility et validation OCR Mint historique | Disponibilité des langues et moteurs par OS |
| BASE-13 | Packaging et installation | NSIS/MSI/portable, .deb, premier scan et assistant Windows historique | electron-builder, installer/main, firstRunScan | packaged-smoke, installer-smoke et first-run-scan | Assistant NSIS à vérifier indépendamment du paquet standard |

Le type de tâche `upscale` est déclaré dans le gestionnaire. Il ne valide aucun traitement d’upscaling opérationnel. L’interface de sélection et les démonstrations de la conversation sont des spécifications de référence. Les fonctionnalités nouvelles ou partielles sont suivies dans le [registre fonctionnel](../roadmap/FEATURE_REGISTRY.md).

## Campagne de stabilisation 5.1.0

Les parcours ci-dessous couvrent la surface historique du candidat et ses extensions. Les résultats décrivent les suites exécutées et les conditions du test sur chaque plateforme. [Résultats de stabilisation](../testing/TEST_RESULTS.md#stabilisation--phase-8--13-décembre-2026)

| Référence | Parcours de qualification | Extension vérifiée |
| --- | --- | --- |
| BASE-01 · Catalogue | Import neuf, watcher, indisponibilité, relocalisation et index | L’identité d’une bibliothèque est conservée pendant une déconnexion puis un retour de son chemin. |
| BASE-02 · Interfaces | Bascule Horizon vers Classique, Kavita, ancrage et survol des onglets | Les contrôles de lecture, statistiques, sources et Vision sont exercés dans les trois interfaces. |
| BASE-03 · Identités | Déplacement réel et relecture de l’édition, des alias, de la progression et de la file | Tri, numéros partagés et complétude par édition ou langue. Simulation, exécution et récupération de plans de nommage. |
| BASE-04/05 · Formats et lecteur | Images, CBZ et PDF, modes paginés, Webtoon, retour et relance avec positions distinctes | ZIP, CBR/RAR, CB7/7z et EPUB fixe. Formats, limites, intégrité, défilement automatique et guidage corrigible. |
| BASE-06/07 · Lecture personnelle et recherche | File, ancrage, recherche accentuée, filtres, sélection multiple et persistance des collections | Collections à règles, recommandations et statistiques sur deux profils, périodes civiles et export CSV. |
| BASE-08 · Métadonnées | Atelier de 500 œuvres, couvertures, ComicInfo et export CBZ | Les opérations d’intégrité et d’organisation contrôlent les copies et leurs références. |
| BASE-09 · Sources | Add-on installé, vrai processus Suwayomi avec réponses contrôlées, import et provenance | OPDS, suivi, mises à jour et continuité après indisponibilité. Les canaris OAuth distants sont suivis par TRK-001. |
| BASE-10 · Confidentialité | Verrouillage, incognito, recherche et index filtrés, état persistant | La restauration, les recommandations, les observations, les corrections Vision et les connexions sont vérifiées par profil. |
| BASE-11 · Maintenance | Snapshots, restauration, retour arrière, tâches et corbeille | Fixtures V1, V2, V7 et Core 2, intégrité SQLite, empreintes des fichiers, reprise de migration et de déplacement. |
| BASE-12 · OCR et médias | Lecture du texte indexé, contrat des miniatures et empreintes | Contrôle du texte de la page autorisée, navigation clavier et validation du moteur OCR selon le système. |
| BASE-13 · Distribution | NSIS standard, assistant Windows et paquet Debian | Les preuves distinguent le build, le lancement empaqueté et l’installation en VM. [Checkpoint](PHASE_8_CHECKPOINT.md) |
