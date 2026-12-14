# Architecture cible

Electron conserve la fenêtre, l’intégration système et le transport. React réutilise les trois interfaces et les composants partagés. TypeScript devient le langage des frontières et des cas d’utilisation. Le domaine reste indépendant du transport, de SQLite, de React et de l’implémentation native.

| Couche | Responsabilité | Passage depuis l’existant |
| --- | --- | --- |
| Présentation | Vues, commandes, accessibilité et navigation | Extraire les responsabilités de `App`, `ReaderView` et `SettingsDrawer` par parcours |
| Transport | Émetteurs autorisés, contrats, encodeurs, politique et erreurs | Stabiliser le preload et introduire des handlers spécialisés |
| Application | Orchestration de bibliothèque, lecture, profils, sauvegarde et tâches | Déplacer des cas d’utilisation cohérents hors du main |
| Domaine | Identifiants, règles, événements versionnés et permissions | Définir les invariants à partir du comportement observé |
| Infrastructure | SQLite, réseau, stockage, runtime et moteur natif | Injecter des adaptateurs et conserver les repli historiques |
| Sawa Core | Archives, intégrité, analyse fichiers, scan et empreintes | Contrat d’archives et N-API d’abord, adoption guidée par la parité |
| Sawa Vision | Détection et restauration, variantes et modèle ONNX facultatif | Python pour l’évaluation, traitements classiques et inférence dans le worker à la demande. [Architecture Vision](VISION.md) |
| Sawa Providers | Suwayomi et capacités des fournisseurs | Centraliser les contrats de catalogues, bibliothèques et suivi |
| Sawa Data | SQLite canonique, index et sauvegardes | Bascule par domaine, fichiers originaux extérieurs à SQLite, profils indépendants |

Le premier lot Native Core expose le catalogue CBZ v1. Le service Rust lit le répertoire central ZIP classique par accès positionné et retourne les noms et tailles, avec des plafonds de 32 Mio et 16 384 entrées. Le binding Node-API exécute la lecture en arrière-plan. La façade JavaScript applique le tri du lecteur et utilise le moteur historique quand le module est indisponible ou que le fichier dépasse le périmètre du catalogue natif. La politique média autorise le chemin avant l’appel et contrôle de nouveau l’accès avant de rendre les descripteurs.

Ordre de migration des types · modèles et contrats, schémas à l’exécution, preload, repositories et services, puis hooks, composants et code historique. Les espaces `apps/`, `packages/` et `crates/` se créent avec les premiers consommateurs. L’activation de pnpm dépend de la validation des installations natives et de l’assistant.

Les workers existants sont les points d’intégration de départ. Le main reste réactif et les traitements de fond ont un budget. Suwayomi et ONNX démarrent à la demande. Les services de domaine et d’accès média resteront utilisables pour un transport futur, selon [ADR-007](../adr/ADR-007-sawa-connect.md).

Le moteur dans `src/reader` fournit les cadres de lecture, la navigation de chapitre et les instantanés de progression à Horizon, Classique et Kavita. Les vues composent les contrôles et rendent les médias. Le chargement passe par l’IPC média existant, avec annulation des demandes d’archives en cours et préchargement à priorité de fond. La reprise Webtoon restaure la page ancre et le décalage à l’intérieur de cette page pour l’onglet actif. La progression durable continue de passer par le Core SQLite du profil.

Le tourne-page et le défilement Webtoon utilisent les commandes communes du lecteur. Les vitesses sont des préférences du profil. L’état lecture ou pause appartient à la vue active et repart en pause au changement d’onglet ou de chapitre. Le rendu associe les boutons du profil de manette standard aux mêmes commandes que le clavier. [Gamepad API](https://www.w3.org/TR/gamepad/)

Le panneau Texte OCR permet de lire la transcription indexée de la page courante. Il partage avec les réglages et les notes le transfert du focus à l’ouverture et le retour à la commande à la fermeture. Le renderer affiche le texte depuis le profil courant à travers une requête qui vérifie l’accès au chapitre. [Contrats IPC](IPC_CONTRACTS.md)
