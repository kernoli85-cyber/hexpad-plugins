// HexPad Official Plugin: Hex Structure Templates (JS, Docked)
const T = (k) => api.t(k);
const TF = (k, v) => api.tf(k, v);
const E = (s) => api.esc(s);

const TYPES = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4, i32: 4, u64: 8, i64: 8, f32: 4, f64: 8, hex8: 1, hex16: 2, hex32: 4, hex64: 8, ascii: 0, bytes: 0, cstr: 0 };
const COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#06b6d4", "#ef4444", "#84cc16"];

const BUILTINS = [
  { id: "png", name: "PNG", magic: "89 50 4E 47 0D 0A 1A 0A", endian: "be", body: "Signature bytes[8]\nIHDR_Length u32\nChunk_Type ascii[4]\nWidth u32\nHeight u32\nBit_Depth u8\nColor_Type u8\nCompression u8\nFilter u8\nInterlace u8\nCRC hex32" },
  { id: "zip", name: "ZIP", magic: "50 4B 03 04", endian: "le", body: "Signature hex32\nVersion u16\nFlags hex16\nMethod u16\nMod_Time hex16\nMod_Date hex16\nCRC32 hex32\nCompressed_Size u32\nUncompressed_Size u32\nName_Length u16\nExtra_Length u16\nFile_Name ascii[Name_Length]" },
  { id: "pe", name: "PE / EXE", magic: "4D 5A", endian: "le", body: "DOS_Magic ascii[2]\ne_lfanew hex32 @0x3C\nPE_Signature ascii[4] @e_lfanew\nMachine hex16\nSections u16\nTimestamp u32\nSymbol_Table u32\nSymbol_Count u32\nOptional_Header_Size u16\nCharacteristics hex16\nOptional_Magic hex16" },
  { id: "elf", name: "ELF", magic: "7F 45 4C 46", endian: "le", body: "Magic hex32\nClass u8\nData u8\nVersion u8\nOS_ABI u8\nABI_Version u8\nPadding bytes[7]\nType u16\nMachine u16\nELF_Version u32\nEntry hex64\nProgram_Header_Offset u64\nSection_Header_Offset u64" },
  { id: "bmp", name: "BMP", magic: "42 4D", endian: "le", body: "Signature ascii[2]\nFile_Size u32\nReserved u32\nPixel_Offset u32\nDIB_Size u32\nWidth i32\nHeight i32\nPlanes u16\nBits_Per_Pixel u16\nCompression u32\nImage_Size u32" },
  { id: "wav", name: "WAV", magic: "52 49 46 46 ?? ?? ?? ?? 57 41 56 45", endian: "le", body: "RIFF ascii[4]\nChunk_Size u32\nFormat ascii[4]\nFmt_ID ascii[4]\nFmt_Size u32\nAudio_Format u16\nChannels u16\nSample_Rate u32\nByte_Rate u32\nBlock_Align u16\nBits_Per_Sample u16" },
  { id: "jpeg", name: "JPEG", magic: "FF D8 FF", endian: "be", body: "SOI hex16\nMarker hex16\nSegment_Length u16\nIdentifier ascii[5]\nVersion_Major u8\nVersion_Minor u8\nUnits u8\nX_Density u16\nY_Density u16" },
  { id: "gif", name: "GIF", magic: "47 49 46 38", endian: "le", body: "Signature ascii[3]\nVersion ascii[3]\nWidth u16\nHeight u16\nPacked hex8\nBackground u8\nAspect u8" },
  { id: "pdf", name: "PDF Header", magic: "25 50 44 46 2D", endian: "be", body: "Magic ascii[5]\nVersion ascii[3]\nEOL hex8" },
  { id: "sqlite", name: "SQLite Header", magic: "53 51 4C 69 74 65 20 66 6F 72 6D 61 74 20 33 00", endian: "be", body: "Header ascii[16]\nPage_Size u16\nWrite_Version u8\nRead_Version u8\nReserved u8\nMax_Payload u8\nMin_Payload u8\nLeaf_Payload u8\nChange_Counter u32\nPage_Count u32\nFreelist_Trunk u32\nFreelist_Pages u32\nSchema_Cookie u32\nSchema_Format u32\nCache_Size u32\nLargest_Root u32\nText_Encoding u32\nUser_Version u32\nSQLite_Version u32 @0x60" },
  { id: "gzip", name: "GZIP", magic: "1F 8B", endian: "le", body: "Magic hex16\nMethod u8\nFlags hex8\nMod_Time u32\nExtra_Flags u8\nOS u8" },
  { id: "7z", name: "7-Zip", magic: "37 7A BC AF 27 1C", endian: "le", body: "Signature bytes[6]\nMajor u8\nMinor u8\nStart_CRC hex32\nNext_Header_Offset u64\nNext_Header_Size u64\nNext_Header_CRC hex32" },
  { id: "webp", name: "WebP", magic: "52 49 46 46 ?? ?? ?? ?? 57 45 42 50", endian: "le", body: "RIFF ascii[4]\nSize u32\nWEBP ascii[4]\nChunk ascii[4]\nChunk_Size u32" },
  { id: "mp4", name: "MP4 / ISO BMFF", magic: "?? ?? ?? ?? 66 74 79 70", endian: "be", body: "Box_Size u32\nBox_Type ascii[4]\nMajor_Brand ascii[4]\nMinor_Version u32\nCompatible_Brand ascii[4]" },
  { id: "class", name: "Java Class", magic: "CA FE BA BE", endian: "be", body: "Magic hex32\nMinor u16\nMajor u16\nConstant_Pool_Count u16" },
  { id: "wasm", name: "WebAssembly", magic: "00 61 73 6D", endian: "le", body: "Magic hex32\nVersion u32" },
  { id: "ico", name: "ICO", magic: "00 00 01 00", endian: "le", body: "Reserved u16\nType u16\nCount u16\nWidth u8\nHeight u8\nColors u8\nReserved2 u8\nPlanes u16\nBit_Count u16\nImage_Size u32\nImage_Offset u32" },
  { id: "tiff", name: "TIFF (LE)", magic: "49 49 2A 00", endian: "le", body: "Byte_Order ascii[2]\nMagic u16\nIFD_Offset u32\nEntry_Count u16 @IFD_Offset" },
];

function parseMagic(m) {
  return String(m || "").trim().split(/\s+/).filter(Boolean).map(x => x === "??" || x === "?" ? -1 : parseInt(x, 16));
}
function matchMagic(tpl, bytes) {
  const m = parseMagic(tpl.magic);
  if (!m.length || bytes.length < m.length) return false;
  return m.every((b, i) => b < 0 || bytes[i] === b);
}
function compile(tpl) {
  const fields = [];
  String(tpl.body || "").split(/\r?\n/).forEach((raw, i) => {
    const l = raw.replace(/(#|\/\/).*$/, "").trim();
    if (!l) return;
    const m = /^([A-Za-z_][\w]*)\s+([a-z0-9]+)(?:\[([^\]]+)\])?(?:\s*@\s*(\S+))?$/.exec(l);
    if (!m) throw new Error(TF("Line {n}: expected 'name type[count] @offset'", { n: i + 1 }));
    const [, name, type, count, off] = m;
    if (!(type in TYPES)) throw new Error(TF("Line {n}: unknown type {type}", { n: i + 1, type }));
    if ((type === "ascii" || type === "bytes") && !count) throw new Error(TF("Line {n}: {type} needs a length", { n: i + 1, type }));
    fields.push({ name, type, count, off });
  });
  if (!fields.length) throw new Error(T("Template has no fields."));
  return fields;
}
function evalExpr(expr, vals) {
  let total = 0;
  const parts = String(expr).replace(/\s+/g, "").match(/[+-]?[^+-]+/g) || [];
  for (const p of parts) {
    const sign = p[0] === "-" ? -1 : 1;
    const tok = p.replace(/^[+-]/, "");
    let v;
    if (/^0x[0-9a-f]+$/i.test(tok)) v = parseInt(tok, 16);
    else if (/^\d+$/.test(tok)) v = parseInt(tok, 10);
    else if (tok in vals) v = Number(vals[tok]);
    else throw new Error(TF("Unknown reference: {ref}", { ref: tok }));
    total += sign * v;
  }
  return total;
}
const hex = (arr) => Array.from(arr, b => b.toString(16).padStart(2, "0").toUpperCase()).join(" ");
function applyTemplate(tpl, bytes, base = 0) {
  const fields = compile(tpl);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const le = tpl.endian !== "be";
  const vals = {}; const out = [];
  let pos = base;
  fields.forEach((f, idx) => {
    if (f.off) pos = base + evalExpr(f.off, vals);
    const unit = TYPES[f.type];
    let len;
    if (f.type === "cstr") { let e = pos; while (e < bytes.length && bytes[e] !== 0) e++; len = e - pos + 1; }
    else if (unit === 0) len = Math.max(0, evalExpr(f.count, vals));
    else len = unit * (f.count ? Math.max(1, evalExpr(f.count, vals)) : 1);
    const row = { name: f.name, type: f.type, offset: pos, length: len, color: COLORS[idx % COLORS.length] };
    if (pos < 0 || pos + len > bytes.length) { row.value = T("(out of range)"); row.missing = true; out.push(row); pos += len; return; }
    if (f.type === "ascii" || f.type === "cstr") {
      const sl = bytes.slice(pos, pos + (f.type === "cstr" ? len - 1 : len));
      row.value = Array.from(sl, b => b >= 32 && b < 127 ? String.fromCharCode(b) : b === 0 ? "\\0" : ".").join("");
    } else if (f.type === "bytes") {
      row.value = hex(bytes.slice(pos, pos + Math.min(len, 32))) + (len > 32 ? " …" : "");
    } else {
      const n = len / unit; const nums = [];
      for (let k = 0; k < Math.min(n, 16); k++) {
        const o = pos + k * unit;
        const t = f.type.replace("hex", "u");
        const v = t === "u8" ? dv.getUint8(o) : t === "i8" ? dv.getInt8(o) : t === "u16" ? dv.getUint16(o, le) : t === "i16" ? dv.getInt16(o, le)
          : t === "u32" ? dv.getUint32(o, le) : t === "i32" ? dv.getInt32(o, le) : t === "u64" ? dv.getBigUint64(o, le) : t === "i64" ? dv.getBigInt64(o, le)
          : t === "f32" ? dv.getFloat32(o, le) : dv.getFloat64(o, le);
        if (k === 0) vals[f.name] = v;
        nums.push(f.type.startsWith("hex") ? "0x" + v.toString(16).toUpperCase().padStart(unit * 2, "0") : String(v));
      }
      row.value = nums.join(", ") + (n > 16 ? " …" : "");
    }
    out.push(row);
    pos += len;
  });
  return out;
}

const st = { sel: "auto", base: "0", user: [], loaded: false, edit: null, tab: "inspect" };
const all = () => [...st.user.map(u => ({ ...u, user: true })), ...BUILTINS];
const saveUser = () => api.storage.set("templates", st.user).catch(e => api.toast(String(e), "error"));
const uid = () => "user-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function normalize(t) {
  if (!t || typeof t.name !== "string" || typeof t.body !== "string") throw new Error(T("Invalid template file."));
  const n = { id: uid(), name: t.name.slice(0, 80), magic: String(t.magic || ""), endian: t.endian === "be" ? "be" : "le", body: t.body };
  compile(n);
  return n;
}

api.registerDockPanel({
  id: "hex-templates", title: "Hex Templates", icon: "🧬", side: "right", defaultSize: 380,
  render(host, ctx) {
    const self = this;
    const rerender = () => self.render(host, ctx);
    if (!st.loaded) {
      st.loaded = true;
      api.storage.get("templates", []).then(u => { if (Array.isArray(u) && u.length) { st.user = u; if (host.isConnected) rerender(); } });
    }
    const tabs = '<div class="v270-tabs"><button class="v220-btn' + (st.tab === "inspect" ? " active" : "") + '" data-tab="inspect">' + E(T("Inspect")) + '</button>' +
      '<button class="v220-btn' + (st.tab === "manage" ? " active" : "") + '" data-tab="manage">' + E(T("Template Manager")) + "</button></div>";
    const list = all();
    if (st.tab === "inspect") {
      const bytes = ctx.getHexBytes(65536);
      const tpl = st.sel === "auto" ? list.find(t => matchMagic(t, bytes)) : list.find(t => t.id === st.sel);
      let rows = [], err = "";
      if (tpl) { try { rows = applyTemplate(tpl, bytes, evalExpr(st.base || "0", {})); } catch (e) { err = e.message; } }
      host.innerHTML = '<div class="v220-dock-form">' + tabs +
        '<div class="v220-row"><select id="ht-sel" class="v220-inp"><option value="auto">' + E(T("Auto-detect")) + "</option>" +
        list.map(t => '<option value="' + E(t.id) + '"' + (t.id === st.sel ? " selected" : "") + ">" + (t.user ? "★ " : "") + E(t.name) + "</option>").join("") + "</select>" +
        '<input id="ht-base" class="v220-inp v220-inp-sm" title="' + E(T("Base offset")) + '" value="' + E(st.base) + '"></div>' +
        '<div class="v220-row" style="justify-content:space-between"><strong>' + E(tpl ? tpl.name : T("No matching template")) + '</strong><span class="v220-muted">' + api.humanBytes(bytes.length) + "</span></div>" +
        (err ? '<div class="v270-err">' + E(err) + "</div>" : "") +
        '<div class="v220-list" data-no-i18n>' + (rows.length ? rows.map(f => '<div class="v220-list-item" data-off="' + f.offset + '" data-len="' + f.length + '" style="border-left:3px solid ' + f.color + '"><div><strong>' + E(f.name) + '</strong> <span class="v220-muted">' + f.type + " @0x" + f.offset.toString(16).toUpperCase() + " (" + f.length + "B)</span></div><code>" + E(f.value) + "</code></div>").join("")
          : '<div class="v220-empty-sm">' + E(T("Choose a template or create your own in the Template Manager.")) + "<br><code>" + hex(bytes.slice(0, 16)) + "</code></div>") + "</div>" +
        (rows.length ? '<button class="v220-btn" id="ht-report">' + E(T("Export report")) + "</button>" : "") + "</div>";
      host.querySelector("#ht-sel").onchange = e => { st.sel = e.target.value; rerender(); };
      host.querySelector("#ht-base").onchange = e => { st.base = e.target.value; rerender(); };
      host.querySelectorAll("[data-off]").forEach(el => el.onclick = () => ctx.selectHexRange(Number(el.dataset.off), Number(el.dataset.len)));
      host.querySelector("#ht-report")?.addEventListener("click", () => ctx.openNewTab("hex-report.json", JSON.stringify({ template: tpl.name, fields: rows.map(({ name, type, offset, length, value }) => ({ name, type, offset, length, value })) }, null, 2)));
    } else if (st.edit) {
      const d = st.edit;
      host.innerHTML = '<div class="v220-dock-form">' + tabs +
        '<label class="v220-lbl">' + E(T("Name")) + '</label><input id="ht-name" class="v220-inp" value="' + E(d.name) + '">' +
        '<div class="v220-row"><input id="ht-magic" class="v220-inp" placeholder="' + E(T("Magic bytes (e.g. 89 50 4E 47)")) + '" value="' + E(d.magic) + '">' +
        '<select id="ht-endian" class="v220-inp v220-inp-sm"><option value="le"' + (d.endian !== "be" ? " selected" : "") + '>LE</option><option value="be"' + (d.endian === "be" ? " selected" : "") + ">BE</option></select></div>" +
        '<label class="v220-lbl">' + E(T("Fields")) + '</label><textarea id="ht-body" class="v220-ta" rows="10" spellcheck="false">' + E(d.body) + "</textarea>" +
        '<div class="v220-muted" style="font-size:11px"><code>name type[count] @offset</code><br>' + Object.keys(TYPES).join(" ") + "</div>" +
        '<div id="ht-err" class="v270-err"></div>' +
        '<div class="v220-row"><button class="v220-btn v220-btn-primary" id="ht-save">' + E(T("Save")) + '</button><button class="v220-btn" id="ht-cancel">' + E(T("Cancel")) + "</button></div></div>";
      const bind = (id, k) => host.querySelector(id).addEventListener("input", e => d[k] = e.target.value);
      bind("#ht-name", "name"); bind("#ht-magic", "magic"); bind("#ht-body", "body");
      host.querySelector("#ht-endian").onchange = e => d.endian = e.target.value;
      host.querySelector("#ht-cancel").onclick = () => { st.edit = null; rerender(); };
      host.querySelector("#ht-save").onclick = () => {
        try {
          if (!d.name.trim()) throw new Error(T("Please enter a name."));
          compile(d);
          const clean = { id: d.id, name: d.name.trim(), magic: d.magic.trim(), endian: d.endian, body: d.body };
          const i = st.user.findIndex(u => u.id === d.id);
          if (i >= 0) st.user[i] = clean; else st.user.unshift(clean);
          saveUser(); st.edit = null; st.sel = clean.id; st.tab = "inspect"; rerender();
          ctx.toast(T("Template saved"), "ok");
        } catch (e) { host.querySelector("#ht-err").textContent = e.message; }
      };
    } else {
      const item = (t) => '<div class="v220-list-item" style="cursor:default"><div class="v220-row" style="justify-content:space-between"><span><strong>' + E(t.name) + '</strong> <span class="v220-muted">' + t.endian.toUpperCase() + " · " + t.body.split("\n").filter(Boolean).length + "</span></span>" +
        '<span class="v220-row" style="gap:3px">' +
        (t.user ? '<button class="v220-btn" data-act="edit" data-id="' + E(t.id) + '" title="' + E(T("Edit")) + '">✎</button>' : "") +
        '<button class="v220-btn" data-act="dup" data-id="' + E(t.id) + '" title="' + E(T("Duplicate")) + '">⧉</button>' +
        '<button class="v220-btn" data-act="exp" data-id="' + E(t.id) + '" title="' + E(T("Export")) + '">⇪</button>' +
        (t.user ? '<button class="v220-btn" data-act="del" data-id="' + E(t.id) + '" title="' + E(T("Delete")) + '">✕</button>' : "") +
        "</span></div></div>";
      host.innerHTML = '<div class="v220-dock-form">' + tabs +
        '<div class="v220-row"><button class="v220-btn v220-btn-primary" id="ht-new">+ ' + E(T("New template")) + '</button>' +
        '<button class="v220-btn" id="ht-imp">' + E(T("Import…")) + '</button><button class="v220-btn" id="ht-expall"' + (st.user.length ? "" : " disabled") + ">" + E(T("Export all…")) + "</button></div>" +
        '<label class="v220-lbl">' + E(T("My templates")) + " (" + st.user.length + ")</label>" +
        '<div class="v220-list v270-list-fit">' + (st.user.length ? list.filter(t => t.user).map(item).join("") : '<div class="v220-empty-sm">' + E(T("No custom templates yet.")) + "</div>") + "</div>" +
        '<label class="v220-lbl">' + E(T("Built-in templates")) + " (" + BUILTINS.length + ")</label>" +
        '<div class="v220-list">' + BUILTINS.map(item).join("") + "</div></div>";
      const exportList = (arr, name) => api.exportText(T("Export"), name, JSON.stringify({ hexpadTemplates: 1, templates: arr.map(({ name, magic, endian, body }) => ({ name, magic, endian, body })) }, null, 2), [["JSON", ["json"]]]);
      host.querySelector("#ht-new").onclick = () => { st.edit = { id: uid(), name: T("My template"), magic: "", endian: "le", body: "Magic hex32\nVersion u16\nFlags hex16\nLength u32" }; rerender(); };
      host.querySelector("#ht-expall").onclick = () => exportList(st.user, "hex-templates.json");
      host.querySelector("#ht-imp").onclick = async () => {
        const f = await api.importText(T("Import…"), [["JSON", ["json"]]]);
        if (!f) return;
        try {
          const j = JSON.parse(f.text);
          const arr = (Array.isArray(j) ? j : j.templates || [j]).map(normalize);
          st.user.unshift(...arr); saveUser(); rerender();
          ctx.toast(TF("Imported {n} template(s)", { n: arr.length }), "ok");
        } catch (e) { ctx.toast(e.message, "error"); }
      };
      host.querySelectorAll("[data-act]").forEach(b => b.onclick = () => {
        const t = list.find(x => x.id === b.dataset.id); if (!t) return;
        const a = b.dataset.act;
        if (a === "edit") { st.edit = { ...t }; rerender(); }
        if (a === "dup") { st.edit = { id: uid(), name: t.name + " (" + T("copy") + ")", magic: t.magic, endian: t.endian, body: t.body }; rerender(); }
        if (a === "exp") exportList([t], t.name.replace(/[^\w-]+/g, "_") + ".json");
        if (a === "del" && !b.dataset.armed) { b.dataset.armed = "1"; b.textContent = T("Confirm"); b.title = TF("Delete template \"{name}\"?", { name: t.name }); return; }
        if (a === "del") {
          st.user = st.user.filter(u => u.id !== t.id); if (st.sel === t.id) st.sel = "auto"; saveUser(); rerender();
        }
      });
    }
    host.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { st.tab = b.dataset.tab; rerender(); });
  }
});
api.registerContextMenu({ id: "ctx-hex-templates", label: "Inspect Header with Hex Templates", target: "editor", action: () => api.openDockPanel("hex-templates", "right") });
api.registerCommand("Plugin: Hex Structure Templates", () => api.openDockPanel("hex-templates", "right"));
const HEXTPL_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><polygon points="8,1.8 13.5,5 13.5,11 8,14.2 2.5,11 2.5,5"/><path d="M8 1.8v12.4M2.5 5l11 6M13.5 5l-11 6" opacity="0.55"/></svg>';
api.registerToolbarButton({ id: "hex-templates", titleKey: "Hex Structure Templates", iconSvg: HEXTPL_ICON_SVG, order: 95, onClick: () => api.openDockPanel("hex-templates", "right") });
