// HexPad Official Plugin: Markdown Live-TOC & Offline Mermaid Diagrams (JS, Docked)
const T = (k) => api.t(k);
const TF = (k, v) => api.tf(k, v);
const E = (s) => api.esc(s);
const selText = (ctx) => { const s = ctx.getSelection(); return (typeof s === "string" ? s : s?.text) || ""; };
const copyText = async (s) => { try { await navigator.clipboard.writeText(s); api.toast(T("Copied to clipboard"), "ok"); } catch (e) { api.toast(String(e), "error"); } };

function parseHeadings(src) {
  const out = []; let fence = null; const ls = src.split(/\r?\n/);
  ls.forEach((line, idx) => {
    const fm = /^\s*(\x60{3,}|~{3,})/.exec(line);
    if (fm) { if (!fence) fence = fm[1][0]; else if (fm[1][0] === fence) fence = null; return; }
    if (fence) return;
    const m = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (m) out.push({ level: m[1].length, text: m[2], line: idx + 1 });
    else if (line.trim() && /^(=+|-+)\s*$/.test(ls[idx + 1] || "") && !/^\s*[-*|#>]/.test(line)) out.push({ level: ls[idx + 1][0] === "=" ? 1 : 2, text: line.trim(), line: idx + 1 });
  });
  return out;
}
const slug = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").trim().replace(/\s+/g, "-");
function extractMermaidBlocks(src) {
  const blocks = [];
  const rx = /```mermaid\s*\r?\n([\s\S]*?)```/gi;
  let m;
  while ((m = rx.exec(src)) !== null) blocks.push(m[1].trim());
  return blocks;
}
function renderSimpleFlowchartSvg(code) {
  const edges = [];
  const nodes = new Map();
  for (const raw of code.split(/\r?\n/)) {
    const l = raw.trim();
    if (!l || /^(graph|flowchart|%%)/i.test(l)) continue;
    const m = l.match(/^([A-Za-z0-9_]+)(?:\[([^\]]+)\])?\s*--+>\s*(?:\|([^|]+)\|\s*)?([A-Za-z0-9_]+)(?:\[([^\]]+)\])?/);
    if (m) {
      if (!nodes.has(m[1])) nodes.set(m[1], m[2] || m[1]);
      if (!nodes.has(m[4])) nodes.set(m[4], m[5] || m[4]);
      edges.push({ from: m[1], label: m[3] || "", to: m[4] });
    }
  }
  const list = [...nodes.entries()];
  if (!list.length) return '<div class="v220-muted">' + E(T("Mermaid block detected (add A[Start] --> B[End] edges to render diagram).")) + "</div>";
  const pos = new Map();
  list.forEach(([id], i) => pos.set(id, { x: 20 + (i % 2) * 165, y: 18 + Math.floor(i / 2) * 64 }));
  const h = Math.max(90, Math.ceil(list.length / 2) * 64 + 30);
  const linesSvg = edges.map(e => {
    const a = pos.get(e.from), b = pos.get(e.to);
    return `<line x1="${a.x + 68}" y1="${a.y + 16}" x2="${b.x + 68}" y2="${b.y + 16}" stroke="var(--accent)" stroke-width="1.8" marker-end="url(#mh-arr)" />`;
  }).join("");
  const nodesSvg = list.map(([id, lbl]) => {
    const p = pos.get(id);
    return `<g><rect x="${p.x}" y="${p.y}" width="136" height="32" rx="6" fill="var(--panel)" stroke="var(--accent)" stroke-width="1.4"/><text x="${p.x + 68}" y="${p.y + 20}" text-anchor="middle" font-size="11" fill="var(--text)">${api.esc(lbl.slice(0, 18))}</text></g>`;
  }).join("");
  return `<svg viewBox="0 0 340 ${h}" width="100%" style="max-height:220px;background:var(--editor-bg);border:1px solid var(--border);border-radius:6px"><defs><marker id="mh-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="var(--accent)"/></marker></defs>${linesSvg}${nodesSvg}</svg>`;
}

const st = { q: "", depth: 6, tr: 3, tc: 3 };
api.registerDockPanel({
  id: "markdown-toc", title: "Markdown TOC", icon: "📑", side: "right", defaultSize: 350,
  render(host, ctx) {
    const rerender = () => this.render(host, ctx);
    const src = ctx.getText(); const ls = src.split(/\r?\n/);
    const headings = parseHeadings(src); const diagrams = extractMermaidBlocks(src);
    const words = src.trim() ? src.trim().split(/\s+/).length : 0;
    const tasks = [], links = [];
    ls.forEach((l, i) => {
      const t = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(l); if (t) tasks.push({ done: t[1] !== " ", text: t[2], i });
      for (const m of l.matchAll(/(!?)\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g)) links.push({ img: !!m[1], text: m[2], url: m[3], line: i + 1 });
    });
    const toc = () => { const hs = headings.filter(h => h.level <= st.depth); const min = Math.min(...hs.map(h => h.level), 6); return hs.map(h => "  ".repeat(h.level - min) + "- [" + h.text + "](#" + slug(h.text) + ")").join("\n"); };
    const shown = headings.filter(h => h.level <= st.depth && h.text.toLowerCase().includes(st.q.toLowerCase()));
    host.innerHTML = '<div class="v220-dock-form"><div class="v220-stat">' + E(TF("{h} headings · {w} words · ~{m} min", { h: headings.length, w: words, m: Math.max(1, Math.ceil(words / 220)) })) + "</div>" +
      '<div class="v220-row"><input id="md-q" class="v220-inp" placeholder="' + E(T("Filter headings…")) + '" value="' + E(st.q) + '"><select id="md-depth" class="v220-inp v220-inp-sm">' + [1, 2, 3, 4, 5, 6].map(d => '<option value="' + d + '"' + (d === st.depth ? " selected" : "") + ">H1–H" + d + "</option>").join("") + "</select></div>" +
      '<div class="v220-row"><button class="v220-btn" id="md-copy">' + E(T("Copy TOC")) + '</button><button class="v220-btn" id="md-ins">' + E(T("Insert TOC")) + '</button><button class="v220-btn" id="md-num">' + E(T("Number headings")) + '</button><button class="v220-btn" id="md-ref" title="' + E(T("Refresh")) + '">↻</button></div>' +
      '<div class="v220-list" id="md-list" data-no-i18n>' + (shown.map(h => '<div class="v220-list-item" data-line="' + h.line + '" style="padding-left:' + (6 + (h.level - 1) * 12) + 'px"><span class="v220-badge">H' + h.level + "</span> " + E(h.text) + "</div>").join("") || '<div class="v220-empty-sm">' + E(T("No Markdown headings in active tab.")) + "</div>") + "</div>" +
      (tasks.length ? '<label class="v220-lbl">' + E(T("Tasks")) + " (" + tasks.filter(t => t.done).length + "/" + tasks.length + ')</label><div class="v220-list" data-no-i18n>' + tasks.map((t, k) => '<label class="v220-list-item v270-check"><input type="checkbox" data-task="' + k + '"' + (t.done ? " checked" : "") + ">" + E(t.text) + "</label>").join("") + "</div>" : "") +
      (links.length ? '<details class="v270-sec"><summary>' + E(T("Links & images")) + " (" + links.length + ")</summary>" + links.map(l => '<div class="v220-list-item" data-line="' + l.line + '" data-no-i18n>' + (l.img ? "🖼 " : "🔗 ") + E(l.text || l.url) + ' <span class="v220-muted">' + E(l.url) + "</span></div>").join("") + "</details>" : "") +
      '<details class="v220-sec v270-sec"><summary>' + E(T("Insert table")) + '</summary><div class="v220-row"><input id="md-tr" type="number" min="1" class="v220-inp v220-inp-sm" value="' + st.tr + '" title="' + E(T("Rows")) + '">×<input id="md-tc" type="number" min="1" class="v220-inp v220-inp-sm" value="' + st.tc + '" title="' + E(T("Columns")) + '"><button class="v220-btn" id="md-table">' + E(T("Insert")) + '</button><button class="v220-btn" id="md-fmt">' + E(T("Format tables")) + "</button></div></details>" +
      (diagrams.length ? '<label class="v220-lbl">' + E(T("Offline Mermaid Diagrams")) + " (" + diagrams.length + ")</label>" + diagrams.map(renderSimpleFlowchartSvg).join("") : "") + "</div>";
    const $ = (id) => host.querySelector("#" + id);
    $("md-q").oninput = e => { st.q = e.target.value; host.querySelectorAll("#md-list [data-line]").forEach(el => el.style.display = el.textContent.toLowerCase().includes(st.q.toLowerCase()) ? "" : "none"); };
    $("md-depth").onchange = e => { st.depth = +e.target.value; rerender(); };
    $("md-copy").onclick = () => copyText(toc());
    $("md-ins").onclick = () => { ctx.insertAtCursor(toc() + "\n"); rerender(); };
    $("md-ref").onclick = rerender;
    $("md-num").onclick = () => { const c = [0, 0, 0, 0, 0, 0]; for (const h of headings) { if (!ls[h.i ?? h.line - 1].startsWith("#")) continue; c[h.level - 1]++; for (let k = h.level; k < 6; k++) c[k] = 0; ls[h.line - 1] = "#".repeat(h.level) + " " + c.slice(0, h.level).filter(Boolean).join(".") + " " + h.text.replace(/^[\d.]+\s+/, ""); } ctx.setText(ls.join("\n")); };
    host.querySelectorAll("[data-line]").forEach(el => el.onclick = () => ctx.gotoLine(+el.dataset.line));
    host.querySelectorAll("[data-task]").forEach(el => el.onchange = () => { const t = tasks[+el.dataset.task]; ls[t.i] = ls[t.i].replace(/\[[ xX]\]/, el.checked ? "[x]" : "[ ]"); ctx.setText(ls.join("\n")); });
    $("md-tr").oninput = e => st.tr = Math.max(1, Math.min(100, +e.target.value || 1));
    $("md-tc").oninput = e => st.tc = Math.max(1, Math.min(20, +e.target.value || 1));
    $("md-table").onclick = () => { const row = (f) => "| " + Array.from({ length: st.tc }, (_, i) => f(i)).join(" | ") + " |"; ctx.insertAtCursor([row(i => T("Column") + " " + (i + 1)), row(() => "---"), ...Array.from({ length: st.tr }, () => row(() => "   "))].join("\n") + "\n"); };
    $("md-fmt").onclick = () => {
      const out = [...ls];
      for (let i = 0; i < out.length; i++) {
        if (!/^\s*\|.*\|\s*$/.test(out[i])) continue;
        let j = i; while (j < out.length && /^\s*\|.*\|\s*$/.test(out[j])) j++;
        const rows = out.slice(i, j).map(r => r.trim().slice(1, -1).split("|").map(c => c.trim()));
        const n = Math.max(...rows.map(r => r.length));
        const isSep = (r) => r.every(c => /^:?-+:?$/.test(c));
        const w = Array.from({ length: n }, (_, c) => Math.max(3, ...rows.filter(r => !isSep(r)).map(r => (r[c] || "").length)));
        rows.forEach((r, k) => out[i + k] = "| " + w.map((wd, c) => isSep(r) ? "-".repeat(wd) : (r[c] || "").padEnd(wd)).join(" | ") + " |");
        i = j;
      }
      ctx.setText(out.join("\n"));
    };
  }
});
api.registerContextMenu({ id: "ctx-md-toc", label: "Open Markdown TOC & Diagrams", target: "tab", when: d => /\.(md|markdown)$/i.test(d.name || ""), action: () => api.openDockPanel("markdown-toc", "right") });
api.registerCommand("Plugin: Markdown Live-TOC", () => api.openDockPanel("markdown-toc", "right"));
const MDTOC_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4h2M6.5 4h7M4.5 8h2M8.5 8h5M4.5 12h2M8.5 12h5"/></svg>';
api.registerToolbarButton({ id: "markdown-toc", titleKey: "Markdown Live-TOC", iconSvg: MDTOC_ICON_SVG, order: 90, onClick: () => api.openDockPanel("markdown-toc", "right") });
