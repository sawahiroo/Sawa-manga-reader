# Sawa Vision

**Vision** s’ouvre depuis la barre d’outils du lecteur Horizon, Classique ou Kavita. Le panneau **Cases** analyse une page ou un chapitre, affiche l’ordre gauche-droite ou droite-gauche et agrandit la case sélectionnée. L’édition permet de tracer, supprimer et réordonner les rectangles. Une correction enregistrée garde la priorité lors des analyses suivantes, y compris si elle vide la page. Les anciennes cartes de guidage restent lisibles.

**Restauration** propose un aperçu avant/après, sur une page ou par lot. Les réglages couvrent la luminosité, le contraste, le nettoyage des marges, le bruit, les blocs JPEG, le redressement conditionnel, le grossissement et la séparation d’une double page si une gouttière centrale est reconnue. Après une séparation, le panneau affiche les deux moitiés dans le sens choisi et permet de sélectionner celle à afficher dans le lecteur. Les variantes sont des PNG temporaires. Une variante affichée conserve le numéro de page et la progression d’origine. Revenir à l’original se fait depuis le panneau. Le lot alimente le cache de résultats pour les pages suivantes.

## Accès et budgets

Le preload expose des commandes nommées pour la page active, l’annulation et les corrections. Le processus principal vérifie le chapitre actif, le profil, la visibilité de l’œuvre et la politique média. Les traitements et corrections requièrent un onglet public. Une transition de chapitre ou d’onglet annule la demande active. Les corrections sont écrites page par page dans le Core 3 avec une révision. Le worker ne reçoit que le média de la page autorisée. Un PDF est rastérisé à dimensions bornées par le moteur PDF existant pour l’aperçu Vision.

Le worker existant d’E/S lance une opération Vision à la fois, à la demande. Les lots avancent page par page, avec des requêtes d’archives en priorité de fond et une annulation entre les pages ou pendant le travail. La détection travaille sur une image réduite. Les filtres classiques bornent la source à 32 Mio, à 32 millions de pixels et à 16 384 pixels par côté. Le processus limite les aperçus à 16 Mio par page et le délai à 20 secondes. Le cache de résultats du processus principal est borné à 48 Mio et 80 entrées. Le lecteur garde au plus 40 Mio de variantes appliquées pendant la session du chapitre. Après éviction, une page peut être analysée de nouveau à la demande.

L’opération classique s’exécute localement sans modèle. Les formats raster sont JPEG, PNG, WebP, TIFF, GIF et HEIF/AVIF à une image. Pour un média ou une détection hors périmètre, la page d’origine reste disponible pour la navigation et la saisie manuelle.

## Activer le modèle local facultatif

Le préréglage **Traits encrés** dispose d’une option **Modèle local**. L’inférence utilise un module ONNX Runtime natif installé explicitement dans un dossier de confiance. La configuration du processus principal sélectionne le répertoire du modèle et celui du runtime. La distribution standard utilise les filtres classiques. [Documentation ONNX Runtime Node.js](https://github.com/microsoft/onnxruntime/blob/v1.25.0/js/node/README.md)

Depuis la racine du dépôt sous Windows, avec l’environnement Python de l’étude déjà préparé. [Reproduction du corpus](../testing/VISION_CORPUS.md#reproduction)

```powershell
$sawaVisionPy = "intelligence/.venv/Scripts/python.exe"
& $sawaVisionPy intelligence/vision_model.py --bundle intelligence/generated/model
$sawaVisionRuntime = Join-Path (Get-Location) '.codex-cache/vision-ort'
npm install --prefix $sawaVisionRuntime --no-audit --no-fund onnxruntime-node@1.25.1
$env:SAWA_VISION_RUNTIME_DIR = Join-Path $sawaVisionRuntime 'node_modules/onnxruntime-node'
$env:SAWA_VISION_MODEL_DIR = (Resolve-Path intelligence/generated/model).Path
npm run start:prod
```

Le CPU est sélectionné par défaut. `SAWA_VISION_PROVIDER=gpu` demande DirectML sous Windows, CUDA sous Linux lorsque les bibliothèques nécessaires sont installées, ou CoreML sous macOS si le runtime le propose. Une demande GPU retombe sur le CPU si le fournisseur est absent ou échoue. Sous Linux, `ONNXRUNTIME_NODE_INSTALL=skip` installe le paquet pour le parcours CPU sans récupérer les bibliothèques CUDA additionnelles.

Le moteur accepte le graphe original approuvé par empreinte avec son manifeste versionné et sa licence CC0 vérifiée. Le modèle traite des images en niveaux de gris de quatre millions de pixels au maximum, avec un thread CPU. Un modèle absent, hors budget ou non approuvé déclenche un aperçu classique. Le détecteur RF-DETR a été mesuré dans l’étude Python. Ses poids restent dans les sorties locales de recherche. [Modèle original, métriques et licences](../testing/VISION_CORPUS.md)
