# HexPad Official Plugins

Official optional plugin ecosystem and cross-platform Rust native helpers for [HexPad](https://github.com/kernoli85-cyber/hexpad).

HexPad v2.3.0 is a lean core without built-in plugins. Everything in this repository is optional and can be installed, enabled, disabled or removed individually through the HexPad plugin manager.

## Contents

```
catalog.json          Catalog read by the HexPad plugin manager
<plugin-id>/          One folder per plugin: manifest.json + plugin.js (+ native helper binary when built)
native-helpers/       Rust workspace with the 6 native helper crates
plugin-template/      Minimal starter for your own community plugins
```

## The 12 official plugins

| Plugin | ID | Type | UI | Description |
| --- | --- | --- | --- | --- |
| Regex Lab | `regex-lab` | JS | Dock | Live regular expression tester, match inspector and replace preview. |
| Format Converter | `format-converter` | JS | Dock | Convert JSON, YAML, TOML, INI, XML, Base64 and URL-encoded payloads offline. |
| CSV Power-Tools | `csv-tools` | JS | Dock | Inspect, filter, sort, deduplicate and transpose CSV; convert to Markdown or JSON. |
| Text Toolbox | `text-toolbox` | JS | Dock | Sort/dedupe lines, case conversions, UUID generator, JWT decoder, line statistics. |
| Markdown Live-TOC & Diagrams | `markdown-toc` | JS | Dock | Live table of contents and diagram support for Markdown documents. |
| Hex Structure Templates | `hex-templates` | JS | Dock | Decode binary structures in the hex editor from templates. |
| Office Studio | `office-studio` | Native | Tab | Edit Excel (`.xlsx`) and Word (`.docx`) files in native tabs. |
| PDF Studio | `pdf-studio` | Native | Tab | Inspect and export PDF text. |
| Local Offline OCR | `local-ocr` | Native | Tab | Offline neural OCR for images and screenshots. |
| SQLite Browser | `sqlite-browser` | Native | Tab | Browse SQLite tables, views and indexes; run read-only queries; export CSV/JSON. |
| Archive Inspector | `archive-inspector` | Native | Tab | Browse ZIP, TAR and TAR.GZ archives. |
| HTTP / REST Scratchpad | `http-scratchpad` | Native | Dock | Docked HTTP/REST client for `.http` files. |

Native plugins call a small helper binary (`hexpad-plugin-<name>`) located in the plugin folder. The helper reads one JSON request from standard input and writes one JSON response to standard output, so the same sources build on Windows, macOS and Linux.

## Installation

### From the HexPad plugin manager

1. Put the plugin folders and `catalog.json` from this repository into an `official-plugins/` folder next to the HexPad executable (the Windows installer with plugin components does this for the packages you select). For native plugins, add the matching helper binary built for your platform.
2. Open **Plugin Manager → Catalog / Install** in HexPad and install the plugins you want.
3. Enable, disable or uninstall plugins under **Plugin Manager → Installed**.

### From a `.hexpad-plugin` package

A `.hexpad-plugin` file is a JSON document:

```json
{
  "manifest": { "id": "my-plugin", "name": "My Plugin", "version": "1.0.0", "kind": "js", "mode": "dock", "entry": "plugin.js" },
  "code": "<contents of plugin.js>",
  "helper_base64": "<optional Base64 of the native helper binary>"
}
```

Open it in **Plugin Manager → Install**. To create one for a JS plugin, put the manifest object and the script text into this structure.

## Building the native helpers

Requirements: Rust stable.

```bash
cd native-helpers
cargo build --release
cargo test --workspace
```

The binaries are written to `native-helpers/target/release/`. Copy each one into its plugin folder, keeping the name from the plugin's `manifest.json` (`helper` field):

| Helper crate | Binary (Windows / Unix) | Plugin folder |
| --- | --- | --- |
| `office` | `hexpad-plugin-office.exe` / `hexpad-plugin-office` | `office-studio/` |
| `pdf` | `hexpad-plugin-pdf.exe` / `hexpad-plugin-pdf` | `pdf-studio/` |
| `ocr` | `hexpad-plugin-ocr.exe` / `hexpad-plugin-ocr` | `local-ocr/` |
| `sqlite` | `hexpad-plugin-sqlite.exe` / `hexpad-plugin-sqlite` | `sqlite-browser/` |
| `archive` | `hexpad-plugin-archive.exe` / `hexpad-plugin-archive` | `archive-inspector/` |
| `http` | `hexpad-plugin-http.exe` / `hexpad-plugin-http` | `http-scratchpad/` |

On Windows, HexPad also finds `<helper>.exe` when the manifest names the helper without extension. On macOS and Linux mark the helper executable (`chmod +x`).

To bundle the Windows installer with plugin components, check this repository out as `official-plugins/` inside the [hexpad](https://github.com/kernoli85-cyber/hexpad) core repository and build the helpers first.

## Writing your own plugin

1. Copy `plugin-template/` to a new folder and choose a unique plugin `id` (lowercase letters, digits and hyphens).
2. Edit `manifest.json` (name, description, `mode`: `dock` or `tab`).
3. Implement your UI in `plugin.js` using the global `api` object, e.g. `api.registerDockPanel`, `api.registerView`, `api.registerCommand`, `api.registerContextMenu`.
4. Install the folder through the plugin manager, or package it as `.hexpad-plugin`.

## License

[MIT](LICENSE) © 2026 Oliver Kern / HexPad Contributors
