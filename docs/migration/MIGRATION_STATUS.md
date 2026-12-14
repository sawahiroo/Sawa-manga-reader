# État de la migration des données

Au 9 décembre 2026, le système utilise la migration historique Core et des écritures JSON segmentées. Les tables existantes constituent le point de départ d’un schéma par domaine. Aucune bascule vers la nouvelle autorité SQLite n’a encore été validée. Les tâches DATA-001 à DATA-004 portent le schéma, la sauvegarde, l’import transactionnel et la bascule.

Foundation conserve les formats historiques et vérifie leur lecture avec le nouveau runtime et son module SQLite. L’extraction du modèle de session des onglets conserve les versions 2 à 8. La file persistante distingue une tâche interrompue récupérable d’une annulation demandée avant l’arrêt.

Au 11 décembre 2026, la phase Data & Profiles est clôturée. Le Core 3 porte la progression, les états personnels, les réglages Sources et les événements de lecture. L’import V1/V2/V7 affecte les données au profil principal et compare les valeurs dans la transaction. Les profils secondaires accèdent aux mêmes fichiers physiques selon leurs dossiers autorisés et possèdent leurs données personnelles et leur instance Sources. La [procédure](DATA_MIGRATION.md#activation-dans-sawa) décrit la reprise, la restauration et la gestion depuis les paramètres.

Voir la [matrice](../architecture/DATA_ARCHITECTURE.md) pour l’autorité réelle de chaque donnée et [TEST_RESULTS](../testing/TEST_RESULTS.md) pour les tests historiques et actuels.
