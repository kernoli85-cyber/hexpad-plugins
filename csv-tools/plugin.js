// HexPad Official Plugin: CSV Power-Tools (JS, Docked)
const T = (k) => api.t(k);
const TF = (k, v) => api.tf(k, v);
const E = (s) => api.esc(s);
const selText = (ctx) => { const s = ctx.getSelection(); return (typeof s === "string" ? s : s?.text) || ""; };
const copyText = async (s) => { try { await navigator.clipboard.writeText(s); api.toast(T("Copied to clipboard"), "ok"); } catch (e) { api.toast(String(e), "error"); } };

function parseCsv(src, sep) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) { if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim().length > 0));
}
function toCsv(rows, sep) {
  return rows.map(r => r.map(c => { c = String(c ?? ""); return (c.includes(sep) || c.includes('"') || c.includes("\n")) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(sep)).join("\n") + "\n";
}
function sniff(src) {
  const l = src.split("\n")[0] || "";
  return [",", ";", "\t", "|"].map(s => [s, l.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
}
const num = (v) => { const s = String(v).trim(); return s !== "" && !isNaN(Number(s)) ? Number(s) : null; };
const st = { sep: "auto", col: 0, filter: "", header: true };
const SEPS = [[",", "Comma"], [";", "Semicolon"], ["\t", "Tab"], ["|", "Pipe"]];

api.registerDockPanel({
  id: "csv-tools", title: "CSV Power-Tools", icon: "▦", side: "right", defaultSize: 360,
  render(host, ctx) {
    const rerender = () => this.render(host, ctx);
    const text = ctx.getText();
    const sep = st.sep === "auto" ? sniff(text) : st.sep;
    const rows = parseCsv(text, sep);
    const width = rows.reduce((m, r) => Math.max(m, r.length), 0);
    const hdr = st.header ? (rows[0] || []) : Array.from({ length: width }, (_, i) => "col" + (i + 1));
    const body = st.header ? rows.slice(1) : rows;
    if (st.col >= width) st.col = 0;
    const sepOpts = (cur, auto) => (auto ? '<option value="auto"' + (cur === "auto" ? " selected" : "") + ">" + E(T("Auto-detect")) + "</option>" : "") + SEPS.map(([s, n]) => '<option value="' + s + '"' + (s === cur ? " selected" : "") + ">" + E(T(n)) + "</option>").join("");
    const stats = Array.from({ length: width }, (_, i) => {
      const vals = body.map(r => r[i] ?? ""); const filled = vals.filter(v => v.trim() !== "");
      const nums = filled.map(num).filter(v => v !== null);
      const isNum = filled.length && nums.length === filled.length;
      return { name: hdr[i] || "col" + (i + 1), empty: vals.length - filled.length, uniq: new Set(filled).size, isNum,
        min: isNum ? nums.reduce((a, b) => Math.min(a, b)) : 0, max: isNum ? nums.reduce((a, b) => Math.max(a, b)) : 0, sum: isNum ? nums.reduce((a, b) => a + b, 0) : 0, avg: isNum ? nums.reduce((a, b) => a + b, 0) / nums.length : 0 };
    });
    const f = (n) => Number.isInteger(n) ? String(n) : n.toFixed(2);
    host.innerHTML = '<div class="v220-dock-form">' +
      '<div class="v220-row"><label class="v220-lbl">' + E(T("Delimiter")) + '</label><select id="csv-sep" class="v220-inp">' + sepOpts(st.sep, true) + "</select>" +
      '<label class="v270-check"><input type="checkbox" id="csv-hdr"' + (st.header ? " checked" : "") + ">" + E(T("Header row")) + "</label>" +
      '<button class="v220-btn" id="csv-scan" title="' + E(T("Refresh")) + '">↻</button></div>' +
      '<div class="v220-stat">' + E(TF("{r} rows × {c} columns", { r: body.length, c: width })) + "</div>" +
      (width ? '<div class="v220-row"><select id="csv-col" class="v220-inp">' + stats.map((s, i) => '<option value="' + i + '"' + (i === st.col ? " selected" : "") + ">" + (i + 1) + ". " + E(s.name) + "</option>").join("") + "</select>" +
        '<button class="v220-btn" data-a="asc" title="' + E(T("Sort ascending")) + '">↑</button><button class="v220-btn" data-a="desc" title="' + E(T("Sort descending")) + '">↓</button></div>' +
        '<div class="v220-row"><input id="csv-filter" class="v220-inp" placeholder="' + E(T("Filter rows…")) + '" value="' + E(st.filter) + '"><button class="v220-btn" data-a="filter">' + E(T("Filter")) + "</button></div>" +
        '<div class="v220-btn-grid">' +
        [["dedupe", "Deduplicate"], ["trim", "Trim cells"], ["transpose", "Transpose"], ["dropcol", "Remove column"], ["keepcol", "Keep only column"], ["align", "Align columns"]].map(([a, l]) => '<button class="v220-btn" data-a="' + a + '">' + E(T(l)) + "</button>").join("") + "</div>" +
        '<div class="v220-row"><select id="csv-tosep" class="v220-inp">' + sepOpts(sep === "," ? ";" : ",", false) + '</select><button class="v220-btn" data-a="resep">' + E(T("Change delimiter")) + "</button></div>" +
        '<div class="v220-row"><button class="v220-btn" data-a="json">→ JSON</button><button class="v220-btn" data-a="md">→ Markdown</button><button class="v220-btn" data-a="html">→ HTML</button><button class="v220-btn" data-a="sql">→ SQL</button></div>' +
        '<label class="v220-lbl">' + E(T("Column statistics")) + '</label><div class="v220-list" data-no-i18n>' +
        stats.map((s, i) => '<div class="v220-list-item' + (i === st.col ? " active" : "") + '" data-c="' + i + '"><strong>' + E(s.name) + '</strong> <span class="v220-badge">' + (s.isNum ? "123" : "abc") + "</span><br><span class=\"v220-muted\">" +
          E(TF("{u} unique · {e} empty", { u: s.uniq, e: s.empty })) + (s.isNum ? "<br>min " + f(s.min) + " · max " + f(s.max) + " · Σ " + f(s.sum) + " · Ø " + f(s.avg) : "") + "</span></div>").join("") + "</div>"
        : '<div class="v220-empty-sm">' + E(T("No CSV rows detected.")) + "</div>") + "</div>";
    const $ = (id) => host.querySelector("#" + id);
    $("csv-sep").onchange = e => { st.sep = e.target.value; rerender(); };
    $("csv-hdr").onchange = e => { st.header = e.target.checked; rerender(); };
    $("csv-scan").onclick = rerender;
    $("csv-col")?.addEventListener("change", e => { st.col = +e.target.value; rerender(); });
    $("csv-filter")?.addEventListener("input", e => st.filter = e.target.value);
    host.querySelectorAll("[data-c]").forEach(el => el.onclick = () => { st.col = +el.dataset.c; rerender(); });
    const write = (b, h = hdr) => ctx.setText(toCsv(st.header ? [h, ...b] : b, sep));
    const c = st.col;
    const cmp = (a, b) => { const x = num(a[c]), y = num(b[c]); return x !== null && y !== null ? x - y : String(a[c] ?? "").localeCompare(String(b[c] ?? "")); };
    const names = stats.map(s => s.name);
    const A = {
      asc: () => write([...body].sort(cmp)),
      desc: () => write([...body].sort((a, b) => cmp(b, a))),
      filter: () => { const q = st.filter.toLowerCase(); const out = body.filter(r => String(r[c] ?? "").toLowerCase().includes(q)); ctx.openNewTab("filtered.csv", toCsv(st.header ? [hdr, ...out] : out, sep)); },
      dedupe: () => { const seen = new Set(); const out = body.filter(r => { const k = JSON.stringify(r); if (seen.has(k)) return false; seen.add(k); return true; }); write(out); ctx.toast(TF("Removed {n} duplicate rows", { n: body.length - out.length }), "ok"); },
      trim: () => write(body.map(r => r.map(v => v.trim())), hdr.map(v => v.trim())),
      transpose: () => { const all = st.header ? [hdr, ...body] : body; ctx.setText(toCsv(Array.from({ length: width }, (_, i) => all.map(r => r[i] ?? "")), sep)); },
      dropcol: () => write(body.map(r => r.filter((_, i) => i !== c)), hdr.filter((_, i) => i !== c)),
      keepcol: () => ctx.openNewTab("column.txt", body.map(r => r[c] ?? "").join("\n")),
      align: () => { const all = [names, ...body]; const w = names.map((_, i) => Math.max(...all.map(r => (r[i] ?? "").length))); ctx.openNewTab("aligned.txt", all.map(r => names.map((_, i) => (r[i] ?? "").padEnd(w[i])).join("  ").trimEnd()).join("\n")); },
      resep: () => { const ns = $("csv-tosep").value; st.sep = ns; ctx.setText(toCsv(rows, ns)); },
      json: () => ctx.openNewTab("data.json", JSON.stringify(body.map(r => Object.fromEntries(names.map((h, i) => [h, num(r[i] ?? "") ?? (r[i] ?? "")]))), null, 2)),
      md: () => ctx.openNewTab("table.md", ["| " + names.join(" | ") + " |", "| " + names.map(() => "---").join(" | ") + " |", ...body.map(r => "| " + names.map((_, i) => String(r[i] ?? "").replace(/\|/g, "\\|")).join(" | ") + " |")].join("\n")),
      html: () => ctx.openNewTab("table.html", "<table>\n  <tr>" + names.map(h => "<th>" + E(h) + "</th>").join("") + "</tr>\n" + body.map(r => "  <tr>" + names.map((_, i) => "<td>" + E(r[i] ?? "") + "</td>").join("") + "</tr>").join("\n") + "\n</table>\n"),
      sql: () => { const q = (s) => '"' + s.replace(/"/g, '""') + '"'; ctx.openNewTab("insert.sql", body.map(r => "INSERT INTO data (" + names.map(q).join(", ") + ") VALUES (" + names.map((_, i) => { const v = r[i] ?? ""; return v === "" ? "NULL" : num(v) !== null ? v : "'" + v.replace(/'/g, "''") + "'"; }).join(", ") + ");").join("\n")); },
    };
    host.querySelectorAll("[data-a]").forEach(b => b.onclick = () => A[b.dataset.a]());
  }
});
api.registerCommand("Plugin: CSV Power-Tools", () => api.openDockPanel("csv-tools", "right"));
const CSV_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M2 6h12M2 9.5h12M6.5 6v7.5M10.5 6v7.5"/></svg>';
api.registerToolbarButton({ id: "csv-tools", titleKey: "CSV Power-Tools", iconSvg: CSV_ICON_SVG, order: 75, onClick: () => api.openDockPanel("csv-tools", "right") });
