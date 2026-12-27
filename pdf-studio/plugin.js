// HexPad Official Plugin: PDF Studio (.pdf Native Tab)
api.registerView({
  id: "pdf-viewer",
  title: "PDF Studio",
  badge: "PDF",
  extensions: ["pdf"],
  render(host, doc, ctx) {
    let pdf = doc.data || { path: doc.path || "", name: doc.name, page_count: 0, title: "", author: "", full_text: "", pages: [] };
    const draw = () => {
      host.innerHTML = `
        <div class="v220-tab-view">
          <div class="v220-view-bar">
            <button class="v220-btn v220-btn-primary" id="pdf-open">Open .pdf…</button>
            <button class="v220-btn" id="pdf-export">Export Active Text → PDF…</button>
            <button class="v220-btn" id="pdf-tab">Extract to Text Tab</button>
            <span class="v220-muted" style="margin-left:auto">${pdf.page_count} pages · ${api.esc(pdf.title || pdf.name)}</span>
          </div>
          <div class="v220-list" style="padding:10px;overflow:auto;flex:1">
            ${pdf.pages.map(pg => `<div class="v220-card"><strong>Page ${pg.page}</strong><pre class="v220-pre">${api.esc(pg.text || "(no extractable text)")}</pre></div>`).join("") || '<div class="v220-empty-sm">Open a local .pdf file to inspect & extract text.</div>'}
          </div>
        </div>
      `;
      host.querySelector("#pdf-open").addEventListener("click", async () => {
        const p = await api.pickFile("Open PDF Document", [["PDF Document", ["pdf"]]]);
        if (!p) return;
        try { pdf = await api.invokeHelper("open_pdf", { path: p }); draw(); } catch (e) { ctx.toast(String(e), "error"); }
      });
      host.querySelector("#pdf-export").addEventListener("click", async () => {
        const p = await api.pickFile("Export Text to PDF", [["PDF Document", ["pdf"]]], true, "export.pdf");
        if (!p) return;
        try { await api.invokeHelper("export_text", { path: p, title: "HexPad Export", text: ctx.getText() || pdf.full_text }); ctx.toast("Exported PDF: " + p, "ok"); } catch (e) { ctx.toast(String(e), "error"); }
      });
      host.querySelector("#pdf-tab").addEventListener("click", () => ctx.openNewTab((pdf.name || "document") + ".txt", pdf.full_text || ""));
    };
    draw();
  }
});
api.registerFileHandler(["pdf"], async (path, group) => {
  const pdf = await api.invokeHelper("open_pdf", { path });
  api.openPluginViewTab({ viewId: "pdf-viewer", name: pdf.name, path, badge: "PDF", data: pdf, group });
  return true;
});
api.registerCommand("Plugin: PDF Studio (.pdf)", () => api.openPluginViewTab({ viewId: "pdf-viewer", name: "Document.pdf", badge: "PDF" }));
