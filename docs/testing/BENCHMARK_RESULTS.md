# Benchmarks comparatifs de migration

La [référence Windows](PERFORMANCE_BASELINE.md) fournit le protocole et les valeurs de départ. Le rapport [fiabilité et Linux](../audit-sawa-fiabilite-linux.md) conserve les comparaisons historiques antérieures à la migration.

## Foundation · 9 décembre 2026

Même poste Windows, Electron 30.5.1, profils synthétiques et scénario Playwright que la référence. Les quatre tests respectent leurs budgets. Le p95 augmente sur plusieurs mesures de cette exécution. La taille des échantillons, notamment les cinq cycles de démarrage, limite l’attribution de ces écarts à un changement précis.

| Mesure p95 | Référence | Foundation |
| --- | ---: | ---: |
| Démarrage avec profil neuf | 1 889 ms | 1 932 ms |
| Démarrage sur le même profil après arrêt | 1 133 ms | 1 171 ms |
| Mutations légères | 1 ms | 1 ms |
| Suggestions de recherche | 18 ms | 20 ms |
| Entrée en sélection | 66 ms | 71 ms |
| Sélection dans le Coffre de 500 œuvres | 33 ms | 42 ms |

## Electron 45.7.0 · 10 décembre 2026

Mesures Windows sur profils synthétiques, avec une VM de test et un build en cours lors de la première passe. Trois tests sur quatre réussissent. Les suggestions et l’entrée en sélection respectent leur seuil p95. Le quatrième test relève une tâche renderer de 850 ms, sans événement d’interface bloquée.

| Mesure p95 | Référence | Première passe Electron 45 |
| --- | ---: | ---: |
| Démarrage avec profil neuf | 1 889 ms | 1 436 ms |
| Démarrage sur le même profil après arrêt | 1 133 ms | 1 463 ms |
| Mutations légères | 1 ms | 13 ms |
| Suggestions de recherche | 18 ms | 17 ms |
| Entrée en sélection | 66 ms | 74 ms |
| Sélection dans le Coffre de 500 œuvres | 33 ms | 39 ms |

Une deuxième passe reproduit une tâche de 847 ms sur le scénario de recherche. La trace Chromium isole 81 événements synthétiques `input` exécutés dans une seule tâche de 904 ms. Le plus long dispatch individuel prend 20,5 ms. Le scénario attend désormais une frame entre les effacements et les saisies, comme pour des interactions successives. Les seuils de 100 ms au p95 et de 50 ms pour les tâches longues s’appliquent toujours.

La campagne avec cette cadence passe les **quatre tests**. Le scénario de recherche enregistre zéro tâche longue et zéro gel, ainsi qu’un échantillon de sélection à 257 ms. Le p95 de sélection reste à 79 ms.

| Mesure p95 | Campagne finale Electron 45 |
| --- | ---: |
| Démarrage avec profil neuf | 2 091 ms |
| Démarrage sur le même profil après arrêt | 1 222 ms |
| Mutations légères | 14 ms |
| Suggestions de recherche | 15 ms |
| Entrée en sélection | 79 ms |
| Sélection dans le Coffre de 500 œuvres | 42 ms |
