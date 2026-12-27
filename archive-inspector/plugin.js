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


const ARCHIVE_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><path d="M2.5 6h11M8 6v7.5M6.5 8.5h3"/></svg>';

async function openArchiveViaDialog() {
  const p = await api.pickFile(api.t("Open Archive…"), [["Archives", ["zip", "tar", "gz", "tgz"]]]);
  if (!p) {
    api.openPluginViewTab({ viewId: "archive-inspector", name: "Archive.zip", badge: "ZIP" });
    return;
  }
  try {
    const ar = await api.invokeHelper("list", { path: p });
    api.openPluginViewTab({ viewId: "archive-inspector", name: ar.name, path: p, badge: ar.format === "ZIP" ? "ZIP" : "TAR", data: ar });
  } catch (e) { api.toast(String(e), "error"); }
}

api.registerMenuItem({ menu: "file.openSpecial", id: "open-archive", labelKey: "Open Archive…", icon: "📦", order: 40, onClick: () => void openArchiveViaDialog() });
api.registerToolbarButton({ id: "archive-inspector", titleKey: "Archive Inspector", iconSvg: ARCHIVE_ICON_SVG, order: 50, onClick: () => void openArchiveViaDialog() });
