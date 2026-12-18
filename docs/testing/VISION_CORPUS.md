# Corpus et étude Vision · VIS-001

## Corpus

Les planches originales sont dessinées par le générateur [vision_corpus.py](../../intelligence/vision_corpus.py). Le générateur emploie exclusivement ses motifs paramétriques et ses glyphes tracés pour les portraits, paysages urbains, lignes de mouvement et trames. Les planches, références d’encrage, annotations et poids du modèle Sawa issus de ce générateur sont placés sous **CC0 1.0 universel**. Le texte accompagne chaque génération. [Licence dans le dépôt](../../intelligence/CC0-1.0.txt) · [Creative Commons](https://creativecommons.org/publicdomain/zero/1.0/deed.fr)

Les deux graines d’évaluation (713 et 829) produisent 14 planches et 112 variantes à partir de sept compositions.

| Composition | Référence par planche |
| --- | --- |
| LTR | 4 cases, dont une rangée asymétrique |
| RTL | 5 cases, dont deux rangées asymétriques |
| Irrégulière RTL | 4 contours obliques, avec un départ décalé dans la rangée du milieu |
| Longue LTR | 4 cases empilées et grands intervalles de défilement, sur 416 × 1 250 px |
| Double page RTL | 6 cases, moitié droite avant la moitié gauche, avec pli central, sur 800 × 580 px |
| Sans bordure RTL | 3 scènes avec des boîtes annotées, sans cadre dessiné |
| Échec attendu | Page de garde avec ornement, aucune case annotée |

Chaque planche est déclinée en scan propre, grain et poussières, contraste affaibli et papier inégal, JPEG, flou, inclinaison de 2 à 4°, combinaison des défauts et réduction ×2 suivie d’une remise à taille bicubique. Le JPEG est décodé avant archivage en PNG pour conserver les valeurs observées par les méthodes. Les références du lot incliné sont tournées avec le scan. Le score de restauration mesure la fidélité des pixels dans la géométrie d’entrée. Le redressement et l’estimation de l’angle restent à mesurer. Les deux graines d’évaluation diffèrent des graines 49, 293 et 631 utilisées pour ajuster le noyau ONNX. Les sept familles de composition sont communes aux deux ensembles.

Le manifeste JSON de version 1 donne le chemin relatif et le SHA-256 de `scan.png`, `clean.png` et `ink.png`, les dimensions, le sens de lecture, la famille de défaut et l’angle appliqué. La liste `panels` suit l’ordre annoté. Chaque case fournit un polygone et une boîte `[x1, y1, x2, y2]` en pixels dans le repère du scan. Dans le masque d’encrage, 255 représente les traits voulus, y compris les bordures, le lettrage et les traits fins du décor. Les trames, ombres et le pli central sont stockés sur la couche tonale.

## Reproduction

Depuis la racine du dépôt, avec Python 3.12. Les corpus et mesures générés restent dans `intelligence/generated/`. Les dépendances sont réservées à l’étude Python.

```powershell
python -m venv intelligence/.venv
$sawaVisionPy = "intelligence/.venv/Scripts/python.exe"
& $sawaVisionPy -m pip install -r intelligence/requirements.txt
& $sawaVisionPy intelligence/vision_corpus.py --output intelligence/generated/corpus
& $sawaVisionPy intelligence/vision_model.py --bundle intelligence/generated/model
& $sawaVisionPy intelligence/vision_benchmark.py --corpus intelligence/generated/corpus --model intelligence/generated/model/model.onnx --output intelligence/generated/benchmark.json
```

Le générateur ONNX accepte aussi `--output <fichier.onnx>`. Le dossier produit par `--bundle` inclut les empreintes d’intégrité et le texte de licence pour le chargement local. Le graphe original fait 579 octets, utilise ONNX opset 13 et contient un noyau 5 × 5 régularisé, un biais et un bornage. L’entrée `image` et la sortie `restored` sont des tenseurs de gris `float32 [1,1,H,W]` dans l’intervalle [0, 1]. [Graphe et ajustement](../../intelligence/vision_model.py) · [Spécification des opérateurs ONNX](https://onnx.ai/onnx/operators/)

Deux générations dans le même environnement ont produit des octets identiques pour les 336 PNG, les manifestes, les avis de licence du modèle et le graphe ONNX. Les contrôles ont vérifié 416 boîtes dans les limites de leur image, 112 masques binaires et trois tailles d’inférence CPU, dont un pixel, une planche longue et une double page.

### Détecteur spécialisé

L’essai supplémentaire utilise **Manga Panel Detector de forkger**, ajusté depuis RF-DETR-Medium avec **Manga109-s**. Les poids sont publiés sous Apache 2.0. Son avis d’attribution doit accompagner toute redistribution ou conversion du modèle. La licence de Manga109-s permet l’expérimentation et l’utilisation commerciale des résultats sous conditions, tout en interdisant le transfert des données. Le test applique au corpus CC0 une copie du modèle officiel conservée dans les sorties locales ignorées. [Carte du modèle](https://huggingface.co/forkger/manga-panel-rfdetr) · [LICENSE](https://huggingface.co/forkger/manga-panel-rfdetr/blob/4affe8220ac7869e8b0ae9469364147ab9e7d7a5/LICENSE) · [NOTICE](https://huggingface.co/forkger/manga-panel-rfdetr/blob/4affe8220ac7869e8b0ae9469364147ab9e7d7a5/NOTICE) · [Conditions Manga109-s](https://manga109.github.io/manga109-project-website/en/#license)

```powershell
$sawaVisionRfDir = "intelligence/generated/forkger-rfdetr"
$sawaVisionRfUrl = "https://huggingface.co/forkger/manga-panel-rfdetr/resolve/4affe8220ac7869e8b0ae9469364147ab9e7d7a5"
New-Item -ItemType Directory -Force $sawaVisionRfDir | Out-Null
foreach ($sawaVisionFile in @("LICENSE", "NOTICE", "manga-panel-rfdetr-med-576.onnx")) {
    Invoke-WebRequest "$sawaVisionRfUrl/$sawaVisionFile" -OutFile "$sawaVisionRfDir/$sawaVisionFile"
}
& $sawaVisionPy intelligence/vision_benchmark.py --corpus intelligence/generated/corpus --model intelligence/generated/model/model.onnx --upstream "$sawaVisionRfDir/manga-panel-rfdetr-med-576.onnx" --output intelligence/generated/benchmark.json
```

Le programme vérifie l’empreinte SHA-256 de la révision mesurée avant de charger le fichier. Le modèle prend une image RVB de 576 × 576 px redimensionnée sans marge, normalisée avec les statistiques ImageNet. L’essai utilise le canal « panel » et le seuil 0,40 publiés par l’auteur. La détection utilise les boîtes de sortie et les ordonne avec la même heuristique que la référence classique. [Paramètres du modèle](https://huggingface.co/forkger/manga-panel-rfdetr#input)

## Protocole

La détection classique localise les régions claires closes après seuillage d’Otsu et fermeture morphologique. Le modèle Sawa est aussi évalué comme préfiltre de cette détection. La restauration classique combine niveaux échantillonnés, lissage gaussien et renforcement des contours. Le scan d’entrée sert de témoin. La restitution des traits applique le même seuil d’Otsu borné à la sortie classique et à la sortie ONNX.

Les boîtes sont appariées une à une au seuil IoU ≥ 0,50. La précision, le rappel et le F1 utilisent la somme des appariements. L’IoU moyen porte sur les boîtes appariées. L’ordre par paires porte sur les cas retrouvés et l’ordre exact exige de retrouver toutes les cases dans l’ordre sans fausse case. La restauration utilise le PSNR de l’erreur quadratique moyenne par page et le SSIM moyen par page. Le F1 d’encrage est calculé par pixel avec le masque de référence.

Chaque méthode est lancée dans un processus neuf. Le chronomètre d’initialisation inclut le chargement ONNX si nécessaire. Les p50 et p95 après un appel de chauffe incluent le prétraitement et le post-traitement de la méthode. Le décodage PNG et les calculs des scores sont hors chronomètre. Le pic RSS est le maximum du processus jusqu’à la fin des appels mesurés. Il inclut l’interpréteur, les imports de mesure, les entrées et les allocations natives. Le rapport JSON détaille les cas et les groupes. [Programme de mesure](../../intelligence/vision_benchmark.py) · [ONNX Runtime et fournisseurs d’exécution](https://onnxruntime.ai/docs/execution-providers/)

## Résultats du 12 décembre 2026

Campagne sur 112 scans, Windows 11 build 26300, Intel Core i9‑14900, Python 3.12.10 et ONNX Runtime 1.23.2. Les sessions ONNX utilisent `CPUExecutionProvider` avec un seul thread intra-opérateur et inter-opérateur. Le corpus comprend 416 boîtes et 16 scans de pages de garde sans case.

- SHA-256 du manifeste de corpus mesuré · `81e8185fd86719c146ba5079f894db5f0bc9c48de93a79eab2976620bb00e3cf`
- SHA-256 du graphe Sawa · `d81f52d7d95fed960677137f7ba8336779d1b403d58328d92eb603afd5b29c8f`
- SHA-256 du RF-DETR amont · `38d42cd9717359914aa40376ec554c7741e4abf37c989ce8a16e6c7c9bc37a29`

### Détection et ordre

| Méthode | Précision | Rappel | F1 | IoU moyen | Ordre par paires | Pages exactes | p50 / p95 | Pic RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Classique | 0,7242 | 0,8774 | 0,7935 | 0,9786 | 677/677 | 42/112 | 19,59 / 37,47 ms | 87,96 Mio |
| Classique avec préfiltre ONNX Sawa | 0,7228 | 0,8774 | 0,7926 | 0,9797 | 677/677 | 42/112 | 24,71 / 49,92 ms | 154,44 Mio |
| RF-DETR-Medium forkger | 0,9086 | 0,8846 | 0,8965 | 0,9817 | 682/688 | 76/112 | 2 031,59 / 2 383,64 ms | 433,48 Mio |

| Famille | Boîtes annotées | Retrouvées, classique | Retrouvées, préfiltre ONNX | Retrouvées, RF-DETR |
| --- | ---: | ---: | ---: | ---: |
| LTR | 64 | 64 | 64 | 64 |
| RTL | 80 | 80 | 80 | 80 |
| Irrégulière | 64 | 64 | 64 | 64 |
| Longue | 64 | 62 | 62 | 64 |
| Double page | 96 | 95 | 95 | 96 |
| Sans bordure | 48 | 0 | 0 | 0 |

La référence classique et son préfiltre retournent des boîtes sur 1 des 16 scans où l’abstention est attendue. RF-DETR en retourne sur les 16. Les deux approches classiques récupèrent toutes les cases RTL mais génèrent 57 boîtes supplémentaires sur ces 16 scans. RF-DETR récupère ces 80 cases sans boîte supplémentaire. Ses six erreurs d’ordre par paires se concentrent sur les doubles pages. Le préfiltre Sawa laisse le rappel global au même niveau et augmente le p95 de 12,45 ms.

RF-DETR atteint le meilleur F1 global du corpus, avec un fichier de 115 Mio, 712 ms d’initialisation et 356 Mio de pic RSS au-dessus du processus de mesure de base. La détection classique est la référence interactive de cette étude. RF-DETR reste un candidat d’expérimentation en tâche de fond. Les pages sans cadre et les fausses détections sur les pages de garde justifient un parcours de correction manuelle. L’AP publié par forkger est mesuré sur des livres de Manga109-s et utilise un protocole différent de ce F1 sur dessins synthétiques. [Résultats amont](https://huggingface.co/forkger/manga-panel-rfdetr#performance)

### Restauration et encrage

| Restauration | PSNR | SSIM | p50 / p95 | Pic RSS |
| --- | ---: | ---: | ---: | ---: |
| Scan d’entrée | 21,42 dB | 0,8348 | — | — |
| Classique | 21,79 dB | 0,8367 | 13,36 / 27,96 ms | 100,61 Mio |
| Noyau ONNX Sawa | 21,67 dB | 0,8378 | 5,09 / 12,41 ms | 151,16 Mio |

| Encrage | Précision | Rappel | F1 | p50 / p95 | Pic RSS |
| --- | ---: | ---: | ---: | ---: | ---: |
| Seuil sur la restauration classique | 0,8666 | 0,9909 | 0,9246 | 22,20 / 45,25 ms | 101,88 Mio |
| Même seuil sur la restauration ONNX | 0,8727 | 0,9911 | 0,9281 | 10,56 / 20,17 ms | 152,86 Mio |

La méthode classique obtient le meilleur PSNR sur la perte de contraste, avec 21,20 dB contre 19,61 dB pour ONNX et 18,88 dB pour le scan d’entrée. Sur le défaut combiné, le noyau ONNX relève le F1 d’encrage de 0,8676 à 0,8986. Il le fait reculer de 0,8922 à 0,8797 sur les scans réduits. Les deux restaurations abaissent le PSNR du lot bruité et perdent la correspondance pixel à pixel sur les 28 scans initialement identiques à leur référence. Le noyau ONNX constitue une variante de restauration et d’encrage rapide à évaluer avec un aperçu avant/après. Son démarrage à froid de 100 à 103 ms et son pic RSS d’environ 151 à 153 Mio incluent le coût du moteur d’inférence, malgré les 579 octets du graphe.

Ces mesures caractérisent les motifs synthétiques, les images de 0,25 à 0,52 Mpx et le CPU Windows testé. La qualification sur des scans réels autorisés, les grands formats, le redressement et les fournisseurs GPU reste à mener.

## Runtime de qualification 5.1.0 · 16 décembre 2026

Le script Node utilise le pipeline de Sawa et ONNX Runtime 1.25.1 sur les 112 pages synthétiques CC0. Il vérifie l'empreinte de l'original avant et après le traitement. Sur 416 cases attendues et 479 prédites, 312 sont associées, avec un F1 de 0,697 et 59 pages dont l'ordre est identique à la référence. Dix-neuf pages déclenchent le repli. La détection atteint 17,3 ms en p95.

| Restauration | PSNR | F1 d'encrage | Temps p95 |
| --- | ---: | ---: | ---: |
| Entrée | 21,49 dB | 0,9311 | — |
| Classique | 21,92 dB | 0,9334 | 23,7 ms |
| ONNX CPU | 22,23 dB | 0,9560 | 76,3 ms |

Le pic RSS du processus de mesure est de 147,8 Mio. Un test ajouté à la suite finale vérifie aussi une composition RVB où un cadre contient des détails de texte. DirectML a été essayé dans l'application Windows lors de la campagne précédente. Les résultats actuels concernent les synthèses autorisées. Les scans réels, la qualité des très grands formats, CUDA et CoreML restent à qualifier. Les performances GPU varient avec le pilote et les dimensions de l'image. [Script runtime](../../intelligence/measure_runtime.mjs) · [Test classique](../../tests/vision-classic.test.js) · [Résultats de stabilisation](TEST_RESULTS.md)
