// Optional OCR language/script packs. Everything lives in the OCR plugin helper.
use super::*;
use sha2::{Digest, Sha256};
use std::io::Write;

pub struct Pack {
    pub id: &'static str,
    pub name: &'static str,
    pub version: &'static str,
    pub rec_src: &'static str,
    pub dict_src: &'static str,
    pub rec_sha: &'static str,
    pub dict_sha: &'static str,
    pub size: u64,
}

pub const DET_SRC: &str = "robertknight/ocrs/resolve/df0edd170279ab971b53e094c627255a87e1a503/text-detection-ssfbcj81.rten";
pub const DET_SHA: &str = "614aafabf27c94d386f7aa036c967c2e47e4b9938fa11531ca8f5698c1ca4c36";

pub const PACKS: &[Pack] = &[
    Pack { id: "latin", name: "Latin (German, English, French, …)", version: "PP-OCRv5", rec_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/latin/rec.onnx", dict_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/latin/dict.txt", rec_sha: "614ffc2d6d3902d360fad7f1b0dd455ee45e877069d14c4e51a99dc4ef144409", dict_sha: "3c0a8a79b612653c25f765271714f71281e4e955962c153e272b7b8c1d2b13ff", size: 7864466 },
    Pack { id: "english", name: "English", version: "PP-OCRv5", rec_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/english/rec.onnx", dict_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/english/dict.txt", rec_sha: "4e16deb22c4da6468bdca539b2cd3c8687825538b67109177c47d359ab994cd7", dict_sha: "e025a66d31f327ba0c232e03f407ae8d105e1e709e7ccb3f408aa778c24e70d6", size: 7832304 },
    Pack { id: "eslav", name: "Cyrillic (Russian, Ukrainian, Bulgarian, Belarusian)", version: "PP-OCRv5", rec_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/eslav/rec.onnx", dict_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/eslav/dict.txt", rec_sha: "dc6bf0e855247decce214ba6dae5bc135fa0ad725a5918a7fcfb59fad6c9cdee", dict_sha: "3e95f1581557162870cacdba5af91a4c6be2890710d395b0c3c7578e7ee5e6eb", size: 7871755 },
    Pack { id: "greek", name: "Greek", version: "PP-OCRv5", rec_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/greek/rec.onnx", dict_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/greek/dict.txt", rec_sha: "13373f736dbb229e96945fc41c2573403d91503b0775c7b7294839e0c5f3a7a3", dict_sha: "31defc62c0c3ad3674a82da6192226a2ba98ef4ff014a7045cb88d59f9c3de31", size: 7792303 },
    Pack { id: "chinese", name: "Chinese & Japanese", version: "PP-OCRv5", rec_src: "webnn/PP-OCRv5-ONNX/resolve/006b4419a415072fbb16a1d7d0d8548f789a8fae/ch_PP-OCRv5_rec.onnx", dict_src: "webnn/PP-OCRv5-ONNX/resolve/006b4419a415072fbb16a1d7d0d8548f789a8fae/ch_PP-OCRv5_dict.txt", rec_sha: "bf66820f48fa99f779974c4df78e5274a9d8e0458c4137e8c5357e40e2c3faf2", dict_sha: "d1979e9f794c464c0d2e0b70a7fe14dd978e9dc644c0e71f14158cdf8342af1b", size: 16591259 },
    Pack { id: "korean", name: "Korean", version: "PP-OCRv5", rec_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/korean/rec.onnx", dict_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/korean/dict.txt", rec_sha: "322f140154c820fcb83c3d24cfe42c9ec70dd1a1834163306a7338136e4f1eaa", dict_sha: "a88071c68c01707489baa79ebe0405b7beb5cca229f4fc94cc3ef992328802d7", size: 13448703 },
    Pack { id: "thai", name: "Thai", version: "PP-OCRv5", rec_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/thai/rec.onnx", dict_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/thai/dict.txt", rec_sha: "2b6e56b1872200349e227574c25aeb0e0f9af9b8356e9ff5f75ac543a535669a", dict_sha: "57f5406f94bb6688fb7077f7be65f08bbd71cecf48c01ea26c522cb5c4836b7a", size: 7875247 },
    Pack { id: "arabic", name: "Arabic, Persian, Urdu", version: "PP-OCRv3", rec_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/arabic/rec.onnx", dict_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/arabic/dict.txt", rec_sha: "7982d371612785238fd99080cff36354deaec84fdc6ff7da9c82af4243fa0c9a", dict_sha: "637c27c88512c22089bef927b34ada08f748dc132ac70facd68d8202384c2726", size: 8979069 },
    Pack { id: "hindi", name: "Devanagari (Hindi, Marathi, Nepali)", version: "PP-OCRv3", rec_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/hindi/rec.onnx", dict_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/hindi/dict.txt", rec_sha: "43df175fa3c877fbf7bcc4e5bd1e203e24ec450cd3ea96c9e802c86e39a4d4cf", dict_sha: "b5f1be6d8bbff1a19fb96c5d4ca96a423380234bb7d2ce0e07b5838adb4d18ea", size: 8980732 },
    Pack { id: "tamil", name: "Tamil", version: "PP-OCRv3", rec_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/tamil/rec.onnx", dict_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/tamil/dict.txt", rec_sha: "fba9a00af746c8f3ef4f091cf966880222cd7245a60f6a953670593630c0ca4f", dict_sha: "e93e694814afd9ff1e918b6f4bb4267fb4c65a9344ee5d7464f9135b90c0a270", size: 8970436 },
    Pack { id: "telugu", name: "Telugu", version: "PP-OCRv3", rec_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/telugu/rec.onnx", dict_src: "monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/telugu/dict.txt", rec_sha: "669946d9ad4de93e8d1b13f7e72c59cc2cc2de91bb24e22aad7503a6cc5757ee", dict_sha: "ee9946a60d7701977474e89883694a4ca20eaa3868a23334bf7940dcd008f0f9", size: 8976493 },
];

pub fn find(id: &str) -> Result<&'static Pack, String> {
    PACKS.iter().find(|p| p.id == id).ok_or_else(|| format!("Unknown OCR pack: {id}"))
}

pub fn paths(dir: &Path, id: &str) -> (PathBuf, PathBuf) {
    if id == "latin" { return (dir.join("latin-rec.onnx"), dir.join("latin-dict.txt")); }
    let d = dir.join("packs").join(id);
    (d.join("rec.onnx"), d.join("dict.txt"))
}

pub fn installed(dir: &Path, id: &str) -> bool {
    let (r, d) = paths(dir, id);
    std::fs::metadata(r).map(|m| m.len()).unwrap_or(0) >= MIN_MODEL_BYTES && std::fs::metadata(d).map(|m| m.len()).unwrap_or(0) > 0
}

pub fn sha_file(p: &Path) -> Result<String, String> {
    let mut f = std::fs::File::open(p).map_err(|e| e.to_string())?;
    let mut h = Sha256::new();
    let mut buf = vec![0u8; 1 << 16];
    loop { let n = f.read(&mut buf).map_err(|e| e.to_string())?; if n == 0 { break; } h.update(&buf[..n]); }
    Ok(h.finalize().iter().map(|b| format!("{b:02x}")).collect())
}

pub fn list(dir: &Path) -> serde_json::Value {
    serde_json::Value::Array(PACKS.iter().map(|p| serde_json::json!({
        "id": p.id, "name": p.name, "version": p.version, "size": p.size, "installed": installed(dir, p.id)
    })).collect())
}

fn agent_for(family: ureq::config::IpFamily) -> ureq::Agent {
    let tls = ureq::tls::TlsConfig::builder().provider(ureq::tls::TlsProvider::NativeTls).build();
    ureq::Agent::config_builder()
        .tls_config(tls)
        .ip_family(family)
        .timeout_connect(Some(Duration::from_secs(15)))
        .timeout_global(Some(Duration::from_secs(120)))
        .build().into()
}

/// Download one file and verify its SHA-256. IPv4 is tried first because some
/// networks advertise IPv6 routes that reset the connection.
pub fn fetch(src: &str, sha: &str, dst: &Path) -> Result<u64, String> {
    if let Some(parent) = dst.parent() { std::fs::create_dir_all(parent).map_err(|e| e.to_string())?; }
    let tmp = dst.with_extension("part");
    let mut errors = Vec::new();
    let attempts = [
        ("https://huggingface.co", ureq::config::IpFamily::Ipv4Only),
        ("https://huggingface.co", ureq::config::IpFamily::Any),
        ("https://hf-mirror.com", ureq::config::IpFamily::Ipv4Only),
        ("https://huggingface.co", ureq::config::IpFamily::Ipv4Only),
    ];
    for (host, family) in attempts {
        let agent = agent_for(family);
        let url = format!("{host}/{src}");
        let r = (|| -> Result<u64, String> {
            let resp = agent.get(&url).header("User-Agent", "HexPad-OCR/2.8.0").call().map_err(|e| format!("HTTP error: {e}"))?;
            let mut reader = resp.into_body().into_reader();
            let mut file = std::fs::File::create(&tmp).map_err(|e| format!("Cannot create {}: {e}", tmp.display()))?;
            let n = std::io::copy(&mut reader, &mut file).map_err(|e| format!("stream error: {e}"))?;
            file.flush().map_err(|e| e.to_string())?;
            drop(file);
            let got = sha_file(&tmp)?;
            if got != sha { return Err(format!("checksum mismatch ({got})")); }
            let _ = std::fs::remove_file(dst);
            std::fs::rename(&tmp, dst).map_err(|e| format!("Cannot finalize {}: {e}", dst.display()))?;
            Ok(n)
        })();
        match r { Ok(n) => return Ok(n), Err(e) => { let _ = std::fs::remove_file(&tmp); errors.push(format!("{url}: {e}")); } }
    }
    Err(format!("All OCR model mirrors failed: {}", errors.join(" | ")))
}

pub fn ensure_det(dir: &Path) -> Result<(), String> {
    let det = dir.join("text-detection.rten");
    if std::fs::metadata(&det).map(|m| m.len()).unwrap_or(0) < MIN_MODEL_BYTES { fetch(DET_SRC, DET_SHA, &det)?; }
    Ok(())
}

pub fn download(dir: &Path, id: &str, force: bool) -> Result<(), String> {
    let p = find(id)?;
    let (r, d) = paths(dir, id);
    if force || sha_file(&r).ok().as_deref() != Some(p.rec_sha) { fetch(p.rec_src, p.rec_sha, &r)?; }
    if force || sha_file(&d).ok().as_deref() != Some(p.dict_sha) { fetch(p.dict_src, p.dict_sha, &d)?; }
    let _ = ensure_det(dir);
    Ok(())
}

pub fn remove(dir: &Path, id: &str) -> Result<(), String> {
    find(id)?;
    let (r, d) = paths(dir, id);
    let _ = std::fs::remove_file(r);
    let _ = std::fs::remove_file(d);
    if id != "latin" { let _ = std::fs::remove_dir(dir.join("packs").join(id)); }
    Ok(())
}

/// Offline install from a .zip pack (rec.onnx + dict.txt) or from a rec.onnx next to its dict.txt.
pub fn import(dir: &Path, src: &Path) -> Result<String, String> {
    let stage = dir.join("packs").join(".staging");
    let _ = std::fs::remove_dir_all(&stage);
    std::fs::create_dir_all(&stage).map_err(|e| e.to_string())?;
    let res = (|| -> Result<String, String> {
        let (sr, sd, sdet) = (stage.join("rec.onnx"), stage.join("dict.txt"), stage.join("det.rten"));
        let ext = src.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
        if ext == "onnx" {
            std::fs::copy(src, &sr).map_err(|e| e.to_string())?;
            let parent = src.parent().unwrap_or(Path::new("."));
            let dict = std::fs::read_dir(parent).map_err(|e| e.to_string())?.flatten().map(|e| e.path())
                .find(|p| p.extension().and_then(|e| e.to_str()) == Some("txt") && p.file_name().and_then(|n| n.to_str()).unwrap_or("").to_lowercase().contains("dict"))
                .ok_or("No dict.txt found next to the .onnx file")?;
            std::fs::copy(dict, &sd).map_err(|e| e.to_string())?;
        } else {
            let f = std::fs::File::open(src).map_err(|e| e.to_string())?;
            let mut z = zip::ZipArchive::new(f).map_err(|e| format!("Not a valid OCR pack: {e}"))?;
            for i in 0..z.len() {
                let mut e = z.by_index(i).map_err(|e| e.to_string())?;
                let name = e.name().map_err(|e| e.to_string())?.to_lowercase();
                let dst = if name.ends_with(".onnx") { &sr } else if name.ends_with(".txt") && name.contains("dict") { &sd } else if name.ends_with(".rten") { &sdet } else { continue };
                let mut out = std::fs::File::create(dst).map_err(|e| e.to_string())?;
                std::io::copy(&mut (&mut e).take(300 << 20), &mut out).map_err(|e| e.to_string())?;
            }
        }
        if !sr.exists() || !sd.exists() { return Err("OCR pack must contain rec.onnx and dict.txt".into()); }
        let rs = sha_file(&sr)?;
        let p = PACKS.iter().find(|p| p.rec_sha == rs).ok_or("Unknown OCR model (checksum not recognized)")?;
        if sha_file(&sd)? != p.dict_sha { return Err("Dictionary checksum mismatch".into()); }
        let (r, d) = paths(dir, p.id);
        std::fs::create_dir_all(r.parent().unwrap()).map_err(|e| e.to_string())?;
        let _ = std::fs::remove_file(&r); let _ = std::fs::remove_file(&d);
        std::fs::rename(&sr, &r).map_err(|e| e.to_string())?;
        std::fs::rename(&sd, &d).map_err(|e| e.to_string())?;
        if sdet.exists() && sha_file(&sdet)? == DET_SHA { let _ = std::fs::copy(&sdet, dir.join("text-detection.rten")); }
        Ok(p.id.to_string())
    })();
    let _ = std::fs::remove_dir_all(&stage);
    res
}

pub fn export(dir: &Path, id: &str, dst: &Path) -> Result<(), String> {
    find(id)?;
    if !installed(dir, id) { return Err("Pack is not installed".into()); }
    let (r, d) = paths(dir, id);
    let mut z = zip::ZipWriter::new(std::fs::File::create(dst).map_err(|e| e.to_string())?);
    let opt = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
    let mut items = vec![("rec.onnx", r), ("dict.txt", d)];
    let det = dir.join("text-detection.rten");
    if det.exists() { items.push(("text-detection.rten", det)); }
    for (n, p) in items {
        z.start_file(n, opt).map_err(|e| e.to_string())?;
        std::io::copy(&mut std::fs::File::open(p).map_err(|e| e.to_string())?, &mut z).map_err(|e| e.to_string())?;
    }
    z.finish().map_err(|e| e.to_string())?;
    Ok(())
}

/// PaddleOCR emits Arabic in visual order; convert back to logical order keeping LTR runs intact.
pub fn rtl_fix(s: &str) -> String {
    let mut runs: Vec<String> = Vec::new();
    let mut ltr = String::new();
    for c in s.chars() {
        if c.is_ascii_alphanumeric() || " :*./%+-".contains(c) && !ltr.is_empty() && c != ' ' { ltr.push(c); }
        else { if !ltr.is_empty() { runs.push(std::mem::take(&mut ltr)); } runs.push(c.to_string()); }
    }
    if !ltr.is_empty() { runs.push(ltr); }
    runs.reverse();
    runs.concat()
}
