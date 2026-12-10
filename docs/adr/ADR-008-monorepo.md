# ADR-008 · Monorepo modulaire

**Statut** Acceptée le 9 décembre 2026.

Garder un seul dépôt. Créer les modules avec leurs consommateurs. Vérifier pnpm et Cargo Workspaces avec packaging, dépendances natives et assistant avant une bascule d’outillage.

Foundation inscrit l’assistant et `packages/contracts` dans les workspaces et conserve les points d’entrée de production. Le premier package fournit les types et la validation CJS du transport des médias. Le verrouillage pnpm utilise un layout hoisté et une liste explicite des scripts natifs. Les paquets de qualification et l’assistant passent leurs smokes après installation à verrou pnpm figé. npm reste le chemin de référence pour le build et la CI. [Résultats](../testing/TEST_RESULTS.md)

Source · mandat transmis pour la migration et décisions utilisateur dans le PDF, pages 114–115. Voir l’[audit initial](../audit/INITIAL_CODE_AUDIT.md) et l’[architecture cible](../architecture/TARGET_ARCHITECTURE.md).
