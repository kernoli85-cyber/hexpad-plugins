// HexPad Official Plugin: HTTP / REST Scratchpad (Native Helper, Docked)
const T = (k) => api.t(k);
const TF = (k, v) => api.tf(k, v);
const E = (s) => api.esc(s);
const selText = (ctx) => { const s = ctx.getSelection(); return (typeof s === "string" ? s : s?.text) || ""; };
const copyText = async (s) => { try { await navigator.clipboard.writeText(s); api.toast(T("Copied to clipboard"), "ok"); } catch (e) { api.toast(String(e), "error"); } };

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"];
const st = { method: "GET", url: "https://httpbin.org/get", headers: "", body: "", auth: "", timeout: "15", vars: "", tab: "body", rtab: "body", res: null, err: "", busy: false, hist: [], saved: [], loaded: false };
const interp = (s) => { const m = {}; for (const l of st.vars.split("\n")) { const i = l.indexOf("="); if (i > 0) m[l.slice(0, i).trim()] = l.slice(i + 1).trim(); } return s.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (x, k) => m[k] ?? x); };
function buildHeaders() {
  const hs = interp(st.headers).split("\n").map(l => { const i = l.indexOf(":"); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : null; }).filter(Boolean);
  const has = (n) => hs.some(h => h[0].toLowerCase() === n);
  if (st.auth.trim() && !has("authorization")) hs.push(["Authorization", /^(Bearer|Basic|Token) /i.test(st.auth.trim()) ? interp(st.auth.trim()) : "Bearer " + interp(st.auth.trim())]);
  const b = st.body.trim();
  if (b && !has("content-type") && /^[\[{]/.test(b)) hs.push(["Content-Type", "application/json"]);
  return hs;
}
function parseHttp(text) {
  const ls = text.replace(/\r/g, "").split("\n");
  let i = 0;
  while (i < ls.length && (!ls[i].trim() || /^\s*(#|\/\/|@)/.test(ls[i]))) { const v = /^@([\w.-]+)\s*=\s*(.*)$/.exec(ls[i]); if (v) st.vars = (st.vars ? st.vars + "\n" : "") + v[1] + "=" + v[2]; i++; }
  const m = /^(?:(GET|POST|PUT|PATCH|DELETE|HEAD)\s+)?(\S+)/i.exec((ls[i] || "").trim());
  if (!m) return false;
  st.method = (m[1] || "GET").toUpperCase(); st.url = m[2]; i++;
  const hs = [];
  while (i < ls.length && ls[i].trim() && ls[i].includes(":")) hs.push(ls[i++].trim());
  st.headers = hs.join("\n");
  st.body = ls.slice(i).join("\n").split(/\n###/)[0].trim();
  return true;
}
function parseCurl(text) {
  const toks = (text.replace(/\\\r?\n/g, " ").match(/'[^']*'|"(?:\\.|[^"\\])*"|\S+/g) || []).map(t => /^['"]/.test(t) ? t.slice(1, -1) : t);
  const hs = []; let method = "", body = "", url = "";
  for (let i = 1; i < toks.length; i++) {
    const t = toks[i];
    if (t === "-X" || t === "--request") method = toks[++i].toUpperCase();
    else if (t === "-H" || t === "--header") hs.push(toks[++i]);
    else if (["-d", "--data", "--data-raw", "--data-binary"].includes(t)) body = toks[++i];
    else if (t === "-u" || t === "--user") hs.push("Authorization: Basic " + btoa(toks[++i]));
    else if (t === "-I" || t === "--head") method = "HEAD";
    else if (/^https?:\/\//.test(t)) url = t;
  }
  if (!url) return false;
  st.url = url; st.headers = hs.join("\n"); st.body = body; st.method = method || (body ? "POST" : "GET");
  return true;
}
const q = (s) => "'" + s.replace(/'/g, "'\\''") + "'";
const toCurl = () => ["curl -X " + st.method + " " + q(interp(st.url)), ...buildHeaders().map(h => "-H " + q(h[0] + ": " + h[1])), ...(st.body.trim() ? ["--data-raw " + q(interp(st.body))] : [])].join(" \\\n  ");
const toHttp = () => st.method + " " + st.url + "\n" + (st.headers.trim() ? st.headers.trim() + "\n" : "") + (st.body.trim() ? "\n" + st.body.trim() + "\n" : "");
const snap = () => ({ method: st.method, url: st.url, headers: st.headers, body: st.body });
const stripSecrets = (s) => ({ ...s, headers: s.headers.split("\n").filter(l => !/^(authorization|cookie|x-api-key|api-key)\s*:/i.test(l)).join("\n") });
const pretty = (b) => { try { return JSON.stringify(JSON.parse(b), null, 2); } catch { return b; } };
api.registerDockPanel({
  id: "http-scratchpad", title: "HTTP Scratchpad", icon: "🌐", side: "right", defaultSize: 420,
  render(host, ctx) {
    const rerender = () => this.render(host, ctx);
    if (!st.loaded) { st.loaded = true; api.storage.get("saved", []).then(v => { st.saved = v; if (v.length) rerender(); }); api.storage.get("vars", "").then(v => { if (!st.vars && v) { st.vars = v; rerender(); } }); }
    const tabs = (cur, list, attr) => '<div class="v270-tabs">' + list.map(([id, l]) => '<button class="v220-btn' + (cur === id ? " active" : "") + '" ' + attr + '="' + id + '">' + E(T(l)) + "</button>").join("") + "</div>";
    const ta = (id, val, ph, rows) => '<textarea id="' + id + '" class="v220-ta" rows="' + rows + '" placeholder="' + E(ph) + '">' + E(val) + "</textarea>";
    let pane = "";
    if (st.tab === "body") pane = ta("ht-body", st.body, T("Optional JSON request body…"), 5) + '<div class="v220-row"><button class="v220-btn" id="ht-fmt">' + E(T("Format JSON")) + '</button><button class="v220-btn" id="ht-fromtab">' + E(T("Use active tab")) + "</button></div>";
    else if (st.tab === "headers") pane = ta("ht-headers", st.headers, "Accept: application/json", 5) + '<input id="ht-auth" type="password" class="v220-inp" placeholder="' + E(T("Bearer token (not saved)")) + '" value="' + E(st.auth) + '">';
    else if (st.tab === "vars") pane = ta("ht-vars", st.vars, "host=https://example.com", 4) + '<div class="v220-muted" style="font-size:11.5px">' + E(T("Use {{name}} in URL, headers and body.")) + '</div><div class="v220-row"><label class="v220-lbl">' + E(T("Timeout (s)")) + '</label><input id="ht-timeout" type="number" class="v220-inp v220-inp-sm" value="' + E(st.timeout) + '"></div>';
    else pane = '<div class="v220-list" data-no-i18n>' + [...st.saved.map((s, i) => ["s", i, s]), ...st.hist.map((s, i) => ["h", i, s])].map(([k, i, s]) => '<div class="v220-list-item" data-k="' + k + '" data-i="' + i + '">' + (k === "s" ? "★ " : "") + '<span class="v220-badge">' + E(s.method) + "</span> " + E(s.url) + (k === "s" ? ' <button class="v220-btn" data-del="' + i + '">✕</button>' : "") + "</div>").join("") + "</div>";
    const r = st.res;
    const status = st.busy ? T("Sending…") : st.err ? st.err : r ? r.status + " " + r.status_text + " · " + r.duration_ms + " ms · " + api.humanBytes(r.size_bytes) : "";
    const cls = st.err || (r && r.status >= 400) ? "v270-err" : r ? "v270-ok" : "v220-muted";
    host.innerHTML = '<div class="v220-dock-form"><div class="v220-row"><select id="ht-method" class="v220-inp v220-inp-sm">' + METHODS.map(m => "<option" + (m === st.method ? " selected" : "") + ">" + m + "</option>").join("") + '</select><input id="ht-url" class="v220-inp" placeholder="https://…" value="' + E(st.url) + '"></div>' +
      '<div class="v220-row"><button class="v220-btn v220-btn-primary" id="ht-send"' + (st.busy ? " disabled" : "") + ">▶ " + E(T("Send Request")) + '</button><button class="v220-btn" id="ht-save">★ ' + E(T("Save")) + '</button><button class="v220-btn" id="ht-load">' + E(T("Load from tab")) + '</button><button class="v220-btn" id="ht-curl">' + E(T("Copy as cURL")) + '</button><button class="v220-btn" id="ht-http">.http</button></div>' +
      tabs(st.tab, [["body", "Body"], ["headers", "Headers"], ["vars", "Variables"], ["hist", "History"]], "data-tab") + pane +
      '<span id="ht-status" class="' + cls + '">' + E(status) + "</span>" +
      (r ? tabs(st.rtab, [["body", "Response"], ["headers", "Headers"]], "data-rtab") + '<textarea id="ht-resp" class="v220-ta" rows="12" readonly>' + E(st.rtab === "headers" ? r.headers.map(h => h[0] + ": " + h[1]).join("\n") : pretty(r.body)) + '</textarea><div class="v220-row"><button class="v220-btn" id="ht-open">' + E(T("Open as Tab")) + '</button><button class="v220-btn" id="ht-copy">' + E(T("Copy")) + "</button></div>" : "") + "</div>";
    const $ = (id) => host.querySelector("#" + id);
    const on = (id, ev, fn) => { const el = $(id); if (el) el[ev] = fn; };
    on("ht-method", "onchange", e => st.method = e.target.value);
    for (const k of ["url", "body", "headers", "auth", "timeout", "vars"]) on("ht-" + k, "oninput", e => st[k] = e.target.value);
    on("ht-vars", "onchange", () => api.storage.set("vars", st.vars));
    host.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { st.tab = b.dataset.tab; rerender(); });
    host.querySelectorAll("[data-rtab]").forEach(b => b.onclick = () => { st.rtab = b.dataset.rtab; rerender(); });
    host.querySelectorAll("[data-k]").forEach(el => el.onclick = () => { Object.assign(st, (el.dataset.k === "s" ? st.saved : st.hist)[+el.dataset.i]); st.tab = "body"; rerender(); });
    host.querySelectorAll("[data-del]").forEach(b => b.onclick = (e) => { e.stopPropagation(); st.saved.splice(+b.dataset.del, 1); api.storage.set("saved", st.saved); rerender(); });
    const send = async () => {
      st.busy = true; st.err = ""; rerender();
      try {
        st.res = await api.invokeHelper("send_request", { method: st.method, url: interp(st.url).trim(), headers: buildHeaders(), body: st.body.trim() ? interp(st.body) : null, timeout_ms: (Math.min(60, Math.max(1, +st.timeout || 15))) * 1000 });
        st.hist = [snap(), ...st.hist].slice(0, 20);
      } catch (e) { st.res = null; st.err = T("Error") + ": " + String(e); }
      st.busy = false; rerender();
    };
    on("ht-send", "onclick", send);
    on("ht-url", "onkeydown", e => { if (e.key === "Enter") send(); });
    on("ht-save", "onclick", () => { st.saved.unshift(stripSecrets(snap())); api.storage.set("saved", st.saved); ctx.toast(T("Saved"), "ok"); rerender(); });
    on("ht-load", "onclick", () => { const txt = (selText(ctx) || ctx.getText()).trim(); const ok = /^curl\s/.test(txt) ? parseCurl(txt) : parseHttp(txt); if (!ok) ctx.toast(T("No request found"), "warn"); rerender(); });
    on("ht-curl", "onclick", () => copyText(toCurl()));
    on("ht-http", "onclick", () => ctx.openNewTab("request.http", toHttp()));
    on("ht-fmt", "onclick", () => { st.body = pretty(st.body); rerender(); });
    on("ht-fromtab", "onclick", () => { st.body = selText(ctx) || ctx.getText(); rerender(); });
    on("ht-open", "onclick", () => { const ct = r.content_type || ""; ctx.openNewTab("response." + (ct.includes("json") ? "json" : ct.includes("html") ? "html" : ct.includes("xml") ? "xml" : "txt"), pretty(r.body)); });
    on("ht-copy", "onclick", () => copyText($("ht-resp").value));
  }
});
api.registerStatusItem({ id: "http-send-status", text: "▶ HTTP", title: "Open HTTP / REST Scratchpad", when: d => /\.(http|rest)$/i.test(d.name || ""), onClick: () => api.openDockPanel("http-scratchpad", "right") });
api.registerCommand("Plugin: HTTP / REST Scratchpad (Docked)", () => api.openDockPanel("http-scratchpad", "right"));
const HTTP_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="5.8"/><path d="M2.5 8h11M8 2.2c1.8 1.6 2.6 3.7 2.6 5.8S9.8 12.2 8 13.8M8 2.2C6.2 3.8 5.4 5.9 5.4 8s.8 4.2 2.6 5.8"/></svg>';
api.registerToolbarButton({ id: "http-scratchpad", titleKey: "HTTP / REST Scratchpad", iconSvg: HTTP_ICON_SVG, order: 60, onClick: () => api.openDockPanel("http-scratchpad", "right") });
