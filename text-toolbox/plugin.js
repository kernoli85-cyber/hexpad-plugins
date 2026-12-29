// HexPad Official Plugin: Text Toolbox (JS, Docked)
const T = (k) => api.t(k);
const TF = (k, v) => api.tf(k, v);
const E = (s) => api.esc(s);
const selText = (ctx) => { const s = ctx.getSelection(); return (typeof s === "string" ? s : s?.text) || ""; };
const copyText = async (s) => { try { await navigator.clipboard.writeText(s); api.toast(T("Copied to clipboard"), "ok"); } catch (e) { api.toast(String(e), "error"); } };

const L = (fn) => (s) => { const end = s.endsWith("\n"); const ls = (end ? s.slice(0, -1) : s).split("\n"); return fn(ls).join("\n") + (end ? "\n" : ""); };
const words = (s) => s.replace(/([a-z0-9])([A-Z])/g, "$1 $2").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const perLine = (fn) => L(ls => ls.map(fn));
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
const GROUPS = [
  ["Lines", [
    ["Sort A→Z", L(l => l.sort((a, b) => a.localeCompare(b)))],
    ["Sort Z→A", L(l => l.sort((a, b) => b.localeCompare(a)))],
    ["Natural sort", L(l => l.sort((a, b) => a.localeCompare(b, undefined, { numeric: true })))],
    ["Sort by length", L(l => l.sort((a, b) => a.length - b.length))],
    ["Remove duplicates", L(l => [...new Set(l)])],
    ["Only duplicates", L(l => { const c = new Map(); l.forEach(x => c.set(x, (c.get(x) || 0) + 1)); return [...c].filter(([, n]) => n > 1).map(([x]) => x); })],
    ["Remove empty lines", L(l => l.filter(x => x.trim()))],
    ["Trim lines", perLine(x => x.trim())],
    ["Trim trailing spaces", perLine(x => x.trimEnd())],
    ["Reverse lines", L(l => l.reverse())],
    ["Shuffle lines", L(l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; })],
    ["Number lines", L(l => l.map((x, i) => (i + 1) + ". " + x))],
    ["Join lines", L(l => [l.map(x => x.trim()).filter(Boolean).join(" ")])],
    ["Collapse spaces", s => s.replace(/[ \t]{2,}/g, " ")],
  ]],
  ["Case", [
    ["UPPERCASE", s => s.toUpperCase()], ["lowercase", s => s.toLowerCase()],
    ["Title Case", s => s.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase())],
    ["Sentence case", s => s.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (m, a, b) => a + b.toUpperCase())],
    ["camelCase", perLine(x => words(x).map((w, i) => i ? cap(w) : w.toLowerCase()).join(""))],
    ["PascalCase", perLine(x => words(x).map(cap).join(""))],
    ["snake_case", perLine(x => words(x).map(w => w.toLowerCase()).join("_"))],
    ["kebab-case", perLine(x => words(x).map(w => w.toLowerCase()).join("-"))],
    ["CONSTANT_CASE", perLine(x => words(x).map(w => w.toUpperCase()).join("_"))],
    ["slug", perLine(x => x.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""))],
  ]],
  ["Whitespace & cleanup", [
    ["Tabs → 4 spaces", s => s.replace(/\t/g, "    ")],
    ["4 spaces → tabs", perLine(x => x.replace(/^( {4})+/, m => "\t".repeat(m.length / 4)))],
    ["Remove accents", s => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")],
    ["Straight quotes", s => s.replace(/[“”„«»]/g, '"').replace(/[‘’‚]/g, "'")],
    ["Strip HTML tags", s => s.replace(/<[^>]+>/g, "")],
    ["Reverse text", s => [...s].reverse().join("")],
  ]],
];
const st = { pre: "", suf: "", keep: "", wrap: "80", q: "" };
api.registerDockPanel({
  id: "text-toolbox", title: "Text Toolbox", icon: "✂", side: "right", defaultSize: 340,
  render(host, ctx) {
    const sel = selText(ctx); const src = sel || ctx.getText();
    const lines = src ? src.split("\n").length : 0;
    const wc = src.trim() ? src.trim().split(/\s+/).length : 0;
    host.innerHTML = '<div class="v220-dock-form"><div class="v220-stat">' + E(TF("{l} lines · {w} words · {c} chars", { l: lines, w: wc, c: src.length })) + " · " + api.humanBytes(new TextEncoder().encode(src).length) + "</div>" +
      '<div class="v220-muted" style="font-size:11.5px">' + E(sel ? T("Applies to the selection") : T("Applies to the whole document")) + "</div>" +
      '<input id="tt-q" class="v220-inp" placeholder="' + E(T("Search actions…")) + '" value="' + E(st.q) + '">' +
      GROUPS.map((g, gi) => '<label class="v220-lbl">' + E(T(g[0])) + '</label><div class="v220-btn-grid">' + g[1].map((a, ai) => '<button class="v220-btn" data-g="' + gi + '" data-a="' + ai + '">' + E(T(a[0])) + "</button>").join("") + "</div>").join("") +
      '<label class="v220-lbl">' + E(T("Prefix / suffix")) + '</label><div class="v220-row"><input id="tt-pre" class="v220-inp" placeholder="' + E(T("Prefix")) + '" value="' + E(st.pre) + '"><input id="tt-suf" class="v220-inp" placeholder="' + E(T("Suffix")) + '" value="' + E(st.suf) + '"><button class="v220-btn" id="tt-affix">' + E(T("Apply")) + "</button></div>" +
      '<label class="v220-lbl">' + E(T("Filter lines")) + '</label><div class="v220-row"><input id="tt-keep" class="v220-inp" placeholder="' + E(T("Contains…")) + '" value="' + E(st.keep) + '"><button class="v220-btn" id="tt-k">' + E(T("Keep")) + '</button><button class="v220-btn" id="tt-d">' + E(T("Remove")) + "</button></div>" +
      '<label class="v220-lbl">' + E(T("Word wrap")) + '</label><div class="v220-row"><input id="tt-wrap" type="number" class="v220-inp v220-inp-sm" value="' + E(st.wrap) + '"><button class="v220-btn" id="tt-w">' + E(T("Apply")) + "</button></div>" +
      '<label class="v220-lbl">' + E(T("Insert")) + '</label><div class="v220-row"><button class="v220-btn" data-i="uuid">UUID</button><button class="v220-btn" data-i="date">' + E(T("Date")) + '</button><button class="v220-btn" data-i="iso">ISO 8601</button><button class="v220-btn" data-i="unix">Unix</button><button class="v220-btn" data-i="lorem">Lorem ipsum</button></div>' +
      '<button class="v220-btn" id="tt-freq">' + E(T("Word frequency")) + "</button></div>";
    const $ = (id) => host.querySelector("#" + id);
    const apply = (fn, label) => {
      const s = selText(ctx);
      if (s && ctx.replaceSelection) { ctx.replaceSelection(fn(s)); this.render(host, ctx); }
      else ctx.setText(fn(ctx.getText()));
      ctx.toast(T("Applied") + ": " + label, "ok");
    };
    const filt = () => host.querySelectorAll("[data-g]").forEach(b => b.style.display = b.textContent.toLowerCase().includes(st.q.toLowerCase()) ? "" : "none");
    $("tt-q").oninput = e => { st.q = e.target.value; filt(); }; filt();
    host.querySelectorAll("[data-g]").forEach(b => b.onclick = () => { const a = GROUPS[+b.dataset.g][1][+b.dataset.a]; apply(a[1], T(a[0])); });
    for (const k of ["pre", "suf", "keep", "wrap"]) $("tt-" + k).oninput = e => st[k] = e.target.value;
    $("tt-affix").onclick = () => apply(perLine(x => st.pre + x + st.suf), T("Prefix / suffix"));
    $("tt-k").onclick = () => apply(L(l => l.filter(x => x.includes(st.keep))), T("Keep"));
    $("tt-d").onclick = () => apply(L(l => l.filter(x => !x.includes(st.keep))), T("Remove"));
    $("tt-w").onclick = () => { const n = Math.max(10, +st.wrap || 80); apply(s => s.split(/\n\s*\n/).map(p => { const out = []; let cur = ""; for (const w of p.split(/\s+/).filter(Boolean)) { if (cur && cur.length + w.length + 1 > n) { out.push(cur); cur = w; } else cur = cur ? cur + " " + w : w; } if (cur) out.push(cur); return out.join("\n"); }).join("\n\n"), T("Word wrap")); };
    const ins = { uuid: () => crypto.randomUUID(), date: () => new Date().toLocaleDateString(), iso: () => new Date().toISOString(), unix: () => String(Math.floor(Date.now() / 1000)), lorem: () => "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua." };
    host.querySelectorAll("[data-i]").forEach(b => b.onclick = () => ctx.insertAtCursor(ins[b.dataset.i]()));
    $("tt-freq").onclick = () => { const m = new Map(); for (const w of src.toLowerCase().match(/[\p{L}\p{N}']+/gu) || []) m.set(w, (m.get(w) || 0) + 1); ctx.openNewTab("word-frequency.csv", "word,count\n" + [...m].sort((a, b) => b[1] - a[1]).slice(0, 500).map(([w, c]) => w + "," + c).join("\n")); };
  }
});
api.registerCommand("Plugin: Text Toolbox", () => api.openDockPanel("text-toolbox", "right"));
const TXT_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12L5.5 4l3 8M3.5 9.5h4"/><path d="M10.5 7.5c1.2-.8 3-.5 3 1.2V12M13.5 9.8c-1.8 0-3 .6-3 1.5s1 1 2 1 1-.5 1-1"/></svg>';
api.registerToolbarButton({ id: "text-toolbox", titleKey: "Text Toolbox", iconSvg: TXT_ICON_SVG, order: 85, onClick: () => api.openDockPanel("text-toolbox", "right") });
