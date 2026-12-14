# ADR-009 · SQLite canonique et migrations non destructives

**Statut** Acceptée le 9 décembre 2026.

Consolider les données métier sous un propriétaire logique unique, en réutilisant better-sqlite3 selon sa compatibilité. La bascule par domaine exige sauvegarde vérifiée, import transactionnel, parité, journal et procédure de retour.

Source · mandat transmis pour la migration et décisions utilisateur dans le PDF, pages 114–115. Voir l’[audit initial](../audit/INITIAL_CODE_AUDIT.md) et l’[architecture cible](../architecture/TARGET_ARCHITECTURE.md).
