# Qualification réelle AniList et MyAnimeList

Les parcours contrôlés vérifient les contrats et la file de suivi. TRK-001 couvre la validation supplémentaire des services distants avec un espace Sawa isolé, une application OAuth enregistrée et un compte autorisé par fournisseur. Le compte doit permettre un essai d’écriture sur une entrée de suivi prévue à cet effet. Les accès restent dans le coffre de secrets. [AniList OAuth](https://github.com/AniList/docs/blob/master/docs/guide/auth/authorization-code.md) · [MyAnimeList OAuth](https://myanimelist.net/apiconfig/references/authorization)

## Préparation

1. Enregistrer un client de test par fournisseur et noter l’URL exacte du retour autorisé. L’application Sawa ouvre le consentement dans le navigateur et reçoit l’URL complète du retour dans son formulaire. Le code et l’état du retour doivent rester dans ce formulaire. La fenêtre de consentement expire après cinq minutes.
2. Créer un dossier de données de test distinct et lancer Sawa avec `SAWA_USER_DATA_PATH` pointant vers ce dossier. Ajouter une bibliothèque synthétique avec au moins une œuvre publique et une entrée privée de garde. Créer un deuxième profil partageant les fichiers.
3. Depuis **Sources → Bibliothèque connectée → Suivi de lecture**, sélectionner le fournisseur, fournir les champs du client de test et lancer la connexion. Le consentement doit revenir au même client, à la même adresse et avec l’état attendu. Confirmer l’identité du compte à partir du compte de test affiché.

## Contrôles et résultats attendus

| Étape | Observation attendue |
| --- | --- |
| Recherche, liste et association | Rechercher une œuvre de test, lire la liste et associer uniquement la série publique. Le profil de garde conserve une liste de connexions et d’associations distincte. |
| Écriture réelle | Relever l’état de l’entrée de test. Envoyer un changement borné de chapitre, volume, statut ou note depuis Sawa, puis relire l’entrée depuis le fournisseur. Enregistrer le succès pour chaque champ essayé et rétablir les valeurs de départ sur le compte de test. |
| Conflit et répétition | Modifier un même champ sur le compte de test entre la lecture et l’envoi. Vérifier la proposition de résolution. Consigner ce que rapporte l’API après le choix et la répétition de l’envoi. |
| Hors ligne et débit | Interrompre la connexion du seul environnement de test, observer la file puis rétablir la connexion. Utiliser les fixtures pour les erreurs HTTP 429 et le temps de renouvellement lorsque le service ne permet pas de produire ces conditions à la demande. |
| Déconnexion | Vérifier le retrait du compte et de ses secrets locaux, puis l’impossibilité de réinstaller une autorisation annulée à partir d’un retour précédent. Si le fournisseur propose une révocation du client, l’exercer sur l’application de test et relever sa conséquence. |

Consigner la version, le fournisseur, la date et les résultats des opérations. Le compte peut être représenté par un alias de test et la série par un identifiant public. Les URLs de retour complètes, codes, mots de passe et jetons restent hors du rapport. [Architecture et stockage](../architecture/CONNECTED_LIBRARY.md)

Les vérifications locales contrôlées se lancent depuis la racine du dépôt.

```powershell
npm test -- tests/tracking-providers.test.js tests/connected-library.test.js tests/tracking-outbox.test.js
npm run test:e2e -- sawa-5-0-phase6-tracking --output <répertoire-isolé>
```

## État de la qualification réelle

| Fournisseur | Tentative du 16 décembre 2026 | Dernière étape atteinte |
| --- | --- | --- |
| AniList | Deux accès autorisés ont été essayés dans un navigateur isolé. | Le contrôle de présence humaine précède la création de session. Client de qualification, consentement, lecture et écriture sont à vérifier. |
| MyAnimeList | La page d'accès développeur et l'inscription ont été consultées. Aucun accès de qualification n'a été identifié dans le coffre consulté. | L'inscription ou la connexion passe par une session interactive. Client de qualification, consentement, lecture et écriture sont à vérifier. |

## Canari AniList du 17 décembre 2026

La session interactive a permis d’enregistrer un client de qualification et d’autoriser le retour OAuth sur la boucle locale. Le service de suivi Sawa 5.1.0, l’adaptateur AniList et la file de suivi de production ont tourné depuis les sources avec un profil synthétique en mémoire. L’échange du code retourne HTTP 200 et le compte retourné correspond à la session.

Une lecture authentifiée confirme l’absence initiale de l’œuvre de test (ID public AniList `30004`). Le harnais crée une entrée temporaire privée, au statut `PLANNING` et à la progression 0. Après l’association dans Sawa, la file termine l’écriture OAuth de la progression à 1 avec le statut `done`. Une nouvelle requête GraphQL indépendante retrouve la même entrée, toujours privée, avec la progression 1 et le statut `PLANNING`. Le test supprime cette seule entrée et une dernière lecture confirme son absence.

L’autorisation du client de test a été révoquée dans les paramètres AniList et sa disparition de la liste des applications connectées a été vérifiée. Le client reste enregistré côté développeur. Les secrets du processus de test sont restés en mémoire. Ce canari couvre la progression au niveau du service et de la file. Le parcours de formulaires Electron reste couvert par les essais sur réponses contrôlées. MyAnimeList reste à qualifier.

## Reprise MyAnimeList du 17 décembre 2026

Les quatre coffres Proton Pass consultés ne contiennent aucune entrée identifiée comme MyAnimeList. Le navigateur intégré bloque le domaine avant de charger la page de configuration OAuth. L’échange de jeton, l’écriture et la relecture réelles restent à exécuter. Les 13 tests ciblés des adaptateurs, du service de suivi et de la file passent sur réponses contrôlées. TRK-001 reste `BLOCKED` pour MyAnimeList. [Blocage et accès](../roadmap/BLOCKERS.md)

Le propriétaire a ensuite créé le client de qualification et enregistré sa configuration dans Proton Pass. Le harnais a relu l’identifiant du client et vérifié la redirection `http://localhost:49173/myanimelist/callback`. Le relais local attend le consentement avant toute écriture distante.

Le 18 décembre, le premier relais avait expiré avant le consentement, ce qui explique le refus de connexion sur `localhost`. La session Proton Pass a été renouvelée et le relais a redémarré sur le même port avec une disponibilité de 30 minutes. Le relais s’est fermé automatiquement après le canari réussi.

## Canari MyAnimeList du 18 décembre 2026

Le retour OAuth sur la boucle locale a été accepté. L’échange du code a répondu HTTP 200 et le service de suivi Sawa a vérifié le compte actif côté MyAnimeList. Une lecture authentifiée a confirmé l’absence initiale de l’œuvre de test (ID public MyAnimeList 4).

Le service de suivi et la file de Sawa 5.1.0, exécutés depuis les sources avec un profil isolé en mémoire, ont créé l’entrée avec une progression d’un chapitre. La mutation HTTP a répondu 200 et la file a terminé avec le statut `done`. Une nouvelle requête authentifiée, distincte de la réponse à la mutation, a relu `num_chapters_read = 1` et le statut `plan_to_read` pour la même œuvre.

Le retrait de la seule entrée de test a répondu HTTP 200. Une dernière lecture confirme son absence. Sawa a libéré la connexion locale et le relais a fermé son port. La révocation du client côté MyAnimeList reste hors de la preuve. Les canaris de progression et de relecture passent sur les deux fournisseurs et TRK-001 est validée. Les autres champs et cas de conflit conservent leurs preuves sur réponses contrôlées.
