# Qualification complémentaire des performances

Campagne des 16 et 17 décembre 2026 sur Sawa 5.1.0, branche `codex/sawa-architecture-migration` à partir de `64623dfe`. L’exécution utilise Electron 45.7.0 depuis les sources, avec le renderer compilé de 5.1.0. Les essais ont été effectués sur Windows 11 Familiale x64, build 26300, Intel Core i9-14900 à 24 cœurs et 32 processeurs logiques, environ 64 Gio de RAM et NVIDIA GeForce RTX 5070 Ti. Les chiffres concernent ce poste, où les VM de qualification des paquets peuvent tourner en arrière-plan. Les mesures d’installation et les reprises sur les artefacts sont consignées avec les campagnes Windows et Mint. [Résultats de stabilisation](TEST_RESULTS.md) · [Benchmark comparatif 5.0.2 / 5.1.0](BENCHMARK_RESULTS.md)

## Catalogue physique

Le scénario lance le worker de scan de production sur un dossier synthétique NTFS contenant un chapitre de deux PNG de 48 × 72 par œuvre. Les temps incluent le démarrage du worker, le parcours et le retour. Le scan « sans index » repart sans index applicatif. Le scan « inchangé » réutilise le dernier index et vérifie que le worker renvoie son marqueur sans recopier la projection. Le scan « ajout » vérifie qu’un PNG supplémentaire dans le premier chapitre change l’index. Chaque régime et taille sont échantillonnés trois fois. Le p95 par rang est le maximum observé avec trois échantillons. Le cache de fichiers du système n’est pas purgé et le coût de création des fixtures est exclu.

| Œuvres | Fichiers initiaux | Sans index, médiane / p95 | Inchangé, médiane / p95 | Ajout, médiane / p95 |
| ---: | ---: | ---: | ---: | ---: |
| 100 | 200 | 125 / 129 ms | 115 / 124 ms | 103 / 125 ms |
| 500 | 1 000 | 313 / 389 ms | 339 / 410 ms | 441 / 475 ms |
| 1 000 | 2 000 | 826 / 835 ms | 813 / 867 ms | 712 / 741 ms |
| 5 000 | 10 000 | 2 587 / 2 758 ms | 2 635 / 3 174 ms | 2 435 / 3 140 ms |
| 10 000 | 20 000 | 6 295 / 6 436 ms | 6 218 / 8 747 ms | 6 227 / 6 928 ms |

Le scan inchangé parcourt encore les entrées physiques. À 10 000 œuvres, deux mesures de ce régime sont en dessous de 6,3 s et une atteint 8,747 s. Cet échantillon ne suffit pas à attribuer l’écart. La récupération d’un résultat inchangé réduit le transfert du graphe au thread principal.

## Interactions dans le renderer

Le harnais du 17 décembre crée les fichiers d’un chapitre et les métadonnées synthétiques de chaque œuvre. Il vérifie le nombre de séries affiché dans Electron et rejoue cinq tris, cinq recherches avec affichage d’une suggestion, cinq entrées en sélection multiple et cinq appels de recommandations et de statistiques depuis le preload. Les délais de clic incluent Playwright, la coordination du renderer et l’apparition du résultat. Les délais de démarrage, de décodage de la première miniature visible et d’ouverture de la fiche sont des relevés isolés. Le p95 de cinq essais est le maximum observé. Les lignes de 100 à 1 000 œuvres viennent du premier corpus à PNG répétés. Les mesures de 5 000 et 10 000 utilisent des pixels distincts par œuvre et le correctif des suggestions d’identité.

| Œuvres | Démarrage neuf / chaud | Tri, médiane / p95 | Suggestions, médiane / p95 | Sélection, médiane / p95 | Recommandations, médiane / p95 | Statistiques, médiane / p95 | Miniature / fiche | RSS / privé au repos |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 986 / 934 ms | 37 / 53 ms | 38 / 92 ms | 139 / 366 ms | 2 / 3 ms | 1 / 21 ms | 41 / 263 ms | 932 / 783 Mio |
| 500 | 1 477 / 990 ms | 43 / 65 ms | 73 / 121 ms | 200 / 312 ms | 5 / 17 ms | 5 / 8 ms | 47 / 204 ms | 1 129 / 899 Mio |
| 1 000 | 2 051 / 1 104 ms | 43 / 55 ms | 43 / 52 ms | 190 / 241 ms | 10 / 12 ms | 5 / 12 ms | 48 / 201 ms | 1 379 / 1 141 Mio |
| 5 000 | 5 225 / 2 216 ms | 76 / 94 ms | 118 / 208 ms | 204 / 880 ms | 32 / 41 ms | 28 / 33 ms | 116 / 117 ms | 1 426 / 1 409 Mio |
| 10 000 | 15 456 / 3 281 ms | 126 / 224 ms | 257 / 367 ms | 215 / 280 ms | 73 / 86 ms | 56 / 62 ms | 85 / 311 ms | 1 802 / 1 649 Mio |

Le harnais ouvre aussi la page Collections et vérifie sa présence. La mesure de miniature utilise la première image visible du catalogue déjà ouvert. Le filtrage combiné et le débit de génération des vignettes sur toute la bibliothèque demandent un protocole distinct. Les relevés de cette section correspondent à un autre protocole que les budgets renderer historiques. Avant le correctif des index de scan, un essai à 10 000 œuvres a terminé avec une relance à 3 151 ms. Un rejeu a atteint l’interface en 10 150 ms et les cinq séries d’interactions ont abouti. Le même processus s’est ensuite bloqué pendant un nouvel appel de démarrage, avant la mesure de fermeture et de relance. La trace `scale-main-10k-latest-stack.json` identifie `pathTail` dans `reconcilePersistedStateWithLibrary` sur le thread principal. [Harnais de mesures Electron](../../scripts/benchmark-final-desktop.mjs)

Le rapprochement des index utilise désormais une table par identifiant de contenu, type et fin de chemin. Il conserve le choix d’un candidat unique et refuse une correspondance quand plusieurs entrées partagent les mêmes critères. Après ce second correctif, à 5 000 œuvres distinctes, le scan forcé réussit en 1 855 ms et la demande explicite d’initialisation renvoie les 5 000 œuvres en 680 ms. La tentative de 10 000 qui suit dépasse l’attente Playwright de 20 s lors du premier démarrage. La capture d’erreur présente ensuite le shell et des cartes rendues. Le rejeu de 10 000 seul termine toutes les étapes. Le scan forcé prend 3 646 ms, l’initialisation explicite renvoie les 10 000 œuvres en 1 667 ms et le même profil redémarre en 3 281 ms. Aucun processus recensé ne subsiste après les deux arrêts de chaque scénario réussi. Les journaux sont `renderer-catalogues-reconcile-fixed.log` et `renderer-catalogue-10k-reconcile-retry.log` dans `release/phase8/final-perf`.

### Rejeu avec médias identiques

Avant correction, le premier essai à 5 000 œuvres, dont 4 994 partagent le même PNG, atteint la bibliothèque en 5 924 ms. Le premier sélecteur du tri expire ensuite à 30 s. Le second essai reproduit le blocage. Pendant celui-ci, le débogueur relève `buildEditionSuggestions` sur le thread principal, dont l’ensemble résident atteint environ 3,27 Go. Les traces restent dans `renderer-catalogues.log`, `renderer-catalogues-debug.log` et `scale-main-stack.json` sous `release/phase8/final-perf`.

La construction des suggestions d’éditions s’exécute désormais dans le worker d’identité. Le worker borne la collecte à 512 candidates et l’application expose au plus 256 suggestions. Le premier rejeu après ce correctif termine l’analyse en 4 288 ms. L’essai final `library 5000 --identical-images --refresh-library`, qui inclut aussi le correctif des index de scan, termine l’analyse en **4 277 ms** et expose **256** suggestions. Quatre tris commencent et se terminent pendant la requête d’analyse. La bibliothèque est utilisable en 6 789 ms au premier démarrage et 2 165 ms à la relance. Le scan forcé prend 1 811 ms et l’initialisation explicite confirme les 5 000 œuvres en 966 ms. Les cinq recherches aboutissent en 123 à 225 ms. L’arbre revient à zéro processus recensé après chacun des arrêts. Le journal final est `renderer-catalogue-duplicates-reconcile-fixed.log` dans `release/phase8/final-perf`. [Résultats de stabilisation](TEST_RESULTS.md)

## Lecteur et onglets

Les quatre configurations lancent un profil neuf de 100 œuvres avec l’état de 1, 5, 10 ou 20 onglets. Un onglet affiche le lecteur pendant les 30 alternances de page par configuration. Les autres gardent chacun un état de lecteur restaurable. Les images du chapitre font 48 × 72. Le temps par changement va de la commande clavier jusqu’à l’image décodée dans le DOM. Les colonnes de démarrage, d’ouverture et de fermeture correspondent à un seul relevé par configuration. La mémoire et les compteurs CPU sont échantillonnés sur l’arbre Electron sous Windows. RSS additionne les ensembles de travail, ce qui inclut potentiellement des pages partagées plusieurs fois. CPU désigne un pourcentage d’un processeur logique. Le cache indiqué est la taille du cache Chromium après le scénario. Les dossiers `cache` et `Cache` correspondent au même chemin sur ce Windows.

| Onglets | Interface utilisable | Ouverture du chapitre et première page | Tourne-page médiane / p95 | RSS / privé après lecture | CPU repos / lecture | Processus | Fermeture | Processus observés après arrêt |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 918 ms | 1 086 ms | 4 / 6 ms | 783 / 728 Mio | 10,6 / 27,6 % | 7 | 591 ms | 0 |
| 5 | 955 ms | 958 ms | 4 / 5 ms | 779 / 752 Mio | 11,2 / 25,7 % | 7 | 621 ms | 0 |
| 10 | 1 087 ms | 911 ms | 4 / 7 ms | 787 / 821 Mio | 9,8 / 24,1 % | 7 | 749 ms | 0 |
| 20 | 1 032 ms | 914 ms | 4 / 5 ms | 799 / 825 Mio | 18,2 / 20,2 % | 7 | 610 ms | 0 |

Le cache Chromium relevé est de 368 137 octets à chaque configuration. Les résultats décrivent la charge de quatre pages locales légères et un court échantillon CPU. Une variation de mémoire sur quatre démarrages ne démontre ni une fuite ni un plateau de consommation. Le comparatif historique couvre en plus la recherche, la sélection et les démarrages froid et chaud. [Budget Windows et résultats historiques](BENCHMARK_RESULTS.md)

Les mesures du 17 décembre utilisent aussi le lecteur d’archives sous Electron Windows. Pour chaque format, cinq ouvertures donnent le délai entre le choix du chapitre et l’affichage de l’aperçu, puis entre le choix de la première vignette et le décodage de la page. Les vingt alternances clavier par format couvrent les pages 1 et 2. Le premier accès peut encore payer le coût d’extraction et de décodage. La largeur de 2 px des fixtures CBR et CB7 impose de les interpréter comme des contrôles de format et de coût d’ouverture. Le CBZ utilise des JPEG de 2 400 × 3 600 pixels.

| Format | Aperçu, médiane / p95 | Première page, médiane / p95 | Tourne-page, médiane / p95 |
| --- | ---: | ---: | ---: |
| CBZ | 70 / 436 ms | 56 / 212 ms | 28,5 / 102 ms |
| CBR | 37 / 74 ms | 48 / 128 ms | 23,5 / 94 ms |
| CB7 | 50 / 64 ms | 44 / 122 ms | 18 / 92 ms |

Le run de 40 cycles sur 100 œuvres alterne les ouvertures et la navigation dans le CBZ haute définition. La mémoire privée cumulée varie de 1 302 à 1 363 Mio sur les quatre relevés de cycle et revient à 1 230 Mio après fermeture du chapitre et attente de 2,5 s. La fermeture de l’application dure 1 451 ms et aucun processus déjà recensé ne subsiste 1,5 s après. Pendant la lecture avec 1, 5, 10 ou 20 onglets, les instantanés WDDM relèvent des maxima de moteurs de 0 à 7 %, 272 à 360 Mio de mémoire dédiée et 9 à 12 Mio de mémoire partagée. Les sondes WDDM sont ponctuelles et les allocations partagées peuvent évoluer indépendamment de la charge GPU. [Harnais de mesures Electron](../../scripts/benchmark-final-desktop.mjs)

## Lecture pendant un scan

Le scénario du 17 décembre prépare 5 000 œuvres physiques avec des PNG locaux et un chapitre de lecture dont les planches font 1 800 × 2 700 pixels. Sawa lance un scan manuel pendant l’aperçu du chapitre. Le scénario attend que le job passe à `running`, ouvre le lecteur et interroge le statut du même job avant chaque commande clavier et après l’apparition de la page décodée. Il attend ensuite `done`. Les douze alternances ont entièrement lieu pendant `running`. La médiane est de **6 ms** et le p95 de **90 ms**. Le premier tour sur la deuxième page prend 90 ms. Les onze suivants prennent 5 à 17 ms. La première page apparaît 134 ms après la demande de scan et le job se termine en 2 102 ms. Il s’agit d’un essai sur un catalogue déjà ouvert, un chapitre local et un seul scan manuel.

Lorsque le lecteur est déjà ouvert au moment de la demande, le scénario `priority` vérifie la politique opposée. Le job reste en file d’attente pendant la lecture et finit après la sortie du lecteur. Les preuves de l’ordonnanceur et celles d’un chevauchement effectif proviennent de deux scénarios distincts.

## Endurance mixte à 1 000 œuvres

Le 17 décembre, avant les correctifs d’identité et de présentation, 24 cycles répètent le changement entre deux onglets de lecture, quinze tours de page haute définition, la sortie du lecteur, la fin du scan puis la réouverture du chapitre depuis la bibliothèque. Les 360 tours et les 24 scans aboutissent en 6 min 42 s. Les 24 scans demandés restent `queued` pendant la lecture et tous atteignent `done` après la sortie. Les trois mesures de latence se dégradent au fil du scénario.

| Mesure | Six premiers cycles, médiane / p95 | Six derniers cycles, médiane / p95 |
| --- | ---: | ---: |
| Tourne-page, 90 mesures par période | 46 / 76 ms | 180,5 / 430 ms |
| Changement d’onglet | 236,5 / 309 ms | 1 065,5 / 2 090 ms |
| Réouverture après fin du scan | 1 208 / 1 723 ms | 4 777 / 8 579 ms |
| Sortie du lecteur à fin du scan | 573 / 611 ms | 771 / 1 014 ms |

L’arbre reste à sept processus. La mémoire privée cumulée passe de 1 039 à 2 341 Mio et revient à 2 136 Mio après quinze secondes de repos. Le cache Chromium mesure 463 159 octets en fin d’essai. Aucun descendant observé après la fermeture en 2 254 ms. La hausse de latence et de mémoire porte sur cette charge mixte et justifie un suivi. L’essai distinct sur 100 œuvres et sans scan montre une mémoire plus stable. Les différences de scénario, de catalogue et de charge du poste empêchent d’isoler une cause ou d’attribuer une fuite. Les mesures brutes figurent dans `release/phase8/final-perf/endurance-long.log`.

Une reprise sur le code corrigé, avec d’autres bancs de qualification actifs sur le poste, termine six cycles, 90 tours et six scans en 76 s. Du premier au sixième cycle, le tourne-page passe de 48 / 66 à 72 / 108 ms en médiane / p95, et la réouverture de 685 à 1 683 ms. La mémoire privée passe de 1 064 à 1 576 Mio et revient à 1 485 Mio après quinze secondes. Aucun descendant observé après l’arrêt. Cette reprise confirme le suivi P2 de la charge mixte. Les nombres du cycle long restent ceux de la campagne initiale. Les mesures de la reprise figurent dans `release/phase8/final-perf/endurance-recovery-postfix.log`.

## Affichage et clavier à deux facteurs d’échelle

Les douze captures du 17 décembre couvrent bibliothèque et lecteur de Horizon, Classique et Kavita sous Windows. Chromium émule les facteurs 1,25 et 1,50 avec une zone de 1 100 × 740 pixels CSS. Le script vérifie les dimensions physiques des PNG, le chargement d’au moins trois couvertures et l’absence de débordement horizontal au niveau du document. Dans chaque lecteur, `→` puis `←` affichent les pages 2 puis 1 aux deux facteurs. L’ajustement du lecteur détermine le cadrage vertical. Le facteur d’échelle système Windows et Mint reste à qualifier à ces tailles. Les captures émulées restent dans le dossier local `release/phase8/final-perf/scaled-final`.

La revue des captures a relevé un découpage du bandeau de Classique. Une fenêtre Electron réelle, sans émulation, le reproduit à la largeur minimale de 1 160 pixels CSS. Avec la barre latérale ouverte, le tri et l’aide avancée sont entièrement coupés et deux pixels du bouton de filtre sont masqués. Replier la barre via le bouton de la fenêtre laisse le tri et la palette hors champ. À 1 280 pixels avec la barre ouverte, les actions sont visibles. Après le correctif CSS, une nouvelle fenêtre utilisant le renderer recompilé affiche les **huit commandes** entièrement dans trois configurations natives. À 1 160 × 740 et barre ouverte ou repliée, l’aide occupe ses 28 pixels, le tri ses 170 pixels et la palette ses 102 pixels. À 1 280 × 740 et barre ouverte, les huit commandes restent visibles. Les captures de la reproduction et du rejeu se trouvent dans `release/phase8/final-perf/classic-toolbar-final` et `release/phase8/final-perf/classic-toolbar-rechecked`.

## Reproduction

Depuis la racine du dépôt sous Windows, utiliser les dépendances verrouillées et un renderer à jour. Le dossier de sortie doit être neuf si les mesures doivent former une campagne indépendante.

```powershell
npm ci
npm run build:web
$env:SAWA_FINAL_QA_OUTPUT = Join-Path $PWD 'release/phase8/final-perf'
node scripts/qa-final-performance.mjs screenshots
node scripts/qa-final-performance.mjs readers
node scripts/qa-final-performance.mjs catalogues
node scripts/qa-final-performance.mjs priority
node scripts/qa-final-performance.mjs scan-overlap
node scripts/qa-final-performance.mjs scaled-layouts
node scripts/qa-final-performance.mjs classic-toolbar
node scripts/qa-final-performance.mjs endurance 24
node scripts/benchmark-final-desktop.mjs library
node scripts/benchmark-final-desktop.mjs library 5000 --identical-images --refresh-library
node scripts/benchmark-final-desktop.mjs library 5000 10000 --refresh-library
node scripts/benchmark-final-desktop.mjs reader
```

Le script écrit les valeurs brutes dans `metrics.jsonl`. Les preuves locales incluent `catalogues.log`, `readers.log`, le journal d’endurance et trois captures d’Electron. Les couvertures et planches résultent de formes vectorielles originales produites par le script. Les profils et catalogues de test sont temporaires. [Script de qualification](../../scripts/qa-final-performance.mjs)

## Portée de la campagne

Les relevés de cette page complètent les mesures Vision des traitements classiques, ONNX CPU et DirectML. Le runtime Java ne tourne pas pendant ces mesures de lecture locale. La campagne Mint Cinnamon sur une VM allouée à 2 vCPU et 10 240 Mio a réussi huit contrôles fonctionnels installés à 1 280 × 800. Cette allocation virtualisée fournit un contrôle fonctionnel. Les mesures sur un ordinateur physique de 8 Gio, le comparatif GPU, la campagne mémoire de plusieurs heures et les mesures de traitements de fond simultanés hors scan restent des qualifications complémentaires. [Qualification des installations](../audit/INSTALLATION_QUALIFICATION.md) · [Corpus Vision](VISION_CORPUS.md) · [Résultats de tests](TEST_RESULTS.md)
