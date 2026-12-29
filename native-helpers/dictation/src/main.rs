//! HexPad Dictation helper: offline speech recognition with whisper.cpp.
mod packs;
use base64::Engine as _;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::VecDeque;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};
use whisper_rs::{FullParams, SamplingStrategy, WhisperContext, WhisperContextParameters, WhisperState};

#[derive(Deserialize)]
struct HelperReq { action: String, #[serde(default)] payload: Value, #[serde(default)] app_dir: String }
#[derive(Serialize)]
struct HelperResp { ok: bool, #[serde(skip_serializing_if = "Option::is_none")] data: Option<Value>, #[serde(skip_serializing_if = "Option::is_none")] error: Option<String> }

const RATE: f32 = 16000.0;
const SR: usize = 16000;

struct Asr { _ctx: WhisperContext, state: WhisperState, lang: String, threads: i32 }

/// Drops Whisper's non-speech annotations such as [BLANK_AUDIO] or (music).
pub fn clean(s: &str) -> String {
    let mut out = String::new();
    let mut depth = 0;
    for c in s.chars() {
        match c {
            '[' | '(' => depth += 1,
            ']' | ')' if depth > 0 => depth -= 1,
            _ if depth == 0 => out.push(c),
            _ => {}
        }
    }
    let t = out.split_whitespace().collect::<Vec<_>>().join(" ");
    if t.chars().any(|c| c.is_alphanumeric()) { t } else { String::new() }
}

impl Asr {
    fn load(dir: &Path, id: &str, lang: &str) -> Result<Self, String> {
        let p = packs::find(id)?;
        if !packs::installed(dir, id) { return Err("Speech model is not installed".into()); }
        whisper_rs::install_logging_hooks();
        let buf = std::fs::read(packs::path(dir, p)).map_err(|e| e.to_string())?;
        let mut cp = WhisperContextParameters::default();
        cp.use_gpu(false);
        cp.flash_attn(true);
        let ctx = WhisperContext::new_from_buffer_with_params(&buf, cp).map_err(|e| format!("Cannot load speech model: {e}"))?;
        drop(buf);
        let state = ctx.create_state().map_err(|e| e.to_string())?;
        let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4).clamp(1, 8) as i32;
        let lang = if lang.is_empty() || lang == "auto" { "auto".to_string() } else if whisper_rs::get_lang_id(lang).is_some() { lang.to_string() } else { "auto".to_string() };
        Ok(Asr { _ctx: ctx, state, lang, threads })
    }
    fn run(&mut self, pcm: &[i16]) -> Result<String, String> {
        let mut audio: Vec<f32> = pcm.iter().map(|&s| s as f32 / 32768.0).collect();
        if audio.len() < SR + SR / 10 { audio.resize(SR + SR / 10, 0.0); }
        let lang = self.lang.clone();
        let mut p = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
        p.set_n_threads(self.threads);
        p.set_language(Some(&lang));
        p.set_translate(false);
        p.set_no_context(true);
        p.set_print_special(false);
        p.set_print_progress(false);
        p.set_print_realtime(false);
        p.set_print_timestamps(false);
        p.set_suppress_blank(true);
        p.set_suppress_nst(true);
        // Always use the full audio context: a reduced one degrades recognition quality.
        self.state.full(p, &audio).map_err(|e| format!("Recognition failed: {e}"))?;
        let mut out = String::new();
        for seg in self.state.as_iter() {
            if seg.no_speech_probability() > 0.8 { continue; }
            if let Ok(t) = seg.to_str_lossy() { out.push_str(&t); out.push(' '); }
        }
        Ok(clean(&out))
    }
}

/// Energy-based voice activity segmentation into utterances.
pub struct Segmenter { buf: Vec<i16>, voiced: usize, silence: usize, noise: f32, pending: Vec<i16> }
const FRAME: usize = 480; // 30 ms

impl Segmenter {
    pub fn new() -> Self { Segmenter { buf: Vec::new(), voiced: 0, silence: 0, noise: 0.004, pending: Vec::new() } }
    pub fn push(&mut self, pcm: &[i16]) -> Vec<Vec<i16>> {
        self.pending.extend_from_slice(pcm);
        let mut done = Vec::new();
        let n = self.pending.len() / FRAME * FRAME;
        let frames: Vec<i16> = self.pending.drain(..n).collect();
        for f in frames.chunks(FRAME) {
            let rms = (f.iter().map(|&s| (s as f32 / 32768.0).powi(2)).sum::<f32>() / FRAME as f32).sqrt();
            let speech = rms > (self.noise * 3.0).max(0.008);
            if !speech { self.noise = self.noise * 0.98 + rms * 0.02; }
            self.buf.extend_from_slice(f);
            if speech { self.voiced += 1; self.silence = 0; } else { self.silence += 1; }
            if self.voiced == 0 {
                // keep 300 ms of pre-roll
                if self.buf.len() > SR * 3 / 10 { let cut = self.buf.len() - SR * 3 / 10; self.buf.drain(..cut); }
                continue;
            }
            let long = self.buf.len() > SR * 20;
            // ~1.5 s of silence ends an utterance, so short clause pauses stay in context.
            if self.silence >= 50 || long {
                if self.voiced >= 8 { done.push(std::mem::take(&mut self.buf)); } else { self.buf.clear(); }
                self.voiced = 0; self.silence = 0;
            }
        }
        done
    }
    pub fn current(&self) -> Option<&[i16]> { (self.voiced >= 15).then_some(&self.buf[..]) }
    pub fn flush(&mut self) -> Option<Vec<i16>> {
        let rest = std::mem::take(&mut self.pending);
        self.buf.extend(rest);
        let b = std::mem::take(&mut self.buf);
        let ok = self.voiced >= 8;
        self.voiced = 0; self.silence = 0;
        ok.then_some(b)
    }
}

fn pcm_from_b64(s: &str) -> Result<Vec<i16>, String> {
    let b = base64::engine::general_purpose::STANDARD.decode(s).map_err(|e| e.to_string())?;
    Ok(b.chunks_exact(2).map(|c| i16::from_le_bytes([c[0], c[1]])).collect())
}

/// Decodes a PCM/float WAV into 16 kHz mono samples.
pub fn wav_to_pcm(b: &[u8]) -> Result<Vec<i16>, String> {
    if b.len() < 12 || &b[0..4] != b"RIFF" || &b[8..12] != b"WAVE" { return Err("Not a WAV file".into()); }
    let (mut fmt, mut ch, mut rate, mut bits) = (0u16, 0u16, 0u32, 0u16);
    let mut data: &[u8] = &[];
    let mut i = 12;
    while i + 8 <= b.len() {
        let id = &b[i..i + 4];
        let n = u32::from_le_bytes(b[i + 4..i + 8].try_into().unwrap()) as usize;
        let body = &b[i + 8..(i + 8).saturating_add(n).min(b.len())];
        if id == b"fmt " && body.len() >= 16 {
            fmt = u16::from_le_bytes([body[0], body[1]]); ch = u16::from_le_bytes([body[2], body[3]]);
            rate = u32::from_le_bytes(body[4..8].try_into().unwrap()); bits = u16::from_le_bytes([body[14], body[15]]);
            if fmt == 0xFFFE && body.len() >= 26 { fmt = u16::from_le_bytes([body[24], body[25]]); }
        } else if id == b"data" { data = body; }
        i += 8 + n + (n & 1);
    }
    if ch == 0 || rate == 0 || data.is_empty() { return Err("Unsupported WAV file".into()); }
    let bps = (bits / 8) as usize;
    let frame = bps * ch as usize;
    if bps == 0 { return Err("Unsupported WAV file".into()); }
    let sample = |s: &[u8]| -> f32 { match (fmt, bits) {
        (1, 8) => (s[0] as f32 - 128.0) / 128.0,
        (1, 16) => i16::from_le_bytes([s[0], s[1]]) as f32 / 32768.0,
        (1, 24) => (((s[2] as i8 as i32) << 16) | ((s[1] as i32) << 8) | s[0] as i32) as f32 / 8388608.0,
        (1, 32) => i32::from_le_bytes([s[0], s[1], s[2], s[3]]) as f32 / 2147483648.0,
        (3, 32) => f32::from_le_bytes([s[0], s[1], s[2], s[3]]),
        _ => 0.0 } };
    if !matches!((fmt, bits), (1, 8 | 16 | 24 | 32) | (3, 32)) { return Err("Unsupported WAV encoding".into()); }
    let mono: Vec<f32> = data.chunks_exact(frame).map(|f| f.chunks_exact(bps).map(sample).sum::<f32>() / ch as f32).collect();
    let n = (mono.len() as f64 * RATE as f64 / rate as f64) as usize;
    Ok((0..n).map(|k| {
        let x = k as f64 * rate as f64 / RATE as f64;
        let a = x as usize; let t = (x - a as f64) as f32;
        let s0 = mono[a.min(mono.len() - 1)]; let s1 = mono[(a + 1).min(mono.len() - 1)];
        ((s0 + (s1 - s0) * t).clamp(-1.0, 1.0) * 32767.0) as i16
    }).collect())
}

fn session_file(dir: &Path) -> PathBuf { dir.join("session.json") }

fn call(dir: &Path, mut req: Value) -> Result<Value, String> {
    let s: Value = serde_json::from_str(&std::fs::read_to_string(session_file(dir)).map_err(|_| "No active dictation session")?).map_err(|e| e.to_string())?;
    let port = s["port"].as_u64().ok_or("Bad session")? as u16;
    req["token"] = s["token"].clone();
    let mut c = TcpStream::connect_timeout(&([127, 0, 0, 1], port).into(), Duration::from_secs(3)).map_err(|e| format!("Dictation session ended: {e}"))?;
    c.set_read_timeout(Some(Duration::from_secs(58))).ok();
    writeln!(c, "{req}").map_err(|e| e.to_string())?;
    let mut line = String::new();
    BufReader::new(c).read_line(&mut line).map_err(|e| e.to_string())?;
    let v: Value = serde_json::from_str(&line).map_err(|e| e.to_string())?;
    if let Some(e) = v.get("error").and_then(|e| e.as_str()) { return Err(e.into()); }
    Ok(v)
}

#[derive(Default)]
struct Shared { queue: VecDeque<Vec<i16>>, preview: Option<Vec<i16>>, done: Vec<String>, partial: String, busy: bool, quit: bool, epoch: u64, error: Option<String> }

fn daemon(dir: &Path, id: &str, token: &str, lang: &str) -> Result<(), String> {
    let mut asr = match Asr::load(dir, id, lang) {
        Ok(v) => v,
        Err(e) => { let _ = std::fs::write(session_file(dir), json!({"token": token, "error": e}).to_string()); return Err(e); }
    };
    let sh = Arc::new((Mutex::new(Shared::default()), Condvar::new()));
    let w = sh.clone();
    std::thread::spawn(move || {
        let (m, cv) = &*w;
        let mut next_preview = Instant::now();
        loop {
            let (job, fin, ep) = {
                let mut g = m.lock().unwrap();
                while g.queue.is_empty() && g.preview.is_none() && !g.quit { g = cv.wait(g).unwrap(); }
                if g.quit { return; }
                g.busy = true;
                if let Some(mut a) = g.queue.pop_front() {
                    // Merge queued utterances so Whisper sees more context and runs fewer passes.
                    while g.queue.front().is_some_and(|n| a.len() + n.len() <= SR * 28) { let n = g.queue.pop_front().unwrap(); a.extend(n); }
                    g.preview = None; (a, true, g.epoch)
                } else { (g.preview.take().unwrap(), false, g.epoch) }
            };
            if !fin && Instant::now() < next_preview {
                let mut g = m.lock().unwrap(); g.busy = false; cv.notify_all(); continue;
            }
            let t0 = Instant::now();
            let r = asr.run(&job);
            // Keep previews from monopolising the recognizer on slower models.
            if !fin { next_preview = Instant::now() + t0.elapsed(); }
            let mut g = m.lock().unwrap();
            g.busy = false;
            match r {
                Ok(t) if fin => { if !t.is_empty() { g.done.push(t); } g.partial.clear(); }
                Ok(t) => { if ep == g.epoch { g.partial = t; } }
                Err(e) => g.error = Some(e),
            }
            cv.notify_all();
        }
    });
    let l = TcpListener::bind(("127.0.0.1", 0)).map_err(|e| e.to_string())?;
    let port = l.local_addr().map_err(|e| e.to_string())?.port();
    std::fs::write(session_file(dir), json!({"port": port, "token": token, "pack": id}).to_string()).map_err(|e| e.to_string())?;
    l.set_nonblocking(true).map_err(|e| e.to_string())?;
    let mut seg = Segmenter::new();
    let mut last = Instant::now();
    let mut last_prev = 0usize;
    loop {
        if last.elapsed() > Duration::from_secs(120) { break; }
        let (mut c, _) = match l.accept() {
            Ok(x) => x,
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => { std::thread::sleep(Duration::from_millis(5)); continue; }
            Err(_) => break,
        };
        c.set_nonblocking(false).ok();
        c.set_read_timeout(Some(Duration::from_secs(10))).ok();
        let mut line = String::new();
        if BufReader::new(&c).read_line(&mut line).is_err() { continue; }
        let req: Value = serde_json::from_str(&line).unwrap_or(Value::Null);
        if req["token"].as_str() != Some(token) { let _ = writeln!(c, "{}", json!({"error": "denied"})); continue; }
        last = Instant::now();
        let op = req["op"].as_str().unwrap_or("");
        let pcm = match req["pcm"].as_str() { Some(s) => pcm_from_b64(s).unwrap_or_default(), None => Vec::new() };
        let mut utts = seg.push(&pcm);
        if op == "stop" { if let Some(u) = seg.flush() { utts.push(u); } }
        let (m, cv) = &*sh;
        let mut g = m.lock().unwrap();
        if !utts.is_empty() { g.epoch += 1; g.partial.clear(); last_prev = 0; g.queue.extend(utts); }
        if op != "stop" && !g.busy && g.queue.is_empty() {
            if let Some(cur) = seg.current() {
                if cur.len() >= last_prev + SR * 3 / 2 { last_prev = cur.len(); g.preview = Some(cur.to_vec()); }
            }
        }
        cv.notify_all();
        if op == "stop" {
            g.preview = None;
            let t0 = Instant::now();
            while (g.busy || !g.queue.is_empty()) && t0.elapsed() < Duration::from_secs(55) { g = cv.wait_timeout(g, Duration::from_millis(100)).unwrap().0; }
            let done = std::mem::take(&mut g.done);
            g.quit = true; cv.notify_all();
            drop(g);
            let _ = std::fs::remove_file(session_file(dir));
            let _ = writeln!(c, "{}", json!({"final": done, "partial": ""}));
            break;
        }
        let resp = if let Some(e) = g.error.take() { json!({"error": e}) } else {
            json!({"final": std::mem::take(&mut g.done), "partial": g.partial, "busy": g.busy || !g.queue.is_empty()})
        };
        drop(g);
        let _ = writeln!(c, "{resp}");
    }
    if let Ok(s) = std::fs::read_to_string(session_file(dir)) { if s.contains(token) { let _ = std::fs::remove_file(session_file(dir)); } }
    std::process::exit(0);
}

fn stop_session(dir: &Path) { if session_file(dir).exists() { let _ = call(dir, json!({"op": "stop"})); let _ = std::fs::remove_file(session_file(dir)); } }

fn start_session(dir: &Path, id: &str, lang: &str) -> Result<Value, String> {
    packs::find(id)?;
    if !packs::installed(dir, id) { return Err("Speech model is not installed".into()); }
    stop_session(dir);
    let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    let token = { use sha2::Digest; sha2::Sha256::digest(format!("{nanos}-{}-{:p}", std::process::id(), &nanos)).iter().map(|b| format!("{b:02x}")).collect::<String>() };
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let mut c = Command::new(exe);
    c.arg("--daemon").arg(dir).arg(id).arg(&token).arg(lang).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        #[link(name = "kernel32")]
        extern "system" { fn GetStdHandle(n: u32) -> *mut std::ffi::c_void; fn SetHandleInformation(h: *mut std::ffi::c_void, mask: u32, flags: u32) -> i32; }
        // Keep our stdio pipes from leaking into the background recognizer.
        for n in [-10i32, -11, -12] { unsafe { SetHandleInformation(GetStdHandle(n as u32), 1, 0); } }
        c.creation_flags(0x0800_0000 | 0x0000_0200);
    }
    let mut child = c.spawn().map_err(|e| e.to_string())?;
    let t0 = Instant::now();
    while t0.elapsed() < Duration::from_secs(55) {
        if let Ok(s) = std::fs::read_to_string(session_file(dir)) {
            if let Ok(v) = serde_json::from_str::<Value>(&s) {
                if v["token"].as_str() == Some(&token) {
                    if let Some(e) = v["error"].as_str() { let _ = std::fs::remove_file(session_file(dir)); return Err(e.into()); }
                    return Ok(json!({"ok": true, "pack": id, "rate": RATE as u32}));
                }
            }
        }
        if let Ok(Some(st)) = child.try_wait() { return Err(format!("Speech recognizer exited ({st})")); }
        std::thread::sleep(Duration::from_millis(30));
    }
    let _ = child.kill();
    Err("Speech recognizer did not start".into())
}

fn dispatch(req: HelperReq) -> Result<Value, String> {
    let base = if req.app_dir.trim().is_empty() { std::env::temp_dir().join("hexpad-dictation") } else { PathBuf::from(&req.app_dir) };
    let dir = base.join("dictation-models");
    let p = &req.payload;
    let s = |k: &str| p.get(k).and_then(|v| v.as_str()).ok_or_else(|| format!("Missing {k}"));
    let lang = p.get("lang").and_then(|v| v.as_str()).unwrap_or("auto");
    match req.action.as_str() {
        "status" => Ok(packs::status(&dir)),
        "download_pack" => { packs::download(&dir, s("pack")?)?; Ok(packs::status(&dir)) }
        "import_pack" => { stop_session(&dir); let id = packs::import(&dir, Path::new(s("path")?))?; Ok(json!({"id": id, "status": packs::status(&dir)})) }
        "export_pack" => { packs::export(&dir, s("pack")?, Path::new(s("path")?))?; Ok(json!({"ok": true})) }
        "remove_pack" => { stop_session(&dir); packs::remove(&dir, s("pack")?)?; Ok(packs::status(&dir)) }
        "start" => start_session(&dir, s("pack")?, lang),
        "feed" => call(&dir, json!({"op": "feed", "pcm": s("pcm")?})),
        "stop" => call(&dir, json!({"op": "stop", "pcm": p.get("pcm").and_then(|v| v.as_str()).unwrap_or("")})),
        "recognize_wav" => {
            let pcm = wav_to_pcm(&std::fs::read(s("path")?).map_err(|e| e.to_string())?)?;
            let mut asr = Asr::load(&dir, s("pack")?, lang)?;
            let t = asr.run(&pcm)?;
            Ok(json!({"segments": if t.is_empty() { vec![] } else { vec![t] }, "seconds": pcm.len() as f64 / RATE as f64}))
        }
        other => Err(format!("Unknown dictation action: {other}")),
    }
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if args.len() == 6 && args[1] == "--daemon" { let _ = daemon(Path::new(&args[2]), &args[3], &args[4], &args[5]); return; }
    let mut buf = String::new();
    let res = std::io::stdin().read_to_string(&mut buf).map_err(|e| e.to_string())
        .and_then(|_| serde_json::from_str::<HelperReq>(&buf).map_err(|e| e.to_string()))
        .and_then(dispatch);
    let out = match res { Ok(d) => HelperResp { ok: true, data: Some(d), error: None }, Err(e) => HelperResp { ok: false, data: None, error: Some(e) } };
    println!("{}", serde_json::to_string(&out).unwrap_or_default());
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn packs_and_bad_archive() {
        assert_eq!(packs::PACKS.len(), 3);
        assert!(packs::find("xx").is_err());
        let d = std::env::temp_dir().join(format!("hx-dict-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let bad = d.join("bad.zip");
        std::fs::write(&bad, b"nope").unwrap();
        assert!(packs::import(&d, &bad).is_err());
        let _ = std::fs::remove_dir_all(&d);
    }
    #[test]
    fn segmentation_and_cleanup() {
        let mut s = Segmenter::new();
        let tone: Vec<i16> = (0..SR).map(|i| ((i as f32 * 0.1).sin() * 8000.0) as i16).collect();
        assert!(s.push(&tone).is_empty());
        assert!(s.current().is_some());
        assert_eq!(s.push(&vec![0; SR * 2]).len(), 1);
        assert!(s.flush().is_none());
        assert_eq!(clean(" [BLANK_AUDIO] "), "");
        assert_eq!(clean(" Hello, world. (music)"), "Hello, world.");
    }
    #[test]
    fn wav_resample() {
        let mut w = b"RIFF\0\0\0\0WAVEfmt ".to_vec();
        w.extend(16u32.to_le_bytes()); w.extend(1u16.to_le_bytes()); w.extend(1u16.to_le_bytes());
        w.extend(32000u32.to_le_bytes()); w.extend(64000u32.to_le_bytes()); w.extend(2u16.to_le_bytes()); w.extend(16u16.to_le_bytes());
        w.extend(b"data"); w.extend(6400u32.to_le_bytes()); w.extend(vec![0u8; 6400]);
        assert_eq!(wav_to_pcm(&w).unwrap().len(), 1600);
        assert!(wav_to_pcm(b"nope").is_err());
    }
}
