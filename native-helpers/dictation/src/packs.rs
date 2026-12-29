// Offline Whisper model packs for dictation.
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

pub struct Pack { pub id: &'static str, pub name: &'static str, pub file: &'static str, pub sha: &'static str, pub size: u64 }
const HF_REV: &str = "5359861c739e955e79d9a303bcbc70fb988958b1";
pub const PACKS: &[Pack] = &[
    Pack { id: "tiny", name: "Whisper Tiny (fastest)", file: "ggml-tiny-q5_1.bin", sha: "818710568da3ca15689e31a743197b520007872ff9576237bda97bd1b469c3d7", size: 32152673 },
    Pack { id: "base", name: "Whisper Base (balanced)", file: "ggml-base-q5_1.bin", sha: "422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898", size: 59707625 },
    Pack { id: "small", name: "Whisper Small (most accurate)", file: "ggml-small-q5_1.bin", sha: "ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb", size: 190085487 },
];

pub fn find(id: &str) -> Result<&'static Pack, String> { PACKS.iter().find(|p| p.id == id).ok_or_else(|| format!("Unknown speech pack: {id}")) }
pub fn path(dir: &Path, p: &Pack) -> PathBuf { dir.join(p.file) }
pub fn installed(dir: &Path, id: &str) -> bool { find(id).map(|p| std::fs::metadata(path(dir, p)).map(|m| m.len() == p.size).unwrap_or(false)).unwrap_or(false) }

pub fn sha_file(p: &Path) -> Result<String, String> {
    let mut f = std::fs::File::open(p).map_err(|e| e.to_string())?;
    let mut h = Sha256::new();
    let mut buf = vec![0u8; 1 << 16];
    loop { let n = f.read(&mut buf).map_err(|e| e.to_string())?; if n == 0 { break; } h.update(&buf[..n]); }
    Ok(h.finalize().iter().map(|b| format!("{b:02x}")).collect())
}

pub fn status(dir: &Path) -> serde_json::Value {
    serde_json::json!({
        "engine": { "name": "whisper.cpp", "version": whisper_rs::WHISPER_CPP_VERSION },
        "packs": PACKS.iter().map(|p| serde_json::json!({"id": p.id, "name": p.name, "model": p.file, "size": p.size, "installed": installed(dir, p.id)})).collect::<Vec<_>>(),
    })
}

fn agent_for(family: ureq::config::IpFamily) -> ureq::Agent {
    let tls = ureq::tls::TlsConfig::builder().provider(ureq::tls::TlsProvider::NativeTls).build();
    ureq::Agent::config_builder().tls_config(tls).ip_family(family)
        .timeout_connect(Some(Duration::from_secs(15))).timeout_global(Some(Duration::from_secs(200))).build().into()
}

/// Downloads with IPv4 first, then falls back to mirror servers; every result is SHA-256 verified.
pub fn fetch(urls: &[String], sha: &str, dst: &Path) -> Result<(), String> {
    let tmp = dst.with_extension("part");
    let mut errors = Vec::new();
    let mut attempts: Vec<(&String, ureq::config::IpFamily)> = vec![(&urls[0], ureq::config::IpFamily::Ipv4Only), (&urls[0], ureq::config::IpFamily::Any)];
    for u in &urls[1..] { attempts.push((u, ureq::config::IpFamily::Ipv4Only)); }
    for (url, fam) in attempts {
        let r = (|| -> Result<(), String> {
            let resp = agent_for(fam).get(url).header("User-Agent", "HexPad-Dictation/1.0.0").call().map_err(|e| format!("HTTP error: {e}"))?;
            let mut reader = resp.into_body().into_reader();
            let mut file = std::fs::File::create(&tmp).map_err(|e| e.to_string())?;
            std::io::copy(&mut reader, &mut file).map_err(|e| format!("stream error: {e}"))?;
            file.flush().map_err(|e| e.to_string())?;
            drop(file);
            let got = sha_file(&tmp)?;
            if got != sha { return Err(format!("checksum mismatch ({got})")); }
            let _ = std::fs::remove_file(dst);
            std::fs::rename(&tmp, dst).map_err(|e| e.to_string())
        })();
        match r { Ok(()) => return Ok(()), Err(e) => { let _ = std::fs::remove_file(&tmp); errors.push(format!("{url}: {e}")); } }
    }
    Err(format!("All download mirrors failed: {}", errors.join(" | ")))
}

pub fn download(dir: &Path, id: &str) -> Result<(), String> {
    let p = find(id)?;
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let hf = format!("ggerganov/whisper.cpp/resolve/{HF_REV}/{}", p.file);
    fetch(&[format!("https://huggingface.co/{hf}"), format!("https://hf-mirror.com/{hf}")], p.sha, &path(dir, p))
}

pub fn remove(dir: &Path, id: &str) -> Result<(), String> {
    let f = path(dir, find(id)?);
    if f.exists() { std::fs::remove_file(f).map_err(|e| e.to_string())?; }
    Ok(())
}

/// Offline install from a .zip speech pack or a raw Whisper .bin model.
pub fn import(dir: &Path, src: &Path) -> Result<String, String> {
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let stage = dir.join(".staging");
    let res = (|| {
        let ext = src.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
        if ext == "bin" { std::fs::copy(src, &stage).map_err(|e| e.to_string())?; } else {
            let mut z = zip::ZipArchive::new(std::fs::File::open(src).map_err(|e| e.to_string())?).map_err(|e| format!("Not a valid speech pack: {e}"))?;
            let mut found = false;
            for i in 0..z.len() {
                let mut e = z.by_index(i).map_err(|e| e.to_string())?;
                if !e.name().map_err(|e| e.to_string())?.to_lowercase().ends_with(".bin") { continue; }
                let mut o = std::fs::File::create(&stage).map_err(|e| e.to_string())?;
                std::io::copy(&mut (&mut e).take(400 << 20), &mut o).map_err(|e| e.to_string())?;
                found = true; break;
            }
            if !found { return Err("Speech pack contains no model".to_string()); }
        }
        let h = sha_file(&stage)?;
        let p = PACKS.iter().find(|p| p.sha == h).ok_or("Unknown speech model (checksum not recognized)")?;
        let dst = path(dir, p);
        let _ = std::fs::remove_file(&dst);
        std::fs::rename(&stage, &dst).map_err(|e| e.to_string())?;
        Ok(p.id.to_string())
    })();
    let _ = std::fs::remove_file(&stage);
    res
}

pub fn export(dir: &Path, id: &str, dst: &Path) -> Result<(), String> {
    let p = find(id)?;
    if !installed(dir, id) { return Err("Pack is not installed".into()); }
    let mut z = zip::ZipWriter::new(std::fs::File::create(dst).map_err(|e| e.to_string())?);
    z.start_file(p.file, zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored)).map_err(|e| e.to_string())?;
    std::io::copy(&mut std::fs::File::open(path(dir, p)).map_err(|e| e.to_string())?, &mut z).map_err(|e| e.to_string())?;
    z.finish().map_err(|e| e.to_string())?;
    Ok(())
}
