use base64::Engine as _;
use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

/* ============================================================================
 * CROSS-PLATFORM LOCAL OCR HELPER v2.5.0 — Pure-Rust ocrs + rten + image
 * (Identical on Windows, macOS, Linux; optional local tesseract fallback)
 * ============================================================================ */

const OCR_DET_URLS: &[&str] = &[
    "https://huggingface.co/robertknight/ocrs/resolve/main/text-detection-ssfbcj81.rten",
    "https://hf-mirror.com/robertknight/ocrs/resolve/main/text-detection-ssfbcj81.rten",
];
const OCR_REC_URLS: &[&str] = &[
    "https://huggingface.co/robertknight/ocrs/resolve/main/text-rec-checkpoint-s52qdbqt.rten",
    "https://hf-mirror.com/robertknight/ocrs/resolve/main/text-rec-checkpoint-s52qdbqt.rten",
];
const MIN_MODEL_BYTES: u64 = 100_000;

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct OcrStatus {
    pub engine: String,
    pub platform: String,
    pub models_dir: String,
    pub detection_ready: bool,
    pub recognition_ready: bool,
    pub models_ready: bool,
    pub detection_size: u64,
    pub recognition_size: u64,
    pub tesseract_available: bool,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct OcrResult {
    pub engine_used: String,
    pub text: String,
    pub lines: Vec<String>,
    pub line_count: usize,
    pub word_count: usize,
    pub width: u32,
    pub height: u32,
    pub elapsed_ms: u64,
}

pub fn ocr_models_dir_for(base_dir: &Path) -> PathBuf {
    base_dir.join("ocr-models")
}

fn check_tesseract_cli() -> bool {
    std::process::Command::new("tesseract")
        .arg("--version")
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

pub fn compute_ocr_status(base_dir: &Path) -> OcrStatus {
    let dir = ocr_models_dir_for(base_dir);
    let det_path = dir.join("text-detection.rten");
    let rec_path = dir.join("text-recognition.rten");
    let det_size = std::fs::metadata(&det_path).map(|m| m.len()).unwrap_or(0);
    let rec_size = std::fs::metadata(&rec_path).map(|m| m.len()).unwrap_or(0);
    let det_ok = det_size >= MIN_MODEL_BYTES;
    let rec_ok = rec_size >= MIN_MODEL_BYTES;
    OcrStatus {
        engine: "ocrs 0.14 (Pure-Rust Neural OCR via rten)".to_string(),
        platform: std::env::consts::OS.to_string(),
        models_dir: dir.to_string_lossy().to_string(),
        detection_ready: det_ok,
        recognition_ready: rec_ok,
        models_ready: det_ok && rec_ok,
        detection_size: det_size,
        recognition_size: rec_size,
        tesseract_available: check_tesseract_cli(),
    }
}

fn download_from_mirrors(urls: &[&str], dest: &Path) -> Result<u64, String> {
    if let Some(parent) = dest.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("Cannot create OCR models directory: {e}"))?;
    }
    let tls = ureq::tls::TlsConfig::builder()
        .provider(ureq::tls::TlsProvider::NativeTls)
        .build();
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .tls_config(tls)
        .timeout_global(Some(Duration::from_secs(240)))
        .timeout_connect(Some(Duration::from_secs(20)))
        .max_redirects(10)
        .user_agent("HexPad-OCR/2.5.0")
        .build()
        .into();

    let mut errors: Vec<String> = Vec::new();
    for url in urls {
        let tmp = dest.with_extension("rten.tmp");
        let _ = std::fs::remove_file(&tmp);
        match agent.get(*url).call() {
            Ok(resp) => {
                let mut reader = resp.into_body().into_reader();
                let mut file = match std::fs::File::create(&tmp) {
                    Ok(f) => f,
                    Err(e) => {
                        errors.push(format!("Cannot create temp file for {url}: {e}"));
                        continue;
                    }
                };
                match std::io::copy(&mut reader, &mut file) {
                    Ok(copied) if copied >= MIN_MODEL_BYTES => {
                        if let Err(e) = file.flush() {
                            let _ = std::fs::remove_file(&tmp);
                            errors.push(format!("Flush error for {url}: {e}"));
                            continue;
                        }
                        drop(file);
                        if dest.exists() {
                            let _ = std::fs::remove_file(dest);
                        }
                        if let Err(e) = std::fs::rename(&tmp, dest) {
                            let _ = std::fs::remove_file(&tmp);
                            errors.push(format!("Rename model file failed: {e}"));
                            continue;
                        }
                        return Ok(copied);
                    }
                    Ok(copied) => {
                        drop(file);
                        let _ = std::fs::remove_file(&tmp);
                        errors.push(format!(
                            "Downloaded file from {url} too small ({copied} bytes)"
                        ));
                    }
                    Err(e) => {
                        drop(file);
                        let _ = std::fs::remove_file(&tmp);
                        errors.push(format!("Stream error from {url}: {e}"));
                    }
                }
            }
            Err(e) => {
                errors.push(format!("HTTP error for {url}: {e}"));
            }
        }
    }
    Err(format!("All OCR model mirrors failed: {}", errors.join(" | ")))
}

fn run_ocr_on_bytes(img_bytes: &[u8], base_dir: &Path) -> Result<OcrResult, String> {
    let start = std::time::Instant::now();
    let dyn_img = image::load_from_memory(img_bytes)
        .map_err(|e| format!("Unsupported or invalid image: {e}"))?;
    let rgb = dyn_img.to_rgb8();
    let (width, height) = rgb.dimensions();

    let dir = ocr_models_dir_for(base_dir);
    let det_path = dir.join("text-detection.rten");
    let rec_path = dir.join("text-recognition.rten");

    if det_path.exists() && rec_path.exists() {
        let det_model = rten::Model::load_file(&det_path)
            .map_err(|e| format!("Failed to load detection model: {e}"))?;
        let rec_model = rten::Model::load_file(&rec_path)
            .map_err(|e| format!("Failed to load recognition model: {e}"))?;

        let engine = ocrs::OcrEngine::new(ocrs::OcrEngineParams {
            detection_model: Some(det_model),
            recognition_model: Some(rec_model),
            ..Default::default()
        })
        .map_err(|e| format!("OCR engine init failed: {e}"))?;

        let img_source = ocrs::ImageSource::from_bytes(rgb.as_raw(), (width, height))
            .map_err(|e| format!("OCR image prepare failed: {e}"))?;
        let ocr_input = engine
            .prepare_input(img_source)
            .map_err(|e| format!("OCR input error: {e}"))?;

        let word_rects = engine
            .detect_words(&ocr_input)
            .map_err(|e| format!("OCR detection error: {e}"))?;
        let line_rects = engine.find_text_lines(&ocr_input, &word_rects);
        let line_texts = engine
            .recognize_text(&ocr_input, &line_rects)
            .map_err(|e| format!("OCR recognition error: {e}"))?;

        let lines: Vec<String> = line_texts
            .into_iter()
            .flatten()
            .map(|l| l.to_string().trim().to_string())
            .filter(|s| !s.is_empty())
            .collect();
        let line_count = lines.len();
        let text = lines.join("\n");
        let word_count = text.split_whitespace().count();
        return Ok(OcrResult {
            engine_used: "ocrs (Neural CPU, 100% offline)".to_string(),
            text,
            lines,
            line_count,
            word_count,
            width,
            height,
            elapsed_ms: start.elapsed().as_millis() as u64,
        });
    }

    if check_tesseract_cli() {
        let tmp_png = std::env::temp_dir().join(format!("hexpad-ocr-{}.png", std::process::id()));
        dyn_img
            .save(&tmp_png)
            .map_err(|e| format!("Temp PNG save failed: {e}"))?;
        let out = std::process::Command::new("tesseract")
            .arg(&tmp_png)
            .arg("stdout")
            .output()
            .map_err(|e| format!("Tesseract failed: {e}"))?;
        let _ = std::fs::remove_file(&tmp_png);
        if out.status.success() {
            let text = String::from_utf8_lossy(&out.stdout).trim().to_string();
            let lines: Vec<String> = text
                .lines()
                .map(|l| l.trim().to_string())
                .filter(|s| !s.is_empty())
                .collect();
            let line_count = lines.len();
            let word_count = text.split_whitespace().count();
            return Ok(OcrResult {
                engine_used: "tesseract (Local CLI fallback)".to_string(),
                text,
                lines,
                line_count,
                word_count,
                width,
                height,
                elapsed_ms: start.elapsed().as_millis() as u64,
            });
        }
    }

    Err("Local OCR models are not cached yet. Click 'Download Models' once (~12 MB) to enable 100% offline neural OCR.".to_string())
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
    std::io::stdin()
        .read_to_string(&mut buf)
        .map_err(|e| format!("stdin read error: {e}"))?;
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

fn resolve_base(req: &HelperReq) -> PathBuf {
    if !req.app_dir.trim().is_empty() {
        PathBuf::from(&req.app_dir)
    } else if let Ok(local) = std::env::var("LOCALAPPDATA") {
        PathBuf::from(local).join("HexPad")
    } else if let Ok(home) = std::env::var("HOME") {
        PathBuf::from(home).join(".local").join("share").join("hexpad")
    } else {
        std::env::temp_dir().join("hexpad-ocr")
    }
}

fn dispatch(req: HelperReq) -> Result<serde_json::Value, String> {
    let base = resolve_base(&req);
    match req.action.as_str() {
        "status" => {
            let st = compute_ocr_status(&base);
            serde_json::to_value(st).map_err(|e| e.to_string())
        }
        "download_models" => {
            let force = req.payload.get("force").and_then(|v| v.as_bool()).unwrap_or(false);
            let dir = ocr_models_dir_for(&base);
            let det_path = dir.join("text-detection.rten");
            let rec_path = dir.join("text-recognition.rten");
            if force || !det_path.exists() || std::fs::metadata(&det_path).map(|m| m.len()).unwrap_or(0) < MIN_MODEL_BYTES {
                download_from_mirrors(OCR_DET_URLS, &det_path)?;
            }
            if force || !rec_path.exists() || std::fs::metadata(&rec_path).map(|m| m.len()).unwrap_or(0) < MIN_MODEL_BYTES {
                download_from_mirrors(OCR_REC_URLS, &rec_path)?;
            }
            let st = compute_ocr_status(&base);
            serde_json::to_value(st).map_err(|e| e.to_string())
        }
        "recognize_file" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let bytes = std::fs::read(path).map_err(|e| format!("Cannot read image {path}: {e}"))?;
            let res = run_ocr_on_bytes(&bytes, &base)?;
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "recognize_base64" => {
            let b64 = req.payload.get("base64_data").and_then(|v| v.as_str()).ok_or("Missing base64_data")?;
            let raw = b64.split_once(',').map(|(_, b)| b).unwrap_or(b64);
            let bytes = base64::engine::general_purpose::STANDARD
                .decode(raw.trim())
                .map_err(|e| format!("Invalid base64 image data: {e}"))?;
            let res = run_ocr_on_bytes(&bytes, &base)?;
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        other => Err(format!("Unknown ocr action: {other}")),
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
    fn ocr_status_and_model_paths_offline() {
        let tmp = std::env::temp_dir().join(format!("hexpad-ocr-helper-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).unwrap();
        let st = compute_ocr_status(&tmp);
        assert!(st.engine.contains("ocrs"));
        assert!(!st.models_ready);
        assert!(st.models_dir.ends_with("ocr-models"));
        let _ = std::fs::remove_dir_all(&tmp);
    }
}
