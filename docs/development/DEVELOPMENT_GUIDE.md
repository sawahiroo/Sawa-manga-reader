# Développer et vérifier Sawa

L’environnement de référence de cette migration utilise Node.js 22.20.0. `npm ci` installe les workspaces depuis le verrou racine. `npm exec --no -- install-electron` prépare le binaire avant les tests dans un environnement neuf. Sous Linux, prévoir le compilateur C++, Make et Python pour reconstruire SQLite. Ubuntu 24.04 fournit une base de build compatible avec la libc de Linux Mint 22.3. Le chemin pnpm est qualifié avec `pnpm install --frozen-lockfile` et la version 11.25.0.

| Commande | Utilisation |
| --- | --- |
| `npm run dev` | Vite et application Electron |
| `npm test` | Vitest depuis la racine |
| `npm run typecheck` | Vérification TypeScript stricte des modules IPC migrés |
| `npm run build:web` | Bundle renderer |
| `npm run test:e2e -- --output <répertoire-isolé>` | Parcours Electron Playwright et répertoire de résultats distinct |
| `npm run test:perf -- --output <répertoire-isolé>` | Mesures de démarrage et d’interaction |
| `npm run pack:dir` | Build unpacked |
| `npm run dist:exe` / `npm run dist:linux` | NSIS Windows / paquet Debian |
| `node scripts/build-installer.mjs` | Assistant Windows habillé, backend NSIS et exécutable final. `SAWA_INSTALLER_OUTPUT` permet d’isoler la sortie |
| `npm audit --omit=dev` et `npm audit` | Vulnérabilités des dépendances de production et de développement |

Pour les mesures synthétiques, pointer `SAWA_E2E_SOURCE_PROFILE` vers un chemin de référence inexistant ou un profil synthétique explicite. Sans cette variable, le scénario de démarrage tente de lire une copie du profil de l’application. Préférer un `--output` distinct de `test-results/` pour préserver l’état local. `SAWA_PACKAGED_EXE` active les smokes de l’application empaquetée. `SAWA_INSTALLER_UI_EXE` active le smoke de l’assistant distinct.

Le binaire et les langues Tesseract ainsi que Java/Suwayomi sont des prérequis fonctionnels selon les scénarios. Consulter l’[audit Mint et Windows](../audit-sawa-fiabilite-linux.md) pour les parcours historiques. Garder les fixtures dérivées et ressources autorisées hors des données réelles.

Les types `.cts` de la garde IPC et du contrat média sont vérifiés avec le CommonJS existant. `tsc` n’émet aucun fichier. Electron charge les modules `.cjs` directement.
