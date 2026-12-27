// HexPad Official Plugin: Office Studio (.xlsx / .docx Native Tabs)
api.registerView({
  id: "office-xlsx",
  title: "Excel Workbook",
  badge: "XLSX",
  extensions: ["xlsx"],
  render(host, doc, ctx) {
    let wb = doc.data || { path: doc.path || "", name: doc.name, sheets: [{ name: "Sheet1", rows: [["Col A", "Col B"], ["", ""]] }] };
    let activeIdx = 0;
    const draw = () => {
      const sheet = wb.sheets[activeIdx] || { name: "Sheet1", rows: [] };
      host.innerHTML = `
        <div class="v220-tab-view">
          <div class="v220-view-bar">
            <button class="v220-btn v220-btn-primary" id="ox-open">Open .xlsx…</button>
            <button class="v220-btn" id="ox-save">Save .xlsx…</button>
            <button class="v220-btn" id="ox-csv">Export Sheet as CSV Tab</button>
            <span class="v220-muted" style="margin-left:auto">${api.esc(wb.path || wb.name)}</span>
          </div>
          <div class="v220-sheet-tabs">
            ${wb.sheets.map((s, i) => `<button class="v220-sheet-tab ${i === activeIdx ? "active" : ""}" data-i="${i}">${api.esc(s.name)}</button>`).join("")}
          </div>
          <div class="v220-table-wrap">
            <table class="v220-grid">
              <tbody>
                ${sheet.rows.slice(0, 500).map((r, ri) => `<tr><th>${ri + 1}</th>${r.map((c, ci) => `<td contenteditable="true" data-r="${ri}" data-c="${ci}">${api.esc(c)}</td>`).join("")}</tr>`).join("")}
              </tbody>
            </table>
          </div>
        </div>
      `;
      host.querySelectorAll(".v220-sheet-tab").forEach(b => b.addEventListener("click", () => { activeIdx = Number(b.getAttribute("data-i")); draw(); }));
      host.querySelectorAll("td[data-r]").forEach(td => td.addEventListener("blur", () => {
        const r = Number(td.getAttribute("data-r")), c = Number(td.getAttribute("data-c"));
        wb.sheets[activeIdx].rows[r][c] = td.textContent || "";
      }));
      host.querySelector("#ox-open").addEventListener("click", async () => {
        const p = await api.pickFile("Open Excel Workbook", [["Excel Workbook", ["xlsx"]]]);
        if (!p) return;
        try { wb = await api.invokeHelper("open_xlsx", { path: p }); activeIdx = 0; draw(); } catch (e) { ctx.toast(String(e), "error"); }
      });
      host.querySelector("#ox-save").addEventListener("click", async () => {
        const p = await api.pickFile("Save Excel Workbook", [["Excel Workbook", ["xlsx"]]], true, wb.name || "Workbook.xlsx");
        if (!p) return;
        try {
          await api.invokeHelper("save_xlsx", { path: p, sheets: wb.sheets.map(s => ({ name: s.name, rows: s.rows })) });
          ctx.toast("Saved " + p, "ok");
        } catch (e) { ctx.toast(String(e), "error"); }
      });
      host.querySelector("#ox-csv").addEventListener("click", () => {
        const csv = sheet.rows.map(r => r.join(",")).join("\n");
        ctx.openNewTab(sheet.name + ".csv", csv);
      });
    };
    draw();
  }
});
api.registerView({
  id: "office-docx",
  title: "Word Document",
  badge: "DOCX",
  extensions: ["docx"],
  render(host, doc, ctx) {
    let data = doc.data || { path: doc.path || "", name: doc.name, text: "", paragraphs: 0, tables: 0 };
    const draw = () => {
      host.innerHTML = `
        <div class="v220-tab-view">
          <div class="v220-view-bar">
            <button class="v220-btn v220-btn-primary" id="od-open">Open .docx…</button>
            <button class="v220-btn" id="od-save">Save .docx…</button>
            <button class="v220-btn" id="od-md">Open as Markdown Tab</button>
            <span class="v220-muted" style="margin-left:auto">${data.paragraphs} paragraphs · ${data.tables} tables</span>
          </div>
          <textarea id="od-txt" class="v220-ta" style="flex:1;margin:8px">${api.esc(data.text || "")}</textarea>
        </div>
      `;
      const ta = host.querySelector("#od-txt");
      host.querySelector("#od-open").addEventListener("click", async () => {
        const p = await api.pickFile("Open Word Document", [["Word Document", ["docx"]]]);
        if (!p) return;
        try { data = await api.invokeHelper("open_docx", { path: p }); draw(); } catch (e) { ctx.toast(String(e), "error"); }
      });
      host.querySelector("#od-save").addEventListener("click", async () => {
        const p = await api.pickFile("Save Word Document", [["Word Document", ["docx"]]], true, data.name || "Document.docx");
        if (!p) return;
        try { await api.invokeHelper("save_docx", { path: p, text: ta.value }); ctx.toast("Saved " + p, "ok"); } catch (e) { ctx.toast(String(e), "error"); }
      });
      host.querySelector("#od-md").addEventListener("click", () => ctx.openNewTab((data.name || "doc") + ".md", ta.value));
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
api.registerCommand("Plugin: Office Studio (.xlsx / .docx)", () => api.openPluginViewTab({ viewId: "office-xlsx", name: "Workbook.xlsx", badge: "XLSX" }));
