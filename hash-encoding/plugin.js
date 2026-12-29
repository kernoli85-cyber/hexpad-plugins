// HexPad Official Plugin: Hash & Encoding Toolbox (JS, Docked)
const T = (k) => api.t(k);
const TF = (k, v) => api.tf(k, v);
const E = (s) => api.esc(s);
const selText = (ctx) => { const s = ctx.getSelection(); return (typeof s === "string" ? s : s?.text) || ""; };
const copyText = async (s) => { try { await navigator.clipboard.writeText(s); api.toast(T("Copied to clipboard"), "ok"); } catch (e) { api.toast(String(e), "error"); } };

const enc = new TextEncoder();
const dec = (b) => new TextDecoder("utf-8", { fatal: true }).decode(b);
const hex = (b) => Array.from(b, x => x.toString(16).padStart(2, "0")).join("");
const unhex = (s) => { s = s.replace(/0x|[\s:,-]/gi, ""); if (!/^([0-9a-f]{2})*$/i.test(s)) throw new Error(T("Invalid hex")); return Uint8Array.from(s.match(/../g) || [], h => parseInt(h, 16)); };
const b64 = (b) => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => { s = s.trim().replace(/-/g, "+").replace(/_/g, "/").replace(/\s/g, ""); s += "=".repeat((4 - s.length % 4) % 4); return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
function crc32(b) { let c = -1; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } return ((c ^ -1) >>> 0).toString(16).padStart(8, "0"); }
function md5(b) {
  const S = [7,12,17,22,5,9,14,20,4,11,16,23,6,10,15,21];
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
  const n = ((b.length + 8) >> 6) + 1; const w = new Uint32Array(n * 16);
  b.forEach((x, i) => w[i >> 2] |= x << ((i % 4) * 8));
  w[b.length >> 2] |= 0x80 << ((b.length % 4) * 8);
  w[n * 16 - 2] = (b.length * 8) >>> 0; w[n * 16 - 1] = Math.floor(b.length / 0x20000000);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let o = 0; o < w.length; o += 16) {
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g; const r = i >> 4;
      if (r === 0) { F = (B & C) | (~B & D); g = i; } else if (r === 1) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; } else if (r === 2) { F = B ^ C ^ D; g = (3 * i + 5) % 16; } else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + w[o + g]) | 0; A = D; D = C; C = B; const s = S[r * 4 + (i % 4)]; B = (B + ((F << s) | (F >>> (32 - s)))) | 0;
    }
    a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
  }
  const out = new Uint8Array(16); const dv = new DataView(out.buffer); [a0, b0, c0, d0].forEach((v, i) => dv.setUint32(i * 4, v >>> 0, true)); return hex(out);
}
const sha = async (alg, b, key) => {
  if (key) { const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: alg }, false, ["sign"]); return hex(new Uint8Array(await crypto.subtle.sign("HMAC", k, b))); }
  return hex(new Uint8Array(await crypto.subtle.digest(alg, b)));
};
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b32 = (b) => { let bits = 0, v = 0, o = ""; for (const x of b) { v = (v << 8) | x; bits += 8; while (bits >= 5) { o += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } v &= (1 << bits) - 1; } if (bits) o += B32[(v << (5 - bits)) & 31]; return o.padEnd(Math.ceil(o.length / 8) * 8, "="); };
const unb32 = (s) => { let bits = 0, v = 0; const o = []; for (const c of s.toUpperCase().replace(/[=\s]/g, "")) { const i = B32.indexOf(c); if (i < 0) throw new Error(T("Invalid input")); v = (v << 5) | i; bits += 5; if (bits >= 8) { o.push((v >>> (bits - 8)) & 255); bits -= 8; } v &= (1 << bits) - 1; } return Uint8Array.from(o); };
const CODECS = {
  base64: ["Base64", s => b64(enc.encode(s)), s => dec(unb64(s))],
  base64url: ["Base64URL", s => b64(enc.encode(s)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), s => dec(unb64(s))],
  base32: ["Base32", s => b32(enc.encode(s)), s => dec(unb32(s))],
  hex: ["Hex", s => hex(enc.encode(s)), s => dec(unhex(s))],
  url: ["URL", s => encodeURIComponent(s), s => decodeURIComponent(s.replace(/\+/g, " "))],
  html: ["HTML entities", s => E(s), s => { const t = document.createElement("textarea"); t.innerHTML = s; return t.value; }],
  unicode: ["Unicode escape", s => s.split("").map(c => c.charCodeAt(0) > 127 ? "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c).join(""), s => s.replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))],
  json: ["JSON string", s => JSON.stringify(s), s => JSON.parse(s.trim().startsWith('"') ? s : '"' + s + '"')],
  binary: ["Binary", s => Array.from(enc.encode(s), x => x.toString(2).padStart(8, "0")).join(" "), s => dec(Uint8Array.from(s.match(/[01]{8}/g) || [], x => parseInt(x, 2)))],
  rot13: ["ROT13", s => s.replace(/[a-z]/gi, c => String.fromCharCode((c <= "Z" ? 65 : 97) + ((c.charCodeAt(0) - (c <= "Z" ? 65 : 97) + 13) % 26)))],
};
CODECS.rot13[2] = CODECS.rot13[1];
function decodeJwt(s) {
  const p = s.trim().replace(/^Bearer\s+/i, "").split(".");
  if (p.length < 2) throw new Error(T("Not a JWT"));
  const h = JSON.parse(dec(unb64(p[0]))), b = JSON.parse(dec(unb64(p[1])));
  const times = ["iat", "nbf", "exp"].filter(k => typeof b[k] === "number").map(k => k + ": " + new Date(b[k] * 1000).toISOString());
  if (typeof b.exp === "number") times.push(b.exp * 1000 < Date.now() ? T("Expired") : T("Not expired"));
  return JSON.stringify(h, null, 2) + "\n\n" + JSON.stringify(b, null, 2) + (times.length ? "\n\n" + times.join("\n") : "");
}
const st = { tab: "hash", own: false, input: "", key: "", cmp: "", codec: "base64", out: "", hashes: [], gen: "uuid", glen: "24", gcount: "5" };
function generate() {
  const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
  const len = Math.max(4, Math.min(512, +st.glen || 24));
  const pick = (set) => { let o = ""; while (o.length < len) { const x = rnd(1)[0]; if (x < 256 - (256 % set.length)) o += set[x % set.length]; } return o; };
  const one = {
    uuid: () => crypto.randomUUID(),
    hex: () => hex(rnd(Math.ceil(len / 2))).slice(0, len),
    password: () => pick("ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_=+"),
    alnum: () => pick("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"),
  }[st.gen];
  return Array.from({ length: Math.max(1, Math.min(100, +st.gcount || 1)) }, one).join("\n");
}
api.registerDockPanel({
  id: "hash-encoding", title: "Hash & Encoding", icon: "#", side: "right", defaultSize: 380,
  render(host, ctx) {
    const rerender = () => this.render(host, ctx);
    const src = () => st.own ? st.input : (selText(ctx) || ctx.getText());
    const tabs = [["hash", "Hash"], ["enc", "Encoding"], ["jwt", "JWT"], ["gen", "Generator"], ["time", "Timestamp"]];
    let body = "";
    if (st.tab !== "gen") body += '<label class="v270-check"><input type="checkbox" id="he-own"' + (st.own ? " checked" : "") + ">" + E(T("Use custom input")) + "</label>" + (st.own ? '<textarea id="he-in" class="v220-ta" rows="4">' + E(st.input) + "</textarea>" : "");
    if (st.tab === "hash") body += '<input id="he-key" type="password" class="v220-inp" placeholder="' + E(T("HMAC key (optional)")) + '" value="' + E(st.key) + '"><input id="he-cmp" class="v220-inp" placeholder="' + E(T("Compare with expected hash…")) + '" value="' + E(st.cmp) + '"><button class="v220-btn v220-btn-primary" id="he-hash">' + E(T("Compute hashes")) + '</button><div id="he-res" class="v220-list" data-no-i18n></div>';
    if (st.tab === "enc") body += '<div class="v220-row"><select id="he-codec" class="v220-inp">' + Object.entries(CODECS).map(([k, c]) => '<option value="' + k + '"' + (k === st.codec ? " selected" : "") + ">" + E(T(c[0])) + "</option>").join("") + '</select><button class="v220-btn v220-btn-primary" id="he-e">' + E(T("Encode")) + '</button><button class="v220-btn" id="he-d">' + E(T("Decode")) + "</button></div>";
    if (st.tab === "jwt") body += '<button class="v220-btn v220-btn-primary" id="he-jwt">' + E(T("Decode JWT")) + '</button><div class="v220-muted" style="font-size:11.5px">' + E(T("Decodes only; the signature is not verified.")) + "</div>";
    if (st.tab === "gen") body += '<div class="v220-row"><select id="he-gen" class="v220-inp">' + [["uuid", "UUID v4"], ["hex", "Hex"], ["password", "Password"], ["alnum", "Alphanumeric"]].map(([k, l]) => '<option value="' + k + '"' + (k === st.gen ? " selected" : "") + ">" + E(T(l)) + "</option>").join("") + '</select><input id="he-glen" type="number" class="v220-inp v220-inp-sm" title="' + E(T("Length")) + '" value="' + E(st.glen) + '"><input id="he-gcount" type="number" class="v220-inp v220-inp-sm" title="' + E(T("Count")) + '" value="' + E(st.gcount) + '"></div><button class="v220-btn v220-btn-primary" id="he-g">' + E(T("Generate")) + "</button>";
    if (st.tab === "time") body += '<div class="v220-row"><button class="v220-btn v220-btn-primary" id="he-t">' + E(T("Convert")) + '</button><button class="v220-btn" id="he-now">' + E(T("Now")) + "</button></div>";
    if (st.tab !== "hash") body += '<div id="he-err" class="v270-err"></div><textarea id="he-out" class="v220-ta" rows="10" readonly>' + E(st.out) + '</textarea><div class="v220-row"><button class="v220-btn" id="he-copy">' + E(T("Copy")) + '</button><button class="v220-btn" id="he-tab">' + E(T("Open as Tab")) + '</button><button class="v220-btn" id="he-ins">' + E(T("Insert")) + "</button></div>";
    host.innerHTML = '<div class="v220-dock-form"><div class="v270-tabs">' + tabs.map(([k, l]) => '<button class="v220-btn' + (st.tab === k ? " active" : "") + '" data-t="' + k + '">' + E(T(l)) + "</button>").join("") + "</div>" + body + "</div>";
    const on = (id, ev, fn) => { const el = host.querySelector("#" + id); if (el) el[ev] = fn; };
    host.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { st.tab = b.dataset.t; st.out = ""; rerender(); });
    on("he-own", "onchange", e => { st.own = e.target.checked; rerender(); });
    on("he-in", "oninput", e => st.input = e.target.value);
    on("he-key", "oninput", e => st.key = e.target.value);
    on("he-codec", "onchange", e => st.codec = e.target.value);
    on("he-gen", "onchange", e => st.gen = e.target.value);
    on("he-glen", "oninput", e => st.glen = e.target.value);
    on("he-gcount", "oninput", e => st.gcount = e.target.value);
    const drawH = () => {
      const box = host.querySelector("#he-res"); if (!box) return;
      const c = st.cmp.trim().toLowerCase();
      box.innerHTML = st.hashes.map(([n, v], i) => '<div class="v220-list-item" data-h="' + i + '" style="word-break:break-all;font-family:monospace;font-size:11px"><span class="v220-badge">' + E(n) + "</span> " + (c && c === v ? '<span class="v270-ok">✓ ' + E(T("Match")) + "</span> " : "") + v + "</div>").join("");
      box.querySelectorAll("[data-h]").forEach(el => el.onclick = () => copyText(st.hashes[+el.dataset.h][1]));
    };
    on("he-cmp", "oninput", e => { st.cmp = e.target.value; drawH(); });
    on("he-hash", "onclick", async () => {
      const b = enc.encode(src()); const out = [];
      if (!st.key) out.push(["MD5", md5(b)], ["CRC32", crc32(b)]);
      for (const a of ["SHA-1", "SHA-256", "SHA-384", "SHA-512"]) out.push([(st.key ? "HMAC-" : "") + a, await sha(a, b, st.key)]);
      st.hashes = out; drawH();
    });
    drawH();
    const run = (fn) => { const er = host.querySelector("#he-err"); try { st.out = fn(); er.textContent = ""; } catch (e) { st.out = ""; er.textContent = e.message || String(e); } host.querySelector("#he-out").value = st.out; };
    on("he-e", "onclick", () => run(() => CODECS[st.codec][1](src())));
    on("he-d", "onclick", () => run(() => CODECS[st.codec][2](src())));
    on("he-jwt", "onclick", () => run(() => decodeJwt(src())));
    on("he-g", "onclick", () => run(generate));
    const ts = (d) => { if (isNaN(d)) throw new Error(T("Invalid date")); return "Unix: " + Math.floor(d / 1000) + "\nUnix ms: " + d.getTime() + "\nISO 8601: " + d.toISOString() + "\nUTC: " + d.toUTCString() + "\n" + T("Local") + ": " + d.toLocaleString(); };
    on("he-t", "onclick", () => run(() => { const s = src().trim(); return ts(/^-?\d+(\.\d+)?$/.test(s) ? new Date(Math.abs(+s) < 1e11 ? +s * 1000 : +s) : new Date(s)); }));
    on("he-now", "onclick", () => run(() => ts(new Date())));
    on("he-copy", "onclick", () => copyText(st.out));
    on("he-tab", "onclick", () => ctx.openNewTab("output.txt", st.out));
    on("he-ins", "onclick", () => ctx.replaceSelection(st.out));
  }
});
api.registerCommand("Plugin: Hash & Encoding", () => api.openDockPanel("hash-encoding", "right"));
api.registerToolbarButton({ id: "hash-encoding", titleKey: "Hash & Encoding", iconSvg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M6 2.5L4.5 13.5M11.5 2.5L10 13.5M2.5 5.8h11M2 10.2h11"/></svg>', order: 92, onClick: () => api.openDockPanel("hash-encoding", "right") });
