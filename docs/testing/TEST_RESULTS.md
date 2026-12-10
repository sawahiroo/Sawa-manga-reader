# Résultats de vérification

## Référence Windows à 12ae440 · 9 décembre 2026

| Exécution | Résultat et limites |
| --- | --- |
| `npm test -- --reporter=dot` | 407 réussis dans 109 fichiers |
| `npm run test:e2e -- --output <répertoire-isolé>` | 35 réussis, 3 ignorés (2 paquet, 1 assistant). Vite a construit le renderer |
| Paquet Windows 5.0.2 historique avec `SAWA_PACKAGED_EXE` | 2 réussis · migration du profil synthétique et import neuf avec lecture |
| `npm run test:perf -- --output <répertoire-isolé>` | 4 réussis · [mesures de référence](PERFORMANCE_BASELINE.md) |
| `npm audit --omit=dev` et `npm audit` | Deux paquets élevés en production, 45 paquets total. [Dépendances](../audit/DEPENDENCY_AUDIT.md) |
| Exécutions Mint/WSL antérieures | [Journal historique 5.0.2](../audit-sawa-fiabilite-linux.md). Tests de migration sur profils isolés, module JVM/OCR et compatibilité disque |
| Essais manuels | L’audit historique décrit les parcours manuels. Les vérifications de cette campagne sont automatisées |

## Premiers lots Foundation · 9 décembre 2026

| Exécution | Résultat et limites |
| --- | --- |
| `npm run typecheck` | Réussi sur la garde IPC et ses types |
| `npm test -- --reporter=dot` | 413 réussis dans 110 fichiers sur Windows et sur Ubuntu 26.04.1 WSL2 x64 après les corrections QA-001 |
| Playwright Electron depuis les sources après la garde IPC et le parseur XML | 35 réussis, 3 scénarios empaquetés ignorés pour cette campagne |
| Smoke de l’application avec Vite/Electron via HTTP loopback | Démarrage et bootstrap IPC réussis sur un profil synthétique de 83 mangas |
| `npm run pack:dir` Windows x64 et Playwright sur le dernier exécutable extrait | Compilation et 12 réussites. Migration, import/lecture, couvertures, collections, file d’attente et lecture continue dans Horizon, Classic et Kavita. Le paquet charge son document local malgré une URL Vite présente dans l’environnement |
| Sharp 0.35.6 sous Ubuntu 26.04.1 WSL2 x64, Node 22.20.0 | Chargement natif, libvips 8.18.8, génération et décodage PNG 12×12. Vérification du module seul |
| `npm run dist:linux` sous Ubuntu 26.04.1 WSL2 | Paquet Debian amd64 construit après une installation npm native, le typecheck et les 413 tests. Installation Mint du lot à vérifier |
| Playwright sur le paquet Debian extrait sous Ubuntu WSL2 | 2 réussis · migration du profil historique et import neuf avec lecture. Bibliothèques NSS/NSPR/ALSA fournies depuis des paquets Ubuntu dans un répertoire temporaire, pour compléter l’environnement WSL |
| Workflow `validate.yml` | YAML, scripts du manifeste, cibles et configuration de publication vérifiés localement. Exécution GitHub Actions en attente |
| `npm run test:perf` après Foundation | 4 réussis sous Windows. [Comparaison des p95](BENCHMARK_RESULTS.md) |
| `npm audit --omit=dev` | 0 vulnérabilité npm signalée. Le runtime Electron embarqué est suivi séparément |

Le nouvel assistant NSIS et une installation Mint de ce lot attendent leur campagne.

Le paquet Debian de validation se trouve dans [release/sawa-foundation-qa](../../release/sawa-foundation-qa/Sawa-5.0.2-amd64.deb). SHA-256 `145531a08f0a138846e1e657dce4e494958506f509da5e7d51ac51c19b025f3c`. Version interne 5.0.2, amd64, build de travail Foundation.

## Qualification Electron 45 · copie Windows isolée

Essai avec Electron 45.7.0, better-sqlite3 13.2.0 et electron-builder 26.18.0. Typecheck et build web réussis. Premier passage Playwright · 5 scénarios de lecture continue réussis, 3 réordonnancements de la file au clavier échoués. Après vérification du démarrage du glisser-déposer et de la stabilité de la poignée, Horizon a réussi. Le réordonnancement dans Classic et Kavita reste en échec à l’issue des reprises. La qualification utilise une copie et la branche de migration conserve Electron 30.5.1. Priorité à SEC-004 pour la compatibilité des commandes de lecture et les essais natifs Windows/Mint.

## Candidat Foundation · 10 décembre 2026

| Exécution | Résultat et limites |
| --- | --- |
| Installation propre npm, typecheck, Vitest | 417 tests réussis sous Windows et Ubuntu 24.04 x64. Reconstruction de SQLite dans les deux environnements |
| pnpm 11.25.0 et verrou figé | Typecheck, 417 tests et création du paquet unpacked sous Windows. Installation figée, tests et build Debian sous Ubuntu 24.04 |
| Playwright Electron Windows | 36 réussis, dont l’assistant empaqueté. 2 scénarios dédiés à l’exécutable de l’application réservés à la campagne paquet. Les trois parcours de survol réussissent après synchronisation de la taille utile de la fenêtre |
| Playwright Windows sur les binaires empaquetés | 13 réussis le 10 décembre. Migration du profil ancien, import depuis un profil neuf, couvertures, collections, file et lecture continue dans les trois interfaces, plus l’assistant |
| Installateur NSIS à trois étages | Construction réussie. Le wrapper a extrait et démarré la fenêtre de l’assistant, puis est sorti avec le code 0 après sa fermeture. L’installation complète Windows et l’élévation UAC sont à éprouver en VM |
| Démarrage Vite 8 avec Electron 45 | Bootstrap IPC réussi sur une bibliothèque synthétique via le serveur local Vite |
| Paquet Debian pnpm installé avec apt sur Ubuntu 24.04 | Quatre tests réussis sous Xvfb. Migration, import/lecture, couvertures et collections |
| Paquets Debian installés sur les fichiers système de Linux Mint 22.3 Cinnamon | 12 scénarios sur le paquet npm et 4 sur le paquet pnpm sous Xvfb. Mint 22.3 Zena, Cinnamon 6.6.4 présent, glibc 2.39. Le conteneur ne lance pas la session Cinnamon et refuse `unshare` pendant le post-script d’installation. La VM du poste a bloqué avant le bureau |
| Audit npm | 0 avis pour les dépendances de production de l’application et de l’assistant. 12 avis de développement côté racine, dont 1 élevé sur tar |
| Performance Windows | Quatre tests réussis après correction de la cadence des entrées synthétiques dans le test. p95 de 15 ms pour les suggestions et 79 ms pour la sélection. [Trace et historique](BENCHMARK_RESULTS.md) |

Paquet Debian npm amd64 [de qualification](../../release/sawa-phase1-qa/linux/Sawa-5.0.2-amd64.deb), version interne 5.0.2, SHA-256 `e8231e35218f4d0605d96c1692dc3025a418ec534547ee9ecf8f1e61482f36bd`. Paquet Debian pnpm amd64 de la même version, SHA-256 `6fc0f59416ee47f7c5460ddcd944bb8cdb0318a1108478fd329801711f91b3d4`. Ces paquets incluent la ressource Suwayomi présente dans le cache autorisé de build.

[Installateur Windows 5.0.2 de qualification](../../release/sawa-phase1-qa/windows/Sawa-Setup-5.0.2.exe), SHA-256 `56e1206be9ac77b199ec7a47bc4829488a79c4a8ad4aa425e1ddf9e57efd54ca`. L’exécutable de qualification est non signé. Les [journaux locaux](../../release/sawa-phase1-qa/logs/) contiennent les sorties des commandes.

## CI hébergée et installation Windows · 10 décembre 2026

Révision `85cde35`. Trois jobs réussis. Chaque job passe le typecheck, 418 tests Vitest et l’audit de production avec zéro avis signalé. Ubuntu 24.04 construit le Debian amd64. Les deux VM jetables Windows Server 2025 construisent le desktop et l’assistant NSIS. [Exécution GitHub Actions](https://github.com/sawahiroo/Sawa-manga-reader/actions/runs/48633982428)

| Portée | Vérification |
| --- | --- |
| Utilisateur | Deux scénarios réussis. Assistant sandboxé, installation en dossier personnalisé, registre `HKCU`, chemin de bibliothèque avec espaces, raccourci du menu Démarrer, désinstallateur présent et premier lancement avec bootstrap v7. [Job utilisateur](https://github.com/sawahiroo/Sawa-manga-reader/actions/runs/48633982428/job/149465197609) |
| Machine | Deux scénarios réussis. Même parcours via `RunAs` en dossier personnalisé sous Program Files, registre `HKLM` et menu Démarrer commun. [Job machine](https://github.com/sawahiroo/Sawa-manga-reader/actions/runs/48633982428/job/149465197379) |

Les runners Windows sont administrateurs et leur dialogue UAC est désactivé. Les preuves couvrent le lancement `RunAs`, les écritures machine et la propagation de l’échec. La demande interactive de consentement et la mise à niveau d’une installation Windows existante restent en dehors de cette campagne. [Droits des VM GitHub](https://docs.github.com/en/actions/reference/runners/github-hosted-runners#administrative-privileges)

L’[installateur local reconstruit](../../release/sawa-phase1-qa/windows-85cde35/Sawa-Setup-5.0.2.exe) part de la même révision et inclut le JAR Suwayomi du cache autorisé. Son assistant passe le smoke local. SHA-256 `1ce0759f24ddbfe64a7567fa44572018d3883f5f150e481c6b439f919c9318b3`.
