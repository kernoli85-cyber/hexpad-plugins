// HexPad Official Plugin: Data Tree Viewer (JS, Docked)
const T = (k) => api.t(k);
const TF = (k, v) => api.tf(k, v);
const E = (s) => api.esc(s);
const selText = (ctx) => { const s = ctx.getSelection(); return (typeof s === "string" ? s : s?.text) || ""; };
const copyText = async (s) => { try { await navigator.clipboard.writeText(s); api.toast(T("Copied to clipboard"), "ok"); } catch (e) { api.toast(String(e), "error"); } };

function xmlToObj(el) {
  const o = {};
  for (const a of el.attributes) o["@" + a.name] = a.value;
  const kids = [...el.children];
  const txt = [...el.childNodes].filter(n => n.nodeType === 3 || n.nodeType === 4).map(n => n.nodeValue).join("").trim();
  if (!kids.length && !el.attributes.length) return txt;
  if (txt) o["#text"] = txt;
  for (const k of kids) { const v = xmlToObj(k); if (k.tagName in o) { if (!Array.isArray(o[k.tagName])) o[k.tagName] = [o[k.tagName]]; o[k.tagName].push(v); } else o[k.tagName] = v; }
  return o;
}
function parse(src) {
  const s = src.trim();
  if (!s) throw new Error(T("Nothing to show"));
  if (s.startsWith("<")) {
    const d = new DOMParser().parseFromString(s, "application/xml");
    const err = d.querySelector("parsererror"); if (err) throw new Error(err.textContent.trim().split("\n")[0]);
    return { fmt: "XML", data: { [d.documentElement.tagName]: xmlToObj(d.documentElement) } };
  }
  try { return { fmt: "JSON", data: JSON.parse(s) }; }
  catch (e) {
    const ls = s.split(/\r?\n/).filter(l => l.trim());
    if (ls.length > 1 && ls.every(l => /^\s*[\[{]/.test(l))) { try { return { fmt: "NDJSON", data: ls.map(l => JSON.parse(l)) }; } catch {} }
    throw e;
  }
}
const childPath = (p, k) => typeof k === "number" ? p + "[" + k + "]" : /^[A-Za-z_$][\w$]*$/.test(k) ? p + "." + k : p + "[" + JSON.stringify(k) + "]";
function query(data, q) {
  const toks = []; const re = /\.\.([\w$@-]+|\*)|\.([\w$@-]+|\*)|\[(\d+|\*)\]|\[\s*"([^"]*)"\s*\]|\[\s*'([^']*)'\s*\]|([\w$@-]+)/g;
  let m; const s = q.trim().replace(/^\$/, "");
  while ((m = re.exec(s))) toks.push(m[1] ? { deep: m[1] } : { k: m[2] ?? m[3] ?? m[4] ?? m[5] ?? m[6] });
  let cur = [{ v: data, p: "$" }];
  const kids = (n) => n.v && typeof n.v === "object" ? Object.entries(n.v).map(([k, v]) => ({ k, v, p: childPath(n.p, Array.isArray(n.v) ? +k : k) })) : [];
  for (const t of toks) {
    const nx = [];
    for (const n of cur) {
      if (t.deep) { const walk = (x) => { for (const c of kids(x)) { if (t.deep === "*" || c.k === t.deep) nx.push(c); walk(c); } }; walk(n); }
      else for (const c of kids(n)) if (t.k === "*" || c.k === t.k) nx.push(c);
    }
    cur = nx;
  }
  return cur;
}
const st = { q: "", sel: null, depth: 2, data: null };
api.registerDockPanel({
  id: "data-tree", title: "Data Tree", icon: "🌳", side: "right", defaultSize: 380,
  render(host, ctx) {
    const rerender = () => this.render(host, ctx);
    let res = null, err = "";
    try { res = parse(ctx.getText()); } catch (e) { err = e.message || String(e); }
    st.data = res?.data;
    let nodes = 0, maxd = 0;
    const count = (v, d) => { nodes++; maxd = Math.max(maxd, d); if (v && typeof v === "object") for (const c of Object.values(v)) count(c, d + 1); };
    if (res) count(res.data, 0);
    host.innerHTML = '<div class="v220-dock-form"><div class="v220-row"><input id="dt-q" class="v220-inp" placeholder="' + E(T("Search or $.path…")) + '" value="' + E(st.q) + '"><button class="v220-btn" id="dt-ref" title="' + E(T("Refresh")) + '">↻</button></div>' +
      '<div class="v220-row"><button class="v220-btn" id="dt-exp">' + E(T("Expand all")) + '</button><button class="v220-btn" id="dt-col">' + E(T("Collapse all")) + "</button>" + (res && res.fmt !== "JSON" ? '<button class="v220-btn" id="dt-json">→ JSON</button>' : "") + "</div>" +
      (err ? '<div class="v270-err">' + E(err) + "</div>" : '<div class="v220-stat">' + res.fmt + " · " + E(TF("{n} nodes · depth {d}", { n: nodes, d: maxd })) + '</div><div id="dt-tree" class="v270-tree v220-list" data-no-i18n style="overflow:auto"></div><div id="dt-info"></div>') + "</div>";
    const on = (id, ev, fn) => { const el = host.querySelector("#" + id); if (el) el[ev] = fn; };
    on("dt-ref", "onclick", rerender);
    on("dt-exp", "onclick", () => { st.depth = 99; rerender(); });
    on("dt-col", "onclick", () => { st.depth = 0; rerender(); });
    on("dt-json", "onclick", () => ctx.openNewTab("data.json", JSON.stringify(st.data, null, 2)));
    if (!res) { on("dt-q", "oninput", e => st.q = e.target.value); return; }
    const tree = host.querySelector("#dt-tree");
    const info = host.querySelector("#dt-info");
    const showInfo = (v, p) => {
      st.sel = { v, p };
      info.innerHTML = '<div class="v270-pre" data-no-i18n>' + E(p) + '</div><div class="v220-row" style="margin-top:4px"><button class="v220-btn" data-a="p">' + E(T("Copy path")) + '</button><button class="v220-btn" data-a="v">' + E(T("Copy value")) + '</button><button class="v220-btn" data-a="t">' + E(T("Open as Tab")) + "</button></div>";
      const val = () => typeof v === "string" ? v : JSON.stringify(v, null, 2);
      info.querySelector('[data-a="p"]').onclick = () => copyText(p);
      info.querySelector('[data-a="v"]').onclick = () => copyText(val());
      info.querySelector('[data-a="t"]').onclick = () => ctx.openNewTab("node.json", JSON.stringify(v, null, 2));
    };
    const valHtml = (v) => v === null ? '<span class="n">null</span>' : typeof v === "string" ? '<span class="s">' + E(JSON.stringify(v.length > 200 ? v.slice(0, 200) + "…" : v)) + "</span>" : '<span class="n">' + E(String(v)) + "</span>";
    const node = (k, v, p, d) => {
      const key = '<span class="k">' + E(String(k)) + "</span>: ";
      if (v && typeof v === "object") {
        const el = document.createElement("details");
        const arr = Array.isArray(v); const ents = Object.entries(v);
        const sm = document.createElement("summary");
        sm.innerHTML = key + (arr ? "[" + ents.length + "]" : "{" + ents.length + "}");
        sm.onclick = () => showInfo(v, p);
        el.appendChild(sm);
        let built = false;
        const build = () => { if (built) return; built = true; for (const [ck, cv] of ents.slice(0, 1000)) el.appendChild(node(ck, cv, childPath(p, arr ? +ck : ck), d + 1)); if (ents.length > 1000) { const x = document.createElement("div"); x.className = "v270-leaf v220-muted"; x.textContent = "… +" + (ents.length - 1000); el.appendChild(x); } };
        el.ontoggle = () => { if (el.open) build(); };
        if (d < st.depth && (st.depth < 99 || d < 12)) { el.open = true; build(); }
        return el;
      }
      const el = document.createElement("div"); el.className = "v270-leaf"; el.innerHTML = key + valHtml(v); el.onclick = () => showInfo(v, p); return el;
    };
    const draw = () => {
      tree.innerHTML = "";
      const q = st.q.trim();
      if (!q) { tree.appendChild(node("$", res.data, "$", 0)); return; }
      let hits = [];
      if (q.startsWith("$")) hits = query(res.data, q);
      else { const lq = q.toLowerCase(); const walk = (v, p, k) => { if (hits.length >= 500) return; if (String(k).toLowerCase().includes(lq) || ((v === null || typeof v !== "object") && String(v).toLowerCase().includes(lq))) hits.push({ v, p }); if (v && typeof v === "object") for (const [ck, cv] of Object.entries(v)) walk(cv, childPath(p, Array.isArray(v) ? +ck : ck), ck); }; walk(res.data, "$", ""); }
      const h = document.createElement("div"); h.className = "v220-muted"; h.textContent = TF("{n} matches", { n: hits.length }); tree.appendChild(h);
      for (const x of hits.slice(0, 500)) tree.appendChild(node(x.p, x.v, x.p, 99));
    };
    on("dt-q", "oninput", e => { st.q = e.target.value; draw(); });
    draw();
  }
});
api.registerContextMenu({ id: "ctx-data-tree", label: "Open in Data Tree", target: "tab", when: d => /\.(json|xml|ndjson|jsonl|svg|xaml|csproj|config)$/i.test(d.name || ""), action: () => api.openDockPanel("data-tree", "right") });
api.registerCommand("Plugin: Data Tree", () => api.openDockPanel("data-tree", "right"));
api.registerToolbarButton({ id: "data-tree", titleKey: "Data Tree", iconSvg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2.5v9h3M3 7h3"/><rect x="6" y="5.5" width="7" height="3" rx=".8"/><rect x="6" y="10" width="7" height="3" rx=".8"/></svg>', order: 94, onClick: () => api.openDockPanel("data-tree", "right") });
