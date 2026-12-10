# Roadmap Sawa

La base de migration est Sawa 5.0.2. Les statuts détaillés et les critères de chaque lot sont dans le [registre des tâches](TASK_REGISTRY.md). Le [registre fonctionnel](FEATURE_REGISTRY.md) porte les engagements de parité et les fonctionnalités validées.

| Phase | Dépendances déterminantes | Livraison attendue | Condition de passage |
| --- | --- | --- | --- |
| 0 · Audit | Référence Git et mandat | Inventaire, IPC, persistance, risques, tests et mesures | Références vérifiables, différences PDF/code relevées, tâches et couverture documentées |
| 1 · Foundation | 0 | Frontières typées, modules, sécurité, CI, préparation des données | Parcours historiques préservés, builds et validations de sécurité, packaging Windows/Mint reproductible |
| 2 · Data & Profiles | Contrats et sauvegardes de 1 | SQLite canonique, événements et F16 | Migration/reprise sur fixtures V1/V2/V7, restauration vérifiée, profils et confidentialité isolés |
| 3 · Native Core | Contrats de 1, formats référencés avec 2 | Rust et F10, limites archives, intégrité | Windows/Mint empaquetés, comparaison mesurée des remplacements, repli historique testé |
| 4 · Library Tools | 2, intégrité et formats de 3 | F07 et F08 | Incertitude visible, absence de perte, opérations intervolumes et récupération validées |
| 5 · Personal Experience | 2, lecteur de 1, numérotation de 4 | F06, F15 et F17 | Profils isolés, statistiques fidèles, trois interfaces et accessibilité éprouvées |
| 6 · Connected Library | 1 et 2, préparation F13 transversale | F11, F12 et F14 | Contrats et capacités documentés, connecteurs testés, conflits et réseau maîtrisés |
| 7 · Vision | 2 et moteur lecteur de 5 | F02 et F03 | Corpus licencié, variantes non destructives, correction manuelle, CPU et GPU facultatif évalués |
| 8 · Stabilisation | 1 à 7 | Parité, migration, sécurité, packaging et documentation | Matrice appliquée aux versions réellement livrées, régressions bloquantes résolues, rollback vérifié |

Priorités initiales · les correctifs de sécurité des archives et les barrières IPC peuvent avancer par lots isolés pendant la consolidation, dès que leur référence est établie. La migration des données dépend de la validation des sauvegardes. Les prototypes natifs peuvent avancer après stabilisation de leur contrat.

Les numéros de version seront arrêtés selon la stratégie de versionnement existante et le contenu réellement validé. État courant dans [PROGRESS](PROGRESS.md), travaux reportés dans [DEFERRED_FEATURES](DEFERRED_FEATURES.md).

Foundation est clôturée depuis le 10 décembre 2026. Le [checkpoint Foundation](../audit/PHASE_1_CHECKPOINT.md) consigne la qualification d’Electron 45, des deux modes d’installation Windows et de la CI hébergée.
