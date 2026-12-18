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

Data & Profiles est clôturée depuis le 11 décembre 2026. Le Core 3, la restauration, deux profils sur les mêmes fichiers physiques et la collecte de lecture ont été qualifiés. [État de la migration](../migration/MIGRATION_STATUS.md)

Native Core est clôturée depuis le 11 décembre 2026. Les six tâches couvrent la lecture à la demande, les formats, l’intégrité et les installations de qualification Windows et Mint. [Résultats de clôture](../testing/TEST_RESULTS.md#native-core--clôture-de-phase-3--11-décembre-2026)

Library Tools est clôturée depuis le 11 décembre 2026 avec LIB-001, LIB-002, ORG-001 et ORG-002. L’intégrité du transfert intervolume, la restauration après interruption et les références du lecteur ont été qualifiées. [Résultats de clôture](../testing/TEST_RESULTS.md#library-tools--clôture-org-002--11-décembre-2026)

Personal Experience est clôturée depuis le 12 décembre 2026 avec sept tâches validées. Les trois interfaces partagent le moteur de lecture, la lecture automatique, l’accessibilité et l’assistance OCR. Les collections, recommandations et statistiques respectent le profil courant. STAT-002 termine le tableau de bord par le calendrier et l’export. [Résultats de clôture](../testing/TEST_RESULTS.md#personal-experience--tableau-de-bord-et-export-stat-002--12-décembre-2026) [Prochaines tâches](NEXT_STEPS.md)

Connected Library est implémentée le 12 décembre 2026. La qualification avec les services OAuth réels reste conditionnée à des comptes de test autorisés. [Contrats et capacités](../architecture/CONNECTED_LIBRARY.md) · [Résultats Connected Library](../testing/TEST_RESULTS.md#connected-library--phase-6--12-décembre-2026)

Vision est clôturée le 13 décembre 2026. Les trois lecteurs partagent le guidage corrigible et la restauration non destructive. Le modèle local de restauration s’active à la demande sur CPU ou sur un fournisseur GPU disponible. [Architecture Vision](../architecture/VISION.md) · [Résultats Vision](../testing/TEST_RESULTS.md#vision--phase-7--13-décembre-2026)

Le mandat du 14 décembre prolonge la phase 8 sur la même branche. Les mesures de ressources, l’audit UX, la sécurité, la persistance et les preuves de distribution complètent la qualification 5.1.0. Le rapport final suit les empreintes des installateurs reconstruits et les preuves des deux campagnes. TRK-001 requiert une session interactive, des comptes autorisés et des applications OAuth enregistrées. [Rapport de qualification](../audit/FINAL_RELEASE_READINESS.md) · [Registre des tâches](TASK_REGISTRY.md#phase-8--stabilisation) · [Prochaines tâches](NEXT_STEPS.md)
