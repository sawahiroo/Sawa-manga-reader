# Plan de migration

1. Stabiliser les frontières IPC/domaine et la matrice des comportements historiques.
2. Versionner le schéma SQLite par domaine et définir le propriétaire logique des mutations. Les fonctionnalités nouvelles qui reposent sur le stockage partagent ce propriétaire.
3. Mettre en place une sauvegarde cohérente, sa vérification et un test de restauration avant tout changement d’autorité.
4. Importer les lots sur copies et en transaction. Comparer les enregistrements, IDs, relations et projections UI, avec le profil principal pour les données personnelles.
5. Basculer lectures et écritures du domaine sur SQLite après validation. Conserver un état de retour contrôlé. Distinguer les index reconstruisibles et leurs dépendances.
6. Valider réexécution, interruption, migration depuis formats historiques et parité du packaging. Différer le nettoyage jusqu’à confirmation de toutes les preuves.

Dépendances et jalons dans la [roadmap](../roadmap/ROADMAP.md). Procédure de données dans [DATA_MIGRATION](DATA_MIGRATION.md).
