// HexPad Official Plugin: SQLite Browser & Editor
const T = (k) => api.t(k);
const TF = (k, v) => api.tf(k, v);
const E = (s) => api.esc(s);
const selText = (ctx) => { const s = ctx.getSelection(); return (typeof s === "string" ? s : s?.text) || ""; };
const copyText = async (s) => { try { await navigator.clipboard.writeText(s); api.toast(T("Copied to clipboard"), "ok"); } catch (e) { api.toast(String(e), "error"); } };

const EXTS = ["db", "sqlite", "sqlite3", "db3", "hxdb"];
const FILTER = () => [["SQLite", EXTS]];
const Q = (n) => '"' + String(n).replace(/"/g, '""') + '"';
const TYPES = ["INTEGER", "TEXT", "REAL", "BLOB", "NUMERIC", "BOOLEAN", "DATETIME"];
if (!document.getElementById("hx-sq-css")) {
  const st = document.createElement("style"); st.id = "hx-sq-css";
  st.textContent = ".sq-root{display:flex;flex-direction:column;height:100%;min-height:0;position:relative;background:var(--bg);color:var(--text);font-size:12.5px}" +
    ".sq-bar{display:flex;flex-wrap:wrap;gap:5px;align-items:center;padding:6px 10px;background:var(--chrome);border-bottom:1px solid var(--border)}" +
    ".sq-body{display:flex;flex:1;min-height:0}.sq-side{width:220px;flex:0 0 220px;border-right:1px solid var(--border);overflow:auto;padding:8px;background:var(--chrome)}" +
    ".sq-side .v220-list-item.active{background:color-mix(in srgb,var(--accent) 22%,transparent)}" +
    ".sq-main{flex:1;display:flex;flex-direction:column;min-width:0;padding:8px;gap:6px}.sq-grid{flex:1;overflow:auto;border:1px solid var(--border);border-radius:6px}" +
    ".sq-grid table{border-collapse:collapse;min-width:100%}.sq-grid th,.sq-grid td{border:1px solid var(--border);padding:3px 7px;text-align:left;white-space:nowrap;max-width:360px;overflow:hidden;text-overflow:ellipsis}" +
    ".sq-grid th{position:sticky;top:0;background:var(--chrome);cursor:pointer}.sq-grid td.null{color:var(--muted);font-style:italic}.sq-grid td:has(> input[type=checkbox]),.sq-grid th:has(> input[type=checkbox]){width:24px;text-align:center}.sq-grid td input:not([type=checkbox]){width:100%;min-width:80px;background:var(--editor-bg);color:var(--text);border:1px solid var(--accent)}" +
    ".sq-grid tr.sel td{background:color-mix(in srgb,var(--accent) 18%,transparent)}" +
    ".sq-empty{margin:auto;text-align:center;max-width:440px;color:var(--muted)}.sq-empty .v220-row{justify-content:center;margin-top:14px}" +
    ".sq-modal{position:absolute;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:20}" +
    ".sq-dlg{background:var(--panel,var(--bg));border:1px solid var(--border);border-radius:8px;padding:14px;min-width:340px;max-width:90%;max-height:90%;overflow:auto;display:flex;flex-direction:column;gap:8px}" +
    ".sq-dlg h3{margin:0;font-size:14px}.sq-dlg .v220-inp{min-width:0}";
  document.head.appendChild(st);
}
function parseCsv(text) {
  const first = text.split(/\r?\n/)[0] || "";
  const d = [",", ";", "\t", "|"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = []; let r = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === d) { r.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; r.push(f); rows.push(r); r = []; f = ""; }
    else f += c;
  }
  if (f || r.length) { r.push(f); rows.push(r); }
  return rows.filter(x => x.some(v => v !== ""));
}
api.registerView({
  id: "sqlite-browser", title: "SQLite Browser", badge: "SQLITE", extensions: EXTS,
  render(host, doc, ctx) {
    const S = { info: null, key: null, table: null, tab: "data", rows: null, off: 0, lim: 100, filter: "", sort: null, desc: false, sel: new Set(), sql: "", res: null, err: "", hist: [] };
    const call = (a, p = {}) => api.invokeHelper(a, { path: S.info?.path, key: S.key, ...p });
    const fail = (e) => ctx.toast(String(e?.message || e), "error");
    const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { fail(e); } };
    const btn = (id, label, cls = "", title = "") => '<button type="button" class="v220-btn ' + cls + '" id="' + id + '"' + (title ? ' title="' + E(title) + '"' : "") + ">" + label + "</button>";
    const on = (id, fn, ev = "onclick") => { const el = host.querySelector("#" + id); if (el) el[ev] = guard(fn); };
    const root = () => host.querySelector(".sq-root");

    function dialog(title, html, okLabel = T("OK"), setup) {
      return new Promise((resolve) => {
        const m = document.createElement("div"); m.className = "sq-modal";
        m.innerHTML = '<div class="sq-dlg"><h3>' + E(title) + "</h3>" + html + '<div class="v220-row" style="justify-content:flex-end"><button class="v220-btn" data-x>' + E(T("Cancel")) + '</button><button class="v220-btn v220-btn-primary" data-ok>' + E(okLabel) + "</button></div></div>";
        root().appendChild(m);
        const d = m.firstChild;
        const done = (v) => { m.remove(); resolve(v); };
        d.querySelector("[data-x]").onclick = () => done(null);
        d.querySelector("[data-ok]").onclick = () => { const o = {}; d.querySelectorAll("[name]").forEach(i => o[i.name] = i.type === "checkbox" ? i.checked : i.value); o._el = d; done(o); };
        d.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") done(null); if (e.key === "Enter" && e.target.tagName === "INPUT") d.querySelector("[data-ok]").click(); });
        setup?.(d);
        d.querySelector("input,select")?.focus();
      });
    }
    const field = (name, label, val = "", type = "text") => '<label class="v220-lbl">' + E(label) + '</label><input class="v220-inp" name="' + name + '" type="' + type + '" value="' + E(val) + '">';
    const ask = async (title, label, val = "", type = "text") => (await dialog(title, field("v", label, val, type)))?.v ?? null;
    const confirmD = async (msg) => !!(await dialog(T("Please confirm"), "<div>" + E(msg) + "</div>"));
    const askPw = async (title) => {
      const r = await dialog(title, '<div class="v220-muted">' + E(T("The file is encrypted with AES-256-GCM. A forgotten password cannot be recovered.")) + "</div>" + field("a", T("Password"), "", "password") + field("b", T("Repeat password"), "", "password"));
      if (!r) return null;
      if (!r.a) { ctx.toast(T("Password is empty"), "warn"); return null; }
      if (r.a !== r.b) { ctx.toast(T("Passwords do not match"), "warn"); return null; }
      return r.a;
    };

    async function openPath(path, key = null) {
      let info;
      try { info = await api.invokeHelper("inspect", { path, key }); }
      catch (e) {
        if (!String(e).includes("PASSWORD_REQUIRED")) throw e;
        while (!info) {
          const pw = await ask(T("Unlock database"), T("Password"), "", "password");
          if (pw == null) return;
          try { key = (await api.invokeHelper("unlock", { path, password: pw })).key; info = await api.invokeHelper("inspect", { path, key }); }
          catch (e2) { if (String(e2).includes("WRONG_PASSWORD")) ctx.toast(T("Wrong password"), "error"); else throw e2; }
        }
      }
      Object.assign(S, { info, key, table: null, rows: null, res: null, err: "", tab: "data", sel: new Set() });
      ctx.renameViewTab?.(doc.id, info.name, path);
      if (info.tables[0]) await selectTable(info.tables[0].name); else draw();
    }
    async function openDlg() { const p = await api.pickFile(T("Open SQLite Database"), FILTER()); if (p) await openPath(p); }
    async function createDlg(encrypted) {
      let password = "";
      if (encrypted) { password = await askPw(T("New encrypted database")); if (!password) return; }
      const p = await api.pickFile(T("Create SQLite Database"), encrypted ? [["HexPad DB", ["hxdb"]]] : [["SQLite", ["sqlite", "db"]]], true, encrypted ? "secure.hxdb" : "database.sqlite");
      if (!p) return;
      try { const r = await api.invokeHelper("create_db", { path: p, password }); await openPath(p, r.key || null); }
      catch (e) { if (String(e).includes("FILE_EXISTS")) ctx.toast(T("A file with this name already exists"), "warn"); else throw e; }
    }
    const refresh = async () => { S.info = await call("inspect"); if (S.table && !obj(S.table)) { S.table = null; S.rows = null; } };
    const obj = (n) => [...S.info.tables, ...S.info.views].find(t => t.name === n);
    async function loadRows() { if (!S.table) return; S.rows = await call("rows", { table: S.table, offset: S.off, limit: S.lim, filter: S.filter, sort: S.sort, desc: S.desc }); S.sel = new Set(); }
    async function selectTable(n) { Object.assign(S, { table: n, off: 0, filter: "", sort: null, desc: false }); if (S.tab === "sql") S.tab = "data"; await loadRows(); draw(); }

    function grid(cols, rows, editable) {
      return "<table data-no-i18n><thead><tr>" + (editable ? '<th><input type="checkbox" id="sq-all"></th>' : "") + cols.map((c, i) => '<th data-c="' + i + '">' + E(c) + (editable && S.sort === c ? (S.desc ? " ▼" : " ▲") : "") + "</th>").join("") + "</tr></thead><tbody>" +
        rows.map((r, ri) => '<tr data-r="' + ri + '"' + (S.sel.has(ri) && editable ? ' class="sel"' : "") + ">" + (editable ? '<td><input type="checkbox" data-s="' + ri + '"' + (S.sel.has(ri) ? " checked" : "") + "></td>" : "") + r.map((v, ci) => '<td data-ci="' + ci + '"' + (v === null ? ' class="null"' : ' title="' + E(String(v).slice(0, 500)) + '"') + ">" + (v === null ? "NULL" : E(v)) + "</td>").join("") + "</tr>").join("") + "</tbody></table>";
    }
    const colRow = (c = {}) => '<div class="v220-row sq-col"><input class="v220-inp" data-f="name" placeholder="' + E(T("Column")) + '" value="' + E(c.name || "") + '"><select class="v220-inp" data-f="type">' + TYPES.map(t => "<option" + (t === (c.type || "TEXT") ? " selected" : "") + ">" + t + "</option>").join("") + '</select><label class="v270-check"><input type="checkbox" data-f="pk"' + (c.pk ? " checked" : "") + '>PK</label><label class="v270-check"><input type="checkbox" data-f="notnull">NOT NULL</label><label class="v270-check"><input type="checkbox" data-f="unique">UNIQUE</label><input class="v220-inp" data-f="default" placeholder="' + E(T("Default")) + '" style="width:80px"><button type="button" class="v220-btn" data-rm>✕</button></div>';
    const readCol = (el) => { const o = {}; el.querySelectorAll("[data-f]").forEach(i => o[i.dataset.f] = i.type === "checkbox" ? i.checked : i.value.trim()); return o; };
    async function newTable() {
      const r = await dialog(T("New table"), field("name", T("Table name")) + '<div id="sq-cols" style="display:flex;flex-direction:column;gap:4px">' + colRow({ name: "id", type: "INTEGER", pk: true }) + colRow({ name: "name" }) + '</div><button type="button" class="v220-btn" id="sq-addc">+ ' + E(T("Column")) + "</button>", T("Create"), (d) => {
        const box = d.querySelector("#sq-cols");
        d.querySelector("#sq-addc").onclick = () => box.insertAdjacentHTML("beforeend", colRow());
        box.addEventListener("click", (e) => { if (e.target.matches("[data-rm]")) e.target.closest(".sq-col").remove(); });
      });
      if (!r) return;
      const columns = [...r._el.querySelectorAll(".sq-col")].map(readCol).filter(c => c.name);
      await call("create_table", { name: r.name.trim(), columns });
      await refresh(); await selectTable(r.name.trim());
    }
    async function insertRow() {
      const t = obj(S.table);
      const r = await dialog(T("Insert row"), t.columns.map((c, i) => field("c" + i, c.name + (c.col_type ? " (" + c.col_type + ")" : "") + (c.notnull ? " *" : ""))).join("") + '<div class="v220-muted">' + E(T("Empty fields use the column default.")) + "</div>", T("Insert"));
      if (!r) return;
      const values = {}; t.columns.forEach((c, i) => { if (r["c" + i] !== "") values[c.name] = r["c" + i]; });
      await call("insert_row", { table: S.table, values }); await refresh(); await loadRows(); draw();
    }
    async function exportAs(format, fromQuery) {
      const name = format === "sql" ? S.info.name.replace(/\.\w+$/, "") + ".sql" : (fromQuery ? "query" : S.table) + "." + format;
      const out_path = await api.pickFile(T("Export"), [[format.toUpperCase(), [format]]], true, name);
      if (!out_path) return;
      await call("export", { format, out_path, table: S.table, sql: fromQuery ? S.lastSql : undefined });
      ctx.toast(T("Saved"), "ok");
    }
    async function importCsv() {
      const f = await api.importText(T("Import CSV"), [["CSV", ["csv", "tsv", "txt"]]]);
      if (!f) return;
      const rows = parseCsv(f.text); if (rows.length < 1) return;
      const name = await ask(T("Import CSV"), T("Table name"), f.name.replace(/\.\w+$/, "").replace(/\W+/g, "_"));
      if (!name) return;
      const seen = new Set();
      const columns = rows[0].map((c, i) => { let n = c.trim() || "col" + (i + 1); while (seen.has(n.toLowerCase())) n += "_" + i; seen.add(n.toLowerCase()); return n; });
      await call("import_csv", { name, columns, rows: rows.slice(1) });
      await refresh(); await selectTable(name);
    }
    async function security() {
      const r = await dialog(T("Database security"), '<div class="v220-muted">' + E(T("SQLite has no user accounts. You can protect a database with a password: HexPad stores it as an AES-256-GCM encrypted file and only decrypts it in memory.")) + "</div>" +
        '<select class="v220-inp" name="op"><option value="enc">' + E(S.info.encrypted ? T("Change password") : T("Encrypt with password")) + "</option>" + (S.info.encrypted ? '<option value="dec">' + E(T("Save unencrypted copy")) + "</option>" : '<option value="bak">' + E(T("Save backup copy")) + "</option>") + "</select>");
      if (!r) return;
      const base = S.info.name.replace(/\.\w+$/, "");
      if (r.op === "enc") {
        const password = await askPw(S.info.encrypted ? T("Change password") : T("Encrypt with password")); if (!password) return;
        const out_path = S.info.encrypted ? S.info.path : await api.pickFile(T("Save encrypted database"), [["HexPad DB", ["hxdb"]]], true, base + ".hxdb");
        if (!out_path) return;
        const x = await call("save_copy", { out_path, password });
        await openPath(out_path, x.key); ctx.toast(T("Saved"), "ok");
      } else {
        const out_path = await api.pickFile(T("Save copy"), [["SQLite", ["sqlite", "db"]]], true, base + "-copy.sqlite");
        if (!out_path) return;
        await call("save_copy", { out_path }); ctx.toast(T("Saved"), "ok");
      }
    }

    function draw() {
      if (!S.info) {
        host.innerHTML = '<div class="sq-root"><div class="sq-empty"><div style="font-size:36px">🗄</div><strong style="color:var(--text)">' + E(T("SQLite Browser")) + "</strong><p>" + E(T("Open an existing database or create a new one.")) + '</p><div class="v220-row">' + btn("sq-open", E(T("Open database…")), "v220-btn-primary") + btn("sq-new", E(T("New database…"))) + btn("sq-newenc", "🔒 " + E(T("New encrypted database…"))) + "</div></div></div>";
        on("sq-open", openDlg); on("sq-new", () => createDlg(false)); on("sq-newenc", () => createDlg(true));
        return;
      }
      const I = S.info; const t = S.table ? obj(S.table) : null;
      const side = (list) => list.map(x => '<div class="v220-list-item' + (x.name === S.table ? " active" : "") + '" data-tbl="' + E(x.name) + '" data-no-i18n>' + E(x.name) + ' <span class="v220-muted">(' + (x.row_count ?? "?") + ")</span></div>").join("");
      let main = "";
      if (S.tab === "data") {
        if (!t || !S.rows) main = '<div class="sq-empty"><p>' + E(T("No table selected.")) + '</p><div class="v220-row">' + btn("sq-newt2", "+ " + E(T("New table")), "v220-btn-primary") + "</div></div>";
        else {
          const R = S.rows;
          main = '<div class="v220-row v270-wrap"><input id="sq-filter" class="v220-inp" style="max-width:220px" placeholder="' + E(T("Filter rows…")) + '" value="' + E(S.filter) + '">' +
            (R.editable ? btn("sq-ins", "+ " + E(T("Insert row"))) + btn("sq-del", E(T("Delete rows"))) + btn("sq-null", E(T("Set NULL"))) : '<span class="v220-muted">' + E(T("Read-only")) + "</span>") +
            btn("sq-csv", "CSV") + btn("sq-json", "JSON") + '<span style="flex:1"></span>' + btn("sq-prev", "◀") + '<span class="v220-muted">' + (R.total ? S.off + 1 : 0) + "–" + (S.off + R.rows.length) + " / " + R.total + "</span>" + btn("sq-next", "▶") + "</div>" +
            '<div class="sq-grid" id="sq-grid">' + grid(R.columns, R.rows, R.editable) + "</div>" + (R.editable ? '<div class="v220-muted" style="font-size:11px">' + E(T("Double-click a cell to edit it.")) + "</div>" : "");
        }
      } else if (S.tab === "schema") {
        if (!t) main = '<div class="sq-empty">' + E(T("No table selected.")) + "</div>";
        else main = (t.kind === "table" ? '<div class="v220-row v270-wrap">' + btn("sq-ren", E(T("Rename table"))) + btn("sq-addcol", "+ " + E(T("Column"))) + btn("sq-drop", E(T("Drop table"))) + "</div>" : '<div class="v220-row">' + btn("sq-dropv", E(T("Drop view"))) + "</div>") +
          '<div class="sq-grid" style="flex:0 1 auto"><table><thead><tr><th>' + E(T("Column")) + "</th><th>" + E(T("Type")) + "</th><th>PK</th><th>NOT NULL</th><th></th></tr></thead><tbody>" +
          t.columns.map((c, i) => '<tr><td data-no-i18n>' + E(c.name) + "</td><td data-no-i18n>" + E(c.col_type) + "</td><td>" + (c.pk ? "✓" : "") + "</td><td>" + (c.notnull ? "✓" : "") + "</td><td>" + (t.kind === "table" ? '<button class="v220-btn" data-op="rename_column" data-i="' + i + '">' + E(T("Rename")) + '</button> <button class="v220-btn" data-op="add_index" data-i="' + i + '">' + E(T("Index")) + '</button> <button class="v220-btn" data-op="drop_column" data-i="' + i + '">' + E(T("Delete")) + "</button>" : "") + "</td></tr>").join("") +
          '</tbody></table></div><pre class="v270-pre" data-no-i18n>' + E(t.sql) + "</pre>";
      } else {
        main = '<textarea id="sq-sql" class="v220-ta" rows="6" spellcheck="false" placeholder="SELECT * FROM …">' + E(S.sql) + '</textarea><div class="v220-row v270-wrap">' + btn("sq-run", "▶ " + E(T("Run Query")), "v220-btn-primary", "Ctrl+Enter") +
          '<select id="sq-hist" class="v220-inp" style="max-width:260px"><option value="">' + E(T("History")) + "</option>" + S.hist.map((h, i) => '<option value="' + i + '">' + E(h.slice(0, 60)) + "</option>").join("") + "</select>" +
          (S.res?.columns.length ? btn("sq-qcsv", "CSV") + btn("sq-qjson", "JSON") : "") + "</div>" +
          (S.err ? '<div class="v270-err">' + E(S.err) + "</div>" : "") +
          (S.res ? '<div class="v220-muted">' + E(TF("{r} rows · {c} changes · {ms} ms", { r: S.res.total_returned, c: S.res.changes, ms: S.res.duration_ms })) + (S.res.truncated ? " (" + E(T("truncated")) + ")" : "") + '</div><div class="sq-grid">' + (S.res.columns.length ? grid(S.res.columns, S.res.rows, false) : "") + "</div>" : "");
      }
      host.innerHTML = '<div class="sq-root"><div class="sq-bar">' + btn("sq-open", E(T("Open database…"))) + btn("sq-new", E(T("New database…"))) +
        '<strong data-no-i18n>' + (I.encrypted ? "🔒 " : "") + E(I.name) + '</strong><span class="v220-muted">' + api.humanBytes(I.file_size) + " · " + E(I.encoding) + '</span><span style="flex:1"></span>' +
        btn("sq-imp", E(T("Import CSV"))) + btn("sq-dump", E(T("SQL dump"))) + btn("sq-check", E(T("Check"))) + btn("sq-vac", E(T("Compact"))) + btn("sq-sec", "🔐 " + E(T("Security"))) + btn("sq-close", "✕", "", T("Close database")) + "</div>" +
        '<div class="sq-body"><div class="sq-side"><div class="v220-row"><span class="v220-lbl" style="flex:1">' + E(T("Tables")) + "</span>" + btn("sq-newt", "+", "", T("New table")) + "</div>" + (side(I.tables) || '<div class="v220-empty-sm">' + E(T("No tables")) + "</div>") +
        (I.views.length ? '<div class="v220-lbl" style="margin-top:10px">' + E(T("Views")) + "</div>" + side(I.views) : "") +
        (I.indexes.length ? '<div class="v220-lbl" style="margin-top:10px">' + E(T("Indexes")) + "</div>" + I.indexes.map((x, i) => '<div class="v220-list-item" data-no-i18n>' + E(x.name) + ' <button class="v220-btn" data-ix="' + i + '">✕</button></div>').join("") : "") +
        '</div><div class="sq-main"><div class="v270-tabs">' + [["data", "Data"], ["schema", "Structure"], ["sql", "SQL"]].map(([k, l]) => '<button class="v220-btn' + (S.tab === k ? " active" : "") + '" data-tab="' + k + '">' + E(T(l)) + "</button>").join("") + "</div>" + main + "</div></div></div>";

      on("sq-open", openDlg); on("sq-new", () => createDlg(false)); on("sq-imp", importCsv); on("sq-dump", () => exportAs("sql")); on("sq-sec", security);
      on("sq-check", async () => ctx.toast(T("Integrity check") + ": " + (await call("maintenance", { op: "check" })).result, "ok"));
      on("sq-vac", async () => { await call("maintenance", { op: "vacuum" }); await refresh(); draw(); ctx.toast(T("Done"), "ok"); });
      on("sq-close", () => { Object.assign(S, { info: null, key: null, table: null, rows: null, res: null }); ctx.renameViewTab?.(doc.id, T("SQLite Browser"), null); draw(); });
      on("sq-newt", newTable); on("sq-newt2", newTable);
      host.querySelectorAll("[data-tbl]").forEach(el => el.onclick = guard(() => selectTable(el.dataset.tbl)));
      host.querySelectorAll("[data-ix]").forEach(el => el.onclick = guard(async () => { const n = I.indexes[+el.dataset.ix].name; if (await confirmD(TF("Drop {name}?", { name: n }))) { await call("alter_table", { table: n, op: "drop_index" }); await refresh(); draw(); } }));
      host.querySelectorAll("[data-tab]").forEach(el => el.onclick = guard(async () => { S.tab = el.dataset.tab; if (S.tab === "sql" && !S.sql && S.table) S.sql = "SELECT * FROM " + Q(S.table) + " LIMIT 100;"; if (S.tab === "data") await loadRows(); draw(); }));
      on("sq-filter", async (e) => { S.filter = e.target.value; S.off = 0; await loadRows(); draw(); }, "onchange");
      on("sq-prev", async () => { S.off = Math.max(0, S.off - S.lim); await loadRows(); draw(); });
      on("sq-next", async () => { if (S.off + S.lim < S.rows.total) { S.off += S.lim; await loadRows(); draw(); } });
      on("sq-ins", insertRow); on("sq-csv", () => exportAs("csv")); on("sq-json", () => exportAs("json"));
      on("sq-del", async () => {
        if (!S.sel.size) { ctx.toast(T("Select rows first"), "warn"); return; }
        if (!await confirmD(TF("Delete {n} row(s)?", { n: S.sel.size }))) return;
        await call("delete_rows", { table: S.table, rowids: [...S.sel].map(i => S.rows.rowids[i]) }); await refresh(); await loadRows(); draw();
      });
      const g = host.querySelector("#sq-grid");
      if (g) {
        const R = S.rows;
        g.querySelectorAll("th[data-c]").forEach(th => th.onclick = guard(async () => { const c = R.columns[+th.dataset.c]; S.desc = S.sort === c ? !S.desc : false; S.sort = c; await loadRows(); draw(); }));
        if (R.editable) {
          const upd = () => g.querySelectorAll("tbody tr").forEach(tr => { const on_ = S.sel.has(+tr.dataset.r); tr.classList.toggle("sel", on_); tr.querySelector("[data-s]").checked = on_; });
          g.querySelectorAll("[data-s]").forEach(cb => cb.onchange = () => { cb.checked ? S.sel.add(+cb.dataset.s) : S.sel.delete(+cb.dataset.s); upd(); });
          g.querySelector("#sq-all").onchange = (e) => { S.sel = e.target.checked ? new Set(R.rows.map((_, i) => i)) : new Set(); upd(); };
          let focus = null;
          g.onclick = (e) => { const td = e.target.closest("td[data-ci]"); if (td) focus = [+td.parentNode.dataset.r, +td.dataset.ci]; };
          const save = async (ri, ci, value) => { await call("update_cell", { table: S.table, column: R.columns[ci], rowid: R.rowids[ri], value }); await loadRows(); draw(); };
          on("sq-null", async () => { if (!focus) { ctx.toast(T("Select a cell first"), "warn"); return; } await save(focus[0], focus[1], null); });
          g.ondblclick = (e) => {
            const td = e.target.closest("td[data-ci]"); if (!td || td.querySelector("input")) return;
            const ri = +td.parentNode.dataset.r, ci = +td.dataset.ci; const old = R.rows[ri][ci];
            if (typeof old === "string" && old.startsWith("<BLOB ")) return;
            td.innerHTML = '<input value="' + E(old ?? "") + '">'; const inp = td.firstChild; inp.focus(); inp.select();
            let fin = false;
            const commit = guard(async (ok) => { if (fin) return; fin = true; if (ok && inp.value !== (old ?? "")) await save(ri, ci, inp.value); else draw(); });
            inp.onkeydown = (k) => { k.stopPropagation(); if (k.key === "Enter") commit(true); if (k.key === "Escape") commit(false); };
            inp.onblur = () => commit(true);
          };
        }
      }
      const alter = async (op, extra = {}) => { await call("alter_table", { table: S.table, op, ...extra }); if (op === "rename") S.table = extra.new_name; await refresh(); await loadRows(); draw(); };
      on("sq-ren", async () => { const n = await ask(T("Rename table"), T("Table name"), S.table); if (n) await alter("rename", { new_name: n }); });
      on("sq-drop", async () => { if (await confirmD(TF("Drop {name}?", { name: S.table }))) await alter("drop"); });
      on("sq-dropv", async () => { if (await confirmD(TF("Drop {name}?", { name: S.table }))) await alter("drop_view"); });
      on("sq-addcol", async () => { const r = await dialog(T("Add column"), colRow(), T("Add"), (d) => { d.querySelector("[data-rm]").remove(); d.querySelector('[data-f="pk"]').parentNode.remove(); d.querySelector('[data-f="unique"]').parentNode.remove(); }); if (r) await alter("add_column", { column: readCol(r._el.querySelector(".sq-col")) }); });
      host.querySelectorAll("[data-op]").forEach(b => b.onclick = guard(async () => {
        const column = t.columns[+b.dataset.i].name; const op = b.dataset.op;
        if (op === "rename_column") { const n = await ask(T("Rename"), T("Column"), column); if (n) await alter(op, { column, new_name: n }); }
        else if (op === "drop_column") { if (await confirmD(TF("Drop {name}?", { name: column }))) await alter(op, { column }); }
        else await alter(op, { column });
      }));
      const run = async () => {
        S.err = ""; S.lastSql = S.sql;
        try { S.res = await call("exec", { sql: S.sql, limit: 1000 }); S.hist = [S.sql, ...S.hist.filter(h => h !== S.sql)].slice(0, 20); }
        catch (e) { S.res = null; S.err = String(e); }
        await refresh(); draw();
      };
      on("sq-sql", (e) => S.sql = e.target.value, "oninput");
      const ta = host.querySelector("#sq-sql"); if (ta) ta.onkeydown = (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); guard(run)(); } };
      on("sq-run", run);
      on("sq-hist", (e) => { if (e.target.value !== "") { S.sql = S.hist[+e.target.value]; draw(); } }, "onchange");
      on("sq-qcsv", () => exportAs("csv", true)); on("sq-qjson", () => exportAs("json", true));
    }
    draw();
    const off = api.onLanguageChanged?.(() => { if (!host.isConnected) { off?.(); return; } draw(); });
    if (doc.path) guard(() => openPath(doc.path))();
  }
});
const openEmpty = () => api.openPluginViewTab({ viewId: "sqlite-browser", name: T("SQLite Browser"), badge: "SQLITE" });
api.registerFileHandler(EXTS, async (path, group) => {
  api.openPluginViewTab({ viewId: "sqlite-browser", name: path.split(/[\\/]/).pop(), path, badge: "SQLITE", group });
  return true;
});
api.registerCommand("Plugin: SQLite Browser (.db / .sqlite)", openEmpty);
const SQLITE_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="8" cy="4" rx="5" ry="2"/><path d="M3 4v8c0 1.1 2.24 2 5 2s5-.9 5-2V4"/><path d="M3 8c0 1.1 2.24 2 5 2s5-.9 5-2"/></svg>';
api.registerMenuItem({ menu: "file.openSpecial", id: "open-sqlite", labelKey: "Open SQLite Database…", icon: "🗄", order: 30, onClick: async () => { const p = await api.pickFile(T("Open SQLite Database"), FILTER()); if (p) api.openPluginViewTab({ viewId: "sqlite-browser", name: p.split(/[\\/]/).pop(), path: p, badge: "SQLITE" }); } });
api.registerToolbarButton({ id: "sqlite-browser", titleKey: "SQLite Browser", iconSvg: SQLITE_ICON_SVG, order: 40, onClick: openEmpty });
