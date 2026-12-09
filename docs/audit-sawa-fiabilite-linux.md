# Audit Sawa — fiabilité, performances et Linux

Référence du 7 décembre 2026. La branche `codex/sawa-performance-stability` part du commit `d6dfc65` avec des modifications locales préexistantes, dont la version de travail 5.0.2. Les essais Windows utilisent des profils Playwright isolés. Les mesures de performance ont utilisé les mêmes données synthétiques avant et après.

## Audit fonctionnel et visuel

| Parcours | Vérifications réalisées |
| --- | --- |
| Accueil, bibliothèque, favoris et récents | Navigation dans Horizon, Classique et Kavita. Tests d’ouverture, de défilement, de recherche, de sélection et d’onglets. |
| Fiches, chapitres, aperçus et lecteur | Tests des fiches, des couvertures, des éditions, du chapitre exact et de la reprise du défilement après relance. |
| File d’attente | Ajout depuis le menu d’un chapitre, ouverture du tiroir, réorganisation au clavier, conservation après relance, épinglage, retrait et ouverture dans les trois interfaces. Captures vérifiées à 1 000 × 650 dans `test-results/sawa-surface-audit/`. |
| Lecture continue | Passage à la fin en page simple dans Horizon, double page dans Classique et Webtoon dans Kavita. Vérification de la progression enregistrée et du passage manuel avec le réglage désactivé. |
| Collections, Coffre et Atelier | Navigation dans les trois interfaces. Vérification des collections persistantes, du verrouillage et du déverrouillage du Coffre, de la recherche privée et de l’Atelier avec 500 œuvres via les scénarios existants. |
| Import, scan, déplacement et maintenance | Navigation vers la maintenance, tests de scan, de corbeille et de récupération d’identité. Le scénario de déplacement a échoué de façon intermittente sur la référence Windows, puis a réussi dans la suite complète après restriction de l’analyse aux changements pertinents. |
| Sources et paramètres | Navigation, installation de l’addon et accès au réglage de lecture continue. L’écran Sources de Kavita utilise désormais le parcours de recherche et d’import commun à Sawa. Le connecteur MangaDex a retourné deux résultats et chargé la liste de 17 chapitres d’un résultat sous WSL. Une réponse de test a aussi permis d’importer un chapitre complet et d’en décoder la page. |
| Sauvegarde et migration | Tests de sauvegarde, de restauration et de migration de données. Le paquet extrait sous Linux a migré un profil historique de test et importé une bibliothèque depuis un profil vierge. |

La file d’attente réutilise le même tiroir et le même ordre dans les trois interfaces. Un réordonnancement conserve les entrées que le profil courant ne peut pas afficher. Le lecteur attend que la dernière image ou page PDF soit prête avant d’enchaîner. Kavita dispose aussi d’une aide de lecture et interprète les raccourcis enregistrés sous forme de listes de touches.

La première suite complète sur Mint a reproduit un chevauchement dans Horizon. Le menu de tri recouvrait le bouton Favori de la sélection multiple dans la bibliothèque et dans le Coffre. L’en-tête et la barre d’actions conservent désormais l’espace requis par leurs commandes à faible hauteur de fenêtre.

Sous WSL, la prise de focus d’un chapitre pouvait entraîner un défilement dans la fiche juste après le clic droit. Le menu suit désormais les gestes de défilement de l’utilisateur hors du menu. Un défilement déclenché par le focus laisse la commande d’ajout à la file disponible.

## Mesures de performance

Mesures Windows sur un Intel Core i9-14900. Le p95 indique la valeur sous laquelle se situent 95 % des observations de l’échantillon. Les tests de démarrage effectuent cinq essais à froid et cinq à chaud. Rien n’est extrapolé à partir de ces mesures vers Linux.

| Indicateur | Avant | Après |
| --- | ---: | ---: |
| Démarrage à froid au p95 | 2 020 ms | 2 100 ms |
| Démarrage à chaud au p95 | 1 732 ms | 1 636 ms |
| Suggestions de recherche au p95 | 18 ms | 17 ms |
| Entrée en sélection au p95 | 60 ms | 40 ms |
| Entrée en sélection dans un Coffre de 500 œuvres au p95 | 33 ms | 32 ms |
| Rectangles mesurés au p95 sur un Webtoon de 300 pages | 600 | 22 |
| Temps passé à lire les rectangles au p95 sur ce Webtoon | 2,0 ms | 0,2 ms |

Le test Webtoon a répété 24 déplacements de la même distance. Il mesure le calcul de position du lecteur, pas la cadence d’affichage complète. Le rapprochement de 500 imports web était mesuré à 1 200,6 ms en suite et dépassait la limite de 1 000 ms. Après indexation des liens, le test complet de rapprochement, qui comprend deux passages et les écritures, passe sous cette limite dans les suites Windows.

Une relance concurrente avec les essais Linux a mesuré 28 ms pour les suggestions, 93 ms pour l’entrée en sélection et 59 ms pour le Coffre. Les trois mesures d’interaction respectaient leurs budgets. Le test de démarrage a expiré pendant les cycles de lancement et de fermeture du banc de test. Les valeurs du tableau proviennent de la série comparative complète.

Le 9 décembre, les quatre tests de performance ont passé leurs budgets avec les données synthétiques. Le p95 a été de 1 099 ms à froid, 947 ms à chaud, 12 ms pour la recherche, 41 ms pour la sélection et 53 ms pour la sélection dans le Coffre. Les variations entre les exécutions restent visibles dans les journaux. [Dernières mesures](../test-results/sawa-mint-qa/windows-release-perf.log)

L’ouverture de l’Atelier de 500 œuvres dépassait le seuil de 1 000 ms dans la VM lorsque le test mesurait aussi les échanges avec Playwright. Le test mesure désormais du clic au rendu de la liste dans le processus d’affichage. Il a mesuré 195 ms sur Mint et a confirmé le défilement, la sélection et la validation dans l’Atelier.

## Paquet Linux

La cible `dist:linux` produit un paquet `.deb` amd64. La construction a été effectuée sous Ubuntu 26.04.1 dans WSL2. Les essais WSL ont confirmé le démarrage, la migration d’un profil, l’import local, l’installation de l’addon, l’indexation d’une image par Tesseract en français et un serveur Suwayomi 2.4.2373 en état de marche avec Java 21. Les 25 tests ciblés sur les chemins, la relocalisation, la lecture et les sources ont réussi sous WSL.

Le `.deb` a été installé avec APT sur une VM démarrée en session live Linux Mint 22.3, Cinnamon 6.6.4. L’image officielle a été vérifiée par signature et SHA-256. Les deux tests de l’exécutable installé ont réussi, y compris l’import dans un profil vierge, le décodage d’une page, l’installation de l’addon Sources et la migration d’un profil historique isolé. Les sept tests dédiés à la file d’attente et à la lecture ont réussi sur les trois interfaces. Tesseract 5.3.4 a indexé une image de test en français. Suwayomi 2.4.2373 a démarré depuis Sawa et son écran a été ouvert dans Kavita. [Journal Mint](../test-results/sawa-mint-qa/mint-22.3-cinnamon.log)

Une deuxième installation a vérifié la distinction des dossiers différant seulement par la casse, la lecture CBZ, le rendu d’une page PDF et la restauration de la progression depuis une sauvegarde créée sur Mint. La corbeille du bureau a refusé un déplacement dans le volume de la session live. Sawa a utilisé `.sawa-corbeille` sur le volume de la bibliothèque, conservé le dossier et son manifeste de restauration, puis ouvert la corbeille dans Nemo. [Capture de la récupération](../test-results/sawa-mint-qa/mint-22.3-cinnamon.png)

La suite Mint complète a passé 28 scénarios au premier essai. Les reprises ont confirmé la reprise du défilement, l’accès à l’action Favori du Coffre et l’annulation de la sélection dans Horizon et Kavita. L’Atelier de 500 œuvres, l’enchaînement Webtoon et un chapitre d’une seule page suivi du dernier chapitre font partie des cinq scénarios passés lors de la dernière reprise ciblée. [Journal des reprises](../test-results/sawa-mint-qa/mint-22.3-cinnamon-matrix.log)

| Fonction de référence | Résultat sur Mint Cinnamon |
| --- | --- |
| Démarrage, navigation et recherche | Paquet installé avec APT et profil vierge. Horizon, Classique et Kavita utilisées, avec tests de navigation, de recherche accentuée, de filtres et d’historique incognito. |
| Fiches, éditions, aperçus et collections | Ouverture des fiches, changement d’édition, copie et recadrage des couvertures, apparences de collection et conservation des réglages d’aperçu à la relance. |
| Lecture et restauration | Pages issues de dossiers, CBZ et PDF. Reprise de la page, positions Webtoon indépendantes par onglet et restauration de progression depuis une sauvegarde Mint. |
| Import local, scan et relocalisation | Import depuis un profil vierge. Deux noms qui diffèrent par la casse restent distincts. Un dossier déplacé conserve l’identité de sa catégorie et les favoris associés. |
| Corbeille et récupération | Déplacement vérifié via la corbeille de Sawa avec manifeste, conservation du dossier voisin et ouverture de la corbeille dans Nemo. |
| OCR et Suwayomi | Tesseract avec le français et lancement de Suwayomi avec Java 21. Recherche et chapitres MangaDex vérifiés sous WSL avec le même paquet de test. |

Sur le paquet final, le test d’import a reçu une réponse de catalogue contrôlée. Sawa a créé l’œuvre dans la catégorie de destination, relu le chapitre depuis la bibliothèque et décodé la page téléchargée. Le parcours a réussi sur Mint et sous WSL.

L’installation du paquet du 7 décembre a passé neuf des dix scénarios au premier essai, dont la file d’attente dans les trois interfaces. Le test Webtoon a ensuite réussi après avoir attendu le rendu de l’aide avant d’envoyer Échap. Sous WSL, les trois tests de la file d’attente ont réussi et le menu est resté ouvert après le défilement déclenché par le focus. [Essais Mint du 7 décembre](../test-results/sawa-mint-qa/mint-final-package.log) · [File d’attente sous WSL](../test-results/sawa-mint-qa/wsl-queue-release.log)

- Paquet de test Mint dans `release/sawa-linux-qa/Sawa-5.0.2-amd64.deb`. SHA-256 `13e8e3fe557f4087a3906129a4263c59ba00f5780b378114191884f58f9f26b6`. Le paquet de test utilise la compression gzip.
- Installateur Windows construit dans `release/sawa-windows-release/Sawa-Setup-5.0.2.exe`. SHA-256 `a657ecc7ec1a39337e91075887e0a5afb5a02607d0e1af2814423a5ce9fd9c09`. Les 405 tests Vitest et les six scénarios ciblés sur l’exécutable final sont passés. L’assistant NSIS n’a pas été exécuté sur le poste de travail. [Essais du paquet Windows final](../test-results/sawa-mint-qa/windows-release-package.log)

La suite Windows exécutée sur un paquet intermédiaire a compté 30 réussites et trois dépassements du délai à la fermeture pilotée par Playwright. Les traces situent ces trois délais dans `application.close()`. Une fermeture par la fenêtre a terminé avec un code de sortie 0 sur un profil vierge puis sur un profil contenant une bibliothèque synthétique. Les scénarios concernés ont réussi aux reprises. [Démarrage et import](../test-results/sawa-mint-qa/windows-latest-smoke.log) · [Aperçus et changement d’interface](../test-results/sawa-mint-qa/windows-latest-targeted.log)

La suite Windows du 9 décembre a passé 33 scénarios et a reproduit la disparition des cartes du Coffre en mode sélection à 1 160 × 720. La hauteur du panneau descendait à 389 pixels et son en-tête mesurait 446 pixels. La grille affiche désormais la première rangée lorsque l’en-tête occupe toute la zone visible au moment d’activer la sélection. [Suite Windows](../test-results/sawa-mint-qa/windows-release-full.log) · [Vérification de la correction](../test-results/sawa-mint-qa/windows-vault-fixed.log)

## Catalogues communautaires

Le 9 décembre 2026, la synchronisation du catalogue JSON de Keiyoushi a chargé deux entrées de remplacement. L’API des dépôts de Suwayomi 2.4.2373 lit son catalogue `index.pb` et a renvoyé 1 726 extensions. Sawa utilise cette API pour les dépôts `index.pb` approuvés et conserve le parcours JSON pour les anciens formats. Le gestionnaire affiche les erreurs de synchronisation. [Dépôt Keiyoushi](https://github.com/keiyoushi/extensions#usage) · [Version Suwayomi testée](https://github.com/Suwayomi/Suwayomi-Server/releases/tag/v2.4.2373)

Le scénario Pepper&Carrot a installé l’extension, trouvé 39 chapitres, importé un chapitre de six pages et décodé une page depuis la bibliothèque locale. Il a aussi retiré le dépôt via Sawa. Le scénario a réussi sous WSL, sur l’exécutable Windows empaqueté avec Java 25 et sur le `.deb` final installé dans une session live de Linux Mint 22.3 Cinnamon avec Java 21. Le test utilise une œuvre sous licence libre. [Journal WSL](../test-results/sawa-mint-qa/wsl-community-import.log) · [Journal Windows](../test-results/sawa-mint-qa/windows-community-import.log) · [Journal Mint](../test-results/sawa-mint-qa/mint-final-import.log) · [Licence de Pepper&Carrot](https://www.peppercarrot.com/en/about/index.html)

La VM de 4 Gio a cessé de répondre pendant la deuxième exécution de l’import, après les trois scénarios réussis sur le paquet final. L’import complet a réussi après un démarrage neuf de Mint avec 6 Gio et le même paquet. [Premiers essais Mint du 9 décembre](../test-results/sawa-mint-qa/mint-community.log)

Chaque extension dépend de son service distant. Les essais de lecture et d’import couvrent le connecteur intégré MangaDex et l’extension Pepper&Carrot. Le profil historique testé sur Mint a été généré avec des données synthétiques.
