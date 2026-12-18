# Résultats de vérification

## Qualification finale 5.1.0 · 16 et 17 décembre 2026

Campagne de la branche `codex/sawa-architecture-migration` au-dessus de `64623dfe`. Les chemins de preuve dans `release/phase8` sont locaux et ignorés par Git. Les suites utilisent des données synthétiques.

| Exécution | Résultat et portée |
| --- | --- |
| `npm test -- --reporter=dot` | 578 réussis dans 131 fichiers sur le candidat avec les deux correctifs du 17 décembre, archives natives, ONNX CPU et DirectML. Les nouveaux tests couvrent l'ordre des suggestions d'éditions et les collisions dans le rapprochement des scans. |
| `npm run typecheck` | Réussi. |
| `cargo test --locked --workspace` | 9 tests réussis, répartis entre CBZ et formats supplémentaires. |
| Régressions ciblées persistance et suivi | 20 réussies. Les copies échouent de façon contrôlée, se nettoient et se réessaient. Les tests de suivi restent sur réponses contrôlées. |
| `npm audit --omit=dev` et `npm audit` | Zéro avis sur l'arbre de production, treize avec l'outillage dont un élevé. [Portée de l'audit](../audit/FINAL_SECURITY_DATA_AUDIT.md) |
| Campagne Windows et Mint installés | Le NSIS standard final passe l'upgrade 5.0.2, neuf essais depuis l'installation fraîche puis le retrait. Le paquet Mint final passe deux scénarios installés dans Cinnamon et le lancement avec sandbox. Sous Xvfb, onze essais de lecture et migration, huit essais de runtimes et le cycle APT avec retour à 5.0.2 et désinstallation passent. Les preuves sont détaillées pour chaque empreinte dans [la qualification d'installation](../audit/INSTALLATION_QUALIFICATION.md). |
| Vision runtime sur 112 pages | Détection, variantes classique et ONNX CPU, mesures de qualité et contrôle de l'original réussis selon le protocole. [Corpus](VISION_CORPUS.md) |
| Interface, ressources et scans | Trois captures Electron publiques, douze captures aux échelles Chromium 1,25 et 1,50, lecture avec 1, 5, 10 et 20 onglets, trois cycles à cinq tailles de bibliothèque et douze tours de pages pendant un scan de 5 000 œuvres. [Protocole, mesures et limites](FINAL_PERFORMANCE_QUALIFICATION.md) |
| Correctifs du 17 décembre | À 5 000 œuvres au contenu identique, l'analyse d'éditions finit et quatre tris aboutissent pendant l'analyse. La liste exposée compte 256 suggestions. Les séries aux médias distincts passent les interactions jusqu'à 10 000 œuvres. À 1 160 pixels CSS, les huit commandes de Classique sont visibles dans la fenêtre native corrigée. [Mesures](FINAL_PERFORMANCE_QUALIFICATION.md) |
| Reprise de l'identité et budgets finaux | Six scénarios Electron repassent après le nouvel index de rapprochement, dont le déplacement de dossier et la conservation des références et de la progression. Les quatre budgets Windows sont au vert. Un essai direct de 10 000 rapprochements sur la même signature prend 49 ms. [Mesures de référence](BENCHMARK_RESULTS.md#rejeu-des-budgets-après-les-correctifs-du-17-décembre-2026) |
| Suite Electron Windows complète après les deux correctifs | 94 scénarios réussis et 5 ignorés en 7,4 min. Quatre concernent les paquets et un le montage SMB Linux. La campagne couvre les trois interfaces, WinRT OCR, UI Automation, Suwayomi et le modèle Vision sur CPU. |
| OAuth sur services | AniList et MyAnimeList passent l’échange OAuth, l’écriture d’un chapitre via la file Sawa et la relecture distante indépendante. Les deux entrées de test sont retirées et leur absence est vérifiée. [Canaris réels](TRK_001_LIVE_QUALIFICATION.md) |

[Rapport canonique et verdict](../audit/FINAL_RELEASE_READINESS.md)

## Référence Windows à 12ae440 · 9 décembre 2026

| Exécution | Résultat et limites |
| --- | --- |
| `npm test -- --reporter=dot` | 407 réussis dans 109 fichiers |
| `npm run test:e2e -- --output <répertoire-isolé>` | 35 réussis, 3 ignorés (2 paquet, 1 assistant). Vite a construit le renderer |
| Paquet Windows 5.0.2 historique avec `SAWA_PACKAGED_EXE` | 2 réussis · migration du profil synthétique et import neuf avec lecture |
| `npm run test:perf -- --output <répertoire-isolé>` | 4 réussis · [mesures de référence](PERFORMANCE_BASELINE.md) |
| `npm audit --omit=dev` et `npm audit` | Deux paquets élevés en production, 45 paquets total. [Dépendances](../audit/DEPENDENCY_AUDIT.md) |
| Exécutions Mint/WSL antérieures | [Journal historique 5.0.2](../audit-sawa-fiabilite-linux.md). Tests de migration sur profils isolés, module JVM/OCR et compatibilité disque |
| Essais manuels | L’audit historique décrit les parcours manuels. Les vérifications de cette campagne sont automatisées |

## Premiers lots Foundation · 9 décembre 2026

| Exécution | Résultat et limites |
| --- | --- |
| `npm run typecheck` | Réussi sur la garde IPC et ses types |
| `npm test -- --reporter=dot` | 413 réussis dans 110 fichiers sur Windows et sur Ubuntu 26.04.1 WSL2 x64 après les corrections QA-001 |
| Playwright Electron depuis les sources après la garde IPC et le parseur XML | 35 réussis, 3 scénarios empaquetés ignorés pour cette campagne |
| Smoke de l’application avec Vite/Electron via HTTP loopback | Démarrage et bootstrap IPC réussis sur un profil synthétique de 83 mangas |
| `npm run pack:dir` Windows x64 et Playwright sur le dernier exécutable extrait | Compilation et 12 réussites. Migration, import/lecture, couvertures, collections, file d’attente et lecture continue dans Horizon, Classic et Kavita. Le paquet charge son document local malgré une URL Vite présente dans l’environnement |
| Sharp 0.35.6 sous Ubuntu 26.04.1 WSL2 x64, Node 22.20.0 | Chargement natif, libvips 8.18.8, génération et décodage PNG 12×12. Vérification du module seul |
| `npm run dist:linux` sous Ubuntu 26.04.1 WSL2 | Paquet Debian amd64 construit après une installation npm native, le typecheck et les 413 tests. Installation Mint du lot à vérifier |
| Playwright sur le paquet Debian extrait sous Ubuntu WSL2 | 2 réussis · migration du profil historique et import neuf avec lecture. Bibliothèques NSS/NSPR/ALSA fournies depuis des paquets Ubuntu dans un répertoire temporaire, pour compléter l’environnement WSL |
| Workflow `validate.yml` | YAML, scripts du manifeste, cibles et configuration de publication vérifiés localement. Exécution GitHub Actions en attente |
| `npm run test:perf` après Foundation | 4 réussis sous Windows. [Comparaison des p95](BENCHMARK_RESULTS.md) |
| `npm audit --omit=dev` | 0 vulnérabilité npm signalée. Le runtime Electron embarqué est suivi séparément |

Le nouvel assistant NSIS et une installation Mint de ce lot attendent leur campagne.

Le paquet Debian de validation se trouve dans [release/sawa-foundation-qa](../../release/sawa-foundation-qa/Sawa-5.0.2-amd64.deb). SHA-256 `145531a08f0a138846e1e657dce4e494958506f509da5e7d51ac51c19b025f3c`. Version interne 5.0.2, amd64, build de travail Foundation.

## Qualification Electron 45 · copie Windows isolée

Essai avec Electron 45.7.0, better-sqlite3 13.2.0 et electron-builder 26.18.0. Typecheck et build web réussis. Premier passage Playwright · 5 scénarios de lecture continue réussis, 3 réordonnancements de la file au clavier échoués. Après vérification du démarrage du glisser-déposer et de la stabilité de la poignée, Horizon a réussi. Le réordonnancement dans Classic et Kavita reste en échec à l’issue des reprises. La qualification utilise une copie et la branche de migration conserve Electron 30.5.1. Priorité à SEC-004 pour la compatibilité des commandes de lecture et les essais natifs Windows/Mint.

## Candidat Foundation · 10 décembre 2026

| Exécution | Résultat et limites |
| --- | --- |
| Installation propre npm, typecheck, Vitest | 417 tests réussis sous Windows et Ubuntu 24.04 x64. Reconstruction de SQLite dans les deux environnements |
| pnpm 11.25.0 et verrou figé | Typecheck, 417 tests et création du paquet unpacked sous Windows. Installation figée, tests et build Debian sous Ubuntu 24.04 |
| Playwright Electron Windows | 36 réussis, dont l’assistant empaqueté. 2 scénarios dédiés à l’exécutable de l’application réservés à la campagne paquet. Les trois parcours de survol réussissent après synchronisation de la taille utile de la fenêtre |
| Playwright Windows sur les binaires empaquetés | 13 réussis le 10 décembre. Migration du profil ancien, import depuis un profil neuf, couvertures, collections, file et lecture continue dans les trois interfaces, plus l’assistant |
| Installateur NSIS à trois étages | Construction réussie. Le wrapper a extrait et démarré la fenêtre de l’assistant, puis est sorti avec le code 0 après sa fermeture. L’installation complète Windows et l’élévation UAC sont à éprouver en VM |
| Démarrage Vite 8 avec Electron 45 | Bootstrap IPC réussi sur une bibliothèque synthétique via le serveur local Vite |
| Paquet Debian pnpm installé avec apt sur Ubuntu 24.04 | Quatre tests réussis sous Xvfb. Migration, import/lecture, couvertures et collections |
| Paquets Debian installés sur les fichiers système de Linux Mint 22.3 Cinnamon | 12 scénarios sur le paquet npm et 4 sur le paquet pnpm sous Xvfb. Mint 22.3 Zena, Cinnamon 6.6.4 présent, glibc 2.39. Le conteneur ne lance pas la session Cinnamon et refuse `unshare` pendant le post-script d’installation. La VM du poste a bloqué avant le bureau |
| Audit npm | 0 avis pour les dépendances de production de l’application et de l’assistant. 12 avis de développement côté racine, dont 1 élevé sur tar |
| Performance Windows | Quatre tests réussis après correction de la cadence des entrées synthétiques dans le test. p95 de 15 ms pour les suggestions et 79 ms pour la sélection. [Trace et historique](BENCHMARK_RESULTS.md) |

Paquet Debian npm amd64 [de qualification](../../release/sawa-phase1-qa/linux/Sawa-5.0.2-amd64.deb), version interne 5.0.2, SHA-256 `e8231e35218f4d0605d96c1692dc3025a418ec534547ee9ecf8f1e61482f36bd`. Paquet Debian pnpm amd64 de la même version, SHA-256 `6fc0f59416ee47f7c5460ddcd944bb8cdb0318a1108478fd329801711f91b3d4`. Ces paquets incluent la ressource Suwayomi présente dans le cache autorisé de build.

[Installateur Windows 5.0.2 de qualification](../../release/sawa-phase1-qa/windows/Sawa-Setup-5.0.2.exe), SHA-256 `56e1206be9ac77b199ec7a47bc4829488a79c4a8ad4aa425e1ddf9e57efd54ca`. L’exécutable de qualification est non signé. Les [journaux locaux](../../release/sawa-phase1-qa/logs/) contiennent les sorties des commandes.

## CI hébergée et installation Windows · 10 décembre 2026

Révision `85cde35`. Trois jobs réussis. Chaque job passe le typecheck, 418 tests Vitest et l’audit de production avec zéro avis signalé. Ubuntu 24.04 construit le Debian amd64. Les deux VM jetables Windows Server 2025 construisent le desktop et l’assistant NSIS. [Exécution GitHub Actions](https://github.com/sawahiroo/Sawa-manga-reader/actions/runs/48633982428)

| Portée | Vérification |
| --- | --- |
| Utilisateur | Deux scénarios réussis. Assistant sandboxé, installation en dossier personnalisé, registre `HKCU`, chemin de bibliothèque avec espaces, raccourci du menu Démarrer, désinstallateur présent et premier lancement avec bootstrap v7. [Job utilisateur](https://github.com/sawahiroo/Sawa-manga-reader/actions/runs/48633982428/job/149465197609) |
| Machine | Deux scénarios réussis. Même parcours via `RunAs` en dossier personnalisé sous Program Files, registre `HKLM` et menu Démarrer commun. [Job machine](https://github.com/sawahiroo/Sawa-manga-reader/actions/runs/48633982428/job/149465197379) |

Les runners Windows sont administrateurs et leur dialogue UAC est désactivé. Les preuves couvrent le lancement `RunAs`, les écritures machine et la propagation de l’échec. La demande interactive de consentement et la mise à niveau d’une installation Windows existante restent en dehors de cette campagne. [Droits des VM GitHub](https://docs.github.com/en/actions/reference/runners/github-hosted-runners#administrative-privileges)

L’[installateur local reconstruit](../../release/sawa-phase1-qa/windows-85cde35/Sawa-Setup-5.0.2.exe) part de la même révision et inclut le JAR Suwayomi du cache autorisé. Son assistant passe le smoke local. SHA-256 `1ce0759f24ddbfe64a7567fa44572018d3883f5f150e481c6b439f919c9318b3`.

## Data & Profiles · premier lot local Windows · 10 décembre 2026

| Exécution | Résultat et limites |
| --- | --- |
| `npm test` | 426 réussites dans 111 fichiers, dont huit cas pour le premier lot Data & Profiles |
| CLI `prepare-progress` | Vierge, V1, V2 et V7 avec Core v1. Comptes et valeurs de progression comparés après réouverture, ancres et références historiques incluses |
| Capture et restauration SQLite | Transactions validées en WAL restaurées pour les jobs et l’OCR. Bases autonomes, empreintes et contrôles SQLite réussis. Les couvertures gérées, le JSON Sources et le blob synthétique du coffre sont identiques |
| Reprise | Import répété sans doublon. Deux processus concurrents effectuent une seule insertion. Une contrainte de schéma annule toutes les lignes de l’import et permet une nouvelle tentative. Restauration refusée pour manifeste manquant, contenu altéré ou destination existante |
| `npm run typecheck` et `npm run build:web` | Réussis |
| Electron depuis les sources, fixture isolée | Démarrage du profil de référence en Core 1, du candidat en Core 2 et du retour en Core 1. SQLite natif et mêmes cinq identifiants visibles à chaque démarrage. Une progression présente dans le candidat après fermeture |

La bascule dans les lecteurs, le déverrouillage d’un coffre lié au système et la qualification Linux de ce lot restent à exécuter. [Procédure](../migration/DATA_MIGRATION.md#préparer-la-progression-sur-une-copie)

## Data & Profiles · bascule et isolation Windows · 10 décembre 2026

| Exécution | Résultat et limites |
| --- | --- |
| `npm test` | 427 réussites dans 111 fichiers. Import V1/V2/V7, concurrence, reprise d’une activation depuis l’instantané, refus des données obsolètes et du fallback SQLite manquant après activation |
| Typecheck et build du renderer | Réussis |
| Playwright Electron depuis les sources | 36 réussites et quatre ignorés pour les binaires empaquetés et l’installation. Lecture Horizon, Classique et Kavita, webtoon, ancres, relocation et remappages couverts |
| Deux profils Electron, même chapitre et même fichier physique | Pages internes 1 et 3 relues dans la base Core par profil. Progression et récents indépendants. Favoris, collections et thème contrôlés. Réinitialisation de l’invité sans incidence sur le profil principal. Écriture IPC contenant un identifiant tiers liée au profil courant |
| Restauration et confidentialité | L’IPC de maintenance refuse le chemin de sauvegarde du profil principal depuis l’invité. Après restauration d’un instantané de l’espace de travail, l’invité retrouve la progression, l’ancre, la collection et le thème attendus |
| `npm run test:perf` | Quatre réussites sur fixtures synthétiques. Démarrage p95 1 064 ms à froid et 885 ms à chaud |

La campagne couvre l’application depuis les sources sous Windows. La qualification Linux, le coffre lié au magasin système et l’isolation des comptes externes restent ouvertes. [Détails de l’activation](../migration/DATA_MIGRATION.md#activation-dans-sawa)

## Data & Profiles · clôture Windows et Ubuntu · 11 décembre 2026

| Vérification | Résultat |
| --- | --- |
| Vitest et typecheck | 434 tests réussis dans 111 fichiers sur chaque plateforme. Typecheck et build du renderer réussis |
| Migration, reprise et restauration | Fixtures V1, V2, V7 et précédent Core 2 en activité. Import relu dans la transaction. Reprise, rollback, refus des instantanés altérés, vérification SQLite, WAL, tâches et OCR |
| Profils sur une bibliothèque physique | Données personnelles et progression relues dans le Core 3. Création, modification, avatar et retrait dans les paramètres. Changement refusé pendant une tâche. Redémarrage Electron réel vérifié sous Windows avec le profil demandé et les six œuvres attendues |
| Coffre | Code incorrect refusé et protection système déverrouillée après restauration sous le même compte Windows. Restauration du coffre local par code vérifiée sous Ubuntu |
| Confidentialité de la lecture et des Sources | Événements versionnés et dédupliqués, intervalle borné, contexte incognito écarté. Réglages Sources et ports du runtime isolés dans la base sur données contrôlées |
| Index, caches et bibliothèque déplacée | Deux emplacements au contenu identique figurent dans l’index. OCR réindexé à partir des pages durables. Tâches et imports conservés. Une fixture avec un index initial et une base dérivée absente conserve ses données après déplacement et redémarrage |
| Playwright Electron depuis les sources | 37 scénarios réussis sous Windows et 37 sous Ubuntu 24.04 avec Xvfb. Quatre scénarios d’installation ou de binaires empaquetés ignorés par campagne |
| Performance Windows | Quatre budgets respectés. Démarrage p95 920 ms à froid et 727 ms à chaud. Recherche p95 9 ms et sélection p95 34 ms dans la fixture |

La campagne emploie des profils synthétiques. Les interfaces Horizon, Classique et Kavita figurent dans les parcours de lecture. Les futurs connecteurs avec authentification relèvent de la phase Connected Library. [Procédure d’activation et de restauration](../migration/DATA_MIGRATION.md)

## Native Core · premier lot NAT-001 · 11 décembre 2026

| Vérification | Résultat |
| --- | --- |
| `cargo test --locked --workspace` | 4 cas sur Windows x64 et Ubuntu 24.04 x64. Noms Unicode, archives tronquées, chemins non valides, disques multiples et limites du catalogue |
| `cargo fmt --all -- --check` et Clippy | Réussis sous Windows avec Rust 1.96.0 |
| `npm run build:native` et contrat Node | Module de développement chargé sous Node 22.20.0 sur les deux plateformes. Rust 1.96.0 sous Windows et 1.96.1 sous Ubuntu. Catalogue Unicode identique et erreur d’archive tronquée structurée |
| Vitest et typecheck | 437 tests réussis dans 111 fichiers sur chaque plateforme, avec le module activé pour les tests. Révocation de l’accès média vérifiée pendant le retour d’un catalogue asynchrone |
| Electron 45.7.0 depuis les sources | 2 parcours par plateforme, sous Windows et Ubuntu avec Xvfb. Le catalogue Rust et celui de Node renvoient le même ordre de pages et affichent la première image d’un CBZ compressé |
| Repli avec fichier natif absent | Le test Node avec le natif demandé sélectionne le catalogue historique. Le parcours Electron Windows lit le CBZ pendant que le fichier `.node` est retiré |

La qualification concerne le catalogue CBZ v1 et ses limites. Le worker avec annulation, les nouveaux formats, les comparaisons de performance et les paquets natifs relèvent des autres tâches de phase 3. [Registre](../roadmap/TASK_REGISTRY.md#phase-3--native-core)

## Native Core · worker NAT-002 · 11 décembre 2026

| Vérification | Résultat |
| --- | --- |
| Priorité et concurrence | Deux workers maximum, dont un seul pour les miniatures, le préchargement ou l’OCR. Une lecture démarre pendant un travail de fond et passe devant les tâches de fond en attente. Les files de 96 lectures et 24 demandes de fond refusent les demandes excédentaires. Le délai de 30 secondes inclut l’attente dans la file. |
| Annulation et ressources | Annulation vérifiée en file et après création du fichier temporaire sur une extraction réelle de 92 Mio. Le worker quitte, la place est libérée et le fichier temporaire supprimé. Un test du transport rejette aussi un résultat arrivé après l’annulation. Le scénario Electron annule un préchargement via le preload puis lit le chapitre. |
| Limites des CBZ | Répertoire ZIP de 32 Mio et 16 384 entrées maximum, noms transmis limités à 1 Mio, page compressée et décompressée limitée à 96 Mio. Le worker borne l’ancienne génération V8 à 160 Mio. Les tests refusent un CBZ corrompu, un catalogue dépassant le nombre d’entrées et une page de 97 Mio fortement compressée. |
| Écriture à la demande | Un seul fichier de page est publié auprès du cache actif, par renommage. La réponse média ouvre ce fichier en flux. L’éviction du plus ancien fichier ramène le cache à son budget de 256 Mio dans la fixture. |
| Vitest et typecheck | 445 tests dans 112 fichiers sous Windows x64 et Ubuntu 24.04 x64. Le module Rust est compilé et les tests natifs sont activés. Typecheck et build du renderer réussis sur les deux plateformes. |
| Rust | 5 tests `cargo test --locked --workspace` par plateforme, dont l’interruption du catalogue pendant le traitement. Formatage et Clippy réussis sous Windows. |
| Electron 45.7.0 depuis les sources | 2 parcours par plateforme pour le worker CBZ, avec le catalogue Node puis Rust. Les scénarios vérifient le tri des chemins Unicode, l’annulation via IPC, le décodage de la page et la demande de miniature. Ubuntu utilise Xvfb. |
| Régression Electron | 39 scénarios réussis et 4 scénarios de packaging ignorés en campagne complète sous Windows. Après le correctif qui limite les changements du lecteur au CBZ, les 6 scénarios ciblés CBZ et navigation passent sous Windows. Ubuntu repasse la campagne complète avec 39 réussites et 4 scénarios de packaging ignorés. |

La priorité est appliquée au démarrage des demandes. Le scan d’intégrité et les formats supplémentaires relèvent de NAT-003 et de FMT-001/002. La qualification des paquets natifs est suivie dans NAT-004.

## Native Core · formats FMT-001 · 11 décembre 2026

| Vérification | Résultat |
| --- | --- |
| Scan et lecteur | Les extensions CBR, RAR, CB7, 7z et ZIP sont découvertes dans la bibliothèque de test. Electron décode les pages des cinq extensions, y compris les archives RAR4 compressées, RAR5 solides et 7z solides. Les parcours cliquent dans le lecteur pour ZIP, CBR et CB7. |
| Tri et Unicode | Le tri donne `2 é.png` puis `10 é.png`, indépendamment de l’ordre des entrées. Le lecteur ouvre les deux pages à leur largeur attendue sous Windows et Ubuntu. Les noms externes du chapitre et internes à l’archive contiennent des caractères Unicode. |
| Taille et bloc solide | Une page déclarée à 97 Mio dépasse le plafond de 96 Mio dans ZIP, RAR et 7z. Le protocole média retourne le statut 413 et l’aperçu affiche le motif. Rust refuse une petite page située dans un bloc solide 7z dépassant 256 Mio. La file NAT-002 s’applique à tous les formats. |
| Catalogues et décodeurs natifs | Plafond de 16 384 entrées et de 1 Mio de noms. Le décodeur 7z reçoit un budget d’en-tête de 1 Mio et un budget de 64 Mio par décodeur, avec au plus quatre décodeurs par bloc. Le budget de décodage RAR est de 64 Mio. Les tests refusent les en-têtes chiffrés RAR et 7z. |
| Module absent | Une copie d’Electron sans fichier `archive.node` affiche le diagnostic dans l’aperçu d’un CB7. La qualification ordinaire compile le module avec `npm run build:native` et charge RAR/7z même quand `SAWA_NATIVE_ARCHIVE=0`. |
| Rust et JavaScript | 9 tests Rust et 445 tests Vitest réussis sur chacune des plateformes Windows x64 et Ubuntu 24.04 x64. Clippy passe sous Windows. Typecheck et build du renderer réussis sur les deux plateformes. |
| Régression Electron | 8 scénarios ciblés passent sous Windows. Sous Ubuntu avec Xvfb, la campagne complète compte 40 réussites, 4 scénarios de packaging ignorés et un délai dépassé dans le parcours Webtoon à deux onglets avant l’affichage du deuxième aperçu. Les trois reprises isolées de ce parcours passent. Les scénarios FMT-001 et CBZ passent dans la campagne. |

Le périmètre RAR inclut RAR4 non solide et la compression RAR5 prise en charge par le décodeur. Les archives chiffrées, les RAR4 solides, les archives RAR en plusieurs volumes et les variantes de compression non reconnues sont refusés. La validation des paquets Windows et Mint relève de NAT-004. [Fixtures](../../tests/fixtures/archive-formats/README.md)

## Native Core · clôture de phase 3 · 11 décembre 2026

| Vérification | Résultat |
| --- | --- |
| FMT-002 · EPUB fixe | L’aperçu et le lecteur Electron suivent le `spine` dans lequel `20.xhtml` précède `02.svg`. Le parcours vérifie les dimensions 120×80 puis 64×96 et les pixels d’une illustration placée en CSS et d’un rectangle dans un `viewBox` décalé. La fixture inclut un script, une ressource distante et une référence sortant du conteneur. Le rendu utilise les ressources déclarées du livre et une image PNG statique. |
| FMT-002 · AVIF, WebP et formats étudiés | Le lecteur Chromium décode AVIF et WebP sur Windows et Mint. Le livre ajustable affiche le diagnostic prévu. Dans l’essai séparé, Sharp identifie deux images TIFF, le lecteur renvoie une entrée et Chromium refuse le décodage TIFF. [Décision EPUB et TIFF](../adr/ADR-010-epub-fixed-static.md) |
| NAT-003 · Intégrité | La vérification à la demande retourne le nombre d’entrées contrôlées. ZIP/CBZ et EPUB vérifient taille et CRC32. Les décodeurs natifs lisent les données RAR/7z et contrôlent les sommes fournies par le format. L’altération d’un fichier stocké est détectée, tandis que son empreinte brute reste lisible. Les tests contrôlent la conservation de l’empreinte avant et après l’inspection. |
| NAT-003 · Parité et identité | Trois CBZ Unicode, 12, 120 et 800 entrées. Les catalogues Node et Rust donnent les mêmes descripteurs dans le même ordre. Le SHA-256 streaming de chaque archive correspond à `certutil`. Le parcours Electron de déplacement vérifie les références et la progression. |
| NAT-004 · Windows x64 | Le build de production fabrique le wrapper NSIS. Son assistant empaqueté démarre. Une installation silencieuse neuve sous un nom et un identifiant de qualification distincts est enregistrée dans HKCU. Les cinq parcours archives passent depuis l’exécutable installé, puis le désinstallateur de qualification s’exécute. Le SHA-256 de l’exécutable Sawa déjà installé est identique avant et après. Le module du build de qualification et celui du payload de production ont le même SHA-256. |
| NAT-004 · Mint 22.3 x64 | `dpkg` installe le paquet depuis un état sans Sawa dans un conteneur Mint 22.3, édition Cinnamon. Les cinq parcours archives s’exécutent sous Xvfb avec l’exécutable installé. Un essai avec retrait temporaire du module physique renvoie `NATIVE_UNAVAILABLE`, décode un CBZ via Node et affiche le diagnostic CB7. Le module est remis ensuite. |
| Notices et module empaquetés | Le module N-API v1 figure hors ASAR, au même chemin sous Windows et Mint. Le paquet installe `resources/licenses/RUST-LICENSES.txt`, généré depuis les dépendances verrouillées. |
| Suites | 447 tests Vitest dans 113 fichiers et 9 tests Rust réussis sous Windows et Ubuntu 24.04 x64. Clippy passe sous Windows. Les builds du module, le typecheck et les builds du renderer passent sur les deux plateformes. |

### Comparaison du catalogue CBZ

Les p95 ci-dessous sont exprimés en millisecondes sur Windows. Chaque série comporte 100 appels par moteur, alternés sur le même fichier. Le signal actif impose le catalogue borné sans cache d’inspection. La mesure exclut le démarrage du worker. Les chiffres établissent la parité, avec des écarts modestes et variables. Node demeure le moteur par défaut pour CBZ et ZIP. Le scanner et l’empreinte SHA-256 en place restent la référence.

| Entrées | Taille en octets | Node p95 | Rust p95 |
| ---: | ---: | ---: | ---: |
| 12 | 13 840 | 1,297 | 1,148 |
| 120 | 138 406 | 2,408 | 2,486 |
| 800 | 923 806 | 11,706 | 12,256 |

### Installeurs locaux

| Fichier | SHA-256 |
| --- | --- |
| `release/phase3/windows/release-installer/Sawa-Setup-5.0.2.exe` | `eb7573c3c6c2a1a5b8fe6501b38d5ae953803b1cf740fea8a2091eefeaed6b63` |
| `release/phase3/linux/Sawa-5.0.2-amd64.deb` | `be60a857c2505c8281e590913dcde198430d94f50cf28c9ecc4c2cca795ed840` |

La campagne Linux couvre l’installation Debian et le rendu Xvfb dans Mint 22.3. La session interactive Cinnamon et le dialogue de consentement UAC restent dans les vérifications de bureau. Le paquet Windows de production est un candidat local non signé.

## Library Tools · numérotation et doublons LIB-001 · 11 décembre 2026

| Vérification | Résultat |
| --- | --- |
| Décimaux et numéros irréguliers | Le corpus ordonne `1.050`, `1.09`, `01,10` et `1.5`. `1.5` et `1,50` partagent le même numéro normalisé. Les plages telles que `2 à 3` et les conflits avec ComicInfo sont signalés comme ambigus. |
| Prologues, spéciaux et ruptures | `Chapitre 0 - Prologue` précède la séquence. `Chapitre 2 (Spécial)`, `Hors‑série`, `Épilogue` et `Interlude` restent lisibles. Un spécial ou un décimal ne comble pas un numéro entier entre deux chapitres ordinaires. |
| Tomes, langues et parties | Deux tomes, deux langues reconnues et les parties `1a` et `1b` évitent le rapprochement. Le scan descend d’un niveau dans les dossiers de tome explicites. Un tome contenant directement des pages garde son propre aperçu. |
| ComicInfo et reprise | Le scan reprend une modification de `1,5` à `1,7` sans changer le chemin, le nom ni les identifiants. Le numéro d’un ComicInfo partagé au niveau du tome ne sert pas de numéro de chapitre. Un ancien instantané sans numérotation est ordonné à la projection. |
| Electron depuis les sources | 3 scénarios LIB-001 sous Windows x64 et 3 sous Ubuntu 24.04 x64 avec Xvfb. Horizon, Classique et Kavita vérifient le tri, la rupture, les avertissements de doublon et la position exacte ouverte par le lecteur. La file enregistre l’identifiant du bon emplacement même si deux entrées partagent leur identifiant de contenu. Kavita affiche les prologues et bonus dans Spéciaux. |
| Régressions Windows | 12 scénarios Playwright réussis au total. Les 9 scénarios historiques couvrent le déplacement d’un dossier, la file, la reprise et la lecture continue. |
| Suites | 451 tests Vitest dans 114 fichiers réussis sur chaque plateforme, avec module natif activé. Vérification TypeScript et build du renderer réussis sur les deux plateformes. |

Les signalements portent sur la numérotation reconnue dans la bibliothèque locale. Une comparaison avec un catalogue externe fait partie de LIB-002. [Fixtures de scan](../../tests/chapter-sequence.test.js) [Parcours Electron](../../tests/e2e/sawa-5-0-lib-001-chapter-sequence.spec.js)

## Library Tools · complétude LIB-002 · 11 décembre 2026

| Vérification | Résultat |
| --- | --- |
| Catalogue fiable | Une édition liée contient les chapitres français 1 et 4. Le catalogue liste 1, 2 et 4. Le panneau affiche 2/3 chapitres numérotés et 67 %. Le chapitre 2 est confirmé manquant et le numéro 3 est signalé comme rupture estimée. Le chapitre anglais présent donne 100 % dans sa langue. |
| Catalogue absent ou incomplet | Un catalogue vide rétablit l’estimation des numéros 2 à 3. Un catalogue dépassant le budget de pagination renvoie un statut incomplet et présente les ruptures comme estimées. Une édition sans lien ne déclenche aucune requête, même avec la même empreinte que l’édition liée. |
| Catalogue contradictoire | Le chapitre 4 français rangé dans un tome différent empêche toute confirmation pour le français. Le résultat anglais reste vérifié. Les tests de la pagination contrôlent le parcours des 101 entrées, la variation du total, une entrée d’une autre série et la coupure réseau en deuxième page. |
| Rapprochement | Les variantes d’un même numéro décimal du catalogue ne gonflent pas le total. Les spéciaux reconnus sont exclus du taux des chapitres numérotés. La provenance peut attribuer une langue à un chapitre importé présent. Un chapitre de langue indéterminée peut rendre la position incertaine sans condamner les autres positions. |
| Electron depuis les sources | 15 scénarios Playwright sous Windows x64, dont les trois interfaces pour LIB-001 et LIB-002, le déplacement de dossier et les parcours de lecture. 6 scénarios LIB-001/002 sous Ubuntu 24.04 x64 avec Xvfb. La frontière HTTP de MangaDex est alimentée par des réponses contrôlées dans le processus principal. |
| Suites | 458 tests Vitest dans 115 fichiers, typecheck et build du renderer réussis sur Windows et Ubuntu. |

La vérification distante utilise un lien explicite d’édition vers MangaDex, avec 1 000 entrées et 15 secondes par consultation. Les sources sans catalogue vérifiable par langue affichent les ruptures locales estimées. Le résultat concerne les chapitres numérotés exposés par le catalogue consulté. [Scénarios Electron](../../tests/e2e/sawa-5-0-lib-002-chapter-completeness.spec.js) [Comparaison](../../tests/chapter-completeness.test.js) [Pagination](../../tests/web-sources.test.js)

## Library Tools · simulation de nommage ORG-001 · 11 décembre 2026

| Vérification | Résultat |
| --- | --- |
| Unicode et noms proposés | Les accents et caractères japonais restent lisibles. Un modèle `Café 月 {numero}` produit `Café 月 1.5.CBZ` en NFC. L’extension d’origine et le fichier ComicInfo associé figurent dans le plan. Les tests bloquent les séparateurs, les noms réservés, les variables sans valeur et les jonctions. |
| Collisions et validation | `Café` entre en collision avec sa variante en capitales et accent décomposé, même pour un fichier absent du catalogue. Deux chapitres qui convergent vers le même chemin sont bloqués. Une différence de casse seule du même emplacement est signalée. Une collision ajoutée entre la simulation et la validation invalide l’empreinte du plan. |
| Permissions réelles | Les trois interfaces détectent le refus de créer un sous-dossier dans une destination NTFS sous Windows x64. Sous Ubuntu 24.04 x64 avec un utilisateur ordinaire, elles détectent le refus dans une destination en mode `0555`. Le test compare les noms, dates de modification et empreintes SHA-256 des fichiers témoins avant et après. |
| Capacité et références | Une fixture de capacité bloque la copie de 4 octets quand 3 sont disponibles. Dans le conteneur Ubuntu, la simulation entre `/tmp` et `/dev/shm` relève deux volumes distincts, 128 octets à copier et 67 108 864 octets disponibles. Le dossier de destination reste vide. La simulation affiche les identifiants de série et de chapitre calculés pour le chemin proposé. |
| Electron et régressions | 18 scénarios Playwright sous Windows x64, incluant ORG-001, LIB-001/002, les parcours de lecture et la relocalisation. 9 scénarios sous Ubuntu 24.04 x64 avec Xvfb, dont ORG-001, LIB-001 et LIB-002 dans Horizon, Classique et Kavita. |
| Suites | 463 tests Vitest dans 116 fichiers, typecheck et build du renderer réussis sur chaque plateforme. |

Les parcours utilisent des bibliothèques de test et vérifient la simulation depuis les sources. Le contrôle Windows demande les droits de renommage et de destination sur des handles ouverts avec `OPEN_EXISTING`. La capacité intervolume compare la taille logique des fichiers à l’espace disponible. [Scénarios Electron](../../tests/e2e/sawa-5-0-org-001-naming-plan.spec.js) [Tests du plan](../../tests/naming-plan.test.js) [API CreateFileW](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-createfilew) [Droits de fichier et de dossier](https://learn.microsoft.com/en-us/windows/win32/fileio/file-access-rights-constants)

## Library Tools · clôture ORG-002 · 11 décembre 2026

| Vérification | Résultat |
| --- | --- |
| Approbation et conflit | L’IPC refuse une empreinte jamais validée. Le premier clic d’exécution ouvre la confirmation. Le renommage natif refuse une destination existante, y compris un répertoire vide, et préserve les deux chemins. |
| Intégrité intervolume | Le parcours Electron Ubuntu utilise des périphériques distincts dans `/tmp` et `/dev/shm`. Les fichiers Unicode, les répertoires vides et les SHA-256 concordent à destination, puis après annulation. La copie intermédiaire est vérifiée avant le déplacement de l’original vers le dossier de récupération. Les empreintes de la destination publiée et de l’original sont vérifiées avant le commit des références. Windows qualifie le renommage sur le même volume. |
| Annulation et collisions | L’annulation après la copie et après publication restaure l’original. Une copie altérée empêche le commit et une destination apparue après simulation demeure intacte. Une édition de la copie après exécution empêche l’annulation automatique et préserve les deux versions. |
| Interruption | Les tests arrêtent un processus après vérification de la copie, après chacun des deux renommages avant la mise à jour durable du journal, au moment du commit des références et pendant l’annulation. Electron est arrêté après le premier renommage sous Windows et sur le parcours intervolume Ubuntu. Le redémarrage restaure la série et son identifiant initial. |
| Références | Le parcours Electron contrôle les favoris, la progression SQLite, l’alias de série et un onglet en arrière-plan après déplacement, redémarrage et annulation. Le test SQLite remappe les collections, la progression et les liens Sources dans un autre profil. Il rejoue le commit et vérifie le retour sans cycle d’alias. |
| Suites | 474 tests Vitest dans 117 fichiers sur chaque plateforme, avec le module natif construit. 9 tests Rust par plateforme. Typecheck et build du renderer réussis sur les deux plateformes. Formatage et Clippy réussis sous Windows. |
| Electron depuis les sources | 20 scénarios réussis sous Windows x64 et 11 sous Ubuntu 24.04 x64 avec Xvfb. La première campagne Windows a reproduit la perte du résultat LIB-002 après l’enrichissement d’un lien Sources. La campagne finale passe après correction de l’identité de catalogue utilisée dans l’interface. |

Le journal réside dans `organizer-journal` dans l’espace Sawa. Après un déplacement intervolume, l’original demeure sur son volume dans `.sawa-organisateur`, hors catalogue et accessible à l’annulation. Une annulation exige une destination intacte et un chemin d’origine libre. Le moyen d’exécution est le renommage exclusif natif sur un seul volume, après copie et vérification si les volumes diffèrent. [API Windows](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-movefileexw) [Renommage Linux](https://manpages.debian.org/bookworm/manpages-dev/renameat2.2.en.html)

[Tests du journal et des profils](../../tests/organizer-transaction.test.js) [Parcours Electron](../../tests/e2e/sawa-5-0-org-002-execution.spec.js)

## Personal Experience · moteur de lecture READ-001 · 11 décembre 2026

| Vérification | Résultat |
| --- | --- |
| Page simple et double page | Les trois interfaces ouvrent l’image de la page 1, avancent avec la flèche droite, puis affichent les paires LTR côte à côte dans l’ordre attendu. Les scénarios vérifient le retour à la paire précédente. Le moteur couvre aussi la couverture seule, les pages isolées en fin de chapitre, un point d’entrée au milieu d’une paire et l’ordre RTL. |
| PDF | Un PDF de deux pages est ouvert par son aperçu dans les trois interfaces. Le test lit les pixels des canvas de la page rouge puis de la page verte après navigation. |
| Webtoon et onglets | Quatre vrais PNG de 360 × 900 pixels servent de support de lecture. Deux onglets ouvrent le même chapitre et enregistrent des pages ancres et décalages distincts. La qualification compare chaque position à deux pixels près après changement d’onglet et redémarrage. |
| Chargement et identité | Le chargement d’une archive abandonnée est annulé et son résultat est ignoré. La lecture active garde la priorité sur le préchargement. La navigation part de l’identifiant de l’exemplaire ouvert, y compris si plusieurs chapitres partagent une empreinte de contenu. |
| Electron depuis les sources | 26 scénarios Playwright réussis sous Windows x64 et 26 sous Ubuntu 24.04 x64 avec Xvfb. La matrice inclut les six scénarios READ-001, ainsi que les régressions sur la lecture continue, les files, les onglets, les chapitres dupliqués et les formats d’archives. |
| Suites | 478 tests Vitest réussis dans 118 fichiers par plateforme avec le module d’archives natif. Typecheck et build du renderer réussis sur les deux plateformes. |

La qualification initiale a révélé une reprise Webtoon avant stabilisation des images sous Horizon et une écriture différée de Kavita vers l’espace initial. La restauration attend la géométrie des pages. La progression d’onglet identifie l’espace, l’onglet et le chapitre. [Scénarios Electron](../../tests/e2e/sawa-5-0-read-001-engine.spec.js) [Tests du moteur](../../tests/reading-engine.test.js)

## Personal Experience · lecture automatique et commandes READ-002 · 12 décembre 2026

| Vérification | Résultat |
| --- | --- |
| Tourne-page et pause | Dans Horizon, Classique et Kavita, le lecteur reste sur la première page après 1,15 seconde avec un délai de deux secondes. La pause arrête le compte à rebours. Un délai d’une seconde permet d’avancer, puis l’automatisation s’arrête à la dernière page du chapitre. |
| Défilement Webtoon | Sur six images réelles, les scénarios mesurent un déplacement supérieur à trois fois le déplacement lent à durée comparable entre 120 et 900 px/s. Le bouton et le clavier mettent en pause. Le défilement reste stable après la pause et s’arrête au bas du chapitre. Le réglage de vitesse est relu dans l’état du profil. |
| Onglets et commandes | Chaque scénario change d’onglet au clavier pendant la lecture automatique et retourne à sa position avec l’automatisation en pause. Les parcours vérifient un raccourci personnalisé, les commandes de page et de défilement Webtoon, l’appui maintenu et le bouton Menu/Options pendant une transition. |
| Electron et manettes | 27 scénarios Playwright réussis sous Windows x64 et 27 sous Ubuntu 24.04 x64 avec Xvfb. Les six scénarios READ-002 utilisent une DualShock 4 virtuelle exposée par le pilote Windows sous Electron. La vérification Ubuntu injecte les états des boutons au niveau de `navigator.getGamepads()`. |
| Suites | 481 tests Vitest réussis dans 118 fichiers par plateforme. Typecheck et build du renderer réussis sous Windows et Ubuntu. Vite signale la taille du module principal minifié, à 505,26 kB. |

[Parcours Electron](../../tests/e2e/sawa-5-0-read-002-playback.spec.js) [Tests de commandes](../../tests/kavita-reader-commands.test.js) [Disposition standard W3C](https://www.w3.org/TR/gamepad/)

## Personal Experience · accessibilité et OCR READ-003 · 12 décembre 2026

| Constat | Niveau | Correction et preuve |
| --- | --- | --- |
| Le focus pouvait rester sur un contrôle masqué ou être perdu à la fermeture d’un panneau. La carte de chapitre Kavita s’ouvrait à la souris. | Majeur · clavier et visibilité du focus | Entrée ouvre la carte, puis la vignette. Tab révèle les commandes masquées. Échap rend le focus à la commande du panneau, puis à la vignette d’origine en quittant le lecteur. Les trois parcours contrôlent l’indicateur de 2 px et l’opacité effective du contrôle. |
| Plusieurs commandes reposaient sur un pictogramme ou un état visuel. | Majeur · nom, rôle et valeur | Libellés explicites, sélection des modes, valeur lisible de la jauge et annonce de page. Le texte OCR et les libellés sont exposés dans l’arbre Electron. La vérification Windows interroge le rôle de bouton et son focus dans UI Automation. |
| Les surfaces superposées dépendaient davantage des images et certaines transitions subsistaient avec le mouvement réduit. | Modéré · contraste et mouvement | Les contrôles testés dépassent 4,5:1. L’émulation d’un contraste renforcé et du mouvement réduit valide les styles calculés sur les trois lecteurs. |
| Le moteur OCR Windows échouait à convertir l’opération WinRT et les caractères accentués pouvaient être mal décodés. | Majeur · assistance OCR | Types WinRT explicites, flux UTF-8 et conservation des lignes. Le travail OCR réel indexe le texte français net. Le panneau n’affiche que le texte de la page et de l’emplacement demandés. Le coffre verrouillé refuse le texte. |

La campagne Electron depuis les sources passe 32 scénarios sur Windows x64 et 32 sur Ubuntu 24.04 x64 avec Xvfb, dont cinq scénarios READ-003 par plateforme. La preuve d’accessibilité couvre les arbres Chromium et UI Automation, le focus et les interactions clavier. Les deux plateformes passent également 481 tests Vitest dans 118 fichiers, le typecheck et le build du renderer. Le build conserve l’avertissement de taille du module App minifié à 510,52 kB.

### Fiabilité OCR pour une lecture vocale

Corpus créé pour le test sur cinq images. Le taux d’erreur par caractère est calculé après normalisation Unicode NFC, de la casse et des espaces. La page en bulles exige de lire la colonne de droite avant celle de gauche. Les résultats caractérisent ces fixtures.

| Échantillon | OCR Windows · français | Tesseract 5.3.4 · français |
| --- | ---: | ---: |
| Texte net avec accents | 0 % | 0 % |
| Bulles de droite à gauche | 68,9 % | 68,9 % |
| Petit texte, faible contraste | 100 % | 100 % |
| Lettrage tourné à 90° | 97,1 % | 0 % |
| Image sans texte | 0 caractère produit | 0 caractère produit |

La lecture vocale et les commandes vocales restent désactivées. Electron expose trois voix françaises locales sous Windows et zéro dans le conteneur Ubuntu. La reconnaissance locale fr-FR renvoie `unavailable` dans les deux environnements. La vérification vocale porte sur la disponibilité déclarée, sans capture du microphone. [Corpus OCR](../../tests/fixtures/reader-accessibility/ocrCorpus.js) [Scénarios et relevé vocal](../../tests/e2e/sawa-5-0-read-003-accessibility.spec.js) [Vérification de la reconnaissance locale](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/available_static) [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

## Personal Experience · collections à règles COL-001 · 12 décembre 2026

| Vérification | Résultat |
| --- | --- |
| Continuer | Les trois interfaces ouvrent directement la page 2 du chapitre 03 à partir de la collection. Les tests de règles couvrent le marqueur de reprise, l’ordre de lecture récente et le choix du prochain chapitre non lu après un chapitre terminé. |
| Progression et inactivité | Le seuil de 80 % s’applique aux chapitres locaux avec lecture restante. Les seuils de progression et de jours sont réglables dans l’éditeur. Les tests d’inactivité couvrent le seuil de 60 jours, l’absence de date, les dates futures et la reprise explicite. |
| Numérotation locale | Les ruptures estimées sont évaluées par édition, tome et langue. Les décimaux et les chapitres spéciaux n’effacent pas un entier manquant. Les règles distinguent l’intervalle local continu et la numérotation insuffisante. La confirmation d’un chapitre manquant reste disponible via le catalogue LIB-002 consulté à la demande. |
| Profils et permissions | Les deux profils ouvrent les mêmes chemins et identifiants de chapitres. Le profil principal affiche l’édition papier à 83 % dans Continuer et Presque terminées. Le profil invité affiche la couleur à 17 % dans Continuer et aucun résultat dans Presque terminées. À compléter montre la même rupture publique aux deux profils et omet le titre placé dans le coffre verrouillé. La table SQLite contient les progressions sous les bons identifiants de profils. |
| Édition de règle | Une collection associant progression et numérotation est créée, conservée après redémarrage, invisible dans le profil invité, puis modifiée de 80 à 90 % et supprimée dans le profil principal. Les trois interfaces répercutent le changement sur les résultats affichés. |

La campagne depuis les sources passe 16 scénarios Playwright sous Windows x64 et 16 sous Ubuntu 24.04 x64 avec Xvfb. Elle couvre les trois scénarios COL-001, l’apparence des collections, LIB-001/002, les profils et le survol des onglets. Le premier passage Ubuntu a échoué sur la disparition du surlignage après un événement de perte de focus dans Classique. La relance complète réussit avec le même code. Les deux plateformes passent 487 tests Vitest dans 119 fichiers avec le module d’archives natif, le typecheck et le build du renderer. Vite signale la taille du module App minifié à 510,64 kB. [Tests de règles](../../tests/smart-collections.test.js) [Scénarios Electron](../../tests/e2e/sawa-5-0-col-001-collections.spec.js)

## Personal Experience · recommandations COL-002 · 12 décembre 2026

Le classement repose sur les genres renseignés dans ComicInfo et les métadonnées. Il favorise les genres partagés avec des favoris ou des lectures actives sur plusieurs chapitres ou jours UTC. La fenêtre couvre 90 jours avec un poids plus élevé sur les 30 derniers. La requête lit au plus 4 000 observations actives. Les résultats écartent les œuvres déjà lues, en cours ou favorites et regroupent les éditions liées.

| Vérification | Critère contrôlé |
| --- | --- |
| Pertinence du classement | Deux profils reprennent chacun les trois titres attendus dans les trois premières places sur un catalogue test annoté. Les profils opposent aventure et science-fiction à mystère et romance. Les autres genres et les titres sans genre servent de distracteurs. |
| Motifs et démarrage à froid | Une raison nomme le genre et le favori associé. Une autre identifie le genre des lectures régulières. Le bloc a un état vide si aucune preuve publique ne relie le profil à une œuvre disponible. |
| Confidentialité | La comparaison utilise les mêmes identifiants et chemins physiques. Le coffre est exclu comme source et comme destination, même déverrouillé. Le bloc est masqué dans un onglet incognito. Les événements réels de pages tournées sont relus dans SQLite sous les deux identifiants de profil, puis les suggestions sont revérifiées après relance. |

La campagne depuis les sources valide les trois scénarios COL-002 et dix scénarios de régression par plateforme. Les 13 scénarios passent en une campagne sous Ubuntu 24.04 x64 avec Xvfb et en deux passages sous Windows x64. Le premier passage Ubuntu ne trouvait pas une série de test hors de la zone montée de la grille. La fixture la place désormais dans la première rangée. Le premier passage Windows sur Classique a échoué sur l’affichage du classement. La reprise vérifie le retour IPC et les cartes rendues. Deux répétitions supplémentaires de Classique sous Windows réussissent. Les deux plateformes passent 492 tests Vitest dans 120 fichiers, le typecheck et le build du renderer. Vite signale la taille du module App minifié à 513,01 kB.

Le test de pertinence mesure les genres et l’ordre sur un catalogue de référence annoté. Cette qualification établit une référence déterministe pour évaluer ultérieurement un modèle de similarité sémantique sur des titres peu renseignés. [Tests de classement](../../tests/recommendations.test.js) [Scénarios Electron](../../tests/e2e/sawa-5-0-col-002-recommendations.spec.js)

## Personal Experience · sessions et agrégations STAT-001 · 12 décembre 2026

| Vérification | Critère contrôlé |
| --- | --- |
| Temps actif et inactivité | Le temps est mesuré entre positions observées avec l’horloge monotone. Une réécriture à position identique et un enregistrement tardif venu d’un autre onglet ne créent pas d’observation. Après 30 secondes sans commande, la lecture automatique ne prolonge plus le décompte. Le test d’inactivité emploie une horloge contrôlée. |
| Sessions et profils | Les scénarios tournent des pages dans les trois lecteurs. Un événement de perte de focus simulé coupe le temps. L’ouverture du même chapitre dans un autre onglet crée une nouvelle session et ses pages ne sont comptées qu’une fois sur la période. Le profil invité repart de zéro sur le même fichier. Le total du principal est relu après redémarrage. |
| Confidentialité | La lecture incognito laisse les agrégats intacts. Un ancien événement lié à une œuvre désormais dans le coffre est écarté même après déverrouillage. Les séries hors du catalogue public courant ne contribuent pas au calcul. |
| Dates civiles | Un intervalle de dix secondes à cheval sur minuit donne cinq secondes par jour à Paris. L’API Electron attribue le jour différemment en UTC. Les tests de calendrier couvrent les journées de 23 et 25 heures, les dates invalides et les périodes vides. |
| Mesures observées | Une ancienne progression sans événement donne zéro. Les pages correspondent aux positions enregistrées. Les chapitres et œuvres sont comptés lorsqu’ils ont une position observée. Le temps des œuvres multigenres est réparti sans double comptage. Le calendrier et l’export relèvent de STAT-002. |

Les deux plateformes passent 497 tests Vitest dans 121 fichiers, le typecheck et le build du renderer. Les trois parcours STAT-001 et onze parcours de régression sont validés sous Windows x64 et sous Ubuntu 24.04 x64 avec Xvfb. La campagne Ubuntu passe les 14 scénarios d’un seul passage. Sous Windows, un échec intermittent déjà observé dans l’affichage COL-002 de Classique se reproduit alors que le classement IPC est correct. Le même scénario réussit lors de deux relances. Vite signale la taille du module App minifié à 513,20 kB. [Tests d’agrégation](../../tests/reading-statistics.test.js) [Scénarios Electron](../../tests/e2e/sawa-5-0-stat-001-reading-statistics.spec.js)

## Personal Experience · tableau de bord et export STAT-002 · 12 décembre 2026

| Vérification | Critère contrôlé |
| --- | --- |
| Périodes et tendances | Les plages glissantes, l’année civile en cours et les dates personnalisées sont calculées dans le fuseau sélectionné. Une fixture à cheval sur minuit donne 20 secondes le 29 mars à Paris, 5 secondes la veille et une période vide le 29 mars en UTC. Les résultats présentent le temps actif, les sessions et les positions observées. |
| Calendrier et adaptation | Les flèches déplacent la sélection et le focus du 29 au 28 mars. Les mesures d’encombrement couvrent les zones de 375 et 414 px et les viewports Electron de 768, 1024 et 1440 px. La variante compacte conserve les mêmes valeurs. |
| Export | Le scénario intercepte uniquement le sélecteur de destination natif. L’application écrit réellement le fichier dans la fixture. La relecture contrôle le BOM UTF-8, les dates, le fuseau, les totaux, les guillemets et les genres. L’annulation et une bascule incognito pendant le sélecteur laissent leur destination absente. |
| Confidentialité | La série dans le coffre reste absente même après déverrouillage. Les agrégats exportés omettent les identifiants et chemins physiques. Le profil invité ouvre les mêmes fichiers et obtient une période vide avec l’export désactivé. |

Les deux plateformes passent 499 tests Vitest dans 122 fichiers, le typecheck et le build du renderer. Les trois parcours STAT-002 et dix scénarios de régression réussissent depuis les sources sous Ubuntu 24.04 x64 avec Xvfb et sous Windows x64. La campagne initiale a révélé un débordement à largeur réduite dans Horizon. La reprise des trois interfaces passe avec des colonnes flexibles et des commandes de calendrier adaptées à la largeur du panneau. Sous Windows, le premier passage Vitest a rencontré un verrou SQLite dans le test d’import concurrent. La relance complète réussit. Vite signale la taille du module App minifié à 521,80 kB.

L’année en cours donne un bilan des observations collectées. Le récapitulatif scénarisé Sawa Wrapped est différé. [Tests de présentation](../../tests/reading-statistics-presentation.test.js) [Scénarios Electron](../../tests/e2e/sawa-5-0-stat-002-reading-dashboard.spec.js)

## Connected Library · phase 6 · 12 décembre 2026

| Lot | Exécution | Résultat |
| --- | --- | --- |
| PRV-001 | Contrats sans Electron. Electron Windows x64 et Mint 22.3 sous Xvfb avec le JAR Suwayomi et un chapitre original de fixture | Capacité et protection des secrets vérifiées. La JVM écoute sur un port local, l’import sélectionné écrit exactement les octets de fixture, puis l’arrêt ferme le port. Le service de source renvoie des réponses contrôlées. |
| TRK-001 | Contrats AniList et MyAnimeList et Electron Windows/Mint, échanges OAuth et API remplacés par des fixtures | Retour OAuth, recherche, liste, association, compte actif, statuts et notes vérifiés. Les canaris sur des comptes réels attendent des accès autorisés. |
| TRK-002 | Tests de file et scénario Electron sur deux profils utilisant le même fichier physique | Retards sur erreur réseau et HTTP 429, répétition idempotente, état distant divergent et choix du lecteur. Un seul envoi MyAnimeList, aucune mutation AniList après le choix de garder l’état distant. Persistance du suivi du profil initial après relance. |
| UPD-001 | Horloge et réponses simulées. Import et vérification via Electron Windows/Mint, avec JVM réelle | Les préférences, la déduplication, les erreurs, les délais de reprise et les notifications sans titres sont couverts. Le scénario vérifie le français, l’historique et l’apparition d’un chapitre dont l’identifiant diffère du chapitre local importé. |
| REM-001 | Serveurs HTTP de test pour OPDS, Kavita et Komga. Lecture depuis Horizon, Classique et Kavita | Flux PSE, navigation et recherche selon capacités. Acquisition CBZ avec contrôle des octets, refus d’écrasement, signalement du cache lors d’un HTTP 503 puis retour au catalogue en ligne. L’incognito garde le panneau connecté inaccessible. |
| REM-002 | WebDAV HTTP local, relocalisation sous Windows/Mint et véritable partage Samba monté en CIFS sous Mint | Parcours Unicode, contrôle des liens et des droits, repli sur cache après dépassement du délai, reprise et invalidation après un refus d’accès. Le démontage suivi d’un scan conserve le catalogue et le favori. Le remontage rétablit l’accès aux quatre pages avec le même identifiant de série. |
| CON-001 | Contrat et service de droits sans Electron | Résolution d’un identifiant d’emplacement, filtrage du coffre et des catégories masquées, refus en incognito et contrôle d’accès au chapitre. La projection versionnée omet les chemins. |

La suite Windows avec les archives natives a passé **523 tests Vitest sur 127 fichiers**. Le typecheck et le build du renderer passent sous Windows et Mint. Six scénarios de phase 6 passent depuis les sources sous Windows. Sept passent sous Mint 22.3, auxquels s’ajoute la régression de relocalisation. Les essais Mint utilisent un conteneur avec Xvfb et le sandbox Chromium désactivé pour la qualification. Le répertoire Windows produit par Electron Builder contient les adaptateurs, la file, le service de nouveautés et les contrats dans `app.asar`. Quatre scénarios Electron sur cet exécutable vérifient le parcours distant dans les trois interfaces et la barrière incognito.

Le parcours Suwayomi a révélé un appel récursif à l’orchestrateur pendant le traitement d’un import. La reprise vérifie la fin de la tâche et la publication du catalogue avant la consultation des nouveautés. Le premier passage de la suite a également relevé une assertion de crédits qui cherchait une formulation française dans le README anglais. Le test vérifie maintenant la déclaration dans les notices de tiers.

Le parcours SMB a révélé qu’un index conservé pendant l’indisponibilité pouvait être identique à l’index du partage de retour. Le worker compare désormais aussi la disponibilité des catégories avant de réutiliser un instantané. Le scan signale le changement même si les fichiers et leurs références sont identiques.

[Contrats et capacités](../architecture/CONNECTED_LIBRARY.md) · [Test Sources](../../tests/e2e/sawa-5-0-phase6-sources.spec.js) · [Test suivi](../../tests/e2e/sawa-5-0-phase6-tracking.spec.js) · [Test lecture distante](../../tests/e2e/sawa-5-0-phase6-remote.spec.js) · [Test montage SMB](../../tests/e2e/sawa-5-0-phase6-smb.spec.js)

## Vision · phase 7 · 13 décembre 2026

| Lot | Exécution | Résultat |
| --- | --- | --- |
| VIS-001 | Python sur 112 scans originaux CC0, 416 boîtes et 16 scans de garde sans case | 336 PNG reproduits à l’identique. Le détecteur RF-DETR amont atteint 0,8965 de F1 sur ce corpus, avec un p95 de 2,38 s et au moins une fausse case sur les 16 pages de garde. La référence Python classique atteint 0,7935. Le modèle original Sawa est qualifié comme variante de restauration facultative. |
| VIS-002 | Contrats, modèle d’essai, exécution native du modèle original et budgets | ONNX Runtime 1.25.1 sur CPU Windows et Linux et DirectML Windows. Les tests couvrent les empreintes, les refus de modèles non approuvés, les tailles de tenseur, l’absence du runtime et le repli classique. |
| VIS-003 | Détection JavaScript sur le corpus et scénarios dans Horizon, Classique et Kavita | Détection mesurée à 0,6972 de F1, 59 ordres complets sur 112 scans et 19 abstentions. Zoom de la case, sens RTL, relecture après correction et persistance après relance contrôlés. L’analyse peut être annulée. La détection lit une entrée CBZ Unicode. |
| VIS-004 | Benchmarks Node, tests de filtres et scénarios Electron | Comparaison avant/après, variante appliquée au lecteur, lecture PDF et préservation de l’empreinte sur le disque. Les tests image contrôlent contraste, luminosité, marges, bruit, blocs, traits, redressement et séparation selon gouttière. |

| Mesure d’exécution · corpus Node | Scan d’entrée | Classique · traits encrés | ONNX CPU + traits encrés |
| --- | ---: | ---: | ---: |
| PSNR global | 21,49 dB | 21,92 dB | 22,23 dB |
| F1 d’encrage global | 0,9311 | 0,9334 | 0,9560 |
| Latence p95 | — | 25,02 ms | 78,98 ms |

La mesure Node utilise les fonctions de production, sans recadrage, redressement ni agrandissement pour comparer les mêmes dimensions. Le PSNR et le F1 d’encrage agrègent les pixels du corpus. Le p95 de la détection est de 19,61 ms et le pic RSS cumulé de la campagne est de 147,10 Mio. Le programme contrôle aussi les empreintes des 112 scans sur disque en fin de traitement. Les métriques de la référence Python utilisent leur propre protocole. [Mesure Node](../../intelligence/measure_runtime.mjs) · [Protocole Python et données](VISION_CORPUS.md)

Sur Windows, à 2 000 × 2 000 px, des processus Node séparés ont mesuré 243 ms et 127 Mio de pic RSS en CPU, puis 953 ms et 361 Mio en DirectML. Les sorties ont la même empreinte sur les deux tailles qualifiées. Le CPU reste la valeur par défaut. Sous Linux, la demande GPU a utilisé le CPU sur une installation sans bibliothèques CUDA. CUDA et CoreML restent à mesurer sur des postes équipés. Les mesures de qualité portent sur des scans synthétiques.

Windows passe 563 tests Vitest dans 130 fichiers, avec les archives natives, ONNX Runtime 1.25.1 et DirectML. Windows et Mint passent chacun six scénarios Vision et six régressions READ-001. Le lot complet de restauration, le cache et le repli sans modèle sont couverts via Horizon. Sous Windows, un scénario supplémentaire exige DirectML dans le lecteur et confirme l’empreinte de l’original après l’inférence. Mint 22.3 a été testé en conteneur sous Xvfb avec le sandbox Chromium désactivé dans cet environnement de qualification. Le typecheck et le build du renderer passent sur les deux plateformes.

[Scénarios Electron](../../tests/e2e/sawa-5-0-phase7-vision.spec.js) · [Contrats ONNX](../../tests/vision-onnx.test.js) · [Tests image](../../tests/vision-classic.test.js) · [Architecture Vision](../architecture/VISION.md)

## Stabilisation · phase 8 · 13 décembre 2026

| Vérification | Exécution et résultat |
| --- | --- |
| Outillage local | Typecheck, renderer Sawa et renderer de l’assistant compilés sur Windows avec Node 22.20. Les 569 tests Vitest passent dans 131 fichiers sous Windows et dans l’environnement de build Ubuntu 24.04. Ils incluent les archives natives et ONNX sur CPU, ainsi que DirectML sous Windows. Les neuf tests Rust passent avec le verrou Cargo. Le module App minifié dépasse l’avertissement de 500 kB de Vite. |
| Migration et restauration | 29 tests Windows dans cinq fichiers, dont cinq nouveaux scénarios. V1, V2, V7 segmenté et Core 2 sont sauvegardés, restaurés et relus. Le Core 3 conserve progression, favoris, préférences, annotations et état du coffre. Un refus de capture laisse le Core 2 actif. La reprise recapture la progression récente et le retour restitue une base Core 2 intègre. Les empreintes des fichiers historiques, de l’image et du sidecar sont vérifiées. |
| Cloisonnement | Les données Connected et les corrections Vision restaurées restent rattachées à leur profil. Le test lit les lignes SQLite et vérifie l’absence en clair des URL et mots de passe de fixture. Il utilise un fournisseur contrôlé et un double du stockage de secrets système. |
| Electron Windows depuis les sources | 94 scénarios réussis sur 99. Quatre essais d’installation et de paquet relèvent des campagnes empaquetées. Le test SMB sur montage CIFS cible Linux. La campagne couvre les trois interfaces, WinRT OCR français, Windows UI Automation, DualShock 4 virtuelle via ViGEmBus, Suwayomi et le modèle Vision sur CPU. Une relance ciblée confirme aussi DirectML dans le lecteur. |
| Mint 22.3 Cinnamon x64 | Le paquet 5.1.0 a été installé avec APT sur une VM jetable. Le binaire installé passe les quatre scénarios de démarrage, d’import, de formats Unicode et de limites d’archives. Le menu Cinnamon lance ce candidat avec `NoNewPrivs: 1` et `Seccomp: 2`. Le premier passage général rapporte 84 réussites, 11 échecs et 4 scénarios ignorés. La campagne ciblée OCR exerce Tesseract 5.3.4 en français et confirme les limites du corpus sur les bulles et le faible contraste. Après reconstruction, le paquet final passe 16 scénarios ciblés sous Mint 22.3 et Xvfb, dont les recommandations et les statistiques dans les trois interfaces. |
| Mise à niveau et retour Debian | Après ouverture à froid de 5.0.2, l’instantané vérifié contient sept fichiers et la progression écrite depuis le lecteur. APT installe 5.1.0, qui active SQLite et retrouve les six œuvres, le favori, les collections, la position et les quatre pages. APT remet 5.0.2 et le profil restauré retrouve les mêmes valeurs. L’empreinte de l’image est identique. Ce cycle a réussi avec le premier candidat dans Cinnamon et avec le paquet final sous Xvfb. |
| Organisateur | Deux scénarios de déplacement, annulation et arrêt brutal réussissent sous Windows sur NTFS. Le binaire Debian installé réussit les deux mêmes scénarios entre systèmes de fichiers distincts sous Mint, dans Cinnamon et sous Xvfb. Le test vérifie les références après propagation et arrête le processus au premier renommage natif, avant la validation du journal. |
| Recommandations | Horizon a reproduit dans Cinnamon un panneau bloqué sur le chargement après deux chapitres, alors que le service renvoyait les trois suggestions attendues. La vue se rafraîchit selon la révision des données et garde le résultat associé au même espace, au même onglet et au même catalogue public. Trois répétitions par interface réussissent sur Windows avec le correctif. Le paquet final passe les trois scénarios et les deux profils dans Cinnamon et sous Xvfb. |
| Diagnostic Windows vierge | Le paquet initial échoue à charger le module Rust dans une VM sans runtime C++ MSVC. Le lien statique corrige le chargement du module. Les essais suivants lisent les archives RAR et 7z sur ce système vierge. |
| Installation Windows standard | Le NSIS final réalise une installation fraîche et une désinstallation dans la VM. Neuf scénarios passent depuis l’exécutable installé. Ils exercent l’import, le profil historique, ZIP, RAR, 7z, OPDS dans les trois interfaces ainsi que SQLite, Sharp et le chiffrement Windows DPAPI. |
| Mise à niveau Windows | Le NSIS standard final réalise la mise à niveau 5.0.2 vers 5.1.0 dans Windows Server 2025 x64 Desktop. Après relance à froid de 5.0.2, la fixture possède un favori et une position persistante de 2/4. Le binaire installé conserve ces valeurs et l’empreinte du PNG. La progression et l’état personnel passent sous SQLite. La version installée et les empreintes des modules embarqués correspondent au paquet qualifié. |
| Performances Windows | Le second passage et la reprise sur le code final passent les quatre scénarios et les six seuils p95. Le dernier démarrage mesure 1 891 ms à froid et 1 039 ms à chaud au p95. Le premier passage a relevé une tâche renderer au-dessus de 50 ms. La référence dépasse le seuil de démarrage chaud dans les deux comparaisons. [Mesures](BENCHMARK_RESULTS.md#stabilisation-510--13-décembre-2026) |
| Dépendances | `npm audit --omit=dev` ne signale aucun avis. L’audit avec le développement signale onze entrées modérées et une haute pour `tar`, utilisé par la chaîne de packaging. Le saut de version majeur de `tar` modifie son API. [Avis node-tar](https://github.com/advisories/GHSA-mhqm-9wj8-w7r4) · [Notes de version node-tar 8](https://github.com/isaacs/node-tar/releases/tag/v8.0.0) |

[Tests de migration de stabilisation](../../tests/phase8-data.test.js) · [Checkpoint](../audit/PHASE_8_CHECKPOINT.md) · [Matrice de parité](../audit/FEATURE_PARITY.md) · [Benchmarks](BENCHMARK_RESULTS.md)

## Publication 6.0.0

La campagne ciblée 6.0.0 suit le changement de version et la reconstruction des paquets. Les résultats datés de 5.1.0 restent historiques.
