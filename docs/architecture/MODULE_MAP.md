# Carte des modules

| Domaine | Points d’entrée et dépendances réelles | Responsabilité et données |
| --- | --- | --- |
| Desktop | `electron/main.cjs`, `electron/preload.cjs`, `src/main.jsx`, `src/App.jsx`, `vite.config.js` | Bootstrap, cycle de vie, pont IPC, projection globale du profil |
| Bibliothèque et identité | `libraryScanner`, `libraryScanWorker`, `watcher`, `libraryOverlay`, `identityService`, `identityWorker`, `identityWorks`, `legacySeriesIndex` | Scan incrémental, synchronisation, modèles librairie/œuvres/éditions, alias |
| Lecteur et accès média | `archive`, `bookSource`, `mediaFileAccess`, `src/components/ReaderView.jsx`, `src/utils/useContinuousReading.js`, `readerProgress.js`, `guidedView.js`, `pdf.js` | Dossiers/CBZ/PDF, pages, modes, préchargement, reprise, panneaux manuels |
| Kavita | `src/interfaces/kavita`, `interfaceTransition.js` | Shell et vues, session, contrôleur de lecteurs, commandes de lecture, style et transition |
| Horizon et Classic | `src/App.jsx`, `src/components`, `src/styles`, `src/utils/horizon.js` | Accueil, bibliothèque, vues secondaires, onglets, recherche, collections, paramètres |
| Données et recherche | `storage`, `atomicJsonPersistence`, `coreStore`, `derivedStore`, `derivedSyncWorker`, `searchPrivacy`, `privacySanitizer`, `src/utils/searchIndex.js` | État, migrations, projection catalogue, jobs, OCR, index et protection des résultats |
| Maintenance | `backupPackage`, `relocation`, `bulkTrash`, `localTrash`, `appReliability`, `perfDiagnostics`, `firstRunScan` | Sauvegarde/restauration, relocalisation, mise en corbeille, diagnostics |
| Couvertures et métadonnées | `coverManager`, `thumbnailCache`, `metadataProviders`, `metadataWorkbench`, `comicInfo`, `archiveExport` | Recherche distante, métadonnées, variantes et miniatures, sidecars et export |
| Sources | `webSources`, `sourceRuntime`, `sourceLinkReconcileWorker`, `suwayomiRuntime`, `plugins`, `electron/plugins/sources-web/plugin.json`, vues `Sources*` | Catalogue, dépôts, extensions, recherche, imports, provenance et mises à jour |
| Charges lourdes | `heavyIoClient`/ `heavyIoWorker`, `thumbnailUtilityClient`/ `thumbnailUtilityWorker`, `jobOrchestrator`, `ocrService` | Workers Node, miniatures en processus utilitaire, traitement d’archives et sauvegardes, OCR externe |
| Opérations interactives | `selectionSessions`, `optimisticMutationManager`, `payloadMerge`, `payloadMutations`, `backgroundRefresh`, `workGroups`, `collectionAppearance`, `scrollPositions`, helpers d’onglets | État côté renderer, fusion des réponses, sélection, ancre, tri et navigation |
| UI transversale | `textContextMenu`, `ShellErrorBoundary`, `MediaAsset`, `ReliabilityNoticeCenter`, `SettingsDrawer`, composants de grille et styles | Éléments partagés, repli et diagnostic utilisateur |
| Distribution | `package.json`, `build/`, `installer/,` `scripts/build-installer.mjs`, `vite.installer.config.js` | Windows NSIS/MSI/portable, .deb Mint, assistant distinct, ressource Suwayomi |
| Vérification | `tests/`, `scripts/metadata-provider-canary.cjs`, `scripts/smoke-thumbnail-utility.cjs`, configurations Vitest/Playwright | Tests unitaires, contrats, intégration et Electron |

Les fichiers de service sans extension dans ce tableau se trouvent dans `electron/services/` et sont en `.cjs`. L’inventaire suivi de référence compte 391 fichiers, dont 46 sous `electron/`, 97 sous `src/`, 69 sous `installer/`, 125 sous `tests/`, 7 sous `build/` et 4 sous `scripts/`. Les inventaires historiques à la racine servent à recouper les noms de fonctions. Le code est la référence pour les points d’entrée actuels.
