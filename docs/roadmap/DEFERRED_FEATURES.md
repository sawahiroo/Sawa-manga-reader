# Fonctionnalités reportées ou exclues

Hors périmètre du mandat en cours · traduction automatique complète, assistant conversationnel, apprentissage des langues, comparateur avancé d’éditions, Tauri, second backend Java/JVM, serveur Sawa Connect, client web distant, applications mobiles, cloud Sawa, appairage et synchronisation complète entre machines.

F13 couvre la préparation architecturale de Sawa Connect. EPUB standard, TIFF multipage, Calibre, Kitsu, similarité par embeddings, récapitulatif annuel et commandes vocales sont des études ou des évolutions conditionnelles dans les tâches correspondantes. Leur mise en production dépend des critères de qualité, de sécurité et de pertinence déjà définis.

READ-003 diffère la lecture vocale du texte OCR et les commandes vocales. Le corpus a révélé un ordre de bulles incorrect et des omissions sur les deux moteurs. La reconnaissance locale en français est indisponible dans les deux environnements de qualification Electron. [Résultats READ-003](../testing/TEST_RESULTS.md#personal-experience--accessibilité-et-ocr-read-003--12-décembre-2026)

STAT-002 propose l’année civile en cours et l’export de ses agrégats. La présentation scénarisée Sawa Wrapped est différée. Les événements disponibles étayent un bilan observé et laissent les périodes antérieures à la collecte sans données. [Résultats STAT-002](../testing/TEST_RESULTS.md#personal-experience--tableau-de-bord-et-export-stat-002--12-décembre-2026)

Kitsu reste une étude. Le parcours OAuth du lot s’appuie sur la délégation dans le navigateur. Calibre reste accessible à l’étude avec le connecteur OPDS générique et son serveur de contenu. [Études Kitsu et Calibre](../architecture/CONNECTED_LIBRARY.md#études-kitsu-et-calibre)

La détection RF-DETR reste une expérience de recherche à partir du corpus synthétique. Le temps d’inférence, la mémoire et les fausses détections sur les pages de garde motivent l’usage interactif des filtres classiques. La qualité sur des scans réels autorisés et l’inférence CUDA/CoreML restent des qualifications complémentaires. [Étude Vision](../testing/VISION_CORPUS.md)
