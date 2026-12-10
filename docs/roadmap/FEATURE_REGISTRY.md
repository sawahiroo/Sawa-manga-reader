# Registre des fonctionnalités

Les fonctions existantes, leurs points d’entrée, leurs tests et leurs limites sont enregistrés sous `BASE-01` à `BASE-13` dans le [registre de parité](../audit/FEATURE_PARITY.md). Il constitue la référence de ce volet du registre. Leur comportement sert de critère d’acceptation lors de chaque extraction.

Pour les fonctionnalités validées à développer, les identifiants sont ceux du mandat. Les versions d’introduction seront enregistrées à la première livraison validée. Les états partiels décrivent la référence 5.0.2. Les étapes et cas complémentaires sont dans les tâches liées.

| ID | Fonction | État observé | Modules | Dépendances | Périmètre et acceptation | Vérifications |
| --- | --- | --- | --- | --- | --- | --- |
| F02 | Lecture guidée automatique | Partiel · guidage manuel | ReaderView, guidedView, Sawa Vision | VIS-003 | Détection des cases, ordre RTL/LTR et dispositions complexes, zoom, cache, analyse page/chapitre, correction durable et repli | Fixtures et E2E des corrections |
| F03 | Amélioration des scans | Partiel · ajustements visuels | Sharp, lecteur, Sawa Vision | VIS-004 | Variantes classiques et ONNX, défauts de numérisation, doubles pages, avant/après, lots, conservation de l’original | Empreinte de l’original et comparaison du corpus |
| F06 | Collections et recommandations | Partiel · règles et filtres existants | CollectionsView, reader.js, Sawa Data | COL-001/002 | Reprise, séries presque terminées ou abandonnées, complétude, suggestions justifiées par favoris, genres et habitudes | Tests de règles et cloisonnement des profils |
| F07 | Chapitres manquants | Partiel · filtres et état local | reader.js, libraryScanner, domaine et sources | LIB-001/002 | Analyser décimaux, prologues, volumes et doublons. Afficher complétude et niveau de preuve, proposer les corrections | Corpus irrégulier et scénarios avec/sans catalogue |
| F08 | Organisateur physique | Partiel · relocalisation et corbeille | relocation, localTrash, SQLite | ORG-001/002 | Nommage personnalisable, simulations, collisions, permissions, espace, opérations validées et journal de récupération | Coupures puis reprise, intégrité intervolumes |
| F10 | Formats supplémentaires | Partiel · CBZ/PDF et images | bookSource, archives, N-API | FMT-001/002, NAT-004 | RAR et 7z, ZIP, EPUB FXL, AVIF/WebP éprouvés. Étude EPUB standard et TIFF multipage | Corpus multi-format et lectures empaquetées |
| F11 | Suivi externe | À développer · AniList métadonnées seulement | Sawa Providers, secrets et profils | TRK-001/002 | AniList et MAL avec auth, association, progression/listes/notes/statuts, file hors ligne et conflits explicites | Contrats, limites API, comptes de test autorisés |
| F12 | Centre de mises à jour | Partiel · nouveautés et vérifications | sourceRuntime, SourcesView et jobs | UPD-001 | Planification, priorité langues/sources, historique, erreurs, notifications et imports autorisés | Horloge contrôlée et fixtures de prestataires |
| F13 | Préparation Sawa Connect | Architecture à préparer | Domaine, IPC, données et permissions | CON-001 | Identités stables et cas d’usage réutilisables, événements versionnés et médias indépendants de l’UI | Cas d’usage sans Electron |
| F14 | Connecteurs de bibliothèques | À développer · Kavita local existant | Sawa Providers et UI Sources | REM-001/002 | OPDS, Kavita, Komga, WebDAV et partages réseau. Capacités, auth, cache, lecture et téléchargement selon droits | Matrice de contrats et E2E services de test |
| F15 | Statistiques de lecture | Partiel · compteurs et progression | Données, événements et Dashboard | DATA-005, STAT-001/002 | Temps actif, pages, chapitres, périodes, genres, calendrier et export par profil | Horloge contrôlée, confidentialité et historique fidèle |
| F16 | Profils utilisateurs | À développer · espaces de travail existants | SQLite, transport et UI | PRO-001/002 | Bibliothèque physique commune, profil principal migré, gestion et bascule, données et comptes privés | E2E deux profils, migration et confidentialité |
| F17 | Immersion et accessibilité | Partiel · raccourcis, plein écran et lecteur | ReaderView, Kavita et OCR | READ-001/002/003 | Tourne-page/Webtoon automatiques, manette, clavier, focus, contraste et mouvement réduit. Évaluer les assistances vocales | Clavier, périphériques, E2E et modes d’affichage |

Voir [périmètre reporté](DEFERRED_FEATURES.md) pour les exclusions et études conditionnelles.
