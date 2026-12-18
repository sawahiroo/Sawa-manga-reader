# Qualification des installateurs de Sawa 5.1.0

La qualification Windows s’exécute dans `Sawa-Win2025-Phase8-QA-20261213`, une VM jetable Windows Server 2025 Desktop x64, build 26100. Les bibliothèques et profils sont synthétiques. Le système conserve `EnableLUA=1`, `ConsentPromptBehaviorAdmin=5` et `PromptOnSecureDesktop=1`.

## Candidat Windows après correction de la réconciliation du 17 décembre 2026

Les deux installateurs x64 portent le statut Authenticode `NotSigned`. Ils se trouvent dans `release/phase8/qa-fix-reconcile/windows`.

| Installateur | SHA-256 |
| --- | --- |
| NSIS standard x64 | `768f584f135e30f99d5e20b83cc6b0b7080a2c88c1586af841f63a22f407d058` |
| Assistant Sawa x64 | `541637aec7ba9f986a4d211418bb1cfbb970bb3b64b0c159817d00b0a407bd82` |

Les archives `app.asar` des deux builds incluent les modifications de `electron/main.cjs` et de `libraryScanner.cjs` pour la réconciliation des grandes bibliothèques. Les deux archives contiennent également les fichiers d’identité et d’OAuth ainsi que les bundles JS et CSS qualifiés. Les comparaisons des 18 empreintes figurent dans `guest-qa-reconcile-embedded-source.log`.

Le NSIS `768F584F…` a effectué la mise à niveau installée de la version publique 5.0.2 vers 5.1.0. La version installée retrouve le favori, la reprise 2/4 et le SHA-256 de l’image originale avec les backends SQLite actifs. Le registre HKCU, le raccourci et le manifeste de dix fichiers installés ont été vérifiés sur la mise à niveau et sur une installation fraîche. Les neuf essais depuis cette installation passent, notamment les archives ZIP et natives Unicode avec seuils de ressources, les trois interfaces OPDS, SQLite, Sharp et le coffre Windows. Le retrait a supprimé l’exécutable, le raccourci et l’entrée d’installation et a conservé le marqueur synthétique du profil. Journaux locaux `guest-qa-reconcile-Standard*` et `guest-qa-reconcile-standard-post-uninstall.log`.

Le wrapper `541637AE…` a ouvert l’assistant avec ses quatre notices. Après reprise depuis l’assistant extrait, les deux essais d’interface et d’installation pour l’utilisateur courant passent. Le binaire installé dans un dossier avec espaces et caractères japonais démarre et analyse une bibliothèque Unicode. Le registre HKCU, le raccourci et les dix empreintes du manifeste ont été vérifiés. Les quatre essais depuis le binaire installé passent et couvrent la migration historique, l’import, les archives natives, SQLite, Sharp et le coffre Windows. Le retrait par le backend silencieux a supprimé le binaire et l’entrée de l’assistant après vérification de ses notices de désinstallation. Le contrôle de ce retrait retrouve deux raccourcis du menu Démarrer dont les cibles ont été supprimées. Journaux locaux `guest-qa-reconcile-CustomUser*` et `guest-qa-reconcile-customuser-post-uninstall.log`.

Le même wrapper a déclenché `consent.exe` lors du parcours machine dans la session console. La capture de la VM sans interface est restée sur le bureau sous-jacent malgré la demande de rafraîchissement du mode vidéo. La console distante a laissé le dialogue inaccessible jusqu’à expiration du délai de 120 secondes. Le scénario de vérification de l’interface passe. Le scénario d’installation machine s’arrête après le déclenchement de l’UAC avec ses politiques actives. La VM ne contient aucune entrée d’installation HKLM après l’essai. L’installation en portée machine, son premier lancement et le retrait via l’interface de désinstallation restent à qualifier. Journaux locaux `guest-qa-reconcile-CustomMachine*` et `guest-qa-reconcile-machine-consent.log`.

## Candidat Windows avant correction de la réconciliation du 17 décembre 2026

Les deux installateurs x64 reconstruits avec les corrections du grand catalogue et de l’interface Classique portent le statut Authenticode `NotSigned`. Ils se trouvent dans `release/phase8/qa-fix/windows`.

| Installateur | SHA-256 |
| --- | --- |
| NSIS standard x64 | `a8f25f83928479d46594d520664fa200557603d91196b37976b88066c3d7dd39` |
| Assistant Sawa x64 | `ce013aa2ce6f3cebae2b1dc067dd8f30a1adf2ed2c04ce1768dab13433c6f862` |

Les archives `app.asar` standard et personnalisée contiennent les trois fichiers d’identité corrigés, le garde OAuth et les bundles JS et CSS du renderer. Leurs empreintes correspondent au code et au build renderer de la qualification dans `guest-qa-fix-embedded-source.log`.

Le NSIS `A8F25F83…` a passé la mise à niveau installée depuis la version publique 5.0.2. L’ouverture à froid a conservé le favori, la reprise 2/4 et le SHA-256 de l’image, avec les deux backends SQLite actifs en 5.1.0. Les contrôles d’installation ont retrouvé la version HKCU, le raccourci résolu vers le binaire et les dix empreintes du manifeste après la mise à niveau et après l’installation fraîche. Les neuf essais du binaire installé passent, dont les archives ZIP et natives, OPDS dans les trois interfaces ainsi que SQLite, Sharp et le coffre Windows. Le retrait a supprimé l’exécutable et l’entrée d’installation. Journaux locaux `guest-qa-fix-Standard*`.

Le wrapper `CE013AA2…` a lancé sa fenêtre et fourni les quatre notices attendues. Deux essais ont vérifié l’assistant extrait et l’installation pour l’utilisateur courant avec un chemin Unicode, le registre HKCU, le raccourci et le premier scan. Les dix fichiers du manifeste correspondent aux fichiers installés. Quatre essais partant du binaire installé passent, dont la migration historique, l’import, les archives natives, SQLite, Sharp et DPAPI. Le backend silencieux a retiré l’exécutable et l’entrée de l’assistant après vérification de ses notices de désinstallation. Journaux locaux `guest-qa-fix-CustomUser*`.

L’essai machine de ce même assistant a déclenché `consent.exe` depuis le parcours d’élévation. La capture de la VM est restée sur le bureau sous-jacent et le délai d’attente de l’assistant a expiré avant la validation du consentement. Cette tentative couvre le déclenchement de l’UAC. Le passage dans HKLM et l’ouverture du binaire en portée machine restent à vérifier. Journal local `guest-qa-fix-CustomMachine-console.log`.

## Candidat du 16 décembre 2026

Les deux installateurs ont été reconstruits à partir des sources de la branche `codex/sawa-architecture-migration` au-dessus de `64623dfe`. Les archives des applications standard et personnalisée embarquent le garde OAuth dont l’empreinte correspond au fichier courant. Les deux installateurs portent le statut Authenticode `NotSigned`.

| Installateur | SHA-256 |
| --- | --- |
| NSIS standard x64 | `58f6c42a815e5a97ea53c83b176532b1e75c21e1a22d738c837d40c7012650c8` |
| Assistant Sawa x64 | `caed0f4a31d30cadb9fa7ca1ca44eeffb4d076bc19fa8c850405fce597254ad9` |

Les deux applications contiennent les notices générales, les licences Rust, Geist et Suwayomi. L’empreinte du JAR correspond à Suwayomi Server v2.4.2373. L’assistant comporte les textes de licence des trois polices qu’il emploie. L’archive de l’assistant contient zéro entrée de la police Starlight Rune. [Notices tierces](../../THIRD_PARTY_NOTICES.md) · [Suwayomi Server v2.4.2373](https://github.com/Suwayomi/Suwayomi-Server/releases/tag/v2.4.2373)

Les essais du 17 décembre avec ces mêmes empreintes ont ouvert l’assistant depuis le wrapper `CAED0F4A…` et vérifié ses notices. Après fermeture du wrapper, l’assistant extrait a passé deux scénarios d’interface et d’installation pour l’utilisateur courant. Le chemin avec espaces et caractères japonais, le registre HKCU, le raccourci et le premier scan d’une bibliothèque Unicode ont été vérifiés. Quatre essais partent du binaire installé et couvrent la migration, l’import, les archives natives, SQLite, Sharp et le coffre Windows. Le manifeste des fichiers installés et les notices du désinstalleur ont été comparés. Le retrait par le backend silencieux a supprimé l’exécutable et l’entrée HKCU de l’assistant. Ce parcours a laissé un raccourci de test du menu Démarrer pointant vers l’exécutable absent. Le raccourci a été retiré dans la VM pour isoler l’essai du NSIS standard.

Le NSIS standard `58F6C42A…` a passé la mise à niveau installée depuis la version publique 5.0.2. Le test a retrouvé le favori, la reprise 2/4, l’empreinte de l’image originale et les données de profil sous SQLite. Après retrait, le même installateur a produit une installation fraîche dont les neuf essais passent. Ils couvrent les migrations, les archives ZIP et natives avec chemins Unicode, OPDS dans les trois interfaces, SQLite, Sharp et DPAPI. Le registre HKCU, le raccourci et le manifeste de dix fichiers installés ont été vérifiés. Le second retrait a supprimé l’exécutable et l’entrée d’installation. Journaux locaux `guest-20261217-isolated-Standard*` et `guest-20261217-CustomUser*`.

## Preuves du candidat du 13 décembre 2026

Le NSIS standard `CA8ADB…` a effectué une mise à niveau de la version publique 5.0.2 vers 5.1.0 avec conservation d’un favori, de la position de lecture 2/4 et de l’empreinte de l’image de test. L’installation fraîche a passé neuf scénarios depuis le binaire installé. La désinstallation standard a retiré l’exécutable et l’enregistrement de cette installation.

Le wrapper `CE68F2…` a démarré la fenêtre de son assistant sous Windows. La fermeture de ce premier lancement a rendu le code 0. Un nouveau lancement de l’assistant extrait a passé les contrôles d’interface et d’installation pour l’utilisateur courant. Quatre essais ont ensuite passé sur le binaire installé. Ils ont vérifié le profil historique, l’import d’une bibliothèque vierge, les archives natives et SQLite, Sharp et DPAPI. Les empreintes des fichiers installés correspondent au manifeste de ce build.

Les journaux locaux de ces essais et des reconstructions se trouvent dans `release/phase8/windows/logs`.

## Candidat Debian 5.1.0 du 17 décembre 2026

Le paquet amd64 reconstruit après correction de la réconciliation du scan pèse 344 484 764 octets et porte l’empreinte SHA‑256 `ea024ea938355eebd060f98b85d747bb98774d2ac50cbb4b576076cf238691b8`. Son `app.asar` installé porte l’empreinte `06e0a363fbe0cb6cc1f770dc1f908d076f42e3bdd2ce0d3ba12dd43fd7852534`. Les fichiers embarqués du processus principal, du scanner et du worker d’identité correspondent octet pour octet aux sources de la qualification. Le paquet conserve les quatre notices tierces et passe le contrôle des droits d’écriture.

Sur la VM jetable Mint 22.3 avec Cinnamon 6.6.4 et X11, l’installation APT fraîche passe `dpkg -V`. Le lanceur du menu ouvre Sawa dans la session non privilégiée à 1 280 × 800. Le renderer observé affiche `NoNewPrivs: 1` et `Seccomp: 2` et ses arguments ne contiennent pas `--no-sandbox`. La fenêtre affiche la bibliothèque vierge après le premier démarrage. Deux essais depuis le binaire installé dans la session Cinnamon passent ensuite, avec migration d’un profil historique et import d’une bibliothèque vierge suivi de l’ouverture d’un chapitre.

Sous Mint 22.3 avec Xvfb, onze essais installés passent sur la lecture, les archives Unicode, la migration et la reprise Webtoon dans les trois interfaces. L’analyse explicite de 5 000 œuvres aux métadonnées identiques produit 256 suggestions d’éditions en 3,748 s. Les 31 appels de contrôle au processus principal aboutissent pendant l’analyse avec 228,8 ms au p95 et 320,8 ms au maximum. Le correctif de largeur de Classique est actif à 1 160 px. Le cycle de mise à niveau et retour arrière avec 5.0.2 confirme la restauration des sept fichiers du snapshot ainsi que la conservation du favori, des collections, de la position de lecture et de l’empreinte de l’image. La réinstallation finale de 5.1.0 réussit.

Huit essais complémentaires sur l’artefact installé passent avec Suwayomi, Vision sur CPU et l’OCR français. La désinstallation APT retire le binaire, le lanceur et le lien système. L’empreinte de la base SQLite et celle de l’image témoin sont inchangées.

L’artefact, les preuves et la capture Cinnamon sont conservés dans `release/phase8/linux/scan-worker-candidate`.

## Preuves du candidat Debian avec worker d’identité, avant correction du scan

Le paquet amd64 reconstruit pèse 344 488 380 octets et porte l’empreinte SHA‑256 `3a3ad2df2bb45a0caf1d3f7f640eba32a117f456508682c3b25a077a5750a623`. Le `app.asar` installé porte l’empreinte `97db90e32c59159d23381aa57846917c97724bc3ed00f35d7c31bedf23c31e8e`. Les trois sources du worker et du service d’identité dans l’archive correspondent octet pour octet aux entrées du build. La feuille Classique compilée embarque la règle de largeur maximale de 1 200 px et le renderer installé applique cette règle à 1 160 px. Le JAR et les quatre notices restent présents. Le paquet passe `dpkg -V` et le contrôle des droits d’écriture.

L’installation APT fraîche sous Mint 22.3 avec Xvfb passe à nouveau onze essais de migration et de lecture dans les trois interfaces. L’analyse explicite d’une bibliothèque synthétique de 5 000 œuvres aux métadonnées identiques rend 256 propositions d’éditions en 6,068 s. Les 53 appels de contrôle au processus principal aboutissent pendant l’analyse avec 37,0 ms au p95 et 415,5 ms au maximum. Le cycle APT avec 5.0.2 confirme la mise à niveau et le retour arrière depuis le snapshot de sept fichiers. Les deux backends SQLite sont actifs en 5.1.0. Le favori, les deux collections, la page 2 sur 4 et l’empreinte de l’image sont conservés.

Huit essais complémentaires repassent sur ce paquet dans le même environnement Mint avec Xvfb. Ils couvrent le démarrage et l’arrêt du JAR Suwayomi avec Java 21 et des réponses MangaDex simulées, six parcours Vision avec ONNX CPU et l’OCR français avec Tesseract 5.3.4. La désinstallation APT retire de nouveau le binaire, le lanceur et le lien système. L’empreinte de la base SQLite et celle de l’image témoin sont inchangées.

L’artefact et les preuves locales sont dans `release/phase8/linux/identity-worker-candidate`. La session Cinnamon et la preuve de sandbox qui suivent portent sur le paquet du 16 décembre.

## Preuves du candidat Debian 5.1.0 du 16 décembre 2026

Le paquet amd64 `Sawa-5.1.0-amd64.deb` porte l’empreinte SHA‑256 `19513fc49a3514637bed5882f588faf16bc228ba43c86ebede8ac36068c7ffe4`. Une installation fraîche dans la VM jetable Linux Mint 22.3 avec Cinnamon 6.6.4 et X11, 2 vCPU et 10 240 Mio de RAM, a fourni un `app.asar` d’empreinte `2d90ced1bbdd59127e0463e81a37337263cebd199bd16525c59e2df32cc993d7`. La vérification `dpkg -V` est revenue sans écart. L’archive Java et les quatre notices tierces sont présentes et aucun fichier installé n’est accessible en écriture à tous les utilisateurs. Les modes ont été remis à 0644 sur le système de fichiers Linux avant l’empaquetage des ressources qui provenaient du montage Windows.

Le lanceur du menu Cinnamon ouvre le paquet en session utilisateur. Le renderer observé affiche `NoNewPrivs: 1` et `Seccomp: 2` et se lance sans l’option `--no-sandbox`. Huit scénarios avec le binaire installé dans cette session passent, dont la migration du profil, l’import et la lecture d’une bibliothèque vierge, les archives ZIP et natives avec noms Unicode et limites, l’EPUB fixe avec AVIF et WebP, les pages et le PDF dans les trois interfaces. Une campagne complémentaire en conteneur Mint 22.3 avec Xvfb passe onze scénarios, dont la reprise de deux positions Webtoon distinctes après changement d’onglet et redémarrage dans les trois interfaces.

Le cycle APT de la VM `5.0.2 → 5.1.0 → 5.0.2` a conservé six séries, un favori, deux collections et la page 2 sur 4. La lecture en 5.1.0 a confirmé les deux backends SQLite actifs. Pour le retour arrière, l’application 5.0.2 a relu une restauration isolée portant les sept fichiers du snapshot contrôlé. L’empreinte de l’image de test correspond avant et après. Le paquet 5.1.0 a été réinstallé en fin de cycle. Le journal de la VM et les deux suites retournent 0.

Le 17 décembre, une désinstallation APT du même paquet dans un conteneur jetable Linux Mint 22.3 avec Xvfb a retiré le binaire, le lanceur de bureau et le lien système. La base SQLite générée en ouvrant la bibliothèque de test et l’image d’origine conservent leurs empreintes SHA‑256. APT retourne 0 après les avertissements de nettoyage du lien par `update-alternatives`.

Une suite complémentaire Mint 22.3 sous Xvfb valide huit essais sur cet artefact le 17 décembre. Le JAR Suwayomi fourni démarre avec Temurin 21.0.13.1 en boucle locale. Il importe le chapitre de test octet pour octet, trouve une mise à jour dans les réponses MangaDex simulées et s’arrête sur demande. Les six essais Vision couvrent les trois interfaces, l’annulation, les sources CBZ et PDF, l’incognito et le modèle ONNX sur CPU avec préservation des originaux. Tesseract 5.3.4 en français passe le scénario OCR. Le taux d’erreur caractères mesuré est de 0 % sur le texte net et le lettrage tourné, 68,9 % sur les bulles à lire de droite à gauche et 100 % sur le texte à faible contraste. La session ne dispose d’aucune voix française locale.

Les preuves locales se trouvent dans `release/phase8/linux/logs`, notamment `mint-release-final-cinnamon.log`, `mint-release-final-smoke.json`, `mint-release-final-pdf.json`, `mint-release-final-xvfb.log`, `mint-release-final-xvfb-uninstall.log` et `mint-release-final-xvfb-runtimes.log`.
