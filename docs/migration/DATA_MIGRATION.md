# Migration des données SQLite

La [matrice de persistance](../architecture/DATA_ARCHITECTURE.md) est le registre canonique des catégories, origines et destinations.

Le protocole cible fige les écritures concernées, capture un instantané cohérent de SQLite avec ses mécanismes de sauvegarde et conserve les fichiers personnels associés. L’import lit une copie des sources, classe les données rejetées avec un motif sans exposer de secret, transforme les identifiants et écrit par transaction versionnée. La vérification contrôle au minimum les clés orphelines, les totaux par domaine, des échantillons de relations, la persistance des annotations/ancres et l’état du coffre.

Cas de test · profil vierge, V1, V2, V7 segmenté, base Core présente ou absente, sources liées, catégories déconnectées, coffre et onglets incognito, sauvegarde interrompue, import rejoué, échec de transaction et restauration. Les événements de lecture sont enregistrés à partir du déploiement de la collecte. Les mesures de temps plus anciennes restent inconnues.

## Préparer la progression sur une copie

Fermer Sawa et arrêter Suwayomi ainsi que les tâches liées au profil. Utiliser une fixture ou une copie isolée comme source. Choisir trois nouvelles destinations, hors du dossier source, dans un répertoire privé existant. Lancer les commandes depuis la racine du dépôt avec les dépendances installées.

```powershell
node scripts/data-migration.cjs backup "<profil-source>" "<instantane>"
node scripts/data-migration.cjs prepare-progress "<instantane>" "<profil-candidat>"
node scripts/data-migration.cjs restore "<instantane>" "<profil-retour>"
```

La sauvegarde inclut les états historiques V1, V2 et segmentés quand ils existent, les couvertures gérées, les données Sources et leur runtime local, les plugins du profil, l’image de fond, les sauvegardes locales, les marqueurs de reprise et les bases Core et dérivée. L’API de sauvegarde SQLite incorpore les transactions validées du WAL. Les deux copies SQLite sont autonomes et vérifiées. Le manifeste v1 contient une empreinte SHA-256 par fichier et figure dans le dossier à la fin de la capture. La restauration vérifie les empreintes et l’intégrité des bases dans un nouveau dossier.

Les originaux et leurs sidecars restent dans les bibliothèques physiques déclarées dans l’état. Le snapshot couvre les fichiers du profil listés ci-dessus. Les caches reconstruisibles, les fichiers hors profil et les clés du magasin de secrets du système restent à leur emplacement. Le blob du coffre est capturé tel quel dans l’état. Son déverrouillage dépend du compte et de l’environnement système d’origine.

Le candidat conserve ses JSON et ouvre le Core au schéma 2. La progression va dans le profil `main` avec les références de chapitre historiques, y compris les chapitres absents du scan. L’import compare chaque valeur relue à la représentation normalisée, conserve les ancres et les dates existantes et inscrit son résultat dans la même transaction. Une nouvelle exécution sur les mêmes données conserve le résultat. Des données différentes exigent un nouveau candidat.

## Activation dans Sawa

Au premier démarrage normal, Sawa conserve un instantané de l’espace de travail dans `migration-backups/pre-progress-…`. Le marqueur `progress-sqlite.json` permet de reprendre une activation préparée. Le Core 3 importe ensuite les données personnelles et Sources du profil depuis un instantané vérifié. Une installation ayant déjà activé le Core 2 crée `migration-backups/pre-profile-state-…` avant cette deuxième bascule. Les valeurs sont comparées dans la transaction avant l’inscription du résultat d’import. Si une capture échoue, l’API de diagnostic expose le domaine différé et son motif.

Après activation, la progression, les états de lecture, les récents, les préférences, la session, l’organisation, les annotations, les métadonnées, les identités, le coffre et les réglages Sources sont lus dans SQLite pour le profil courant. `state.json` sert au démarrage et aux structures reconstruisibles de scan et de comptage PDF. Les segments JSON historiques servent à la restauration. Les fichiers d’origine, les couvertures gérées et les données de l’instance Suwayomi restent dans leurs emplacements respectifs.

## Deux profils sur une bibliothèque

Dans **Paramètres → Profils**, choisir **Nouveau profil**, saisir un nom et choisir un avatar. **Ouvrir ce profil** termine la session et redémarre dans le profil choisi. Le changement est disponible à la fin des tâches en cours. **Retirer le profil** masque le profil secondaire et conserve ses données dans l’espace de travail. Sawa protège le profil courant et le principal contre ce retrait.

Un profil neuf reprend les dossiers accessibles de la bibliothèque, en écartant les catégories privées et les dossiers contenant des œuvres privées connues. Les originaux restent communs. Chaque profil conserve ses choix de dossiers, ses préférences, son organisation, son historique, ses index et son espace de données Suwayomi. L’option `--sawa-profile=<id>` reste disponible pour les essais et l’administration locale. Le lancement ordinaire ouvre `main`.

Les sauvegardes hors ligne de l’espace de travail incluent les données personnelles des profils secondaires et la base Core commune. La restauration d’une sauvegarde proposée par l’API de maintenance est limitée au dossier de sauvegardes du profil courant. Le dialogue natif sert aux imports de fichiers choisis par la personne.

Le Core conserve séparément par profil les réglages de la bibliothèque connectée et les corrections Vision. La sauvegarde contient ces réglages et corrections, ainsi que les blobs des connexions protégées par le magasin système. La réouverture d’une connexion protégée dépend de l’accès au même magasin. Lorsque la protection système est indisponible, les secrets de connexion restent en mémoire et la reconnexion est nécessaire après fermeture du profil. Les variantes Vision et les caches sont temporaires. [Bibliothèque connectée](../architecture/CONNECTED_LIBRARY.md) · [Vision](../architecture/VISION.md)

## Événements de lecture

Le Core enregistre des observations versionnées avec l’identifiant du profil, l’œuvre, le chapitre, la page et la date. La transaction de progression déduplique les envois rejoués. La durée est calculée entre observations successives dans le lecteur visible et actif. Après une perte de focus, un changement de chapitre ou plus de trente secondes entre observations, le nouvel intervalle repart à zéro. Les onglets incognito et les œuvres du coffre sont exclus de la collecte. Les anciennes progressions conservent leurs dates et ancres existantes. Les tableaux de statistiques relèvent de la phase Personal Experience.
