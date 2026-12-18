# Avancement

Dernière mise à jour le 18 décembre 2026. La qualification finale de Sawa 5.1.0 porte sur la branche `codex/sawa-architecture-migration` au-dessus de `64623dfe` et la référence 5.0.2 à `12ae440`. Le gel sur 5 000 œuvres au contenu identique et le rognage de Classique à sa largeur minimale ont été corrigés. Les installateurs reconstruits et les résultats des campagnes sont rassemblés dans le rapport de clôture. [Rapport de qualification](../audit/FINAL_RELEASE_READINESS.md)

Le [registre](TASK_REGISTRY.md) recense **64 tâches validées sur 64**. TRK-001 est clôturée après les canaris de progression AniList et MyAnimeList. Vision vérifie les corrections manuelles, les variantes non destructives et le runtime ONNX sur deux plateformes, avec DirectML qualifié sous Windows. Le nouvel essai du pipeline Node sur 112 planches confirme la conservation des originaux et mesure les limites du corpus. [Résultats Vision](../testing/TEST_RESULTS.md#vision--phase-7--13-décembre-2026) · [Corpus Vision](../testing/VISION_CORPUS.md)

Connected Library compte sept lots validés sur sept. Les deux canaris confirment la connexion OAuth, l’écriture de progression via la file Sawa et la relecture distante. [Canaris réels](../testing/TRK_001_LIVE_QUALIFICATION.md#canari-myanimelist-du-18-décembre-2026)

STAT-002 présente le calendrier, les tendances et l’export CSV du profil dans les trois interfaces. Les parcours vérifient les périodes vides, le fuseau, le fichier réellement écrit et le cloisonnement du coffre et de l’incognito. [Résultats STAT-002](../testing/TEST_RESULTS.md#personal-experience--tableau-de-bord-et-export-stat-002--12-décembre-2026)

STAT-001 isole le temps de lecture actif par onglet et assemble les sessions, les positions observées et les genres par profil et période civile. Les scénarios contrôlent le focus, le coffre et l’incognito. [Résultats STAT-001](../testing/TEST_RESULTS.md#personal-experience--sessions-et-agrégations-stat-001--12-décembre-2026)

COL-002 propose des lectures à découvrir avec une explication par genre. Deux profils partageant le même catalogue obtiennent des suggestions distinctes selon leurs favoris et leurs lectures actives. Les œuvres du coffre sont exclues du calcul. [Résultats COL-002](../testing/TEST_RESULTS.md#personal-experience--recommandations-col-002--12-décembre-2026)

COL-001 couvre la reprise, la progression proche de la fin, l’inactivité et les ruptures locales. Deux profils partageant les mêmes fichiers obtiennent des collections de lecture distinctes dans Horizon, Classique et Kavita. [Résultats COL-001](../testing/TEST_RESULTS.md#personal-experience--collections-à-règles-col-001--12-décembre-2026)

READ-003 vérifie le clavier, les libellés, le contraste et le mouvement réduit dans les trois lecteurs. Le panneau Texte OCR expose la transcription indexée de la page en cours. Les essais de lecture des bulles et de reconnaissance locale motivent le report des fonctions vocales. [Résultats READ-003](../testing/TEST_RESULTS.md#personal-experience--accessibilité-et-ocr-read-003--12-décembre-2026)

READ-002 ajoute le tourne-page et le défilement Webtoon à vitesse réglable dans les trois interfaces. La pause protège la position lors d’un changement d’onglet. Les commandes communes ont été qualifiées au clavier et avec une manette DualShock 4 virtuelle via le pilote Windows. [Résultats READ-002](../testing/TEST_RESULTS.md#personal-experience--lecture-automatique-et-commandes-read-002--12-décembre-2026)

READ-001 met en commun la navigation, la disposition, le chargement, le défilement et la progression. Les trois interfaces reprennent une position Webtoon propre à chaque onglet, même pour deux lectures du même chapitre. Le rendu paginé et PDF est vérifié sous Windows et Ubuntu. [Résultats READ-001](../testing/TEST_RESULTS.md#personal-experience--moteur-de-lecture-read-001--11-décembre-2026)

LIB-001 met en commun le tri du catalogue et du lecteur, regroupe les volumes et indique les ruptures et les doublons possibles. LIB-002 compare à la demande une édition liée à MangaDex, avec un résultat par langue et des ruptures locales distinctes des chapitres manquants confirmés. [Résultats LIB-001](../testing/TEST_RESULTS.md#library-tools--numérotation-et-doublons-lib-001--11-décembre-2026) [Résultats LIB-002](../testing/TEST_RESULTS.md#library-tools--complétude-lib-002--11-décembre-2026)

ORG-001 prépare le renommage des chapitres ou la nouvelle destination d’une série. ORG-002 exécute un plan revérifié, remappe les références et reprend les opérations interrompues à partir du journal. Les transferts intervolumes qualifiés laissent les originaux dans le dossier de récupération. [Résultats ORG-001](../testing/TEST_RESULTS.md#library-tools--simulation-de-nommage-org-001--11-décembre-2026) [Résultats ORG-002](../testing/TEST_RESULTS.md#library-tools--clôture-org-002--11-décembre-2026)

Le worker prend en charge CBZ, ZIP, CBR/RAR, CB7/7z et les EPUB fixes illustrés. La vérification d’intégrité s’exécute à la demande. Les installations Windows de qualification et le paquet Debian installé sous Mint 22.3 contiennent le module et les notices Rust. [Clôture Native Core](../testing/TEST_RESULTS.md#native-core--clôture-de-phase-3--11-décembre-2026)

Le premier lot Data & Profiles prépare le Core 2 sur copie, restaure les données de profil et importe la progression dans le profil principal. Windows démarre sur la copie préparée et sur le retour Core 1 avec le catalogue attendu. [Procédure et périmètre](../migration/DATA_MIGRATION.md)

Le deuxième lot active la progression SQLite au démarrage et lie la lecture et les écritures au profil sélectionné. Deux profils Electron utilisent le même chapitre physique avec des progressions indépendantes. [Procédure d’activation](../migration/DATA_MIGRATION.md#activation-dans-sawa)

Le lot de clôture installe le Core 3, ajoute la collecte de lecture et la gestion dans les paramètres. Les sauvegardes restaurent le coffre sous Windows et Ubuntu. La reconstruction préserve les tâches et le texte OCR. [Résultats de la phase 2](../testing/TEST_RESULTS.md#data--profiles--clôture-windows-et-ubuntu--11-décembre-2026)

La CI de clôture Foundation passe 418 tests par job sous Windows et Ubuntu 24.04. Les campagnes locales Foundation ont passé 36 scénarios Playwright Windows et 13 scénarios sur les binaires Windows. Sous Linux Mint 22.3 avec Xvfb, le paquet npm passe 12 scénarios et le paquet pnpm en passe 4. Les campagnes suivantes ont exercé le paquet Debian depuis Cinnamon. [Résultats de vérification](../testing/TEST_RESULTS.md) · [Installations](../audit/INSTALLATION_QUALIFICATION.md)

Les parcours historiques et les fonctionnalités nouvelles sont détaillés dans le [registre fonctionnel](FEATURE_REGISTRY.md). Le [plan de migration](../migration/MIGRATION_PLAN.md) décrit les critères d’activation par domaine.

Les risques restants concernent la disponibilité des services OAuth, les avis de l'outillage et les limites de plateforme consignées. [Risques](RISKS.md) · [Prochaines étapes](NEXT_STEPS.md)
