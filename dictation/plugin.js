// HexPad Official Plugin: Dictation (offline speech-to-text)
const T = (k) => api.t(k);
const TF = (k, v) => api.tf(k, v);
const E = (s) => api.esc(s);

const cfg = { pack: "", lang: "", auto: true, punct: false, caps: true, mic: "" };
const LANGS = [["de", "German"], ["en", "English"], ["fr", "French"], ["es", "Spanish"], ["it", "Italian"], ["nl", "Dutch"], ["pl", "Polish"], ["pt", "Portuguese"], ["ru", "Russian"], ["tr", "Turkish"], ["zh", "Chinese"], ["ja", "Japanese"], ["ko", "Korean"]];
const langOf = () => cfg.lang || api.getLang();
const S = { st: null, mgr: false, busy: "", on: false, starting: false, partial: "", status: "", host: null, ctx: null, level: 0, buf: [], chain: Promise.resolve(), last: "", mics: [] };
const save = () => api.storage.set("cfg", cfg).catch(() => {});
api.storage.get("cfg", {}).then(c => { Object.assign(cfg, c || {}); refresh(); });

const CMDS = {
  de: [["neuer absatz", "\n\n"], ["neue zeile", "\n"], ["fragezeichen", "?"], ["ausrufezeichen", "!"], ["doppelpunkt", ":"], ["semikolon", ";"], ["strichpunkt", ";"], ["komma", ","], ["punkt", "."]],
  en: [["new paragraph", "\n\n"], ["new line", "\n"], ["newline", "\n"], ["question mark", "?"], ["exclamation mark", "!"], ["exclamation point", "!"], ["full stop", "."], ["semicolon", ";"], ["colon", ":"], ["comma", ","], ["period", "."]],
  fr: [["nouveau paragraphe", "\n\n"], ["nouvelle ligne", "\n"], ["point d'interrogation", "?"], ["point d'exclamation", "!"], ["deux points", ":"], ["point virgule", ";"], ["virgule", ","], ["point", "."]],
  es: [["nuevo párrafo", "\n\n"], ["nueva línea", "\n"], ["signo de interrogación", "?"], ["signo de exclamación", "!"], ["dos puntos", ":"], ["punto y coma", ";"], ["coma", ","], ["punto", "."]],
  it: [["nuovo paragrafo", "\n\n"], ["nuova riga", "\n"], ["punto interrogativo", "?"], ["punto esclamativo", "!"], ["due punti", ":"], ["punto e virgola", ";"], ["virgola", ","], ["punto", "."]],
  nl: [["nieuwe alinea", "\n\n"], ["nieuwe regel", "\n"], ["vraagteken", "?"], ["uitroepteken", "!"], ["dubbele punt", ":"], ["puntkomma", ";"], ["komma", ","], ["punt", "."]],
  pl: [["nowy akapit", "\n\n"], ["nowa linia", "\n"], ["znak zapytania", "?"], ["wykrzyknik", "!"], ["dwukropek", ":"], ["średnik", ";"], ["przecinek", ","], ["kropka", "."]],
  pt: [["novo parágrafo", "\n\n"], ["nova linha", "\n"], ["ponto de interrogação", "?"], ["ponto de exclamação", "!"], ["dois pontos", ":"], ["ponto e vírgula", ";"], ["vírgula", ","], ["ponto final", "."], ["ponto", "."]],
  ru: [["новый абзац", "\n\n"], ["новая строка", "\n"], ["вопросительный знак", "?"], ["восклицательный знак", "!"], ["двоеточие", ":"], ["точка с запятой", ";"], ["запятая", ","], ["точка", "."]],
  tr: [["yeni paragraf", "\n\n"], ["yeni satır", "\n"], ["soru işareti", "?"], ["ünlem işareti", "!"], ["iki nokta", ":"], ["noktalı virgül", ";"], ["virgül", ","], ["nokta", "."]],
  zh: [["新段落", "\n\n"], ["换行", "\n"], ["问号", "？"], ["感叹号", "！"], ["冒号", "："], ["逗号", "，"], ["句号", "。"]],
  ja: [["改行", "\n"], ["疑問符", "？"], ["感嘆符", "！"], ["読点", "、"], ["句点", "。"]],
  ko: [["새 문단", "\n\n"], ["새 줄", "\n"], ["물음표", "?"], ["느낌표", "!"], ["콜론", ":"], ["쉼표", ","], ["마침표", "."]],
};
const CJK = (l) => l === "zh" || l === "ja";

function format(raw, before, lang) {
  let t = raw.trim();
  if (!t) return "";
  if (!cfg.auto) t = t.replace(/[.,!?;:…。，、？！：；]+(?=\s|$)/g, "").replace(/[。，、？！：；]/g, "").replace(/\s+/g, " ").trim();
  if (cfg.punct) {
    for (const [w, r] of CMDS[lang] || []) {
      const esc = w.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
      const re = CJK(lang) ? new RegExp("[。，、？！]*" + esc + "[。，、？！]*", "g")
        : new RegExp("[,.;:!?…]*(^|\\s)" + esc + "(?![\\p{L}\\p{N}])[.,!?;:]*", "giu");
      t = t.replace(re, r);
    }
    t = t.replace(/[ \t]*\n[ \t]*/g, "\n").replace(/ +([.,!?;:])/g, "$1");
  }
  if (cfg.auto && t && !/[.!?…。？！\n,;:，、：；]$/.test(t)) t += CJK(lang) ? "。" : ".";
  const prev = before.slice(-40);
  let lead = "";
  if (prev && !/\s$/.test(prev) && !/^[.,!?;:\n。，、？！：]/.test(t) && !CJK(lang) && !/[(\[{"'«]$/.test(prev)) lead = " ";
  let out = lead + t;
  if (cfg.caps && !CJK(lang)) {
    const trimmed = prev.replace(/[ \t]+$/, "");
    let cap = !trimmed || /[.!?\n]$/.test(trimmed), res = "";
    for (const ch of out) {
      if (cap && /\p{L}/u.test(ch)) { res += ch.toLocaleUpperCase(lang === "auto" ? undefined : lang); cap = false; continue; }
      if (/\p{N}/u.test(ch)) cap = false;
      if (/[.!?\n]/.test(ch)) cap = true;
      res += ch;
    }
    out = res;
  }
  return out;
}

const ctxOf = () => S.ctx || api.ctx();
function insert(raw) {
  const c = ctxOf();
  const d = c && c.activeDoc();
  if (!d || d.pluginViewId) { S.status = "No text document is open"; return; }
  const pos = c.getCursor ? c.getCursor() : (c.getSelection() || {}).from || 0;
  const before = c.getText().slice(Math.max(0, pos - 40), pos);
  const out = format(raw, before, langOf());
  if (!out) return;
  c.insertAtCursor(out);
  S.last = (S.last + out).slice(-600);
}

const b64 = (arr) => { const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
function takeBuf() {
  const n = S.buf.reduce((a, b) => a + b.length, 0);
  const out = new Int16Array(n); let o = 0;
  for (const b of S.buf) { out.set(b, o); o += b.length; }
  S.buf = [];
  return out;
}
function handle(r) { for (const f of r.final || []) insert(f); S.partial = r.partial || ""; paint(); }
function pushPcm(pcm) { S.buf.push(pcm); }
function flush() {
  S.chain = S.chain.then(async () => {
    if (!S.on) return;
    const pcm = takeBuf();
    try { handle(await api.invokeHelper("feed", { pcm: b64(pcm) })); }
    catch (e) { fail(e); }
  });
  return S.chain;
}
function fail(e) { teardown(); S.on = false; S.status = String(e); api.toast(String(e), "error"); paint(); }

async function openMic() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error(T("Microphone access is not supported here"));
  S.status = "Waiting for microphone permission…"; paint();
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(cfg.mic ? { deviceId: { exact: cfg.mic } } : {}) } });
  } catch (e) {
    if (cfg.mic && (e.name === "OverconstrainedError" || e.name === "NotFoundError")) { cfg.mic = ""; save(); return openMic(); }
    if (e.name === "NotAllowedError" || e.name === "SecurityError") throw new Error(T("Microphone permission was denied. Allow microphone access for HexPad in your system settings."));
    if (e.name === "NotFoundError") throw new Error(T("No microphone found"));
    throw e;
  }
  S.stream = stream;
  const ac = new AudioContext();
  S.ac = ac;
  const src = ac.createMediaStreamSource(stream);
  const proc = ac.createScriptProcessor(4096, 1, 1);
  const ratio = ac.sampleRate / 16000;
  let phase = 0;
  proc.onaudioprocess = (ev) => {
    if (!S.on) return;
    const inp = ev.inputBuffer.getChannelData(0);
    let peak = 0;
    const out = [];
    while (phase < inp.length) {
      const a = Math.floor(phase), b = Math.min(inp.length, Math.floor(phase + ratio));
      let sum = 0; for (let i = a; i < Math.max(b, a + 1); i++) sum += inp[i];
      const v = sum / Math.max(1, b - a);
      peak = Math.max(peak, Math.abs(v));
      out.push(Math.max(-1, Math.min(1, v)) * 32767);
      phase += ratio;
    }
    phase -= inp.length;
    S.level = peak;
    pushPcm(Int16Array.from(out));
    paintLevel();
  };
  const mute = ac.createGain(); mute.gain.value = 0;
  src.connect(proc); proc.connect(mute); mute.connect(ac.destination);
  S.proc = proc;
  listMics();
}
function teardown() {
  clearInterval(S.tick); S.tick = 0;
  if (S.proc) { S.proc.onaudioprocess = null; S.proc.disconnect(); S.proc = null; }
  if (S.stream) { S.stream.getTracks().forEach(t => t.stop()); S.stream = null; }
  if (S.ac) { S.ac.close().catch(() => {}); S.ac = null; }
  S.level = 0;
}
async function listMics() {
  try {
    const ds = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default");
    const changed = ds.length !== S.mics.length || ds.some((d, i) => d.label !== S.mics[i].label);
    S.mics = ds;
    if (changed) refresh();
  } catch {}
}

const installedPacks = () => (S.st ? S.st.packs.filter(p => p.installed) : []);
function ensurePack() {
  const inst = installedPacks();
  if (inst.length && !inst.some(p => p.id === cfg.pack)) cfg.pack = (inst.find(p => p.id === "small") || inst.find(p => p.id === "base") || inst[0]).id;
}
async function loadStatus() {
  try { S.st = await api.invokeHelper("status"); ensurePack(); if (!installedPacks().length) S.mgr = true; }
  catch (e) { S.status = String(e); }
  refresh();
}

async function start(opts = {}) {
  if (S.on || S.starting) return;
  if (!S.st) await loadStatus();
  if (!S.st || !installedPacks().length) { S.mgr = true; S.status = "Install a speech model first"; refresh(); return; }
  const c = ctxOf(); const d = c && c.activeDoc();
  if (!d || d.pluginViewId) { api.toast(T("No text document is open"), "warn"); return; }
  S.starting = true; S.partial = ""; S.buf = []; S.last = ""; paint();
  try {
    if (!opts.noMic) await openMic();
    S.status = "Loading speech model…"; paint();
    await api.invokeHelper("start", { pack: cfg.pack, lang: langOf() });
    S.on = true; S.status = "Listening…";
    S.tick = setInterval(() => { if (!S.pending) { S.pending = true; flush().finally(() => { S.pending = false; }); } }, 350);
  } catch (e) { teardown(); S.status = e.message || String(e); api.toast(S.status, "error"); }
  S.starting = false; paint();
}
async function stop() {
  if (!S.on) return;
  teardown();
  await S.chain;
  S.on = false;
  const rest = takeBuf();
  S.status = "Transcribing…"; S.starting = true; S.stopping = true; paint();
  try { handle(await api.invokeHelper("stop", { pcm: b64(rest) })); S.status = "Dictation stopped"; } catch (e) { S.status = String(e); }
  S.partial = ""; S.starting = false; S.stopping = false;
  paint();
}
const toggle = () => (S.on ? stop() : start());

async function transcribeFile() {
  if (!installedPacks().length) { S.mgr = true; S.status = "Install a speech model first"; refresh(); return; }
  const path = await api.pickFile(T("Transcribe WAV file…"), [["WAV", ["wav"]]]);
  if (!path) return;
  S.status = "Transcribing…"; paint();
  try {
    const r = await api.invokeHelper("recognize_wav", { pack: cfg.pack, lang: langOf(), path });
    for (const s of r.segments) insert(s);
    S.status = r.segments.length ? "Transcription finished" : "No speech recognized";
  } catch (e) { S.status = String(e); api.toast(String(e), "error"); }
  paint();
}

const q = (id) => S.host && S.host.querySelector("#dc2-" + id);
function paintLevel() { const l = q("level"); if (l) l.style.width = Math.min(100, Math.round(S.level * 160)) + "%"; }
function paint() {
  if (!q("go")) return;
  const go = q("go");
  go.textContent = S.starting ? "⏳ " + T(S.stopping ? "Transcribing…" : "Starting…") : S.on ? "⏹ " + T("Stop dictation") : "🎙 " + T("Start dictation");
  go.disabled = S.starting;
  q("status").textContent = S.status ? T(S.status) : T("Ready");
  q("partial").textContent = S.partial;
  q("partial").style.display = S.partial ? "" : "none";
  q("last").textContent = S.last;
  q("last").style.display = S.last ? "" : "none";
  q("pack").disabled = S.on; q("lang").disabled = S.on;
  paintLevel();
}
function refresh() { if (S.host) panel.render(S.host, S.ctx); }

async function act(label, fn) {
  S.busy = label; refresh();
  try { await fn(); } catch (e) { S.status = String(e); api.toast(String(e), "error"); }
  S.busy = ""; ensurePack(); refresh();
}

const panel = {
  id: "dictation", title: "Dictation", icon: "🎙", side: "right", defaultSize: 340,
  render(host, ctx) {
    S.host = host; S.ctx = ctx;
    if (!S.st && !S.loading) { S.loading = true; loadStatus().finally(() => { S.loading = false; }); }
    const inst = installedPacks();
    const cmds = (CMDS[langOf()] || []).map(([w, r]) => w + " → " + (r === "\n" ? "↵" : r === "\n\n" ? "¶" : r)).join(" · ");
    let mgr = "";
    if (S.mgr && S.st) {
      const e = S.st.engine;
      const row = (id, name, size, on) => '<div class="v220-row" style="gap:4px;align-items:center"><div style="flex:1;min-width:0;font-size:11.5px">' + (on ? "✓ " : "") + E(name) + ' <span class="v220-muted">' + api.humanBytes(size || 0) + "</span></div>" +
        (on ? '<button class="v220-btn" data-dexp="' + id + '" title="' + E(T("Export pack")) + '">⇪</button><button class="v220-btn" data-drm="' + id + '" title="' + E(T("Remove")) + '">✕</button>'
          : '<button class="v220-btn" data-ddl="' + id + '"' + (S.busy ? " disabled" : "") + ">" + E(T("Download")) + "</button>") + "</div>";
      mgr = '<div id="dc2-packs" style="display:flex;flex-direction:column;gap:4px;border-top:1px solid var(--border, #8884);padding-top:8px">' +
        '<div class="v220-muted" style="font-size:11px">' + E(T("Optional speech models. After a one-time download or local import they work fully offline.")) + "</div>" +
        (S.busy ? '<div class="v220-muted" data-no-i18n>⏳ ' + E(S.busy) + "</div>" : "") +
        '<div class="v220-muted" data-no-i18n style="font-size:11px">' + E(e.name + " " + e.version) + "</div>" + S.st.packs.map(p => row(p.id, T(p.name), p.size, p.installed)).join("") +
        '<button class="v220-btn" id="dc2-imp"' + (S.busy ? " disabled" : "") + ">" + E(T("Install from file…")) + "</button></div>";
    }
    host.innerHTML = '<div class="v220-dock-form" style="display:flex;flex-direction:column;gap:8px">' +
      '<div class="v220-row v270-wrap"><button class="v220-btn primary" id="dc2-go" title="Ctrl+Shift+L"></button><button class="v220-btn" id="dc2-mgr">⚙ ' + E(T("Models")) + "</button></div>" +
      '<div style="height:4px;background:rgba(128,128,128,.2);border-radius:2px;overflow:hidden"><div id="dc2-level" style="height:100%;width:0;background:#3fb950;transition:width .08s"></div></div>' +
      '<div id="dc2-status" class="v220-muted" data-no-i18n></div>' +
      '<div id="dc2-partial" class="v270-pre" data-no-i18n style="white-space:pre-wrap;font-style:italic;opacity:.8"></div>' +
      '<div id="dc2-last" class="v270-pre" data-no-i18n style="white-space:pre-wrap;max-height:140px;overflow:auto"></div>' +
      '<label>' + E(T("Language")) + '<select id="dc2-lang" class="v220-inp" style="width:100%"><option value="auto"' + (langOf() === "auto" ? " selected" : "") + ">" + E(T("Detect automatically")) + "</option>" + LANGS.map(([k, n]) => '<option value="' + k + '"' + (langOf() === k ? " selected" : "") + ">" + E(T(n)) + "</option>").join("") + "</select></label>" +
      '<label>' + E(T("Speech model")) + '<select id="dc2-pack" class="v220-inp" style="width:100%">' + (inst.length ? inst.map(p => '<option value="' + p.id + '"' + (p.id === cfg.pack ? " selected" : "") + ">" + E(T(p.name)) + "</option>").join("") : '<option value="">' + E(T("No model installed")) + "</option>") + "</select></label>" +
      '<label>' + E(T("Microphone")) + '<select id="dc2-mic" class="v220-inp" style="width:100%"><option value="">' + E(T("System default")) + "</option>" + S.mics.map((m, i) => '<option value="' + E(m.deviceId) + '"' + (m.deviceId === cfg.mic ? " selected" : "") + ">" + E(m.label || T("Microphone") + " " + (i + 1)) + "</option>").join("") + "</select></label>" +
      '<label class="v270-check"><input type="checkbox" id="dc2-auto"' + (cfg.auto ? " checked" : "") + ">" + E(T("Automatic punctuation")) + "</label>" +
      '<label class="v270-check"><input type="checkbox" id="dc2-punct"' + (cfg.punct ? " checked" : "") + ">" + E(T("Spoken punctuation commands")) + "</label>" +
      '<label class="v270-check"><input type="checkbox" id="dc2-caps"' + (cfg.caps ? " checked" : "") + ">" + E(T("Automatic capitalization")) + "</label>" +
      (cmds && cfg.punct ? '<div class="v220-muted" data-no-i18n style="font-size:11px">' + E(cmds) + "</div>" : "") +
      '<div class="v220-row v270-wrap"><button class="v220-btn" id="dc2-file">' + E(T("Transcribe WAV file…")) + "</button></div>" +
      '<div class="v220-muted" style="font-size:11px">' + E(T("Speech is recognized offline on your computer. Ctrl+Shift+L starts and stops dictation.")) + "</div>" +
      mgr + "</div>";
    q("go").onclick = toggle;
    q("mgr").onclick = () => { S.mgr = !S.mgr; refresh(); };
    q("file").onclick = transcribeFile;
    q("pack").onchange = (e) => { cfg.pack = e.target.value; save(); };
    q("lang").onchange = (e) => { cfg.lang = e.target.value; save(); refresh(); };
    q("mic").onchange = (e) => { cfg.mic = e.target.value; save(); };
    for (const k of ["auto", "punct", "caps"]) q(k).onchange = (e) => { cfg[k] = e.target.checked; save(); refresh(); };
    const nameOf = (id) => T(S.st.packs.find(p => p.id === id).name);
    host.querySelectorAll("[data-ddl]").forEach(b => b.onclick = () => { const id = b.dataset.ddl; act(TF("Downloading {name}…", { name: nameOf(id) }), async () => { S.st = await api.invokeHelper("download_pack", { pack: id }); cfg.pack = id; save(); api.toast(T("Model pack installed"), "ok"); }); });
    host.querySelectorAll("[data-drm]").forEach(b => b.onclick = async () => { await stop(); act(T("Removing…"), async () => { S.st = await api.invokeHelper("remove_pack", { pack: b.dataset.drm }); }); });
    host.querySelectorAll("[data-dexp]").forEach(b => b.onclick = async () => { const id = b.dataset.dexp; const path = await api.pickFile(T("Export pack"), [["ZIP", ["zip"]]], true, "hexpad-dictation-" + id + ".zip"); if (path) act(T("Exporting…"), async () => { await api.invokeHelper("export_pack", { pack: id, path }); api.toast(T("Saved"), "ok"); }); });
    if (q("imp")) q("imp").onclick = async () => { const path = await api.pickFile(T("Install from file…"), [[T("Speech pack"), ["zip", "bin"]]]); if (path) act(T("Installing…"), async () => { const r = await api.invokeHelper("import_pack", { path }); S.st = r.status; cfg.pack = r.id; save(); api.toast(T("Model pack installed"), "ok"); }); };
    // Test hook: drives the same streaming recognizer path with supplied 16 kHz PCM.
    host.__dictation = { start: () => start({ noMic: true }), push: (a) => { pushPcm(Int16Array.from(a)); return flush(); }, stop, format, state: () => ({ on: S.on, mic: !!S.stream, level: S.level, partial: S.partial, status: S.status }) };
    paint();
  }
};
api.registerDockPanel(panel);
const open = () => api.openDockPanel("dictation", "right");
function hotkey(e) {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.code === "KeyL") { e.preventDefault(); e.stopPropagation(); open(); toggle(); }
}
window.addEventListener("keydown", hotkey, true);
api.onUnload(() => { window.removeEventListener("keydown", hotkey, true); if (S.on) { teardown(); S.on = false; api.invokeHelper("stop", {}).catch(() => {}); } });
api.registerCommand("Plugin: Dictation", open);
api.registerCommand("Dictation: Start or stop", () => { open(); toggle(); });
api.registerToolbarButton({ id: "dictation", titleKey: "Dictation", iconSvg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="1.5" width="4" height="8" rx="2"/><path d="M3.5 7.5a4.5 4.5 0 0 0 9 0"/><path d="M8 12v2.5M5.5 14.5h5"/></svg>', onClick: open });
