use quick_xml::events::Event;
use quick_xml::Reader;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{Cursor, Read, Write};
use std::path::Path;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

/* ============================================================================
 * HexPad Official Native Helper: Office Studio v2.4.0
 * Full OOXML Roundtrip for Word (.docx) & Excel (.xlsx) — Pure Rust
 * ============================================================================ */

fn xml_escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            _ => out.push(c),
        }
    }
    out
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

fn index_to_col_letters(mut idx: usize) -> String {
    let mut chars = Vec::new();
    loop {
        chars.push((b'A' + (idx % 26) as u8) as char);
        if idx < 26 {
            break;
        }
        idx = idx / 26 - 1;
    }
    chars.into_iter().rev().collect()
}

fn parse_cell_ref(r: &str) -> Option<(usize, usize)> {
    let mut split = 0;
    for (i, b) in r.bytes().enumerate() {
        if b.is_ascii_digit() {
            split = i;
            break;
        }
    }
    if split == 0 {
        return None;
    }
    let col = col_letters_to_index(&r[..split]);
    let row = r[split..].parse::<usize>().ok()?.saturating_sub(1);
    Some((row, col))
}

/* ============================================================================
 * 1. EXCEL (.xlsx) — Structured Multi-Sheet Reader & Formula-Preserving Writer
 * ============================================================================ */

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct XlsxSheet {
    pub name: String,
    pub rows: Vec<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cached: Option<Vec<Vec<String>>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub styles: Option<serde_json::Value>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct XlsxWorkbook {
    pub path: String,
    pub name: String,
    pub sheets: Vec<XlsxSheet>,
}

fn read_zip_string<R: Read + std::io::Seek>(zip: &mut ZipArchive<R>, entry: &str) -> Option<String> {
    if let Ok(mut f) = zip.by_name(entry) {
        let mut s = String::new();
        f.read_to_string(&mut s).ok()?;
        return Some(s);
    }
    let want = entry.to_ascii_lowercase();
    for i in 0..zip.len() {
        if let Ok(mut f) = zip.by_index(i) {
            if f.name().map(|nm| nm.replace('\\', "/").to_ascii_lowercase() == want).unwrap_or(false) {
                let mut s = String::new();
                f.read_to_string(&mut s).ok()?;
                return Some(s);
            }
        }
    }
    None
}


fn decode_xml_ref(e: &quick_xml::events::BytesRef<'_>) -> String {
    let raw: &str = e.as_ref();
    match raw {
        "lt" => "<".to_string(),
        "gt" => ">".to_string(),
        "amp" => "&".to_string(),
        "quot" => "\"".to_string(),
        "apos" => "'".to_string(),
        s if s.starts_with("#x") || s.starts_with("#X") => {
            u32::from_str_radix(&s[2..], 16).ok().and_then(char::from_u32).map(|c| c.to_string()).unwrap_or_default()
        }
        s if s.starts_with('#') => {
            s[1..].parse::<u32>().ok().and_then(char::from_u32).map(|c| c.to_string()).unwrap_or_default()
        }
        _ => format!("&{raw};"),
    }
}

fn parse_shared_strings(xml: &str) -> Vec<String> {
    let mut reader = Reader::from_str(xml);
    let mut out = Vec::new();
    let mut in_si = false;
    let mut in_rph = false;
    let mut in_t = false;
    let mut cur = String::new();
    let mut buf = Vec::new();
    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => {
                let name = e.local_name();
                if name.as_ref() == "si" {
                    in_si = true;
                    in_rph = false;
                    cur.clear();
                } else if in_si && name.as_ref() == "rPh" {
                    in_rph = true;
                } else if in_si && !in_rph && name.as_ref() == "t" {
                    in_t = true;
                }
            }
            Ok(Event::Text(e)) if in_si && !in_rph && in_t => {
                let t = e.xml_content(Default::default());
                cur.push_str(&t);
            }
            Ok(Event::GeneralRef(e)) if in_si && !in_rph && in_t => {
                cur.push_str(&decode_xml_ref(&e));
            }
            Ok(Event::End(e)) => {
                let name = e.local_name();
                if name.as_ref() == "t" {
                    in_t = false;
                } else if name.as_ref() == "rPh" {
                    in_rph = false;
                } else if name.as_ref() == "si" {
                    out.push(cur.clone());
                    in_si = false;
                    in_rph = false;
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
        buf.clear();
    }
    out
}

fn parse_workbook_rels(xml: &str) -> HashMap<String, String> {
    let mut reader = Reader::from_str(xml);
    let mut map = HashMap::new();
    let mut buf = Vec::new();
    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Empty(e)) | Ok(Event::Start(e)) if e.local_name().as_ref() == "Relationship" => {
                let mut id = String::new();
                let mut target = String::new();
                for a in e.attributes().flatten() {
                    let k = a.key.local_name();
                    let v = a.value.as_ref().to_string();
                    if k.as_ref() == "Id" { id = v; }
                    else if k.as_ref() == "Target" { target = v; }
                }
                if !id.is_empty() && !target.is_empty() {
                    let mut norm = target.replace('\\', "/");
                    while norm.starts_with("../") { norm = norm[3..].to_string(); }
                    let norm = norm.trim_start_matches('/').to_string();
                    let full = if norm.starts_with("xl/") { norm } else { format!("xl/{norm}") };
                    map.insert(id, full);
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
        buf.clear();
    }
    map
}

fn parse_workbook_sheets(xml: &str, rels: &HashMap<String, String>) -> Vec<(String, String)> {
    let mut reader = Reader::from_str(xml);
    let mut sheets = Vec::new();
    let mut buf = Vec::new();
    let mut idx = 1usize;
    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Empty(e)) | Ok(Event::Start(e)) if e.local_name().as_ref() == "sheet" => {
                let mut name = format!("Sheet{idx}");
                let mut rid = String::new();
                for a in e.attributes().flatten() {
                    let k = a.key.local_name();
                    let v = a.value.as_ref().to_string();
                    if k.as_ref() == "name" { name = v; }
                    else if k.as_ref() == "id" { rid = v; }
                }
                let path = rels
                    .get(&rid)
                    .cloned()
                    .unwrap_or_else(|| format!("xl/worksheets/sheet{idx}.xml"));
                sheets.push((name, path));
                idx += 1;
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
        buf.clear();
    }
    sheets
}

fn parse_worksheet(xml: &str, shared: &[String]) -> Vec<Vec<String>> {
    let mut reader = Reader::from_str(xml);
    let mut grid: HashMap<(usize, usize), String> = HashMap::new();
    let mut max_row = 0usize;
    let mut max_col = 0usize;
    let mut cur_row = 0usize;
    let mut cur_col = 0usize;
    let mut cell_type = String::new();
    let mut in_v = false;
    let mut in_f = false;
    let mut in_t = false;
    let mut val_buf = String::new();
    let mut formula_buf = String::new();
    let mut buf = Vec::new();

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => {
                let ln = e.local_name();
                match ln.as_ref() {
                    "row" => {
                        for a in e.attributes().flatten() {
                            if a.key.local_name().as_ref() == "r" {
                                if let Ok(rn) = a.value.as_ref().parse::<usize>() {
                                    cur_row = rn.saturating_sub(1);
                                }
                            }
                        }
                        cur_col = 0;
                    }
                    "c" => {
                        cell_type.clear();
                        val_buf.clear();
                        formula_buf.clear();
                        for a in e.attributes().flatten() {
                            let k = a.key.local_name();
                            let v = a.value.as_ref().to_string();
                            if k.as_ref() == "r" {
                                if let Some((r, c)) = parse_cell_ref(&v) {
                                    cur_row = r;
                                    cur_col = c;
                                }
                            } else if k.as_ref() == "t" {
                                cell_type = v;
                            }
                        }
                    }
                    "v" => { in_v = true; val_buf.clear(); }
                    "f" => { in_f = true; formula_buf.clear(); }
                    "t" => { in_t = true; }
                    _ => {}
                }
            }
            Ok(Event::Text(e)) => {
                let t = e.xml_content(Default::default()); {
                    if in_f { formula_buf.push_str(&t); }
                    else if in_v || in_t { val_buf.push_str(&t); }
                }
            }
            Ok(Event::GeneralRef(e)) => {
                let t = decode_xml_ref(&e);
                if in_f { formula_buf.push_str(&t); }
                else if in_v || in_t { val_buf.push_str(&t); }
            }
            Ok(Event::End(e)) => {
                let ln = e.local_name();
                match ln.as_ref() {
                    "v" => in_v = false,
                    "f" => in_f = false,
                    "t" => in_t = false,
                    "c" => {
                        let resolved = if !formula_buf.is_empty() {
                            if formula_buf.starts_with('=') { formula_buf.clone() } else { format!("={formula_buf}") }
                        } else if cell_type == "s" {
                            val_buf.trim().parse::<usize>().ok().and_then(|i| shared.get(i)).cloned().unwrap_or_default()
                        } else if cell_type == "b" {
                            if val_buf.trim() == "1" { "TRUE".to_string() } else { "FALSE".to_string() }
                        } else {
                            val_buf.clone()
                        };
                        if !resolved.is_empty() {
                            max_row = max_row.max(cur_row);
                            max_col = max_col.max(cur_col);
                            grid.insert((cur_row, cur_col), resolved);
                        }
                        cur_col += 1;
                    }
                    "row" => cur_row += 1,
                    _ => {}
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
        buf.clear();
    }

    if grid.is_empty() {
        return vec![vec![String::new(); 6]; 10];
    }
    let nrows = (max_row + 1).max(10);
    let ncols = (max_col + 1).max(6);
    let mut rows = vec![vec![String::new(); ncols]; nrows];
    for ((r, c), v) in grid {
        if r < nrows && c < ncols {
            rows[r][c] = v;
        }
    }
    rows
}

pub fn read_xlsx_bytes(bytes: &[u8], path: &str, name: &str) -> Result<XlsxWorkbook, String> {
    let mut zip = ZipArchive::new(Cursor::new(bytes))
        .map_err(|e| format!("Invalid .xlsx archive: {e}"))?;
    let shared = read_zip_string(&mut zip, "xl/sharedStrings.xml")
        .map(|s| parse_shared_strings(&s))
        .unwrap_or_default();
    let rels = read_zip_string(&mut zip, "xl/_rels/workbook.xml.rels")
        .map(|s| parse_workbook_rels(&s))
        .unwrap_or_default();
    let wb_xml = read_zip_string(&mut zip, "xl/workbook.xml")
        .ok_or("Missing xl/workbook.xml in .xlsx")?;
    let sheet_defs = parse_workbook_sheets(&wb_xml, &rels);
    let mut sheets = Vec::new();
    for (sname, spath) in sheet_defs {
        let rows = read_zip_string(&mut zip, &spath)
            .map(|s| parse_worksheet(&s, &shared))
            .unwrap_or_else(|| vec![vec![String::new(); 6]; 10]);
        sheets.push(XlsxSheet { name: sname, rows, cached: None, styles: None });
    }
    if sheets.is_empty() {
        sheets.push(XlsxSheet { name: "Sheet1".to_string(), rows: vec![vec![String::new(); 6]; 10], cached: None, styles: None });
    }
    Ok(XlsxWorkbook { path: path.to_string(), name: name.to_string(), sheets })
}

pub fn write_xlsx_bytes(sheets: &[XlsxSheet]) -> Result<Vec<u8>, String> {
    let sheets: Vec<XlsxSheet> = if sheets.is_empty() {
        vec![XlsxSheet { name: "Sheet1".to_string(), rows: vec![vec![String::new()]], cached: None, styles: None }]
    } else {
        sheets.to_vec()
    };

    let mut shared: Vec<String> = Vec::new();
    let mut shared_map: HashMap<String, usize> = HashMap::new();
    let mut intern = |s: &str| -> usize {
        if let Some(&idx) = shared_map.get(s) {
            return idx;
        }
        let idx = shared.len();
        shared.push(s.to_string());
        shared_map.insert(s.to_string(), idx);
        idx
    };

    let mut sheet_xmls: Vec<String> = Vec::with_capacity(sheets.len());
    for sheet in &sheets {
        let mut x = String::from(
            r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>"#,
        );
        for (ri, row) in sheet.rows.iter().enumerate() {
            let has_any = row.iter().any(|c| !c.is_empty());
            if !has_any {
                continue;
            }
            x.push_str(&format!(r#"<row r="{}">"#, ri + 1));
            for (ci, cell) in row.iter().enumerate() {
                if cell.is_empty() {
                    continue;
                }
                let cref = format!("{}{}", index_to_col_letters(ci), ri + 1);
                let is_bold = sheet
                    .styles
                    .as_ref()
                    .and_then(|m| m.get(&format!("{ri}:{ci}")))
                    .and_then(|st| st.get("bold"))
                    .and_then(|b| b.as_bool())
                    .unwrap_or(false);
                let style_attr = if is_bold { r#" s="1""# } else { "" };

                if let Some(formula) = cell.strip_prefix('=') {
                    let cached_val = sheet
                        .cached
                        .as_ref()
                        .and_then(|cr| cr.get(ri))
                        .and_then(|r| r.get(ci))
                        .map(|s| s.as_str())
                        .unwrap_or("");
                    if !cached_val.is_empty() && cached_val.parse::<f64>().is_ok() {
                        x.push_str(&format!(
                            r#"<c r="{cref}"{style_attr}><f>{}</f><v>{}</v></c>"#,
                            xml_escape(formula),
                            xml_escape(cached_val)
                        ));
                    } else if !cached_val.is_empty() {
                        x.push_str(&format!(
                            r#"<c r="{cref}" t="str"{style_attr}><f>{}</f><v>{}</v></c>"#,
                            xml_escape(formula),
                            xml_escape(cached_val)
                        ));
                    } else {
                        x.push_str(&format!(r#"<c r="{cref}"{style_attr}><f>{}</f></c>"#, xml_escape(formula)));
                    }
                } else if cell.eq_ignore_ascii_case("TRUE") || cell.eq_ignore_ascii_case("FALSE") {
                    let b = if cell.eq_ignore_ascii_case("TRUE") { "1" } else { "0" };
                    x.push_str(&format!(r#"<c r="{cref}" t="b"{style_attr}><v>{b}</v></c>"#));
                } else if {
                    let t = cell.trim();
                    t.parse::<f64>().is_ok() && (!t.starts_with('0') || t == "0" || t.starts_with("0."))
                } {
                    x.push_str(&format!(r#"<c r="{cref}"{style_attr}><v>{}</v></c>"#, xml_escape(cell.trim())));
                } else {
                    let si = intern(cell);
                    x.push_str(&format!(r#"<c r="{cref}" t="s"{style_attr}><v>{si}</v></c>"#));
                }
            }
            x.push_str("</row>");
        }
        x.push_str("</sheetData></worksheet>");
        sheet_xmls.push(x);
    }

    let mut content_types = String::from(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>"#,
    );
    let mut wb_rels = String::from(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdStrings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>"#,
    );
    let mut wb_xml = String::from(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>"#,
    );
    for (i, s) in sheets.iter().enumerate() {
        let n = i + 1;
        content_types.push_str(&format!(r#"<Override PartName="/xl/worksheets/sheet{n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>"#));
        wb_rels.push_str(&format!(r#"<Relationship Id="rId{n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{n}.xml"/>"#));
        wb_xml.push_str(&format!(r#"<sheet name="{}" sheetId="{n}" r:id="rId{n}"/>"#, xml_escape(&s.name)));
    }
    content_types.push_str("</Types>");
    wb_rels.push_str("</Relationships>");
    wb_xml.push_str("</sheets></workbook>");

    let mut ss_xml = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="{}" uniqueCount="{}">"#,
        shared.len(),
        shared.len()
    );
    for s in &shared {
        ss_xml.push_str(&format!(r#"<si><t xml:space="preserve">{}</t></si>"#, xml_escape(s)));
    }
    ss_xml.push_str("</sst>");

    let styles_xml = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>"#;
    let root_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>"#;

    let mut buf = Cursor::new(Vec::new());
    {
        let mut zw = ZipWriter::new(&mut buf);
        let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        for (name, data) in [
            ("[Content_Types].xml", content_types.as_bytes()),
            ("_rels/.rels", root_rels.as_bytes()),
            ("xl/_rels/workbook.xml.rels", wb_rels.as_bytes()),
            ("xl/workbook.xml", wb_xml.as_bytes()),
            ("xl/styles.xml", styles_xml.as_bytes()),
            ("xl/sharedStrings.xml", ss_xml.as_bytes()),
        ] {
            zw.start_file(name, opts).map_err(|e| e.to_string())?;
            zw.write_all(data).map_err(|e| e.to_string())?;
        }
        for (i, sx) in sheet_xmls.iter().enumerate() {
            zw.start_file(format!("xl/worksheets/sheet{}.xml", i + 1), opts).map_err(|e| e.to_string())?;
            zw.write_all(sx.as_bytes()).map_err(|e| e.to_string())?;
        }
        zw.finish().map_err(|e| e.to_string())?;
    }
    Ok(buf.into_inner())
}

/* ============================================================================
 * 2. WORD (.docx) — Rich Structured OOXML Reader & Writer
 * ============================================================================ */

#[derive(Serialize, Deserialize, Debug, Clone, Default)]
pub struct DocxRun {
    pub text: String,
    #[serde(default)]
    pub bold: bool,
    #[serde(default)]
    pub italic: bool,
    #[serde(default)]
    pub underline: bool,
    #[serde(default)]
    pub strike: bool,
}

#[derive(Serialize, Deserialize, Debug, Clone, Default)]
pub struct DocxBlock {
    pub kind: String, // "paragraph" | "heading1" | "heading2" | "heading3" | "bullet" | "numbered" | "table"
    #[serde(default)]
    pub align: String, // "left" | "center" | "right"
    #[serde(default)]
    pub runs: Vec<DocxRun>,
    #[serde(default)]
    pub rows: Vec<Vec<String>>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct DocxDocument {
    pub path: String,
    pub name: String,
    pub blocks: Vec<DocxBlock>,
    pub text: String,
    pub paragraphs: usize,
    pub tables: usize,
}

pub fn read_docx_bytes(bytes: &[u8], path: &str, name: &str) -> Result<DocxDocument, String> {
    let mut zip = ZipArchive::new(Cursor::new(bytes))
        .map_err(|e| format!("Invalid .docx archive: {e}"))?;
    let xml = read_zip_string(&mut zip, "word/document.xml")
        .ok_or("Missing word/document.xml in .docx")?;

    let mut reader = Reader::from_str(&xml);
    let mut blocks: Vec<DocxBlock> = Vec::new();
    let mut plain_lines: Vec<String> = Vec::new();
    let mut paragraphs = 0usize;
    let mut tables = 0usize;

    let mut in_tbl = false;
    let mut cur_table_rows: Vec<Vec<String>> = Vec::new();
    let mut cur_tr: Vec<String> = Vec::new();
    let mut cur_tc = String::new();

    let mut in_p = false;
    let mut cur_kind = String::from("paragraph");
    let mut cur_align = String::from("left");
    let mut cur_runs: Vec<DocxRun> = Vec::new();

    let mut in_r = false;
    let mut r_bold = false;
    let mut r_italic = false;
    let mut r_underline = false;
    let mut r_strike = false;
    let mut r_text = String::new();
    let mut in_t = false;

    let mut buf = Vec::new();
    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => {
                let ln = e.local_name();
                match ln.as_ref() {
                    "tbl" => {
                        in_tbl = true;
                        tables += 1;
                        cur_table_rows.clear();
                    }
                    "tr" if in_tbl => cur_tr.clear(),
                    "tc" if in_tbl => cur_tc.clear(),
                    "p" if !in_tbl => {
                        in_p = true;
                        paragraphs += 1;
                        cur_kind = "paragraph".to_string();
                        cur_align = "left".to_string();
                        cur_runs.clear();
                    }
                    "pStyle" if in_p => {
                        for a in e.attributes().flatten() {
                            if a.key.local_name().as_ref() == "val" {
                                let v = a.value.as_ref().to_lowercase();
                                if v.contains("heading1") || v == "1" { cur_kind = "heading1".into(); }
                                else if v.contains("heading2") || v == "2" { cur_kind = "heading2".into(); }
                                else if v.contains("heading3") || v == "3" { cur_kind = "heading3".into(); }
                                else if v.contains("listbullet") { cur_kind = "bullet".into(); }
                                else if v.contains("listnumber") { cur_kind = "numbered".into(); }
                            }
                        }
                    }
                    "numPr" if in_p => {
                        if cur_kind == "paragraph" { cur_kind = "bullet".into(); }
                    }
                    "jc" if in_p => {
                        for a in e.attributes().flatten() {
                            if a.key.local_name().as_ref() == "val" {
                                let v = a.value.as_ref().to_lowercase();
                                if v == "center" || v == "right" || v == "left" {
                                    cur_align = v;
                                }
                            }
                        }
                    }
                    "r" if in_p => {
                        in_r = true;
                        r_bold = false; r_italic = false; r_underline = false; r_strike = false;
                        r_text.clear();
                    }
                    "b" if in_r => r_bold = true,
                    "i" if in_r => r_italic = true,
                    "u" if in_r => r_underline = true,
                    "strike" if in_r => r_strike = true,
                    "t" => in_t = true,
                    _ => {}
                }
            }
            Ok(Event::Empty(e)) => {
                let ln = e.local_name();
                match ln.as_ref() {
                    "pStyle" if in_p => {
                        for a in e.attributes().flatten() {
                            if a.key.local_name().as_ref() == "val" {
                                let v = a.value.as_ref().to_lowercase();
                                if v.contains("heading1") || v == "1" { cur_kind = "heading1".into(); }
                                else if v.contains("heading2") || v == "2" { cur_kind = "heading2".into(); }
                                else if v.contains("heading3") || v == "3" { cur_kind = "heading3".into(); }
                                else if v.contains("listbullet") { cur_kind = "bullet".into(); }
                                else if v.contains("listnumber") { cur_kind = "numbered".into(); }
                            }
                        }
                    }
                    "jc" if in_p => {
                        for a in e.attributes().flatten() {
                            if a.key.local_name().as_ref() == "val" {
                                let v = a.value.as_ref().to_lowercase();
                                if v == "center" || v == "right" || v == "left" { cur_align = v; }
                            }
                        }
                    }
                    "b" if in_r => r_bold = true,
                    "i" if in_r => r_italic = true,
                    "u" if in_r => r_underline = true,
                    "strike" if in_r => r_strike = true,
                    "tab" => {
                        if in_tbl { cur_tc.push('\t'); }
                        else if in_r { r_text.push('\t'); }
                    }
                    "br" => {
                        if in_tbl { cur_tc.push(' '); }
                        else if in_r { r_text.push('\n'); }
                    }
                    _ => {}
                }
            }
            Ok(Event::Text(e)) if in_t => {
                let t = e.xml_content(Default::default()); {
                    if in_tbl { cur_tc.push_str(&t); }
                    else if in_r { r_text.push_str(&t); }
                }
            }
            Ok(Event::End(e)) => {
                let ln = e.local_name();
                match ln.as_ref() {
                    "t" => in_t = false,
                    "r" if in_r => {
                        if !r_text.is_empty() {
                            cur_runs.push(DocxRun {
                                text: r_text.clone(),
                                bold: r_bold,
                                italic: r_italic,
                                underline: r_underline,
                                strike: r_strike,
                            });
                        }
                        in_r = false;
                    }
                    "p" if in_p && !in_tbl => {
                        let line_txt: String = cur_runs.iter().map(|r| r.text.as_str()).collect();
                        plain_lines.push(line_txt);
                        blocks.push(DocxBlock {
                            kind: cur_kind.clone(),
                            align: cur_align.clone(),
                            runs: cur_runs.clone(),
                            rows: Vec::new(),
                        });
                        in_p = false;
                    }
                    "tc" if in_tbl => {
                        cur_tr.push(cur_tc.trim().to_string());
                        cur_tc.clear();
                    }
                    "tr" if in_tbl => {
                        plain_lines.push(cur_tr.join(" | "));
                        cur_table_rows.push(cur_tr.clone());
                        cur_tr.clear();
                    }
                    "tbl" if in_tbl => {
                        blocks.push(DocxBlock {
                            kind: "table".to_string(),
                            align: "left".to_string(),
                            runs: Vec::new(),
                            rows: cur_table_rows.clone(),
                        });
                        in_tbl = false;
                    }
                    _ => {}
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
        buf.clear();
    }

    Ok(DocxDocument {
        path: path.to_string(),
        name: name.to_string(),
        blocks,
        text: plain_lines.join("\n"),
        paragraphs,
        tables,
    })
}

pub fn write_docx_blocks(blocks: &[DocxBlock]) -> Result<Vec<u8>, String> {
    let mut body = String::new();
    for blk in blocks {
        if blk.kind == "table" {
            body.push_str(r#"<w:tbl><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:color="999999"/><w:left w:val="single" w:sz="4" w:color="999999"/><w:bottom w:val="single" w:sz="4" w:color="999999"/><w:right w:val="single" w:sz="4" w:color="999999"/><w:insideH w:val="single" w:sz="4" w:color="CCCCCC"/><w:insideV w:val="single" w:sz="4" w:color="CCCCCC"/></w:tblBorders></w:tblPr>"#);
            for row in &blk.rows {
                body.push_str("<w:tr>");
                for cell in row {
                    body.push_str(&format!(
                        r#"<w:tc><w:p><w:r><w:t xml:space="preserve">{}</w:t></w:r></w:p></w:tc>"#,
                        xml_escape(cell)
                    ));
                }
                body.push_str("</w:tr>");
            }
            body.push_str("</w:tbl>");
            continue;
        }

        body.push_str("<w:p><w:pPr>");
        match blk.kind.as_str() {
            "heading1" => body.push_str(r#"<w:pStyle w:val="Heading1"/>"#),
            "heading2" => body.push_str(r#"<w:pStyle w:val="Heading2"/>"#),
            "heading3" => body.push_str(r#"<w:pStyle w:val="Heading3"/>"#),
            "bullet" => body.push_str(r#"<w:pStyle w:val="ListBullet"/>"#),
            "numbered" => body.push_str(r#"<w:pStyle w:val="ListNumber"/>"#),
            _ => {}
        }
        if blk.align == "center" || blk.align == "right" {
            body.push_str(&format!(r#"<w:jc w:val="{}"/>"#, blk.align));
        }
        body.push_str("</w:pPr>");

        let runs = if blk.runs.is_empty() {
            vec![DocxRun::default()]
        } else {
            blk.runs.clone()
        };
        for run in runs {
            body.push_str("<w:r>");
            if run.bold || run.italic || run.underline || run.strike {
                body.push_str("<w:rPr>");
                if run.bold { body.push_str("<w:b/>"); }
                if run.italic { body.push_str("<w:i/>"); }
                if run.underline { body.push_str(r#"<w:u w:val="single"/>"#); }
                if run.strike { body.push_str("<w:strike/>"); }
                body.push_str("</w:rPr>");
            }
            body.push_str(&format!(r#"<w:t xml:space="preserve">{}</w:t></w:r>"#, xml_escape(&run.text)));
        }
        body.push_str("</w:p>");
    }

    let doc_xml = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>{body}<w:sectPr/></w:body></w:document>"#
    );
    let styles_xml = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="36"/><w:color w:val="1F4E79"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="28"/><w:color w:val="2E75B5"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="ListBullet"><w:name w:val="List Bullet"/><w:basedOn w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="ListNumber"><w:name w:val="List Number"/><w:basedOn w:val="Normal"/></w:style></w:styles>"#;
    let content_types = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>"#;
    let root_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>"#;
    let doc_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>"#;

    let mut buf = Cursor::new(Vec::new());
    {
        let mut zw = ZipWriter::new(&mut buf);
        let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        for (name, data) in [
            ("[Content_Types].xml", content_types.as_bytes()),
            ("_rels/.rels", root_rels.as_bytes()),
            ("word/_rels/document.xml.rels", doc_rels.as_bytes()),
            ("word/styles.xml", styles_xml.as_bytes()),
            ("word/document.xml", doc_xml.as_bytes()),
        ] {
            zw.start_file(name, opts).map_err(|e| e.to_string())?;
            zw.write_all(data).map_err(|e| e.to_string())?;
        }
        zw.finish().map_err(|e| e.to_string())?;
    }
    Ok(buf.into_inner())
}

pub fn write_docx_bytes(text: &str) -> Result<Vec<u8>, String> {
    let blocks: Vec<DocxBlock> = text
        .lines()
        .map(|l| DocxBlock {
            kind: "paragraph".into(),
            align: "left".into(),
            runs: vec![DocxRun { text: l.to_string(), ..Default::default() }],
            rows: Vec::new(),
        })
        .collect();
    write_docx_blocks(&blocks)
}

/* ============================================================================
 * JSON-over-stdio Helper Protocol
 * ============================================================================ */

#[derive(Deserialize)]
struct HelperReq {
    action: String,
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
    let mut s = String::new();
    std::io::stdin().read_to_string(&mut s).map_err(|e| format!("stdin read failed: {e}"))?;
    serde_json::from_str(&s).map_err(|e| format!("invalid helper request JSON: {e}"))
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
        "open_xlsx" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let bytes = std::fs::read(path).map_err(|e| format!("Cannot read {path}: {e}"))?;
            let name = Path::new(path).file_name().and_then(|n| n.to_str()).unwrap_or(path).to_string();
            let wb = read_xlsx_bytes(&bytes, path, &name)?;
            serde_json::to_value(wb).map_err(|e| e.to_string())
        }
        "save_xlsx" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let sheets: Vec<XlsxSheet> = serde_json::from_value(
                req.payload.get("sheets").cloned().ok_or("Missing sheets")?,
            )
            .map_err(|e| format!("Invalid sheets: {e}"))?;
            let bytes = write_xlsx_bytes(&sheets)?;
            std::fs::write(path, &bytes).map_err(|e| format!("Cannot write {path}: {e}"))?;
            Ok(serde_json::json!({ "bytes": bytes.len() }))
        }
        "open_docx" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let bytes = std::fs::read(path).map_err(|e| format!("Cannot read {path}: {e}"))?;
            let name = Path::new(path).file_name().and_then(|n| n.to_str()).unwrap_or(path).to_string();
            let doc = read_docx_bytes(&bytes, path, &name)?;
            serde_json::to_value(doc).map_err(|e| e.to_string())
        }
        "save_docx" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let bytes = if let Some(bval) = req.payload.get("blocks") {
                let blocks: Vec<DocxBlock> = serde_json::from_value(bval.clone())
                    .map_err(|e| format!("Invalid blocks: {e}"))?;
                write_docx_blocks(&blocks)?
            } else {
                let text = req.payload.get("text").and_then(|v| v.as_str()).ok_or("Missing blocks or text")?;
                write_docx_bytes(text)?
            };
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
    fn xlsx_formulas_and_multisheet_roundtrip() {
        let sheets = vec![
            XlsxSheet {
                name: "Budget".into(),
                rows: vec![
                    vec!["Item".into(), "Amount".into(), "Active".into()],
                    vec!["Server".into(), "120".into(), "TRUE".into()],
                    vec!["Domain".into(), "30".into(), "TRUE".into()],
                    vec!["Total".into(), "=SUM(B2:B3)".into(), "FALSE".into()],
                ],
                cached: Some(vec![
                    vec!["Item".into(), "Amount".into(), "Active".into()],
                    vec!["Server".into(), "120".into(), "TRUE".into()],
                    vec!["Domain".into(), "30".into(), "TRUE".into()],
                    vec!["Total".into(), "150".into(), "FALSE".into()],
                ]),
                styles: None,
            },
            XlsxSheet {
                name: "Notes".into(),
                rows: vec![vec!["Status".into(), "Ready".into()]],
                cached: None,
                styles: None,
            },
        ];
        let bytes = write_xlsx_bytes(&sheets).expect("write_xlsx_bytes");
        let wb = read_xlsx_bytes(&bytes, "budget.xlsx", "budget.xlsx").expect("read_xlsx_bytes");
        assert_eq!(wb.sheets.len(), 2);
        assert_eq!(wb.sheets[0].name, "Budget");
        assert_eq!(wb.sheets[0].rows[3][1], "=SUM(B2:B3)");
        assert_eq!(wb.sheets[0].rows[1][2], "TRUE");
        assert_eq!(wb.sheets[1].rows[0][1], "Ready");
    }

    #[test]
    fn xlsx_formula_entities_and_decimals_roundtrip() {
        let sheets = vec![XlsxSheet {
            name: "Umsatz".into(),
            rows: vec![
                vec!["A".into(), "0.5".into(), "=WENN(B1>0;\"Hoch\";\"OK\")".into()],
                vec!["B".into(), "75.5".into(), "=SUMMEWENN(A1:A2;\"A\";B1:B2)".into()],
            ],
            cached: None,
            styles: None,
        }];
        let bytes = write_xlsx_bytes(&sheets).expect("write");
        let wb = read_xlsx_bytes(&bytes, "test.xlsx", "test.xlsx").expect("read");
        assert_eq!(wb.sheets[0].rows[0][1], "0.5");
        assert_eq!(wb.sheets[0].rows[0][2], r#"=WENN(B1>0;"Hoch";"OK")"#);
        assert_eq!(wb.sheets[0].rows[1][2], r#"=SUMMEWENN(A1:A2;"A";B1:B2)"#);
    }

    #[test]
    fn xlsx_shared_strings_entities_and_whole_col_formula() {
        let ss = r#"<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>A &amp; B &lt;3&gt;</t></si><si><r><t>Part 1 </t></r><r><t>&quot;Part 2&quot;</t></r><rPh sb="0" eb="1"><t>IGNORED</t></rPh></si></sst>"#;
        let parsed = parse_shared_strings(ss);
        assert_eq!(parsed.len(), 2);
        assert_eq!(parsed[0], "A & B <3>");
        assert_eq!(parsed[1], "Part 1 \"Part 2\"");

        let sheets = vec![XlsxSheet {
            name: "Plan".into(),
            rows: vec![
                vec!["Kategorie".into(), "A & B".into(), "100".into(), "".into(), "=SUM(C:C)".into()],
                vec!["Posten".into(), "Test".into(), "50.5".into(), "".into(), "=E1-25.5".into()],
            ],
            cached: None,
            styles: None,
        }];
        let bytes = write_xlsx_bytes(&sheets).expect("write");
        let wb = read_xlsx_bytes(&bytes, "plan.xlsx", "plan.xlsx").expect("read");
        assert_eq!(wb.sheets[0].rows[0][1], "A & B");
        assert_eq!(wb.sheets[0].rows[0][4], "=SUM(C:C)");
        assert_eq!(wb.sheets[0].rows[1][4], "=E1-25.5");
    }

    #[test]
    fn docx_rich_blocks_and_table_roundtrip() {
        let blocks = vec![
            DocxBlock {
                kind: "heading1".into(),
                align: "left".into(),
                runs: vec![DocxRun { text: "Project Proposal".into(), bold: true, ..Default::default() }],
                rows: vec![],
            },
            DocxBlock {
                kind: "paragraph".into(),
                align: "center".into(),
                runs: vec![
                    DocxRun { text: "Normal ".into(), ..Default::default() },
                    DocxRun { text: "BoldItalic".into(), bold: true, italic: true, underline: true, strike: false },
                ],
                rows: vec![],
            },
            DocxBlock {
                kind: "table".into(),
                align: "left".into(),
                runs: vec![],
                rows: vec![
                    vec!["Metric".into(), "Value".into()],
                    vec!["Core Size".into(), "4.5 MB".into()],
                ],
            },
        ];
        let bytes = write_docx_blocks(&blocks).expect("write_docx_blocks");
        let doc = read_docx_bytes(&bytes, "proposal.docx", "proposal.docx").expect("read_docx_bytes");
        assert_eq!(doc.blocks.len(), 3);
        assert_eq!(doc.blocks[0].kind, "heading1");
        assert_eq!(doc.blocks[1].align, "center");
        assert!(doc.blocks[1].runs[1].bold && doc.blocks[1].runs[1].italic && doc.blocks[1].runs[1].underline);
        assert_eq!(doc.blocks[2].kind, "table");
        assert_eq!(doc.blocks[2].rows[1][1], "4.5 MB");
    }
}
