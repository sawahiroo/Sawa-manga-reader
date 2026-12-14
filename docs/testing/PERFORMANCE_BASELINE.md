# Mesures de référence

Campagne Windows du 9 décembre 2026 à `12ae440`, Windows 11 Famille 10.0.26300, Core i9-14900 et 63,7 Gio de RAM, Node de build 22.20.0, Electron 30.5.1. Playwright 1.61.0, wrapper source après build Vite. Profil synthétique propre, cinq séquences froid/chaud sur le même profil par paire. La mesure commence avant le lancement et se termine au rendu du premier élément en bibliothèque. Le cache OS n’est pas purgé. Les autres mesures proviennent du scénario correspondant dans `tests/e2e/performance.spec.js`.

| Mesure Windows | p95 | Échantillons |
| --- | ---: | ---: |
| Démarrage avec profil neuf | 1 889 ms | 5 |
| Démarrage après arrêt sur le même profil | 1 133 ms | 5 |
| Mutations légères | 1 ms | 20 |
| Suggestions | 18 ms | 40 |
| Entrée en sélection | 66 ms | 40 |
| Sélection dans le Coffre de 500 œuvres | 33 ms | 40 |

Ouverture de l’Atelier de 500 œuvres · 75 ms entre clic et rendu lors du E2E Windows de référence. La mesure ne représente pas un budget réseau. Les comparaisons antérieures Webtoon, lancement, Windows et Mint sont disponibles dans l’[audit fiabilité](../audit-sawa-fiabilite-linux.md).

Métriques à établir avec fixtures contrôlées · mémoire totale des processus, temps d’ouverture de chapitres, scan, archives, miniatures, plusieurs onglets, CPU/GPU et coût OCR/vision. Relever matériel, versions, système, volumes et cache lors des comparaisons. Les objectifs du PDF sont des cibles indicatives.
