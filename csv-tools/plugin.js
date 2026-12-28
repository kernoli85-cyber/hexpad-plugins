// HexPad Official Plugin: CSV Power-Tools (JS, Docked)
function parseCsv(src, sep) {
  const rows = []; let row = []; let cell = ""; let q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim().length > 0));
}
function toCsv(rows, sep) {
  return rows.map(r => r.map(c => (c.includes(sep) || c.includes('"') || c.includes("\n")) ? '"' + c.replace(/"/g, '""') + '"' : c).join(sep)).join("\n");
}
api.registerDockPanel({
  id: "csv-tools",
  title: "CSV Power-Tools",
  icon: "▦",
  side: "right",
  defaultSize: 350,
  render(host, ctx) {
    host.innerHTML = `
      <div class="v220-dock-form">
        <div class="v220-row">
          <label class="v220-lbl">${api.t("Delimiter")}</label>
          <select id="csv-sep" class="v220-inp v220-inp-sm">
            <option value=",">, (Comma)</option>
            <option value=";">; (Semicolon)</option>
            <option value="\t">Tab</option>
          </select>
          <button class="v220-btn v220-btn-primary" id="csv-scan">${api.t("Inspect")}</button>
        </div>
        <div class="v220-row">
          <button class="v220-btn" id="csv-dedupe">${api.t("Deduplicate")}</button>
          <button class="v220-btn" id="csv-md">→ Markdown</button>
          <button class="v220-btn" id="csv-json">→ JSON</button>
        </div>
        <div id="csv-stats" class="v220-muted">Click Inspect to analyze active CSV tab.</div>
        <div id="csv-preview" class="v220-list"></div>
      </div>
    `;
    const sepEl = host.querySelector("#csv-sep");
    const statsEl = host.querySelector("#csv-stats");
    const prevEl = host.querySelector("#csv-preview");
    const getRows = () => parseCsv(ctx.getText(), sepEl.value);
    const inspect = () => {
      const rows = getRows();
      const cols = rows[0] || [];
      statsEl.textContent = rows.length + " rows × " + cols.length + " columns";
      prevEl.innerHTML = cols.map((c, i) =>
        `<div class="v220-list-item"><span class="v220-badge">#${i + 1}</span> <strong>${api.esc(c || "(unnamed)")}</strong></div>`
      ).join("") || '<div class="v220-empty-sm">No CSV rows detected.</div>';
    };
    host.querySelector("#csv-scan").addEventListener("click", inspect);
    host.querySelector("#csv-dedupe").addEventListener("click", () => {
      const rows = getRows();
      const seen = new Set();
      const out = rows.filter(r => { const k = JSON.stringify(r); if (seen.has(k)) return false; seen.add(k); return true; });
      ctx.setText(toCsv(out, sepEl.value));
      ctx.toast("Removed " + (rows.length - out.length) + " duplicate rows", "ok");
      inspect();
    });
    host.querySelector("#csv-md").addEventListener("click", () => {
      const rows = getRows(); if (!rows.length) return;
      const hdr = "| " + rows[0].join(" | ") + " |";
      const sep = "| " + rows[0].map(() => "---").join(" | ") + " |";
      const body = rows.slice(1).map(r => "| " + r.join(" | ") + " |").join("\n");
      ctx.openNewTab("table.md", hdr + "\n" + sep + "\n" + body);
    });
    host.querySelector("#csv-json").addEventListener("click", () => {
      const rows = getRows(); if (rows.length < 2) return;
      const hdr = rows[0];
      const objs = rows.slice(1).map(r => Object.fromEntries(hdr.map((h, i) => [h || "col" + i, r[i] ?? ""])));
      ctx.openNewTab("data.json", JSON.stringify(objs, null, 2));
    });
    inspect();
  }
});
api.registerCommand("Plugin: CSV Power-Tools (Docked)", () => api.openDockPanel("csv-tools", "right"));

const CSV_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M2 6h12M2 9.5h12M6.5 6v7.5M10.5 6v7.5"/></svg>';
api.registerToolbarButton({ id: "csv-tools", titleKey: "CSV Power-Tools", iconSvg: CSV_ICON_SVG, order: 75, onClick: () => api.openDockPanel("csv-tools", "right") });
