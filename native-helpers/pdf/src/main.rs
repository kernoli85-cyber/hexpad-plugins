use serde::{Deserialize, Serialize};
use std::io::Read;
use std::path::Path;

/* ============================================================================
 * 2. PDF STUDIO PLUGIN (.pdf) — Pure Rust lopdf, Cross-Platform
 * ============================================================================ */

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct PdfPage {
    pub page: u32,
    pub text: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct PdfDocument {
    pub path: String,
    pub name: String,
    pub page_count: usize,
    pub title: String,
    pub author: String,
    pub pages: Vec<PdfPage>,
    pub full_text: String,
}

fn pdf_info_string(doc: &lopdf::Document, key: &[u8]) -> String {
    let Ok(info_ref) = doc.trailer.get(b"Info").and_then(|o| o.as_reference()) else {
        return String::new();
    };
    let Ok(dict) = doc.get_dictionary(info_ref) else {
        return String::new();
    };
    match dict.get(key) {
        Ok(lopdf::Object::String(bytes, _)) => String::from_utf8_lossy(bytes).trim().to_string(),
        _ => String::new(),
    }
}

pub fn extract_pdf_bytes(bytes: &[u8], path: &str, name: &str) -> Result<PdfDocument, String> {
    let doc = lopdf::Document::load_mem(bytes)
        .map_err(|e| format!("Failed to parse PDF: {e}"))?;
    let page_map = doc.get_pages();
    let mut pages = Vec::with_capacity(page_map.len());
    let mut full_parts = Vec::with_capacity(page_map.len());
    for (&page_num, _) in &page_map {
        let txt = doc.extract_text(&[page_num]).unwrap_or_default();
        let cleaned = txt.replace("\r\n", "\n").trim().to_string();
        if !cleaned.is_empty() {
            full_parts.push(format!("--- Page {page_num} ---\n{cleaned}"));
        }
        pages.push(PdfPage {
            page: page_num,
            text: cleaned,
        });
    }
    let title = pdf_info_string(&doc, b"Title");
    let author = pdf_info_string(&doc, b"Author");
    Ok(PdfDocument {
        path: path.to_string(),
        name: name.to_string(),
        page_count: pages.len(),
        title,
        author,
        pages,
        full_text: full_parts.join("\n\n"),
    })
}

fn pdf_escape_ascii(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for ch in s.chars() {
        let c = if (ch as u32) < 127 && (ch as u32) >= 32 { ch } else { ' ' };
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
        "Font" => dictionary! {
            "F1" => font_id,
        },
    });

    // Wrap lines to ~88 chars, ~50 lines per A4 page
    let mut wrapped: Vec<String> = Vec::new();
    for raw in text.lines() {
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

    let mut page_ids = Vec::new();
    for chunk in wrapped.chunks(50) {
        let mut ops = String::from("BT\n/F1 10 Tf\n14 TL\n48 790 Td\n");
        for (idx, line) in chunk.iter().enumerate() {
            let esc = pdf_escape_ascii(line);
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
            "Resources" => resources_id,
            "Contents" => content_id,
        });
        page_ids.push(Object::Reference(page_id));
    }

    let count = page_ids.len() as i64;
    doc.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! {
            "Type" => "Pages",
            "Kids" => page_ids,
            "Count" => count,
        }),
    );

    let catalog_id = doc.add_object(dictionary! {
        "Type" => "Catalog",
        "Pages" => pages_id,
    });
    let info_id = doc.add_object(dictionary! {
        "Title" => Object::string_literal(title),
        "Creator" => Object::string_literal("HexPad v2.0.0 PDF Studio"),
    });
    doc.trailer.set("Root", catalog_id);
    doc.trailer.set("Info", info_id);
    doc.compress();

    let mut out = Vec::new();
    doc.save_to(&mut out)
        .map_err(|e| format!("Failed to serialize PDF: {e}"))?;
    Ok(out)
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
    fn pdf_generate_and_extract_text_roundtrip() {
        let bytes = build_simple_pdf_bytes(
            "HexPad Test PDF",
            "HexPad v2.3.0 PDF Studio\nLine two cross-platform check",
        )
        .expect("build_simple_pdf_bytes");
        assert!(bytes.starts_with(b"%PDF-"));
        let doc = extract_pdf_bytes(&bytes, "sample.pdf", "sample.pdf").expect("extract_pdf_bytes");
        assert_eq!(doc.page_count, 1);
        assert_eq!(doc.title, "HexPad Test PDF");
        assert!(doc.full_text.contains("HexPad v2.3.0 PDF Studio"));
    }
}
