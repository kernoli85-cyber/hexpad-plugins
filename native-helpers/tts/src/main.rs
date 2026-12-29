//! HexPad Text Reader helper: offline WAV synthesis with the operating system's voices.
use base64::Engine as _;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::Command;

#[derive(Deserialize)]
struct HelperReq {
    action: String,
    #[serde(default)]
    payload: Value,
}

#[derive(Serialize)]
struct HelperResp {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    data: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

fn cmd(prog: &str) -> Command {
    #[allow(unused_mut)]
    let mut c = Command::new(prog);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000);
    }
    c
}

fn run(mut c: Command) -> Result<String, String> {
    let out = c.output().map_err(|e| format!("Speech engine unavailable: {e}"))?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().chars().take(400).collect());
    }
    Ok(String::from_utf8_lossy(&out.stdout).to_string())
}

fn tmp_path(ext: &str) -> PathBuf {
    let n = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    std::env::temp_dir().join(format!("hexpad-tts-{}-{n}.{ext}", std::process::id()))
}

struct Tmp(PathBuf);
impl Drop for Tmp { fn drop(&mut self) { let _ = std::fs::remove_file(&self.0); } }

#[cfg(windows)]
fn ps(script: &str, env: &[(&str, String)]) -> Result<String, String> {
    let mut c = cmd("powershell.exe");
    c.args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script]);
    for (k, v) in env { c.env(k, v); }
    run(c)
}

fn voices() -> Result<Value, String> {
    #[cfg(windows)]
    {
        let out = ps("[Console]::OutputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.GetInstalledVoices() | ? Enabled | % { $_.VoiceInfo.Name + [char]9 + $_.VoiceInfo.Culture.Name }", &[])?;
        let v: Vec<Value> = out.lines().filter_map(|l| l.trim().split_once('\t')).map(|(n, l)| json!({"name": n, "lang": l})).collect();
        return Ok(json!({"engine": "sapi", "voices": v}));
    }
    #[cfg(target_os = "macos")]
    {
        let mut c = cmd("say"); c.args(["-v", "?"]);
        let out = run(c)?;
        let v: Vec<Value> = out.lines().filter_map(|l| {
            let head = l.split('#').next()?.trim();
            let (n, lang) = head.rsplit_once(char::is_whitespace)?;
            Some(json!({"name": n.trim(), "lang": lang.replace('_', "-")}))
        }).collect();
        return Ok(json!({"engine": "say", "voices": v}));
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        for eng in ["espeak-ng", "espeak"] {
            let mut c = cmd(eng); c.arg("--voices");
            if let Ok(out) = run(c) {
                let v: Vec<Value> = out.lines().skip(1).filter_map(|l| {
                    let f: Vec<&str> = l.split_whitespace().collect();
                    (f.len() >= 4).then(|| json!({"name": f[1], "lang": f[1]}))
                }).collect();
                return Ok(json!({"engine": eng, "voices": v}));
            }
        }
        Ok(json!({"engine": null, "voices": []}))
    }
}

/// Picks the installed voice that best matches a requested name or language.
pub fn pick_voice(list: &[(String, String)], name: &str, lang: &str) -> Option<String> {
    let norm = |s: &str| s.to_lowercase().replace(" desktop", "").split(" - ").next().unwrap_or("").trim().to_string();
    let want = norm(name);
    if !want.is_empty() {
        if let Some(v) = list.iter().find(|v| norm(&v.0) == want) { return Some(v.0.clone()); }
    }
    let l = lang.to_lowercase().replace('_', "-");
    if l.is_empty() { return None; }
    let base = l.split('-').next().unwrap_or("");
    list.iter().find(|v| v.1.to_lowercase() == l)
        .or_else(|| list.iter().find(|v| v.1.to_lowercase().split('-').next() == Some(base)))
        .map(|v| v.0.clone())
}

fn synthesize(p: &Value, out: &Path) -> Result<(), String> {
    let text = p.get("text").and_then(|v| v.as_str()).unwrap_or("");
    if text.trim().is_empty() { return Err("Nothing to synthesize".into()); }
    let num = |k: &str, d: f64| p.get(k).and_then(|v| v.as_f64()).unwrap_or(d);
    let rate = num("rate", 1.0).clamp(0.5, 2.5);
    let pitch = num("pitch", 1.0).clamp(0.0, 2.0);
    let volume = num("volume", 1.0).clamp(0.0, 1.0);
    let vs = voices()?;
    let list: Vec<(String, String)> = vs["voices"].as_array().map(|a| a.iter().map(|v| (v["name"].as_str().unwrap_or("").into(), v["lang"].as_str().unwrap_or("").into())).collect()).unwrap_or_default();
    let voice = pick_voice(&list, p.get("voice").and_then(|v| v.as_str()).unwrap_or(""), p.get("lang").and_then(|v| v.as_str()).unwrap_or("")).unwrap_or_default();
    let src = Tmp(tmp_path("txt"));
    std::fs::write(&src.0, text).map_err(|e| e.to_string())?;
    let _ = (pitch, volume);
    #[cfg(windows)]
    {
        let sapi_rate = (rate.log2() * 6.0).round().clamp(-10.0, 10.0) as i32;
        let pitch_pct = ((pitch - 1.0) * 50.0).round() as i32;
        let script = r#"$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Speech
$s=New-Object System.Speech.Synthesis.SpeechSynthesizer
if ($env:HX_VOICE) { $s.SelectVoice($env:HX_VOICE) }
$s.Rate=[int]$env:HX_RATE; $s.Volume=[int]$env:HX_VOL
$t=[IO.File]::ReadAllText($env:HX_IN,[Text.Encoding]::UTF8)
$s.SetOutputToWaveFile($env:HX_OUT)
if ($env:HX_PITCH -ne '0') {
  $esc=[Security.SecurityElement]::Escape($t)
  $lang=$s.Voice.Culture.Name
  $ssml="<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='$lang'><prosody pitch='$($env:HX_PITCH)%'>$esc</prosody></speak>"
  try { $s.SpeakSsml($ssml) } catch { $s.Speak($t) }
} else { $s.Speak($t) }
$s.SetOutputToNull(); $s.Dispose()"#;
        ps(script, &[
            ("HX_VOICE", voice), ("HX_RATE", sapi_rate.to_string()), ("HX_VOL", ((volume * 100.0).round() as i32).to_string()),
            ("HX_PITCH", if pitch_pct > 0 { format!("+{pitch_pct}") } else { pitch_pct.to_string() }),
            ("HX_IN", src.0.to_string_lossy().into()), ("HX_OUT", out.to_string_lossy().into()),
        ])?;
    }
    #[cfg(target_os = "macos")]
    {
        let mut c = cmd("say");
        if !voice.is_empty() { c.args(["-v", &voice]); }
        c.args(["-r", &((180.0 * rate) as i32).to_string(), "--file-format=WAVE", "--data-format=LEI16@22050", "-o"]).arg(out).arg("-f").arg(&src.0);
        run(c)?;
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        let eng = vs["engine"].as_str().ok_or("Install espeak-ng to export WAV audio")?;
        let mut c = cmd(eng);
        if !voice.is_empty() { c.args(["-v", &voice]); }
        c.args(["-s", &((175.0 * rate) as i32).to_string(), "-p", &((pitch * 50.0).min(99.0) as i32).to_string(), "-a", &((volume * 100.0) as i32).to_string(), "-w"]).arg(out).arg("-f").arg(&src.0);
        run(c)?;
    }
    if std::fs::metadata(out).map(|m| m.len()).unwrap_or(0) <= 44 { return Err("Speech engine produced no audio".into()); }
    Ok(())
}

fn clipboard() -> Result<String, String> {
    #[cfg(windows)]
    {
        let out = ps("[Console]::OutputEncoding=[Text.Encoding]::UTF8; $t = Get-Clipboard -Raw; if ($t) { [Console]::Out.Write($t) }", &[])?;
        return Ok(out);
    }
    #[cfg(target_os = "macos")]
    {
        return run(cmd("pbpaste"));
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        for (p, a) in [("wl-paste", vec!["-n"]), ("xclip", vec!["-o", "-selection", "clipboard"]), ("xsel", vec!["-ob"])] {
            let mut c = cmd(p); c.args(a);
            if let Ok(o) = run(c) { return Ok(o); }
        }
        Err("No clipboard tool found".into())
    }
}

fn dispatch(req: HelperReq) -> Result<Value, String> {
    match req.action.as_str() {
        "voices" => voices(),
        "clipboard" => Ok(json!({"text": clipboard()?})),
        "export_wav" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let mut out = PathBuf::from(path);
            if out.extension().is_none() { out.set_extension("wav"); }
            synthesize(&req.payload, &out)?;
            Ok(json!({"path": out.to_string_lossy(), "bytes": std::fs::metadata(&out).map(|m| m.len()).unwrap_or(0)}))
        }
        "synthesize" => {
            let t = Tmp(tmp_path("wav"));
            synthesize(&req.payload, &t.0)?;
            let b = std::fs::read(&t.0).map_err(|e| e.to_string())?;
            Ok(json!({"wav_base64": base64::engine::general_purpose::STANDARD.encode(b)}))
        }
        other => Err(format!("Unknown tts action: {other}")),
    }
}

fn main() {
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
    fn voice_matching() {
        let l = vec![("Microsoft Hedda Desktop".to_string(), "de-DE".to_string()), ("Microsoft Zira Desktop".to_string(), "en-US".to_string())];
        assert_eq!(pick_voice(&l, "Microsoft Hedda - German (Germany)", "de-DE").as_deref(), Some("Microsoft Hedda Desktop"));
        assert_eq!(pick_voice(&l, "Other", "en-GB").as_deref(), Some("Microsoft Zira Desktop"));
        assert_eq!(pick_voice(&l, "", "ja-JP"), None);
    }
}
