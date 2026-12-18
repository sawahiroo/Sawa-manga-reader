# Qualification finale de Sawa 5.1.0

## Résumé exécutif

Le candidat local provient de `codex/sawa-architecture-migration`, sur le commit `64623dfe6a929b227f20813dc358d65d8f2b74bb` et les modifications de qualification du dossier de travail. Les paquets reconstruits le 17 décembre 2026 reprennent les corrections de consentement et de distribution du 16. Ils ajoutent le traitement borné des suggestions d'éditions dans le worker d'identité, l'index de rapprochement des scans et la correction du bandeau de Classique. La référence historique est Sawa 5.0.2 (`12ae440`). Les profils et médias de qualification sont synthétiques.

La parité, les migrations de données, la confidentialité et les budgets Windows disposent de preuves locales. La campagne finale complète les preuves d'installation, les mesures et la documentation publique. Les canaris OAuth AniList et MyAnimeList valident l’écriture et la relecture de progression. [Parité fonctionnelle](FEATURE_PARITY.md) · [Résultats](../testing/TEST_RESULTS.md) · [Qualification OAuth](../testing/TRK_001_LIVE_QUALIFICATION.md)

## Architecture finale

Electron héberge les fenêtres, le preload explicite, l'IPC autorisé et les services locaux. React partage le moteur de lecture entre Horizon, Classique et Kavita. Les contrats et modules de domaine évoluent vers TypeScript. Les modules JavaScript historiques restent actifs aux frontières de transition. Le Core 3 SQLite détient les états personnels et la progression. Le catalogue et les index dérivés conservent leurs formats particuliers et leurs mécanismes de reconstruction.

L'orchestrateur et les workers bornent les tâches lourdes. Rust par Node-API couvre les opérations d'archives retenues avec repli CBZ. Suwayomi reste le runtime JVM de Sources, lancé à la demande. Vision associe traitements classiques et inférence ONNX locale facultative. Les contrats d'accès et événements versionnés préparent Sawa Connect. Le serveur distant et la synchronisation entre appareils figurent dans les reports. [Modules](../architecture/MODULE_MAP.md) · [Architecture effective](../architecture/CURRENT_ARCHITECTURE.md) · [Architecture cible](../architecture/TARGET_ARCHITECTURE.md) · [Reports](../roadmap/DEFERRED_FEATURES.md)

## Fonctionnalités

L'audit rattache les fonctions historiques et les treize fonctions du mandat à leurs points d'entrée, stockage, droits et preuves. Il couvre bibliothèque, recherche, onglets, lecteur paginé et Webtoon, favoris, coffre, incognito, OCR et reprise. Les nouveaux parcours incluent guidage et restauration Vision, collections et recommandations, complétude par édition et langue, organisation physique, formats supplémentaires, suivi externe, centre de mises à jour, accès aux bibliothèques distantes, statistiques, profils et commandes de lecture. Les preuves de suivi réel, les moteurs OCR selon l'OS et le périmètre des archives dépendent des limites de chaque contrôle. [Matrice des fonctions](FEATURE_PARITY.md) · [Registre](../roadmap/FEATURE_REGISTRY.md) · [Limitations](../testing/KNOWN_ISSUES.md)

### Interfaces et accessibilité

Trois captures Electron montrent Horizon et Classique en bibliothèque et Kavita en lecture à 1440 × 990. Les fenêtres utilisent les ressources originales de la fixture et des espaces distincts. Douze captures supplémentaires couvrent bibliothèque et lecteur dans les trois interfaces à des facteurs Chromium de 1,25 et 1,50. Les lecteurs passent de la page 1 à 2 puis reviennent à 1 au clavier. Le rognage de la barre d'outils de Classique du 16 décembre a été corrigé. Les huit commandes réapparaissent dans la fenêtre native corrigée à 1 160 pixels CSS, panneau latéral ouvert ou replié. Les vérifications antérieures couvrent focus, mouvement réduit, OCR, UI Automation et manette virtuelle sur Windows. Les facteurs d'échelle du système Mint restent à qualifier. [Horizon](../screenshots/sawa-5.1-horizon-library.png) · [Classique](../screenshots/sawa-5.1-classic-library.png) · [Kavita](../screenshots/sawa-5.1-kavita-reader.png) · [Affichage et clavier](../testing/FINAL_PERFORMANCE_QUALIFICATION.md#affichage-et-clavier-à-deux-facteurs-déchelle) · [Limites](../testing/KNOWN_ISSUES.md)

## Tests

| Suite ou campagne | Résultat et portée |
| --- | --- |
| Vitest final | 578 sur 578 dans 131 fichiers avec archives natives, ONNX CPU et DirectML. Les tests de migration, erreurs d'écriture, sécurité, suivi, Vision, notices et rapprochement d'identités en font partie. |
| TypeScript et Rust | `npm run typecheck` réussi. 9 tests Rust réussis, dont 5 pour CBZ et 4 pour les formats complémentaires. |
| Electron Windows depuis les sources | 94 scénarios réussis sur 99 après les deux correctifs du 17 décembre. Quatre essais sont réservés aux paquets et un essai SMB cible Linux. La campagne utilise les trois interfaces, WinRT OCR, Windows UI Automation, Suwayomi et Vision avec ONNX CPU. |
| Electron Mint sur le binaire installé | Le paquet final `ea024ea…` passe deux essais dans Cinnamon avec lancement depuis le menu et sandbox active. Il passe onze essais sous Xvfb, huit essais de runtimes, la charge de 5 000 œuvres, le retour APT à 5.0.2 et la désinstallation avec contrôle d'intégrité. |
| NSIS standard Windows installé | Le paquet final `768f584…` passe la mise à niveau depuis 5.0.2, l'installation fraîche, neuf essais installés et le retrait. Le favori, la reprise 2/4 et le SHA-256 de l'image sont conservés. Les archives, SQLite, Sharp, DPAPI et OPDS passent sur le binaire installé. |
| Assistant Windows installé | Le wrapper final `541637a…` ouvre son assistant. Deux essais de l'assistant extrait vérifient le parcours utilisateur, le dossier Unicode, l'inscription HKCU et le premier scan. Quatre essais sur le binaire installé passent. Le retrait par le backend supprime le programme et l'entrée HKCU et laisse deux raccourcis inactifs. |
| Services de suivi | Contrats, simulation réseau et file testés. Retour OAuth, compte, écriture de progression et relecture indépendante confirmés sur AniList et MyAnimeList. |

Les résultats comptent des scénarios exécutés. La campagne ne publie pas de taux global de couverture de lignes. [Historique et résultats datés](../testing/TEST_RESULTS.md) · [Qualification d'installation](INSTALLATION_QUALIFICATION.md)

## Performances et Vision

Dans la référence comparable Windows, le dernier candidat passe les quatre scénarios et les seuils p95. Le démarrage neuf passe de 2 384 à 1 459 ms et le démarrage chaud de 2 094 à 1 043 ms. Les p95 sont de 1 ms pour les mutations, 8 ms pour les suggestions de recherche, 49 ms pour la sélection et 35 ms pour celle du coffre. Le rejeu des budgets ne relève aucune tâche renderer au-dessus de 50 ms dans les scénarios instrumentés ni fenêtre bloquée. [Mesures comparables](../testing/BENCHMARK_RESULTS.md)

Le scan physique de 10 000 œuvres synthétiques prend environ 6,2 à 6,3 s en médiane selon l'état de l'index. Sur une bibliothèque de 100 œuvres, 120 changements de pages légères sur 1, 5, 10 et 20 onglets donnent des p95 de 5 à 7 ms. Le total des ensembles de travail après lecture atteint 779 à 799 Mio sur sept processus et aucun processus de l'arbre n'est relevé après fermeture. Pendant un scan effectif de 5 000 œuvres, douze changements de pages de 1 800 × 2 700 pixels prennent 6 ms en médiane et 90 ms en p95. Les relevés CPU correspondent à un seul processeur logique. Le poste Windows utilisé, les modes de scan, la portée de l'instrumentation GPU et le travail restant figurent dans le détail. [Ressources, échelle et endurance](../testing/FINAL_PERFORMANCE_QUALIFICATION.md)

L'endurance mixte enchaîne 24 cycles, 360 changements de page et 24 scans aboutis en 6 min 42 s. Les six derniers cycles prennent davantage de temps que les six premiers. Le p95 de tourne-page passe de 76 à 430 ms et celui de réouverture de chapitre de 1 723 à 8 579 ms. La mémoire privée cumulée de l'arbre passe de 1 039 à 2 341 Mio et revient à 2 136 Mio après quinze secondes de repos. Aucun descendant ne subsiste à la fermeture. Ce scénario mêle navigation, scans et rechargements, et le comportement est suivi comme un risque P2. [Mesures et protocole](../testing/FINAL_PERFORMANCE_QUALIFICATION.md)

Un profil synthétique de 5 000 œuvres aux pages identiques faisait travailler le processus principal sur toutes les paires d'éditions. Après les deux correctifs, l'analyse se termine en 4 277 ms sur Windows depuis les sources. Quatre tris s'exécutent pendant le travail et la liste expose la limite persistée de 256 suggestions. Les interactions de bibliothèque passent aussi sur des corpus à contenus distincts de 5 000 et 10 000 œuvres. [Interactions dans le renderer](../testing/FINAL_PERFORMANCE_QUALIFICATION.md#interactions-dans-le-renderer)

Le rejeu à 10 000 œuvres expose une autre attente, dans le rapprochement des index de scan. Le nouvel index épargne les comparaisons répétées lorsque les signatures coïncident et conserve les critères de remappage. Six scénarios Electron repassent, dont la conservation des références après déplacement. Sur le rejeu complet à 10 000 œuvres, le scan demandé prend 3 646 ms, le renouvellement explicite du bootstrap 1 667 ms et la relance du profil 3 281 ms. Le premier lancement prend 15 456 ms sur ce corpus. Un autre lancement avec des travaux concurrents a dépassé les 20 secondes prévues par le harnais. [Interactions dans le renderer](../testing/FINAL_PERFORMANCE_QUALIFICATION.md#interactions-dans-le-renderer)

Sur 112 pages de corpus autorisé, Vision associe 312 cases et atteint un F1 de 0,697. Les corrections restent nécessaires lorsque la détection manque des cases ou produit un ordre incorrect. Le candidat CPU mesure des p95 de 17,3 ms pour la détection, 23,7 ms pour la restauration classique et 76,3 ms pour ONNX. Les originaux conservent leur empreinte. La qualification Windows antérieure relève 243 ms et 127 Mio en CPU, puis 953 ms et 361 Mio en DirectML sur une page 2 000 × 2 000. Ce résultat motive le choix du CPU par défaut dans la configuration essayée. CUDA et CoreML restent à qualifier. [Corpus et limites](../testing/VISION_CORPUS.md) · [Mesures CPU et DirectML](../testing/TEST_RESULTS.md#vision--phase-7--13-décembre-2026)

## Sécurité et persistance

La revue couvre la frontière renderer/main, les permissions média, les quotas, l'isolation des profils, le coffre et l'incognito, les secrets et la sandbox. Une course après chiffrement de secret OAuth a été corrigée. Le même retour de consentement ne peut valider deux tentatives simultanées. La VM confirmait DPAPI sur le paquet de la première campagne et Cinnamon confirme confinement et `Seccomp` sur le paquet courant. L'audit npm relève zéro avis sur l'arbre de production et treize avec l'outillage dont un élevé lié à `tar`. La portée de l'audit et la mise à niveau majeure de l'outillage sont suivies dans la revue. Les notices et permissions des ressources font partie des contrôles de distribution. [Audit sécurité et données](FINAL_SECURITY_DATA_AUDIT.md) · [Risques](../roadmap/RISKS.md) · [Notices tierces](../../THIRD_PARTY_NOTICES.md)

## Migration et récupération

Les scénarios de données migrent et restaurent les formats V1, V2, V7 segmenté et Core 2 en tenant compte du Core 3. Ils contrôlent les relations et l'intégrité SQLite, la séparation de l'état de deux profils et les empreintes des fichiers. Les tests injectent une erreur d'espace disque pendant la copie de sauvegarde et pendant la restauration. Dans les deux cas, les sources et l'instantané restent lisibles, puis la reprise aboutit. Le journal de l'organisateur et ses originaux intervolumes nécessitent leur propre sauvegarde pour permettre l'annulation physique. [Guide de migration](../migration/DATA_MIGRATION.md) · [Retour arrière](../migration/ROLLBACK_PROCEDURES.md)

## Distribution

| Cible | Fichier sous `release/phase8` | SHA-256 |
| --- | --- | --- |
| Windows x64, NSIS standard | `qa-fix-reconcile/windows/standard/Sawa-Setup-5.1.0.exe` | `768f584f135e30f99d5e20b83cc6b0b7080a2c88c1586af841f63a22f407d058` |
| Windows x64, assistant Sawa | `qa-fix-reconcile/windows/branded/release-installer/Sawa-Setup-5.1.0.exe` | `541637aec7ba9f986a4d211418bb1cfbb970bb3b64b0c159817d00b0a407bd82` |
| Debian amd64 | `linux/scan-worker-candidate/Sawa-5.1.0-amd64.deb` | `ea024ea938355eebd060f98b85d747bb98774d2ac50cbb4b576076cf238691b8` |

Les deux exécutables Windows portent le statut Authenticode `NotSigned`. Le `.deb` est une installation locale contrôlée par son empreinte et `dpkg -V`, sans signature de dépôt APT dans cette campagne. Le manifeste local `release/phase8/SHA256SUMS-20261217-final.txt` couvre également le blockmap du standard. Les preuves datées distinguent les trois derniers binaires des résultats historiques. La validation installée cible Windows Server 2025 Desktop x64 et Linux Mint 22.3 Cinnamon x64. Les autres plateformes et architectures demandent leur propre qualification. [Installation, mise à niveau et désinstallation](INSTALLATION_QUALIFICATION.md) · [Notes et procédures FR](../distribution/5.1.0-fr.md) · [Notes et procédures EN](../distribution/5.1.0-en.md)

L'essai de l'assistant final en mode tous utilisateurs déclenche `consent.exe` avec la politique UAC active. La console de la VM n'affiche pas le bureau sécurisé, ce qui laisse le consentement et l'installation HKLM à confirmer. Le NSIS standard, l'assistant pour l'utilisateur courant et l'installateur Debian ont des preuves installées. [Portée de l'installation Windows](INSTALLATION_QUALIFICATION.md)

## Décisions du propriétaire

- **Version.** Maintenir 5.1.0 est recommandé pour la continuité avec 5.0.2 et les migrations prises en charge. Une 6.0.0 se justifierait si le propriétaire veut matérialiser une rupture de support ou adopter un cycle majeur. Le candidat et les manifestes restent en 5.1.0.
- **Distribution.** Les deux canaris OAuth de progression ont abouti. La décision de publier appartient au propriétaire, avec les limites Windows et de performance documentées. [Canaris réels](../testing/TRK_001_LIVE_QUALIFICATION.md#canari-myanimelist-du-18-décembre-2026)

## Verdict

**`READY_WITH_DOCUMENTED_LIMITATIONS`.** Les trois paquets ont passé leurs parcours locaux de qualification et TRK-001 est validée pour la progression sur AniList et MyAnimeList. L’installation machine avec consentement UAC reste à confirmer sur une console interactive. Les délais observés sur certaines charges et les raccourcis résiduels du retrait de l’assistant Windows figurent dans les limites. [Registre](../roadmap/PROGRESS.md) · [Limites connues](../testing/KNOWN_ISSUES.md)
