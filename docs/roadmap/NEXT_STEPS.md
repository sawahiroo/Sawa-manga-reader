# Prochaines tâches

| Ordre | Tâche et raison | Prérequis | Fichiers et résultat attendu | Vérifications |
| --- | --- | --- | --- | --- |
| 1 | SEC-005 · Éprouver l’installation NSIS en VM | Windows jetable disponible et exécutable 5.0.2 du checkpoint | Consigner l’installation, l’élévation, le démarrage de l’exécutable installé et les raccourcis | Installation propre, mise à niveau sur fixture, installation par utilisateur et scénario administrateur |
| 2 | ARC-006 · Déclencher la CI hébergée | Branche ou PR autorisée pour le workflow | Exécuter `validate.yml` et rattacher la preuve au checkpoint | Matrice Windows/Ubuntu, tests et builds sans publication |
| 3 | Compléter l’essai sur un bureau Mint Cinnamon | Paquet Debian 5.0.2 amd64 du checkpoint et session Mint exploitable | Compléter les preuves Xvfb dans `TEST_RESULTS.md` | Lancement depuis le menu, intégration de fenêtre et démarrage normal avec sandbox |
| 4 | DATA-001 et DATA-002 · Figer schéma et sauvegarde de migration | Checkpoint Foundation validé | Schéma versionné et procédure de restauration répétée avant toute activation | Fixtures anciennes, interruption, intégrité |
