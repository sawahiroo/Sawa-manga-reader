# Risques

| ID | Risque | Priorité | Contrôle et tâche |
| --- | --- | --- | --- |
| R-01 | Avis résiduel sur le tar utilisé par l’outillage de build et date de fin de support du runtime | Haute | SEC-004 intègre Electron 45.7.0. Audit de production à zéro et suivi des avis de l’outillage |
| R-02 | Le bridge et le protocole média couvrent des opérations privilégiées | Critique | SEC-002 pour l’émetteur, SEC-003 pour la politique média et réseau |
| R-03 | Coexistence JSON, Core SQLite et base dérivée avec écritures à rythmes différents | Critique | DATA-001 à DATA-004, sauvegarde cohérente, tests de reprise |
| R-04 | Fuites de confidentialité via index, caches, sessions ou comptes externes | Critique | PRO-001, SEC-003 et assertions croisées tout au long des phases |
| R-05 | Corruption ou perte d’originaux lors de déplacements | Critique | ORG-001/002, plan confirmé, contrôles et journal de récupération |
| R-06 | Incompatibilité N-API/ABI, binaires indisponibles ou licence incompatible | Haute | NAT-001/004, CI et repli historique |
| R-07 | Test Playwright intermittent à la fermeture ou après redimensionnement | Haute | Fenêtres testées en série, dimensions du viewport synchronisées, traces et mesures conservées |
| R-08 | Index OCR ou état des tâches purgé comme un cache ordinaire | Haute | DATA-004, export/contrôle de ce qui est durable et coût de reconstruction |
| R-09 | Services tiers variables, quotas et restrictions d’authentification | Haute | PRV-001, TRK-002, fixtures et canaris indépendants |
| R-10 | Saturation disque, mémoire ou GPU en arrière-plan | Haute | JOB-001 limite le parallélisme et préserve la priorité lecture. NAT-002 et VIS-002 traitent les charges natives et GPU |
| R-11 | Consentement UAC et mises à niveau NSIS sur un poste existant | Normale | SEC-005 valide les installations propres utilisateur et machine sur des VM Windows jetables. Les VM hébergées désactivent la demande de consentement UAC |
