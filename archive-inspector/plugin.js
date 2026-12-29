// HexPad Official Plugin: Archive Inspector (.zip / .tar.gz Native Tab)
const T = (k) => api.t(k);
const TF = (k, v) => api.tf(k, v);
const E = (s) => api.esc(s);
const selText = (ctx) => { const s = ctx.getSelection(); return (typeof s === "string" ? s : s?.text) || ""; };
const copyText = async (s) => { try { await navigator.clipboard.writeText(s); api.toast(T("Copied to clipboard"), "ok"); } catch (e) { api.toast(String(e), "error"); } };

const AF = () => [[T("Archives"), ["zip", "tar", "gz", "tgz"]]];
api.registerView({
  id: "archive-inspector", title: "Archive Inspector", badge: "ZIP", extensions: ["zip", "tar", "tgz", "gz"],
  render(host, doc, ctx) {
    let ar = doc.data || { path: doc.path || "", name: doc.name, format: "ZIP", entries: [] };
    let q = "", sort = "path", preview = null;
    const draw = () => {
      const files = ar.entries.filter(e => !e.is_dir);
      const list = files.filter(e => e.path.toLowerCase().includes(q.toLowerCase())).sort((a, b) => sort === "size" ? b.size - a.size : a.path.localeCompare(b.path));
      host.innerHTML = '<div class="v220-tab-view"><div class="v220-view-bar"><button class="v220-btn v220-btn-primary" id="ar-open">' + E(T("Open Archive…")) + "</button>" +
        (ar.path ? '<input id="ar-q" class="v220-inp" style="max-width:220px" placeholder="' + E(T("Filter files…")) + '" value="' + E(q) + '"><select id="ar-sort" class="v220-inp" style="width:auto"><option value="path"' + (sort === "path" ? " selected" : "") + ">" + E(T("Name")) + '</option><option value="size"' + (sort === "size" ? " selected" : "") + ">" + E(T("Size")) + '</option></select><button class="v220-btn" id="ar-x">' + E(T("Extract all…")) + '</button><button class="v220-btn" id="ar-list">' + E(T("File list → Tab")) + "</button>" : "") +
        '<span class="v220-muted">' + E(ar.format) + " · " + E(TF("{n} entries", { n: files.length })) + (ar.total_size ? " · " + api.humanBytes(ar.total_size) : "") + "</span></div>" +
        '<div style="display:flex;flex:1;min-height:0"><div class="v220-list" style="padding:8px;overflow:auto;flex:1">' +
        (list.map(e => '<div class="v220-list-item" data-entry="' + E(e.path) + '" data-no-i18n style="display:flex;justify-content:space-between"><span>' + E(e.path) + '</span><span class="v220-muted">' + api.humanBytes(e.size) + "</span></div>").join("") || '<div class="v220-empty-sm">' + E(T("Open a .zip, .tar or .tar.gz archive to browse its files.")) + "</div>") + "</div>" +
        (preview ? '<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:6px;padding:8px;border-left:1px solid var(--border)"><div class="v220-row"><strong data-no-i18n style="flex:1;overflow:hidden;text-overflow:ellipsis">' + E(preview.entry_path) + '</strong><button class="v220-btn" id="ar-tab">' + E(T("Open as Tab")) + '</button><button class="v220-btn" id="ar-x1">' + E(T("Extract…")) + '</button><button class="v220-btn" id="ar-close">✕</button></div><pre class="v270-pre" data-no-i18n style="flex:1;max-height:none">' + E(preview.text != null ? preview.text.slice(0, 200000) : TF("Binary file ({size})", { size: api.humanBytes(preview.size) })) + "</pre></div>" : "") + "</div></div>";
      const on = (id, fn, ev = "onclick") => { const el = host.querySelector("#" + id); if (el) el[ev] = async (e) => { try { await fn(e); } catch (x) { ctx.toast(String(x), "error"); } }; };
      on("ar-open", async () => { const p = await api.pickFile(T("Open Archive"), AF()); if (!p) return; ar = await api.invokeHelper("list", { path: p }); preview = null; ctx.renameViewTab?.(doc.id, ar.name, p); draw(); });
      on("ar-q", (e) => { q = e.target.value; draw(); const i = host.querySelector("#ar-q"); i.focus(); i.setSelectionRange(q.length, q.length); }, "oninput");
      on("ar-sort", (e) => { sort = e.target.value; draw(); }, "onchange");
      const extract = async (entries) => { const dest = await api.pickFolder(); if (!dest) return; const r = await api.invokeHelper("extract", { path: ar.path, dest, entries }); ctx.toast(TF("{n} file(s) extracted", { n: r.count }), "ok"); };
      on("ar-x", () => extract([]));
      on("ar-x1", () => extract([preview.entry_path]));
      on("ar-list", () => ctx.openNewTab("archive-list.txt", files.map(e => e.path + "\t" + e.size).join("\n")));
      on("ar-close", () => { preview = null; draw(); });
      const openTab = (it) => { const fname = it.entry_path.split("/").pop() || it.entry_path; if (it.text == null && ctx.createDocFromBase64) ctx.createDocFromBase64(fname, it.base64, true); else ctx.openNewTab(fname, it.text ?? it.base64); };
      on("ar-tab", () => openTab(preview));
      host.querySelectorAll("[data-entry]").forEach(el => {
        el.onclick = async () => { try { preview = await api.invokeHelper("read_entry", { path: ar.path, entry_path: el.dataset.entry }); draw(); } catch (e) { ctx.toast(String(e), "error"); } };
      });
    };
    draw();
    const off = api.onLanguageChanged?.(() => { if (!host.isConnected) { off?.(); return; } draw(); });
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
  const p = await api.pickFile(api.t("Open Archive…"), AF());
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
// v2.6.4: Pure file-handler plugin — opens .zip/.tar/.tgz seamlessly via File -> Open & Drag-and-Drop (no quick button).
