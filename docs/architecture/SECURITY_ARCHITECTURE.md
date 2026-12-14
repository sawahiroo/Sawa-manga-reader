# Architecture de sécurité

Les fenêtres séparent renderer et main. Chaque contrat documente l’émetteur autorisé, le contexte résolu côté backend, la validation des arguments et l’accès métier. Le transport renvoie des erreurs compréhensibles et les logs utilisent le minimum d’information personnelle.

Les médias sont résolus via des capacités ou chemins référencés avec contrôles canoniques. Le périmètre couvre bibliothèque inscrite, coffre, caches et ressources gérées. La lecture d’archives limite les entrées, la taille et la décompression. Les connecteurs distant et le téléchargement utilisent une politique réseau adaptée aux capacités autorisées.

Suwayomi écoute sur l’interface de boucle locale. Les dépôts/extensions, les téléversements et les modèles ont chacun une origine contrôlée. Les tokens de suivi seront isolés par profil et résolus côté backend. Le coffre est un contrôle d’accès applicatif. Le chiffrement des fichiers stockés dépend du volume et de sa configuration.

## Contrôles en place dans Foundation

- Les deux fenêtres principales vérifient l’émetteur des IPC, la frame principale et le document de l’application. L’assistant applique aussi ce contrôle à ses deux canaux synchrones. Les fenêtres utilisent un preload explicite et une sandbox. La CSP de production limite les scripts au contenu local.
- Le protocole `manga:` autorise les lectures dans les bibliothèques configurées et les répertoires gérés par Sawa après résolution du chemin réel. La politique vérifie les dossiers, les œuvres et les couvertures privées lorsque le Coffre est verrouillé. La résolution est renouvelée avant l’envoi des données après une opération asynchrone.
- Le renderer obtient des identifiants pour les aperçus distants inscrits par le service de catalogues. Ce service limite les redirections à la même origine et borne le délai et la taille de réponse. Les intégrations web restantes gardent les contrôles de leurs adaptateurs.
- Les fichiers ComicInfo sont bornés à 4 Mio, les répertoires centraux ZIP à 32 Mio et les pages d’archive lues à 96 Mio. Un PDF est contrôlé avant sa lecture côté main.

Voir l’[audit de sécurité](../audit/SECURITY_AUDIT.md) pour l’écart entre référence et cible.
