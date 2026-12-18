<div align="center">
  <img src="build/icon.png" width="128" alt="Logo Sawa Manga Reader">

  <h1>🌌 Sawa Manga Reader</h1>
  <p><strong>Ton univers manga. Ta bibliothèque. Ta manière de lire.</strong></p>
  <p>Un lecteur de mangas, manhwas, manhuas et BD sur PC.<br>Créé à l'origine pour ma propre collection. Partagé avec toi.</p>

  <p>
    <a href="./README.md">English</a> ·
    <strong>Français</strong> ·
    <a href="https://github.com/sawahiroo/Sawa-manga-reader/releases/latest">Télécharger</a> ·
    <a href="https://github.com/sawahiroo/Sawa-manga-reader/issues">Signaler un problème</a>
  </p>

  <a href="https://github.com/sawahiroo/Sawa-manga-reader/releases"><img alt="Version GitHub" src="https://img.shields.io/github/v/release/sawahiroo/Sawa-manga-reader?style=flat-square&color=7868e6"></a>
  <img alt="Windows x64" src="https://img.shields.io/badge/Windows-x64-4276c9?style=flat-square">
  <img alt="Linux amd64" src="https://img.shields.io/badge/Linux-amd64-4276c9?style=flat-square">
  <img alt="Local-first" src="https://img.shields.io/badge/Local--first-Your%20library-725ac1?style=flat-square">
  <a href="https://github.com/sawahiroo/Sawa-manga-reader/stargazers"><img alt="Étoiles GitHub" src="https://img.shields.io/github/stars/sawahiroo/Sawa-manga-reader?style=flat-square&color=a78bfa"></a>

  <br><br>
  <img src="docs/screenshots/sawa-5.1-horizon-library.png" alt="Interface Horizon du candidat de développement 5.1.0, bibliothèque de démonstration" width="100%">
  <sub>Sawa Horizon — une vraie capture de l'application avec une collection de démonstration originale.</sub>
</div>

---

## ✨ Bienvenue dans mon petit univers

À la base, je voulais simplement **ma propre application PC pour lire les œuvres que j'avais téléchargées**. Un endroit où je pourrais retrouver ma collection, reprendre un chapitre, organiser mes séries et lire tranquillement, avec une interface qui me plaît.

Alors j'ai créé Sawa.

C'était d'abord un projet personnel. Je l'ai rendu public parce que je me suis dit que d'autres personnes pourraient avoir envie de l'utiliser aussi. Je continue à le faire évoluer autour de cette idée : une bibliothèque qui t'appartient, un lecteur agréable et des outils qui simplifient la vie sans t'imposer un service cloud.

— **Sawahiro** 🌙

## 🧭 Navigation

[Premiers pas](#-commencer-à-lire) · [Installation](#-télécharger-et-installer) · [Fonctionnalités](#-ce-que-sawa-sait-faire) · [Formats](#-formats-compatibles) · [Interfaces](#-trois-interfaces-un-même-lecteur) · [Mise à jour](#-mettre-à-jour-sans-perdre-sa-bibliothèque) · [Architecture](#-pour-les-curieux-et-les-développeurs) · [Limites](#-ce-quil-faut-savoir) · [Licence](#-licence-et-crédits)

## 🚀 Télécharger et installer

**Pas besoin de savoir programmer.** Va sur la [page des téléchargements GitHub](https://github.com/sawahiroo/Sawa-manga-reader/releases/latest), ouvre la section **Assets** de la version publiée et choisis le fichier adapté à ton PC. Les archives *Source code* ne sont pas des installateurs.

| Système | Fichier à choisir pour la 6.0.0 | Installation |
| --- | --- | --- |
| Windows x64 | `Sawa-Setup-6.0.0.exe` | Installateur NSIS standard, recommandé |
| Windows x64 | `Sawa-Setup-6.0.0-Wizard.exe` (si proposé) | Assistant Sawa personnalisé, pour l'utilisateur courant |
| Linux amd64 | `Sawa-6.0.0-amd64.deb` | Gestionnaire de paquets Debian/Ubuntu/Mint compatible |

Le candidat de développement (5.1.0) a été qualifié sur Windows Server 2025 Desktop x64 et Linux Mint 22.3 Cinnamon x64. La 6.0.0 est le numéro de publication de cette évolution majeure de l’architecture. Les autres versions de Windows ou distributions Linux compatibles peuvent fonctionner, mais n'ont pas toutes été validées. Aucun paquet macOS ou ARM n'est annoncé ici.

### Windows

1. Télécharge l'installateur depuis la release officielle.
2. Compare son SHA-256 avec le manifeste publié dans la release.
3. Lance le fichier et suis l'installation.
4. Ouvre Sawa depuis le menu Démarrer.

```powershell
Get-FileHash .\Sawa-Setup-6.0.0.exe -Algorithm SHA256
```

Les exécutables de la campagne de qualification sont **non signés** : Windows peut afficher un avertissement. Vérifie la provenance et l'empreinte avant toute installation. En cas de doute, n'exécute pas le fichier.

### Linux

Depuis le dossier où se trouve le paquet téléchargé :

```bash
sha256sum Sawa-6.0.0-amd64.deb
sudo apt install ./Sawa-6.0.0-amd64.deb
```

Compare d'abord l'empreinte au manifeste de la release. Tu peux également utiliser ton gestionnaire de paquets graphique. Le paquet a été qualifié en installation locale ; il ne s'agit pas d'un dépôt APT signé.

### Faut-il installer Java ?

**Non, pas pour lire tes fichiers locaux.** Java 21 ou une version compatible supérieure est nécessaire uniquement pour les Sources web reposant sur Suwayomi. L'OCR et certaines fonctions facultatives dépendent également des moteurs, langues et runtimes disponibles sur ton système.

## 🌙 Commencer à lire

1. **Ouvre Sawa.** Crée ou utilise ton profil principal.
2. **Ajoute un dossier de bibliothèque** (catégorie) où se trouvent tes œuvres.
3. **Laisse le scan se terminer.** Sawa construit son catalogue à partir de tes fichiers.
4. **Choisis une œuvre puis un chapitre.** Tu peux lire immédiatement.
5. **Personnalise ton expérience.** Interface, thème, sens de lecture, zoom, collections et favoris sont là quand tu en as besoin.

Tu peux commencer avec un seul dossier. Sawa n'exige aucun compte en ligne pour la lecture locale et ne fournit pas de bibliothèque d'œuvres commerciales prête à lire : ajoute uniquement des contenus auxquels tu as légalement accès.

## 🌠 Ce que Sawa sait faire

| | Fonction | Pourquoi c'est utile |
| --- | --- | --- |
| 📖 | Lecteur et onglets | Lire plusieurs œuvres avec une reprise indépendante, en page simple, double ou Webtoon. |
| 🗂️ | Bibliothèque et identité | Scanner, rechercher, filtrer, gérer éditions, alias, favoris, tags et couvertures. |
| 🪄 | Collections intelligentes | Retrouver les séries en cours, presque terminées ou délaissées ; recevoir des suggestions locales expliquées. |
| 🧩 | Chapitres manquants | Distinguer une rupture de numérotation d'un manque confirmé par un catalogue compatible avec l'édition et la langue. |
| 📁 | Organisateur de fichiers | Simuler renommages et déplacements, confirmer puis récupérer les opérations selon le journal. |
| 🔮 | Sawa Vision | Guider la lecture case par case, corriger la détection et améliorer les images sans remplacer l'original. |
| 👤 | Profils | Partager les mêmes fichiers physiques tout en gardant progression et préférences personnelles. |
| 📊 | Statistiques | Consulter temps actif, activité, calendrier, tendances et export CSV à partir des données collectées. |
| 🌐 | Bibliothèque connectée | Accéder aux catalogues externes, connecter des comptes de suivi et vérifier les nouveaux chapitres. |
| 🔒 | Confidentialité | Coffre avec PIN, verrouillage d'urgence, incognito et contrôle de visibilité dans l'application. |
| 🛠️ | Entretien | Diagnostics, vérification des archives, corbeille, sauvegarde et restauration. |

<details>
<summary><strong>📖 Lecture, immersion et accessibilité</strong></summary>

- Lecture de gauche à droite ou de droite à gauche (manga), navigation paginée ou défilement Webtoon.
- Zoom, ajustement, recadrage, mode immersif, tourne-page automatique et défilement réglable.
- Onglets, file de lecture, historique, signets et annotations.
- Raccourcis clavier, commandes manette, options de contraste et de mouvement réduit.
- Panneau de texte OCR quand le moteur et la langue sont disponibles ; la qualité dépend de l'image.

</details>

<details>
<summary><strong>🗂️ Organisation, métadonnées et complétude</strong></summary>

- Catégories, recherche, tags, filtres, collections à règles, édition des métadonnées et couvertures.
- Rapprochement des éditions, détection de doublons possibles et conservation des références après déplacement.
- Support ComicInfo et export CBZ ; vérification d'intégrité des archives.
- Comparaison de complétude avec MangaDex lorsque l'édition et la langue peuvent être associées de façon fiable.
- Renommage à partir de modèles et déplacements avec simulation, confirmation et procédures de récupération.

</details>

<details>
<summary><strong>🔮 Sawa Vision : améliorer sans détruire</strong></summary>

- Détection et ordre des cases RTL/LTR pour le guidage, avec correction manuelle persistante.
- Contraste, marges, bruit, redressement et séparation des doubles pages.
- Variantes classiques et modèle local ONNX facultatif de restauration des détails et des traits.
- Comparaison avec la page originale, traitement par lots et annulation.

Les originaux sont préservés. Vision est une aide à la lecture, pas une promesse de restauration parfaite. La détection a notamment été évaluée sur un corpus synthétique original.

</details>

<details>
<summary><strong>👤 Profils, statistiques et confidentialité</strong></summary>

Les fichiers peuvent être communs, mais les favoris, historique, progression, préférences, collections, statistiques et comptes connectés restent propres au profil. Le calendrier et le bilan de l'année civile reflètent l'activité réellement observée depuis la collecte, pas l'intégralité des lectures antérieures.

Le Coffre privé masque les contenus dans Sawa ; le PIN n'est pas un chiffrement des fichiers manga sur le disque. Pour une protection physique, utilise les droits et le chiffrement de ton système. L'incognito et le coffre sont pris en compte dans les parcours documentés de recherche, suggestions et statistiques.

</details>

## 🌍 Connecter ta bibliothèque

Les services sont facultatifs : la lecture locale reste indépendante d'un compte cloud. Dans **Sources → Bibliothèque connectée**, configure les services que tu utilises.

| Service | Ce qu'il apporte |
| --- | --- |
| AniList & MyAnimeList | Association de séries, progression, volumes, statuts, notes, file hors ligne et résolution de conflits. |
| Suwayomi | Sources web compatibles, recherche et import de chapitres autorisés ; nécessite Java 21+. |
| OPDS, Kavita, Komga | Catalogue distant, lecture ou téléchargement selon les capacités du serveur et les droits du compte. |
| WebDAV | Accès aux publications compatibles dans le dossier configuré. |
| NAS / SMB | Ajoute le chemin du partage réseau monté par ton système comme catégorie locale. |

Les deux services de suivi ont passé des essais OAuth réels de **connexion, écriture de progression et relecture indépendante**, depuis les services Sawa avec un profil isolé. Les autres champs et conflits ont été testés sur des réponses contrôlées. Une application OAuth autorisée et correctement configurée est nécessaire ; ces essais ne garantissent pas qu'un client public soit déjà configuré pour chaque utilisateur.

Le centre de mises à jour recherche les nouveautés des séries associées à des sources actives, selon tes préférences de langue et de source. Il présente les résultats avant l'import. Sawa ne possède ni cloud propre ni synchronisation complète entre appareils.

[Configurer une bibliothèque connectée](docs/architecture/CONNECTED_LIBRARY.md)

## 🎨 Trois interfaces, un même lecteur

Choisis indépendamment l'interface et le thème. Les trois interfaces partagent le moteur de lecture.

| **Horizon** | **Classique** | **Kavita** |
| --- | --- | --- |
| Une bibliothèque moderne et visuelle. | L'interface historique, familière et pratique. | Une présentation plus dense, inspirée de Kavita. |
| <a href="docs/screenshots/sawa-5.1-horizon-library.png"><img src="docs/screenshots/sawa-5.1-horizon-library.png" alt="Horizon"></a> | <a href="docs/screenshots/sawa-5.1-classic-library.png"><img src="docs/screenshots/sawa-5.1-classic-library.png" alt="Classique"></a> | <a href="docs/screenshots/sawa-5.1-kavita-reader.png"><img src="docs/screenshots/sawa-5.1-kavita-reader.png" alt="Lecteur Kavita"></a> |

## 📦 Formats compatibles

| Type | Formats |
| --- | --- |
| Dossiers | Dossiers d'images |
| Archives | CBZ, ZIP, CBR, RAR, CB7, 7z |
| Documents | PDF, EPUB illustré à mise en page fixe |
| Images | JPG/JPEG, PNG, WebP, GIF, BMP, AVIF, JFIF, SVG, TIFF simple page (selon le moteur) |

Les archives chiffrées, RAR multivolumes, RAR4 solides, certaines variantes de compression, EPUB ajustables et TIFF multipages restent hors périmètre.

## 💾 Mettre à jour sans perdre sa bibliothèque

La 6.0.0 reprend et fait évoluer les données de la 5.0.2. Une mise à niveau installée vers le candidat de développement a été testée, ainsi que plusieurs migrations historiques, mais **une sauvegarde préalable reste indispensable**.

1. Ferme Sawa après la fin des opérations en cours.
2. Sauvegarde l'espace de données Sawa complet et, séparément, les fichiers manga d'origine. Conserve aussi le journal et les dossiers de récupération de l'organisateur si tu l'utilises.
3. Garde l'ancien installateur. Installe la nouvelle version, ouvre ton profil et vérifie catalogue, favoris, position et annotations.
4. En cas de problème, ferme Sawa, sauvegarde l'état actuel et restaure une copie de l'instantané d'avant mise à jour avec la version correspondante. Ne réutilise pas directement une base migrée dans une ancienne version.

[Notes 6.0.0](docs/distribution/6.0.0-fr.md) · [Migration](docs/migration/DATA_MIGRATION.md) · [Retour arrière](docs/migration/ROLLBACK_PROCEDURES.md)

## 🛠️ Pour les curieux et les développeurs

<div align="center">
  <img alt="Electron" src="https://img.shields.io/badge/Electron-191970?style=flat-square&logo=electron&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React-20232a?style=flat-square&logo=react">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white">
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=node.js&logoColor=white">
  <img alt="Rust" src="https://img.shields.io/badge/Rust-CE422B?style=flat-square&logo=rust&logoColor=white">
  <img alt="SQLite" src="https://img.shields.io/badge/SQLite-003b57?style=flat-square&logo=sqlite">
  <img alt="Python" src="https://img.shields.io/badge/Python-R%26D-3776ab?style=flat-square&logo=python&logoColor=white">
  <img alt="ONNX" src="https://img.shields.io/badge/ONNX-Optionnel-665caa?style=flat-square">
  <img alt="Suwayomi JVM" src="https://img.shields.io/badge/Suwayomi-JVM-f8a44c?style=flat-square">
</div>

Sawa est un monorepo modulaire hybride. Electron reste le socle desktop ; le cœur ne nécessite pas une réécriture complète dans une autre technologie.

```mermaid
flowchart TD
    UI["React · Horizon / Classique / Kavita"] --> IPC["Preload + IPC contrôlé"]
    IPC --> Main["Electron main · Node.js / JS · TS"]
    Main --> Domain["Contrats, services et domaine"]
    Domain --> Data["SQLite Core 3 · données personnelles"]
    Domain --> Jobs["Orchestrateur + workers"]
    Jobs --> Native["Rust / Node-API · archives"]
    Jobs --> Vision["Filtres classiques + ONNX optionnel"]
    Domain --> Providers["OPDS · WebDAV · OAuth"]
    Providers --> JVM["Suwayomi / JVM · sources web"]
    Domain --> Future["Contrats Sawa Connect · serveur non livré"]
```

- **Rust** intervient progressivement via Node-API pour les opérations d'archives pertinentes.
- **SQLite Core 3** est l'autorité des états personnels et de la progression ; les index dérivés et le catalogue gardent leurs propres mécanismes de stockage/reconstruction.
- **Python** sert à la recherche et aux expérimentations Vision. L'inférence locale facultative utilise ONNX.
- **Java/JVM** reste limité au runtime Suwayomi.
- **Sawa Connect** dispose d'une préparation architecturale ; aucun serveur, client mobile ou service cloud Sawa n'est livré.

### Lancer les sources

Environnement de référence : Node.js 22.20.0 ; Rust 1.93 minimum pour le workspace natif. Prévois les outils de compilation de ton OS (MSVC sous Windows, C++/Make/Python sous Linux).

```bash
git clone https://github.com/sawahiroo/Sawa-manga-reader.git
cd Sawa-manga-reader
npm ci
npm exec --no -- install-electron
npm run build:native
npm run dev
```

| Commande | Utilité |
| --- | --- |
| `npm test` | Tests Vitest |
| `npm run typecheck` | Vérification TypeScript |
| `cargo test --locked --workspace` | Tests Rust |
| `npm run build:web` | Compilation de l'interface |
| `npm run dist:exe` / `npm run dist:linux` | Paquets Windows / Debian sur l'environnement approprié |

[Guide de développement](docs/development/DEVELOPMENT_GUIDE.md) · [Architecture](docs/architecture/CURRENT_ARCHITECTURE.md) · [Roadmap](docs/roadmap/ROADMAP.md) · [Registre des fonctionnalités](docs/roadmap/FEATURE_REGISTRY.md)

## 🛡️ Ce qu'il faut savoir

La qualification du 18 décembre 2026 du candidat 5.1.0, avant le choix du numéro public 6.0.0, comptait **64 tâches validées sur 64**, 578 tests Vitest, 9 tests Rust, 94 scénarios Electron Windows depuis les sources réussis et 4 scénarios de performance Windows réussis. Les essais installés Windows et Mint sont documentés séparément. Cela ne représente ni une couverture de code de 100 %, ni une garantie d'absence de bugs.

- Des ralentissements demeurent possibles en endurance intensive et sur les très grandes bibliothèques (notamment 10 000 œuvres avec tâches concurrentes).
- L'assistant Windows en mode tous utilisateurs attend une validation interactive complète du consentement UAC ; le retrait de l'assistant a laissé deux raccourcis inactifs dans la campagne de référence.
- L'OCR et la détection de cases peuvent être imprécis ; les fonctions vocales, CUDA/CoreML et la synchronisation complète entre appareils ne sont pas qualifiés ou restent reportés.
- Les services distants dépendent de leur disponibilité, de leurs droits et de leur configuration.
- Les fonctions de confidentialité de Sawa ne remplacent pas le chiffrement du système. Les fonctions connectées communiquent avec les services configurés.

[Limites connues](docs/testing/KNOWN_ISSUES.md) · [Qualification finale](docs/audit/FINAL_RELEASE_READINESS.md) · [Tests](docs/testing/TEST_RESULTS.md) · [Fonctionnalités reportées](docs/roadmap/DEFERRED_FEATURES.md)

## ⭐ Soutenir Sawa

Si Sawa te plaît, une simple [étoile sur GitHub](https://github.com/sawahiroo/Sawa-manga-reader) me fait plaisir. C'est tout. 💜

Pour signaler un bug, indique la version, ton système, les étapes de reproduction et ce que tu attendais. Évite de partager des fichiers privés, tes bases de données, des jetons OAuth ou des identifiants dans les [Issues](https://github.com/sawahiroo/Sawa-manga-reader/issues).

## 📜 Licence et crédits

La licence du code propre à Sawa reste à définir. La publication du dépôt ne constitue pas une autorisation générale de réutilisation ou de redistribution. L'installateur comporte ses conditions d'utilisation : [notice](build/LICENSE.txt). Les dépendances et ressources tierces conservent leurs licences respectives.

Merci aux projets Electron, React, SQLite, Rust et à l'écosystème Suwayomi/Mihon, ainsi qu'à Kavita pour l'inspiration d'interface. L'interface Sawa inspirée de Kavita est réimplémentée dans le projet.

[Notices et licences tierces](THIRD_PARTY_NOTICES.md).

---

<div align="center">
  <strong>Made for my own library. Shared with yours.</strong><br>
  Créé par <strong>Sawahiro</strong> 🌌
</div>
