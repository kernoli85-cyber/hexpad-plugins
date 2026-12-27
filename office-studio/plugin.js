// HexPad Official Plugin: Office Studio v2.5.0 (Word WYSIWYG .docx + Excel Formula Grid .xlsx)
(function ensureOfficeStyles() {
  if (document.getElementById("hexpad-office-studio-css")) return;
  const st = document.createElement("style");
  st.id = "hexpad-office-studio-css";
  st.textContent = `
    .ox-wrap { display:flex; flex-direction:column; flex:1 1 0; min-height:0; min-width:0; height:100%; width:100%; overflow:hidden; background:var(--bg); color:var(--text); }
    .ox-bar { display:flex; flex-wrap:wrap; align-items:center; gap:4px; padding:6px 10px; background:var(--chrome); border-bottom:1px solid var(--border); font-size:12px; flex-shrink:0; }
    .ox-sep { width:1px; height:18px; background:var(--border); margin:0 3px; }
    .ox-bar input, .ox-bar select { background:var(--bg); color:var(--text); border:1px solid var(--border); border-radius:4px; padding:3px 6px; font-size:12px; }
    .ox-fxbar { display:flex; align-items:center; gap:6px; padding:4px 10px; background:color-mix(in srgb, var(--chrome) 65%, var(--bg)); border-bottom:1px solid var(--border); flex-shrink:0; }
    .ox-cell-ref { min-width:52px; text-align:center; font-family:monospace; font-weight:600; padding:3px 6px; border-radius:4px; background:var(--bg); border:1px solid var(--border); font-size:12px; }
    .ox-fx-inp { flex:1; font-family:monospace; font-size:12.5px; padding:4px 8px; border-radius:4px; border:1px solid var(--border); background:var(--bg); color:var(--text); }
    .ox-grid-scroll { flex:1 1 0; min-height:0; min-width:0; overflow:auto; }
    .ox-grid { border-collapse:collapse; table-layout:fixed; width:max-content; min-width:100%; font-size:12.5px; }
    .ox-grid th { position:sticky; top:0; z-index:2; background:var(--chrome); color:var(--muted); border:1px solid var(--border); padding:4px 8px; font-weight:600; user-select:none; }
    .ox-grid th.ox-rn { left:0; z-index:3; width:42px; text-align:center; }
    .ox-grid td { border:1px solid var(--border); padding:4px 8px; min-width:96px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; outline:none; cursor:cell; }
    .ox-grid td.sel { outline:2px solid var(--accent); outline-offset:-2px; background:color-mix(in srgb, var(--accent) 10%, var(--bg)); }
    .ox-col-resizer { position:absolute; right:0; top:0; width:5px; height:100%; cursor:col-resize; }
    .ox-sheets { display:flex; align-items:center; gap:4px; padding:4px 8px; background:var(--chrome); border-top:1px solid var(--border); overflow-x:auto; flex-shrink:0; }
    .ox-stab { padding:4px 10px; border-radius:5px; border:1px solid transparent; background:transparent; color:var(--muted); font-size:12px; cursor:pointer; display:inline-flex; align-items:center; gap:6px; }
    .ox-stab.active { background:var(--bg); color:var(--text); border-color:var(--border); font-weight:600; }
    .ox-stab-x { opacity:0.6; font-size:11px; }
    .ox-stab-x:hover { opacity:1; color:#ef4444; }
    /* Word WYSIWYG */
    .od-stage { flex:1 1 0; min-height:0; min-width:0; overflow:auto; padding:24px; background:color-mix(in srgb, var(--chrome) 45%, var(--bg)); display:flex; justify-content:center; align-items:flex-start; }
    .od-paper { width:100%; max-width:820px; min-height:640px; flex-shrink:0; padding:36px 44px; background:var(--bg); color:var(--text); border:1px solid var(--border); border-radius:6px; box-shadow:0 6px 24px rgba(0,0,0,0.16); outline:none; line-height:1.65; font-size:14.5px; }
    .od-paper h1 { font-size:24px; margin:12px 0 8px; }
    .od-paper h2 { font-size:19px; margin:10px 0 6px; }
    .od-paper h3 { font-size:16px; margin:8px 0 4px; }
    .od-paper table { border-collapse:collapse; width:100%; margin:12px 0; }
    .od-paper td, .od-paper th { border:1px solid var(--border); padding:6px 10px; min-width:60px; }
    .od-paper ul, .od-paper ol { padding-left:24px; margin:6px 0; }
    .od-status { display:flex; justify-content:space-between; padding:4px 12px; background:var(--chrome); border-top:1px solid var(--border); font-size:11.5px; color:var(--muted); flex-shrink:0; }
  `;
  document.head.appendChild(st);
})();

/* ---------- Lightweight Excel Formula Engine ---------- */
function colToIdx(letters) {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}
function idxToCol(i) {
  let s = "", n = i;
  while (true) {
    s = String.fromCharCode(65 + (n % 26)) + s;
    if (n < 26) break;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}
function parseRef(ref) {
  const m = /^([A-Za-z]+)(\d+)$/.exec(ref.trim());
  if (!m) return null;
  return { r: Number(m[2]) - 1, c: colToIdx(m[1]) };
}

function evalSheetCell(sheet, r, c, visiting = new Set()) {
  const key = r + ":" + c;
  if (visiting.has(key)) return "#CYCLE!";
  const raw = (sheet.rows[r] && sheet.rows[r][c]) ?? "";
  if (typeof raw !== "string" || !raw.startsWith("=")) return raw;
  visiting.add(key);
  try {
    const val = evalFormulaExpr(sheet, raw.slice(1).trim(), visiting);
    visiting.delete(key);
    if (typeof val === "number") {
      if (!Number.isFinite(val)) return "#ERR!";
      return String(Math.round(val * 1e6) / 1e6);
    }
    return String(val ?? "");
  } catch {
    visiting.delete(key);
    return "#ERR!";
  }
}

function collectRangeNumbers(sheet, arg, visiting) {
  const nums = [];
  for (const part of arg.split(",")) {
    const p = part.trim();
    const rm = /^([A-Za-z]+\d+)\s*:\s*([A-Za-z]+\d+)$/.exec(p);
    if (rm) {
      const a = parseRef(rm[1]), b = parseRef(rm[2]);
      if (!a || !b) continue;
      for (let rr = Math.min(a.r, b.r); rr <= Math.max(a.r, b.r); rr++) {
        for (let cc = Math.min(a.c, b.c); cc <= Math.max(a.c, b.c); cc++) {
          const v = Number(evalSheetCell(sheet, rr, cc, visiting));
          if (!Number.isNaN(v)) nums.push(v);
        }
      }
    } else {
      const ref = parseRef(p);
      const raw = ref ? evalSheetCell(sheet, ref.r, ref.c, visiting) : evalFormulaExpr(sheet, p, visiting);
      const v = Number(raw);
      if (!Number.isNaN(v)) nums.push(v);
    }
  }
  return nums;
}

function evalFormulaExpr(sheet, expr, visiting) {
  // Handle IF(cond, thenVal, elseVal)
  const ifM = /^IF\s*\((.*)\)$/i.exec(expr);
  if (ifM) {
    const parts = ifM[1].split(",").map(s => s.trim());
    if (parts.length >= 3) {
      const condExpr = parts[0].replace(/\b([A-Za-z]+\d+)\b/g, (_, ref) => {
        const p = parseRef(ref);
        if (!p) return "0";
        const v = evalSheetCell(sheet, p.r, p.c, visiting);
        return Number.isNaN(Number(v)) ? JSON.stringify(v) : String(Number(v));
      });
      const cm = /^(.+?)(>=|<=|!=|<>|=|>|<)(.+)$/.exec(condExpr);
      let truth = false;
      if (cm) {
        const lhs = Number(cm[1].trim()), rhs = Number(cm[3].trim());
        const op = cm[2];
        if (!Number.isNaN(lhs) && !Number.isNaN(rhs)) {
          truth = op === ">" ? lhs > rhs : op === "<" ? lhs < rhs : op === ">=" ? lhs >= rhs : op === "<=" ? lhs <= rhs : (op === "!=" || op === "<>") ? lhs !== rhs : lhs === rhs;
        } else {
          const a = cm[1].trim().replace(/^"|"$/g, ""), b = cm[3].trim().replace(/^"|"$/g, "");
          truth = (op === "!=" || op === "<>") ? a !== b : a === b;
        }
      }
      const chosen = truth ? parts[1] : parts[2];
      return /^".*"$/.test(chosen) ? chosen.slice(1, -1) : evalFormulaExpr(sheet, chosen, visiting);
    }
  }

  // Replace aggregate functions SUM, AVG/AVERAGE, MIN, MAX, COUNT
  let s = expr.replace(/\b(SUM|AVERAGE|AVG|MIN|MAX|COUNT)\s*\(([^()]+)\)/gi, (_, fn, args) => {
    const nums = collectRangeNumbers(sheet, args, visiting);
    const f = fn.toUpperCase();
    if (f === "SUM") return String(nums.reduce((a, b) => a + b, 0));
    if (f === "AVG" || f === "AVERAGE") return nums.length ? String(nums.reduce((a, b) => a + b, 0) / nums.length) : "0";
    if (f === "MIN") return nums.length ? String(Math.min(...nums)) : "0";
    if (f === "MAX") return nums.length ? String(Math.max(...nums)) : "0";
    if (f === "COUNT") return String(nums.length);
    return "0";
  });

  // Replace cell references A1, B2...
  s = s.replace(/\b([A-Za-z]+\d+)\b/g, (_, ref) => {
    const p = parseRef(ref);
    if (!p) return "0";
    const v = evalSheetCell(sheet, p.r, p.c, visiting);
    const n = Number(v);
    return Number.isNaN(n) ? "0" : String(n);
  });

  if (!/^[0-9eE.+\-*/()\s]+$/.test(s)) return s;
  return Function('"use strict"; return (' + s + ');')();
}

function formatCellDisplay(val, fmt) {
  if (!fmt || fmt === "auto" || val === "" || val.startsWith("#")) return val;
  const n = Number(val);
  if (Number.isNaN(n)) return val;
  if (fmt === "number") return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (fmt === "currency") return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  return val;
}

/* ---------- 1. EXCEL (.xlsx) SPREADSHEET VIEW ---------- */
api.registerView({
  id: "office-xlsx",
  title: "Excel Workbook",
  badge: "XLSX",
  extensions: ["xlsx"],
  render(host, doc, ctx) {
    let wb = doc.data || {
      path: doc.path || "",
      name: doc.name || "Workbook.xlsx",
      sheets: [{
        name: "Budget",
        rows: [
          ["Item", "Qty", "Price", "Total"],
          ["Laptop", "2", "1200", "=B2*C2"],
          ["Monitor", "3", "350", "=B3*C3"],
          ["Sum", "=SUM(B2:B3)", "", "=SUM(D2:D3)"],
          ["Average", "", "", "=AVG(D2:D3)"],
        ],
        styles: { "0:0": { bold: true }, "0:1": { bold: true }, "0:2": { bold: true }, "0:3": { bold: true }, "3:0": { bold: true }, "3:3": { bold: true } },
      }],
    };
    let activeIdx = 0;
    let selR = 0, selC = 0;
    let filterText = "";
    const colWidths = {};

    const ensureSheetShape = (sheet) => {
      if (!sheet.styles) sheet.styles = {};
      const cols = Math.max(6, ...sheet.rows.map(r => r.length));
      while (sheet.rows.length < 10) sheet.rows.push(Array(cols).fill(""));
      for (const r of sheet.rows) while (r.length < cols) r.push("");
    };

    const draw = () => {
      const sheet = wb.sheets[activeIdx] || wb.sheets[0];
      ensureSheetShape(sheet);
      const ncols = sheet.rows[0].length;
      const curRaw = (sheet.rows[selR] && sheet.rows[selR][selC]) ?? "";
      const curStyle = sheet.styles[selR + ":" + selC] || {};
      const fq = filterText.trim().toLowerCase();

      host.innerHTML = `
        <div class="ox-wrap">
          <div class="ox-bar">
            <button type="button" class="v220-btn v220-btn-primary" id="ox-open">${api.t("Open .xlsx…")}</button>
            <button type="button" class="v220-btn" id="ox-save">${api.t("Save .xlsx…")}</button>
            <button type="button" class="v220-btn" id="ox-csv">${api.t("CSV Tab")}</button>
            <span class="ox-sep"></span>
            <button type="button" class="v220-btn" id="ox-add-row">${api.t("+Row")}</button>
            <button type="button" class="v220-btn" id="ox-del-row">${api.t("−Row")}</button>
            <button type="button" class="v220-btn" id="ox-add-col">${api.t("+Col")}</button>
            <button type="button" class="v220-btn" id="ox-del-col">${api.t("−Col")}</button>
            <span class="ox-sep"></span>
            <button type="button" class="v220-btn" id="ox-sort-asc" title="${api.t("Sort A–Z")}">${api.t("Sort A–Z")}</button>
            <button type="button" class="v220-btn" id="ox-sort-desc" title="${api.t("Sort Z–A")}">${api.t("Sort Z–A")}</button>
            <span class="ox-sep"></span>
            <button type="button" class="v220-btn ${curStyle.bold ? "v220-btn-primary" : ""}" id="ox-bold"><strong>B</strong></button>
            <button type="button" class="v220-btn" id="ox-al-l" title="Align Left"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" style="pointer-events:none;vertical-align:-1px"><line x1="1" y1="2.5" x2="11" y2="2.5"/><line x1="1" y1="6" x2="8" y2="6"/><line x1="1" y1="9.5" x2="10" y2="9.5"/></svg></button>
            <button type="button" class="v220-btn" id="ox-al-c" title="Align Center"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" style="pointer-events:none;vertical-align:-1px"><line x1="1" y1="2.5" x2="11" y2="2.5"/><line x1="2.5" y1="6" x2="9.5" y2="6"/><line x1="1.5" y1="9.5" x2="10.5" y2="9.5"/></svg></button>
            <button type="button" class="v220-btn" id="ox-al-r" title="Align Right"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" style="pointer-events:none;vertical-align:-1px"><line x1="1" y1="2.5" x2="11" y2="2.5"/><line x1="4" y1="6" x2="11" y2="6"/><line x1="2" y1="9.5" x2="11" y2="9.5"/></svg></button>
            <select id="ox-fmt" title="Cell Number Format">
              <option value="auto" ${(!curStyle.fmt || curStyle.fmt === "auto") ? "selected" : ""}>${api.t("Auto")}</option>
              <option value="number" ${curStyle.fmt === "number" ? "selected" : ""}>1,234.56</option>
              <option value="currency" ${curStyle.fmt === "currency" ? "selected" : ""}>${api.t("€ Currency")}</option>
            </select>
            <span class="ox-sep"></span>
            <input type="text" id="ox-filter" placeholder="${api.t("Filter rows…")}" value="${api.esc(filterText)}" style="width:130px" />
          </div>
          <div class="ox-fxbar">
            <span class="ox-cell-ref" id="ox-ref">${idxToCol(selC)}${selR + 1}</span>
            <span class="v220-muted" style="font-style:italic;font-weight:600">fx</span>
            <input type="text" class="ox-fx-inp" id="ox-fx" value="${api.esc(curRaw)}" placeholder="Value or formula (=SUM(A1:A5), =AVG(...), =IF(...))" />
          </div>
          <div class="ox-grid-scroll">
            <table class="ox-grid">
              <thead>
                <tr>
                  <th class="ox-rn">#</th>
                  ${Array.from({ length: ncols }, (_, ci) => {
                    const w = colWidths[ci] || 110;
                    return `<th data-col="${ci}" style="width:${w}px">${idxToCol(ci)}<span class="ox-col-resizer" data-resize="${ci}"></span></th>`;
                  }).join("")}
                </tr>
              </thead>
              <tbody>
                ${sheet.rows.slice(0, 500).map((r, ri) => {
                  if (fq && ri > 0 && !r.some(cell => String(cell).toLowerCase().includes(fq))) return "";
                  return `<tr><th class="ox-rn">${ri + 1}</th>${r.map((_, ci) => {
                    const st = sheet.styles[ri + ":" + ci] || {};
                    const disp = formatCellDisplay(evalSheetCell(sheet, ri, ci), st.fmt);
                    const css = (st.bold ? "font-weight:700;" : "") + (st.align ? "text-align:" + st.align + ";" : "");
                    return `<td contenteditable="true" class="${ri === selR && ci === selC ? "sel" : ""}" style="${css}" data-r="${ri}" data-c="${ci}">${api.esc(disp)}</td>`;
                  }).join("")}</tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
          <div class="ox-sheets">
            ${wb.sheets.map((s, i) => `<button type="button" class="ox-stab ${i === activeIdx ? "active" : ""}" data-si="${i}"><span>${api.esc(s.name)}</span>${wb.sheets.length > 1 ? `<span class="ox-stab-x" data-del-si="${i}">×</span>` : ""}</button>`).join("")}
            <button type="button" class="v220-btn" id="ox-add-sheet" title="${api.t("+ Sheet")}">${api.t("+ Sheet")}</button>
          </div>
        </div>
      `;

      const fx = host.querySelector("#ox-fx");
      const commitCell = (r, c, val) => {
        sheet.rows[r][c] = val;
        draw();
      };

      host.querySelectorAll("td[data-r]").forEach(td => {
        const r = Number(td.getAttribute("data-r")), c = Number(td.getAttribute("data-c"));
        td.addEventListener("focus", () => {
          selR = r; selC = c;
          td.textContent = sheet.rows[r][c] ?? "";
          host.querySelectorAll("td.sel").forEach(x => x.classList.remove("sel"));
          td.classList.add("sel");
          const refEl = host.querySelector("#ox-ref");
          if (refEl) refEl.textContent = idxToCol(c) + (r + 1);
          if (fx) fx.value = sheet.rows[r][c] ?? "";
        });
        td.addEventListener("input", () => {
          sheet.rows[r][c] = td.textContent || "";
          if (fx) fx.value = sheet.rows[r][c];
        });
        td.addEventListener("blur", () => {
          const st = sheet.styles[r + ":" + c] || {};
          td.textContent = formatCellDisplay(evalSheetCell(sheet, r, c), st.fmt);
          // Recompute formula cells live
          host.querySelectorAll("td[data-r]").forEach(other => {
            const or = Number(other.getAttribute("data-r")), oc = Number(other.getAttribute("data-c"));
            if ((sheet.rows[or][oc] || "").startsWith("=")) {
              const ost = sheet.styles[or + ":" + oc] || {};
              other.textContent = formatCellDisplay(evalSheetCell(sheet, or, oc), ost.fmt);
            }
          });
        });
        td.addEventListener("keydown", (e) => {
          const move = (nr, nc) => {
            e.preventDefault();
            selR = Math.max(0, Math.min(sheet.rows.length - 1, nr));
            selC = Math.max(0, Math.min(ncols - 1, nc));
            const nextTd = host.querySelector(`td[data-r="${selR}"][data-c="${selC}"]`);
            if (nextTd) nextTd.focus();
          };
          if (e.key === "Enter") move(r + 1, c);
          else if (e.key === "Tab") move(r, e.shiftKey ? c - 1 : c + 1);
          else if (e.key === "ArrowDown") move(r + 1, c);
          else if (e.key === "ArrowUp") move(r - 1, c);
        });
      });

      fx?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); commitCell(selR, selC, fx.value); }
      });
      fx?.addEventListener("change", () => commitCell(selR, selC, fx.value));

      // Column resizing
      host.querySelectorAll(".ox-col-resizer").forEach(h => {
        h.addEventListener("mousedown", (e) => {
          e.preventDefault();
          const ci = Number(h.getAttribute("data-resize"));
          const startX = e.clientX;
          const startW = colWidths[ci] || 110;
          const onMove = (ev) => {
            colWidths[ci] = Math.max(52, startW + (ev.clientX - startX));
            const th = host.querySelector(`th[data-col="${ci}"]`);
            if (th) th.style.width = colWidths[ci] + "px";
          };
          const onUp = () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
          window.addEventListener("mousemove", onMove);
          window.addEventListener("mouseup", onUp);
        });
      });

      // Row/Col operations
      host.querySelector("#ox-add-row")?.addEventListener("click", () => { sheet.rows.splice(selR + 1, 0, Array(ncols).fill("")); draw(); });
      host.querySelector("#ox-del-row")?.addEventListener("click", () => { if (sheet.rows.length > 1) { sheet.rows.splice(selR, 1); selR = Math.max(0, selR - 1); draw(); } });
      host.querySelector("#ox-add-col")?.addEventListener("click", () => { for (const r of sheet.rows) r.splice(selC + 1, 0, ""); draw(); });
      host.querySelector("#ox-del-col")?.addEventListener("click", () => { if (ncols > 1) { for (const r of sheet.rows) r.splice(selC, 1); selC = Math.max(0, selC - 1); draw(); } });

      // Sort active column (keeps header row 0)
      const sortCol = (dir) => {
        if (sheet.rows.length < 3) return;
        const header = sheet.rows[0];
        const body = sheet.rows.slice(1);
        const nonEmpty = body.filter(r => r.some(x => x !== ""));
        const empty = body.filter(r => r.every(x => x === ""));
        nonEmpty.sort((a, b) => {
          const av = a[selC] ?? "", bv = b[selC] ?? "";
          const an = Number(av), bn = Number(bv);
          if (!Number.isNaN(an) && !Number.isNaN(bn) && av !== "" && bv !== "") return (an - bn) * dir;
          return av.localeCompare(bv, undefined, { numeric: true }) * dir;
        });
        sheet.rows = [header, ...nonEmpty, ...empty];
        draw();
      };
      host.querySelector("#ox-sort-asc")?.addEventListener("click", () => sortCol(1));
      host.querySelector("#ox-sort-desc")?.addEventListener("click", () => sortCol(-1));

      // Cell formatting
      const setStyle = (patch) => {
        const k = selR + ":" + selC;
        sheet.styles[k] = Object.assign({}, sheet.styles[k] || {}, patch);
        draw();
      };
      host.querySelector("#ox-bold")?.addEventListener("click", () => setStyle({ bold: !curStyle.bold }));
      host.querySelector("#ox-al-l")?.addEventListener("click", () => setStyle({ align: "left" }));
      host.querySelector("#ox-al-c")?.addEventListener("click", () => setStyle({ align: "center" }));
      host.querySelector("#ox-al-r")?.addEventListener("click", () => setStyle({ align: "right" }));
      host.querySelector("#ox-fmt")?.addEventListener("change", (e) => setStyle({ fmt: e.target.value }));
      host.querySelector("#ox-filter")?.addEventListener("input", (e) => { filterText = e.target.value; draw(); });

      // Sheets tabs
      host.querySelectorAll(".ox-stab").forEach(b => {
        const i = Number(b.getAttribute("data-si"));
        b.addEventListener("click", () => { activeIdx = i; selR = 0; selC = 0; draw(); });
        b.addEventListener("dblclick", () => {
          const nn = window.prompt("Rename sheet:", wb.sheets[i].name);
          if (nn && nn.trim()) { wb.sheets[i].name = nn.trim(); draw(); }
        });
      });
      host.querySelectorAll("[data-del-si]").forEach(x => {
        x.addEventListener("click", (e) => {
          e.stopPropagation();
          const i = Number(x.getAttribute("data-del-si"));
          if (wb.sheets.length > 1) { wb.sheets.splice(i, 1); activeIdx = Math.max(0, activeIdx - 1); draw(); }
        });
      });
      host.querySelector("#ox-add-sheet")?.addEventListener("click", () => {
        wb.sheets.push({ name: "Sheet" + (wb.sheets.length + 1), rows: Array.from({ length: 10 }, () => Array(6).fill("")), styles: {} });
        activeIdx = wb.sheets.length - 1;
        draw();
      });

      // File I/O
      host.querySelector("#ox-open")?.addEventListener("click", async () => {
        const p = await api.pickFile("Open Excel Workbook", [["Excel Workbook", ["xlsx"]]]);
        if (!p) return;
        try { wb = await api.invokeHelper("open_xlsx", { path: p }); activeIdx = 0; selR = 0; selC = 0; draw(); }
        catch (e) { ctx.toast(String(e), "error"); }
      });
      host.querySelector("#ox-save")?.addEventListener("click", async () => {
        const p = await api.pickFile("Save Excel Workbook", [["Excel Workbook", ["xlsx"]]], true, wb.name || "Workbook.xlsx");
        if (!p) return;
        try {
          const payloadSheets = wb.sheets.map(s => ({
            name: s.name,
            rows: s.rows,
            cached: s.rows.map((row, ri) => row.map((_, ci) => evalSheetCell(s, ri, ci))),
            styles: s.styles || {},
          }));
          await api.invokeHelper("save_xlsx", { path: p, sheets: payloadSheets });
          ctx.toast("Saved " + p, "ok");
        } catch (e) { ctx.toast(String(e), "error"); }
      });
      host.querySelector("#ox-csv")?.addEventListener("click", () => {
        const csv = sheet.rows.map(r => r.map((c, ci) => {
          const v = evalSheetCell(sheet, sheet.rows.indexOf(r), ci);
          return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
        }).join(",")).join("\n");
        ctx.openNewTab(sheet.name + ".csv", csv);
      });
    };
    draw();
  }
});

/* ---------- 2. WORD (.docx) WYSIWYG DOCUMENT VIEW ---------- */
function blocksToHtml(blocks) {
  if (!blocks || !blocks.length) return "<p><br></p>";
  const parts = [];
  let i = 0;
  while (i < blocks.length) {
    const b = blocks[i];
    if (b.kind === "bullet" || b.kind === "numbered") {
      const tag = b.kind === "bullet" ? "ul" : "ol";
      let items = "";
      while (i < blocks.length && blocks[i].kind === b.kind) {
        items += "<li>" + runsToHtml(blocks[i].runs) + "</li>";
        i++;
      }
      parts.push(`<${tag}>${items}</${tag}>`);
      continue;
    }
    if (b.kind === "table") {
      const rowsHtml = (b.rows || []).map(r => "<tr>" + r.map(c => `<td>${api.esc(c)}</td>`).join("") + "</tr>").join("");
      parts.push(`<table><tbody>${rowsHtml}</tbody></table>`);
      i++;
      continue;
    }
    const tag = b.kind === "heading1" ? "h1" : b.kind === "heading2" ? "h2" : b.kind === "heading3" ? "h3" : "p";
    const st = b.align && b.align !== "left" ? ` style="text-align:${b.align}"` : "";
    parts.push(`<${tag}${st}>${runsToHtml(b.runs) || "<br>"}</${tag}>`);
    i++;
  }
  return parts.join("");
}

function runsToHtml(runs) {
  return (runs || []).map(r => {
    let h = api.esc(r.text || "");
    if (r.bold) h = "<strong>" + h + "</strong>";
    if (r.italic) h = "<em>" + h + "</em>";
    if (r.underline) h = "<u>" + h + "</u>";
    if (r.strike) h = "<s>" + h + "</s>";
    return h;
  }).join("");
}

function collectRuns(el, fmt = { bold: false, italic: false, underline: false, strike: false }, out = []) {
  for (const node of el.childNodes) {
    if (node.nodeType === 3) {
      if (node.nodeValue) out.push({ text: node.nodeValue, ...fmt });
    } else if (node.nodeType === 1) {
      const tag = node.tagName.toUpperCase();
      const next = {
        bold: fmt.bold || tag === "B" || tag === "STRONG",
        italic: fmt.italic || tag === "I" || tag === "EM",
        underline: fmt.underline || tag === "U",
        strike: fmt.strike || tag === "S" || tag === "STRIKE" || tag === "DEL",
      };
      if (tag === "BR") out.push({ text: "", ...next });
      else collectRuns(node, next, out);
    }
  }
  return out;
}

function htmlToBlocks(paper) {
  const blocks = [];
  for (const child of paper.children) {
    const tag = child.tagName.toUpperCase();
    const align = child.style?.textAlign || "left";
    if (tag === "UL" || tag === "OL") {
      const kind = tag === "UL" ? "bullet" : "numbered";
      for (const li of child.querySelectorAll(":scope > li")) {
        blocks.push({ kind, align: "left", runs: collectRuns(li), rows: [] });
      }
    } else if (tag === "TABLE") {
      const rows = [...child.querySelectorAll("tr")].map(tr => [...tr.querySelectorAll("td,th")].map(c => c.textContent || ""));
      blocks.push({ kind: "table", align: "left", runs: [], rows });
    } else {
      const kind = tag === "H1" ? "heading1" : tag === "H2" ? "heading2" : tag === "H3" ? "heading3" : "paragraph";
      blocks.push({ kind, align, runs: collectRuns(child), rows: [] });
    }
  }
  return blocks.length ? blocks : [{ kind: "paragraph", align: "left", runs: [{ text: paper.textContent || "", bold: false, italic: false, underline: false, strike: false }], rows: [] }];
}

function blocksToMarkdown(blocks) {
  return blocks.map(b => {
    if (b.kind === "table") {
      if (!b.rows.length) return "";
      const head = "| " + b.rows[0].join(" | ") + " |";
      const sep = "| " + b.rows[0].map(() => "---").join(" | ") + " |";
      const body = b.rows.slice(1).map(r => "| " + r.join(" | ") + " |").join("\n");
      return [head, sep, body].filter(Boolean).join("\n");
    }
    const txt = (b.runs || []).map(r => {
      let s = r.text || "";
      if (r.bold) s = "**" + s + "**";
      if (r.italic) s = "*" + s + "*";
      if (r.strike) s = "~~" + s + "~~";
      return s;
    }).join("");
    if (b.kind === "heading1") return "# " + txt;
    if (b.kind === "heading2") return "## " + txt;
    if (b.kind === "heading3") return "### " + txt;
    if (b.kind === "bullet") return "- " + txt;
    if (b.kind === "numbered") return "1. " + txt;
    return txt;
  }).join("\n\n");
}

api.registerView({
  id: "office-docx",
  title: "Word Document",
  badge: "DOCX",
  extensions: ["docx"],
  render(host, doc, ctx) {
    let data = doc.data || {
      path: doc.path || "",
      name: doc.name || "Document.docx",
      blocks: [
        { kind: "heading1", align: "left", runs: [{ text: "Untitled Document", bold: true, italic: false, underline: false, strike: false }], rows: [] },
        { kind: "paragraph", align: "left", runs: [{ text: "Start writing with full formatting, lists and tables — saves natively as .docx.", bold: false, italic: false, underline: false, strike: false }], rows: [] },
      ],
      text: "",
      paragraphs: 2,
      tables: 0,
    };
    if (!data.blocks || !data.blocks.length) {
      data.blocks = (data.text || "").split(/\r?\n/).map(line => ({
        kind: "paragraph", align: "left",
        runs: [{ text: line, bold: false, italic: false, underline: false, strike: false }],
        rows: [],
      }));
    }

    const draw = () => {
      host.innerHTML = `
        <div class="ox-wrap">
          <div class="ox-bar">
            <button type="button" class="v220-btn v220-btn-primary" id="od-open">${api.t("Open .docx…")}</button>
            <button type="button" class="v220-btn" id="od-save">${api.t("Save .docx…")}</button>
            <span class="ox-sep"></span>
            <select id="od-block">
              <option value="P">${api.t("Paragraph")}</option>
              <option value="H1">${api.t("Heading 1")}</option>
              <option value="H2">${api.t("Heading 2")}</option>
              <option value="H3">${api.t("Heading 3")}</option>
            </select>
            <button type="button" class="v220-btn" data-cmd="bold"><strong>B</strong></button>
            <button type="button" class="v220-btn" data-cmd="italic"><em>I</em></button>
            <button type="button" class="v220-btn" data-cmd="underline"><u>U</u></button>
            <button type="button" class="v220-btn" data-cmd="strikeThrough"><s>S</s></button>
            <span class="ox-sep"></span>
            <button type="button" class="v220-btn" data-cmd="insertUnorderedList" title="Bullet List">${api.t("• List")}</button>
            <button type="button" class="v220-btn" data-cmd="insertOrderedList" title="Numbered List">${api.t("1. List")}</button>
            <button type="button" class="v220-btn" data-cmd="justifyLeft" title="Align Left"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" style="pointer-events:none;vertical-align:-1px"><line x1="1" y1="2.5" x2="11" y2="2.5"/><line x1="1" y1="6" x2="8" y2="6"/><line x1="1" y1="9.5" x2="10" y2="9.5"/></svg></button>
            <button type="button" class="v220-btn" data-cmd="justifyCenter" title="Align Center"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" style="pointer-events:none;vertical-align:-1px"><line x1="1" y1="2.5" x2="11" y2="2.5"/><line x1="2.5" y1="6" x2="9.5" y2="6"/><line x1="1.5" y1="9.5" x2="10.5" y2="9.5"/></svg></button>
            <button type="button" class="v220-btn" data-cmd="justifyRight" title="Align Right"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" style="pointer-events:none;vertical-align:-1px"><line x1="1" y1="2.5" x2="11" y2="2.5"/><line x1="4" y1="6" x2="11" y2="6"/><line x1="2" y1="9.5" x2="11" y2="9.5"/></svg></button>
            <span class="ox-sep"></span>
            <button type="button" class="v220-btn" id="od-tbl">${api.t("+ Table")}</button>
            <button type="button" class="v220-btn" id="od-tbl-row">${api.t("+ Row")}</button>
            <button type="button" class="v220-btn" id="od-tbl-col">${api.t("+ Col")}</button>
            <button type="button" class="v220-btn" data-cmd="undo" title="Undo">↶</button>
            <button type="button" class="v220-btn" data-cmd="redo" title="Redo">↷</button>
            <span class="ox-sep"></span>
            <input type="text" id="od-find" placeholder="${api.t("Find…")}" style="width:110px" />
            <button type="button" class="v220-btn" id="od-html">${api.t("HTML Tab")}</button>
            <button type="button" class="v220-btn" id="od-md">${api.t("MD Tab")}</button>
          </div>
          <div class="od-stage">
            <div id="od-paper" class="od-paper" contenteditable="true" spellcheck="true">${blocksToHtml(data.blocks)}</div>
          </div>
          <div class="od-status">
            <span id="od-counts">0 words · 0 chars</span>
            <span>${api.esc(data.path || data.name)}</span>
          </div>
        </div>
      `;

      const paper = host.querySelector("#od-paper");
      const updateCounts = () => {
        const txt = (paper.innerText || "").trim();
        const words = txt ? txt.split(/\s+/).length : 0;
        const el = host.querySelector("#od-counts");
        if (el) el.textContent = `${words} ${api.t("words")} · ${txt.length} ${api.t("chars")}`;
      };
      updateCounts();
      paper.addEventListener("input", updateCounts);

      host.querySelectorAll("[data-cmd]").forEach(btn => {
        btn.addEventListener("click", () => {
          paper.focus();
          document.execCommand(btn.getAttribute("data-cmd"), false);
          updateCounts();
        });
      });

      host.querySelector("#od-block")?.addEventListener("change", (e) => {
        paper.focus();
        document.execCommand("formatBlock", false, e.target.value);
      });

      host.querySelector("#od-tbl")?.addEventListener("click", () => {
        paper.focus();
        document.execCommand("insertHTML", false, "<table><tbody><tr><td>Header 1</td><td>Header 2</td></tr><tr><td>Value 1</td><td>Value 2</td></tr></tbody></table><p><br></p>");
        updateCounts();
      });
      host.querySelector("#od-tbl-row")?.addEventListener("click", () => {
        const tbl = paper.querySelector("table");
        if (!tbl) return;
        const cols = tbl.rows[0]?.cells.length || 2;
        const tr = tbl.insertRow();
        for (let i = 0; i < cols; i++) { const td = tr.insertCell(); td.textContent = ""; }
      });
      host.querySelector("#od-tbl-col")?.addEventListener("click", () => {
        const tbl = paper.querySelector("table");
        if (!tbl) return;
        for (const row of tbl.rows) { const td = row.insertCell(); td.textContent = ""; }
      });

      host.querySelector("#od-find")?.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && e.target.value) {
          window.find?.(e.target.value);
        }
      });

      host.querySelector("#od-open")?.addEventListener("click", async () => {
        const p = await api.pickFile("Open Word Document", [["Word Document", ["docx"]]]);
        if (!p) return;
        try { data = await api.invokeHelper("open_docx", { path: p }); draw(); }
        catch (e) { ctx.toast(String(e), "error"); }
      });
      host.querySelector("#od-save")?.addEventListener("click", async () => {
        const p = await api.pickFile("Save Word Document", [["Word Document", ["docx"]]], true, data.name || "Document.docx");
        if (!p) return;
        try {
          const blocks = htmlToBlocks(paper);
          await api.invokeHelper("save_docx", { path: p, blocks });
          ctx.toast("Saved " + p, "ok");
        } catch (e) { ctx.toast(String(e), "error"); }
      });
      host.querySelector("#od-html")?.addEventListener("click", () => {
        ctx.openNewTab((data.name || "document") + ".html", `<!doctype html><html><body>${paper.innerHTML}</body></html>`);
      });
      host.querySelector("#od-md")?.addEventListener("click", () => {
        ctx.openNewTab((data.name || "document") + ".md", blocksToMarkdown(htmlToBlocks(paper)));
      });
    };
    draw();
  }
});

api.registerFileHandler(["xlsx"], async (path, group) => {
  const wb = await api.invokeHelper("open_xlsx", { path });
  api.openPluginViewTab({ viewId: "office-xlsx", name: wb.name, path, badge: "XLSX", data: wb, group });
  return true;
});
api.registerFileHandler(["docx"], async (path, group) => {
  const doc = await api.invokeHelper("open_docx", { path });
  api.openPluginViewTab({ viewId: "office-docx", name: doc.name, path, badge: "DOCX", data: doc, group });
  return true;
});
api.registerCommand("Plugin: Office Studio — Excel (.xlsx)", () => api.openPluginViewTab({ viewId: "office-xlsx", name: "Workbook.xlsx", badge: "XLSX" }));
api.registerCommand("Plugin: Office Studio — Word (.docx)", () => api.openPluginViewTab({ viewId: "office-docx", name: "Document.docx", badge: "DOCX" }));


const OFFICE_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="2" width="11" height="12" rx="1.5"/><path d="M2.5 6h11M6.5 6v8M2.5 10h11"/></svg>';

async function openOfficeViaDialog() {
  const p = await api.pickFile(api.t("Open Office Document (.docx/.xlsx)…"), [["Office Documents", ["docx", "xlsx"]]]);
  if (!p) {
    api.openPluginViewTab({ viewId: "office-docx", name: "Document.docx", badge: "DOCX" });
    return;
  }
  try {
    if (p.toLowerCase().endsWith(".xlsx")) {
      const wb = await api.invokeHelper("open_xlsx", { path: p });
      api.openPluginViewTab({ viewId: "office-xlsx", name: wb.name, path: p, badge: "XLSX", data: wb });
    } else {
      const doc = await api.invokeHelper("open_docx", { path: p });
      api.openPluginViewTab({ viewId: "office-docx", name: doc.name, path: p, badge: "DOCX", data: doc });
    }
  } catch (e) {
    api.toast(String(e), "error");
  }
}

api.registerMenuItem({
  menu: "file",
  id: "open-office",
  labelKey: "Open Office Document (.docx/.xlsx)…",
  icon: "📊",
  order: 20,
  onClick: () => void openOfficeViaDialog(),
});

api.registerMenuItem({
  menu: "file.openSpecial",
  id: "open-office-special",
  labelKey: "Open Office Document (.docx/.xlsx)…",
  icon: "📊",
  order: 20,
  onClick: () => void openOfficeViaDialog(),
});

api.registerToolbarButton({
  id: "office-studio",
  titleKey: "Office Studio",
  iconSvg: OFFICE_ICON_SVG,
  order: 30,
  onClick: () => void openOfficeViaDialog(),
});
