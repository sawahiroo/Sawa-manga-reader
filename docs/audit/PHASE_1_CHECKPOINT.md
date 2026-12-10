# Checkpoint Foundation · 10 décembre 2026

Branche locale `codex/sawa-architecture-migration`, base `12ae440`, version applicative 5.0.2. Foundation introduit les premiers modules de la migration et qualifie leur intégration dans le desktop existant. Le moteur de persistance garde son autorité actuelle. Le [registre des tâches](../roadmap/TASK_REGISTRY.md) porte l’état individuel des validations.

**Onze tâches sur treize sont validées.** La clôture attend l’installation NSIS complète en VM Windows et l’exécution hébergée de la CI.

## Livraisons et décisions

| Domaine | Changement |
| --- | --- |
| Sécurité et médias | Garde de la fenêtre et des IPC dans les deux applications. CSP Vite commune. Vérification des chemins canoniques et des droits du Coffre. Limites de lecture PDF et CBZ et vérification de l’origine des redirections d’images de catalogue. [Architecture de sécurité](../architecture/SECURITY_ARCHITECTURE.md) |
| Contrats et processus principal | Workspaces pour l’assistant et le package de contrats. Premier domaine typé et validé à l’exécution sur quatre canaux médias. Extraction des handlers et du protocole en CommonJS pour garder le démarrage direct. [Contrats IPC](../architecture/IPC_CONTRACTS.md) |
| Renderer | Extraction du modèle des espaces et onglets. Raccourcis partagés entre les paramètres et le lecteur. Réorganisation de la file au clavier par éléments, dans Horizon, Classic et Kavita. |
| Ressources et persistance | Concurrence limitée aux travaux indépendants de traitement et de réseau. Les travaux lourds attendent quand la lecture est active. Interruption et annulation persistées de façon distincte. [État de la migration](../migration/MIGRATION_STATUS.md) |
| Runtime et packaging | Electron 45.7.0 et better-sqlite3 13.2.0 dans la branche. Vite 8.4.2, Vitest 5.1.2 et electron-builder 26.18.0. npm fournit le chemin de build et de CI de référence. pnpm possède un verrou de qualification. [Décision du monorepo](../adr/ADR-008-monorepo.md) |

## Vérification et critères de passage

Les preuves de référence et les campagnes Foundation sont dans [TEST_RESULTS](../testing/TEST_RESULTS.md). La [comparaison des mesures](../testing/BENCHMARK_RESULTS.md) conserve les conditions de mesure et les p95.

Le typecheck et les 417 tests passent sous Windows et Ubuntu 24.04. Playwright passe 36 scénarios Windows en mode source, dont l’assistant empaqueté, puis 13 sur les binaires Windows. Le wrapper NSIS extrait et ouvre le wizard. Sa fermeture produit le code 0. Le smoke de l’assistant vérifie le document, la sandbox et un canal synchrone.

Les paquets Debian amd64 sont éprouvés avec glibc 2.39 sur le système de fichiers de l’ISO Linux Mint 22.3 Cinnamon. Le paquet npm passe 12 scénarios après installation propre sous Xvfb et le paquet pnpm en passe 4 après réinstallation. La VM locale a échoué avant la session graphique. Les parcours propres au bureau et le démarrage avec la sandbox système restent à éprouver dans une session Cinnamon native.

L’installation NSIS complète requiert un Windows jetable pour exercer les écritures de registre, l’élévation et le démarrage de l’application installée. Les VM Windows enregistrées sont inaccessibles sur ce poste. Le workflow GitHub Actions de PR et de lancement manuel attend un déclenchement autorisé sur le dépôt.

Les autres domaines IPC et la prise en charge de nouveaux formats suivront les lots dépendants. Les [risques](../roadmap/RISKS.md) et les [prochaines tâches](../roadmap/NEXT_STEPS.md) indiquent les vérifications restantes et les critères avant Data & Profiles.
