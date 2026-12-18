<div align="center">
  <img src="build/icon.png" width="128" alt="Sawa Manga Reader logo">

  <h1>🌌 Sawa Manga Reader</h1>
  <p><strong>Your manga universe. Your library. Your way to read.</strong></p>
  <p>A desktop reader for manga, manhwa, manhua and comics.<br>Originally built for my own collection. Shared with you.</p>

  <p>
    <strong>English</strong> ·
    <a href="./README_FR.md">Français</a> ·
    <a href="https://github.com/sawahiroo/Sawa-manga-reader/releases/latest">Download</a> ·
    <a href="https://github.com/sawahiroo/Sawa-manga-reader/issues">Report an issue</a>
  </p>

  <a href="https://github.com/sawahiroo/Sawa-manga-reader/releases"><img alt="GitHub release" src="https://img.shields.io/github/v/release/sawahiroo/Sawa-manga-reader?style=flat-square&color=7868e6"></a>
  <img alt="Windows x64" src="https://img.shields.io/badge/Windows-x64-4276c9?style=flat-square">
  <img alt="Linux amd64" src="https://img.shields.io/badge/Linux-amd64-4276c9?style=flat-square">
  <img alt="Local-first" src="https://img.shields.io/badge/Local--first-Your%20library-725ac1?style=flat-square">
  <a href="https://github.com/sawahiroo/Sawa-manga-reader/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/sawahiroo/Sawa-manga-reader?style=flat-square&color=a78bfa"></a>

  <br><br>
  <img src="docs/screenshots/sawa-5.1-horizon-library.png" alt="Horizon interface from the 5.1.0 development candidate, with a demo library" width="100%">
  <sub>Sawa Horizon — an actual application screenshot with an original demo collection.</sub>
</div>

---

## ✨ Welcome to my little universe

I originally just wanted **my own PC application for reading the works I'd downloaded**. Somewhere I could find my collection, pick up a chapter, organize my series and enjoy reading in an interface I actually liked.

So I made Sawa.

It started as a personal project. I made it public because I thought other people might want to use it too. I keep building around that same idea: a library that belongs to you, a reader that's enjoyable to use, and tools that make things easier without forcing a cloud service on you.

— **Sawahiro** 🌙

## 🧭 Navigation

[Getting started](#-start-reading) · [Installation](#-download-and-install) · [Features](#-what-sawa-can-do) · [Formats](#-supported-formats) · [Interfaces](#-three-interfaces-one-reader) · [Updates](#-update-without-losing-your-library) · [Architecture](#-for-the-curious-and-the-developers) · [Limitations](#-things-to-know) · [License](#-license-and-credits)

## 🚀 Download and install

**No coding required.** Visit the [GitHub downloads page](https://github.com/sawahiroo/Sawa-manga-reader/releases/latest), open the published release's **Assets** section and choose the file for your PC. The *Source code* archives are not installers.

| System | File to choose for 6.0.0 | Installation |
| --- | --- | --- |
| Windows x64 | `Sawa-Setup-6.0.0.exe` | Standard NSIS installer, recommended |
| Windows x64 | `Sawa-Setup-6.0.0-Wizard.exe` (if offered) | Custom Sawa setup wizard, current user |
| Linux amd64 | `Sawa-6.0.0-amd64.deb` | Compatible Debian/Ubuntu/Mint package manager |

The development candidate (5.1.0) was qualified on Windows Server 2025 Desktop x64 and Linux Mint 22.3 Cinnamon x64. Version 6.0.0 is the public release number for this major architectural evolution. Other compatible Windows versions or Linux distributions may work, but have not all been validated. No macOS or ARM package is announced here.

### Windows

1. Download the installer from the official release.
2. Compare its SHA-256 with the manifest published in the release.
3. Run the file and follow the setup instructions.
4. Open Sawa from the Start menu.

```powershell
Get-FileHash .\Sawa-Setup-6.0.0.exe -Algorithm SHA256
```

The Windows executables from the qualification campaign are **unsigned**, so Windows may display a warning. Verify the source and checksum before installing. If in doubt, don't run the file.

### Linux

From the directory containing the downloaded package:

```bash
sha256sum Sawa-6.0.0-amd64.deb
sudo apt install ./Sawa-6.0.0-amd64.deb
```

Compare the checksum against the release manifest first. You can also use your graphical package manager. The package was qualified as a local installation; this is not a signed APT repository.

### Do I need Java?

**Not for reading local files.** Java 21 or a compatible later version is only required for Suwayomi-based Web Sources. OCR and some optional features also depend on the engines, languages and runtimes available on your system.

## 🌙 Start reading

1. **Open Sawa.** Create or use your main profile.
2. **Add a library folder** (category) containing your works.
3. **Let the scan finish.** Sawa builds its catalog from your files.
4. **Open a work and choose a chapter.** You're ready to read.
5. **Make it yours.** Interfaces, themes, reading direction, zoom, collections and favorites are there when you need them.

You can start with just one folder. Sawa requires no online account for local reading and does not provide a ready-to-read library of commercial works. Add only content you are legally entitled to access.

## 🌠 What Sawa can do

| | Feature | Why it's useful |
| --- | --- | --- |
| 📖 | Reader and tabs | Read several works with independent resume positions, in single-page, double-page or Webtoon mode. |
| 🗂️ | Library and identity | Scan, search, filter and manage editions, aliases, favorites, tags and covers. |
| 🪄 | Smart collections | Rediscover unfinished, nearly complete or neglected series and receive explained local recommendations. |
| 🧩 | Missing chapters | Distinguish numbering gaps from confirmed missing chapters using a catalog compatible with the edition and language. |
| 📁 | File organizer | Preview renames and moves, confirm operations and recover them using the journal. |
| 🔮 | Sawa Vision | Read panel by panel, correct panel detection and improve images without replacing the original. |
| 👤 | Profiles | Share physical files while keeping individual progress and preferences. |
| 📊 | Statistics | View active reading time, activity, calendar, trends and CSV exports based on collected data. |
| 🌐 | Connected library | Access remote catalogs, connect tracking accounts and check for new chapters. |
| 🔒 | Privacy | PIN-protected vault, panic lock, incognito and in-app visibility controls. |
| 🛠️ | Maintenance | Diagnostics, archive verification, trash, backup and restoration. |

<details>
<summary><strong>📖 Reading, immersion and accessibility</strong></summary>

- Left-to-right or right-to-left manga reading, paged navigation and Webtoon scrolling.
- Zoom, fit, cropping, immersive mode, automatic page turns and adjustable scrolling.
- Tabs, reading queue, history, bookmarks and annotations.
- Keyboard shortcuts, gamepad controls, contrast settings and reduced motion.
- OCR text panel when the engine and language are available; accuracy depends on the image.

</details>

<details>
<summary><strong>🗂️ Organization, metadata and completeness</strong></summary>

- Categories, search, tags, filters, rule-based collections, metadata editing and covers.
- Edition matching, possible duplicate detection and preservation of references after moving files.
- ComicInfo support, CBZ export and archive integrity checks.
- Completeness comparison with MangaDex when the edition and language can be reliably matched.
- Template-based renaming and file moves with preview, confirmation and recovery procedures.

</details>

<details>
<summary><strong>🔮 Sawa Vision: enhance without destroying</strong></summary>

- RTL/LTR panel detection and ordering for guided reading, with persistent manual corrections.
- Contrast, margins, noise reduction, straightening and double-page splitting.
- Classic image variants and an optional local ONNX model for restoring details and linework.
- Original-page comparison, batch processing and cancellation.

Originals are preserved. Vision is a reading aid, not a promise of perfect restoration. Panel detection has notably been evaluated on an original synthetic corpus.

</details>

<details>
<summary><strong>👤 Profiles, statistics and privacy</strong></summary>

Physical files can be shared, but favorites, history, progress, preferences, collections, statistics and connected accounts belong to each profile. The calendar and current-year summary reflect activity observed since collection began, not all previous reading.

The private vault hides content inside Sawa. Its PIN does not encrypt manga files on disk. For physical data protection, use your system's access controls and encryption. Incognito and vault visibility are respected in the documented search, recommendation and statistics workflows.

</details>

## 🌍 Connect your library

These services are optional. Local reading does not depend on a cloud account. In **Sources → Connected Library**, configure the services you use.

| Service | What it offers |
| --- | --- |
| AniList & MyAnimeList | Series matching, progress, volumes, statuses, ratings, offline queue and conflict resolution. |
| Suwayomi | Compatible web sources, search and authorized chapter imports; requires Java 21+. |
| OPDS, Kavita, Komga | Remote catalogs, reading or downloading according to server capabilities and account permissions. |
| WebDAV | Access supported publications in a configured folder. |
| NAS / SMB | Add the network share mounted by your operating system as a local category. |

Both tracking services passed live OAuth tests covering **sign-in, progress writing and independent readback**, using Sawa's services from source in an isolated profile. Other fields and conflicts were tested against controlled responses. An authorized and properly configured OAuth application is required; these tests do not guarantee that a public client is already configured for every user.

The update center checks linked series on active sources according to your language and source preferences. It presents results before import. Sawa does not operate its own cloud or provide full cross-device synchronization.

[Set up a connected library](docs/architecture/CONNECTED_LIBRARY.md)

## 🎨 Three interfaces, one reader

Choose the interface and visual theme independently. All three interfaces share the reading engine.

| **Horizon** | **Classic** | **Kavita** |
| --- | --- | --- |
| A modern, visual library. | The familiar, practical original interface. | A denser presentation inspired by Kavita. |
| <a href="docs/screenshots/sawa-5.1-horizon-library.png"><img src="docs/screenshots/sawa-5.1-horizon-library.png" alt="Horizon"></a> | <a href="docs/screenshots/sawa-5.1-classic-library.png"><img src="docs/screenshots/sawa-5.1-classic-library.png" alt="Classic"></a> | <a href="docs/screenshots/sawa-5.1-kavita-reader.png"><img src="docs/screenshots/sawa-5.1-kavita-reader.png" alt="Kavita reader"></a> |

## 📦 Supported formats

| Type | Formats |
| --- | --- |
| Folders | Image folders |
| Archives | CBZ, ZIP, CBR, RAR, CB7, 7z |
| Documents | PDF, illustrated fixed-layout EPUB |
| Images | JPG/JPEG, PNG, WebP, GIF, BMP, AVIF, JFIF, SVG, single-page TIFF (engine-dependent) |

Encrypted archives, multi-volume RAR, solid RAR4, certain compression variants, reflowable EPUB and multi-page TIFF are out of scope.

## 💾 Update without losing your library

Version 6.0.0 evolves the data used by 5.0.2. An installed upgrade to the development candidate and several historical migrations were tested, but **a backup before upgrading is essential**.

1. Close Sawa after ongoing operations finish.
2. Back up the entire Sawa data directory and, separately, your original manga files. Keep the organizer journal and recovery directories too if you use them.
3. Keep your previous installer. Install the new version, open your profile and check the catalog, favorites, reading position and annotations.
4. If something goes wrong, close Sawa, back up the current state and restore a copy of the pre-upgrade snapshot with its matching version. Do not directly reuse a migrated database with an older release.

[6.0.0 release notes](docs/distribution/6.0.0-en.md) · [Migration](docs/migration/DATA_MIGRATION.md) · [Rollback](docs/migration/ROLLBACK_PROCEDURES.md)

## 🛠️ For the curious and the developers

<div align="center">
  <img alt="Electron" src="https://img.shields.io/badge/Electron-191970?style=flat-square&logo=electron&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React-20232a?style=flat-square&logo=react">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white">
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=node.js&logoColor=white">
  <img alt="Rust" src="https://img.shields.io/badge/Rust-CE422B?style=flat-square&logo=rust&logoColor=white">
  <img alt="SQLite" src="https://img.shields.io/badge/SQLite-003b57?style=flat-square&logo=sqlite">
  <img alt="Python" src="https://img.shields.io/badge/Python-R%26D-3776ab?style=flat-square&logo=python&logoColor=white">
  <img alt="ONNX" src="https://img.shields.io/badge/ONNX-Optional-665caa?style=flat-square">
  <img alt="Suwayomi JVM" src="https://img.shields.io/badge/Suwayomi-JVM-f8a44c?style=flat-square">
</div>

Sawa is a modular hybrid monorepo. Electron remains the desktop foundation; there is no need to rewrite the whole core in another technology.

```mermaid
flowchart TD
    UI["React · Horizon / Classic / Kavita"] --> IPC["Preload + controlled IPC"]
    IPC --> Main["Electron main · Node.js / JS · TS"]
    Main --> Domain["Contracts, services and domain"]
    Domain --> Data["SQLite Core 3 · personal data"]
    Domain --> Jobs["Job orchestrator + workers"]
    Jobs --> Native["Rust / Node-API · archives"]
    Jobs --> Vision["Classic filters + optional ONNX"]
    Domain --> Providers["OPDS · WebDAV · OAuth"]
    Providers --> JVM["Suwayomi / JVM · web sources"]
    Domain --> Future["Sawa Connect contracts · no server shipped"]
```

- **Rust** is introduced gradually through Node-API for relevant archive operations.
- **SQLite Core 3** is authoritative for personal states and progress; derived indexes and the catalog retain their own storage and rebuilding mechanisms.
- **Python** is used for Vision research and experiments. Optional local inference uses ONNX.
- **Java/JVM** is limited to the Suwayomi runtime.
- **Sawa Connect** has architectural foundations only; no remote server, mobile client or Sawa cloud service is shipped.

### Run from source

Reference environment: Node.js 22.20.0; Rust 1.93 minimum for the native workspace. Prepare your platform's build tools (MSVC on Windows, C++/Make/Python on Linux).

```bash
git clone https://github.com/sawahiroo/Sawa-manga-reader.git
cd Sawa-manga-reader
npm ci
npm exec --no -- install-electron
npm run build:native
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm test` | Vitest tests |
| `npm run typecheck` | TypeScript checks |
| `cargo test --locked --workspace` | Rust tests |
| `npm run build:web` | Build the renderer |
| `npm run dist:exe` / `npm run dist:linux` | Windows / Debian packages in the appropriate environment |

[Development guide](docs/development/DEVELOPMENT_GUIDE.md) · [Architecture](docs/architecture/CURRENT_ARCHITECTURE.md) · [Roadmap](docs/roadmap/ROADMAP.md) · [Feature registry](docs/roadmap/FEATURE_REGISTRY.md)

## 🛡️ Things to know

The December 18, 2026 qualification of the 5.1.0 development candidate, before the public version was set to 6.0.0, recorded **64 validated tasks out of 64**, 578 Vitest tests, 9 Rust tests, 94 successful Windows Electron scenarios from source and 4 successful Windows performance scenarios. Installed Windows and Mint tests are documented separately. This does not mean 100% code coverage or guarantee a bug-free application.

- Intensive endurance workloads and very large libraries can still slow down, particularly with 10,000 works and concurrent jobs.
- The all-users Windows wizard requires complete interactive UAC consent validation; wizard removal left two inactive shortcuts in the reference campaign.
- OCR and panel detection can be inaccurate; voice features, CUDA/CoreML and full cross-device synchronization are not qualified or remain deferred.
- Remote services depend on availability, permissions and configuration.
- Sawa's privacy features do not replace system encryption. Connected features communicate with the configured services.

[Known limitations](docs/testing/KNOWN_ISSUES.md) · [Final qualification](docs/audit/FINAL_RELEASE_READINESS.md) · [Test results](docs/testing/TEST_RESULTS.md) · [Deferred features](docs/roadmap/DEFERRED_FEATURES.md)

## ⭐ Support Sawa

If you enjoy Sawa, a simple [GitHub star](https://github.com/sawahiroo/Sawa-manga-reader) would make me happy. That's all. 💜

When reporting a bug, include the version, operating system, reproduction steps and expected behavior. Please don't share private files, databases, OAuth tokens or credentials in [Issues](https://github.com/sawahiroo/Sawa-manga-reader/issues).

## 📜 License and credits

The license for Sawa's own code is yet to be decided. Publishing this repository does not grant blanket permission to reuse or redistribute it. The installer includes its terms of use: [notice](build/LICENSE.txt). Third-party dependencies and assets retain their respective licenses.

Thanks to Electron, React, SQLite, Rust and the Suwayomi/Mihon ecosystem, and to Kavita for interface inspiration. Sawa's Kavita-inspired interface is reimplemented within this project.

[Third-party notices and licenses](THIRD_PARTY_NOTICES.md).

---

<div align="center">
  <strong>Made for my own library. Shared with yours.</strong><br>
  Created by <strong>Sawahiro</strong> 🌌
</div>
