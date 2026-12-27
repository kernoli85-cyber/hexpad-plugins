// HexPad Official Plugin: Archive Inspector (.zip / .tar.gz Native Tab)
api.registerView({
  id: "archive-inspector",
  title: "Archive Inspector",
  badge: "ZIP",
  extensions: ["zip", "tar", "tgz", "gz"],
  render(host, doc, ctx) {
    let ar = doc.data || { path: doc.path || "", name: doc.name, format: "ZIP", entries: [] };
    const draw = () => {
      host.innerHTML = `
        <div class="v220-tab-view">
          <div class="v220-view-bar">
            <button class="v220-btn v220-btn-primary" id="ar-open">${api.t("Open Archive…")}</button>
            <span class="v220-muted">${api.esc(ar.format)} · ${ar.entries.length} entries</span>
          </div>
          <div class="v220-list" style="padding:8px;overflow:auto;flex:1">
            ${ar.entries.filter(e => !e.is_dir).map(e => `
              <div class="v220-list-item" data-entry="${api.esc(e.path)}" style="display:flex;justify-content:space-between">
                <span>${api.esc(e.path)}</span>
                <span class="v220-muted">${api.humanBytes(e.size)}</span>
              </div>
            `).join("") || '<div class="v220-empty-sm">Open a .zip, .tar or .tar.gz archive to browse its files.</div>'}
          </div>
        </div>
      `;
      host.querySelector("#ar-open").addEventListener("click", async () => {
        const p = await api.pickFile("Open Archive", [["Archives", ["zip", "tar", "gz", "tgz"]]]);
        if (!p) return;
        try { ar = await api.invokeHelper("list", { path: p }); draw(); } catch (e) { ctx.toast(String(e), "error"); }
      });
      host.querySelectorAll("[data-entry]").forEach(el => el.addEventListener("click", async () => {
        const ep = el.getAttribute("data-entry");
        try {
          const item = await api.invokeHelper("read_entry", { path: ar.path, entry_path: ep });
          const fname = ep.split("/").pop() || ep;
          ctx.openNewTab(fname, item.text ?? ("[Binary entry, " + item.size + " bytes, base64]\n" + item.base64));
        } catch (e) { ctx.toast(String(e), "error"); }
      }));
    };
    draw();
  }
});
api.registerFileHandler(["zip", "tar", "tgz"], async (path, group) => {
  const ar = await api.invokeHelper("list", { path });
  api.openPluginViewTab({ viewId: "archive-inspector", name: ar.name, path, badge: ar.format === "ZIP" ? "ZIP" : "TAR", data: ar, group });
  return true;
});
api.registerCommand("Plugin: Archive Inspector (.zip / .tar.gz)", () => api.openPluginViewTab({ viewId: "archive-inspector", name: "Archive.zip", badge: "ZIP" }));
