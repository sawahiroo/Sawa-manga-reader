# Journal des changements de migration

## 10 décembre 2026

- La CI qualifie l’installation NSIS depuis le contenu du wrapper dans deux VM Windows hébergées distinctes. Les parcours utilisateur et machine vérifient le registre, les raccourcis et le démarrage du programme installé.
- Le wrapper sélectionne le compilateur NSIS à travers electron-builder. Le backend conserve les chemins contenant des espaces et l’assistant utilise le résultat du processus élevé. Le mode Electron affiche un échec si le backend échoue.
- La CI Windows et Ubuntu valide `85cde35`. Foundation atteint 13 tâches validées sur 13. [Exécution de clôture](https://github.com/sawahiroo/Sawa-manga-reader/actions/runs/48633982428)

## 9 décembre 2026

- Création de la branche locale `codex/sawa-architecture-migration` à partir de `12ae440`. Le merge distant `602ffa1` expose le même arbre.
- Création du suivi local, des ADR, de la cartographie de référence et des procédures de migration. La topologie des sources et les fichiers historiques d’audit restent consultables.
- SEC-001 actualise `fast-xml-parser` en 5.12.1. SEC-004 actualise Sharp en 0.35.6 et les binaires libvips associés. Les seuils de sécurité sont testés et les notices mises à jour.
- SEC-002 ajoute la garde de `electron/ipc/rendererBoundary.cjs`, active la sandbox de la fenêtre Sawa et restreint son document et ses navigations. La configuration dev par Vite est réservée au lancement depuis les sources. Les contrats et les 184 canaux existants restent accessibles à la fenêtre Sawa.
- ARC-001 introduit TypeScript 5.9.3 et deux configurations de vérification. La garde CJS utilise un premier contrat de types, sans étape de compilation requise au lancement.
- SEC-003 limite les métadonnées ComicInfo à 4 Mio sur disque et dans les chemins CBZ. Les documents plus grands sont ignorés, avec conservation du catalogue des pages.
- QA-001 applique les séparateurs Windows dans la branche Windows du watcher, conserve les noms des variantes historiques de couverture sous Linux et explicite le format de log NSIS dans son test.
- ARC-006 ajoute [validate.yml](../../.github/workflows/validate.yml), une matrice de tests, vérification des types et builds Windows/Linux. Le workflow de PR et de lancement manuel utilise des actions épinglées et désactive la publication.
- SEC-003 et ARC-003/004 extraient le protocole et les handlers médias. La politique contrôle les racines locales, les ressources du Coffre, les aperçus distants et la taille des lectures.
- SEC-004 met à niveau Electron 45.7.0, better-sqlite3 13.2.0, electron-builder 26.18.0, Vite 8.4.2 et Vitest 5.1.2. Le réordonnancement au clavier de la file fonctionne dans les trois interfaces.
- ARC-002 introduit un workspace pour l’assistant et le premier package partagé, `packages/contracts`, avec un verrouillage pnpm de qualification.
- ARC-005 extrait le modèle des espaces et onglets et réunit la définition des raccourcis du lecteur et des paramètres.
- JOB-001 borne l’exécution simultanée et distingue les tâches à relancer des annulations à préserver après redémarrage.
- SEC-005 active la sandbox de l’assistant, vérifie les canaux synchrones et regroupe le build trois étages dans un dossier de sortie isolable.
