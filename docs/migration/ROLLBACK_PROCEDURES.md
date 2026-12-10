# Retour arrière et récupération

Procédure cible à valider dans DATA-002 et DATA-003. Répéter d’abord sur un profil synthétique ou une copie isolée.

1. Arrêter Sawa et vérifier l’arrêt des tâches qui écrivent sur le profil et les ressources concernées.
2. Conserver un instantané du profil courant, ses journaux et la version logicielle. Vérifier les empreintes des sauvegardes disponibles.
3. Restaurer l’instantané cohérent d’avant migration dans un autre dossier de profil et lancer la version correspondante, avec les fichiers d’origine accessibles en lecture.
4. Vérifier intégrité SQLite, catalogue, favoris, progression, coffre, collections, annotations, recherche et références. Contrôler que les originaux sont intacts.
5. Si la période post-migration contient des données nouvelles, prévoir leur export ou leur réconciliation avant de remplacer le profil actif. Enregistrer les contrôles, versions et dates utilisés.

La sauvegarde JSON/ZIP actuelle protège l’état exporté et ses couvertures. Vérifier explicitement l’inclusion de SQLite, des données du runtime, des résultats durables et des secrets avant de l’utiliser comme sauvegarde complète de la future migration.
