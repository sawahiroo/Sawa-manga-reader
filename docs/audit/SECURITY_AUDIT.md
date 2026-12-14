# Audit de sécurité · référence et remédiation

| Surface | Constat dans la référence 5.0.2 | Travail de couverture |
| --- | --- | --- |
| Fenêtres, CSP et transport | `contextIsolation: true`, `nodeIntegration: false`, sandbox désactivée sur les fenêtres principales, aucun contrôle d’émetteur commun ni politique de navigation globale. Le preload expose une liste explicite de méthodes. CSP à établir sur les deux renderers | SEC-002 pour la fenêtre desktop et l’assistant. ARC-003 et SEC-003 pour les contrats et CSP |
| Média local | Chemins des PDF bornés par racines canoniques et taille dans `mediaFileAccess`. Le chemin du protocole `manga` et les flux d’archive nécessitent une politique commune sur les ressources et le Coffre | SEC-003, tests d’appartenance et de confidentialité |
| Archives et ComicInfo | Yauzl lit les entrées, cache avec plafond, export transactionnel et sauvegardes avec contrôles. Les allocations par flux et le volume par entrée nécessitent des garde-fous dédiés. Version XML signalée par npm | SEC-001, SEC-003 et NAT-002 |
| Confidentialité | Filtrage du Coffre et des recherches, nettoyage de session et verrouillage. Le chiffrement du volume dépend de sa configuration. Le PIN a une protection OS lorsque prise en charge | PRO-001, vérifications croisées, recherche, cache, miniatures, statistiques et sources |
| Réseau et extensions | Suwayomi sur `127.0.0.1`, extensions et dépôts gérés. Les URL de média distant acceptent HTTP(S). Auditer les frontières de provenance, redirections et secrets avant les futurs connecteurs | SEC-003, PRV-001, TRK-001 |
| Runtime et outillage | Electron 30 hors support, avis npm documentés | SEC-004 et [audit dépendances](DEPENDENCY_AUDIT.md) |

Les écarts sont constatés par revue du code et audit des dépendances. Les tests de politique vérifient les contrôles défensifs et les parcours autorisés. [Guide de sécurité Electron 30.5.1](https://github.com/electron/electron/blob/v30.5.1/docs/tutorial/security.md)

## Remédiations sur la branche de migration

- SEC-001 actualise le parseur XML en 5.12.1. SEC-003 limite les métadonnées ComicInfo à 4 Mio sur les chemins CBZ synchrones et asynchrones et sur disque. Un document dépassant la limite est ignoré lors de la lecture des métadonnées. Le chapitre reste visible et lisible.
- SEC-002 contrôle l’identité du WebContents, la frame principale et le document pour les requêtes et événements du desktop. La sandbox est active, les fenêtres secondaires sont refusées et le build empaqueté utilise son document local. L’assistant est suivi par SEC-005.
- SEC-004 actualise Sharp en 0.35.6 avec libvips 8.18.8. Les contrôles relatifs au runtime Electron, à l’outillage et à l’installateur continuent dans ce même lot.
