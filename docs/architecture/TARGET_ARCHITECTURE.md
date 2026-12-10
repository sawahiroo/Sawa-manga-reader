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
| Sawa Vision | Détection/restauration, ONNX, variantes et modèles facultatifs | Python pour évaluer, traitements classiques réutilisés, worker d’inférence à la demande |
| Sawa Providers | Suwayomi et capacités des fournisseurs | Centraliser les contrats de catalogues, bibliothèques et suivi |
| Sawa Data | SQLite canonique, index et sauvegardes | Bascule par domaine, fichiers originaux extérieurs à SQLite, profils indépendants |

Ordre de migration des types · modèles et contrats, schémas à l’exécution, preload, repositories et services, puis hooks, composants et code historique. Les espaces `apps/`, `packages/` et `crates/` se créent avec les premiers consommateurs. L’activation de pnpm dépend de la validation des installations natives et de l’assistant.

Les workers existants sont les points d’intégration de départ. Le main reste réactif et les traitements de fond ont un budget. Suwayomi et ONNX démarrent à la demande. Les services de domaine et d’accès média resteront utilisables pour un transport futur, selon [ADR-007](../adr/ADR-007-sawa-connect.md).
