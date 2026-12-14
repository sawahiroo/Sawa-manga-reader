# Référence des dépendances · 9 décembre 2026

L’installation racine a été rapprochée du manifeste avec `npm ls --depth=0`. L’assistant possède un lock distinct. Les avis npm sont un instantané de la date, calculé sur les verrous.

| Dépendance | Référence | Rôle et décision |
| --- | --- | --- |
| Electron, application et assistant | 30.5.1 pour la racine, manifeste `^30.0.0` dans les deux | Runtime hors support. Migration SEC-004 avec vérification des deux paquets et d’Electron rebuild. [Fin du support](https://www.electronjs.org/blog/electron-33-0) |
| better-sqlite3 | 11.10.0 | Binaire natif lié à l’ABI Electron. Garder la base et vérifier la disponibilité/reconstruction des binaires lors de la mise à jour |
| Sharp | 0.34.4 | Miniatures et traitements libvips. Avis élevé, mise à niveau native séparée. [Avis librsvg](https://github.com/advisories/GHSA-wq5f-xc86-pv6w) |
| fast-xml-parser | 5.9.3 | Import ComicInfo. Mise à niveau vers 5.12.1 dans SEC-001. [Avis et version corrigée](https://github.com/advisories/GHSA-7cfw-w2rf-f3jc) |
| React, React DOM, TanStack Virtual et dnd-kit | 18.3.1, 18.3.1, 3.13.22 et familles 6/10/3 | Rendu, listes et interactions à valider sur les trois interfaces |
| Chokidar, yauzl et yazl | 4.0.3, 3.3.0 et 3.3.1 | Watchers et archives CBZ. Couvertures Windows ouvrables et casse Unix à retester |
| PDF.js | 4.10.38 | PDF et worker. Tester le chemin binaire, le chargement du worker et la pagination lors d’une mise à niveau |
| Vite, Vitest et Playwright | 5.4.21, 2.1.9 et 1.61.0 | Build des renderers, suite de tests et automatisation Electron |
| electron-builder et script NSIS | 24.13.3 et fichiers du sous-projet | Packaging et ABI des modules. Remédiation par changement isolé, vérifier le paquet réel |
| Java/Suwayomi et Tesseract | Binaires externes | Ressources et versions distinctes selon OS. Consulter l’[audit de référence](../audit-sawa-fiabilite-linux.md) |

Au point de départ, `npm audit --omit=dev` remonte deux paquets de production élevés, dont le parseur XML et Sharp. L’audit complet racine remonte 45 paquets (6 critiques, 24 élevés, 13 modérés, 2 faibles). Les noms critiques incluent `vitest`, `tinypool`, `concurrently`, `cross-spawn`, `shell-quote` et `tar`. L’assistant remonte deux paquets élevés dans l’audit complet et zéro en production npm. Electron y est déclaré en devDependencies tout en fournissant le runtime distribué.

Les [notices tierces](../../THIRD_PARTY_NOTICES.md) restent la référence de distribution. Vérifier les dépendances natives/optionnelles par plateforme, les avis du runtime embarqué ainsi que les licences des nouveaux binaires avant de valider les artefacts.

Après mise à jour de `fast-xml-parser` en 5.12.1 et de Sharp en 0.35.6, `npm audit --omit=dev` remonte zéro vulnérabilité connue dans le verrou de production. Electron reste hors support dans la branche. Les correctifs de l’outil de build, de l’assistant et du runtime embarqué sont suivis dans SEC-004.

## État du candidat Foundation · 10 décembre 2026

L’application et l’assistant passent à Electron 45.7.0. La version majeure 45 est dans la fenêtre de support. better-sqlite3 13.2.0 est reconstruit lors du packaging. La génération Linux utilise une base Ubuntu 24.04 pour la compatibilité avec Mint 22.3. [Calendrier Electron](https://releases.electronjs.org/schedule)

Les deux audits de production retournent zéro vulnérabilité signalée au moment de la mesure. L’audit de l’outillage racine passe de 45 paquets signalés à 12, dont 11 modérés et un élevé. L’assistant déclare sa dépendance de contrôle de l’espace disque dans son manifeste. L’élévation Windows utilise PowerShell et renvoie le code de sortie du backend NSIS.
