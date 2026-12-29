# HexPad Official Plugins

Official plugins for HexPad. Each plugin has its own version and can be updated individually. [HexPad](https://github.com/kernoli85-cyber/hexpad)

- [Regex Lab](regex-lab/README.md) v2.8.0 — Live regex tester with presets, saved patterns, match highlighting, replace preview and a cheat sheet.
- [Format Converter](format-converter/README.md) v3.0.0 — Two-way conversion between JSON, YAML, TOML, XML, INI, CSV, TSV, Properties and NDJSON, plus Base64, URL and Hex.
- [CSV Power-Tools](csv-tools/README.md) v2.8.0 — Inspect, sort, filter, clean and reshape CSV data and export it to JSON, Markdown, HTML or SQL.
- [Text Toolbox](text-toolbox/README.md) v2.8.0 — Over 30 text transforms for lines, case and cleanup, plus prefix/suffix, line filters, wrapping and inserts.
- [Markdown Live-TOC & Diagrams](markdown-toc/README.md) v2.8.0 — Clickable Markdown outline with TOC insertion, task list, link overview, table tools and offline Mermaid diagrams.
- [Hex Structure Templates](hex-templates/README.md) v3.0.0 — Inspect binary file structures with 18 built-in templates and create, edit, import and export your own.
- [Office Studio (.xlsx / .docx)](office-studio/README.md) v2.6.5 — WYSIWYG Word (.docx) editor and multi-sheet Excel (.xlsx) spreadsheet with a live formula engine.
- [PDF Studio (.pdf)](pdf-studio/README.md) v2.8.0 — PDF viewer and page toolkit with multi-page selection, per-page rotation, reordering, extraction, splitting and merging.
- [Local Offline OCR](local-ocr/README.md) v2.9.0 — Offline neural OCR with optional language packs for many scripts and RAM-only screen snipping.
- [SQLite Browser (.db / .sqlite)](sqlite-browser/README.md) v3.0.0 — Create, browse and edit SQLite databases with inline row editing, SQL console, import/export and optional password encryption.
- [Archive Inspector (.zip / .tar.gz)](archive-inspector/README.md) v2.7.0 — Browse ZIP, TAR and TAR.GZ archives, preview files and extract them safely.
- [HTTP / REST Scratchpad (.http)](http-scratchpad/README.md) v2.8.0 — HTTP/REST client with headers, variables, saved requests, history and .http and cURL import/export.
- [Hash & Encoding](hash-encoding/README.md) v1.0.0 — Hashes and HMAC, encoding and decoding, JWT decoding, password generation and timestamp conversion.
- [Data Tree](data-tree/README.md) v1.0.0 — Explore JSON, XML and NDJSON as a collapsible tree with search and path queries.
- [Diff & Compare](diff-compare/README.md) v1.0.0 — Compare two open tabs or files line by line and export a unified diff.
- [Dictation](dictation/README.md) v1.0.0 — Dictate text into the editor with offline speech recognition and automatic punctuation.
- [Text Reader](text-reader/README.md) v1.0.0 — Read documents aloud with offline system voices, sentence and word highlighting and WAV export.

### Installing plugins

Open the Plugin Manager in HexPad to install, update, disable or uninstall plugins.

### Plugin versions

Each plugin is released with its own tag in the form plugin-id-vX.Y.Z.

```bash
node tools/plugin-release.mjs check
node tools/plugin-release.mjs bump format-converter minor "Describe the change"
node tools/plugin-release.mjs pack format-converter
node tools/plugin-release.mjs tag format-converter
```

### Building native helpers

```bash
cd native-helpers
cargo test --workspace
cargo build --release --workspace
```

### License

MIT

<details>
<summary>Deutsch</summary>

Offizielle Plugins für HexPad. Jedes Plugin hat seine eigene Version und kann individuell aktualisiert werden. [HexPad](https://github.com/kernoli85-cyber/hexpad)

- [Regex-Labor](regex-lab/README.md) v2.8.0 — Live-Regex-Tester mit Voreinstellungen, gespeicherten Mustern, Markierung der Übereinstimmungen, Vorschau der Ersetzung und einem Spickzettel.
- [Format-Konverter](format-converter/README.md) v3.0.0 — Wechselseitige Konvertierung zwischen JSON, YAML, TOML, XML, INI, CSV, TSV, Properties und NDJSON, sowie Base64, URL und Hex.
- [CSV-Werkzeuge](csv-tools/README.md) v2.8.0 — CSV-Daten prüfen, sortieren, filtern, bereinigen, umformen und als JSON, Markdown, HTML oder SQL exportieren.
- [Text-Werkzeugkasten](text-toolbox/README.md) v2.8.0 — Über 30 Texttransformationen für Zeilen, Groß-/Kleinschreibung und Bereinigung sowie Präfix/Suffix, Zeilenfilter, Umbrüche und Einfügungen.
- [Markdown Live-TOC & Diagramme](markdown-toc/README.md) v2.8.0 — Klickbare Markdown-Gliederung mit TOC-Einfügung, Aufgabenliste, Linkübersicht, Tabellentools und Offline-Mermaid-Diagrammen.
- [Hex-Strukturvorlagen](hex-templates/README.md) v3.0.0 — Binärdateistrukturen mit 18 integrierten Vorlagen inspizieren und eigene erstellen, bearbeiten, importieren und exportieren.
- [Office Studio (.xlsx / .docx)](office-studio/README.md) v2.6.5 — WYSIWYG Word (.docx) Editor und Excel-Tabelle mit mehreren Blättern (.xlsx) mit einer Live-Formel-Engine.
- [PDF Studio (.pdf)](pdf-studio/README.md) v2.8.0 — PDF-Viewer und Seiten-Toolkit mit Mehrfachseitenauswahl, Rotation pro Seite, Neuordnung, Extraktion, Aufteilen und Zusammenführen.
- [Lokale Offline-OCR](local-ocr/README.md) v2.9.0 — Neuronale Offline-OCR mit optionalen Sprachpaketen für viele Schriften und Bildschirmausschnitt nur im RAM.
- [SQLite Browser (.db / .sqlite)](sqlite-browser/README.md) v3.0.0 — Erstellen, durchsuchen und bearbeiten Sie SQLite-Datenbanken mit Inline-Zeilenbearbeitung, SQL-Konsole, Import/Export und optionaler Passwortverschlüsselung.
- [Archive Inspector (.zip / .tar.gz)](archive-inspector/README.md) v2.7.0 — ZIP-, TAR- und TAR.GZ-Archive durchsuchen, Dateien ansehen und sicher entpacken.
- [HTTP / REST Scratchpad (.http)](http-scratchpad/README.md) v2.8.0 — HTTP/REST-Client mit Headern, Variablen, gespeicherten Anfragen, Verlauf und .http- sowie cURL-Import/Export.
- [Hash & Kodierung](hash-encoding/README.md) v1.0.0 — Hashes und HMAC, Kodierung und Dekodierung, JWT-Dekodierung, Passwortgenerierung und Zeitstempelkonvertierung.
- [Datenbaum](data-tree/README.md) v1.0.0 — JSON, XML und NDJSON als zusammenklappbaren Baum mit Such- und Pfadanfragen erkunden.
- [Diff & Vergleich](diff-compare/README.md) v1.0.0 — Zwei geöffnete Tabs oder Dateien zeilenweise vergleichen und als Unified Diff exportieren.
- [Diktieren](dictation/README.md) v1.0.0 — Text per Offline-Spracherkennung mit automatischen Satzzeichen in den Editor diktieren.
- [Vorleser](text-reader/README.md) v1.0.0 — Dokumente mit Offline-Systemstimmen vorlesen lassen, mit Satz- und Wortmarkierung und WAV-Export.

### Installation von Plugins

Öffnen Sie den Plugin-Manager in HexPad, um Plugins zu installieren, zu aktualisieren, zu deaktivieren oder zu deinstallieren.

### Plugin-Versionen

Jedes Plugin wird mit seinem eigenen Tag in der Form plugin-id-vX.Y.Z veröffentlicht.

```bash
node tools/plugin-release.mjs check
node tools/plugin-release.mjs bump format-converter minor "Describe the change"
node tools/plugin-release.mjs pack format-converter
node tools/plugin-release.mjs tag format-converter
```

### Erstellen nativer Helfer

```bash
cd native-helpers
cargo test --workspace
cargo build --release --workspace
```

### Lizenz

MIT

</details>

<details>
<summary>Français</summary>

Plugins officiels pour HexPad. Chaque plugin a sa propre version et peut être mis à jour individuellement. [HexPad](https://github.com/kernoli85-cyber/hexpad)

- [Labo Regex](regex-lab/README.md) v2.8.0 — Testeur regex en direct avec préréglages, motifs enregistrés, surlignage des correspondances, aperçu du remplacement et fiche de référence.
- [Convertisseur de format](format-converter/README.md) v3.0.0 — Conversion bidirectionnelle entre JSON, YAML, TOML, XML, INI, CSV, TSV, Properties et NDJSON, plus Base64, URL et Hex.
- [Outils CSV](csv-tools/README.md) v2.8.0 — Inspecter, trier, filtrer, nettoyer et remodeler les données CSV et les exporter vers JSON, Markdown, HTML ou SQL.
- [Boîte à outils texte](text-toolbox/README.md) v2.8.0 — Plus de 30 transformations de texte pour les lignes, la casse et le nettoyage, plus préfixe/suffixe, filtres de lignes, enveloppement et insertions.
- [Markdown Live-TOC et diagrammes](markdown-toc/README.md) v2.8.0 — Plan Markdown cliquable avec insertion de TOC, liste de tâches, aperçu des liens, outils de tableau et diagrammes Mermaid hors ligne.
- [Modèles de structure Hex](hex-templates/README.md) v3.0.0 — Inspecter les structures de fichiers binaires avec 18 modèles intégrés et créer, éditer, importer et exporter les vôtres.
- [Office Studio (.xlsx / .docx)](office-studio/README.md) v2.6.5 — Éditeur Word WYSIWYG (.docx) et feuille de calcul Excel multi-feuilles (.xlsx) avec moteur de formules en direct.
- [PDF Studio (.pdf)](pdf-studio/README.md) v2.8.0 — Visionneuse PDF et outil de gestion des pages avec sélection multi-pages, rotation par page, réorganisation, extraction, division et fusion.
- [OCR locale hors ligne](local-ocr/README.md) v2.9.0 — OCR neuronal hors ligne avec packs de langue optionnels pour de nombreux scripts et capture d'écran uniquement en RAM.
- [Navigateur SQLite (.db / .sqlite)](sqlite-browser/README.md) v3.0.0 — Créer, parcourir et éditer des bases de données SQLite avec édition de ligne en ligne, console SQL, import/export et chiffrement par mot de passe optionnel.
- [Inspecteur d’archives (.zip / .tar.gz)](archive-inspector/README.md) v2.7.0 — Parcourir les archives ZIP, TAR et TAR.GZ, prévisualiser les fichiers et les extraire en toute sécurité.
- [Bloc-notes HTTP / REST (.http)](http-scratchpad/README.md) v2.8.0 — Client HTTP/REST avec en-têtes, variables, requêtes sauvegardées, historique et import/export .http et cURL.
- [Hachage & Encodage](hash-encoding/README.md) v1.0.0 — Hachages et HMAC, encodage et décodage, décodage JWT, génération de mot de passe et conversion d'horodatage.
- [Arbre de données](data-tree/README.md) v1.0.0 — Explorer JSON, XML et NDJSON sous forme d'arborescence repliable avec recherche et requêtes de chemin.
- [Diff & Comparaison](diff-compare/README.md) v1.0.0 — Comparer deux onglets ou fichiers ouverts ligne par ligne et exporter une différence unifiée.
- [Dictée](dictation/README.md) v1.0.0 — Dictez le texte dans l'éditeur avec la reconnaissance vocale hors ligne et la ponctuation automatique.
- [Lecteur de texte](text-reader/README.md) v1.0.0 — Lire des documents à voix haute avec des voix système hors ligne, surlignage des phrases et des mots et exportation en WAV.

### Installation des plugins

Ouvrez le Gestionnaire de Plugins dans HexPad pour installer, mettre à jour, désactiver ou désinstaller des plugins.

### Versions des plugins

Chaque plugin est publié avec sa propre étiquette sous la forme plugin-id-vX.Y.Z.

```bash
node tools/plugin-release.mjs check
node tools/plugin-release.mjs bump format-converter minor "Describe the change"
node tools/plugin-release.mjs pack format-converter
node tools/plugin-release.mjs tag format-converter
```

### Création d'assistants natifs

```bash
cd native-helpers
cargo test --workspace
cargo build --release --workspace
```

### Licence

MIT

</details>

<details>
<summary>Español</summary>

Plugins oficiales para HexPad. Cada plugin tiene su propia versión y se puede actualizar individualmente. [HexPad](https://github.com/kernoli85-cyber/hexpad)

- [Laboratorio Regex](regex-lab/README.md) v2.8.0 — Probador de regex en vivo con presets, patrones guardados, resaltado de coincidencias, vista previa de reemplazo y una hoja de trucos.
- [Conversor de formato](format-converter/README.md) v3.0.0 — Conversión bidireccional entre JSON, YAML, TOML, XML, INI, CSV, TSV, Properties y NDJSON, además de Base64, URL y Hex.
- [Herramientas CSV](csv-tools/README.md) v2.8.0 — Inspeccionar, ordenar, filtrar, limpiar y remodelar datos CSV y exportarlos a JSON, Markdown, HTML o SQL.
- [Caja de herramientas de texto](text-toolbox/README.md) v2.8.0 — Más de 30 transformaciones de texto para líneas, mayúsculas/minúsculas y limpieza, además de prefijo/sufijo, filtros de línea, ajuste de texto e inserciones.
- [Markdown Live-TOC & diagrams](markdown-toc/README.md) v2.8.0 — Esquema clicable de Markdown con inserción de TOC, lista de tareas, vista de enlaces, herramientas de tabla y diagramas Mermaid sin conexión.
- [Plantillas de estructura Hex](hex-templates/README.md) v3.0.0 — Inspeccionar estructuras de archivos binarios con 18 plantillas incorporadas y crear, editar, importar y exportar las suyas propias.
- [Office Studio (.xlsx / .docx)](office-studio/README.md) v2.6.5 — Editor WYSIWYG de Word (.docx) y hoja de cálculo de Excel (.xlsx) con motor de fórmulas en vivo.
- [PDF Studio (.pdf)](pdf-studio/README.md) v2.8.0 — Visor de PDF y conjunto de herramientas de páginas con selección de múltiples páginas, rotación por página, reordenamiento, extracción, división y fusión.
- [OCR local sin conexión](local-ocr/README.md) v2.9.0 — OCR neural sin conexión con paquetes de idiomas opcionales para muchos sistemas de escritura y recortes de pantalla que solo usan RAM.
- [SQLite Browser (.db / .sqlite)](sqlite-browser/README.md) v3.0.0 — Crear, explorar y editar bases de datos SQLite con edición de filas en línea, consola SQL, importación/exportación y cifrado de contraseña opcional.
- [Inspector de Archivos (.zip / .tar.gz)](archive-inspector/README.md) v2.7.0 — Explora archivos ZIP, TAR y TAR.GZ, vista previa de archivos y extráelos de forma segura.
- [Bloc de notas HTTP / REST (.http)](http-scratchpad/README.md) v2.8.0 — Cliente HTTP/REST con encabezados, variables, solicitudes guardadas, historial e importación/exportación .http y cURL.
- [Hash y Codificación](hash-encoding/README.md) v1.0.0 — Hashes y HMAC, codificación y decodificación, decodificación de JWT, generación de contraseñas y conversión de sello de tiempo.
- [Árbol de Datos](data-tree/README.md) v1.0.0 — Explora JSON, XML y NDJSON como un árbol plegable con búsquedas y consultas de ruta.
- [Diff y comparar](diff-compare/README.md) v1.0.0 — Comparar dos pestañas o archivos abiertos línea por línea y exportar un diff unificado.
- [Dictado](dictation/README.md) v1.0.0 — Dicta texto en el editor con reconocimiento de voz offline y puntuación automática.
- [Lector de Texto](text-reader/README.md) v1.0.0 — Lee documentos en voz alta con voces del sistema sin conexión, resaltado de oraciones y palabras y exportación a WAV.

### Instalación de plugins

Abre el Administrador de Plugins en HexPad para instalar, actualizar, deshabilitar o desinstalar plugins.

### Versiones de plugins

Cada plugin se lanza con su propia etiqueta en la forma plugin-id-vX.Y.Z.

```bash
node tools/plugin-release.mjs check
node tools/plugin-release.mjs bump format-converter minor "Describe the change"
node tools/plugin-release.mjs pack format-converter
node tools/plugin-release.mjs tag format-converter
```

### Creación de ayudantes nativos

```bash
cd native-helpers
cargo test --workspace
cargo build --release --workspace
```

### Licencia

MIT

</details>

<details>
<summary>Italiano</summary>

Plugin ufficiali per HexPad. Ogni plugin ha la propria versione e può essere aggiornato individualmente. [HexPad](https://github.com/kernoli85-cyber/hexpad)

- [Laboratorio Regex](regex-lab/README.md) v2.8.0 — Tester regex live con preimpostazioni, pattern salvati, evidenziazione corrispondenze, anteprima sostituzione e cheat sheet.
- [Convertitore di formato](format-converter/README.md) v3.0.0 — Conversione bidirezionale tra JSON, YAML, TOML, XML, INI, CSV, TSV, Properties e NDJSON, oltre a Base64, URL e Hex.
- [Strumenti CSV](csv-tools/README.md) v2.8.0 — Ispeziona, ordina, filtra, pulisci e rimodella i dati CSV ed esportali in JSON, Markdown, HTML o SQL.
- [Strumenti testo](text-toolbox/README.md) v2.8.0 — Oltre 30 trasformazioni di testo per righe, maiuscole/minuscole e pulizia, oltre a prefisso/suffisso, filtri di riga, a capo e inserimenti.
- [Markdown Live-TOC & Diagrammi](markdown-toc/README.md) v2.8.0 — Sommario Markdown cliccabile con inserimento TOC, elenco attività, panoramica link, strumenti tabella e diagrammi Mermaid offline.
- [Modelli struttura Hex](hex-templates/README.md) v3.0.0 — Ispeziona strutture dei file binari con 18 template incorporati e crea, modifica, importa ed esporta i tuoi.
- [Office Studio (.xlsx / .docx)](office-studio/README.md) v2.6.5 — Editor WYSIWYG di Word (.docx) e foglio di calcolo Excel (.xlsx) a più fogli con motore di formule live.
- [PDF Studio (.pdf)](pdf-studio/README.md) v2.8.0 — Visualizzatore PDF e toolkit per le pagine con selezione multipla di pagine, rotazione per pagina, riordino, estrazione, divisione e unione.
- [OCR locale offline](local-ocr/README.md) v2.9.0 — OCR neurale offline con pacchetti linguistici opzionali per molti script e screenshot solo in RAM.
- [SQLite Browser (.db / .sqlite)](sqlite-browser/README.md) v3.0.0 — Crea, esplora e modifica database SQLite con modifica righe in linea, console SQL, import/export e crittografia opzionale della password.
- [Archive Inspector (.zip / .tar.gz)](archive-inspector/README.md) v2.7.0 — Sfoglia archivi ZIP, TAR e TAR.GZ, visualizza in anteprima i file ed estraili in sicurezza.
- [HTTP / REST Scratchpad (.http)](http-scratchpad/README.md) v2.8.0 — Client HTTP/REST con intestazioni, variabili, richieste salvate, cronologia e import/export .http e cURL.
- [Hash & Encoding](hash-encoding/README.md) v1.0.0 — Hash e HMAC, codifica e decodifica, decodifica JWT, generazione di password e conversione di timestamp.
- [Data Tree](data-tree/README.md) v1.0.0 — Esplora JSON, XML e NDJSON come un albero a nodi espandibili con ricerche e query di percorso.
- [Diff e confronto](diff-compare/README.md) v1.0.0 — Confronta due schede o file aperti riga per riga ed esporta un diff unificato.
- [Dettatura](dictation/README.md) v1.0.0 — Detta il testo nell'editor con riconoscimento vocale offline e punteggiatura automatica.
- [Lettore di Testo](text-reader/README.md) v1.0.0 — Leggi documenti ad alta voce con voci di sistema offline, evidenziazione di frasi e parole ed esportazione in WAV.

### Installazione di plugin

Apri il Gestore Plugin in HexPad per installare, aggiornare, disabilitare o disinstallare i plugin.

### Versioni del plugin

Ogni plugin viene rilasciato con il proprio tag nella forma plugin-id-vX.Y.Z.

```bash
node tools/plugin-release.mjs check
node tools/plugin-release.mjs bump format-converter minor "Describe the change"
node tools/plugin-release.mjs pack format-converter
node tools/plugin-release.mjs tag format-converter
```

### Costruire helper nativi

```bash
cd native-helpers
cargo test --workspace
cargo build --release --workspace
```

### Licenza

MIT

</details>

<details>
<summary>Polski</summary>

Oficjalne wtyczki dla HexPad. Każda wtyczka ma swoją własną wersję i może być aktualizowana indywidualnie. [HexPad](https://github.com/kernoli85-cyber/hexpad)

- [Laboratorium Regex](regex-lab/README.md) v2.8.0 — Tester regex na żywo z ustawieniami wstępnymi, zapisanymi wzorcami, podświetlaniem dopasowań, podglądem zamiany i ściągawką.
- [Konwerter formatów](format-converter/README.md) v3.0.0 — Dwukierunkowa konwersja między JSON, YAML, TOML, XML, INI, CSV, TSV, Properties i NDJSON, a także Base64, URL i Hex.
- [Narzędzia CSV](csv-tools/README.md) v2.8.0 — Sprawdzaj, sortuj, filtruj, czyść i przekształcaj dane CSV oraz eksportuj je do JSON, Markdown, HTML lub SQL.
- [Przybornik tekstowy](text-toolbox/README.md) v2.8.0 — Ponad 30 transformacji tekstu dla linii, zmiany wielkości liter i oczyszczania, a także prefiks/sufiks, filtry linii, zawijanie i wstawki.
- [Markdown Live-TOC i diagramy](markdown-toc/README.md) v2.8.0 — Klikalny konspekt Markdown z wstawianiem TOC, listą zadań, przeglądem linków, narzędziami tabeli i offline diagramami Mermaid.
- [Szablony struktur Hex](hex-templates/README.md) v3.0.0 — Przeglądaj struktury plików binarnych za pomocą 18 wbudowanych szablonów oraz twórz, edytuj, importuj i eksportuj własne.
- [Office Studio (.xlsx / .docx)](office-studio/README.md) v2.6.5 — Edytor WYSIWYG Word (.docx) i arkusz kalkulacyjny Excel (.xlsx) z wieloma arkuszami i działającym silnikiem formuł.
- [PDF Studio (.pdf)](pdf-studio/README.md) v2.8.0 — Przeglądarka PDF i zestaw narzędzi do stron z możliwością wyboru wielu stron, obracania poszczególnych stron, zmiany kolejności, wyodrębniania, dzielenia i łączenia.
- [Lokalny OCR offline](local-ocr/README.md) v2.9.0 — Offline’owy sieciowy OCR z opcjonalnymi pakietami językowymi dla wielu skryptów i wycinaniem ekranu tylko w RAM.
- [SQLite Browser (.db / .sqlite)](sqlite-browser/README.md) v3.0.0 — Twórz, przeglądaj i edytuj bazy danych SQLite z możliwością edycji wierszy, konsolą SQL, importem/eksportem i opcjonalnym szyfrowaniem hasłem.
- [Archive Inspector (.zip / .tar.gz)](archive-inspector/README.md) v2.7.0 — Przeglądaj archiwa ZIP, TAR i TAR.GZ, podglądaj pliki i bezpiecznie je wypakowuj.
- [HTTP / REST Scratchpad (.http)](http-scratchpad/README.md) v2.8.0 — Klient HTTP/REST z nagłówkami, zmiennymi, zapisanymi żądaniami, historią oraz importem/eksportem .http i cURL.
- [Hash & Encoding](hash-encoding/README.md) v1.0.0 — Hasze i HMAC, kodowanie i dekodowanie, dekodowanie JWT, generowanie haseł i konwersja znaczników czasu.
- [Drzewo danych](data-tree/README.md) v1.0.0 — Eksploruj JSON, XML i NDJSON jako zwijalne drzewo z wyszukiwaniem i zapytaniami ścieżki.
- [Diff i porównanie](diff-compare/README.md) v1.0.0 — Porównaj dwa otwarte karty lub pliki linia po linii i eksportuj zunifikowany różnic.
- [Dyktando](dictation/README.md) v1.0.0 — Dyktuj tekst do edytora za pomocą rozpoznawania mowy offline i automatycznej interpunkcji.
- [Czytnik tekstu](text-reader/README.md) v1.0.0 — Czytaj dokumenty na głos za pomocą offline'owych głosów systemowych, z podświetlaniem zdań i słów oraz eksportem do WAV.

### Instalowanie wtyczek

Otwórz Menedżera Wtyczek w HexPad, aby zainstalować, zaktualizować, wyłączyć lub odinstalować wtyczki.

### Wersje wtyczek

Każda wtyczka jest wydawana z własnym znacznikiem w formacie plugin-id-vX.Y.Z.

```bash
node tools/plugin-release.mjs check
node tools/plugin-release.mjs bump format-converter minor "Describe the change"
node tools/plugin-release.mjs pack format-converter
node tools/plugin-release.mjs tag format-converter
```

### Budowanie natywnych pomocników

```bash
cd native-helpers
cargo test --workspace
cargo build --release --workspace
```

### Licencja

MIT

</details>

<details>
<summary>Nederlands</summary>

Officiële plugins voor HexPad. Elke plugin heeft zijn eigen versie en kan afzonderlijk worden bijgewerkt. [HexPad](https://github.com/kernoli85-cyber/hexpad)

- [Regex-lab](regex-lab/README.md) v2.8.0 — Live regex-tester met presets, opgeslagen patronen, markering van overeenkomsten, voorbeeld van vervanging en een spiekbriefje.
- [Formaatconverter](format-converter/README.md) v3.0.0 — Tweerichtingsconversie tussen JSON, YAML, TOML, XML, INI, CSV, TSV, Properties en NDJSON, plus Base64, URL en Hex.
- [CSV-hulpmiddelen](csv-tools/README.md) v2.8.0 — Inspecteer, sorteer, filter, maak schoon en herstructureer CSV-gegevens en exporteer ze naar JSON, Markdown, HTML of SQL.
- [Teksthulpmiddelen](text-toolbox/README.md) v2.8.0 — Meer dan 30 teksttransformaties voor regels, hoofdletters/kleine letters en opschoning, plus voor- en achtervoegsels, regelfilters, omhulling en invoegingen.
- [Markdown Live-TOC & Diagrammen](markdown-toc/README.md) v2.8.0 — Klikbare Markdown-inhoud met TOC-invoeging, takenlijst, overzicht van links, tabelhulpmiddelen en offline Mermaid-diagrammen.
- [Hex-structuursjablonen](hex-templates/README.md) v3.0.0 — Binaire bestandsstructuren inspecteren met 18 ingebouwde sjablonen en je eigen aanmaken, bewerken, importeren en exporteren.
- [Office Studio (.xlsx / .docx)](office-studio/README.md) v2.6.5 — WYSIWYG Word (.docx) editor en multi-sheet Excel (.xlsx) spreadsheet met een live formule-engine.
- [PDF Studio (.pdf)](pdf-studio/README.md) v2.8.0 — PDF-viewer en pagina-gereedschapsset met multi-pagina selectie, rotatie per pagina, herschikken, extractie, splitsen en samenvoegen.
- [Lokale offline OCR](local-ocr/README.md) v2.9.0 — Offline neurale OCR met optionele taalpakketten voor veel scripts en alleen RAM-schermknipsel.
- [SQLite Browser (.db / .sqlite)](sqlite-browser/README.md) v3.0.0 — Maak, blader en bewerk SQLite-databases met inline rijbewerking, SQL-console, import/export en optionele wachtwoordversleuteling.
- [Archive Inspector (.zip / .tar.gz)](archive-inspector/README.md) v2.7.0 — Blader door ZIP-, TAR- en TAR.GZ-archieven, bekijk bestanden en extraheer ze veilig.
- [HTTP / REST Scratchpad (.http)](http-scratchpad/README.md) v2.8.0 — HTTP/REST-client met headers, variabelen, opgeslagen verzoeken, geschiedenis en .http- en cURL-import/export.
- [Hash & Encoding](hash-encoding/README.md) v1.0.0 — Hashes en HMAC, coderen en decoderen, JWT decoderen, wachtwoordgeneratie en tijdstempelconversie.
- [Databoom](data-tree/README.md) v1.0.0 — Verken JSON, XML en NDJSON als een inklapbare boom met zoek- en padquery's.
- [Diff & vergelijken](diff-compare/README.md) v1.0.0 — Vergelijk twee geopende tabbladen of bestanden regel voor regel en exporteer een uniforme diff.
- [Dictatie](dictation/README.md) v1.0.0 — Dikteer tekst in de editor met offline spraakherkenning en automatische interpunctie.
- [Tekstlezer](text-reader/README.md) v1.0.0 — Lees documenten hardop voor met offline systeemstemmen, zins- en woordmarkering en WAV-export.

### Plugins installeren

Open de Plugin Manager in HexPad om plugins te installeren, bij te werken, uit te schakelen of te verwijderen.

### Pluginversies

Elke plugin wordt uitgebracht met zijn eigen tag in de vorm plugin-id-vX.Y.Z.

```bash
node tools/plugin-release.mjs check
node tools/plugin-release.mjs bump format-converter minor "Describe the change"
node tools/plugin-release.mjs pack format-converter
node tools/plugin-release.mjs tag format-converter
```

### Native helpers bouwen

```bash
cd native-helpers
cargo test --workspace
cargo build --release --workspace
```

### Licentie

MIT

</details>

<details>
<summary>Русский</summary>

Официальные плагины для HexPad. Каждый плагин имеет свою версию и может обновляться отдельно. [HexPad](https://github.com/kernoli85-cyber/hexpad)

- [Лаборатория Regex](regex-lab/README.md) v2.8.0 — Онлайн-тестер регулярных выражений с предустановками, сохранёнными шаблонами, подсветкой совпадений, предварительным просмотром замены и шпаргалкой.
- [Конвертер форматов](format-converter/README.md) v3.0.0 — Двунаправленное преобразование между JSON, YAML, TOML, XML, INI, CSV, TSV, Properties и NDJSON, а также Base64, URL и Hex.
- [Инструменты CSV](csv-tools/README.md) v2.8.0 — Проверять, сортировать, фильтровать, очищать и преобразовывать данные CSV и экспортировать их в JSON, Markdown, HTML или SQL.
- [Текстовые инструменты](text-toolbox/README.md) v2.8.0 — Более 30 преобразований текста для строк, регистра и очистки, а также префикс/суффикс, фильтры строк, обтекание и вставки.
- [Markdown Live-TOC & diagrams](markdown-toc/README.md) v2.8.0 — Кликабельная структура Markdown с вставкой ОГЛАВЛЕНИЯ, списком задач, обзором ссылок, инструментами для таблиц и офлайн диаграммами Mermaid.
- [Шаблоны Hex-структур](hex-templates/README.md) v3.0.0 — Проверяйте структуры бинарного файла с 18 встроенными шаблонами и создавайте, редактируйте, импортируйте и экспортируйте свои собственные.
- [Office Studio (.xlsx / .docx)](office-studio/README.md) v2.6.5 — WYSIWYG редактор Word (.docx) и многостраничная таблица Excel (.xlsx) с движком для формул в реальном времени.
- [PDF Studio (.pdf)](pdf-studio/README.md) v2.8.0 — Просмотрщик PDF и набор инструментов по работе со страницами с возможностью выбора нескольких страниц, поворота по каждой странице, изменения порядка, извлечения, разделения и объединения.
- [Локальный офлайн OCR](local-ocr/README.md) v2.9.0 — Оффлайн нейронный OCR с дополнительными языковыми пакетами для многих систем письма и захватом экрана только в оперативной памяти.
- [SQLite Browser (.db / .sqlite)](sqlite-browser/README.md) v3.0.0 — Создавайте, просматривайте и редактируйте базы данных SQLite с построчным редактированием, SQL-консолью, импортом/экспортом и опциональным шифрованием паролем.
- [Archive Inspector (.zip / .tar.gz)](archive-inspector/README.md) v2.7.0 — Просматривайте архивы ZIP, TAR и TAR.GZ, предварительно просматривайте файлы и безопасно извлекайте их.
- [HTTP / REST Scratchpad (.http)](http-scratchpad/README.md) v2.8.0 — HTTP/REST клиент с заголовками, переменными, сохраненными запросами, историей и импортом/экспортом .http и cURL.
- [Хэширование и кодирование](hash-encoding/README.md) v1.0.0 — Хэши и HMAC, кодирование и декодирование, декодирование JWT, генерация пароля и конвертация метки времени.
- [Дерево данных](data-tree/README.md) v1.0.0 — Исследуйте JSON, XML и NDJSON как сворачиваемое дерево с поиском и запросами пути.
- [Diff и сравнение](diff-compare/README.md) v1.0.0 — Сравнивайте два открытых таба или файла построчно и экспортируйте объединённый diff.
- [Диктовка](dictation/README.md) v1.0.0 — Диктуйте текст в редактор с помощью офлайн-распознавания речи и автоматической пунктуации.
- [Читалка текста](text-reader/README.md) v1.0.0 — Читает документы вслух с использованием офлайн-голосов системы, выделением предложений и слов и экспортом в WAV.

### Установка плагинов.

Откройте Диспетчер плагинов в HexPad, чтобы установить, обновить, отключить или удалить плагины.

### Версии плагинов.

Каждый плагин выпускается с собственным тегом в формате plugin-id-vX.Y.Z.

```bash
node tools/plugin-release.mjs check
node tools/plugin-release.mjs bump format-converter minor "Describe the change"
node tools/plugin-release.mjs pack format-converter
node tools/plugin-release.mjs tag format-converter
```

### Создание нативных помощников.

```bash
cd native-helpers
cargo test --workspace
cargo build --release --workspace
```

### Лицензия.

MIT

</details>

<details>
<summary>中文</summary>

HexPad 官方插件。每个插件有自己的版本，可单独更新。 [HexPad](https://github.com/kernoli85-cyber/hexpad)

- [正则实验室](regex-lab/README.md) v2.8.0 — 具有预设、已保存模式、匹配高亮、替换预览和速查表的实时正则表达式测试器。
- [格式转换器](format-converter/README.md) v3.0.0 — JSON、YAML、TOML、XML、INI、CSV、TSV、Properties 和 NDJSON 之间的双向转换，以及 Base64、URL 和 Hex。
- [CSV 强力工具](csv-tools/README.md) v2.8.0 — 检查、排序、过滤、清理和重组 CSV 数据，并将其导出为 JSON、Markdown、HTML 或 SQL。
- [文本工具箱](text-toolbox/README.md) v2.8.0 — 30 多种行文本转换、大小写和清理功能，以及前缀/后缀、行过滤、换行和插入。
- [Markdown 实时目录与图表](markdown-toc/README.md) v2.8.0 — 可点击的 Markdown 大纲，含目录插入、任务列表、链接概览、表格工具和离线 Mermaid 图表。
- [Hex 结构模板](hex-templates/README.md) v3.0.0 — 使用18个内置模板检查二进制文件结构，并创建、编辑、导入和导出你自己的模板。
- [Office Studio (.xlsx / .docx)](office-studio/README.md) v2.6.5 — 所见即所得 Word (.docx) 编辑器和带实时公式引擎的多表 Excel (.xlsx) 电子表格。
- [PDF Studio（.pdf）](pdf-studio/README.md) v2.8.0 — PDF 查看器和页面工具包，支持多页选择、每页旋转、重新排序、提取、拆分和合并。
- [本地离线 OCR](local-ocr/README.md) v2.9.0 — 离线神经 OCR，支持多种脚本的可选语言包和仅 RAM 的屏幕截图。
- [SQLite 浏览器 (.db / .sqlite)](sqlite-browser/README.md) v3.0.0 — 使用内联行编辑、SQL 控制台、导入/导出和可选密码加密来创建、浏览和编辑 SQLite 数据库。
- [归档检查器 (.zip / .tar.gz)](archive-inspector/README.md) v2.7.0 — 浏览 ZIP、TAR 和 TAR.GZ 压缩文件，预览文件并安全提取它们。
- [HTTP / REST 暂存板 (.http)](http-scratchpad/README.md) v2.8.0 — 带有头信息、变量、已保存请求、历史记录以及 .http 和 cURL 导入/导出的 HTTP/REST 客户端。
- [哈希与编码](hash-encoding/README.md) v1.0.0 — 哈希和 HMAC，编码和解码，JWT 解码，密码生成和时间戳转换。
- [数据树](data-tree/README.md) v1.0.0 — 以可折叠树形式探索 JSON、XML 和 NDJSON，并支持搜索和路径查询。
- [差异比较](diff-compare/README.md) v1.0.0 — 逐行比较两个打开的标签或文件，并导出统一差异。
- [听写](dictation/README.md) v1.0.0 — 使用离线语音识别和自动标点将文本口述到编辑器中。
- [文本阅读器](text-reader/README.md) v1.0.0 — 使用离线系统语音大声朗读文档，支持句子和单词高亮以及WAV导出。

### 安装插件

在 HexPad 中打开插件管理器以安装、更新、禁用或卸载插件。

### 插件版本

每个插件都以插件 ID 形式发布标签，形式为 plugin-id-vX.Y.Z。

```bash
node tools/plugin-release.mjs check
node tools/plugin-release.mjs bump format-converter minor "Describe the change"
node tools/plugin-release.mjs pack format-converter
node tools/plugin-release.mjs tag format-converter
```

### 构建本地辅助程序

```bash
cd native-helpers
cargo test --workspace
cargo build --release --workspace
```

### 许可证

MIT

</details>

<details>
<summary>日本語</summary>

HexPad用公式プラグイン。各プラグインには独自のバージョンがあり、個別に更新可能。 [HexPad](https://github.com/kernoli85-cyber/hexpad)

- [正規表現ラボ](regex-lab/README.md) v2.8.0 — プリセット、保存されたパターン、一致ハイライト、置換プレビュー、チートシート付きのライブ正規表現テスター。
- [フォーマット変換](format-converter/README.md) v3.0.0 — JSON、YAML、TOML、XML、INI、CSV、TSV、Properties、NDJSON間の双方向変換、さらにBase64、URL、Hexも対応。
- [CSV ツール](csv-tools/README.md) v2.8.0 — CSVデータを確認、並べ替え、フィルター、クリーンアップ、整形し、JSON、Markdown、HTML、SQLにエクスポートします。
- [テキストツールボックス](text-toolbox/README.md) v2.8.0 — 30以上のテキスト変換（行、ケース、クリーンアップ）、および接頭辞/接尾辞、行フィルター、折り返し、挿入が可能。
- [Markdown ライブ目次と図](markdown-toc/README.md) v2.8.0 — TOC挿入、タスクリスト、リンク概要、表ツール、オフラインMermaid図を備えたクリック可能なMarkdownアウトライン。
- [Hex 構造テンプレート](hex-templates/README.md) v3.0.0 — 18 の組み込みテンプレートを使ってバイナリファイル構造を検査し、独自のテンプレートを作成、編集、インポート、エクスポートします。
- [Office Studio (.xlsx / .docx)](office-studio/README.md) v2.6.5 — WYSIWYG Word (.docx) エディタとライブ計算式エンジン付きマルチシートExcel (.xlsx) スプレッドシート。
- [PDF Studio (.pdf)](pdf-studio/README.md) v2.8.0 — マルチページ選択、ページごとの回転、並べ替え、抽出、分割および結合が可能なPDFビューアとページツールキット。
- [ローカルオフライン OCR](local-ocr/README.md) v2.9.0 — オフラインニューラルOCR、複数スクリプト用のオプション言語パックとRAMのみのスクリーン切り取り対応。
- [SQLite ブラウザ (.db / .sqlite)](sqlite-browser/README.md) v3.0.0 — インライン行編集、SQL コンソール、インポート/エクスポート、オプションのパスワード暗号化で SQLite データベースを作成、閲覧、編集します。
- [アーカイブインスペクター (.zip / .tar.gz)](archive-inspector/README.md) v2.7.0 — ZIP、TAR、TAR.GZアーカイブを参照し、ファイルをプレビューして安全に抽出します。
- [HTTP / REST スクラッチパッド（.http）](http-scratchpad/README.md) v2.8.0 — ヘッダー、変数、保存されたリクエスト、履歴、および .http や cURL のインポート/エクスポートをサポートするHTTP/RESTクライアント。
- [ハッシュ & エンコーディング](hash-encoding/README.md) v1.0.0 — ハッシュとHMAC、エンコードとデコード、JWTデコード、パスワード生成とタイムスタンプ変換。
- [データツリー](data-tree/README.md) v1.0.0 — 検索とパスクエリで折りたたみ可能なツリーとして JSON、XML、NDJSON を探索。
- [差分と比較](diff-compare/README.md) v1.0.0 — 開いている2つのタブまたはファイルを行ごとに比較し、統合差分としてエクスポート。
- [ディクテーション](dictation/README.md) v1.0.0 — オフライン音声認識と自動句読点でテキストをエディタに口述します。
- [テキストリーダー](text-reader/README.md) v1.0.0 — オフラインシステム音声で文書を音読し、文や単語のハイライト表示およびWAV形式でのエクスポートが可能です。

### プラグインのインストール

プラグインマネージャーをHexPadで開き、プラグインのインストール、更新、無効化、アンインストールを行います。

### プラグインバージョン

各プラグインは plugin-id-vX.Y.Z の形式で独自のタグでリリースされます。

```bash
node tools/plugin-release.mjs check
node tools/plugin-release.mjs bump format-converter minor "Describe the change"
node tools/plugin-release.mjs pack format-converter
node tools/plugin-release.mjs tag format-converter
```

### ネイティブヘルパーのビルド

```bash
cd native-helpers
cargo test --workspace
cargo build --release --workspace
```

### ライセンス

MIT

</details>

<details>
<summary>Português</summary>

Plugins oficiais para HexPad. Cada plugin tem sua própria versão e pode ser atualizado individualmente. [HexPad](https://github.com/kernoli85-cyber/hexpad)

- [Laboratório Regex](regex-lab/README.md) v2.8.0 — Testador de regex ao vivo com predefinições, padrões salvos, destaque de correspondência, visualização de substituição e uma folha de referência.
- [Conversor de formato](format-converter/README.md) v3.0.0 — Conversão bidirecional entre JSON, YAML, TOML, XML, INI, CSV, TSV, Properties e NDJSON, além de Base64, URL e Hex.
- [Ferramentas CSV](csv-tools/README.md) v2.8.0 — Inspecionar, ordenar, filtrar, limpar e remodelar dados CSV e exportar para JSON, Markdown, HTML ou SQL.
- [Caixa de texto](text-toolbox/README.md) v2.8.0 — Mais de 30 transformações de texto para linhas, maiúsculas/minúsculas e limpeza, além de prefixo/sufixo, filtros de linha, quebra de linha e inserções.
- [Markdown Live-TOC & Diagramas](markdown-toc/README.md) v2.8.0 — Esquema Markdown clicável com inserção de TOC, lista de tarefas, visão geral de links, ferramentas de tabela e diagramas Mermaid offline.
- [Modelos de estrutura Hex](hex-templates/README.md) v3.0.0 — Inspecionar estruturas de arquivo binário com 18 modelos incorporados e criar, editar, importar e exportar os seus próprios.
- [Office Studio (.xlsx / .docx)](office-studio/README.md) v2.6.5 — Editor WYSIWYG do Word (.docx) e planilha Excel (.xlsx) com várias abas e motor de fórmulas ativo.
- [PDF Studio (.pdf)](pdf-studio/README.md) v2.8.0 — Visualizador de PDF e conjunto de ferramentas de páginas com seleção de várias páginas, rotação por página, reorderamento, extração, divisão e mesclagem.
- [OCR local offline](local-ocr/README.md) v2.9.0 — OCR neural offline com pacotes de idiomas opcionais para vários scripts e captura de tela somente em RAM.
- [SQLite Browser (.db / .sqlite)](sqlite-browser/README.md) v3.0.0 — Criar, navegar e editar bancos de dados SQLite com edição de linha inline, console SQL, importação/exportação e criptografia opcional por senha.
- [Archive Inspector (.zip / .tar.gz)](archive-inspector/README.md) v2.7.0 — Navegue por arquivos ZIP, TAR e TAR.GZ, visualize arquivos e extraia-os com segurança.
- [HTTP / REST Scratchpad (.http)](http-scratchpad/README.md) v2.8.0 — Cliente HTTP/REST com cabeçalhos, variáveis, requisições salvas, histórico e importação/exportação .http e cURL.
- [Hash & Encoding](hash-encoding/README.md) v1.0.0 — Hashes e HMAC, codificação e decodificação, decodificação JWT, geração de senhas e conversão de carimbo de data/hora.
- [Árvore de Dados](data-tree/README.md) v1.0.0 — Explorar JSON, XML e NDJSON como uma árvore expansível com pesquisa e consultas de caminho.
- [Diff e comparar](diff-compare/README.md) v1.0.0 — Compare duas abas abertas ou arquivos linha por linha e exporte um diff unificado.
- [Ditado](dictation/README.md) v1.0.0 — Ditado de texto no editor com reconhecimento de fala offline e pontuação automática.
- [Leitor de Texto](text-reader/README.md) v1.0.0 — Leia documentos em voz alta com vozes do sistema offline, destaque de frase e palavra e exportação em WAV.

### Instalando plugins

Abra o Gerenciador de Plugins no HexPad para instalar, atualizar, desativar ou desinstalar plugins.

### Versões de plugins

Cada plugin é lançado com sua própria tag no formato plugin-id-vX.Y.Z.

```bash
node tools/plugin-release.mjs check
node tools/plugin-release.mjs bump format-converter minor "Describe the change"
node tools/plugin-release.mjs pack format-converter
node tools/plugin-release.mjs tag format-converter
```

### Construindo auxiliares nativos

```bash
cd native-helpers
cargo test --workspace
cargo build --release --workspace
```

### Licença

MIT

</details>

<details>
<summary>한국어</summary>

HexPad 공식 플러그인. 각 플러그인은 고유 버전을 가지며 개별적으로 업데이트할 수 있습니다. [HexPad](https://github.com/kernoli85-cyber/hexpad)

- [정규식 랩](regex-lab/README.md) v2.8.0 — 사전 설정, 저장된 패턴, 일치 강조, 교체 미리보기 및 치트 시트를 제공하는 라이브 정규식 테스터.
- [형식 변환기](format-converter/README.md) v3.0.0 — JSON, YAML, TOML, XML, INI, CSV, TSV, Properties 및 NDJSON 간 양방향 변환, 또한 Base64, URL 및 Hex.
- [CSV 도구](csv-tools/README.md) v2.8.0 — CSV 데이터를 검사, 정렬, 필터링, 정리 및 재구성하고 JSON, Markdown, HTML 또는 SQL로 내보내기.
- [텍스트 도구 상자](text-toolbox/README.md) v2.8.0 — 행, 대소문자 및 정리를 위한 30개 이상의 텍스트 변환, 또한 접두사/접미사, 행 필터, 줄 바꿈 및 삽입.
- [마크다운 라이브 TOC 및 다이어그램](markdown-toc/README.md) v2.8.0 — TOC 삽입, 작업 목록, 링크 개요, 표 도구 및 오프라인 Mermaid 다이어그램이 포함된 클릭 가능한 Markdown 개요.
- [Hex 구조 템플릿](hex-templates/README.md) v3.0.0 — 18개의 내장 템플릿으로 바이너리 파일 구조를 검사하고 직접 만들고, 편집하고, 가져오고 내보낼 수 있습니다.
- [Office Studio (.xlsx / .docx)](office-studio/README.md) v2.6.5 — 실시간 수식 엔진이 있는 WYSIWYG 워드(.docx) 편집기 및 다중 시트 엑셀(.xlsx) 스프레드시트.
- [PDF Studio (.pdf)](pdf-studio/README.md) v2.8.0 — 여러 페이지 선택, 페이지별 회전, 재정렬, 추출, 분할 및 병합 기능을 갖춘 PDF 뷰어 및 페이지 도구 키트.
- [로컬 오프라인 OCR](local-ocr/README.md) v2.9.0 — 선택적 언어 팩을 사용하는 오프라인 신경망 OCR과 RAM 전용 화면 캡처.
- [SQLite 브라우저 (.db / .sqlite)](sqlite-browser/README.md) v3.0.0 — 인라인 행 편집, SQL 콘솔, 가져오기/내보내기 및 선택적 비밀번호 암호화 기능으로 SQLite 데이터베이스를 생성, 탐색 및 편집합니다.
- [아카이브 검사기 (.zip / .tar.gz)](archive-inspector/README.md) v2.7.0 — ZIP, TAR 및 TAR.GZ 아카이브를 탐색하고, 파일을 미리 보고 안전하게 추출하세요.
- [HTTP / REST 스크래치패드 (.http)](http-scratchpad/README.md) v2.8.0 — 헤더, 변수, 저장된 요청, 기록 및 .http 및 cURL 가져오기/내보내기가 가능한 HTTP/REST 클라이언트
- [해시 & 인코딩](hash-encoding/README.md) v1.0.0 — 해시 및 HMAC, 인코딩 및 디코딩, JWT 디코딩, 비밀번호 생성 및 타임스탬프 변환.
- [데이터 트리](data-tree/README.md) v1.0.0 — 검색 및 경로 쿼리가 가능한 접을 수 있는 트리 형태로 JSON, XML 및 NDJSON 탐색.
- [Diff 및 비교](diff-compare/README.md) v1.0.0 — 두 개의 열린 탭 또는 파일을 한 줄씩 비교하고 통합 diff로 내보내기.
- [받아쓰기](dictation/README.md) v1.0.0 — 오프라인 음성 인식과 자동 구두점을 사용하여 텍스트를 편집기에 받아쓰기합니다.
- [텍스트 리더](text-reader/README.md) v1.0.0 — 문서를 오프라인 시스템 음성으로 소리 내어 읽고, 문장 및 단어 하이라이트와 WAV 내보내기를 지원합니다.

### 플러그인 설치

HexPad에서 플러그인 관리자를 열어 플러그인을 설치, 업데이트, 비활성화 또는 제거할 수 있습니다.

### 플러그인 버전

각 플러그인은 plugin-id-vX.Y.Z 형식의 고유 태그와 함께 출시됩니다.

```bash
node tools/plugin-release.mjs check
node tools/plugin-release.mjs bump format-converter minor "Describe the change"
node tools/plugin-release.mjs pack format-converter
node tools/plugin-release.mjs tag format-converter
```

### 네이티브 헬퍼 빌드

```bash
cd native-helpers
cargo test --workspace
cargo build --release --workspace
```

### 라이선스

MIT

</details>

<details>
<summary>Türkçe</summary>

HexPad için resmi eklentiler. Her eklentinin kendi sürümü vardır ve ayrı ayrı güncellenebilir. [HexPad](https://github.com/kernoli85-cyber/hexpad)

- [Regex Laboratuvarı](regex-lab/README.md) v2.8.0 — Ön ayarlarla, kaydedilmiş desenlerle, eşleşme vurgulama, değiştirme önizlemesi ve bir hile sayfasıyla canlı regex test edici.
- [Biçim Dönüştürücü](format-converter/README.md) v3.0.0 — JSON, YAML, TOML, XML, INI, CSV, TSV, Properties ve NDJSON arasında çift yönlü dönüşüm, ayrıca Base64, URL ve Hex.
- [CSV Araçları](csv-tools/README.md) v2.8.0 — CSV verilerini incele, sırala, filtrele, temizle ve yeniden şekillendir ve JSON, Markdown, HTML veya SQL olarak dışa aktar.
- [Metin Araç Kutusu](text-toolbox/README.md) v2.8.0 — Satırlar, büyük/küçük harf ve temizlik için 30'dan fazla metin dönüşümü, ayrıca önek/sonek, satır filtreleri, satır sarma ve eklemeler.
- [Markdown Canlı-İÇERİK TABLOSU & Diyagramları](markdown-toc/README.md) v2.8.0 — TOC eklemeli tıklanabilir Markdown taslağı, görev listesi, bağlantı genel bakışı, tablo araçları ve çevrimdışı Mermaid diyagramları.
- [Hex Yapı Şablonları](hex-templates/README.md) v3.0.0 — 18 yerleşik şablon ile ikili dosya yapılarını inceleyin ve kendi şablonlarınızı oluşturun, düzenleyin, içe ve dışa aktarın.
- [Office Studio (.xlsx / .docx)](office-studio/README.md) v2.6.5 — WYSIWYG Word (.docx) editörü ve canlı formül motoruna sahip çok sayfalı Excel (.xlsx) elektronik tablosu.
- [PDF Studio (.pdf)](pdf-studio/README.md) v2.8.0 — Çok sayfalı seçim, sayfa başına döndürme, yeniden sıralama, çıkartma, bölme ve birleştirme özelliklerine sahip PDF görüntüleyici ve sayfa araç seti.
- [Yerel Çevrimdışı OCR](local-ocr/README.md) v2.9.0 — Birçok yazı sistemi için isteğe bağlı dil paketleri ile çevrimdışı sinir ağları OCR ve yalnızca RAM ile ekran yakalama.
- [SQLite Tarayıcı (.db / .sqlite)](sqlite-browser/README.md) v3.0.0 — Satır içi düzenleme, SQL konsolu, içe/dışa aktarma ve isteğe bağlı şifreleme ile SQLite veritabanlarını oluşturun, göz atın ve düzenleyin.
- [Arşiv Denetleyici (.zip / .tar.gz)](archive-inspector/README.md) v2.7.0 — ZIP, TAR ve TAR.GZ arşivlerini tarayın, dosyaları önizleyin ve güvenli bir şekilde çıkarın.
- [HTTP / REST Scratchpad (.http)](http-scratchpad/README.md) v2.8.0 — Başlıklar, değişkenler, kaydedilmiş istekler, geçmiş ve .http ile cURL içe/aktarma özelliklerine sahip HTTP/REST istemcisi.
- [Hash & Encoding](hash-encoding/README.md) v1.0.0 — Hash'ler ve HMAC, kodlama ve kod çözme, JWT çözme, parola üretimi ve zaman damgası dönüştürme.
- [Veri Ağacı](data-tree/README.md) v1.0.0 — JSON, XML ve NDJSON'u arama ve yol sorguları ile açılır bir ağaç olarak keşfedin.
- [Diff ve karşılaştır](diff-compare/README.md) v1.0.0 — İki açık sekmeyi veya dosyayı satır satır karşılaştırın ve birleşik diff olarak dışa aktarın.
- [Dikte](dictation/README.md) v1.0.0 — Çevrimdışı konuşma tanıma ve otomatik noktalama ile metni editöre dikte edin.
- [Metin Okuyucu](text-reader/README.md) v1.0.0 — Çevrimdışı sistem sesleri ile belgeleri yüksek sesle okuyun, cümle ve kelime vurgulama ve WAV olarak dışa aktarma.

### Eklentilerin yüklenmesi

Eklentileri yüklemek, güncellemek, devre dışı bırakmak veya kaldırmak için HexPad'te Eklenti Yöneticisini açın.

### Eklenti sürümleri

Her eklenti, plugin-id-vX.Y.Z şeklinde kendi etiketiyle yayınlanır.

```bash
node tools/plugin-release.mjs check
node tools/plugin-release.mjs bump format-converter minor "Describe the change"
node tools/plugin-release.mjs pack format-converter
node tools/plugin-release.mjs tag format-converter
```

### Yerel yardımcılar oluşturma

```bash
cd native-helpers
cargo test --workspace
cargo build --release --workspace
```

### Lisans

MIT

</details>
