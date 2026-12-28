// HexPad Official Plugin: Markdown Live-TOC & Offline Mermaid Diagrams (JS, Docked)
function parseHeadings(src) {
  const out = []; let inFence = false;
  src.split(/\r?\n/).forEach((line, idx) => {
    if (/^```/.test(line.trim())) { inFence = !inFence; return; }
    if (inFence) return;
    const m = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (m) out.push({ level: m[1].length, text: m[2], line: idx + 1 });
  });
  return out;
}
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
  if (!list.length) return '<div class="v220-muted">Mermaid block detected (add A[Start] --> B[End] edges to render diagram).</div>';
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
api.registerDockPanel({
  id: "markdown-toc",
  title: "Markdown TOC",
  icon: "📑",
  side: "right",
  defaultSize: 340,
  render(host, ctx) {
    const src = ctx.getText();
    const headings = parseHeadings(src);
    const diagrams = extractMermaidBlocks(src);
    const words = src.trim() ? src.trim().split(/\s+/).length : 0;
    const mins = Math.max(1, Math.ceil(words / 220));
    host.innerHTML = `
      <div class="v220-dock-form">
        <div class="v220-row" style="justify-content:space-between">
          <span class="v220-muted">${headings.length} headings · ${words} words (~${mins} min)</span>
          <button class="v220-btn" id="md-copy-toc">${api.t("Copy TOC")}</button>
        </div>
        <div class="v220-list" id="md-toc-list">
          ${headings.map(h => `<div class="v220-list-item" data-line="${h.line}" style="padding-left:${6 + (h.level - 1) * 12}px"><span class="v220-badge">H${h.level}</span> ${api.esc(h.text)}</div>`).join("") || '<div class="v220-empty-sm">No Markdown headings (# …) in active tab.</div>'}
        </div>
        ${diagrams.length ? `<label class="v220-lbl">Offline Mermaid Diagrams (${diagrams.length})</label>` + diagrams.map(renderSimpleFlowchartSvg).join("") : ""}
      </div>
    `;
    host.querySelectorAll("[data-line]").forEach(el => {
      el.addEventListener("click", () => ctx.gotoLine(Number(el.getAttribute("data-line"))));
    });
    host.querySelector("#md-copy-toc")?.addEventListener("click", () => {
      const toc = headings.map(h => "  ".repeat(h.level - 1) + "- " + h.text).join("\n");
      navigator.clipboard?.writeText(toc).catch(() => {});
      ctx.toast("Markdown TOC copied", "ok");
    });
  }
});
api.registerContextMenu({
  id: "ctx-md-toc",
  label: "Open Markdown TOC & Diagrams",
  target: "tab",
  when: d => /\.(md|markdown)$/i.test(d.name || ""),
  action: () => api.openDockPanel("markdown-toc", "right")
});
api.registerCommand("Plugin: Markdown Live-TOC & Diagrams (Docked)", () => api.openDockPanel("markdown-toc", "right"));

const MDTOC_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4h2M6.5 4h7M4.5 8h2M8.5 8h5M4.5 12h2M8.5 12h5"/></svg>';
api.registerToolbarButton({ id: "markdown-toc", titleKey: "Markdown Live-TOC", iconSvg: MDTOC_ICON_SVG, order: 90, onClick: () => api.openDockPanel("markdown-toc", "right") });
