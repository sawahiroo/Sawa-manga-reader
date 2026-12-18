# Third-Party Notices

## Geist

Copyright (c) 2023 Vercel, in collaboration with basement.studio.

Geist is distributed under the SIL Open Font License 1.1. The complete license is included at `src/assets/fonts/Geist-LICENSE.txt`.

This project includes or integrates with third-party open-source software. Package versions are resolved by `package-lock.json` and `installer/package-lock.json`.

## Installer Fonts

The Windows setup wizard uses Bodoni Moda, Quicksand and JetBrains Mono under the SIL Open Font License 1.1. The setup and its installed uninstaller carry the upstream license texts. [Bodoni Moda](licenses/BodoniModa-OFL.txt) · [Quicksand](licenses/Quicksand-OFL.txt) · [JetBrains Mono](licenses/JetBrainsMono-OFL.txt)

## Native Archive Module

The native archive module uses napi-rs under MIT, `rar-reader` 0.1.0 under BSD-2-Clause and `sevenz-rust2` 0.27.0 under Apache-2.0. `Cargo.lock` pins the dependency graph. Each native build collects the lockfile packages’ license and notice files. The Windows and Debian packages install them under `resources/licenses/RUST-LICENSES.txt`. The workspace Rust source keeps archive reading independent of the Node bindings.

The napi-rs crates that omit their MIT text in the registry tarball use the upstream copy in `licenses/napi-rs-MIT.txt`. It matches the upstream license at Git revisions `3aec61ffbbb72d9da45dbd2a7b84dfb8aef3836b`, `7c3a64925749715400e29d51c36395a9d4ed3783` and `d9cb526c15e63ba30e06b4d169068c9854180595`.

The RAR and 7-Zip command-line tools were used to generate synthetic test fixtures. The runtime reads the fixtures through the Rust libraries.

## Runtime And Application Dependencies

- Electron: desktop application shell.
- React: renderer UI framework.
- React DOM: renderer DOM integration.
- Vite: frontend development and production build tooling.
- SQLite: local relational storage engine.
- better-sqlite3: native SQLite binding used by Sawa derived storage and Core 3 storage.
- PDF.js / `pdfjs-dist`: PDF rendering and extraction support.
- TanStack Virtual / `@tanstack/react-virtual`: virtualized lists and grids.
- dnd-kit / `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`: drag and drop interactions.
- lucide-react: icon set.
- react-pro-sidebar: sidebar primitives.
- chokidar: filesystem watching.
- fast-xml-parser: XML parsing, including ComicInfo-related flows.
- yauzl: ZIP/CBZ archive reading support.
- Sharp and libvips: native image decoding, thumbnail generation and image processing.

## Build And Installer Dependencies

- Electron Builder: Windows package generation.
- TypeScript: static checking for the modules being migrated.
- 7zip-bin: archive tooling used by installer build flows.
- check-disk-space: installer disk-space checks.
- concurrently, cross-env and wait-on: development scripts.

## Optional / Runtime Integrations

- Suwayomi Server v2.4.2373: optional local runtime for Web Sources. The packaged JAR matches the upstream release digest `dd05d523cc785b7acf90c9feac0bc84c53d5fb3af5ab2a33653646e2076e5217`. The release provides the corresponding source. [Suwayomi release and source](https://github.com/Suwayomi/Suwayomi-Server/releases/tag/v2.4.2373) · [MPL 2.0](licenses/Suwayomi-MPL-2.0.txt)
- Tachiyomi/Mihon ecosystem: compatibility inspiration for source-extension style workflows.

## Product And UX Inspiration

- Kavita by Kareadita: inspiration for library modeling, series/chapter presentation and reader ergonomics.

Kavita is credited as inspiration only. Sawa does not copy Kavita source code, HTML, CSS, assets or bundled implementation. The Kavita-like UI in Sawa is reimplemented in React/CSS within this project.

## Notice Maintenance

When dependencies are added, removed or updated, update this file and the README credits section. License obligations should be checked from the dependency manifests before release.
