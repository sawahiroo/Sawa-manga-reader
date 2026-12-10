# Checklist de migration Sawa

Cocher une tâche après satisfaction de ses critères dans le [registre des tâches](TASK_REGISTRY.md). Les identifiants restent stables. La [roadmap](ROADMAP.md) porte les conditions de passage entre phases.

## Phase 0 — Audit

- [x] AUD-001 — Mandat et état Git
- [x] AUD-002 — Inventaire du code et parité
- [x] AUD-003 — Contrats IPC et persistance
- [x] AUD-004 — Sécurité et dépendances
- [x] AUD-005 — Vérification de référence et performance
- [x] AUD-006 — Suivi et checkpoint initial

## Phase 1 — Foundation

- [x] SEC-001 — Dépendances de production et import ComicInfo
- [x] SEC-002 — Identifier les émetteurs et durcir la fenêtre Sawa
- [x] SEC-003 — Contrôles des médias et des entrées externes
- [x] SEC-004 — Mise à niveau du runtime et des outils
- [x] ARC-001 — TypeScript strict et modèles partagés
- [x] ARC-002 — Organisation du monorepo
- [x] ARC-003 — Contrats typés et schémas de validation
- [x] ARC-004 — Extraire les contrôleurs et services du main
- [x] ARC-005 — Décomposer les interfaces et paramètres
- [x] ARC-006 — CI et builds reproductibles
- [x] QA-001 — Chemins historiques et vérifications multiplateformes
- [x] JOB-001 — Priorités et ressources du gestionnaire de tâches
- [x] SEC-005 — Durcir l’assistant Windows distinct

## Phase 2 — Data & Profiles

- [ ] DATA-001 — Schéma canonique et propriétaire des écritures
- [ ] DATA-002 — Sauvegarde cohérente et migrations versionnées
- [ ] DATA-003 — Importer le JSON puis basculer par domaine
- [ ] DATA-004 — Repositories, index et caches
- [ ] DATA-005 — Événements de lecture versionnés
- [ ] PRO-001 — Profil principal et cloisonnement
- [ ] PRO-002 — Gestion des profils et comptes indépendants

## Phase 3 — Native Core

- [ ] NAT-001 — Cargo, N-API et façade ArchiveEngine
- [ ] NAT-002 — Worker, accès à la demande et limites
- [ ] FMT-001 — CBR/RAR, CB7/7z et ZIP
- [ ] FMT-002 — EPUB FXL, images et étude des formats secondaires
- [ ] NAT-003 — Intégrité, analyse, scan et empreintes
- [ ] NAT-004 — Packaging et contrôle des licences natives

## Phase 4 — Library Tools

- [ ] LIB-001 — Numérotation et doublons
- [ ] LIB-002 — Complétude et interface
- [ ] ORG-001 — Plan de nommage et simulation
- [ ] ORG-002 — Exécution, annulation et récupération

## Phase 5 — Personal Experience

- [ ] READ-001 — Séparer le moteur de lecture
- [ ] READ-002 — Automatiser lecture et commandes
- [ ] READ-003 — Accessibilité et assistance OCR
- [ ] COL-001 — Étendre les collections à règles
- [ ] COL-002 — Suggestions et recommandations
- [ ] STAT-001 — Sessions, inactivité et agrégations
- [ ] STAT-002 — Tableau de bord, calendrier et export

## Phase 6 — Connected Library

- [ ] PRV-001 — Contrats, capacités, authentification, Suwayomi
- [ ] TRK-001 — AniList et MyAnimeList
- [ ] TRK-002 — File hors ligne et conflits de suivi
- [ ] UPD-001 — Centre de mises à jour
- [ ] REM-001 — OPDS, Kavita et Komga
- [ ] REM-002 — WebDAV et partages réseau
- [ ] CON-001 — Préparation architecturale de Sawa Connect

## Phase 7 — Vision

- [ ] VIS-001 — Étude Python et données d’évaluation
- [ ] VIS-002 — ONNX et ressources d’inférence
- [ ] VIS-003 — Détection et corrections des cases
- [ ] VIS-004 — Variantes d’image et restauration

## Phase 8 — Stabilisation

- [ ] REL-001 — Parité, mesures et validation des migrations
- [ ] REL-002 — Artefacts, documentation et checkpoint stable
