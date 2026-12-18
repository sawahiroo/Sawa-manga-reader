# Sécurité et persistance · qualification 5.1.0

Revue du 16 décembre 2026 sur `codex/sawa-architecture-migration` au-dessus de `64623dfe`. Les campagnes utilisent des profils et des bibliothèques synthétiques. Le rapport d’installation précise les contrôles réellement exécutés dans les paquets. [Qualification](FINAL_RELEASE_READINESS.md) · [Audit historique](SECURITY_AUDIT.md)

## Frontières vérifiées

| Surface | Contrôle en place et preuve |
| --- | --- |
| Fenêtres et IPC | Le desktop et l’assistant activent `contextIsolation` et `sandbox` et exposent le preload prévu. Le garde commun vérifie l’émetteur, la frame et la navigation. Les tests de contrat, les fenêtres empaquetées et le démarrage du renderer contrôlent ces frontières. Le lancement Cinnamon a aussi relevé `NoNewPrivs: 1` et `Seccomp: 2` sur un renderer lancé depuis le bureau. |
| Médias et fichiers | La politique média résout les chemins canoniques sous les racines autorisées. Les identifiants de série et de chapitre passent par les contrôles du profil, du coffre et du contexte privé. Les tests de droits, de recherche et de visibilité couvrent les références et les réponses projetées. |
| Archives et modèles | Le module natif, le worker et les contrats de lecture imposent des limites de taille, de flux et de ressources. Les scénarios contrôlés vérifient les archives solides, chiffrées, corrompues ou au-delà des seuils. ONNX est local et facultatif. Le chargeur lie le poids à son empreinte approuvée et contrôle le contrat des tenseurs. |
| Réseau et Sources | Le transport distant borne les réponses et applique l’origine et les règles de redirection. HTTPS est le défaut. L’option HTTP concerne un serveur local configuré. Le runtime Suwayomi écoute sur la boucle locale et les ressources distantes passent par les limites du connecteur. Les parcours utilisent des catalogues et réponses contrôlés. |
| Consentement OAuth | Un retour lancé avant une déconnexion ou un nouveau consentement pouvait réinstaller le compte après une attente de chiffrement. Le main conserve l’identité de chaque tentative, refait les contrôles après les opérations asynchrones et refuse deux validations simultanées. Les tests contrôlent le retrait, le remplacement et le retour du secret chiffré sans appel distant. [Qualification en service](../testing/TRK_001_LIVE_QUALIFICATION.md) |
| Secrets et diagnostics | Les métadonnées publiques de suivi sont projetées sans jeton. L’état persistant s’appuie sur `safeStorage` lorsque disponible. Le service utilise la mémoire de session lorsque le stockage sûr est indisponible. La VM Windows a vérifié le chemin DPAPI et les tests de restauration contrôlent l’absence en clair des secrets de fixture. |
| Distribution | La qualification vérifie les identités des binaires, les ressources natives, les permissions du paquet et le contenu du dossier de notices. Les empreintes et le statut Authenticode suivent chaque artefact. |

L’audit npm du 16 décembre relève zéro avis sur l’arbre de production et treize avec l’outillage, dont douze modérés et un élevé pour `tar` de packaging. Le recensement des dépendances npm et la revue du runtime couvrent des surfaces différentes. La mise à niveau majeure de `tar` appelle une qualification de l’outil qui l’intègre. [Avis node-tar](https://github.com/advisories/GHSA-mhqm-9wj8-w7r4) · [Passage à tar 8](https://github.com/isaacs/node-tar/releases/tag/v8.0.0) · [Guide Electron](https://www.electronjs.org/docs/latest/tutorial/security)

## Autorités de données

| Domaine | Autorité et restauration |
| --- | --- |
| Profils, progression et état personnel | Core 3 avec `profile_reading_progress` pour la progression, `profile_state` pour les propriétés et `reading_events` pour les observations. Les clés lient les données au profil et aux identifiants existants. Un instantané SQLite autonome vérifie l’intégrité et les clés étrangères. |
| Sources, suivi et Vision | Préférences et associations dans le Core 3. Les sidecars d’import appartiennent aux bibliothèques et les fichiers du runtime Suwayomi restent dans son espace. Les corrections Vision par page sont dans le profil. Le cache des variantes est reconstructible. |
| Catalogue, fenêtres de transition et tâches | Les JSON historiques sont lisibles sur les copies V1, V2 et V7 segmenté. Les index et comptages reconstruisibles gardent leur responsabilité. Le Core 3 porte l’état personnel après bascule. Les jobs et recherches dérivées résident dans `derived/library.db`. |
| Déplacements physiques | Le journal `organizer-journal` décrit les transactions. Les originaux intervolumes conservés et les zones intermédiaires résident sous `.sawa-organisateur` sur les volumes concernés. |

Le retour V1, V2, V7 et Core 2 a vérifié les états, les relations SQLite et les empreintes des fichiers. Les copies d’essai refont la capture ou la restauration après une erreur `ENOSPC` injectée pendant une deuxième copie. La destination partielle disparaît, l’original et l’instantané restent lisibles et le nouvel essai réussit. Les essais servent à vérifier le traitement du retour système sans saturer un disque réel. [Tests de qualification](../../tests/phase8-data.test.js) · [Matrice canonique](../architecture/DATA_ARCHITECTURE.md)

L’instantané de migration couvre l’espace personnel listé par son manifeste. Le journal de l’organisateur et les fichiers de récupération intervolumes suivent une sauvegarde séparée. Clore ou récupérer tout déplacement avant une capture de migration. Pour garder la possibilité d’annuler une opération terminée, conserver le journal et les dossiers de récupération de ses volumes. Vérifier leurs chemins avant d’ouvrir une restauration. [Migration](../migration/DATA_MIGRATION.md) · [Retour arrière](../migration/ROLLBACK_PROCEDURES.md)
