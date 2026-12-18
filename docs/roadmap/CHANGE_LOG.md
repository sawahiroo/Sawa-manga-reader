# Journal des changements de migration

## 16 et 17 décembre 2026

- Le diagnostic du gel observé sur 5 000 œuvres aux médias identiques retrouve la comparaison d’éditions dans le processus principal. La construction des suggestions passe dans le worker d’identité et ne prépare que les dernières paires dont la fusion peut avoir besoin. La limite persistée et les décisions du profil sont conservées. Les commandes de Classique se réorganisent à la largeur de fenêtre minimale. [Mesures et reproduction](../testing/FINAL_PERFORMANCE_QUALIFICATION.md)
- Le rejeu sur 10 000 œuvres retrouve une autre attente au rapprochement de deux index de scan. Le nouvel index de correspondance sépare le type d'entrée, l'identifiant de contenu et la fin normalisée du chemin. Une ancienne entrée unique garde sa priorité. Les fins de chemin ambiguës restent sans remappage. [Tests de l'index](../../tests/library-scanner-scan-index.test.js)
- Sécurisation des retours de consentement pendant une déconnexion ou le remplacement du compte. Ajout de contrôles ciblés des erreurs d'écriture après démarrage d'une copie et d'une composition RVB dans Vision. [Sécurité et persistance](../audit/FINAL_SECURITY_DATA_AUDIT.md)
- Reconstruction des deux installateurs Windows et du paquet Debian avec notices, retrait de la police d'usage personnel des paquets, et normalisation des permissions lors du staging Linux. Mise à jour des README, des captures et des procédures françaises et anglaises. [Distribution](../audit/FINAL_RELEASE_READINESS.md#distribution)
- Ajout du rapport de qualification, des relevés Electron, du protocole de suivi réel et du verdict. [Rapport de clôture](../audit/FINAL_RELEASE_READINESS.md)

## 13 décembre 2026

- Stabilisation aligne les manifestes, l’application et l’assistant sur 5.1.0. Le backend NSIS embarque les modules Connected, déballe les dépendances natives de Sharp et charge le lecteur d’archives Rust avec le runtime MSVC lié statiquement. Le passage à Core 3 prend l’instantané avant la conversion d’un profil Core 2 et retente la capture sur l’état courant quand la conversion a été différée. Les recommandations suivent le catalogue public et les révisions de l’état du profil. [Checkpoint de stabilisation](../audit/PHASE_8_CHECKPOINT.md)

- Vision ajoute aux trois lecteurs l’analyse des cases, le zoom, l’ordre RTL/LTR et la correction persistante. La restauration génère des variantes et des aperçus par page ou chapitre. Le modèle ONNX qualifié reste facultatif. [Résultats de clôture](../testing/TEST_RESULTS.md#vision--phase-7--13-décembre-2026)

## 12 décembre 2026

- Connected Library ajoute une vue Sources commune pour OPDS, Kavita, Komga, WebDAV, AniList, MyAnimeList et les nouveautés des séries associées. Les connexions et le suivi résident dans le profil SQLite. Le processus d’import libère son emplacement dans l’orchestrateur avant le scan et l’analyse qui publient le résultat. [Contrats et capacités](../architecture/CONNECTED_LIBRARY.md)

- STAT-002 présente les périodes, les tendances et le calendrier dans les trois interfaces. Le CSV exporte les agrégats de la période du profil courant. Personal Experience atteint sept tâches validées sur sept. [Clôture STAT-002](../testing/TEST_RESULTS.md#personal-experience--tableau-de-bord-et-export-stat-002--12-décembre-2026)
- STAT-001 borne le temps actif et déduplique les positions. Le Core 3 fournit les sessions, les compteurs observés et le temps par genre pour une période civile du profil courant. [Résultats STAT-001](../testing/TEST_RESULTS.md#personal-experience--sessions-et-agrégations-stat-001--12-décembre-2026)
- COL-002 affiche des suggestions expliquées dans le tableau de bord des trois interfaces. Le classement local combine les favoris, les genres renseignés et les observations actives du profil. [Résultats COL-002](../testing/TEST_RESULTS.md#personal-experience--recommandations-col-002--12-décembre-2026)
- COL-001 étend les collections intelligentes dans Horizon, Classique et Kavita. « Continuer » ouvre la lecture. Les règles combinent progression locale, durée d’inactivité et numérotation. Les collections utilisent les données du profil sélectionné et les exemplaires autorisés. [Résultats COL-001](../testing/TEST_RESULTS.md#personal-experience--collections-à-règles-col-001--12-décembre-2026)
- READ-003 rend les contrôles du lecteur accessibles au clavier, restaure le focus et respecte la préférence de mouvement réduit. Le panneau Texte OCR affiche la transcription indexée de la page. L’évaluation a conduit à différer l’activation vocale. [Résultats READ-003](../testing/TEST_RESULTS.md#personal-experience--accessibilité-et-ocr-read-003--12-décembre-2026)
- READ-002 intègre le tourne-page et le défilement Webtoon réglables. Le bouton de lecture, le raccourci configurable et la manette utilisent les mêmes commandes. Les transitions d’onglet mettent en pause l’automatisation et le profil mémorise les vitesses. [Résultats READ-002](../testing/TEST_RESULTS.md#personal-experience--lecture-automatique-et-commandes-read-002--12-décembre-2026)

## 11 décembre 2026

- READ-001 extrait le moteur partagé entre Horizon, Classique et Kavita. Il fournit les cadres de lecture, la navigation, le chargement annulable et la reprise Webtoon par onglet. Les parcours vérifient les modes paginés, le rendu des deux pages d’un PDF et la relance avec deux positions de lecture dans le même chapitre. [Résultats READ-001](../testing/TEST_RESULTS.md#personal-experience--moteur-de-lecture-read-001--11-décembre-2026)
- ORG-002 exécute dans l’orchestrateur les plans explicitement confirmés. Le journal permet la restauration après interruption et la mise à jour des références. Les copies intervolumes sont contrôlées par SHA-256 et les originaux restent disponibles pour l’annulation. Library Tools atteint quatre tâches validées sur quatre. [Clôture ORG-002](../testing/TEST_RESULTS.md#library-tools--clôture-org-002--11-décembre-2026)
- ORG-001 ajoute le plan de nommage dans l’entretien. Les trois interfaces prévisualisent les chemins et les références. La validation recalcule les permissions, les collisions et l’espace de destination. [Résultats ORG-001](../testing/TEST_RESULTS.md#library-tools--simulation-de-nommage-org-001--11-décembre-2026)
- LIB-002 compare une édition liée au catalogue MangaDex à la demande. Le détail affiche les taux par langue, les manques confirmés et les ruptures locales estimées. [Résultats LIB-002](../testing/TEST_RESULTS.md#library-tools--complétude-lib-002--11-décembre-2026)
- LIB-001 partage la numérotation entre le catalogue et le lecteur, regroupe les tomes et signale les ruptures et les doublons possibles. Les entrées de numéro partagé gardent leur accès dans le lecteur et leur référence dans la file. [Résultats LIB-001](../testing/TEST_RESULTS.md#library-tools--numérotation-et-doublons-lib-001--11-décembre-2026)
- NAT-004 embarque le module N-API et les notices verrouillées dans les paquets Windows et Debian, avec qualification du chargement et du repli. Native Core atteint six tâches validées sur six. [Résultats de phase 3](../testing/TEST_RESULTS.md#native-core--clôture-de-phase-3--11-décembre-2026)
- FMT-002 ajoute la lecture des EPUB fixes illustrés et qualifie AVIF et WebP. L’EPUB ajustable et le TIFF multipage sont reportés après étude. [ADR-010](../adr/ADR-010-epub-fixed-static.md)
- NAT-003 ajoute la vérification d’intégrité à la demande dans l’aperçu. Les mesures de catalogue et de SHA-256 sont consignées avec la parité. [Résultats de phase 3](../testing/TEST_RESULTS.md#native-core--clôture-de-phase-3--11-décembre-2026)
- FMT-001 ajoute le scan et la lecture de CBR/RAR, CB7/7z et ZIP. Les pages sont triées naturellement et les formats natifs contrôlent le budget des blocs solides. [Résultats FMT-001](../testing/TEST_RESULTS.md#native-core--formats-fmt-001--11-décembre-2026)
- NAT-002 déplace le catalogue et l’extraction à la demande dans le worker, donne la priorité à la lecture et raccorde l’annulation du lecteur à la file. Les pages sont écrites en flux dans le cache du profil et servies par référence. [Résultats NAT-002](../testing/TEST_RESULTS.md#native-core--worker-nat-002--11-décembre-2026)
- NAT-001 ajoute un catalogue CBZ Rust optionnel chargé par Node-API. Le lecteur utilise le contrat v1 et le repli Node. [Résultats NAT-001](../testing/TEST_RESULTS.md#native-core--premier-lot-nat-001--11-décembre-2026)
- DATA-001 à DATA-003 font du Core 3 le stockage canonique de l’état personnel et Sources, avec sauvegarde avant activation. DATA-004 distingue les emplacements dans l’index et reconstruit les termes OCR depuis les données durables.
- DATA-005 enregistre les observations de lecture par profil. PRO-001/002 ajoutent la gestion des profils et le redémarrage depuis les paramètres. [Procédure et portée](../migration/DATA_MIGRATION.md)

## 10 décembre 2026

- DATA-003 et PRO-001 activent la progression SQLite au démarrage et l’isolent par profil dans le Core commun. Les profils secondaires sélectionnés au lancement gardent leurs propres données, projections et sauvegardes. [Activation de la progression](../migration/DATA_MIGRATION.md#activation-dans-sawa)

- DATA-001 à DATA-003 ajoutent la capture et la restauration hors ligne, le schéma Core 2 sur copie et le premier import de progression dans le profil principal. Les écritures de Sawa utilisent le JSON pendant la qualification. [Migration des données](../migration/DATA_MIGRATION.md)

- La CI qualifie l’installation NSIS depuis le contenu du wrapper dans deux VM Windows hébergées distinctes. Les parcours utilisateur et machine vérifient le registre, les raccourcis et le démarrage du programme installé.
- Le wrapper sélectionne le compilateur NSIS à travers electron-builder. Le backend conserve les chemins contenant des espaces et l’assistant utilise le résultat du processus élevé. Le mode Electron affiche un échec si le backend échoue.
- La CI Windows et Ubuntu valide `85cde35`. Foundation atteint 13 tâches validées sur 13. [Exécution de clôture](https://github.com/sawahiroo/Sawa-manga-reader/actions/runs/48633982428)

## 9 décembre 2026

- Création de la branche locale `codex/sawa-architecture-migration` à partir de `12ae440`. Le merge distant `602ffa1` expose le même arbre.
- Création du suivi local, des ADR, de la cartographie de référence et des procédures de migration. La topologie des sources et les fichiers historiques d’audit restent consultables.
- SEC-001 actualise `fast-xml-parser` en 5.12.1. SEC-004 actualise Sharp en 0.35.6 et les binaires libvips associés. Les seuils de sécurité sont testés et les notices mises à jour.
- SEC-002 ajoute la garde de `electron/ipc/rendererBoundary.cjs`, active la sandbox de la fenêtre Sawa et restreint son document et ses navigations. La configuration dev par Vite est réservée au lancement depuis les sources. Les contrats et les 184 canaux existants restent accessibles à la fenêtre Sawa.
- ARC-001 introduit TypeScript 5.9.3 et deux configurations de vérification. La garde CJS utilise un premier contrat de types, sans étape de compilation requise au lancement.
- SEC-003 limite les métadonnées ComicInfo à 4 Mio sur disque et dans les chemins CBZ. Les documents plus grands sont ignorés, avec conservation du catalogue des pages.
- QA-001 applique les séparateurs Windows dans la branche Windows du watcher, conserve les noms des variantes historiques de couverture sous Linux et explicite le format de log NSIS dans son test.
- ARC-006 ajoute [validate.yml](../../.github/workflows/validate.yml), une matrice de tests, vérification des types et builds Windows/Linux. Le workflow de PR et de lancement manuel utilise des actions épinglées et désactive la publication.
- SEC-003 et ARC-003/004 extraient le protocole et les handlers médias. La politique contrôle les racines locales, les ressources du Coffre, les aperçus distants et la taille des lectures.
- SEC-004 met à niveau Electron 45.7.0, better-sqlite3 13.2.0, electron-builder 26.18.0, Vite 8.4.2 et Vitest 5.1.2. Le réordonnancement au clavier de la file fonctionne dans les trois interfaces.
- ARC-002 introduit un workspace pour l’assistant et le premier package partagé, `packages/contracts`, avec un verrouillage pnpm de qualification.
- ARC-005 extrait le modèle des espaces et onglets et réunit la définition des raccourcis du lecteur et des paramètres.
- JOB-001 borne l’exécution simultanée et distingue les tâches à relancer des annulations à préserver après redémarrage.
- SEC-005 active la sandbox de l’assistant, vérifie les canaux synchrones et regroupe le build trois étages dans un dossier de sortie isolable.

## Publication 6.0.0

Adoption du numéro public 6.0.0 pour la refonte validée. Les 64 tâches et les tests du candidat de développement 5.1.0 restent datés à leur campagne.
