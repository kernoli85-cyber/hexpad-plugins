use quick_xml::events::Event;
use quick_xml::Reader;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::io::{Cursor, Read, Write};
use std::path::Path;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

/* ============================================================================
 * 1. MICROSOFT OFFICE PLUGIN (.docx & .xlsx) — 100% Pure Rust, Cross-Platform
 * ============================================================================ */

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct DocxDocument {
    pub path: String,
    pub name: String,
    pub text: String,
    pub paragraphs: usize,
    pub tables: usize,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct XlsxSheet {
    pub name: String,
    pub rows: Vec<Vec<String>>,
    pub csv: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct XlsxWorkbook {
    pub path: String,
    pub name: String,
    pub sheets: Vec<XlsxSheet>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct XlsxSheetInput {
    pub name: String,
    pub rows: Vec<Vec<String>>,
}

fn xml_escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for ch in s.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            c => out.push(c),
        }
    }
    out
}

fn resolve_xml_entity(raw: &str) -> String {
    match raw {
        "amp" => "&".to_string(),
        "lt" => "<".to_string(),
        "gt" => ">".to_string(),
        "quot" => "\"".to_string(),
        "apos" => "'".to_string(),
        s if s.starts_with("#x") || s.starts_with("#X") => u32::from_str_radix(&s[2..], 16)
            .ok()
            .and_then(char::from_u32)
            .map(|c| c.to_string())
            .unwrap_or_default(),
        s if s.starts_with('#') => s[1..]
            .parse::<u32>()
            .ok()
            .and_then(char::from_u32)
            .map(|c| c.to_string())
            .unwrap_or_default(),
        _ => format!("&{raw};"),
    }
}

fn local_name(name: &str) -> &str {
    match name.rfind(':') {
        Some(idx) => &name[idx + 1..],
        None => name,
    }
}

fn csv_escape_cell(s: &str) -> String {
    if s.contains(',') || s.contains('"') || s.contains('\n') || s.contains('\r') {
        format!("\"{}\"", s.replace('"', "\"\""))
    } else {
        s.to_string()
    }
}

fn rows_to_csv(rows: &[Vec<String>]) -> String {
    rows.iter()
        .map(|r| r.iter().map(|c| csv_escape_cell(c)).collect::<Vec<_>>().join(","))
        .collect::<Vec<_>>()
        .join("\n")
}

pub fn parse_docx_bytes(bytes: &[u8], path: &str, name: &str) -> Result<DocxDocument, String> {
    let mut archive = ZipArchive::new(Cursor::new(bytes))
        .map_err(|e| format!("Invalid .docx archive: {e}"))?;
    let mut doc_xml = String::new();
    {
        let mut entry = archive
            .by_name("word/document.xml")
            .map_err(|e| format!("Missing word/document.xml: {e}"))?;
        entry
            .read_to_string(&mut doc_xml)
            .map_err(|e| format!("Failed to read word/document.xml: {e}"))?;
    }

    let mut reader = Reader::from_str(&doc_xml);
    reader.config_mut().trim_text(false);
    let mut buf = Vec::new();

    let mut lines: Vec<String> = Vec::new();
    let mut paragraphs = 0usize;
    let mut tables = 0usize;

    let mut in_table = false;
    let mut cur_table: Vec<Vec<String>> = Vec::new();
    let mut cur_row: Vec<String> = Vec::new();
    let mut cur_cell = String::new();
    let mut in_cell = false;

    let mut in_p = false;
    let mut cur_p = String::new();
    let mut p_heading: usize = 0;
    let mut in_t = false;

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(ref e)) => {
                let qname = e.name(); let ln = local_name(qname.as_ref());
                match ln {
                    "tbl" => {
                        in_table = true;
                        cur_table.clear();
                    }
                    "tr" if in_table => {
                        cur_row.clear();
                    }
                    "tc" if in_table => {
                        in_cell = true;
                        cur_cell.clear();
                    }
                    "p" => {
                        in_p = true;
                        cur_p.clear();
                        p_heading = 0;
                    }
                    "pStyle" if in_p => {
                        for attr in e.attributes().flatten() {
                            if local_name(attr.key.as_ref()) == "val" {
                                let v = attr.value.as_ref().to_lowercase();
                                if let Some(rest) = v.strip_prefix("heading") {
                                    if let Ok(n) = rest.parse::<usize>() {
                                        p_heading = n.clamp(1, 6);
                                    }
                                }
                            }
                        }
                    }
                    "t" => {
                        in_t = true;
                    }
                    _ => {}
                }
            }
            Ok(Event::Empty(ref e)) => {
                let qname = e.name(); let ln = local_name(qname.as_ref());
                match ln {
                    "pStyle" if in_p => {
                        for attr in e.attributes().flatten() {
                            if local_name(attr.key.as_ref()) == "val" {
                                let v = attr.value.as_ref().to_lowercase();
                                if let Some(rest) = v.strip_prefix("heading") {
                                    if let Ok(n) = rest.parse::<usize>() {
                                        p_heading = n.clamp(1, 6);
                                    }
                                }
                            }
                        }
                    }
                    "br" if in_p => cur_p.push('\n'),
                    "tab" if in_p => cur_p.push('\t'),
                    _ => {}
                }
            }
            Ok(Event::Text(ref e)) if in_t => {
                cur_p.push_str(&e.xml_content(Default::default()));
            }
            Ok(Event::GeneralRef(ref e)) if in_t => {
                cur_p.push_str(&resolve_xml_entity(e.as_ref()));
            }
            Ok(Event::End(ref e)) => {
                let qname = e.name(); let ln = local_name(qname.as_ref());
                match ln {
                    "t" => in_t = false,
                    "p" if in_p => {
                        in_p = false;
                        if in_cell {
                            if !cur_cell.is_empty() && !cur_p.is_empty() {
                                cur_cell.push(' ');
                            }
                            cur_cell.push_str(cur_p.trim());
                        } else {
                            paragraphs += 1;
                            if p_heading > 0 && !cur_p.trim().is_empty() {
                                lines.push(format!("{} {}", "#".repeat(p_heading), cur_p.trim()));
                            } else {
                                lines.push(cur_p.clone());
                            }
                        }
                    }
                    "tc" if in_cell => {
                        in_cell = false;
                        cur_row.push(cur_cell.trim().to_string());
                    }
                    "tr" if in_table => {
                        if !cur_row.is_empty() {
                            cur_table.push(cur_row.clone());
                        }
                    }
                    "tbl" if in_table => {
                        in_table = false;
                        if !cur_table.is_empty() {
                            tables += 1;
                            let cols = cur_table.iter().map(|r| r.len()).max().unwrap_or(1);
                            for (ri, row) in cur_table.iter().enumerate() {
                                let mut cells = Vec::with_capacity(cols);
                                for ci in 0..cols {
                                    let val = row.get(ci).map(|s| s.as_str()).unwrap_or("");
                                    cells.push(val.replace('|', "\\|"));
                                }
                                lines.push(format!("| {} |", cells.join(" | ")));
                                if ri == 0 {
                                    let sep = vec!["---"; cols].join(" | ");
                                    lines.push(format!("| {} |", sep));
                                }
                            }
                            lines.push(String::new());
                        }
                    }
                    _ => {}
                }
            }
            Ok(Event::Eof) => break,
            Err(e) => return Err(format!("XML parse error in .docx: {e}")),
            _ => {}
        }
        buf.clear();
    }

    Ok(DocxDocument {
        path: path.to_string(),
        name: name.to_string(),
        text: lines.join("\n"),
        paragraphs,
        tables,
    })
}

pub fn build_docx_bytes(text: &str) -> Result<Vec<u8>, String> {
    let mut body = String::new();
    let lines: Vec<&str> = text.lines().collect();
    let mut i = 0usize;

    while i < lines.len() {
        let line = lines[i];
        // Detect Markdown table block: starts and ends with '|'
        if line.trim().starts_with('|') && line.trim().ends_with('|') && line.matches('|').count() >= 2 {
            let mut tbl_rows: Vec<Vec<String>> = Vec::new();
            while i < lines.len() {
                let l = lines[i].trim();
                if !(l.starts_with('|') && l.ends_with('|')) {
                    break;
                }
                let inner = &l[1..l.len() - 1];
                let cells: Vec<String> = inner.split('|').map(|c| c.trim().to_string()).collect();
                let is_sep = cells.iter().all(|c| !c.is_empty() && c.chars().all(|ch| ch == '-' || ch == ':' || ch == ' '));
                if !is_sep {
                    tbl_rows.push(cells);
                }
                i += 1;
            }
            if !tbl_rows.is_empty() {
                body.push_str("<w:tbl><w:tblPr><w:tblBorders>");
                for side in ["top", "left", "bottom", "right", "insideH", "insideV"] {
                    body.push_str(&format!(
                        "<w:{side} w:val=\"single\" w:sz=\"4\" w:space=\"0\" w:color=\"CCCCCC\"/>"
                    ));
                }
                body.push_str("</w:tblBorders></w:tblPr>");
                for row in &tbl_rows {
                    body.push_str("<w:tr>");
                    for cell in row {
                        body.push_str("<w:tc><w:p><w:r><w:t xml:space=\"preserve\">");
                        body.push_str(&xml_escape(cell));
                        body.push_str("</w:t></w:r></w:p></w:tc>");
                    }
                    body.push_str("</w:tr>");
                }
                body.push_str("</w:tbl>");
            }
            continue;
        }

        // Detect Markdown heading (# .. ######)
        let trimmed = line.trim_start();
        let hash_count = trimmed.bytes().take_while(|&b| b == b'#').count();
        if (1..=6).contains(&hash_count) && trimmed.as_bytes().get(hash_count) == Some(&b' ') {
            let content = trimmed[hash_count + 1..].trim();
            body.push_str(&format!(
                "<w:p><w:pPr><w:pStyle w:val=\"Heading{hash_count}\"/></w:pPr><w:r><w:t xml:space=\"preserve\">{}</w:t></w:r></w:p>",
                xml_escape(content)
            ));
        } else {
            body.push_str(&format!(
                "<w:p><w:r><w:t xml:space=\"preserve\">{}</w:t></w:r></w:p>",
                xml_escape(line)
            ));
        }
        i += 1;
    }

    let content_types = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>"#;

    let rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"#;

    let doc_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>"#;

    let styles = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>
</w:styles>"#;

    let document_xml = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>{body}<w:sectPr/></w:body>
</w:document>"#
    );

    let mut cursor = Cursor::new(Vec::new());
    {
        let mut zip = ZipWriter::new(&mut cursor);
        let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        for (name, data) in [
            ("[Content_Types].xml", content_types.as_bytes()),
            ("_rels/.rels", rels.as_bytes()),
            ("word/_rels/document.xml.rels", doc_rels.as_bytes()),
            ("word/styles.xml", styles.as_bytes()),
            ("word/document.xml", document_xml.as_bytes()),
        ] {
            zip.start_file(name, opts)
                .map_err(|e| format!("Zip write failed ({name}): {e}"))?;
            zip.write_all(data)
                .map_err(|e| format!("Zip write data failed ({name}): {e}"))?;
        }
        zip.finish().map_err(|e| format!("Zip finish failed: {e}"))?;
    }
    Ok(cursor.into_inner())
}

fn col_letters_to_index(letters: &str) -> usize {
    let mut idx = 0usize;
    for b in letters.bytes() {
        if b.is_ascii_alphabetic() {
            idx = idx * 26 + ((b.to_ascii_uppercase() - b'A') as usize + 1);
        }
    }
    idx.saturating_sub(1)
}

fn index_to_col_letters(mut col: usize) -> String {
    let mut out = Vec::new();
    loop {
        out.push((b'A' + (col % 26) as u8) as char);
        if col < 26 {
            break;
        }
        col = col / 26 - 1;
    }
    out.into_iter().rev().collect()
}

fn parse_cell_ref(r: &str) -> Option<(usize, usize)> {
    let split = r.bytes().position(|b| b.is_ascii_digit())?;
    let col = col_letters_to_index(&r[..split]);
    let row = r[split..].parse::<usize>().ok()?.checked_sub(1)?;
    Some((row, col))
}

fn parse_shared_strings(xml: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(false);
    let mut buf = Vec::new();
    let mut in_si = false;
    let mut in_t = false;
    let mut cur = String::new();
    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(ref e)) => match local_name(e.name().as_ref()) {
                "si" => {
                    in_si = true;
                    cur.clear();
                }
                "t" if in_si => in_t = true,
                _ => {}
            },
            Ok(Event::Text(ref e)) if in_t => {
                cur.push_str(&e.xml_content(Default::default()));
            }
            Ok(Event::GeneralRef(ref e)) if in_t => {
                cur.push_str(&resolve_xml_entity(e.as_ref()));
            }
            Ok(Event::End(ref e)) => match local_name(e.name().as_ref()) {
                "t" => in_t = false,
                "si" if in_si => {
                    in_si = false;
                    out.push(cur.clone());
                }
                _ => {}
            },
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
        buf.clear();
    }
    out
}

fn parse_worksheet(xml: &str, shared: &[String]) -> Vec<Vec<String>> {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(false);
    let mut buf = Vec::new();

    let mut grid: BTreeMap<usize, BTreeMap<usize, String>> = BTreeMap::new();
    let mut cur_row_idx = 0usize;
    let mut next_col_idx = 0usize;
    let mut cell_pos: (usize, usize) = (0, 0);
    let mut cell_type = String::new();
    let mut in_v = false;
    let mut in_t = false;
    let mut val = String::new();

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(ref e)) => match local_name(e.name().as_ref()) {
                "row" => {
                    next_col_idx = 0;
                    let mut explicit_r = None;
                    for a in e.attributes().flatten() {
                        if local_name(a.key.as_ref()) == "r" {
                            if let Ok(n) = a.value.as_ref().parse::<usize>() {
                                explicit_r = n.checked_sub(1);
                            }
                        }
                    }
                    if let Some(r) = explicit_r {
                        cur_row_idx = r;
                    }
                }
                "c" => {
                    cell_type.clear();
                    val.clear();
                    let mut ref_str = String::new();
                    for a in e.attributes().flatten() {
                        match local_name(a.key.as_ref()) {
                            "r" => ref_str = a.value.as_ref().to_string(),
                            "t" => cell_type = a.value.as_ref().to_string(),
                            _ => {}
                        }
                    }
                    if let Some((r, c)) = parse_cell_ref(&ref_str) {
                        cell_pos = (r, c);
                        next_col_idx = c + 1;
                    } else {
                        cell_pos = (cur_row_idx, next_col_idx);
                        next_col_idx += 1;
                    }
                }
                "v" => in_v = true,
                "t" => in_t = true,
                _ => {}
            },
            Ok(Event::Text(ref e)) if in_v || in_t => {
                val.push_str(&e.xml_content(Default::default()));
            }
            Ok(Event::GeneralRef(ref e)) if in_v || in_t => {
                val.push_str(&resolve_xml_entity(e.as_ref()));
            }
            Ok(Event::End(ref e)) => match local_name(e.name().as_ref()) {
                "v" => in_v = false,
                "t" => in_t = false,
                "c" => {
                    let final_val = if cell_type == "s" {
                        val.trim()
                            .parse::<usize>()
                            .ok()
                            .and_then(|i| shared.get(i))
                            .cloned()
                            .unwrap_or_default()
                    } else if cell_type == "b" {
                        if val.trim() == "1" { "TRUE".to_string() } else { "FALSE".to_string() }
                    } else {
                        val.clone()
                    };
                    grid.entry(cell_pos.0).or_default().insert(cell_pos.1, final_val);
                }
                "row" => {
                    cur_row_idx += 1;
                }
                _ => {}
            },
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
        buf.clear();
    }

    let max_row = grid.keys().next_back().copied().unwrap_or(0);
    let max_col = grid
        .values()
        .flat_map(|m| m.keys())
        .max()
        .copied()
        .unwrap_or(0);
    if grid.is_empty() {
        return Vec::new();
    }
    let mut rows = Vec::with_capacity(max_row + 1);
    for r in 0..=max_row {
        let mut row = Vec::with_capacity(max_col + 1);
        for c in 0..=max_col {
            let v = grid
                .get(&r)
                .and_then(|m| m.get(&c))
                .cloned()
                .unwrap_or_default();
            row.push(v);
        }
        rows.push(row);
    }
    rows
}

pub fn parse_xlsx_bytes(bytes: &[u8], path: &str, name: &str) -> Result<XlsxWorkbook, String> {
    let mut archive = ZipArchive::new(Cursor::new(bytes))
        .map_err(|e| format!("Invalid .xlsx archive: {e}"))?;

    let read_entry = |arch: &mut ZipArchive<Cursor<&[u8]>>, entry_name: &str| -> Option<String> {
        let mut f = arch.by_name(entry_name).ok()?;
        let mut s = String::new();
        f.read_to_string(&mut s).ok()?;
        Some(s)
    };

    let shared = read_entry(&mut archive, "xl/sharedStrings.xml")
        .map(|s| parse_shared_strings(&s))
        .unwrap_or_default();

    // Parse workbook.xml for sheet names & relationship IDs
    let mut sheet_defs: Vec<(String, String)> = Vec::new();
    if let Some(wb_xml) = read_entry(&mut archive, "xl/workbook.xml") {
        let mut reader = Reader::from_str(&wb_xml);
        let mut buf = Vec::new();
        loop {
            match reader.read_event_into(&mut buf) {
                Ok(Event::Empty(ref e)) | Ok(Event::Start(ref e))
                    if local_name(e.name().as_ref()) == "sheet" =>
                {
                    let mut sname = String::new();
                    let mut rid = String::new();
                    for a in e.attributes().flatten() {
                        match local_name(a.key.as_ref()) {
                            "name" => sname = a.value.as_ref().to_string(),
                            "id" => rid = a.value.as_ref().to_string(),
                            _ => {}
                        }
                    }
                    if !sname.is_empty() {
                        sheet_defs.push((sname, rid));
                    }
                }
                Ok(Event::Eof) | Err(_) => break,
                _ => {}
            }
            buf.clear();
        }
    }

    // Map rId -> target path
    let mut rid_map: BTreeMap<String, String> = BTreeMap::new();
    if let Some(rels_xml) = read_entry(&mut archive, "xl/_rels/workbook.xml.rels") {
        let mut reader = Reader::from_str(&rels_xml);
        let mut buf = Vec::new();
        loop {
            match reader.read_event_into(&mut buf) {
                Ok(Event::Empty(ref e)) | Ok(Event::Start(ref e))
                    if local_name(e.name().as_ref()) == "Relationship" =>
                {
                    let mut id = String::new();
                    let mut target = String::new();
                    for a in e.attributes().flatten() {
                        match local_name(a.key.as_ref()) {
                            "Id" => id = a.value.as_ref().to_string(),
                            "Target" => target = a.value.as_ref().to_string(),
                            _ => {}
                        }
                    }
                    if !id.is_empty() && !target.is_empty() {
                        rid_map.insert(id, target);
                    }
                }
                Ok(Event::Eof) | Err(_) => break,
                _ => {}
            }
            buf.clear();
        }
    }

    let mut sheets = Vec::new();
    for (idx, (sname, rid)) in sheet_defs.iter().enumerate() {
        let target = rid_map
            .get(rid)
            .cloned()
            .unwrap_or_else(|| format!("worksheets/sheet{}.xml", idx + 1));
        let full_target = if target.starts_with('/') {
            target.trim_start_matches('/').to_string()
        } else if target.starts_with("xl/") {
            target
        } else {
            format!("xl/{target}")
        };
        if let Some(ws_xml) = read_entry(&mut archive, &full_target) {
            let rows = parse_worksheet(&ws_xml, &shared);
            let csv = rows_to_csv(&rows);
            sheets.push(XlsxSheet {
                name: sname.clone(),
                rows,
                csv,
            });
        }
    }

    // Fallback if workbook.xml didn't list sheets
    if sheets.is_empty() {
        if let Some(ws_xml) = read_entry(&mut archive, "xl/worksheets/sheet1.xml") {
            let rows = parse_worksheet(&ws_xml, &shared);
            let csv = rows_to_csv(&rows);
            sheets.push(XlsxSheet {
                name: "Sheet1".to_string(),
                rows,
                csv,
            });
        }
    }

    Ok(XlsxWorkbook {
        path: path.to_string(),
        name: name.to_string(),
        sheets,
    })
}

pub fn build_xlsx_bytes(sheets: &[XlsxSheetInput]) -> Result<Vec<u8>, String> {
    let effective: Vec<XlsxSheetInput> = if sheets.is_empty() {
        vec![XlsxSheetInput {
            name: "Sheet1".to_string(),
            rows: vec![],
        }]
    } else {
        sheets.to_vec()
    };

    let mut shared_strings: Vec<String> = Vec::new();
    let mut shared_idx: BTreeMap<String, usize> = BTreeMap::new();
    let mut intern = |s: &str| -> usize {
        if let Some(&i) = shared_idx.get(s) {
            i
        } else {
            let i = shared_strings.len();
            shared_strings.push(s.to_string());
            shared_idx.insert(s.to_string(), i);
            i
        }
    };

    let mut sheet_xmls: Vec<String> = Vec::with_capacity(effective.len());
    for sheet in &effective {
        let mut sd = String::new();
        for (ri, row) in sheet.rows.iter().enumerate() {
            sd.push_str(&format!("<row r=\"{}\">", ri + 1));
            for (ci, cell) in row.iter().enumerate() {
                let cref = format!("{}{}", index_to_col_letters(ci), ri + 1);
                if cell.is_empty() {
                    continue;
                }
                if cell.trim().parse::<f64>().is_ok()
                    && !cell.starts_with('0')
                    || cell == "0"
                {
                    sd.push_str(&format!("<c r=\"{cref}\"><v>{}</v></c>", cell.trim()));
                } else {
                    let si = intern(cell);
                    sd.push_str(&format!("<c r=\"{cref}\" t=\"s\"><v>{si}</v></c>"));
                }
            }
            sd.push_str("</row>");
        }
        sheet_xmls.push(format!(
            r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>{sd}</sheetData></worksheet>"#
        ));
    }

    let mut ct_overrides = String::new();
    let mut wb_sheets = String::new();
    let mut wb_rels = String::new();
    for (idx, sheet) in effective.iter().enumerate() {
        let n = idx + 1;
        ct_overrides.push_str(&format!(
            r#"  <Override PartName="/xl/worksheets/sheet{n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>"#
        ));
        let clean_name = xml_escape(if sheet.name.is_empty() { "Sheet" } else { &sheet.name });
        wb_sheets.push_str(&format!(
            r#"    <sheet name="{clean_name}" sheetId="{n}" r:id="rId{n}"/>"#
        ));
        wb_rels.push_str(&format!(
            r#"  <Relationship Id="rId{n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{n}.xml"/>"#
        ));
    }
    let ss_rid = effective.len() + 1;
    wb_rels.push_str(&format!(
        r#"  <Relationship Id="rId{ss_rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>"#
    ));

    let content_types = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
{ct_overrides}
</Types>"#
    );

    let root_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>"#;

    let workbook_xml = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
{wb_sheets}
  </sheets>
</workbook>"#
    );

    let wb_rels_xml = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
{wb_rels}
</Relationships>"#
    );

    let mut ss_items = String::new();
    for s in &shared_strings {
        ss_items.push_str(&format!("<si><t xml:space=\"preserve\">{}</t></si>", xml_escape(s)));
    }
    let shared_xml = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="{}" uniqueCount="{}">{ss_items}</sst>"#,
        shared_strings.len(),
        shared_strings.len()
    );

    let mut cursor = Cursor::new(Vec::new());
    {
        let mut zip = ZipWriter::new(&mut cursor);
        let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        for (name, data) in [
            ("[Content_Types].xml", content_types.as_bytes()),
            ("_rels/.rels", root_rels.as_bytes()),
            ("xl/workbook.xml", workbook_xml.as_bytes()),
            ("xl/_rels/workbook.xml.rels", wb_rels_xml.as_bytes()),
            ("xl/sharedStrings.xml", shared_xml.as_bytes()),
        ] {
            zip.start_file(name, opts)
                .map_err(|e| format!("Zip write failed ({name}): {e}"))?;
            zip.write_all(data)
                .map_err(|e| format!("Zip write data failed ({name}): {e}"))?;
        }
        for (idx, xml) in sheet_xmls.iter().enumerate() {
            let sname = format!("xl/worksheets/sheet{}.xml", idx + 1);
            zip.start_file(&sname, opts)
                .map_err(|e| format!("Zip write failed ({sname}): {e}"))?;
            zip.write_all(xml.as_bytes())
                .map_err(|e| format!("Zip write data failed ({sname}): {e}"))?;
        }
        zip.finish().map_err(|e| format!("Zip finish failed: {e}"))?;
    }
    Ok(cursor.into_inner())
}


#[derive(Deserialize)]
struct HelperReq {
    action: String,
    #[serde(default)]
    payload: serde_json::Value,
    #[serde(default)]
    app_dir: String,
}

#[derive(Serialize)]
struct HelperResp {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    data: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

fn read_req() -> Result<HelperReq, String> {
    let mut buf = String::new();
    std::io::stdin().read_to_string(&mut buf).map_err(|e| format!("stdin read error: {e}"))?;
    serde_json::from_str(&buf).map_err(|e| format!("invalid json request: {e}"))
}

fn write_resp(res: Result<serde_json::Value, String>) {
    let out = match res {
        Ok(data) => HelperResp { ok: true, data: Some(data), error: None },
        Err(error) => HelperResp { ok: false, data: None, error: Some(error) },
    };
    if let Ok(s) = serde_json::to_string(&out) {
        println!("{s}");
    }
}


fn dispatch(req: HelperReq) -> Result<serde_json::Value, String> {
    let _ = &req.app_dir;
    match req.action.as_str() {
        "open_docx" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let bytes = std::fs::read(path).map_err(|e| format!("Cannot read {path}: {e}"))?;
            let name = Path::new(path).file_name().and_then(|n| n.to_str()).unwrap_or(path).to_string();
            let doc = parse_docx_bytes(&bytes, path, &name)?;
            serde_json::to_value(doc).map_err(|e| e.to_string())
        }
        "save_docx" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let text = req.payload.get("text").and_then(|v| v.as_str()).ok_or("Missing text")?;
            let bytes = build_docx_bytes(text)?;
            std::fs::write(path, &bytes).map_err(|e| format!("Cannot write {path}: {e}"))?;
            Ok(serde_json::json!({ "bytes": bytes.len() }))
        }
        "open_xlsx" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let bytes = std::fs::read(path).map_err(|e| format!("Cannot read {path}: {e}"))?;
            let name = Path::new(path).file_name().and_then(|n| n.to_str()).unwrap_or(path).to_string();
            let wb = parse_xlsx_bytes(&bytes, path, &name)?;
            serde_json::to_value(wb).map_err(|e| e.to_string())
        }
        "save_xlsx" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let sheets: Vec<XlsxSheetInput> = serde_json::from_value(
                req.payload.get("sheets").cloned().unwrap_or(serde_json::json!([]))
            ).map_err(|e| format!("Invalid sheets: {e}"))?;
            let bytes = build_xlsx_bytes(&sheets)?;
            std::fs::write(path, &bytes).map_err(|e| format!("Cannot write {path}: {e}"))?;
            Ok(serde_json::json!({ "bytes": bytes.len() }))
        }
        other => Err(format!("Unknown office action: {other}")),
    }
}

fn main() {
    let res = read_req().and_then(dispatch);
    write_resp(res);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn docx_roundtrip_headings_paragraphs_and_table() {
        let md = "# HexPad v2.3.0 Report\n\nHello Word & <XML>!\n\n| Name | Role |\n| --- | --- |\n| Alice | Editor |\n| Bob | Reviewer |";
        let bytes = build_docx_bytes(md).expect("build_docx_bytes");
        assert!(bytes.len() > 200);
        let parsed = parse_docx_bytes(&bytes, "test.docx", "test.docx").expect("parse_docx_bytes");
        assert_eq!(parsed.tables, 1);
        assert!(parsed.paragraphs >= 2);
        assert!(parsed.text.contains("# HexPad v2.3.0 Report"));
        assert!(parsed.text.contains("| Alice | Editor |"));
    }

    #[test]
    fn xlsx_roundtrip_multiple_sheets_and_types() {
        let sheets = vec![
            XlsxSheetInput {
                name: "Inventory".to_string(),
                rows: vec![
                    vec!["Item".to_string(), "Qty".to_string(), "Price".to_string()],
                    vec!["HexPad Pro".to_string(), "12".to_string(), "49.5".to_string()],
                ],
            },
            XlsxSheetInput {
                name: "Notes".to_string(),
                rows: vec![vec!["Version".to_string(), "2.3.0".to_string()]],
            },
        ];
        let bytes = build_xlsx_bytes(&sheets).expect("build_xlsx_bytes");
        let wb = parse_xlsx_bytes(&bytes, "test.xlsx", "test.xlsx").expect("parse_xlsx_bytes");
        assert_eq!(wb.sheets.len(), 2);
        assert_eq!(wb.sheets[0].name, "Inventory");
        assert_eq!(wb.sheets[1].rows[0][1], "2.3.0");
    }
}
