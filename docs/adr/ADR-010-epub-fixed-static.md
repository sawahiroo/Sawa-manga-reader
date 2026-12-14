# ADR-010 · Rendu EPUB à mise en page fixe

Décision du 11 décembre 2026.

Le format pris en charge vise les EPUB 3 illustrés à mise en page fixe. Le lecteur suit l’ordre du `spine` de l’OPF. Il utilise le viewport XHTML ou le `viewBox` SVG comme dimensions de page. Les images du manifeste et les calques statiques reconnus sont composés en PNG dans le worker, puis servis depuis le cache du profil. [EPUB 3.3, dimensions des documents](https://www.w3.org/TR/epub-33/#sec-fxl-dimensions)

Le moteur prend en charge les images locales, les positions et tailles absolues, les rectangles, le texte simple et les sélecteurs CSS simples de type, classe ou identifiant. Le worker reconstruit les éléments du rendu avec un ensemble de propriétés autorisées. Cette approche limite la fidélité aux mises en page qui utilisent ces éléments. Les ressources externes, les scripts, les interactions, les polices embarquées et la mise en page CSS générale sont hors du rendu pris en charge. Les limites couvrent les documents XML, les octets et les pixels décodés par page.

L’EPUB ajustable est reporté. Il demande un moteur de composition du texte avec pagination, navigation et choix des polices. La fixture ajustable affiche un diagnostic dans l’aperçu.

Le TIFF multipage est reporté. Le fichier d’essai contient deux images selon Sharp. Le lecteur historique produit une seule entrée pour le fichier et Chromium échoue au décodage direct. Un futur support devra énumérer les images TIFF et les convertir à la demande dans le worker. [Résultats de phase 3](../testing/TEST_RESULTS.md#native-core--clôture-de-phase-3--11-décembre-2026)
