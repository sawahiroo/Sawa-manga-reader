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

Clôturée le 11 décembre 2026. Le [registre](TASK_REGISTRY.md#phase-2--data--profiles) consigne les sept validations.

- [x] DATA-001 — Schéma canonique et propriétaire des écritures
- [x] DATA-002 — Sauvegarde cohérente et migrations versionnées
- [x] DATA-003 — Importer le JSON puis basculer par domaine
- [x] DATA-004 — Repositories, index et caches
- [x] DATA-005 — Événements de lecture versionnés
- [x] PRO-001 — Profil principal et cloisonnement
- [x] PRO-002 — Gestion des profils et comptes indépendants

## Phase 3 — Native Core

Validée le 11 décembre 2026. Les formats, l’intégrité et les installations de qualification sont documentés dans [TEST_RESULTS](../testing/TEST_RESULTS.md#native-core--clôture-de-phase-3--11-décembre-2026).

- [x] NAT-001 — Cargo, N-API et façade ArchiveEngine
- [x] NAT-002 — Worker, accès à la demande et limites
- [x] FMT-001 — CBR/RAR, CB7/7z et ZIP
- [x] FMT-002 — EPUB FXL, images et étude des formats secondaires
- [x] NAT-003 — Intégrité, analyse, scan et empreintes
- [x] NAT-004 — Packaging et contrôle des licences natives

## Phase 4 — Library Tools

Validée le 11 décembre 2026. La comparaison des catalogues, le plan de nommage et les déplacements avec restauration ont été qualifiés. [Résultats ORG-002](../testing/TEST_RESULTS.md#library-tools--clôture-org-002--11-décembre-2026)

- [x] LIB-001 — Numérotation et doublons
- [x] LIB-002 — Complétude et interface
- [x] ORG-001 — Plan de nommage et simulation
- [x] ORG-002 — Exécution, annulation et récupération

## Phase 5 — Personal Experience

- [x] READ-001 — Séparer le moteur de lecture
- [x] READ-002 — Automatiser lecture et commandes
- [x] READ-003 — Accessibilité et assistance OCR
- [x] COL-001 — Étendre les collections à règles
- [x] COL-002 — Suggestions et recommandations
- [x] STAT-001 — Sessions, inactivité et agrégations
- [x] STAT-002 — Tableau de bord, calendrier et export

## Phase 6 — Connected Library

- [x] PRV-001 — Contrats, capacités, authentification, Suwayomi
- [x] TRK-001 — AniList et MyAnimeList. Canaris réels avec comptes autorisés
- [x] TRK-002 — File hors ligne et conflits de suivi
- [x] UPD-001 — Centre de mises à jour
- [x] REM-001 — OPDS, Kavita et Komga
- [x] REM-002 — WebDAV et partages réseau
- [x] CON-001 — Préparation architecturale de Sawa Connect

## Phase 7 — Vision

- [x] VIS-001 — Étude Python et données d’évaluation
- [x] VIS-002 — ONNX et ressources d’inférence
- [x] VIS-003 — Détection et corrections des cases
- [x] VIS-004 — Variantes d’image et restauration

## Phase 8 — Stabilisation

- [x] REL-001 — Parité, mesures et validation des migrations
- [x] REL-002 — Artefacts, documentation et checkpoint stable
- [x] QA-FINAL-001 — Audit indépendant des 13 fonctions et de la parité
- [x] UX-FINAL-001 — Vérification visuelle des trois interfaces
- [x] PERF-FINAL-001 — Mesures de ressources, échelle et endurance
- [x] VISION-FINAL-001 — Revue complémentaire de Sawa Vision
- [x] DATA-FINAL-001 — Audit de persistance et des reprises
- [x] SEC-FINAL-001 — Audit défensif et confidentialité
- [x] DOC-FINAL-001 — README et documents de distribution bilingues
- [x] REL-FINAL-001 — Rapport canonique et verdict de préparation

## Publication 6.0.0

- [x] Numéro de version, README et notes de distribution
- [ ] Installateurs, vérifications ciblées et empreintes
- [ ] Branche poussée, contrôles GitHub et fusion sur main
- [ ] Tag et release stable avec téléchargements vérifiés
