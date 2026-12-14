# Architecture de référence · Sawa 5.0.2

L’application desktop utilise `electron/main.cjs` pour assembler la fenêtre, les protocoles, les jobs, les services et l’IPC. `electron/preload.cjs` expose `window.mangaAPI`. `index.html` charge `src/main.jsx`, qui initialise React et `src/App.jsx`. Horizon et Classic partagent le shell Sawa. Kavita utilise `src/interfaces/kavita/KavitaShell.jsx` et ses contrôleurs de lecture.

```mermaid
flowchart LR
  UI["Horizon · Classic · Kavita"] --> Bridge["Preload mangaAPI"]
  Bridge --> Main["Processus principal Electron"]
  Main --> Services["Services CommonJS et jobs"]
  Services --> JSON["État JSON segmenté"]
  Services --> Core["SQLite Core"]
  Services --> Derived["SQLite dérivé, OCR et tâches"]
  Services --> Workers["Workers et processus utilitaires"]
  Workers --> Files["Bibliothèques originales et caches"]
  Services --> Suwayomi["Suwayomi JVM sur loopback"]
  Services --> Providers["Métadonnées, MangaDex et extensions"]
  Main --> Media["Protocole manga et accès PDF"]
```

Le portail de média utilise des références de fichiers, des flux CBZ et des vues PDF. L’assistant Windows est une application Electron distincte avec son preload propre, son renderer dans `installer/ui` et un backend NSIS. Le paquet standard est configuré à la racine. Aucune définition de workflow GitHub Actions n’est suivie dans le commit de référence audité.

Voir [modules](MODULE_MAP.md), [IPC](IPC_CONTRACTS.md), [données](DATA_ARCHITECTURE.md) et [sécurité](SECURITY_ARCHITECTURE.md).
