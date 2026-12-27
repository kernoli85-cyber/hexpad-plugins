# HexPad Official Plugins

Official modular plugins, catalog, and isolated native Rust helpers for [HexPad](https://github.com/kernoli85-cyber/hexpad) (Plugin API v1.2.0).

## Included Plugins

### Document & Data Tabs (Native Helpers)
- **PDF Studio (`.pdf`):** Offline visual High-DPI PDF viewer (bundled PDF.js), thumbnail sidebar, full-text search, zoom/rotate, text extraction, and page operations (extract, delete, rotate, merge).
- **Office Studio (`.docx` / `.xlsx`):** WYSIWYG Word editor with formatting & tables and multi-sheet Excel spreadsheet with live formula engine (`SUM`, `AVG`, `MIN`, `MAX`, `COUNT`, `IF`), sorting, filtering, and OOXML save.
- **SQLite Browser (`.sqlite` / `.db`):** Schema explorer, table viewer, and read-only SQL runner.
- **Archive Inspector (`.zip` / `.tar.gz`):** Browse and inspect archive contents directly in a tab.
- **HTTP Scratchpad:** Send and inspect local/REST HTTP requests from a docked panel.
- **Local OCR:** Offline text recognition from images.

### Lightweight JS Plugins
- **Regex Lab** · **CSV Tools** · **Format Converter** · **Markdown TOC** · **Hex Templates** · **Text Toolbox**

## Installing Plugins

Open **Tools → Plugins & Extensions…** inside HexPad to install, disable, or uninstall plugins from the catalog or from a `.hexpad-plugin` package.

## Building Native Helpers

```bash
cd native-helpers
cargo test --workspace
cargo build --release --workspace
```

## Creating a Plugin

Use `plugin-template/` as a starting point. Each plugin only needs a `manifest.json` and an entry script (`plugin.js`).

## License

MIT — see [LICENSE](LICENSE).
