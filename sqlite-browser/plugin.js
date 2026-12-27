// HexPad Official Plugin: SQLite Browser (.db / .sqlite Native Tab)
api.registerView({
  id: "sqlite-browser",
  title: "SQLite Browser",
  badge: "SQLITE",
  extensions: ["db", "sqlite", "sqlite3", "db3"],
  render(host, doc, ctx) {
    let info = doc.data || { path: doc.path || "", name: doc.name, file_size: 0, tables: [], views: [], indexes: [] };
    let lastRes = null;
    const draw = () => {
      host.innerHTML = `
        <div class="v220-tab-view">
          <div class="v220-view-bar">
            <button class="v220-btn v220-btn-primary" id="sq-open">${api.t("Open .sqlite…")}</button>
            <span class="v220-muted">${api.esc(info.path || api.t("No database opened"))} (${info.tables.length} tables)</span>
          </div>
          <div class="v220-split-h" style="display:flex;flex:1;min-height:0">
            <div style="width:220px;border-right:1px solid var(--border);overflow:auto;padding:8px">
              <div class="v220-lbl">${api.t("Tables")}</div>
              ${info.tables.map(t => `<div class="v220-list-item" data-tbl="${api.esc(t.name)}"><strong>${api.esc(t.name)}</strong> <span class="v220-muted">(${t.row_count ?? "?"})</span></div>`).join("") || '<div class="v220-empty-sm">No tables</div>'}
            </div>
            <div style="flex:1;display:flex;flex-direction:column;padding:8px;gap:6px;min-width:0">
              <div class="v220-row">
                <input id="sq-sql" class="v220-inp" value="SELECT * FROM sqlite_master LIMIT 50;" />
                <button class="v220-btn v220-btn-primary" id="sq-run">${api.t("Run Query")}</button>
                <button class="v220-btn" id="sq-csv">${api.t("Export CSV")}</button>
              </div>
              <div id="sq-out" class="v220-table-wrap" style="flex:1;overflow:auto"></div>
            </div>
          </div>
        </div>
      `;
      const sqlEl = host.querySelector("#sq-sql");
      const outEl = host.querySelector("#sq-out");
      const runSql = async (q) => {
        if (!info.path) return;
        try {
          lastRes = await api.invokeHelper("query", { path: info.path, sql: q, limit: 500 });
          outEl.innerHTML = `<div class="v220-muted" style="margin-bottom:4px">${lastRes.total_returned} rows in ${lastRes.duration_ms} ms${lastRes.truncated ? " (truncated)" : ""}</div><table class="v220-grid"><thead><tr>${lastRes.columns.map(c => `<th>${api.esc(c)}</th>`).join("")}</tr></thead><tbody>${lastRes.rows.map(r => `<tr>${r.map(v => `<td>${api.esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
        } catch (e) { outEl.innerHTML = '<div class="v220-empty-sm">' + api.esc(String(e)) + "</div>"; }
      };
      host.querySelector("#sq-open").addEventListener("click", async () => {
        const p = await api.pickFile("Open SQLite Database", [["SQLite", ["db", "sqlite", "sqlite3", "db3"]]]);
        if (!p) return;
        try { info = await api.invokeHelper("inspect", { path: p }); draw(); } catch (e) { ctx.toast(String(e), "error"); }
      });
      host.querySelector("#sq-run").addEventListener("click", () => runSql(sqlEl.value));
      host.querySelectorAll("[data-tbl]").forEach(el => el.addEventListener("click", () => {
        const tbl = el.getAttribute("data-tbl");
        sqlEl.value = 'SELECT * FROM "' + tbl + '" LIMIT 200;';
        runSql(sqlEl.value);
      }));
      host.querySelector("#sq-csv").addEventListener("click", () => {
        if (!lastRes) return;
        const csv = [lastRes.columns.join(","), ...lastRes.rows.map(r => r.join(","))].join("\n");
        ctx.openNewTab("query-result.csv", csv);
      });
    };
    draw();
  }
});
api.registerFileHandler(["db", "sqlite", "sqlite3", "db3"], async (path, group) => {
  const info = await api.invokeHelper("inspect", { path });
  api.openPluginViewTab({ viewId: "sqlite-browser", name: info.name, path, badge: "SQLITE", data: info, group });
  return true;
});
api.registerCommand("Plugin: SQLite Browser (.db / .sqlite)", () => api.openPluginViewTab({ viewId: "sqlite-browser", name: "Database.sqlite", badge: "SQLITE" }));


const SQLITE_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="8" cy="4" rx="5" ry="2"/><path d="M3 4v8c0 1.1 2.24 2 5 2s5-.9 5-2V4"/><path d="M3 8c0 1.1 2.24 2 5 2s5-.9 5-2"/></svg>';

async function openSqliteViaDialog() {
  const p = await api.pickFile(api.t("Open SQLite Database…"), [["SQLite", ["db", "sqlite", "sqlite3", "db3"]]]);
  if (!p) {
    api.openPluginViewTab({ viewId: "sqlite-browser", name: "Database.sqlite", badge: "SQLITE" });
    return;
  }
  try {
    const info = await api.invokeHelper("inspect", { path: p });
    api.openPluginViewTab({ viewId: "sqlite-browser", name: info.name, path: p, badge: "SQLITE", data: info });
  } catch (e) { api.toast(String(e), "error"); }
}

api.registerMenuItem({ menu: "file.openSpecial", id: "open-sqlite", labelKey: "Open SQLite Database…", icon: "🗄", order: 30, onClick: () => void openSqliteViaDialog() });
api.registerToolbarButton({ id: "sqlite-browser", titleKey: "SQLite Browser", iconSvg: SQLITE_ICON_SVG, order: 40, onClick: () => void openSqliteViaDialog() });
