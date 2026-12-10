# Audit initial · 9 décembre 2026

Sawa 5.0.2, commit local `12ae4405b02ea4e34229d14be67fa73b84fb80bf`. Le `main` annoncé par GitHub et la référence distante locale pointent sur `602ffa1`, merge du même arbre. `origin` est configuré sur `tsukihiro-nomel/Sawa-manga-reader`. Le dépôt `sawahiroo/Sawa-manga-reader` mentionné dans le mandat annonce le même `main`. Les travaux partent d’une branche locale dédiée. Les modifications préexistantes de `test-results/.last-run.json`, `.idea/` et `.codex-cache/` ont été relevées.

## Source produit

Le [PDF de la conversation](https://chatgpt.com/c/6b196f3c-b600-83eb-a644-9a8205fe9ba4) exporté le 9 décembre à 18 h 38 comporte 249 pages. SHA-256 `19ea2ee94f5c80f0f17ea1837272db6d9109fede4c9b081aac922851de94645e`. Pages 2–36 · audit antérieur et propositions. Pages 37–58 · illustrations. Page 59 · sélection produit. Pages 114–115 · décisions explicites. Pages 145–166 · détails fonctionnels et phasage. Pages 169–173 · ancien exemple limité à l’audit. Pages 179–249 · proposition de mandat intégral. Le mandat actif est le texte transmis directement avec le PDF.

## Constats

- Le dépôt comporte déjà un catalogue SQLite Core et un index dérivé, tandis que beaucoup de mutations sont canoniques dans le JSON segmenté. La migration doit partir des écritures réellement actives.
- Kavita désigne une interface locale inspirée de la solution. Le connecteur vers un serveur Kavita appartient à F14.
- La lecture manuelle guidée, les filtres visuels, les collections à règles, les vérifications de sources et les raccourcis existent. Ils constituent le point de départ de F02, F03, F06, F12 et F17.
- Le lecteur d’archives reconnaît CBZ. ZIP générique, RAR, 7z et EPUB Fixed Layout appartiennent à F10. AVIF/WebP et TIFF sont reconnus comme images individuelles par le scanner. La reconnaissance d’une extension ne prouve pas tous les modes de décodage.
- Les workers rendent le scan, l’identité et les opérations lourdes de fichiers déjà partiellement parallèles. Un écart de performance doit être mesuré avant de remplacer le scan, SHA-256, Sharp ou SQLite.
- La cartographie et la couverture sont vérifiables à partir des [modules](../architecture/MODULE_MAP.md), des [contrats IPC](../architecture/IPC_CONTRACTS.md), des [fonctions à préserver](FEATURE_PARITY.md) et des [résultats](../testing/TEST_RESULTS.md). Les limites et les corrections sont suivies dans [la roadmap](../roadmap/ROADMAP.md).
