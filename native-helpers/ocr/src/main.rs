use base64::Engine as _;
use image::{imageops, DynamicImage, GenericImageView, Rgb, RgbImage};
use std::time::Duration;
use serde::{Deserialize, Serialize};
use std::io::{Cursor, Read};
use std::path::{Path, PathBuf};
use tract_onnx::prelude::*;
use tract_onnx::tract_hir::infer::Factoid;
use tract_onnx::tract_hir::internal::DimLike;

/* ============================================================================
 * CROSS-PLATFORM LOCAL OCR HELPER v2.6.0
 * - Pure-Rust Smart Image Preprocessing (Auto Dark-Mode Invert, Smart Upscale,
 *   Percentile Contrast Stretch, Unsharp Mask, White Border Padding)
 * - Primary Engine: ocrs DBNet Detection + PP-OCRv5 Latin Mobile ONNX (tract-onnx)
 *   -> Full German (ÄÖÜäöüß€) & 32 Latin languages, 100% offline, 0 external DLLs
 * - Fallback Engine: ocrs rten recognition / local tesseract CLI
 * - Cross-Platform RAM-only Screen Capture (xcap) — Zero Disk Writes!
 * ============================================================================ */

mod packs;

const MIN_MODEL_BYTES: u64 = 100_000;

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct OcrStatus {
    pub engine: String,
    pub platform: String,
    pub models_dir: String,
    pub detection_ready: bool,
    pub recognition_ready: bool,
    pub latin_rec_ready: bool,
    pub models_ready: bool,
    pub detection_size: u64,
    pub recognition_size: u64,
    pub tesseract_available: bool,
    pub screen_capture_supported: bool,
    pub packs: serde_json::Value,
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
    pub dark_mode_inverted: bool,
    pub scale_factor: f32,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct ScreenCaptureResult {
    pub width: u32,
    pub height: u32,
    pub monitor_name: String,
    pub base64_png: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct MonitorCaptureFrame {
    pub index: usize,
    pub name: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub scale_factor: f32,
    pub is_primary: bool,
    pub base64_png: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct MultiScreenCaptureResult {
    pub monitors: Vec<MonitorCaptureFrame>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct CropPngResult {
    pub width: u32,
    pub height: u32,
    pub base64_png: String,
}

fn ocr_models_dir_for(base: &Path) -> PathBuf {
    let dir = base.join("ocr-models");
    let _ = std::fs::create_dir_all(&dir);
    dir
}

fn check_tesseract_cli() -> bool {
    let mut cmd = std::process::Command::new("tesseract");
    cmd.arg("--version");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    cmd.output().map(|o| o.status.success()).unwrap_or(false)
}

fn compute_ocr_status(base: &Path) -> OcrStatus {
    let dir = ocr_models_dir_for(base);
    let det = dir.join("text-detection.rten");
    let latin_rec = dir.join("latin-rec.onnx");
    let latin_dict = dir.join("latin-dict.txt");
    let legacy_rec = dir.join("text-recognition.rten");

    let det_sz = std::fs::metadata(&det).map(|m| m.len()).unwrap_or(0);
    let latin_sz = std::fs::metadata(&latin_rec).map(|m| m.len()).unwrap_or(0);
    let dict_ok = std::fs::metadata(&latin_dict).map(|m| m.len()).unwrap_or(0) > 100;
    let legacy_sz = std::fs::metadata(&legacy_rec).map(|m| m.len()).unwrap_or(0);

    let det_ok = det_sz >= MIN_MODEL_BYTES;
    let latin_ok = latin_sz >= MIN_MODEL_BYTES && dict_ok;
    let any_pack = packs::PACKS.iter().any(|p| packs::installed(&dir, p.id));
    let rec_ok = latin_ok || any_pack || legacy_sz >= MIN_MODEL_BYTES;
    let rec_sz = if latin_ok { latin_sz } else { legacy_sz };

    let engine = if latin_ok {
        "PP-OCRv5 Latin + ocrs DBNet (Pure-Rust Neural CPU, 32 Latin Languages incl. DE/EN)".to_string()
    } else {
        "ocrs Neural CPU (rten) — click Download/Update Models for PP-OCRv5 Latin (DE/EN)".to_string()
    };

    OcrStatus {
        engine,
        platform: std::env::consts::OS.to_string(),
        models_dir: dir.to_string_lossy().to_string(),
        detection_ready: det_ok,
        recognition_ready: rec_ok,
        latin_rec_ready: latin_ok,
        models_ready: (det_ok || any_pack) && rec_ok,
        detection_size: det_sz,
        recognition_size: rec_sz,
        tesseract_available: check_tesseract_cli(),
        screen_capture_supported: true,
        packs: packs::list(&dir),
    }
}

/* ---------- Smart Pure-Rust Image Preprocessing ---------- */

struct Preprocessed {
    rgb: RgbImage,
    dark_mode_inverted: bool,
    scale_factor: f32,
}

fn preprocess_for_ocr(dyn_img: &DynamicImage) -> Preprocessed {
    let mut rgb = dyn_img.to_rgb8();
    let (orig_w, orig_h) = rgb.dimensions();

    // 1. Auto Dark-Mode Detection: check mean luminance of border pixels + overall pixels
    let mut border_sum: u64 = 0;
    let mut border_cnt: u64 = 0;
    let step_x = (orig_w / 64).max(1);
    let step_y = (orig_h / 64).max(1);
    for x in (0..orig_w).step_by(step_x as usize) {
        for &y in &[0u32, orig_h.saturating_sub(1)] {
            let p = rgb.get_pixel(x, y);
            border_sum += (299 * p[0] as u64 + 587 * p[1] as u64 + 114 * p[2] as u64) / 1000;
            border_cnt += 1;
        }
    }
    for y in (0..orig_h).step_by(step_y as usize) {
        for &x in &[0u32, orig_w.saturating_sub(1)] {
            let p = rgb.get_pixel(x, y);
            border_sum += (299 * p[0] as u64 + 587 * p[1] as u64 + 114 * p[2] as u64) / 1000;
            border_cnt += 1;
        }
    }
    let mut all_sum: u64 = 0;
    let mut all_cnt: u64 = 0;
    for y in (0..orig_h).step_by((orig_h / 48).max(1) as usize) {
        for x in (0..orig_w).step_by((orig_w / 48).max(1) as usize) {
            let p = rgb.get_pixel(x, y);
            all_sum += (299 * p[0] as u64 + 587 * p[1] as u64 + 114 * p[2] as u64) / 1000;
            all_cnt += 1;
        }
    }
    let border_luma = if border_cnt > 0 { border_sum / border_cnt } else { 255 };
    let all_luma = if all_cnt > 0 { all_sum / all_cnt } else { 255 };
    let dark_mode_inverted = border_luma < 115 && all_luma < 128;

    if dark_mode_inverted {
        for px in rgb.pixels_mut() {
            px[0] = 255 - px[0];
            px[1] = 255 - px[1];
            px[2] = 255 - px[2];
        }
    }

    // 2. Smart Upscaling for small UI screenshots & tight screen snips
    let min_dim = orig_w.min(orig_h);
    let max_dim = orig_w.max(orig_h);
    let mut scale_factor: f32 = if min_dim < 480 || max_dim < 900 {
        2.0
    } else {
        1.0
    };
    if (max_dim as f32) * scale_factor > 2800.0 {
        scale_factor = (2800.0 / (max_dim as f32)).max(1.0);
    }

    if scale_factor > 1.05 {
        let nw = ((orig_w as f32) * scale_factor).round() as u32;
        let nh = ((orig_h as f32) * scale_factor).round() as u32;
        rgb = imageops::resize(&rgb, nw.max(1), nh.max(1), imageops::FilterType::CatmullRom);
    } else {
        scale_factor = 1.0;
    }

    // 3. Gentle percentile contrast stretch (1%..99%) so low-contrast UI text becomes crisp
    let mut hist = [0u32; 256];
    for px in rgb.pixels() {
        let l = ((299 * px[0] as u32 + 587 * px[1] as u32 + 114 * px[2] as u32) / 1000).min(255);
        hist[l as usize] += 1;
    }
    let total_px = (rgb.width() as u64 * rgb.height() as u64).max(1);
    let lo_target = (total_px / 100).max(1);
    let hi_target = (total_px * 99 / 100).max(1);
    let mut acc = 0u64;
    let mut lo = 0u8;
    let mut hi = 255u8;
    for (i, &c) in hist.iter().enumerate() {
        acc += c as u64;
        if acc <= lo_target {
            lo = i as u8;
        }
        if acc >= hi_target {
            hi = i as u8;
            break;
        }
    }
    if hi > lo.saturating_add(24) && (lo > 8 || hi < 245) {
        let span = (hi - lo) as f32;
        for px in rgb.pixels_mut() {
            for c in 0..3 {
                let v = ((px[c].saturating_sub(lo) as f32) / span * 255.0).clamp(0.0, 255.0);
                px[c] = v as u8;
            }
        }
    }

    // 4. Gentle unsharp mask for anti-aliased UI fonts
    // Skip harsh unsharpen to preserve clean ClearType strokes for PP-OCRv5

    // 5. Add clean white border padding so text right at snip edges is always detected
    let pad: u32 = 32;
    let mut padded = RgbImage::from_pixel(rgb.width() + pad * 2, rgb.height() + pad * 2, Rgb([255, 255, 255]));
    imageops::overlay(&mut padded, &rgb, pad as i64, pad as i64);

    Preprocessed {
        rgb: padded,
        dark_mode_inverted,
        scale_factor,
    }
}

/* ---------- PP-OCRv5 Latin ONNX Recognition (tract-onnx, 100% Pure Rust) ---------- */

struct PpOcrLatinRec {
    model: TypedRunnableModel<TypedModel>,
    dict: Vec<String>,
    target_h: usize,
}

impl PpOcrLatinRec {
    fn load(rec_path: &Path, dict_path: &Path) -> Result<Self, String> {
        let raw_dict = std::fs::read_to_string(dict_path)
            .map_err(|e| format!("Cannot read OCR dictionary: {e}"))?;
        let mut dict: Vec<String> = Vec::with_capacity(520);
        // Index 0 is CTC blank
        dict.push(String::new());
        for line in raw_dict.lines() {
            dict.push(line.to_string());
        }
        // Space token at end if model has an extra class
        dict.push(" ".to_string());

        let mut onnx_bytes = std::fs::read(rec_path)
            .map_err(|e| format!("Cannot read ONNX file: {e}"))?;
        // Paddle2ONNX uses dotted symbol names like "DynamicDimension.0" which tract rejects;
        // replacing "." with "_" preserves exact protobuf string length.
        for i in 0..onnx_bytes.len().saturating_sub(17) {
            if &onnx_bytes[i..i + 17] == b"DynamicDimension." {
                onnx_bytes[i + 16] = b'_';
            }
        }
        let mut cur = Cursor::new(&onnx_bytes);
        let parsed = tract_onnx::onnx()
            .model_for_read(&mut cur)
            .map_err(|e| format!("ONNX load failed: {e}"))?;

        // Inspect input height from model fact (default 48 for PP-OCRv5)
        let target_h = parsed
            .input_fact(0)
            .ok()
            .and_then(|f| f.shape.dims().nth(2).and_then(|d| d.concretize()).and_then(|d| d.to_isize().ok().map(|v| v as usize)))
            .filter(|&h| h == 32 || h == 48)
            .unwrap_or(48);

        let runnable = parsed
            .into_optimized()
            .map_err(|e| format!("ONNX optimize failed: {e}"))?
            .into_runnable()
            .map_err(|e| format!("ONNX runnable failed: {e}"))?;

        Ok(Self {
            model: runnable,
            dict,
            target_h,
        })
    }

    /// Indic PP-OCRv3 models rarely emit spaces, so split the line on wide blank gaps.
    fn recognize_words(&self, crop: &RgbImage, gap: f32) -> Result<String, String> {
        let (cw, ch) = crop.dimensions();
        let ink: Vec<bool> = (0..cw).map(|x| (0..ch).any(|y| {
            let p = crop.get_pixel(x, y);
            (299 * p[0] as i32 + 587 * p[1] as i32 + 114 * p[2] as i32) / 1000 < 200
        })).collect();
        let Some(first) = ink.iter().position(|&b| b) else { return self.recognize_crop(crop) };
        let last = ink.iter().rposition(|&b| b).unwrap_or(first);
        let min_gap = ((ch as f32) * gap).max(4.0) as usize;
        let mut cuts = vec![0usize];
        let mut x = first;
        while x <= last {
            if !ink[x] {
                let s0 = x;
                while x <= last && !ink[x] { x += 1; }
                if x - s0 >= min_gap { cuts.push((s0 + x) / 2); }
            } else { x += 1; }
        }
        if cuts.len() == 1 { return self.recognize_crop(crop); }
        cuts.push(cw as usize);
        let mut words = Vec::new();
        for w in cuts.windows(2) {
            let sub = imageops::crop_imm(crop, w[0] as u32, 0, (w[1] - w[0]) as u32, ch).to_image();
            let t = self.recognize_crop(&sub)?;
            if !t.is_empty() { words.push(t); }
        }
        Ok(words.join(" "))
    }

    fn recognize_crop(&self, crop: &RgbImage) -> Result<String, String> {
        let (cw, ch) = crop.dimensions();
        if cw == 0 || ch == 0 {
            return Ok(String::new());
        }
        let th = self.target_h as u32;
        let ratio = (cw as f32) / (ch as f32);
        let tw = ((th as f32) * ratio).ceil().clamp(16.0, 2048.0) as u32;
        // Pad width to multiple of 4 for clean conv strides
        let tw_pad = ((tw + 3) / 4) * 4;

        let resized = imageops::resize(crop, tw, th, imageops::FilterType::CatmullRom);
        let mut data = vec![1.0f32; 3 * (th as usize) * (tw_pad as usize)];
        let plane = (th as usize) * (tw_pad as usize);

        for y in 0..th as usize {
            for x in 0..tw as usize {
                let p = resized.get_pixel(x as u32, y as u32);
                let idx = y * (tw_pad as usize) + x;
                // PaddleOCR normalization: (v / 255.0 - 0.5) / 0.5  in BGR/RGB (text is grayscale-dominant)
                data[idx] = (p[2] as f32 / 255.0 - 0.5) / 0.5;
                data[plane + idx] = (p[1] as f32 / 255.0 - 0.5) / 0.5;
                data[2 * plane + idx] = (p[0] as f32 / 255.0 - 0.5) / 0.5;
            }
        }

        let input = Tensor::from_shape(&[1, 3, th as usize, tw_pad as usize], &data)
            .map_err(|e| format!("Tensor shape error: {e}"))?;
        let outputs = self
            .model
            .run(tvec!(input.into()))
            .map_err(|e| format!("ONNX inference error: {e}"))?;

        let out_tensor = outputs[0]
            .to_array_view::<f32>()
            .map_err(|e| format!("ONNX output decode error: {e}"))?;
        let shape = out_tensor.shape();
        if shape.len() != 3 {
            return Err(format!("Unexpected ONNX rec output shape: {shape:?}"));
        }
        let seq_len = shape[1];
        let num_classes = shape[2];

        // CTC greedy decoding
        let mut prev_idx: usize = 0;
        let mut out_str = String::new();
        for t in 0..seq_len {
            let mut best_idx = 0usize;
            let mut best_val = f32::NEG_INFINITY;
            for c in 0..num_classes {
                let v = out_tensor[[0, t, c]];
                if v > best_val {
                    best_val = v;
                    best_idx = c;
                }
            }
            if best_idx != 0 && best_idx != prev_idx {
                if let Some(ch_str) = self.dict.get(best_idx) {
                    out_str.push_str(ch_str);
                }
            }
            prev_idx = best_idx;
        }
        Ok(out_str.trim().to_string())
    }
}


/* ---------- Fast Hybrid Line Segmentation (Projection + DBNet fallback) ---------- */

fn detect_lines_by_projection(rgb: &RgbImage) -> Vec<(u32, u32, u32, u32)> {
    let (w, h) = rgb.dimensions();
    if w < 8 || h < 8 {
        return Vec::new();
    }
    // Estimate background luminance from border (already inverted to light background)
    let bg_luma: i32 = 245;
    let ink_thresh: i32 = bg_luma - 35;

    let mut row_ink = vec![0u32; h as usize];
    for y in 0..h {
        let mut cnt = 0u32;
        for x in 0..w {
            let p = rgb.get_pixel(x, y);
            let l = (299 * p[0] as i32 + 587 * p[1] as i32 + 114 * p[2] as i32) / 1000;
            if l < ink_thresh {
                cnt += 1;
            }
        }
        row_ink[y as usize] = cnt;
    }

    // Find contiguous horizontal bands with ink (>= 2 ink pixels)
    let mut bands: Vec<(u32, u32)> = Vec::new();
    let mut in_band = false;
    let mut y_start = 0u32;
    let mut empty_run = 0u32;
    for y in 0..h {
        if row_ink[y as usize] >= 2 {
            if !in_band {
                in_band = true;
                y_start = y;
            }
            empty_run = 0;
        } else if in_band {
            empty_run += 1;
            if empty_run > 3 {
                let y_end = y.saturating_sub(empty_run);
                if y_end >= y_start + 5 {
                    bands.push((y_start, y_end));
                }
                in_band = false;
                empty_run = 0;
            }
        }
    }
    if in_band {
        let y_end = h.saturating_sub(1);
        if y_end >= y_start + 5 {
            bands.push((y_start, y_end));
        }
    }

    // Merge tiny accent/umlaut bands directly above a main text band (e.g. dots of Ä/Ö/Ü)
    let mut merged: Vec<(u32, u32)> = Vec::new();
    for (y0, y1) in bands {
        if let Some(prev) = merged.last_mut() {
            let prev_h = prev.1 - prev.0;
            let gap = y0.saturating_sub(prev.1);
            if prev_h <= 10 && gap <= 8 {
                prev.1 = y1;
                continue;
            }
        }
        merged.push((y0, y1));
    }

    // For each band, find tight horizontal bounds (x0..x1)
    let mut boxes: Vec<(u32, u32, u32, u32)> = Vec::new();
    for (y0, y1) in merged {
        let bh = y1 - y0 + 1;
        // Skip giant non-text graphic blocks (> 180px tall after scaling) — DBNet will handle those
        if bh > 180 {
            return Vec::new();
        }
        let mut min_x = w;
        let mut max_x = 0u32;
        for y in y0..=y1 {
            for x in 0..w {
                let p = rgb.get_pixel(x, y);
                let l = (299 * p[0] as i32 + 587 * p[1] as i32 + 114 * p[2] as i32) / 1000;
                if l < ink_thresh {
                    if x < min_x { min_x = x; }
                    if x > max_x { max_x = x; }
                }
            }
        }
        if max_x > min_x + 4 {
            let pad_y = ((bh as f32) * 0.28).ceil().max(6.0) as u32;
            let pad_x = ((bh as f32) * 0.45).ceil().max(10.0) as u32;
            let bx0 = min_x.saturating_sub(pad_x);
            let by0 = y0.saturating_sub(pad_y);
            let bx1 = (max_x + pad_x + 1).min(w);
            let by1 = (y1 + pad_y + 1).min(h);
            boxes.push((bx0, by0, bx1, by1));
        }
    }
    boxes
}

fn crop_line_from_points(rgb: &RgbImage, pts: &[(f32, f32)]) -> Option<RgbImage> {
    let (img_w, img_h) = rgb.dimensions();
    let mut min_x = f32::INFINITY;
    let mut min_y = f32::INFINITY;
    let mut max_x = f32::NEG_INFINITY;
    let mut max_y = f32::NEG_INFINITY;
    for &(x, y) in pts {
        min_x = min_x.min(x);
        min_y = min_y.min(y);
        max_x = max_x.max(x);
        max_y = max_y.max(y);
    }
    if !min_x.is_finite() || max_x <= min_x || max_y <= min_y {
        return None;
    }
    let bh = (max_y - min_y).max(8.0);
    let pad_y = (bh * 0.22).max(5.0);
    let pad_x = (bh * 0.30).max(8.0);

    let x0 = (min_x - pad_x).floor().max(0.0) as u32;
    let y0 = (min_y - pad_y).floor().max(0.0) as u32;
    let x1 = (max_x + pad_x).ceil().min(img_w as f32) as u32;
    let y1 = (max_y + pad_y).ceil().min(img_h as f32) as u32;
    if x1 <= x0 + 2 || y1 <= y0 + 2 {
        return None;
    }
    Some(imageops::crop_imm(rgb, x0, y0, x1 - x0, y1 - y0).to_image())
}

fn run_ocr_on_bytes(img_bytes: &[u8], base_dir: &Path, pack_id: &str) -> Result<OcrResult, String> {
    let pack = packs::find(pack_id)?;
    let start = std::time::Instant::now();
    let dyn_img = image::load_from_memory(img_bytes)
        .map_err(|e| format!("Unsupported or invalid image: {e}"))?;
    let (orig_w, orig_h) = dyn_img.dimensions();

    let prep = preprocess_for_ocr(&dyn_img);
    let (pw, ph) = prep.rgb.dimensions();

    let dir = ocr_models_dir_for(base_dir);
    let det_path = dir.join("text-detection.rten");
    let (latin_rec_path, latin_dict_path) = packs::paths(&dir, pack.id);
    let legacy_rec_path = dir.join("text-recognition.rten");

    // 1. Primary: ocrs DBNet detection + PP-OCRv5 Latin ONNX recognition
    if latin_rec_path.exists() && latin_dict_path.exists() {
        let rec = PpOcrLatinRec::load(&latin_rec_path, &latin_dict_path)?;
        let mut lines: Vec<String> = Vec::new();

        // Fast, exact horizontal-projection line detector for UI screenshots, dark mode & documents
        let proj_boxes = detect_lines_by_projection(&prep.rgb);
        if !proj_boxes.is_empty() {
            for (x0, y0, x1, y1) in proj_boxes {
                let crop = imageops::crop_imm(&prep.rgb, x0, y0, x1 - x0, y1 - y0).to_image();
                let t = if matches!(pack.id, "hindi" | "tamil" | "telugu") { rec.recognize_words(&crop, if pack.id == "hindi" { 0.11 } else { 0.16 })? } else { rec.recognize_crop(&crop)? };
                if !t.is_empty() {
                    lines.push(t);
                }
            }
        } else if det_path.exists() {
            // Fallback to ocrs DBNet for complex photos / non-uniform backgrounds
            let det_model = rten::Model::load_file(&det_path)
                .map_err(|e| format!("Failed to load detection model: {e}"))?;
            let engine = ocrs::OcrEngine::new(ocrs::OcrEngineParams {
                detection_model: Some(det_model),
                recognition_model: None,
                ..Default::default()
            })
            .map_err(|e| format!("OCR detector init failed: {e}"))?;
            let img_source = ocrs::ImageSource::from_bytes(prep.rgb.as_raw(), (pw, ph))
                .map_err(|e| format!("OCR image prepare failed: {e}"))?;
            let ocr_input = engine.prepare_input(img_source).map_err(|e| format!("OCR input error: {e}"))?;
            let word_rects = engine.detect_words(&ocr_input).map_err(|e| format!("OCR detection error: {e}"))?;
            let line_rects = engine.find_text_lines(&ocr_input, &word_rects);
            if line_rects.is_empty() {
                let t = rec.recognize_crop(&prep.rgb)?;
                if !t.is_empty() { lines.push(t); }
            } else {
                for lr in &line_rects {
                    let pts: Vec<(f32, f32)> = lr.iter().flat_map(|r| r.corners().into_iter().map(|pt| (pt.x, pt.y))).collect();
                    if let Some(crop) = crop_line_from_points(&prep.rgb, &pts) {
                        let t = rec.recognize_crop(&crop)?;
                        if !t.is_empty() { lines.push(t); }
                    }
                }
            }
        } else {
            let t = rec.recognize_crop(&prep.rgb)?;
            if !t.is_empty() { lines.push(t); }
        }

        if pack.id == "arabic" { for l in lines.iter_mut() { *l = packs::rtl_fix(l); } }
        let line_count = lines.len();
        let text = lines.join("\n");
        let word_count = text.split_whitespace().count();
        return Ok(OcrResult {
            engine_used: format!("{} · {}", pack.version, pack.name),
            text,
            lines,
            line_count,
            word_count,
            width: orig_w,
            height: orig_h,
            elapsed_ms: start.elapsed().as_millis() as u64,
            dark_mode_inverted: prep.dark_mode_inverted,
            scale_factor: prep.scale_factor,
        });
    }

    // 2. Fallback: ocrs legacy rten models (still benefits from v2.6.0 preprocessing!)
    if det_path.exists() && legacy_rec_path.exists() {
        let det_model = rten::Model::load_file(&det_path)
            .map_err(|e| format!("Failed to load detection model: {e}"))?;
        let rec_model = rten::Model::load_file(&legacy_rec_path)
            .map_err(|e| format!("Failed to load recognition model: {e}"))?;

        let engine = ocrs::OcrEngine::new(ocrs::OcrEngineParams {
            detection_model: Some(det_model),
            recognition_model: Some(rec_model),
            ..Default::default()
        })
        .map_err(|e| format!("OCR engine init failed: {e}"))?;

        let img_source = ocrs::ImageSource::from_bytes(prep.rgb.as_raw(), (pw, ph))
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
            engine_used: "ocrs legacy (download v2.6 PP-OCRv5 Latin models for DE/EN umlauts)".to_string(),
            text,
            lines,
            line_count,
            word_count,
            width: orig_w,
            height: orig_h,
            elapsed_ms: start.elapsed().as_millis() as u64,
            dark_mode_inverted: prep.dark_mode_inverted,
            scale_factor: prep.scale_factor,
        });
    }

    Err("Local OCR models are not cached yet. Click 'Download Models' once (~10 MB) to enable 100% offline PP-OCRv5 Latin OCR.".to_string())
}

/* ---------- Cross-Platform RAM-Only Screen Capture (Zero Disk Writes) ---------- */

fn encode_rgba_png_fast(width: u32, height: u32, rgba: &[u8]) -> Result<Vec<u8>, String> {
    use image::codecs::png::{CompressionType, FilterType, PngEncoder};
    use image::ImageEncoder;
    let mut png_bytes: Vec<u8> = Vec::with_capacity(((width as usize) * (height as usize)) / 3);
    let encoder = PngEncoder::new_with_quality(
        &mut png_bytes,
        CompressionType::Fast,
        FilterType::Sub,
    );
    encoder
        .write_image(rgba, width, height, image::ExtendedColorType::Rgba8)
        .map_err(|e| format!("In-memory PNG encode failed: {e}"))?;
    Ok(png_bytes)
}

fn capture_screen_to_ram(monitor_index: Option<usize>) -> Result<ScreenCaptureResult, String> {
    let monitors = xcap::Monitor::all().map_err(|e| format!("Screen capture enumeration failed: {e}"))?;
    if monitors.is_empty() {
        return Err("No displays detected for screen capture".to_string());
    }
    let mon = if let Some(idx) = monitor_index {
        monitors.get(idx).unwrap_or(&monitors[0])
    } else {
        monitors
            .iter()
            .find(|m| m.is_primary().unwrap_or(false))
            .unwrap_or(&monitors[0])
    };
    let rgba = mon
        .capture_image()
        .map_err(|e| format!("Monitor capture failed: {e}"))?;
    let width = rgba.width();
    let height = rgba.height();
    let monitor_name = mon.name().unwrap_or_else(|_| "Primary Display".to_string());
    let png_bytes = encode_rgba_png_fast(width, height, rgba.as_raw())?;
    let base64_png = base64::engine::general_purpose::STANDARD.encode(&png_bytes);

    Ok(ScreenCaptureResult {
        width,
        height,
        monitor_name,
        base64_png,
    })
}

fn capture_all_screens_to_ram() -> Result<MultiScreenCaptureResult, String> {
    let monitors = xcap::Monitor::all().map_err(|e| format!("Screen capture enumeration failed: {e}"))?;
    if monitors.is_empty() {
        return Err("No displays detected for screen capture".to_string());
    }
    let mut frames = Vec::with_capacity(monitors.len());
    let mut last_err: Option<String> = None;
    for (idx, mon) in monitors.iter().enumerate() {
        match mon.capture_image() {
            Ok(rgba) => {
                let width = rgba.width();
                let height = rgba.height();
                if width == 0 || height == 0 {
                    continue;
                }
                let x = mon.x().unwrap_or(0);
                let y = mon.y().unwrap_or(0);
                let scale_factor = mon.scale_factor().unwrap_or(1.0);
                let is_primary = mon.is_primary().unwrap_or(idx == 0);
                let name = mon
                    .name()
                    .ok()
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or_else(|| format!("Display {}", idx + 1));
                let png_bytes = encode_rgba_png_fast(width, height, rgba.as_raw())?;
                let base64_png = base64::engine::general_purpose::STANDARD.encode(&png_bytes);
                frames.push(MonitorCaptureFrame {
                    index: frames.len(),
                    name,
                    x,
                    y,
                    width,
                    height,
                    scale_factor: if scale_factor > 0.0 { scale_factor } else { 1.0 },
                    is_primary,
                    base64_png,
                });
            }
            Err(e) => {
                last_err = Some(format!("Monitor {} capture failed: {e}", idx + 1));
            }
        }
    }
    if frames.is_empty() {
        return Err(last_err.unwrap_or_else(|| "Failed to capture any monitor".to_string()));
    }
    Ok(MultiScreenCaptureResult { monitors: frames })
}

/// Makes the helper per-monitor DPI aware so GDI coordinates are physical pixels.
fn ensure_dpi_aware() {
    #[cfg(windows)]
    {
        #[link(name = "user32")]
        extern "system" {
            fn SetProcessDpiAwarenessContext(value: isize) -> i32;
        }
        // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2
        unsafe { SetProcessDpiAwarenessContext(-4); }
    }
}

fn list_monitors() -> Result<serde_json::Value, String> {
    ensure_dpi_aware();
    let monitors = xcap::Monitor::all().map_err(|e| format!("Screen capture enumeration failed: {e}"))?;
    if monitors.is_empty() {
        return Err("No displays detected for screen capture".to_string());
    }
    let list: Vec<serde_json::Value> = monitors.iter().enumerate().map(|(i, m)| serde_json::json!({
        "index": i,
        "id": m.id().unwrap_or(0),
        "name": m.name().unwrap_or_else(|_| format!("Display {}", i + 1)),
        "x": m.x().unwrap_or(0),
        "y": m.y().unwrap_or(0),
        "width": m.width().unwrap_or(0),
        "height": m.height().unwrap_or(0),
        "scale_factor": m.scale_factor().unwrap_or(1.0),
        "is_primary": m.is_primary().unwrap_or(i == 0),
    })).collect();
    Ok(serde_json::json!({ "monitors": list }))
}

/// Converts a normalized (0..1) selection into monitor-local pixels.
pub fn normalized_to_rect(w: u32, h: u32, fx: f64, fy: f64, fw: f64, fh: f64) -> Result<(u32, u32, u32, u32), String> {
    if ![fx, fy, fw, fh].iter().all(|v| v.is_finite()) {
        return Err("Invalid capture region".to_string());
    }
    let px = |f: f64, n: u32| (f.clamp(0.0, 1.0) * n as f64).round() as u32;
    clamp_crop_rect(w, h, px(fx, w), px(fy, h), px(fw, w), px(fh, h))
}

/// Captures exactly one region of one monitor, live and in RAM only.
fn capture_region_to_ram(p: &serde_json::Value) -> Result<ScreenCaptureResult, String> {
    ensure_dpi_aware();
    let monitors = xcap::Monitor::all().map_err(|e| format!("Screen capture enumeration failed: {e}"))?;
    let id = p.get("monitor_id").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
    let idx = p.get("monitor_index").and_then(|v| v.as_u64()).unwrap_or(0) as usize;
    let mon = monitors.iter().find(|m| id != 0 && m.id().ok() == Some(id))
        .or_else(|| monitors.get(idx))
        .ok_or("Selected monitor is no longer available")?;
    let f = |k: &str| p.get(k).and_then(|v| v.as_f64()).unwrap_or(0.0);
    let mw = mon.width().map_err(|e| e.to_string())?;
    let mh = mon.height().map_err(|e| e.to_string())?;
    let (x, y, w, h) = normalized_to_rect(mw, mh, f("fx"), f("fy"), f("fw"), f("fh"))?;
    #[cfg(windows)]
    {
        #[link(name = "dwmapi")]
        extern "system" { fn DwmFlush() -> i32; }
        unsafe { DwmFlush(); }
    }
    let mut rgba = mon.capture_region(x, y, w, h).map_err(|e| format!("Monitor capture failed: {e}"))?;
    for px in rgba.pixels_mut() { px[3] = 255; }
    let (width, height) = (rgba.width(), rgba.height());
    let png = encode_rgba_png_fast(width, height, rgba.as_raw())?;
    Ok(ScreenCaptureResult {
        width,
        height,
        monitor_name: mon.name().unwrap_or_default(),
        base64_png: base64::engine::general_purpose::STANDARD.encode(&png),
    })
}

pub fn clamp_crop_rect(
    img_w: u32,
    img_h: u32,
    x: u32,
    y: u32,
    w: u32,
    h: u32,
) -> Result<(u32, u32, u32, u32), String> {
    if img_w == 0 || img_h == 0 {
        return Err("Cannot crop an empty image".to_string());
    }
    let cx = x.min(img_w.saturating_sub(1));
    let cy = y.min(img_h.saturating_sub(1));
    let max_w = img_w.saturating_sub(cx);
    let max_h = img_h.saturating_sub(cy);
    let cw = w.max(1).min(max_w);
    let ch = h.max(1).min(max_h);
    if cw == 0 || ch == 0 {
        return Err("Crop rectangle is empty".to_string());
    }
    Ok((cx, cy, cw, ch))
}

fn crop_png_in_ram(
    base64_png: &str,
    x: u32,
    y: u32,
    width: u32,
    height: u32,
) -> Result<CropPngResult, String> {
    let raw = match base64_png.find(",") {
        Some(pos) if base64_png[..pos].contains("base64") => &base64_png[pos + 1..],
        _ => base64_png,
    };
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(raw.trim())
        .map_err(|e| format!("Invalid base64 image data: {e}"))?;
    let img = image::load_from_memory(&bytes)
        .map_err(|e| format!("Failed to decode PNG in RAM: {e}"))?;
    let (cx, cy, cw, ch) = clamp_crop_rect(img.width(), img.height(), x, y, width, height)?;
    let cropped = img.crop_imm(cx, cy, cw, ch).to_rgba8();
    let out_bytes = encode_rgba_png_fast(cw, ch, cropped.as_raw())?;
    let out_b64 = base64::engine::general_purpose::STANDARD.encode(&out_bytes);
    Ok(CropPngResult {
        width: cw,
        height: ch,
        base64_png: out_b64,
    })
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

fn dispatch(req: HelperReq) -> Result<serde_json::Value, String> {
    let base = if req.app_dir.trim().is_empty() {
        std::env::temp_dir().join("hexpad-ocr")
    } else {
        PathBuf::from(&req.app_dir)
    };
    match req.action.as_str() {
        "status" => {
            let st = compute_ocr_status(&base);
            serde_json::to_value(st).map_err(|e| e.to_string())
        }
        "download_models" => {
            let force = req.payload.get("force").and_then(|v| v.as_bool()).unwrap_or(false);
            let id = req.payload.get("pack").and_then(|v| v.as_str()).unwrap_or("latin");
            packs::download(&ocr_models_dir_for(&base), id, force)?;
            serde_json::to_value(compute_ocr_status(&base)).map_err(|e| e.to_string())
        }
        "import_pack" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let id = packs::import(&ocr_models_dir_for(&base), Path::new(path))?;
            Ok(serde_json::json!({ "id": id, "status": compute_ocr_status(&base) }))
        }
        "export_pack" => {
            let id = req.payload.get("pack").and_then(|v| v.as_str()).ok_or("Missing pack")?;
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            packs::export(&ocr_models_dir_for(&base), id, Path::new(path))?;
            Ok(serde_json::json!({ "ok": true }))
        }
        "remove_pack" => {
            let id = req.payload.get("pack").and_then(|v| v.as_str()).ok_or("Missing pack")?;
            packs::remove(&ocr_models_dir_for(&base), id)?;
            serde_json::to_value(compute_ocr_status(&base)).map_err(|e| e.to_string())
        }
        "recognize_file" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let pack = req.payload.get("pack").and_then(|v| v.as_str()).unwrap_or("latin");
            let bytes = std::fs::read(path).map_err(|e| format!("Cannot read image {path}: {e}"))?;
            let res = run_ocr_on_bytes(&bytes, &base, pack)?;
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "recognize_base64" => {
            let b64 = req.payload.get("base64_data").and_then(|v| v.as_str()).ok_or("Missing base64_data")?;
            let pack = req.payload.get("pack").and_then(|v| v.as_str()).unwrap_or("latin");
            let raw = b64.split_once(',').map(|(_, b)| b).unwrap_or(b64);
            let bytes = base64::engine::general_purpose::STANDARD
                .decode(raw.trim())
                .map_err(|e| format!("Invalid base64 image data: {e}"))?;
            let res = run_ocr_on_bytes(&bytes, &base, pack)?;
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "capture_screen" => {
            let idx = req.payload.get("monitor_index").and_then(|v| v.as_u64()).map(|n| n as usize);
            let cap = capture_screen_to_ram(idx)?;
            serde_json::to_value(cap).map_err(|e| e.to_string())
        }
        "list_monitors" => list_monitors(),
        "capture_region" => serde_json::to_value(capture_region_to_ram(&req.payload)?).map_err(|e| e.to_string()),
        "capture_all_screens" => {
            let cap = capture_all_screens_to_ram()?;
            serde_json::to_value(cap).map_err(|e| e.to_string())
        }
        "crop_png" => {
            let b64 = req.payload.get("base64_png").and_then(|v| v.as_str()).unwrap_or("");
            if b64.is_empty() {
                return Err("Missing 'base64_png' payload".to_string());
            }
            let x = req.payload.get("x").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
            let y = req.payload.get("y").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
            let width = req.payload.get("width").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
            let height = req.payload.get("height").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
            let cropped = crop_png_in_ram(b64, x, y, width, height)?;
            serde_json::to_value(cropped).map_err(|e| e.to_string())
        }
        other => Err(format!("Unknown ocr action: {other}")),
    }
}

fn main() {
    ensure_dpi_aware();
    let res = read_req().and_then(dispatch);
    write_resp(res);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ocr_status_and_preprocessing_dark_mode() {
        let tmp = std::env::temp_dir().join(format!("hexpad-ocr-helper-v260-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).unwrap();
        let st = compute_ocr_status(&tmp);
        assert!(st.screen_capture_supported);
        assert!(!st.models_ready);

        // Dark image should be auto-inverted to light background
        let dark = DynamicImage::ImageRgb8(RgbImage::from_pixel(120, 40, Rgb([20, 22, 26])));
        let prep = preprocess_for_ocr(&dark);
        assert!(prep.dark_mode_inverted);
        assert!(prep.scale_factor >= 2.0);
        // Center pixel should now be bright
        let p = prep.rgb.get_pixel(prep.rgb.width() / 2, prep.rgb.height() / 2);
        assert!(p[0] > 200);

        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn packs_registry_and_rtl() {
        assert!(packs::PACKS.len() >= 10);
        assert!(packs::find("nope").is_err());
        assert_eq!(packs::rtl_fix("اب 12"), "12 با");
        let tmp = std::env::temp_dir().join(format!("hexpad-ocr-packs-{}", std::process::id()));
        std::fs::create_dir_all(&tmp).unwrap();
        let bad = tmp.join("bad.zip");
        std::fs::write(&bad, b"nope").unwrap();
        assert!(packs::import(&tmp, &bad).is_err());
        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn normalized_region_mapping() {
        assert_eq!(normalized_to_rect(1920, 1080, 0.25, 0.5, 0.5, 0.25).unwrap(), (480, 540, 960, 270));
        assert_eq!(normalized_to_rect(100, 100, 0.9, 0.9, 0.5, 0.5).unwrap(), (90, 90, 10, 10));
        assert!(normalized_to_rect(100, 100, f64::NAN, 0.0, 1.0, 1.0).is_err());
    }

    #[test]
    fn crop_png_roundtrip_and_clamping() {
        // 100x60 RGBA test image: left half red, right half blue
        let mut rgba = image::RgbaImage::new(100, 60);
        for y in 0..60 {
            for x in 0..100 {
                let px = if x < 50 { image::Rgba([220, 20, 20, 255]) } else { image::Rgba([20, 40, 230, 255]) };
                rgba.put_pixel(x, y, px);
            }
        }
        let png = encode_rgba_png_fast(100, 60, rgba.as_raw()).expect("encode");
        let b64 = base64::engine::general_purpose::STANDARD.encode(&png);

        // Crop right quadrant (blue) with intentional out-of-bounds width/height to verify clamping
        let res = crop_png_in_ram(&b64, 60, 10, 80, 90).expect("crop");
        assert_eq!(res.width, 40);
        assert_eq!(res.height, 50);

        let dec_bytes = base64::engine::general_purpose::STANDARD.decode(&res.base64_png).expect("decode b64");
        let dec_img = image::load_from_memory(&dec_bytes).expect("decode png").to_rgba8();
        assert_eq!(dec_img.width(), 40);
        assert_eq!(dec_img.height(), 50);
        assert_eq!(dec_img.get_pixel(10, 10), &image::Rgba([20, 40, 230, 255]));
    }
}
