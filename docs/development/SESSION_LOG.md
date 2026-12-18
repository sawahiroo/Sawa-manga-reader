# Journal des sessions

## 18 décembre 2026 · Clôture de TRK-001

Le retour OAuth MyAnimeList a déclenché une écriture de progression via la file Sawa sur une œuvre absente de la liste du compte. La relecture a confirmé un chapitre et le statut `plan_to_read`. L’entrée de test a été retirée et une dernière lecture a confirmé son absence. Le relais a fermé après le résultat `PASS`. Les deux canaris sont validés. [Preuve MyAnimeList](../testing/TRK_001_LIVE_QUALIFICATION.md#canari-myanimelist-du-18-décembre-2026)

## 17 décembre 2026 · Canari OAuth AniList

Le client temporaire autorisé permet de tester le retour OAuth, l’écriture de progression via le service et la file de Sawa et une relecture GraphQL indépendante. L’entrée privée de test est retirée et l’autorisation temporaire révoquée. MyAnimeList reste à qualifier. [Canari réel AniList](../testing/TRK_001_LIVE_QUALIFICATION.md#canari-anilist-du-17-décembre-2026)

## 16 et 17 décembre 2026 · Qualification finale de la phase 8

La revue des frontières a isolé une course entre retour OAuth, déconnexion et nouveau consentement. Les gardes côté main rattachent le retour à sa tentative après les opérations asynchrones. Les deux tests de régression empêchent la réactivation d'un consentement annulé et la confirmation concurrente d'un même retour. Les deux essais AniList se sont arrêtés au contrôle de présence humaine. MyAnimeList a aussi besoin d'une session interactive et d'un client de test. [TRK-001](../testing/TRK_001_LIVE_QUALIFICATION.md)

La distribution embarque les notices Rust, Suwayomi et Geist ainsi que celles des trois polices employées par l'assistant. La police d'usage personnel a été retirée des fichiers distribués. Le staging Debian a été repris sur un système de fichiers Linux pour obtenir les modes corrects des ressources. Le contenu a été relu après installation, les installateurs Windows portent le statut `NotSigned` et le manifeste local a été recalculé. [Qualification d'installation](../audit/INSTALLATION_QUALIFICATION.md)

La suite finale passe 576 tests Vitest, le typecheck et les neuf tests Rust. Les mesures et captures utilisent des données synthétiques. Le rapport regroupe les résultats, la portée des tests, les guides français et anglais et les choix de publication encore ouverts. [Résultats](../testing/TEST_RESULTS.md#qualification-finale-510--16-et-17-décembre-2026) · [Rapport](../audit/FINAL_RELEASE_READINESS.md)

La mesure à 5 000 œuvres aux pages identiques reproduit un gel après le démarrage. La pile capturée dans le processus principal confirme la construction des paires d'éditions dans `buildEditionSuggestions`. La boucle produisait toutes les paires avant la coupure de la liste à 256. Le worker calcule désormais au plus 512 candidats, avec assez de marge pour appliquer les décisions enregistrées lors de la fusion. Le test du worker compare leur ordre et exclut les éditions déjà groupées. Un correctif de mise en page de Classique remet les huit commandes de la barre d'outils en vue à 1 160 pixels CSS, confirmé depuis la fenêtre native avec le renderer reconstruit. Les trois paquets sont reconstruits pour les nouveaux essais. [Mesures et reproduction](../testing/FINAL_PERFORMANCE_QUALIFICATION.md)

Le rejeu sur 10 000 œuvres reproduit une autre attente dans `reconcilePersistedStateWithLibrary`, après des interactions réussies. Le nouveau rapprochement parcourt les index une fois et garde la règle de choix par type et fin de chemin unique. La fixture directe remappe 10 000 entrées partageant la même signature en 49 ms sur le poste Windows. Elle mesure le choix des correspondances, séparément des écritures de persistance. La campagne Electron relance explicitement le scan et le bootstrap. [Mesures du renderer](../testing/FINAL_PERFORMANCE_QUALIFICATION.md#interactions-dans-le-renderer)

Le candidat avec les deux correctifs repasse 578 tests Vitest, le typecheck, les quatre budgets Windows et 94 scénarios de la suite Electron. Le rejeu du catalogue de 10 000 œuvres termine le scan, la vérification des interactions, le rafraîchissement et la relance. Le paquet Debian final repasse le lancement depuis le menu Cinnamon, le confinement du renderer, la reprise des données et la désinstallation dans leurs environnements qualifiés. [Résultats et périmètre](../testing/TEST_RESULTS.md#qualification-finale-510--16-et-17-décembre-2026) · [Installations exactes](../audit/INSTALLATION_QUALIFICATION.md)

## 13 décembre 2026 · Stabilisation, phase 8

La qualification prépare Sawa 5.1.0 et applique aux trois interfaces la matrice établie sur 5.0.2. L’assistant prend sa version dans le manifeste partagé. Son backend NSIS rejoint le paquet standard pour les modules Connected et les dépendances natives de Sharp.

Le test de retour Core 2 a révélé que l’instantané était pris après le changement de schéma. L’activation ouvre la progression SQLite, capture et vérifie l’état avant la conversion, puis active l’import personnel. Une reprise avant conversion prend un instantané à jour. Vingt-neuf tests ciblés passent sous Windows. [Checkpoint de stabilisation](../audit/PHASE_8_CHECKPOINT.md)

La campagne Windows depuis les sources passe 94 scénarios et le second passage de performance valide ses quatre scénarios. Le paquet Debian 5.1.0 installé dans Cinnamon passe les essais de démarrage et d’archives. Une première simulation de mise à niveau partait d’une progression présente seulement en mémoire dans la fixture 5.0.2. La reprise inscrit la progression par le lecteur et la vérifie après fermeture avant la mise à niveau. Le test ORG-002 reçoit un repère de renommage avant un arrêt forcé externe et attend la projection des nouveaux identifiants dans le lecteur.

La reprise Debian confirme la conservation de la progression sur l’installation 5.1.0 puis sur la restauration dans 5.0.2, avec une empreinte de média identique. Le lancement direct depuis le menu Cinnamon confirme la sandbox renderer du candidat. La VM Windows vierge révèle un échec de chargement N-API malgré la présence de l’addon dans l’archive. Son runtime C++ MSVC dynamique est absent du système de test.

Le lien statique du runtime C permet à l’addon de charger les deux archives Unicode de qualification sur le système Windows vierge. Le premier passage Cinnamon de COL-002 observe ensuite un classement de trois titres côté service et un panneau bloqué sur « Chargement des suggestions… ». Le tableau de bord utilise désormais l’identité de l’espace, de l’onglet et du catalogue public. Le classement compatible reste affiché pendant le rafraîchissement lié aux révisions des données. Le test conserve le texte du panneau lorsqu’il échoue. Les trois paquets sont reconstruits avec la correction.

## 13 décembre 2026 · Vision, phase 7

Le panneau Vision commun remplace le prototype de guidage désactivé. Les corrections historiques sont lues en secours des nouvelles corrections par page. L’analyse peut être annulée et reste distincte de l’écriture de correction. La restauration utilise des variantes PNG temporaires et conserve les originaux.

Le premier parcours de relance a éprouvé le lecteur restauré alors que la fixture attendait le catalogue. Le scénario ferme maintenant le lecteur avant de relancer l’application, puis revient sur le même chapitre pour vérifier la correction. La qualification ONNX a aussi nécessité un chemin explicite vers le runtime indépendant pour le worker Electron. Les reprises passent sur CPU Windows et Mint et sur DirectML Windows. [Résultats Vision](../testing/TEST_RESULTS.md#vision--phase-7--13-décembre-2026)

## 12 décembre 2026 · Bibliothèque connectée, phase 6

Le centre Sources partage les parcours de connexion, suivi et mises à jour entre Horizon, Classique et Kavita. Le Core 3 porte les données par profil. Les contrats excluent les œuvres du coffre et les catégories masquées. La file de suivi relit les valeurs distantes avant une écriture et demande un choix lorsque le champ a changé des deux côtés.

Le premier import de qualification écrivait le chapitre puis restait au statut « running ». Son gestionnaire attendait un appel de l’orchestrateur qui attendait lui-même la fin du gestionnaire. L’import se termine désormais avant les tâches de scan et d’analyse mises en file. La reprise du scénario attend que le résultat soit publié dans le catalogue avant de vérifier les nouveautés.

Windows et Mint 22.3 sous Xvfb ont démarré puis arrêté le vrai moteur Suwayomi et importé un chapitre produit localement avec des réponses de source contrôlées. Les API AniList et MyAnimeList ont été remplacées par des réponses de test pendant la qualification Electron. Les canaris réels exigent des applications OAuth et des comptes autorisés. [Contrats et capacités](../architecture/CONNECTED_LIBRARY.md) · [Résultats](../testing/TEST_RESULTS.md#connected-library--phase-6--12-décembre-2026)

Le parcours Mint sur un vrai partage Samba a révélé un cache de scan qui masquait le retour d’une catégorie lorsque l’index des fichiers était identique. Le worker tient maintenant compte de la disponibilité du chemin. Le démontage, le scan avec la bibliothèque indisponible et le remontage ont préservé le favori et rendu les quatre pages de nouveau accessibles.

## 12 décembre 2026 · Tableau de bord des statistiques STAT-002

Horizon, Classique et Kavita consomment les agrégats STAT-001 pour les périodes glissantes, l’année civile en cours et les plages personnalisées. La comparaison porte sur la période précédente de même durée. Le calendrier affiche les journées du fuseau choisi et déplace le focus au clavier. Une période sans observations affiche des compteurs à zéro et désactive l’export.

Le CSV est écrit côté main après le sélecteur natif. Une fermeture de la vue, notamment lors du passage en incognito, annule un export en attente. L’annuel est disponible sous « Cette année ». La présentation scénarisée de type Wrapped est différée. [Résultats STAT-002](../testing/TEST_RESULTS.md#personal-experience--tableau-de-bord-et-export-stat-002--12-décembre-2026)

## 12 décembre 2026 · Sessions et agrégations STAT-001

La collecte du lecteur rattache les observations à l’espace, l’onglet et le chapitre actifs. Le chronomètre monotone mesure les intervalles entre positions distinctes avec une limite de 30 secondes. Les commandes locales maintiennent l’activité. Les pages produites par la lecture automatique cessent d’alimenter les statistiques après ce délai sans interaction. La perte de focus, le masquage de la fenêtre et le changement d’onglet coupent la continuité.

Le processus principal agrège la table SQLite du profil courant sur une plage de dates civiles. Il répartit les intervalles à minuit et partage le temps entre genres sans l’additionner plusieurs fois. Les contrôles utilisent les trois lecteurs, une horloge déterministe et d’anciennes observations v1. Le premier scénario de changement d’onglet utilisait le raccourci de bibliothèque. Le scénario corrigé utilise `Ctrl` et le numéro d’onglet du lecteur. [Résultats STAT-001](../testing/TEST_RESULTS.md#personal-experience--sessions-et-agrégations-stat-001--12-décembre-2026)

## 12 décembre 2026 · Suggestions de lecture COL-002

Le tableau de bord propose des œuvres locales à découvrir. Le classement rapproche les genres des favoris et ceux qui reviennent sur plusieurs chapitres ou jours de lecture active. La requête SQLite est bornée à 90 jours et au profil ouvert. Les résultats expliquent le genre qui les rapproche d’un favori ou des lectures régulières. Le processus principal exclut le coffre même déverrouillé et filtre les catégories masquées.

Le premier parcours Electron a révélé que le parseur ComicInfo conserve `Genre` dans le document brut. L’extraction lit maintenant ce champ, y compris dans les chapitres où le document contient uniquement le genre. La fixture utilise un onglet incognito restauré pour vérifier le masquage du bloc dans les trois interfaces. [Résultats COL-002](../testing/TEST_RESULTS.md#personal-experience--recommandations-col-002--12-décembre-2026)

## 12 décembre 2026 · Collections à règles COL-001

Les anciens identifiants de règle des collections intégrées sont à nouveau reconnus. Horizon, Classique et Kavita calculent les résultats sur les éditions physiques exposées au profil courant. La reprise utilise le dernier chapitre commencé ou le prochain non lu si le dernier est terminé. Les règles combinables incluent un seuil de progression locale, le délai d’inactivité et trois états de numérotation locale.

La première qualification a reproduit une collection qui gardait ses anciens résultats après modification dans Horizon et Classique. La projection des collections manuelles est maintenant stable pendant la mise à jour des résultats. Les scénarios quittent le lecteur avant de relancer Electron pour contrôler le même profil. Les anciennes collections `smart-custom-*` sont modifiables et supprimables. [Résultats COL-001](../testing/TEST_RESULTS.md#personal-experience--collections-à-règles-col-001--12-décembre-2026)

## 12 décembre 2026 · Accessibilité et assistance OCR READ-003

Le lecteur annonce la position et expose les noms et états de ses commandes. Les panneaux reçoivent le focus à l’ouverture. Échap ferme le panneau avant de quitter le lecteur. Le focus retourne à la commande ou à la vignette d’origine. Kavita expose désormais une commande native pour ouvrir chaque chapitre depuis sa fiche.

Le corpus français a révélé un appel WinRT OCR qui échouait avant reconnaissance. La résolution avec les types WinRT explicites restitue le texte et ses accents. Le panneau affiche le texte indexé en respectant le verrouillage du coffre et l’emplacement exact. L’ordre des bulles et le contraste faible restent insuffisants pour la lecture vocale. [Résultats READ-003](../testing/TEST_RESULTS.md#personal-experience--accessibilité-et-ocr-read-003--12-décembre-2026)

## 12 décembre 2026 · Lecture automatique et commandes READ-002

Le tourne-page paginé et le défilement Webtoon partagent la commande de lecture et pause. La vitesse paginée s’exprime en secondes par cadre et celle du Webtoon en pixels par seconde. L’activation est propre à l’onglet en cours. Les contrôles et les touches de navigation du lecteur passent par les mêmes commandes pour Horizon, Classique et Kavita.

La première qualification Windows a vu le contrôleur Xbox 360 virtuel dans le système et une liste vide dans Electron. La fixture utilise une DualShock 4 virtuelle connectée à ViGEm. La première campagne Ubuntu a également reproduit une transition intermittente avant l’aperçu dans un scénario historique. Le scénario active désormais au clavier la carte précise avant de vérifier la reprise. [Résultats READ-002](../testing/TEST_RESULTS.md#personal-experience--lecture-automatique-et-commandes-read-002--12-décembre-2026)

## 11 décembre 2026 · Phase 5 et moteur de lecture READ-001

Horizon, Classique et Kavita consomment les mêmes règles de navigation, de disposition et de progression. Le chargement du chapitre et le préchargement d’archives utilisent la même gestion de l’annulation. Le rendu PDF continue par le composant média et les écritures de progression par le Core SQLite.

La première qualification a reproduit une reprise Webtoon trop tôt après le démarrage de Horizon. Le moteur attend la stabilisation de la mise en page autour de l’ancre avant d’enregistrer la position restaurée. Un scénario sur deux onglets du même chapitre a également révélé que la sauvegarde différée de Kavita pouvait viser l’espace initial au lieu de l’espace restauré. Chaque écriture porte désormais l’identifiant de l’espace et de l’onglet concernés. [Résultats READ-001](../testing/TEST_RESULTS.md#personal-experience--moteur-de-lecture-read-001--11-décembre-2026)

## 11 décembre 2026 · Clôture de Library Tools et ORG-002

L’orchestrateur exécute le plan après confirmation et simulation côté main. Le service inscrit chaque intention avant le renommage natif sans écrasement. Une coupure avant commit restaure les chemins. Une coupure après le point de commit termine la mise à jour des références. Les copies intervolumes vérifient l’arborescence et tous les fichiers réguliers par SHA-256. Les originaux sont conservés dans `.sawa-organisateur` sur le volume source pour une annulation ultérieure.

Le parcours Electron contrôle les favoris, la progression et les onglets du lecteur avant le déplacement, après redémarrage et après annulation. Les tests SQLite contrôlent un autre profil. Une première régression Windows a reproduit la disparition d’un résultat LIB-002 lorsque le lien Sources était enrichi en arrière-plan. Le panneau compare désormais l’identité de la source réellement consultée. [Résultats ORG-002](../testing/TEST_RESULTS.md#library-tools--clôture-org-002--11-décembre-2026)

## 11 décembre 2026 · Simulation de nommage ORG-001

Le panneau d’entretien propose le dossier de série ou son lot de chapitres avec un modèle modifiable. Il garde les extensions et prévoit le renommage des fichiers ComicInfo associés. La comparaison des noms couvre la casse et les équivalences Unicode. Les identifiants proposés sont calculés avec les règles du scanner. Le contrôle de capacité compare la taille logique d’une copie intervolume à l’espace disponible.

Le contrôle des droits ouvre des handles existants sous Windows et vérifie l’accès aux répertoires parents sous Linux. Sur les fixtures, une destination avec refus NTFS ou mode 0555 produit un blocage. Une destination devenue occupée entre deux vérifications rend la validation obsolète. La campagne compare l’arborescence, les dates de modification et les empreintes des témoins. Les premiers essais ont corrigé les sélecteurs de navigation et l’association des libellés des champs. [Résultats ORG-001](../testing/TEST_RESULTS.md#library-tools--simulation-de-nommage-org-001--11-décembre-2026)

## 11 décembre 2026 · Complétude par édition et langue LIB-002

Le panneau de complétude compare à la demande les chapitres numérotés d’une édition liée à MangaDex. Le connecteur contrôle les pages du catalogue et le domaine compare chaque langue. Quand un numéro confirmé recouvre une rupture locale, il est affiché dans les manques confirmés. La perte du catalogue ou une contradiction rétablit l’estimation locale pour le périmètre concerné. Les chapitres dont la langue ou l’emplacement laissent un doute limitent le calcul du taux.

La réconciliation des liens distingue les emplacements physiques qui partagent une empreinte de contenu. L’IPC résout l’identifiant exact dans la bibliothèque publique. Le premier essai Electron affichait la source désactivée car la fixture activait l’extension avant son installation. Le scénario installe désormais l’extension intégrée par l’IPC prévu et utilise des réponses HTTP contrôlées dans le processus principal. [Résultats LIB-002](../testing/TEST_RESULTS.md#library-tools--complétude-lib-002--11-décembre-2026)

## 11 décembre 2026 · Phase 4 et numérotation LIB-001

Le scanner reconnaît les chapitres placés dans des dossiers de tome explicites. Le domaine ordonne les numéros avec virgule ou point, prologues et spéciaux. Une édition locale est analysée séparément pour chaque tome et langue. Des chapitres qui partagent le même numéro et la même partie sont signalés comme doublons possibles. Les trous entre deux chapitres entiers reconnus sont affichés comme ruptures locales.

La fixture de scan vérifie l’actualisation de ComicInfo et la reprise d’un instantané historique. Un numéro dans le fichier ComicInfo commun au tome ne remplace pas le numéro de chaque chapitre. Les scénarios Electron ouvrent les chapitres de numéro et d’empreinte identiques par leur emplacement dans Horizon, Classique et Kavita. Le scénario valide aussi l’ajout de la bonne entrée dans la file, la navigation et l’onglet Spéciaux de Kavita. [Résultats LIB-001](../testing/TEST_RESULTS.md#library-tools--numérotation-et-doublons-lib-001--11-décembre-2026)

## 11 décembre 2026 · Clôture de Native Core

L’EPUB illustré à mise en page fixe suit le `spine` et compose des pages PNG à partir de ressources bornées. Les tests contrôlent la position et la couleur d’une illustration, le repère du `viewBox`, la navigation, la lecture AVIF/WebP et le diagnostic d’un EPUB ajustable. L’essai Windows identifie deux images dans un TIFF et une seule entrée dans le lecteur, avec échec du décodage Chromium. [Décision de format](../adr/ADR-010-epub-fixed-static.md)

Le bouton de vérification contrôle les données de l’archive dans le worker de fond. La fixture ZIP altérée retourne un diagnostic d’intégrité. Le corpus de catalogues contient 12, 120 et 800 noms Unicode. Les descripteurs ont la même pagination sur les deux moteurs, avec des p95 variables. Les SHA-256 concordent avec `certutil` et le scénario de déplacement conserve l’identité et la progression.

Le wrapper de production Windows a été construit et son assistant a été lancé. Les lectures du paquet Windows installé ont utilisé une identité NSIS de qualification distincte. Le paquet Debian a été installé dans le conteneur Mint 22.3 et testé sous Xvfb. Le module et les licences ont été vérifiés à leur emplacement installé. Le retrait temporaire du module a démontré le repli sur le paquet Mint. [Résultats et artefacts](../testing/TEST_RESULTS.md#native-core--clôture-de-phase-3--11-décembre-2026)

## 11 décembre 2026 · Formats d’archives FMT-001

Le scanner reconnaît les cinq extensions. Le ZIP réutilise le moteur CBZ et continue à lire ComicInfo. Les catalogues et l’extraction de RAR et 7z utilisent `rar-reader` et `sevenz-rust2` dans le module Rust compilé localement. Le scan d’import appelle le catalogue natif dans son worker, puis le lecteur demande seulement la page à afficher.

Les contrôles ont vérifié le tri de `2 é.png` devant `10 é.png`, des noms et chemins Unicode, les refus de pages de 97 Mio et le budget d’un bloc solide 7z. Le lecteur explique le refus des archives chiffrées, des pages hors budget et l’absence du module natif. Le prochain lot est FMT-002. [Résultats](../testing/TEST_RESULTS.md#native-core--formats-fmt-001--11-décembre-2026)

La campagne Ubuntu a retrouvé le délai intermittent du scénario Webtoon à deux onglets sur des chapitres en dossiers. Les trois reprises isolées passent. Les parcours ciblés archives et Webtoon passent sous Windows.

## 11 décembre 2026 · Worker d’archives NAT-002

La lecture CBZ utilise le transport des workers d’I/O. Le catalogue utilise le moteur sélectionné et renvoie des descripteurs. Une extraction écrit une seule entrée en flux dans un fichier temporaire avant son renommage dans le cache du profil actif. Les exports demeurent des tâches durables de l’orchestrateur.

La file privilégie les pages visibles sur les miniatures, le préchargement et l’OCR. Une annulation retire le travail en attente ou arrête le traitement et attend la libération de la place. Rust vérifie le signal pendant le parcours du répertoire d’archive. La fixture de 92 Mio avec annulation pendant l’écriture a confirmé que le cache reste vide et que le worker quitte. [Résultats](../testing/TEST_RESULTS.md#native-core--worker-nat-002--11-décembre-2026)

La première campagne Ubuntu a reproduit un délai dépassé avant l’aperçu du deuxième onglet Webtoon. Le préchargement auprès du cache du lecteur et les requêtes annulables déclenchées par celui-ci ont été limités au CBZ. Le scénario Webtoon passe après cette correction.

## 11 décembre 2026 · Démarrage de Native Core

NAT-001 ajoute le workspace Cargo, un catalogue CBZ indépendant d’Electron et un binding Node-API asynchrone. La façade versionnée partage les règles de sélection et de tri avec le moteur Node. Le point d’entrée du lecteur contrôle l’autorisation avant l’appel et à la réception des descripteurs.

Le module facultatif compile et charge sous Node et Electron depuis les sources sous Windows x64 et Ubuntu 24.04 x64. Les deux moteurs affichent la même page du CBZ synthétique. Le test Windows avec le binaire absent vérifie le repli. La tâche suivante est NAT-002 pour le worker, ses limites et l’annulation. [Résultats](../testing/TEST_RESULTS.md#native-core--premier-lot-nat-001--11-décembre-2026)

## 11 décembre 2026 · Clôture de Data & Profiles

Le Core 3 active la migration des états personnels, de l’organisation, des métadonnées, des identités et des données Sources après sauvegarde. La progression et les observations de lecture utilisent une transaction commune. Les fixtures historiques et un Core 2 en activité vérifient les données reprises.

La campagne de qualification a reproduit une collision de clés FTS entre chapitres de contenu identique dans des emplacements distincts. L’écriture du catalogue et de l’index étant transactionnelle, la collision faisait perdre l’instantané requis lors d’un déplacement de dossier. L’index utilise désormais les références d’emplacement et le démarrage reconstruit un instantané manquant. Les tests de déplacement et de reprise des onglets ont été rejoués.

Les paramètres ont servi à créer, renommer et retirer un profil. Le changement est refusé avec une tâche active. Un essai complémentaire a observé le vrai redémarrage Electron dans le profil cible et six œuvres provenant du même dossier physique. Le coffre Windows a été déverrouillé dans une copie restaurée. Voir les [preuves de clôture](../testing/TEST_RESULTS.md#data--profiles--clôture-windows-et-ubuntu--11-décembre-2026).

## 10 décembre 2026 · Bascule de la progression et deux profils

L’ouverture de Sawa prépare la sauvegarde, importe la progression et active le dépôt SQLite. La récupération reprend une activation interrompue depuis la copie vérifiée. Le nouvel état de progression est publié après la transaction SQLite. Les lecteurs, les détails du catalogue et les remappages d’identifiants utilisent cet état pour le profil courant.

Le scénario Electron ouvre deux profils sur la même bibliothèque synthétique. Le même chapitre possède deux lignes distinctes dans le Core, avec les pages internes 1 et 3. La restauration du profil invité conserve sa progression, son ancre et sa collection. La remise à zéro dans ce profil conserve les données du principal. L’API de restauration refuse le chemin de sauvegarde d’un autre profil. Les parcours existants confirment les ancres, la lecture continue et le déplacement de dossiers sous Horizon, Classique et Kavita.

Le test statique de restauration attendait l’ancien appel direct et a été ajusté à l’appel qui valide la portée active. Les suites Windows, les budgets de performance et les limites sont enregistrés dans [TEST_RESULTS](../testing/TEST_RESULTS.md).

## 10 décembre 2026 · Démarrage de Data & Profiles

Reprise locale sur `codex/sawa-architecture-migration` à partir de `9350709`. Création du premier dépôt de progression par profil dans le Core 2 et préparation explicite sur une copie restaurée. L’import conserve les références hors catalogue et les ancres. La clé de profil et les invariants de pages sont vérifiés dans la base.

La capture hors ligne vérifie les empreintes des fichiers et exporte les bases par l’API SQLite. Les copies finales utilisent un journal autonome sans dépendre des fichiers WAL de la source. Les fixtures vierge, V1, V2 et V7 passent, y compris le rejeu, la transaction interrompue et les sauvegardes altérées. Le candidat Core 2 et la copie de retour Core 1 démarrent sous Electron sur la même bibliothèque synthétique. Le premier contrôle comparait le nombre visible au nombre total de la fixture. La reprise compare les identifiants visibles à ceux relevés au démarrage du profil de référence.

Le coffre lié au magasin système, la bascule des lectures et écritures et le cloisonnement de deux profils au niveau de l’application restent ouverts. [Résultats](../testing/TEST_RESULTS.md) [Registre](../roadmap/TASK_REGISTRY.md)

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

## Publication 6.0.0

Le propriétaire a retenu la version publique 6.0.0. Les manifestes, les deux README et les notes bilingues ont été préparés. Les captures déjà qualifiées portent leur légende historique.
