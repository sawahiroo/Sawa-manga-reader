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

## Stabilisation 5.1.0 · 13 décembre 2026

La référence `12ae440` a été reconstruite dans un répertoire séparé avec Electron 30.5.1. Le candidat utilise Electron 45.7.0. Les deux campagnes se suivent sur le même poste Windows x64, avec le même scénario, le même générateur de profils et cinq cycles de démarrage. Les scénarios gardent 20 mutations, 40 recherches, 40 entrées en sélection et 500 œuvres dans le scénario de coffre. Les VM et le packaging ont partagé le poste pendant cette première comparaison.

| Mesure p95 | 5.0.2 | 5.1.0 | Budget |
| --- | ---: | ---: | ---: |
| Démarrage avec profil neuf | 3 341 ms | 2 283 ms | 4 000 ms |
| Démarrage sur le même profil après arrêt | 2 213 ms | 1 165 ms | 2 000 ms |
| Mutations légères | 1 ms | 14 ms | 100 ms |
| Suggestions de recherche | 20 ms | 16 ms | 100 ms |
| Entrée en sélection | 77 ms | 94 ms | 100 ms |
| Sélection dans le coffre de 500 œuvres | 50 ms | 43 ms | 100 ms |

La première référence échoue sur le démarrage chaud. Le premier candidat passe les six seuils p95. Son scénario de recherche et sélection échoue sur une tâche renderer au-dessus de 50 ms. Les quatre scénarios ne rapportent aucun événement de fenêtre bloquée. [Protocole](../../tests/e2e/performance.spec.js)

La seconde comparaison reprend les mêmes seuils et ajoute la durée des tâches longues au relevé. La référence échoue de nouveau sur le démarrage chaud. Le candidat réussit les quatre scénarios avec zéro tâche renderer au-dessus de 50 ms et zéro événement de fenêtre bloquée.

| Mesure p95 | 5.0.2 | 5.1.0 |
| --- | ---: | ---: |
| Démarrage avec profil neuf | 2 384 ms | 2 771 ms |
| Démarrage sur le même profil après arrêt | 2 094 ms | 1 332 ms |
| Mutations légères | 1 ms | 2 ms |
| Suggestions de recherche | 24 ms | 12 ms |
| Entrée en sélection | 67 ms | 71 ms |
| Sélection dans le coffre de 500 œuvres | 56 ms | 45 ms |

La mesure finale est exécutée après la correction du tableau de bord et la recompilation. Les quatre scénarios réussissent, sans tâche renderer au-dessus de 50 ms ni fenêtre bloquée. Toutes les valeurs ci-dessous sont des p95.

| Démarrage neuf | Démarrage chaud | Mutations | Recherche | Sélection | Sélection du coffre |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 891 ms | 1 039 ms | 12 ms | 13 ms | 78 ms | 45 ms |

## Mesures complémentaires du candidat 5.1.0

La campagne complémentaire conserve le comparatif ci-dessus comme référence du budget. Elle ajoute les scans de 100 à 10 000 œuvres, la lecture avec 1 à 20 onglets, les relevés des processus et la vérification d'arrêt. Le protocole complémentaire indique les dimensions des images et distingue les mesures CPU, GPU et de mémoire des budgets renderer. [Mesures complémentaires](FINAL_PERFORMANCE_QUALIFICATION.md) · [Verdict de qualification](../audit/FINAL_RELEASE_READINESS.md)

## Rejeu des budgets après les correctifs du 17 décembre 2026

Les quatre scénarios repassent sur Windows depuis les sources du candidat, avec un profil synthétique neuf pour chaque campagne. Le journal relève zéro tâche renderer au-dessus de 50 ms pour les scénarios qui l'instrumentent et zéro fenêtre bloquée.

| Démarrage neuf p95 | Démarrage chaud p95 | Mutations p95 | Recherche p95 | Sélection p95 | Coffre p95 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 459 ms | 1 043 ms | 1 ms | 8 ms | 49 ms | 35 ms |

Les mesures portent sur les fixtures des budgets de référence. Les relevés à 5 000 et 10 000 œuvres utilisent un protocole distinct. [Performances complémentaires](FINAL_PERFORMANCE_QUALIFICATION.md)
