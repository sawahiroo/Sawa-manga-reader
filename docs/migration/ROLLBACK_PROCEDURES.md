# Retour arrière et récupération

Répéter d’abord cette procédure sur un profil synthétique ou une copie isolée.

1. Arrêter Sawa et vérifier l’arrêt des tâches qui écrivent sur le profil et les ressources concernées.
2. Conserver un instantané du profil courant, ses journaux et la version logicielle. Vérifier les empreintes des sauvegardes disponibles.
3. Restaurer l’instantané cohérent d’avant migration dans un autre dossier de profil et lancer la version correspondante, avec les fichiers d’origine accessibles en lecture.
4. Vérifier intégrité SQLite, catalogue, favoris, progression, coffre, collections, annotations, recherche et références. Contrôler que les originaux sont intacts.
5. Si la période post-migration contient des données nouvelles, prévoir leur export ou leur réconciliation avant de remplacer le profil actif. Enregistrer les contrôles, versions et dates utilisés.

Pour un retour après migration, utiliser l’instantané hors ligne de l’espace de travail. La sauvegarde JSON/ZIP de maintenance protège l’état exporté et ses couvertures. Conserver à part les répertoires `pre-progress-…` et `pre-profile-state-…` nécessaires au retour. Une capture hors ligne couvre les données du profil courant et des profils secondaires via le Core commun, et les anciens instantanés restent dans `migration-backups` du dossier source.

Terminer ou récupérer les opérations physiques de l’organisateur avant la capture. L’instantané de migration ne contient pas `organizer-journal` ni les originaux intervolumes sous `.sawa-organisateur`. Pour garder une annulation disponible, conserver séparément ces éléments et les chemins des bibliothèques correspondantes. Vérifier que la copie restaurée pointe vers les volumes attendus avant de reprendre une opération.

Le [lot de progression](DATA_MIGRATION.md#préparer-la-progression-sur-une-copie) utilise `restore <instantane> <profil-retour>`. Le répertoire cible doit être nouveau. Un instantané interrompu avant l’écriture du manifeste ou modifié après capture est refusé. Lancer Sawa avec `SAWA_USER_DATA_PATH` pointant sur le profil restauré. Les chemins des bibliothèques physiques doivent rester accessibles. Les essais du 13 décembre 2026 vérifient la restauration des formats V1, V2, V7 segmenté et du Core 2 en environnement isolé. Le protocole laisse la réconciliation des écritures postérieures à un traitement distinct à partir de l’instantané courant. [Tests de qualification](../../tests/phase8-data.test.js)

Pour revenir à la version d’avant la bascule, utiliser l’instantané `migration-backups/pre-progress-…` et ouvrir la copie avec la version antérieure. La version actuelle active SQLite lorsqu’elle ouvre un profil historique. Un instantané pris après activation conserve la base canonique, le marqueur d’activation et les fichiers personnels des profils secondaires. Les progressions postérieures à la sauvegarde de retour doivent être conservées dans un instantané courant avant la restauration.

Pour revenir du Core 3 à la progression seule du Core 2, restaurer l’instantané `migration-backups/pre-profile-state-…` lorsqu’il existe. Le test Electron Windows du 11 décembre 2026 a également restauré et déverrouillé le coffre avec le même compte système. Le test Ubuntu a vérifié la protection locale de Sawa. [Résultats Data & Profiles](../testing/TEST_RESULTS.md#data--profiles--clôture-windows-et-ubuntu--11-décembre-2026)
