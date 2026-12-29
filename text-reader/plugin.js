// HexPad Official Plugin: Text Reader (offline text-to-speech)
const T = (k) => api.t(k);
const TF = (k, v) => api.tf(k, v);
const E = (s) => api.esc(s);
const synth = window.speechSynthesis;

const cfg = { voice: "", rate: 1, pitch: 1, volume: 1, scope: "auto", scroll: true, words: true };
const st = { mode: "idle", sents: [], i: 0, docId: null, gen: 0, audio: null, timer: 0, word: null, status: "", host: null, ctx: null, sys: [], sysLoaded: false };
const save = () => api.storage.set("cfg", cfg).catch(() => {});
api.storage.get("cfg", {}).then(c => { Object.assign(cfg, c || {}); refresh(); });

function splitSentences(text, base) {
  const out = [];
  const re = /[^.!?。！？…\n]+(?:[.!?。！？…]+["'»“”)\]]*|\n|$)|[.!?。！？…]+/g;
  let m;
  while ((m = re.exec(text))) {
    const raw = m[0];
    const lead = raw.length - raw.trimStart().length;
    const body = raw.trim();
    if (!body || !/[\p{L}\p{N}]/u.test(body)) continue;
    let off = m.index + lead, rest = body;
    while (rest.length > 280) {
      let cut = rest.lastIndexOf(" ", 280); if (cut < 80) cut = 280;
      const part = rest.slice(0, cut).trimEnd();
      out.push({ from: base + off, to: base + off + part.length, text: part });
      const next = rest.slice(cut); const skip = next.length - next.trimStart().length;
      off += cut + skip; rest = next.trimStart();
    }
    if (rest) out.push({ from: base + off, to: base + off + rest.length, text: rest });
  }
  return out;
}

const STOP = {
  de: ["der", "die", "und", "das", "ist", "nicht", "ein", "mit", "auf", "für", "sich"],
  en: ["the", "and", "is", "of", "to", "that", "with", "for", "this", "are", "was"],
  fr: ["le", "la", "les", "et", "est", "des", "une", "que", "pour", "dans", "pas"],
  es: ["el", "la", "los", "y", "es", "que", "una", "por", "para", "con", "del"],
  it: ["il", "che", "di", "e", "è", "per", "una", "non", "con", "della", "sono"],
  pl: ["i", "w", "nie", "się", "na", "jest", "że", "to", "z", "do", "jak"],
  nl: ["de", "het", "een", "en", "van", "is", "niet", "dat", "op", "voor", "met"],
  pt: ["o", "a", "de", "que", "e", "não", "um", "uma", "para", "com", "os"],
  tr: ["ve", "bir", "bu", "için", "ile", "da", "de", "çok", "olarak", "gibi", "daha"],
};
function detectLang(text) {
  const s = text.slice(0, 4000);
  if (/[\u3040-\u30ff]/.test(s)) return "ja";
  if (/[\uac00-\ud7af]/.test(s)) return "ko";
  if (/[\u4e00-\u9fff]/.test(s)) return "zh";
  if (/[\u0400-\u04ff]/.test(s)) return "ru";
  if (/[\u0600-\u06ff]/.test(s)) return "ar";
  if (/[\u0370-\u03ff]/.test(s)) return "el";
  const words = s.toLowerCase().match(/\p{L}+/gu) || [];
  let best = "", score = 0;
  for (const [l, list] of Object.entries(STOP)) {
    const set = new Set(list); let n = 0;
    for (const w of words) if (set.has(w)) n++;
    if (n > score) { score = n; best = l; }
  }
  return score >= 2 ? best : api.getLang();
}
const base = (l) => String(l || "").toLowerCase().split(/[-_]/)[0];
const vkey = (n) => n.toLowerCase().replace(" desktop", "").split(" - ")[0].trim();

function voices() {
  const web = (synth ? synth.getVoices() : []).filter(v => v.localService !== false)
    .map(v => ({ id: "w:" + v.voiceURI, name: v.name, lang: v.lang, web: v }));
  const have = new Set(web.map(v => vkey(v.name)));
  const extra = st.sys.filter(v => !have.has(vkey(v.name))).map(v => ({ id: "s:" + v.name, name: v.name, lang: v.lang, web: null }));
  return web.concat(extra);
}
function chooseVoice(text) {
  const all = voices();
  if (cfg.voice) { const v = all.find(x => x.id === cfg.voice); if (v) return v; }
  const want = detectLang(text);
  return all.find(v => base(v.lang) === want && v.web) || all.find(v => base(v.lang) === want)
    || all.find(v => base(v.lang) === api.getLang()) || all[0] || null;
}
function loadSys() {
  if (st.sysLoaded) return;
  st.sysLoaded = true;
  api.invokeHelper("voices").then(r => { st.sys = r.voices || []; st.engine = r.engine; refresh(); }).catch(() => { st.engine = null; refresh(); });
}
if (synth) synth.addEventListener("voiceschanged", refresh);
api.onUnload(() => { stop(); if (synth) synth.removeEventListener("voiceschanged", refresh); window.removeEventListener("keydown", hotkey, true); });

const ctxOf = () => st.ctx || api.ctx();
function highlight() {
  const c = ctxOf();
  if (!c || !c.highlightRanges || st.docId == null) return;
  const s = st.sents[st.i];
  if (st.mode === "idle" || !s) { c.highlightRanges([], { docId: st.docId }); return; }
  const r = [{ from: s.from, to: s.to, kind: "secondary" }];
  if (cfg.words && st.word) r.push({ from: s.from + st.word[0], to: s.from + st.word[1], kind: "primary" });
  c.highlightRanges(r, { docId: st.docId, scroll: cfg.scroll });
}
function clearHighlight() {
  const c = ctxOf();
  if (c && c.highlightRanges && st.docId != null) c.highlightRanges([], { docId: st.docId });
}
function halt() {
  st.gen++;
  clearInterval(st.timer); st.timer = 0;
  if (synth) synth.cancel();
  if (st.audio) { st.audio.pause(); URL.revokeObjectURL(st.audio.src); st.audio = null; }
}
function wordAt(text, idx) {
  let a = Math.max(0, Math.min(text.length, idx));
  while (a < text.length && /\s/.test(text[a])) a++;
  let b = a;
  while (b < text.length && !/\s/.test(text[b])) b++;
  return b > a ? [a, b] : null;
}
function setWord(w) { st.word = w; highlight(); paintNow(); }

function speakCurrent() {
  halt();
  const gen = st.gen;
  const s = st.sents[st.i];
  if (!s) { stop("Finished reading"); return; }
  st.mode = "playing"; st.word = null; st.status = "";
  highlight(); paint();
  const v = st.voice;
  const next = () => { if (gen !== st.gen) return; st.i++; speakCurrent(); };
  const fail = (e) => { if (gen !== st.gen) return; stop(); st.status = String(e); paint(); api.toast(String(e), "error"); };
  if (v && !v.web) {
    api.invokeHelper("synthesize", { text: s.text, voice: v.name, lang: v.lang, rate: cfg.rate, pitch: cfg.pitch, volume: cfg.volume }).then(r => {
      if (gen !== st.gen) return;
      const bin = Uint8Array.from(atob(r.wav_base64), ch => ch.charCodeAt(0));
      const a = new Audio(URL.createObjectURL(new Blob([bin], { type: "audio/wav" })));
      st.audio = a;
      a.onended = next;
      a.onerror = () => fail(T("Audio playback failed"));
      st.timer = setInterval(() => { if (a.duration) setWord(wordAt(s.text, Math.floor(s.text.length * a.currentTime / a.duration))); }, 120);
      a.play().catch(fail);
    }).catch(fail);
    return;
  }
  const u = new SpeechSynthesisUtterance(s.text);
  if (v) { u.voice = v.web; u.lang = v.lang; }
  u.rate = cfg.rate; u.pitch = cfg.pitch; u.volume = cfg.volume;
  let gotBoundary = false;
  u.onboundary = (e) => {
    if (gen !== st.gen || (e.name && e.name !== "word")) return;
    gotBoundary = true;
    const w = e.charLength ? [e.charIndex, e.charIndex + e.charLength] : wordAt(s.text, e.charIndex);
    setWord(w);
  };
  u.onstart = () => {
    if (gen !== st.gen) return;
    const t0 = Date.now();
    st.timer = setInterval(() => {
      if (gotBoundary || gen !== st.gen) { clearInterval(st.timer); return; }
      const idx = Math.floor((Date.now() - t0) / 1000 * 14 * cfg.rate);
      if (idx < s.text.length) setWord(wordAt(s.text, idx));
    }, 150);
  };
  u.onend = next;
  u.onerror = (e) => { if (e.error === "interrupted" || e.error === "canceled") return; fail(e.error || "speech error"); };
  st.utt = u;
  synth.speak(u);
}

function source(scope) {
  const c = ctxOf();
  const d = c && c.activeDoc();
  if (!d || d.pluginViewId) return null;
  const text = c.getText();
  const sel = c.getSelection() || { from: 0, to: 0, text: "" };
  let from = 0, to = text.length;
  if (scope === "selection" || (scope === "auto" && sel.to > sel.from)) {
    if (sel.to <= sel.from) return { empty: "Select some text first" };
    from = sel.from; to = sel.to;
  } else if (scope === "cursor") {
    from = c.getCursor ? c.getCursor() : sel.from;
  }
  return { docId: d.id, text: text.slice(from, to), from };
}
function start(scope, clip) {
  stop();
  const src = clip != null ? { docId: null, text: clip, from: 0 } : source(scope || cfg.scope);
  if (!src) { api.toast(T("No text document is open"), "warn"); return; }
  if (src.empty) { api.toast(T(src.empty), "warn"); return; }
  const sents = splitSentences(src.text, src.from);
  if (!sents.length) { api.toast(T("Nothing to read"), "warn"); return; }
  st.voice = chooseVoice(src.text);
  if (!st.voice && !synth) { api.toast(T("No speech voices are available on this system"), "error"); return; }
  st.sents = sents; st.i = 0; st.docId = src.docId;
  speakCurrent();
}
function pause() {
  if (st.mode !== "playing") return;
  halt(); st.mode = "paused"; paint();
}
function resume() { if (st.mode === "paused") speakCurrent(); }
function toggle() { if (st.mode === "playing") pause(); else if (st.mode === "paused") resume(); else start(); }
function stop(msg) {
  halt();
  clearHighlight();
  st.mode = "idle"; st.word = null; st.status = msg || "";
  paint();
}
function skip(d) {
  if (st.mode === "idle") return;
  st.i = Math.max(0, st.i + d);
  if (st.i >= st.sents.length) { stop("Finished reading"); return; }
  if (st.mode === "paused") { st.word = null; highlight(); paint(); } else speakCurrent();
}
async function readClipboard() {
  try {
    let t;
    try { t = (await api.invokeHelper("clipboard")).text || ""; }
    catch { t = await navigator.clipboard.readText(); }
    if (!t.trim()) { api.toast(T("Clipboard is empty"), "warn"); return; }
    start(null, t);
  } catch (e) { api.toast(T("Could not read the clipboard"), "error"); }
}
async function exportWav() {
  const src = st.mode !== "idle" ? { text: st.sents.map(s => s.text).join("\n") } : source(cfg.scope);
  if (!src || src.empty || !src.text.trim()) { api.toast(T(src && src.empty || "Nothing to read"), "warn"); return; }
  const v = chooseVoice(src.text);
  const path = await api.pickFile(T("Export as WAV"), [["WAV", ["wav"]]], true, "reading.wav");
  if (!path) return;
  st.status = "Exporting audio…"; paint();
  try {
    const r = await api.invokeHelper("export_wav", { text: src.text, path, voice: v ? v.name : "", lang: v ? v.lang : detectLang(src.text), rate: cfg.rate, pitch: cfg.pitch, volume: cfg.volume });
    st.status = "Audio exported"; paint();
    api.toast(TF("Saved {path}", { path: r.path }), "ok");
  } catch (e) { st.status = String(e); paint(); api.toast(String(e), "error"); }
}

function paintNow() {
  const h = st.host; if (!h) return;
  const el = h.querySelector("#tr-now"); if (!el) return;
  const s = st.sents[st.i];
  if (st.mode === "idle" || !s) { el.textContent = ""; el.style.display = "none"; return; }
  el.style.display = "";
  const w = st.word;
  el.innerHTML = w ? E(s.text.slice(0, w[0])) + '<mark style="background:rgba(255,190,60,.45);color:inherit;border-radius:2px">' + E(s.text.slice(w[0], w[1])) + "</mark>" + E(s.text.slice(w[1])) : E(s.text);
}
function paint() {
  const h = st.host; if (!h || !h.querySelector("#tr-play")) return;
  const q = (id) => h.querySelector("#" + id);
  q("tr-play").textContent = st.mode === "playing" ? "⏸ " + T("Pause") : st.mode === "paused" ? "▶ " + T("Resume") : "▶ " + T("Read aloud");
  for (const id of ["tr-stop", "tr-prev", "tr-next"]) q(id).disabled = st.mode === "idle";
  const prog = st.mode === "idle" ? "" : TF("Sentence {i} of {n}", { i: st.i + 1, n: st.sents.length }) + (st.voice ? " · " + st.voice.name : "");
  q("tr-status").textContent = [prog, st.status ? T(st.status) : ""].filter(Boolean).join(" · ") || T("Ready");
  paintNow();
}
function refresh() { if (st.host) panel.render(st.host, st.ctx); }

const panel = {
  id: "text-reader", title: "Text Reader", icon: "🔊", side: "right", defaultSize: 340,
  render(host, ctx) {
    st.host = host; st.ctx = ctx;
    loadSys();
    const all = voices();
    const ui = api.getLang();
    let names = null; try { names = new Intl.DisplayNames([ui], { type: "language" }); } catch {}
    const groups = {};
    for (const v of all) (groups[base(v.lang)] ||= []).push(v);
    const lname = (l) => { try { return names ? names.of(l) : l; } catch { return l; } };
    const order = Object.keys(groups).sort((a, b) => (b === ui) - (a === ui) || lname(a).localeCompare(lname(b)));
    const opts = '<option value="">' + E(T("Automatic (detect language)")) + "</option>" + order.map(l =>
      '<optgroup label="' + E(lname(l)) + '">' + groups[l].map(v => '<option value="' + E(v.id) + '"' + (v.id === cfg.voice ? " selected" : "") + ">" + E(v.name) + (v.web ? "" : " (" + E(T("system")) + ")") + "</option>").join("") + "</optgroup>").join("");
    const slider = (id, label, min, max, step, val) => '<label style="display:grid;grid-template-columns:80px 1fr 44px;gap:8px;align-items:center"><span>' + E(T(label)) + '</span><input type="range" id="tr-' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '"><span id="tr-' + id + '-v" class="v220-muted">' + Number(val).toFixed(1) + "</span></label>";
    const scopes = [["auto", "Selection or whole document"], ["selection", "Selection only"], ["cursor", "From cursor"], ["all", "Whole document"]];
    host.innerHTML = '<div class="v220-dock-form" style="display:flex;flex-direction:column;gap:8px">' +
      '<div class="v220-row v270-wrap"><button class="v220-btn primary" id="tr-play" title="Ctrl+Shift+K"></button><button class="v220-btn" id="tr-stop" title="' + E(T("Stop")) + '">⏹</button><button class="v220-btn" id="tr-prev" title="' + E(T("Previous sentence")) + '">⏮</button><button class="v220-btn" id="tr-next" title="' + E(T("Next sentence")) + '">⏭</button></div>' +
      '<div id="tr-status" class="v220-muted" data-no-i18n></div>' +
      '<div id="tr-now" class="v270-pre" data-no-i18n style="white-space:pre-wrap"></div>' +
      '<label>' + E(T("Read")) + '<select id="tr-scope" class="v220-inp" style="width:100%">' + scopes.map(([k, l]) => '<option value="' + k + '"' + (cfg.scope === k ? " selected" : "") + ">" + E(T(l)) + "</option>").join("") + "</select></label>" +
      '<label>' + E(T("Voice")) + '<select id="tr-voice" class="v220-inp" style="width:100%">' + opts + "</select></label>" +
      (all.length ? "" : '<div class="v270-err">' + E(T("No speech voices are available on this system")) + "</div>") +
      slider("rate", "Speed", 0.5, 2.5, 0.1, cfg.rate) + slider("pitch", "Pitch", 0, 2, 0.1, cfg.pitch) + slider("volume", "Volume", 0, 1, 0.1, cfg.volume) +
      '<label class="v270-check"><input type="checkbox" id="tr-scroll"' + (cfg.scroll ? " checked" : "") + ">" + E(T("Auto-scroll")) + "</label>" +
      '<label class="v270-check"><input type="checkbox" id="tr-words"' + (cfg.words ? " checked" : "") + ">" + E(T("Highlight current word")) + "</label>" +
      '<div class="v220-row v270-wrap"><button class="v220-btn" id="tr-clip">' + E(T("Read clipboard")) + '</button><button class="v220-btn" id="tr-wav"' + (st.engine === null ? " disabled" : "") + ">" + E(T("Export as WAV")) + "</button></div>" +
      '<div class="v220-muted" style="font-size:11px">' + E(T("Uses the offline voices installed on your system.")) + "</div></div>";
    const q = (id) => host.querySelector("#tr-" + id);
    q("play").onclick = toggle;
    q("stop").onclick = () => stop();
    q("prev").onclick = () => skip(-1);
    q("next").onclick = () => skip(1);
    q("clip").onclick = readClipboard;
    q("wav").onclick = exportWav;
    q("scope").onchange = (e) => { cfg.scope = e.target.value; save(); };
    q("voice").onchange = (e) => { cfg.voice = e.target.value; save(); if (st.mode !== "idle") { st.voice = chooseVoice(st.sents.map(s => s.text).join(" ")); if (st.mode === "playing") speakCurrent(); } };
    for (const k of ["rate", "pitch", "volume"]) {
      q(k).oninput = (e) => { cfg[k] = +e.target.value; q(k + "-v").textContent = cfg[k].toFixed(1); };
      q(k).onchange = () => { save(); if (st.mode === "playing") speakCurrent(); };
    }
    for (const k of ["scroll", "words"]) q(k).onchange = (e) => { cfg[k] = e.target.checked; save(); highlight(); };
    paint();
  }
};
api.registerDockPanel(panel);
const open = () => api.openDockPanel("text-reader", "right");
function hotkey(e) {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.code === "KeyK") { e.preventDefault(); e.stopPropagation(); open(); toggle(); }
}
window.addEventListener("keydown", hotkey, true);
api.registerContextMenu({ id: "text-reader-ctx", label: "Read aloud", target: "editor", action: () => { open(); start(); } });
api.registerCommand("Plugin: Text Reader", open);
api.registerCommand("Text Reader: Read aloud", () => { open(); start(); });
api.registerCommand("Text Reader: Stop", () => stop());
api.registerToolbarButton({ id: "text-reader", titleKey: "Text Reader", iconSvg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6h2.5l3.5-3v10L5 10H2.5z"/><path d="M11 5.5a3.5 3.5 0 0 1 0 5"/><path d="M12.8 3.5a6 6 0 0 1 0 9"/></svg>', onClick: open });
