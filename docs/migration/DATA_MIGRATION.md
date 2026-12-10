# Migration des données SQLite

La [matrice de persistance](../architecture/DATA_ARCHITECTURE.md) est le registre canonique des catégories, origines et destinations.

Le protocole cible fige les écritures concernées, capture un instantané cohérent de SQLite avec ses mécanismes de sauvegarde et conserve les fichiers personnels associés. L’import lit une copie des sources, classe les données rejetées avec un motif sans exposer de secret, transforme les identifiants et écrit par transaction versionnée. La vérification contrôle au minimum les clés orphelines, les totaux par domaine, des échantillons de relations, la persistance des annotations/ancres et l’état du coffre.

Cas de test · profil vierge, V1, V2, V7 segmenté, base Core présente ou absente, sources liées, catégories déconnectées, coffre et onglets incognito, sauvegarde interrompue, import rejoué, échec de transaction et restauration. Les événements de lecture sont enregistrés à partir du déploiement de la collecte. Les mesures de temps plus anciennes restent inconnues.
