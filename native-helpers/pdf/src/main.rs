use base64::Engine;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet};
use std::io::Read;
use std::path::Path;

/* ============================================================================
 * HexPad Official Native Helper: PDF Studio v2.4.0
 * Full lopdf (with FlateDecode decompression) + base64 bytes for PDF.js canvas
 * + Real Page Operations (extract, delete, rotate, merge, text export)
 * ============================================================================ */

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct PdfPage {
    pub page: u32,
    pub text: String,
    pub rotation: i64,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct PdfDocument {
    pub path: String,
    pub name: String,
    pub size_bytes: usize,
    pub page_count: usize,
    pub pdf_version: String,
    pub encrypted: bool,
    pub title: String,
    pub author: String,
    pub subject: String,
    pub creator: String,
    pub pages: Vec<PdfPage>,
    pub full_text: String,
    pub pdf_base64: String,
}

fn pdf_info_string(doc: &lopdf::Document, key: &[u8]) -> String {
    let Ok(info_ref) = doc.trailer.get(b"Info").and_then(|o| o.as_reference()) else {
        return String::new();
    };
    let Ok(dict) = doc.get_dictionary(info_ref) else {
        return String::new();
    };
    match dict.get(key) {
        Ok(lopdf::Object::String(bytes, _)) => {
            // Handle UTF-16BE BOM if present
            if bytes.len() >= 2 && bytes[0] == 0xFE && bytes[1] == 0xFF {
                let u16s: Vec<u16> = bytes[2..]
                    .chunks_exact(2)
                    .map(|c| u16::from_be_bytes([c[0], c[1]]))
                    .collect();
                String::from_utf16_lossy(&u16s).trim().to_string()
            } else {
                String::from_utf8_lossy(bytes).trim().to_string()
            }
        }
        _ => String::new(),
    }
}

fn inherited_attr(doc: &lopdf::Document, page_id: lopdf::ObjectId, key: &[u8]) -> Option<lopdf::Object> {
    let mut cur = page_id;
    for _ in 0..64 {
        let d = doc.get_dictionary(cur).ok()?;
        if let Ok(o) = d.get(key) {
            return Some(o.clone());
        }
        cur = d.get(b"Parent").ok()?.as_reference().ok()?;
    }
    None
}

fn get_page_rotation(doc: &lopdf::Document, page_id: lopdf::ObjectId) -> i64 {
    inherited_attr(doc, page_id, b"Rotate")
        .and_then(|o| match o {
            lopdf::Object::Reference(r) => doc.get_object(r).ok().and_then(|x| x.as_i64().ok()),
            other => other.as_i64().ok(),
        })
        .unwrap_or(0)
        .rem_euclid(360)
}

/// Rebuild the page tree from an ordered list of (source page, extra rotation).
/// Covers reorder, duplicate, delete, extract and per-page rotation in one pass.
pub fn compose_pages_bytes(bytes: &[u8], plan: &[(u32, i64)]) -> Result<Vec<u8>, String> {
    if plan.is_empty() {
        return Err("A PDF needs at least one page".to_string());
    }
    let mut doc = lopdf::Document::load_mem(bytes).map_err(|e| format!("Failed to load PDF: {e}"))?;
    let page_map = doc.get_pages();
    let root = doc.catalog().map_err(|e| format!("Missing catalog: {e}"))?
        .get(b"Pages").and_then(|o| o.as_reference()).map_err(|e| format!("Missing Pages root: {e}"))?;
    let mut prepared: BTreeMap<u32, (lopdf::ObjectId, lopdf::Dictionary, i64)> = BTreeMap::new();
    for (&num, &id) in &page_map {
        let mut d = doc.get_dictionary(id).map_err(|e| format!("Bad page: {e}"))?.clone();
        for key in [&b"Resources"[..], b"MediaBox", b"CropBox"] {
            if !d.has(key) {
                if let Some(v) = inherited_attr(&doc, id, key) { d.set(key.to_vec(), v); }
            }
        }
        let rot = get_page_rotation(&doc, id);
        d.set("Parent", root);
        prepared.insert(num, (id, d, rot));
    }
    let mut used = HashSet::new();
    let mut kids = Vec::with_capacity(plan.len());
    for &(num, extra) in plan {
        let (id, d, rot) = prepared.get(&num).ok_or_else(|| format!("Page {num} is out of range"))?.clone();
        let mut d = d;
        d.set("Rotate", lopdf::Object::Integer((rot + extra).rem_euclid(360)));
        let target = if used.insert(num) {
            doc.objects.insert(id, lopdf::Object::Dictionary(d));
            id
        } else {
            d.remove(b"Annots");
            doc.add_object(d)
        };
        kids.push(lopdf::Object::Reference(target));
    }
    let count = kids.len() as i64;
    let r = doc.get_dictionary_mut(root).map_err(|e| format!("Bad Pages root: {e}"))?;
    r.set("Kids", kids);
    r.set("Count", count);
    r.remove(b"Rotate");
    for (num, (id, _, _)) in &prepared {
        if !used.contains(num) { doc.objects.remove(id); }
    }
    doc.prune_objects();
    let mut out = Vec::new();
    doc.save_to(&mut out).map_err(|e| format!("Failed to save PDF: {e}"))?;
    Ok(out)
}

pub fn extract_pdf_bytes(bytes: &[u8], path: &str, name: &str) -> Result<PdfDocument, String> {
    if bytes.len() < 5 || !bytes.windows(5).take(1024).any(|w| w == b"%PDF-") {
        return Err("Invalid or corrupted PDF file (missing %PDF- header)".to_string());
    }
    let b64 = base64::engine::general_purpose::STANDARD.encode(bytes);
    let doc = match lopdf::Document::load_mem(bytes) {
        Ok(d) => d,
        Err(e) => {
            let msg = format!("{e}");
            if msg.to_lowercase().contains("encrypt") || msg.to_lowercase().contains("decrypt") {
                return Err("This PDF is password-protected / encrypted and cannot be opened without a password.".to_string());
            }
            return Err(format!("Failed to parse PDF (corrupted or unsupported): {e}"));
        }
    };
    let encrypted = doc.is_encrypted();
    let page_map = doc.get_pages();
    let mut pages = Vec::with_capacity(page_map.len());
    let mut full_parts = Vec::with_capacity(page_map.len());
    for (&page_num, &page_id) in &page_map {
        let txt = doc.extract_text(&[page_num]).unwrap_or_default();
        let cleaned = txt.replace("\r\n", "\n").trim().to_string();
        if !cleaned.is_empty() {
            full_parts.push(format!("--- Page {page_num} ---\n{cleaned}"));
        }
        pages.push(PdfPage {
            page: page_num,
            text: cleaned,
            rotation: get_page_rotation(&doc, page_id),
        });
    }
    Ok(PdfDocument {
        path: path.to_string(),
        name: name.to_string(),
        size_bytes: bytes.len(),
        page_count: pages.len(),
        pdf_version: doc.version.clone(),
        encrypted,
        title: pdf_info_string(&doc, b"Title"),
        author: pdf_info_string(&doc, b"Author"),
        subject: pdf_info_string(&doc, b"Subject"),
        creator: pdf_info_string(&doc, b"Creator"),
        pages,
        full_text: full_parts.join("\n\n"),
        pdf_base64: b64,
    })
}

fn pdf_escape_latin1(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for ch in s.chars() {
        let code = ch as u32;
        let c = if (32..=126).contains(&code) {
            ch
        } else {
            match ch {
                'ä' => 'a', 'ö' => 'o', 'ü' => 'u', 'Ä' => 'A', 'Ö' => 'O', 'Ü' => 'U', 'ß' => 's',
                '–' | '—' => '-', '“' | '”' | '„' => '"', '’' | '‘' => '\'',
                _ => ' ',
            }
        };
        match c {
            '(' => out.push_str("\\("),
            ')' => out.push_str("\\)"),
            '\\' => out.push_str("\\\\"),
            other => out.push(other),
        }
    }
    out
}

pub fn build_simple_pdf_bytes(title: &str, text: &str) -> Result<Vec<u8>, String> {
    use lopdf::{dictionary, Document, Object, Stream};

    let mut doc = Document::with_version("1.5");
    let pages_id = doc.new_object_id();
    let font_id = doc.add_object(dictionary! {
        "Type" => "Font",
        "Subtype" => "Type1",
        "BaseFont" => "Helvetica",
    });
    let resources_id = doc.add_object(dictionary! {
        "Font" => dictionary! { "F1" => font_id },
    });

    // Split explicit form-feed pages () or wrap ~88 chars, ~48 lines per A4 page
    let raw_pages: Vec<&str> = text.split('\x0c').collect();
    let mut page_chunks: Vec<Vec<String>> = Vec::new();
    for raw_pg in raw_pages {
        let mut wrapped: Vec<String> = Vec::new();
        for raw in raw_pg.lines() {
            if raw.is_empty() {
                wrapped.push(String::new());
                continue;
            }
            let chars: Vec<char> = raw.chars().collect();
            for chunk in chars.chunks(88) {
                wrapped.push(chunk.iter().collect());
            }
        }
        if wrapped.is_empty() {
            wrapped.push(String::new());
        }
        for chunk in wrapped.chunks(48) {
            page_chunks.push(chunk.to_vec());
        }
    }
    if page_chunks.is_empty() {
        page_chunks.push(vec![String::new()]);
    }

    let mut page_ids = Vec::new();
    for chunk in &page_chunks {
        let mut ops = String::from("BT\n/F1 11 Tf\n15 TL\n48 786 Td\n");
        for (idx, line) in chunk.iter().enumerate() {
            let esc = pdf_escape_latin1(line);
            if idx == 0 {
                ops.push_str(&format!("({esc}) Tj\n"));
            } else {
                ops.push_str(&format!("T* ({esc}) Tj\n"));
            }
        }
        ops.push_str("ET\n");
        let content_id = doc.add_object(Stream::new(dictionary! {}, ops.into_bytes()));
        let page_id = doc.add_object(dictionary! {
            "Type" => "Page",
            "Parent" => pages_id,
            "MediaBox" => vec![0.into(), 0.into(), 595.into(), 842.into()],
            "Contents" => content_id,
            "Resources" => resources_id,
        });
        page_ids.push(Object::Reference(page_id));
    }

    doc.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! {
            "Type" => "Pages",
            "Kids" => page_ids.clone(),
            "Count" => page_ids.len() as i64,
        }),
    );
    let catalog_id = doc.add_object(dictionary! {
        "Type" => "Catalog",
        "Pages" => pages_id,
    });
    let info_id = doc.add_object(dictionary! {
        "Title" => Object::string_literal(title.as_bytes().to_vec()),
        "Creator" => Object::string_literal(b"HexPad PDF Studio v2.4.0".to_vec()),
    });
    doc.trailer.set("Root", catalog_id);
    doc.trailer.set("Info", info_id);
    doc.compress();

    let mut out = Vec::new();
    doc.save_to(&mut out)
        .map_err(|e| format!("Failed to serialize PDF: {e}"))?;
    Ok(out)
}

pub fn extract_pages_bytes(bytes: &[u8], keep_pages: &[u32]) -> Result<Vec<u8>, String> {
    let mut doc = lopdf::Document::load_mem(bytes).map_err(|e| format!("Failed to load PDF: {e}"))?;
    let keep: HashSet<u32> = keep_pages.iter().copied().collect();
    if keep.is_empty() {
        return Err("No pages selected to extract".to_string());
    }
    let all_pages: Vec<u32> = doc.get_pages().keys().copied().collect();
    let to_delete: Vec<u32> = all_pages.into_iter().filter(|p| !keep.contains(p)).collect();
    if to_delete.len() >= doc.get_pages().len() {
        return Err("Selected pages are out of range".to_string());
    }
    if !to_delete.is_empty() {
        doc.delete_pages(&to_delete);
    }
    doc.prune_objects();
    let mut out = Vec::new();
    doc.save_to(&mut out).map_err(|e| format!("Failed to save extracted PDF: {e}"))?;
    Ok(out)
}

pub fn delete_pages_bytes(bytes: &[u8], del_pages: &[u32]) -> Result<Vec<u8>, String> {
    let mut doc = lopdf::Document::load_mem(bytes).map_err(|e| format!("Failed to load PDF: {e}"))?;
    let total = doc.get_pages().len();
    let del_set: HashSet<u32> = del_pages.iter().copied().collect();
    let valid: Vec<u32> = doc.get_pages().keys().copied().filter(|p| del_set.contains(p)).collect();
    if valid.is_empty() {
        return Err("No matching pages to delete".to_string());
    }
    if valid.len() >= total {
        return Err("Cannot delete all pages from a PDF".to_string());
    }
    doc.delete_pages(&valid);
    doc.prune_objects();
    let mut out = Vec::new();
    doc.save_to(&mut out).map_err(|e| format!("Failed to save modified PDF: {e}"))?;
    Ok(out)
}

pub fn rotate_pages_bytes(bytes: &[u8], target_pages: &[u32], degrees: i64) -> Result<Vec<u8>, String> {
    let mut doc = lopdf::Document::load_mem(bytes).map_err(|e| format!("Failed to load PDF: {e}"))?;
    let targets: HashSet<u32> = target_pages.iter().copied().collect();
    let page_map = doc.get_pages();
    let mut rotated = 0usize;
    for (&pnum, &pid) in &page_map {
        if targets.is_empty() || targets.contains(&pnum) {
            let cur = get_page_rotation(&doc, pid);
            let next = (cur + degrees).rem_euclid(360);
            if let Ok(dict) = doc.get_dictionary_mut(pid) {
                dict.set("Rotate", lopdf::Object::Integer(next));
                rotated += 1;
            }
        }
    }
    if rotated == 0 {
        return Err("No matching pages found to rotate".to_string());
    }
    let mut out = Vec::new();
    doc.save_to(&mut out).map_err(|e| format!("Failed to save rotated PDF: {e}"))?;
    Ok(out)
}

pub fn merge_pdf_bytes(inputs: &[Vec<u8>]) -> Result<Vec<u8>, String> {
    use lopdf::{Bookmark, Document, Object, ObjectId};
    if inputs.len() < 2 {
        return Err("At least two PDFs are required to merge".to_string());
    }
    let mut max_id = 1u32;
    let mut documents_pages: BTreeMap<ObjectId, Object> = BTreeMap::new();
    let mut documents_objects: BTreeMap<ObjectId, Object> = BTreeMap::new();
    let mut merged = Document::with_version("1.5");
    let mut pagenum = 1u32;

    for raw in inputs {
        let mut doc = Document::load_mem(raw).map_err(|e| format!("Failed to load PDF for merge: {e}"))?;
        doc.renumber_objects_with(max_id);
        max_id = doc.max_id + 1;
        let pages = doc.get_pages();
        for (_, page_id) in pages {
            if let Ok(obj) = doc.get_object(page_id) {
                documents_pages.insert(page_id, obj.to_owned());
                let _ = Bookmark::new(format!("Page {pagenum}"), [0.0, 0.0, 1.0], 0, page_id);
                pagenum += 1;
            }
        }
        documents_objects.extend(doc.objects);
    }

    let mut catalog_object: Option<(ObjectId, Object)> = None;
    let mut pages_object: Option<(ObjectId, Object)> = None;

    for (object_id, object) in documents_objects {
        match object.type_name().unwrap_or(b"") {
            b"Catalog" => {
                if catalog_object.is_none() {
                    catalog_object = Some((object_id, object));
                }
            }
            b"Pages" => {
                if let Ok(dictionary) = object.as_dict() {
                    let mut dictionary = dictionary.clone();
                    if let Some((_, ref obj)) = pages_object {
                        if let Ok(old_dict) = obj.as_dict() {
                            dictionary.extend(old_dict);
                        }
                    }
                    pages_object = Some((
                        pages_object.as_ref().map(|(id, _)| *id).unwrap_or(object_id),
                        Object::Dictionary(dictionary),
                    ));
                }
            }
            b"Page" | b"Outlines" | b"Outline" => {}
            _ => {
                merged.objects.insert(object_id, object);
            }
        }
    }

    let (pages_id, pages_obj) = pages_object.ok_or("Missing Pages root while merging PDFs")?;
    let (catalog_id, catalog_obj) = catalog_object.ok_or("Missing Catalog root while merging PDFs")?;

    for (page_id, page_obj) in &documents_pages {
        if let Ok(dict) = page_obj.as_dict() {
            let mut d = dict.clone();
            d.set("Parent", pages_id);
            merged.objects.insert(*page_id, Object::Dictionary(d));
        }
    }
    if let Ok(dict) = pages_obj.as_dict() {
        let mut d = dict.clone();
        d.set("Count", documents_pages.len() as i64);
        d.set(
            "Kids",
            documents_pages.keys().map(|id| Object::Reference(*id)).collect::<Vec<_>>(),
        );
        merged.objects.insert(pages_id, Object::Dictionary(d));
    }
    if let Ok(dict) = catalog_obj.as_dict() {
        let mut d = dict.clone();
        d.set("Pages", pages_id);
        d.remove(b"Outlines");
        merged.objects.insert(catalog_id, Object::Dictionary(d));
    }
    merged.trailer.set("Root", catalog_id);
    merged.max_id = merged.objects.len() as u32;
    merged.renumber_objects();
    merged.compress();

    let mut out = Vec::new();
    merged.save_to(&mut out).map_err(|e| format!("Failed to save merged PDF: {e}"))?;
    Ok(out)
}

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

fn parse_u32_vec(v: &serde_json::Value, key: &str) -> Vec<u32> {
    v.get(key)
        .and_then(|a| a.as_array())
        .map(|arr| arr.iter().filter_map(|x| x.as_u64().map(|n| n as u32)).collect())
        .unwrap_or_default()
}

fn dispatch(req: HelperReq) -> Result<serde_json::Value, String> {
    let _ = &req.app_dir;
    match req.action.as_str() {
        "open_pdf" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let bytes = std::fs::read(path).map_err(|e| format!("Cannot read {path}: {e}"))?;
            let name = Path::new(path).file_name().and_then(|n| n.to_str()).unwrap_or(path).to_string();
            let doc = extract_pdf_bytes(&bytes, path, &name)?;
            serde_json::to_value(doc).map_err(|e| e.to_string())
        }
        "export_text" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let title = req.payload.get("title").and_then(|v| v.as_str()).unwrap_or("HexPad Document");
            let text = req.payload.get("text").and_then(|v| v.as_str()).ok_or("Missing text")?;
            let bytes = build_simple_pdf_bytes(title, text)?;
            std::fs::write(path, &bytes).map_err(|e| format!("Cannot write {path}: {e}"))?;
            Ok(serde_json::json!({ "bytes": bytes.len() }))
        }
        "extract_pages" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let out_path = req.payload.get("out_path").and_then(|v| v.as_str()).ok_or("Missing out_path")?;
            let pages = parse_u32_vec(&req.payload, "pages");
            let bytes = std::fs::read(path).map_err(|e| format!("Cannot read {path}: {e}"))?;
            let out_bytes = extract_pages_bytes(&bytes, &pages)?;
            std::fs::write(out_path, &out_bytes).map_err(|e| format!("Cannot write {out_path}: {e}"))?;
            Ok(serde_json::json!({ "bytes": out_bytes.len(), "pages": pages.len(), "out_path": out_path }))
        }
        "delete_pages" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let out_path = req.payload.get("out_path").and_then(|v| v.as_str()).ok_or("Missing out_path")?;
            let pages = parse_u32_vec(&req.payload, "pages");
            let bytes = std::fs::read(path).map_err(|e| format!("Cannot read {path}: {e}"))?;
            let out_bytes = delete_pages_bytes(&bytes, &pages)?;
            std::fs::write(out_path, &out_bytes).map_err(|e| format!("Cannot write {out_path}: {e}"))?;
            Ok(serde_json::json!({ "bytes": out_bytes.len(), "out_path": out_path }))
        }
        "rotate_pages" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let out_path = req.payload.get("out_path").and_then(|v| v.as_str()).ok_or("Missing out_path")?;
            let pages = parse_u32_vec(&req.payload, "pages");
            let degrees = req.payload.get("degrees").and_then(|v| v.as_i64()).unwrap_or(90);
            let bytes = std::fs::read(path).map_err(|e| format!("Cannot read {path}: {e}"))?;
            let out_bytes = rotate_pages_bytes(&bytes, &pages, degrees)?;
            std::fs::write(out_path, &out_bytes).map_err(|e| format!("Cannot write {out_path}: {e}"))?;
            Ok(serde_json::json!({ "bytes": out_bytes.len(), "out_path": out_path }))
        }
        "compose_mem" => {
            let b64 = req.payload.get("pdf_base64").and_then(|v| v.as_str()).ok_or("Missing pdf_base64")?;
            let path = req.payload.get("path").and_then(|v| v.as_str()).unwrap_or("");
            let name = req.payload.get("name").and_then(|v| v.as_str()).unwrap_or("document.pdf");
            let plan: Vec<(u32, i64)> = serde_json::from_value(req.payload.get("plan").cloned().unwrap_or_default())
                .map_err(|e| format!("Invalid plan: {e}"))?;
            let bytes = base64::engine::general_purpose::STANDARD.decode(b64).map_err(|e| e.to_string())?;
            let out = compose_pages_bytes(&bytes, &plan)?;
            serde_json::to_value(extract_pdf_bytes(&out, path, name)?).map_err(|e| e.to_string())
        }
        "write_mem" => {
            let b64 = req.payload.get("pdf_base64").and_then(|v| v.as_str()).ok_or("Missing pdf_base64")?;
            let out_path = req.payload.get("out_path").and_then(|v| v.as_str()).ok_or("Missing out_path")?;
            let bytes = base64::engine::general_purpose::STANDARD.decode(b64).map_err(|e| e.to_string())?;
            std::fs::write(out_path, &bytes).map_err(|e| format!("Cannot write {out_path}: {e}"))?;
            Ok(serde_json::json!({ "bytes": bytes.len(), "out_path": out_path }))
        }
        "merge_mem" => {
            let b64 = req.payload.get("pdf_base64").and_then(|v| v.as_str()).ok_or("Missing pdf_base64")?;
            let other = req.payload.get("other").and_then(|v| v.as_str()).ok_or("Missing other")?;
            let path = req.payload.get("path").and_then(|v| v.as_str()).unwrap_or("");
            let name = req.payload.get("name").and_then(|v| v.as_str()).unwrap_or("document.pdf");
            let a = base64::engine::general_purpose::STANDARD.decode(b64).map_err(|e| e.to_string())?;
            let b = std::fs::read(other).map_err(|e| format!("Cannot read {other}: {e}"))?;
            let out = merge_pdf_bytes(&[a, b])?;
            serde_json::to_value(extract_pdf_bytes(&out, path, name)?).map_err(|e| e.to_string())
        }
        "compose_pages" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let out_path = req.payload.get("out_path").and_then(|v| v.as_str()).ok_or("Missing out_path")?;
            let plan: Vec<(u32, i64)> = serde_json::from_value(req.payload.get("plan").cloned().unwrap_or_default())
                .map_err(|e| format!("Invalid plan: {e}"))?;
            let bytes = std::fs::read(path).map_err(|e| format!("Cannot read {path}: {e}"))?;
            let out_bytes = compose_pages_bytes(&bytes, &plan)?;
            std::fs::write(out_path, &out_bytes).map_err(|e| format!("Cannot write {out_path}: {e}"))?;
            Ok(serde_json::json!({ "bytes": out_bytes.len(), "pages": plan.len(), "out_path": out_path }))
        }
        "merge_pdfs" => {
            let out_path = req.payload.get("out_path").and_then(|v| v.as_str()).ok_or("Missing out_path")?;
            let paths: Vec<String> = req
                .payload
                .get("paths")
                .and_then(|a| a.as_array())
                .map(|arr| arr.iter().filter_map(|x| x.as_str().map(String::from)).collect())
                .unwrap_or_default();
            let mut inputs = Vec::with_capacity(paths.len());
            for p in &paths {
                inputs.push(std::fs::read(p).map_err(|e| format!("Cannot read {p}: {e}"))?);
            }
            let out_bytes = merge_pdf_bytes(&inputs)?;
            std::fs::write(out_path, &out_bytes).map_err(|e| format!("Cannot write {out_path}: {e}"))?;
            Ok(serde_json::json!({ "bytes": out_bytes.len(), "merged_count": paths.len(), "out_path": out_path }))
        }
        other => Err(format!("Unknown pdf action: {other}")),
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
    fn pdf_multipage_roundtrip_and_operations() {
        let bytes = build_simple_pdf_bytes(
            "HexPad Multi-Page Test",
            "Page 1: Introduction to HexPad v2.4.0\x0cPage 2: Architecture Notes\x0cPage 3: Final Summary",
        )
        .expect("build_simple_pdf_bytes");
        assert!(bytes.starts_with(b"%PDF-"));

        let doc = extract_pdf_bytes(&bytes, "sample.pdf", "sample.pdf").expect("extract_pdf_bytes");
        assert_eq!(doc.page_count, 3);
        assert_eq!(doc.title, "HexPad Multi-Page Test");
        assert!(!doc.pdf_base64.is_empty());
        assert!(doc.full_text.contains("Page 1: Introduction"));
        assert!(doc.full_text.contains("Page 3: Final Summary"));

        // Extract pages [1, 3]
        let extracted = extract_pages_bytes(&bytes, &[1, 3]).expect("extract_pages");
        let ext_doc = extract_pdf_bytes(&extracted, "ext.pdf", "ext.pdf").expect("re-parse extracted");
        assert_eq!(ext_doc.page_count, 2);

        // Delete page [2]
        let deleted = delete_pages_bytes(&bytes, &[2]).expect("delete_pages");
        let del_doc = extract_pdf_bytes(&deleted, "del.pdf", "del.pdf").expect("re-parse deleted");
        assert_eq!(del_doc.page_count, 2);

        // Rotate page [1] by 90 degrees
        let rotated = rotate_pages_bytes(&bytes, &[1], 90).expect("rotate_pages");
        let rot_doc = extract_pdf_bytes(&rotated, "rot.pdf", "rot.pdf").expect("re-parse rotated");
        assert_eq!(rot_doc.pages[0].rotation, 90);
        assert_eq!(rot_doc.pages[1].rotation, 0);

        // Merge two PDFs (3 + 2 = 5 pages)
        let merged = merge_pdf_bytes(&[bytes.clone(), extracted]).expect("merge_pdfs");
        let m_doc = extract_pdf_bytes(&merged, "merged.pdf", "merged.pdf").expect("re-parse merged");
        assert_eq!(m_doc.page_count, 5);
    }

    #[test]
    fn pdf_compose_pages_reorders_and_rotates() {
        let bytes = build_simple_pdf_bytes("T", "Alpha\x0cBeta\x0cGamma").unwrap();
        let out = compose_pages_bytes(&bytes, &[(3, 90), (1, 0), (3, 180)]).unwrap();
        let d = extract_pdf_bytes(&out, "o.pdf", "o.pdf").unwrap();
        assert_eq!(d.page_count, 3);
        assert!(d.pages[0].text.contains("Gamma"));
        assert!(d.pages[1].text.contains("Alpha"));
        assert_eq!((d.pages[0].rotation, d.pages[1].rotation, d.pages[2].rotation), (90, 0, 180));
        assert!(compose_pages_bytes(&bytes, &[]).is_err());
    }

    #[test]
    fn pdf_rejects_corrupt_header() {
        let err = extract_pdf_bytes(b"NOT A PDF FILE", "bad.pdf", "bad.pdf").unwrap_err();
        assert!(err.contains("Invalid or corrupted PDF"));
    }
}
