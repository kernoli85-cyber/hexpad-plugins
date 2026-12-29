use base64::Engine;
use flate2::read::GzDecoder;
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::Read;
use std::path::Path;

// ============================================================================
// 2. Archive Inspector (ZIP, TAR, TAR.GZ / TGZ)
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArchiveEntry {
    pub path: String,
    pub is_dir: bool,
    pub size: u64,
    pub compressed_size: u64,
    pub ext: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArchiveListResult {
    pub path: String,
    pub name: String,
    pub format: String,
    pub file_size: u64,
    pub total_size: u64,
    pub total_compressed: u64,
    pub entries: Vec<ArchiveEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArchiveEntryContent {
    pub entry_path: String,
    pub size: usize,
    pub is_binary: bool,
    pub truncated: bool,
    pub text: Option<String>,
    pub base64: String,
}

fn detect_archive_format(path: &str) -> &'static str {
    let lower = path.to_lowercase();
    if lower.ends_with(".tar.gz") || lower.ends_with(".tgz") {
        "TAR.GZ"
    } else if lower.ends_with(".tar") {
        "TAR"
    } else {
        "ZIP"
    }
}

fn ext_of(entry_path: &str) -> String {
    Path::new(entry_path)
        .extension()
        .map(|s| s.to_string_lossy().to_lowercase())
        .unwrap_or_default()
}

pub fn list_archive_file(path: &str) -> Result<ArchiveListResult, String> {
    let p = Path::new(path);
    let file_size = fs::metadata(p).map(|m| m.len()).unwrap_or(0);
    let name = p
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| path.to_string());
    let format = detect_archive_format(path);
    let mut entries = Vec::new();
    let mut total_size = 0u64;
    let mut total_compressed = 0u64;

    if format == "ZIP" {
        let f = File::open(p).map_err(|e| format!("Failed to open archive: {e}"))?;
        let mut zip = zip::ZipArchive::new(f).map_err(|e| format!("Invalid ZIP archive: {e}"))?;
        for i in 0..zip.len() {
            if let Ok(entry) = zip.by_index(i) {
                let ep = entry.name().map(|s| s.into_owned()).unwrap_or_default();
                let is_dir = entry.is_dir() || ep.ends_with('/');
                let sz = entry.size();
                let csz = entry.compressed_size();
                if !is_dir {
                    total_size = total_size.saturating_add(sz);
                    total_compressed = total_compressed.saturating_add(csz);
                }
                entries.push(ArchiveEntry {
                    ext: if is_dir { String::new() } else { ext_of(&ep) },
                    path: ep,
                    is_dir,
                    size: sz,
                    compressed_size: csz,
                });
            }
        }
    } else if format == "TAR.GZ" {
        let f = File::open(p).map_err(|e| format!("Failed to open archive: {e}"))?;
        let gz = GzDecoder::new(f);
        let mut ar = tar::Archive::new(gz);
        let iter = ar
            .entries()
            .map_err(|e| format!("Invalid TAR.GZ archive: {e}"))?;
        for item in iter {
            if let Ok(entry) = item {
                let ep = entry
                    .path()
                    .map(|x| x.to_string_lossy().replace('\\', "/"))
                    .unwrap_or_default();
                let is_dir = entry.header().entry_type().is_dir();
                let sz = entry.size();
                if !is_dir {
                    total_size = total_size.saturating_add(sz);
                }
                entries.push(ArchiveEntry {
                    ext: if is_dir { String::new() } else { ext_of(&ep) },
                    path: ep,
                    is_dir,
                    size: sz,
                    compressed_size: sz,
                });
            }
        }
        total_compressed = file_size;
    } else {
        let f = File::open(p).map_err(|e| format!("Failed to open archive: {e}"))?;
        let mut ar = tar::Archive::new(f);
        let iter = ar
            .entries()
            .map_err(|e| format!("Invalid TAR archive: {e}"))?;
        for item in iter {
            if let Ok(entry) = item {
                let ep = entry
                    .path()
                    .map(|x| x.to_string_lossy().replace('\\', "/"))
                    .unwrap_or_default();
                let is_dir = entry.header().entry_type().is_dir();
                let sz = entry.size();
                if !is_dir {
                    total_size = total_size.saturating_add(sz);
                    total_compressed = total_compressed.saturating_add(sz);
                }
                entries.push(ArchiveEntry {
                    ext: if is_dir { String::new() } else { ext_of(&ep) },
                    path: ep,
                    is_dir,
                    size: sz,
                    compressed_size: sz,
                });
            }
        }
    }

    entries.sort_by(|a, b| a.path.cmp(&b.path));

    Ok(ArchiveListResult {
        path: path.to_string(),
        name,
        format: format.to_string(),
        file_size,
        total_size,
        total_compressed,
        entries,
    })
}

fn read_bounded<R: Read>(mut reader: R, cap: usize) -> Result<(Vec<u8>, bool), String> {
    let mut buf = Vec::new();
    let mut limited = reader.by_ref().take((cap + 1) as u64);
    limited
        .read_to_end(&mut buf)
        .map_err(|e| format!("Failed to read archive entry: {e}"))?;
    let truncated = buf.len() > cap;
    if truncated {
        buf.truncate(cap);
    }
    Ok((buf, truncated))
}

pub fn read_archive_entry_file(
    path: &str,
    entry_path: &str,
    max_bytes: Option<usize>,
) -> Result<ArchiveEntryContent, String> {
    let cap = max_bytes.unwrap_or(2 * 1024 * 1024).clamp(1024, 16 * 1024 * 1024);
    let format = detect_archive_format(path);
    let target_norm = entry_path.replace('\\', "/");

    let (bytes, truncated) = if format == "ZIP" {
        let f = File::open(path).map_err(|e| format!("Failed to open archive: {e}"))?;
        let mut zip = zip::ZipArchive::new(f).map_err(|e| format!("Invalid ZIP archive: {e}"))?;
        let entry = zip
            .by_name(entry_path)
            .map_err(|e| format!("Entry not found in ZIP: {e}"))?;
        read_bounded(entry, cap)?
    } else if format == "TAR.GZ" {
        let f = File::open(path).map_err(|e| format!("Failed to open archive: {e}"))?;
        let gz = GzDecoder::new(f);
        let mut ar = tar::Archive::new(gz);
        let mut found = None;
        for item in ar
            .entries()
            .map_err(|e| format!("Invalid TAR.GZ archive: {e}"))?
        {
            if let Ok(entry) = item {
                let ep = entry
                    .path()
                    .map(|x| x.to_string_lossy().replace('\\', "/"))
                    .unwrap_or_default();
                if ep == target_norm {
                    found = Some(read_bounded(entry, cap)?);
                    break;
                }
            }
        }
        found.ok_or_else(|| format!("Entry not found in TAR.GZ: {entry_path}"))?
    } else {
        let f = File::open(path).map_err(|e| format!("Failed to open archive: {e}"))?;
        let mut ar = tar::Archive::new(f);
        let mut found = None;
        for item in ar
            .entries()
            .map_err(|e| format!("Invalid TAR archive: {e}"))?
        {
            if let Ok(entry) = item {
                let ep = entry
                    .path()
                    .map(|x| x.to_string_lossy().replace('\\', "/"))
                    .unwrap_or_default();
                if ep == target_norm {
                    found = Some(read_bounded(entry, cap)?);
                    break;
                }
            }
        }
        found.ok_or_else(|| format!("Entry not found in TAR: {entry_path}"))?
    };

    let has_nul = bytes.iter().take(4096).any(|&b| b == 0);
    let text = if !has_nul {
        std::str::from_utf8(&bytes).ok().map(|s| s.to_string())
    } else {
        None
    };
    let is_binary = text.is_none();
    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);

    Ok(ArchiveEntryContent {
        entry_path: entry_path.to_string(),
        size: bytes.len(),
        is_binary,
        truncated,
        text,
        base64: b64,
    })
}

fn safe_join(dest: &Path, entry: &str) -> Option<std::path::PathBuf> {
    let mut out = dest.to_path_buf();
    let mut any = false;
    for part in entry.replace('\\', "/").split('/') {
        if part.is_empty() || part == "." { continue; }
        if part == ".." || part.contains(':') { return None; }
        out.push(part);
        any = true;
    }
    any.then_some(out)
}

/// Extract all (or selected) entries into dest, refusing path traversal and never overwriting.
pub fn extract_archive(path: &str, dest: &str, only: &[String]) -> Result<usize, String> {
    let dest = Path::new(dest);
    fs::create_dir_all(dest).map_err(|e| e.to_string())?;
    let wanted = |n: &str| only.is_empty() || only.iter().any(|o| o == n);
    let mut count = 0usize;
    let mut write = |name: &str, r: &mut dyn Read| -> Result<(), String> {
        if !wanted(name) { return Ok(()); }
        let Some(out) = safe_join(dest, name) else { return Ok(()); };
        if out.exists() { return Ok(()); }
        if let Some(p) = out.parent() { fs::create_dir_all(p).map_err(|e| e.to_string())?; }
        let mut f = File::create(&out).map_err(|e| e.to_string())?;
        std::io::copy(r, &mut f).map_err(|e| e.to_string())?;
        count += 1;
        Ok(())
    };
    let f = File::open(path).map_err(|e| format!("Failed to open archive: {e}"))?;
    match detect_archive_format(path) {
        "ZIP" => {
            let mut z = zip::ZipArchive::new(f).map_err(|e| format!("Invalid ZIP archive: {e}"))?;
            for i in 0..z.len() {
                let mut e = z.by_index(i).map_err(|e| e.to_string())?;
                if e.is_dir() { continue; }
                let n = e.name().map_err(|e| e.to_string())?.to_string();
                write(&n, &mut e)?;
            }
        }
        fmt => {
            let r: Box<dyn Read> = if fmt == "TAR.GZ" { Box::new(GzDecoder::new(f)) } else { Box::new(f) };
            let mut ar = tar::Archive::new(r);
            for it in ar.entries().map_err(|e| e.to_string())? {
                let mut e = it.map_err(|e| e.to_string())?;
                if !e.header().entry_type().is_file() { continue; }
                let n = e.path().map(|x| x.to_string_lossy().replace('\\', "/")).unwrap_or_default();
                write(&n, &mut e)?;
            }
        }
    }
    Ok(count)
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
        "list" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let res = list_archive_file(path)?;
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "read_entry" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let entry_path = req.payload.get("entry_path").and_then(|v| v.as_str()).ok_or("Missing entry_path")?;
            let max_bytes = req.payload.get("max_bytes").and_then(|v| v.as_u64()).map(|n| n as usize);
            let res = read_archive_entry_file(path, entry_path, max_bytes)?;
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "extract" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let dest = req.payload.get("dest").and_then(|v| v.as_str()).ok_or("Missing dest")?;
            let only: Vec<String> = req.payload.get("entries").and_then(|v| serde_json::from_value(v.clone()).ok()).unwrap_or_default();
            Ok(serde_json::json!({ "count": extract_archive(path, dest, &only)? }))
        }
        other => Err(format!("Unknown archive action: {other}")),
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
    fn extract_rejects_traversal() {
        let d = Path::new("out");
        assert!(safe_join(d, "../x").is_none());
        assert!(safe_join(d, "C:/x").is_none());
        assert_eq!(safe_join(d, "/a/b.txt"), Some(d.join("a").join("b.txt")));
    }
    use std::io::Write;

    #[test]
    fn test_archive_zip_and_targz() {
        let tmp = std::env::temp_dir().join(format!("hexpad_v230_ar_{}.zip", std::process::id()));
        let _ = fs::remove_file(&tmp);
        {
            let f = File::create(&tmp).expect("create zip");
            let mut zw = zip::ZipWriter::new(f);
            let opts = zip::write::SimpleFileOptions::default();
            zw.start_file("docs/readme.txt", opts).unwrap();
            zw.write_all(b"Hello HexPad v2.3.0!").unwrap();
            zw.finish().unwrap();
        }
        let path_str = tmp.to_string_lossy().into_owned();
        let list = list_archive_file(&path_str).expect("list zip");
        assert_eq!(list.format, "ZIP");
        assert_eq!(list.entries.len(), 1);
        let txt = read_archive_entry_file(&path_str, "docs/readme.txt", None).expect("read");
        assert_eq!(txt.text.as_deref(), Some("Hello HexPad v2.3.0!"));
        let _ = fs::remove_file(&tmp);
    }
}
