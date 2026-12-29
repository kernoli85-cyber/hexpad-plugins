// HexPad Official Plugin: Office Studio v2.6.2 (Word WYSIWYG .docx + Full Excel Formula Grid .xlsx)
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
    .ox-cell-ref { min-width:68px; text-align:center; font-family:monospace; font-weight:600; padding:3px 6px; border-radius:4px; background:var(--bg); border:1px solid var(--border); font-size:12px; }
    .ox-fx-inp { flex:1; font-family:monospace; font-size:12.5px; padding:4px 8px; border-radius:4px; border:1px solid var(--border); background:var(--bg); color:var(--text); }
    .ox-stats { font-size:11.5px; color:var(--muted); white-space:nowrap; padding:0 6px; font-family:monospace; }
    .ox-grid-scroll { flex:1 1 0; min-height:0; min-width:0; overflow:auto; outline:none; position:relative; }
    .ox-grid { border-collapse:collapse; table-layout:fixed; width:max-content; min-width:100%; font-size:12.5px; user-select:none; -webkit-user-select:none; }
    .ox-grid th { position:sticky; top:0; z-index:2; background:var(--chrome); color:var(--muted); border:1px solid var(--border); padding:4px 8px; font-weight:600; user-select:none; cursor:pointer; }
    .ox-grid th:hover { background:color-mix(in srgb, var(--accent) 12%, var(--chrome)); color:var(--text); }
    .ox-grid th.hdr-sel { background:color-mix(in srgb, var(--accent) 26%, var(--chrome)); color:var(--text); }
    .ox-grid th.ox-rn { left:0; z-index:3; width:44px; min-width:44px; text-align:center; }
    .ox-grid th.ox-corner { top:0; left:0; z-index:4; width:44px; min-width:44px; text-align:center; cursor:pointer; }
    .ox-grid td { border:1px solid var(--border); padding:4px 8px; min-width:96px; height:26px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; outline:none; cursor:cell; position:relative; box-sizing:border-box; }
    .ox-grid td.num { text-align:right; font-variant-numeric:tabular-nums; }
    .ox-grid td.err { color:#ef4444; font-weight:600; }
    .ox-grid td.in-sel { background:color-mix(in srgb, var(--accent) 16%, var(--bg)); }
    .ox-grid td.sel-top { border-top:2px solid var(--accent); }
    .ox-grid td.sel-bottom { border-bottom:2px solid var(--accent); }
    .ox-grid td.sel-left { border-left:2px solid var(--accent); }
    .ox-grid td.sel-right { border-right:2px solid var(--accent); }
    .ox-grid td.active { box-shadow:inset 0 0 0 2px var(--accent); background:color-mix(in srgb, var(--accent) 10%, var(--bg)); }
    .ox-grid td.editing { padding:0; overflow:visible; z-index:5; }
    .ox-cell-editor { width:100%; height:100%; min-height:24px; border:none; outline:2px solid var(--accent); background:var(--bg); color:var(--text); font:inherit; padding:3px 7px; box-sizing:border-box; user-select:text; -webkit-user-select:text; }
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
    .od-paper ul, .od-paper ol { padding-left:26px; margin:6px 0; }
    .od-paper p { margin:6px 0; }
  `;
  document.head.appendChild(st);
})();

function colLetters(idx) {
  let s = "", n = idx + 1;
  while (n > 0) { const rem = (n - 1) % 26; s = String.fromCharCode(65 + rem) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
function colIndex(letters) {
  let idx = 0;
  for (const ch of letters.toUpperCase()) idx = idx * 26 + (ch.charCodeAt(0) - 64);
  return idx - 1;
}
function parseColOnly(ref) {
  const m = /^\$?([A-Za-z]+)$/.exec(String(ref || "").trim());
  if (!m) return null;
  const c = colIndex(m[1]);
  return c >= 0 ? c : null;
}
function parseRowOnly(tok) {
  if (!tok) return null;
  if (tok.type === "num" && Number.isInteger(tok.val) && tok.val >= 1) return tok.val - 1;
  if (tok.type === "ident") {
    const m = /^\$?(\d+)$/.exec(String(tok.val || "").trim());
    if (m) { const r = parseInt(m[1], 10) - 1; return r >= 0 ? r : null; }
  }
  return null;
}
function resolveColRange(sheetObj, c1, c2) {
  const maxR = Math.max(0, (sheetObj && sheetObj.rows ? sheetObj.rows.length : 1) - 1);
  return { r1: 0, c1: Math.min(c1, c2), r2: maxR, c2: Math.max(c1, c2) };
}
function resolveRowRange(sheetObj, r1, r2) {
  let maxC = 0;
  if (sheetObj && sheetObj.rows) {
    for (const row of sheetObj.rows) if (row && row.length > maxC) maxC = row.length;
  }
  return { r1: Math.min(r1, r2), c1: 0, r2: Math.max(r1, r2), c2: Math.max(0, maxC - 1) };
}
function parseCellRef(ref) {
  const m = /^\$?([A-Za-z]+)\$?(\d+)$/.exec(ref.trim());
  if (!m) return null;
  const r = parseInt(m[2], 10) - 1;
  const c = colIndex(m[1]);
  return r >= 0 && c >= 0 ? { r, c } : null;
}

/* ---------- v2.6.2 Full Recursive-Descent Excel Formula Engine (EN + DE, Multi-Sheet) ---------- */

class FormulaError extends Error {
  constructor(code) { super(code); this.code = code; }
}

function isFormulaErrorVal(v) {
  return typeof v === "string" && /^#(DIV\/0!|VALUE!|NAME\?|REF!|CYCLE!|N\/A|NUM!)$/.test(v);
}

function toNum(v) {
  if (isFormulaErrorVal(v)) throw new FormulaError(v);
  if (typeof v === "number") return Number.isFinite(v) ? v : (() => { throw new FormulaError("#NUM!"); })();
  if (typeof v === "boolean") return v ? 1 : 0;
  const s = String(v ?? "").trim();
  if (s === "") return 0;
  const n = Number(s);
  if (Number.isFinite(n)) return n;
  throw new FormulaError("#VALUE!");
}

function toBool(v) {
  if (isFormulaErrorVal(v)) throw new FormulaError(v);
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  const s = String(v ?? "").trim().toUpperCase();
  if (s === "TRUE" || s === "WAHR") return true;
  if (s === "FALSE" || s === "FALSCH" || s === "") return false;
  const n = Number(s);
  if (Number.isFinite(n)) return n !== 0;
  throw new FormulaError("#VALUE!");
}

function formatFormulaVal(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "#NUM!";
    const rounded = Math.round(v * 1e10) / 1e10;
    return String(Object.is(rounded, -0) ? 0 : rounded);
  }
  return String(v);
}

function tokenizeFormula(src) {
  const tokens = [];
  let i = 0;
  const len = src.length;
  while (i < len) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    // String literal "..."
    if (ch === '"') {
      i++;
      let s = "";
      while (i < len) {
        if (src[i] === '"') {
          if (src[i + 1] === '"') { s += '"'; i += 2; continue; }
          i++;
          break;
        }
        s += src[i++];
      }
      tokens.push({ type: "str", val: s });
      continue;
    }
    // Quoted sheet name 'My Sheet'!A1
    if (ch === "'") {
      i++;
      let s = "";
      while (i < len) {
        if (src[i] === "'") {
          if (src[i + 1] === "'") { s += "'"; i += 2; continue; }
          i++;
          break;
        }
        s += src[i++];
      }
      tokens.push({ type: "qident", val: s });
      continue;
    }
    // Number literal
    if (/[0-9]/.test(ch) || (ch === "." && i + 1 < len && /[0-9]/.test(src[i + 1]))) {
      let start = i;
      while (i < len && /[0-9.]/.test(src[i])) i++;
      if (i < len && (src[i] === "e" || src[i] === "E")) {
        let j = i + 1;
        if (j < len && (src[j] === "+" || src[j] === "-")) j++;
        if (j < len && /[0-9]/.test(src[j])) {
          i = j;
          while (i < len && /[0-9]/.test(src[i])) i++;
        }
      }
      const n = Number(src.slice(start, i));
      tokens.push({ type: "num", val: n });
      continue;
    }
    // Multi-char operators
    const two = src.slice(i, i + 2);
    if (two === "<>" || two === "!=" || two === "<=" || two === ">=") {
      tokens.push({ type: "op", val: two });
      i += 2;
      continue;
    }
    if ("+-*/^=<>()!,;:&".includes(ch)) {
      tokens.push({ type: ch === "(" || ch === ")" || ch === "," || ch === ";" || ch === ":" || ch === "!" ? ch : "op", val: ch });
      i++;
      continue;
    }
    // Identifier / Cell ref (supports German umlauts & $ absolute markers)
    if (/[A-Za-z_\$ÄÖÜäöüß]/.test(ch)) {
      let start = i;
      while (i < len && /[A-Za-z0-9_\.\$ÄÖÜäöüß]/.test(src[i])) i++;
      tokens.push({ type: "ident", val: src.slice(start, i) });
      continue;
    }
    throw new FormulaError("#VALUE!");
  }
  tokens.push({ type: "eof", val: "" });
  return tokens;
}

function findSheetByName(wb, name) {
  if (!wb || !Array.isArray(wb.sheets)) return null;
  const low = String(name).trim().toLowerCase();
  return wb.sheets.find(s => String(s.name || "").trim().toLowerCase() === low) || null;
}

function evalCellRaw(wb, sheet, r, c, visiting) {
  if (!sheet || r < 0 || c < 0) return "";
  const raw = String((sheet.rows[r] && sheet.rows[r][c]) ?? "");
  if (!raw.startsWith("=")) {
    const trimmed = raw.trim();
    if (trimmed === "") return "";
    if (/^(TRUE|WAHR)$/i.test(trimmed)) return true;
    if (/^(FALSE|FALSCH)$/i.test(trimmed)) return false;
    const n = Number(trimmed);
    if (Number.isFinite(n) && trimmed !== "") return n;
    return raw;
  }
  const key = (sheet.name || "") + "!" + r + ":" + c;
  if (visiting.has(key)) return "#CYCLE!";
  visiting.add(key);
  try {
    return evalFormulaExpr(wb, sheet, raw.slice(1).trim(), visiting);
  } catch (e) {
    if (e instanceof FormulaError) return e.code;
    return "#VALUE!";
  } finally {
    visiting.delete(key);
  }
}

function evalSheetCell(wb, sheet, r, c, visiting = new Set()) {
  return formatFormulaVal(evalCellRaw(wb, sheet, r, c, visiting));
}

function matchCriteria(cellVal, critVal) {
  const critStr = String(critVal ?? "").trim();
  const m = /^(<=|>=|<>|!=|<|>|=)(.*)$/.exec(critStr);
  if (m) {
    const op = m[1];
    const rhsRaw = m[2].trim();
    const rhsNum = Number(rhsRaw);
    const lhsNum = typeof cellVal === "number" ? cellVal : (String(cellVal).trim() !== "" ? Number(cellVal) : NaN);
    if (Number.isFinite(rhsNum) && Number.isFinite(lhsNum)) {
      if (op === "<") return lhsNum < rhsNum;
      if (op === "<=") return lhsNum <= rhsNum;
      if (op === ">") return lhsNum > rhsNum;
      if (op === ">=") return lhsNum >= rhsNum;
      if (op === "=") return lhsNum === rhsNum;
      return lhsNum !== rhsNum;
    }
    const ls = String(cellVal ?? "").toLowerCase();
    const rs = rhsRaw.toLowerCase();
    if (op === "=") return ls === rs;
    if (op === "<>" || op === "!=") return ls !== rs;
    if (op === "<") return ls < rs;
    if (op === "<=") return ls <= rs;
    if (op === ">") return ls > rs;
    return ls >= rs;
  }
  if (typeof critVal === "number") {
    const ln = typeof cellVal === "number" ? cellVal : (String(cellVal).trim() !== "" ? Number(cellVal) : NaN);
    return Number.isFinite(ln) && ln === critVal;
  }
  return String(cellVal ?? "").trim().toLowerCase() === critStr.toLowerCase();
}

function evalFormulaExpr(wb, activeSheet, expr, visiting) {
  if (!expr) return "";
  const tokens = tokenizeFormula(expr);
  let pos = 0;
  const peek = (off = 0) => tokens[Math.min(pos + off, tokens.length - 1)];
  const next = () => tokens[pos++];

  function resolveRangeMatrix(sheetObj, r1, c1, r2, c2) {
    const sr = Math.min(r1, r2), er = Math.max(r1, r2);
    const sc = Math.min(c1, c2), ec = Math.max(c1, c2);
    const matrix = [];
    for (let r = sr; r <= er; r++) {
      const row = [];
      for (let c = sc; c <= ec; c++) {
        row.push(evalCellRaw(wb, sheetObj, r, c, visiting));
      }
      matrix.push(row);
    }
    return { __range: true, matrix, flat: matrix.flat(), sheet: sheetObj, sr, er, sc, ec };
  }

  function flattenArgs(args) {
    const out = [];
    for (const a of args) {
      if (a && typeof a === "object" && a.__range) out.push(...a.flat);
      else out.push(a);
    }
    return out;
  }

  function collectNums(args) {
    const nums = [];
    for (const v of flattenArgs(args)) {
      if (isFormulaErrorVal(v)) throw new FormulaError(v);
      if (typeof v === "number" && Number.isFinite(v)) nums.push(v);
      else if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v.trim()))) nums.push(Number(v.trim()));
    }
    return nums;
  }

  function unwrapScalar(v) {
    if (v && typeof v === "object" && v.__range) return v.flat.length ? v.flat[0] : "";
    if (isFormulaErrorVal(v)) throw new FormulaError(v);
    return v;
  }

  function callFunc(rawName, rawArgs) {
    const fn = rawName.toUpperCase();
    // Normalize German function aliases to canonical EN names
    const ALIAS = {
      SUMME: "SUM",
      AVG: "AVERAGE",
      MITTELWERT: "AVERAGE",
      ANZAHL: "COUNT",
      ANZAHL2: "COUNTA",
      WENN: "IF",
      RUNDEN: "ROUND",
      WURZEL: "SQRT",
      POTENZ: "POWER",
      PRODUKT: "PRODUCT",
      CONCATENATE: "CONCAT",
      VERKETTEN: "CONCAT",
      "LÄNGE": "LEN",
      LAENGE: "LEN",
      GROSS: "UPPER",
      KLEIN: "LOWER",
      "GLÄTTEN": "TRIM",
      GLAETTEN: "TRIM",
      SUMMEWENN: "SUMIF",
      "ZÄHLENWENN": "COUNTIF",
      ZAEHLENWENN: "COUNTIF",
      SVERWEIS: "VLOOKUP",
      HEUTE: "TODAY",
      UND: "AND",
      ODER: "OR",
      NICHT: "NOT",
    };
    const name = ALIAS[fn] || fn;

    switch (name) {
      case "SUM":
        return collectNums(rawArgs).reduce((a, b) => a + b, 0);
      case "AVERAGE": {
        const ns = collectNums(rawArgs);
        if (!ns.length) throw new FormulaError("#DIV/0!");
        return ns.reduce((a, b) => a + b, 0) / ns.length;
      }
      case "MIN": {
        const ns = collectNums(rawArgs);
        return ns.length ? Math.min(...ns) : 0;
      }
      case "MAX": {
        const ns = collectNums(rawArgs);
        return ns.length ? Math.max(...ns) : 0;
      }
      case "COUNT":
        return collectNums(rawArgs).length;
      case "COUNTA":
        return flattenArgs(rawArgs).filter(v => String(v ?? "").trim() !== "").length;
      case "PRODUCT": {
        const ns = collectNums(rawArgs);
        return ns.length ? ns.reduce((a, b) => a * b, 1) : 0;
      }
      case "MEDIAN": {
        const ns = collectNums(rawArgs).sort((a, b) => a - b);
        if (!ns.length) throw new FormulaError("#NUM!");
        const mid = Math.floor(ns.length / 2);
        return ns.length % 2 ? ns[mid] : (ns[mid - 1] + ns[mid]) / 2;
      }
      case "ABS":
        return Math.abs(toNum(unwrapScalar(rawArgs[0])));
      case "SQRT": {
        const n = toNum(unwrapScalar(rawArgs[0]));
        if (n < 0) throw new FormulaError("#NUM!");
        return Math.sqrt(n);
      }
      case "POWER":
        return Math.pow(toNum(unwrapScalar(rawArgs[0])), toNum(unwrapScalar(rawArgs[1])));
      case "ROUND": {
        const n = toNum(unwrapScalar(rawArgs[0]));
        const digits = rawArgs.length > 1 ? Math.trunc(toNum(unwrapScalar(rawArgs[1]))) : 0;
        const f = Math.pow(10, digits);
        return Math.round((n + Number.EPSILON) * f) / f;
      }
      case "CONCAT":
        return flattenArgs(rawArgs).map(v => {
          if (isFormulaErrorVal(v)) throw new FormulaError(v);
          return formatFormulaVal(v);
        }).join("");
      case "LEN":
        return formatFormulaVal(unwrapScalar(rawArgs[0])).length;
      case "UPPER":
        return formatFormulaVal(unwrapScalar(rawArgs[0])).toUpperCase();
      case "LOWER":
        return formatFormulaVal(unwrapScalar(rawArgs[0])).toLowerCase();
      case "TRIM":
        return formatFormulaVal(unwrapScalar(rawArgs[0])).trim().replace(/\s+/g, " ");
      case "TODAY": {
        const d = new Date();
        return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      }
      case "AND": {
        const vals = flattenArgs(rawArgs);
        if (!vals.length) throw new FormulaError("#VALUE!");
        return vals.every(v => toBool(v));
      }
      case "OR": {
        const vals = flattenArgs(rawArgs);
        if (!vals.length) throw new FormulaError("#VALUE!");
        return vals.some(v => toBool(v));
      }
      case "NOT":
        return !toBool(unwrapScalar(rawArgs[0]));
      case "COUNTIF": {
        const range = rawArgs[0];
        const crit = unwrapScalar(rawArgs[1]);
        const vals = range && range.__range ? range.flat : [range];
        return vals.filter(v => matchCriteria(v, crit)).length;
      }
      case "SUMIF": {
        const range = rawArgs[0];
        const crit = unwrapScalar(rawArgs[1]);
        const sumRange = rawArgs[2] || range;
        const vals = range && range.__range ? range.flat : [range];
        const svals = sumRange && sumRange.__range ? sumRange.flat : [sumRange];
        let total = 0;
        for (let i = 0; i < vals.length; i++) {
          if (matchCriteria(vals[i], crit)) {
            const sv = svals[i];
            if (typeof sv === "number" && Number.isFinite(sv)) total += sv;
            else if (typeof sv === "string" && sv.trim() !== "" && Number.isFinite(Number(sv.trim()))) total += Number(sv.trim());
          }
        }
        return total;
      }
      case "VLOOKUP": {
        const needle = unwrapScalar(rawArgs[0]);
        const tbl = rawArgs[1];
        const colIdx = Math.trunc(toNum(unwrapScalar(rawArgs[2]))) - 1;
        const approx = rawArgs.length >= 4 ? toBool(unwrapScalar(rawArgs[3])) : true;
        if (!tbl || !tbl.__range) throw new FormulaError("#VALUE!");
        if (colIdx < 0 || !tbl.matrix.length || colIdx >= tbl.matrix[0].length) throw new FormulaError("#REF!");
        const needleLow = String(needle ?? "").trim().toLowerCase();
        const needleNum = typeof needle === "number" ? needle : (needleLow !== "" ? Number(needleLow) : NaN);
        if (!approx) {
          for (const row of tbl.matrix) {
            const first = row[0];
            if (typeof first === "number" && Number.isFinite(needleNum) && first === needleNum) return row[colIdx];
            if (String(first ?? "").trim().toLowerCase() === needleLow) return row[colIdx];
          }
          throw new FormulaError("#N/A");
        } else {
          let bestRow = null;
          for (const row of tbl.matrix) {
            const first = row[0];
            if (typeof first === "number" && Number.isFinite(needleNum)) {
              if (first <= needleNum) bestRow = row;
            } else if (String(first ?? "").trim().toLowerCase() <= needleLow) {
              bestRow = row;
            }
          }
          if (!bestRow) throw new FormulaError("#N/A");
          return bestRow[colIdx];
        }
      }
      default:
        throw new FormulaError("#NAME?");
    }
  }

  function parseComparison() {
    let left = parseConcat();
    while (peek().type === "op" && ["=", "<>", "!=", "<", "<=", ">", ">="].includes(peek().val)) {
      const op = next().val;
      const right = parseConcat();
      const lv = unwrapScalar(left);
      const rv = unwrapScalar(right);
      const ln = typeof lv === "number" ? lv : (String(lv).trim() !== "" ? Number(lv) : NaN);
      const rn = typeof rv === "number" ? rv : (String(rv).trim() !== "" ? Number(rv) : NaN);
      const useNum = Number.isFinite(ln) && Number.isFinite(rn);
      const a = useNum ? ln : String(lv ?? "").toLowerCase();
      const b = useNum ? rn : String(rv ?? "").toLowerCase();
      if (op === "=") left = a === b;
      else if (op === "<>" || op === "!=") left = a !== b;
      else if (op === "<") left = a < b;
      else if (op === "<=") left = a <= b;
      else if (op === ">") left = a > b;
      else left = a >= b;
    }
    return left;
  }

  function parseConcat() {
    let left = parseAdd();
    while (peek().type === "op" && peek().val === "&") {
      next();
      const right = parseAdd();
      left = formatFormulaVal(unwrapScalar(left)) + formatFormulaVal(unwrapScalar(right));
    }
    return left;
  }

  function parseAdd() {
    let left = parseMul();
    while (peek().type === "op" && (peek().val === "+" || peek().val === "-")) {
      const op = next().val;
      const right = parseMul();
      const a = toNum(unwrapScalar(left));
      const b = toNum(unwrapScalar(right));
      left = op === "+" ? a + b : a - b;
    }
    return left;
  }

  function parseMul() {
    let left = parsePow();
    while (peek().type === "op" && (peek().val === "*" || peek().val === "/")) {
      const op = next().val;
      const right = parsePow();
      const a = toNum(unwrapScalar(left));
      const b = toNum(unwrapScalar(right));
      if (op === "/") {
        if (b === 0) throw new FormulaError("#DIV/0!");
        left = a / b;
      } else {
        left = a * b;
      }
    }
    return left;
  }

  function parsePow() {
    let base = parseUnary();
    if (peek().type === "op" && peek().val === "^") {
      next();
      const exp = parsePow();
      return Math.pow(toNum(unwrapScalar(base)), toNum(unwrapScalar(exp)));
    }
    return base;
  }

  function parseUnary() {
    if (peek().type === "op" && peek().val === "+") { next(); return toNum(unwrapScalar(parseUnary())); }
    if (peek().type === "op" && peek().val === "-") { next(); return -toNum(unwrapScalar(parseUnary())); }
    return parsePrimary();
  }

  function parsePrimary() {
    const t = peek();
    if (t.type === "num") {
      next();
      if (peek().type === ":" && Number.isInteger(t.val) && t.val >= 1) {
        next();
        const r2 = parseRowOnly(next());
        if (r2 === null) throw new FormulaError("#REF!");
        const b = resolveRowRange(activeSheet, t.val - 1, r2);
        return resolveRangeMatrix(activeSheet, b.r1, b.c1, b.r2, b.c2);
      }
      return t.val;
    }
    if (t.type === "str") { next(); return t.val; }
    if (t.type === "(") {
      next();
      const v = parseComparison();
      if (peek().type !== ")") throw new FormulaError("#VALUE!");
      next();
      return v;
    }
    if (t.type === "ident" || t.type === "qident") {
      next();
      // Sheet reference: Sheet1!A1 or 'My Sheet'!A1:B10
      if (peek().type === "!") {
        next();
        const targetSheet = findSheetByName(wb, t.val);
        if (!targetSheet) throw new FormulaError("#REF!");
        const refTok = next();
        const r1Only = parseRowOnly(refTok);
        if (r1Only !== null && peek().type === ":") {
          next();
          const r2Only = parseRowOnly(next());
          if (r2Only === null) throw new FormulaError("#REF!");
          const b = resolveRowRange(targetSheet, r1Only, r2Only);
          return resolveRangeMatrix(targetSheet, b.r1, b.c1, b.r2, b.c2);
        }
        if (refTok.type !== "ident") throw new FormulaError("#REF!");
        const p1 = parseCellRef(refTok.val);
        if (!p1) {
          const c1Only = parseColOnly(refTok.val);
          if (c1Only !== null && peek().type === ":") {
            next();
            const refTok2 = next();
            const c2Only = refTok2.type === "ident" ? parseColOnly(refTok2.val) : null;
            if (c2Only === null) throw new FormulaError("#REF!");
            const b = resolveColRange(targetSheet, c1Only, c2Only);
            return resolveRangeMatrix(targetSheet, b.r1, b.c1, b.r2, b.c2);
          }
          throw new FormulaError("#REF!");
        }
        if (peek().type === ":") {
          next();
          const refTok2 = next();
          const p2 = refTok2.type === "ident" ? parseCellRef(refTok2.val) : null;
          if (!p2) throw new FormulaError("#REF!");
          return resolveRangeMatrix(targetSheet, p1.r, p1.c, p2.r, p2.c);
        }
        return evalCellRaw(wb, targetSheet, p1.r, p1.c, visiting);
      }

      // Function call: FUNC(arg1, arg2) or FUNC(arg1; arg2)
      if (t.type === "ident" && peek().type === "(") {
        next(); // consume '('
        const fnUpper = t.val.toUpperCase();
        // Lazy short-circuit for IF / WENN so untaken branch doesn't throw #DIV/0!
        if (fnUpper === "IF" || fnUpper === "WENN") {
          const cond = toBool(unwrapScalar(parseComparison()));
          const skipArg = () => {
            let depth = 0;
            while (peek().type !== "eof") {
              const tk = peek();
              if (tk.type === "(") depth++;
              else if (tk.type === ")") { if (depth === 0) break; depth--; }
              else if ((tk.type === "," || tk.type === ";") && depth === 0) break;
              next();
            }
          };
          let result = cond;
          if (peek().type === "," || peek().type === ";") {
            next();
            if (cond) {
              result = unwrapScalar(parseComparison());
              if (peek().type === "," || peek().type === ";") { next(); skipArg(); }
            } else {
              skipArg();
              if (peek().type === "," || peek().type === ";") {
                next();
                result = unwrapScalar(parseComparison());
              } else {
                result = false;
              }
            }
          }
          if (peek().type !== ")") throw new FormulaError("#VALUE!");
          next();
          return result;
        }

        const args = [];
        if (peek().type !== ")") {
          while (true) {
            args.push(parseComparison());
            if (peek().type === "," || peek().type === ";") { next(); continue; }
            break;
          }
        }
        if (peek().type !== ")") throw new FormulaError("#VALUE!");
        next();
        return callFunc(t.val, args);
      }

      // Boolean constants
      if (t.type === "ident") {
        const up = t.val.toUpperCase();
        if (up === "TRUE" || up === "WAHR") return true;
        if (up === "FALSE" || up === "FALSCH") return false;
        const p1 = parseCellRef(t.val);
        if (p1) {
          if (peek().type === ":") {
            next();
            const refTok2 = next();
            const p2 = refTok2.type === "ident" ? parseCellRef(refTok2.val) : null;
            if (!p2) throw new FormulaError("#REF!");
            return resolveRangeMatrix(activeSheet, p1.r, p1.c, p2.r, p2.c);
          }
          return evalCellRaw(wb, activeSheet, p1.r, p1.c, visiting);
        }
        if (peek().type === ":") {
          const c1Only = parseColOnly(t.val);
          if (c1Only !== null) {
            next();
            const refTok2 = next();
            const c2Only = refTok2.type === "ident" ? parseColOnly(refTok2.val) : null;
            if (c2Only === null) throw new FormulaError("#REF!");
            const b = resolveColRange(activeSheet, c1Only, c2Only);
            return resolveRangeMatrix(activeSheet, b.r1, b.c1, b.r2, b.c2);
          }
          const r1Only = parseRowOnly(t);
          if (r1Only !== null) {
            next();
            const r2Only = parseRowOnly(next());
            if (r2Only === null) throw new FormulaError("#REF!");
            const b = resolveRowRange(activeSheet, r1Only, r2Only);
            return resolveRangeMatrix(activeSheet, b.r1, b.c1, b.r2, b.c2);
          }
        }
      }
      throw new FormulaError("#NAME?");
    }
    throw new FormulaError("#VALUE!");
  }

  const res = unwrapScalar(parseComparison());
  if (peek().type !== "eof") throw new FormulaError("#VALUE!");
  return res;
}

/* ---------- 1. EXCEL (.xlsx) SPREADSHEET VIEW (v2.6.2 Overhaul) ---------- */
api.registerView({
  id: "office-xlsx",
  title: "Excel Spreadsheet (.xlsx)",
  badge: "XLSX",
  extensions: ["xlsx"],
  render(host, doc, ctx) {
    let wb = (doc.data && doc.data.sheets && doc.data.sheets.length) ? doc.data : {
      path: doc.path || "",
      name: doc.name || "Workbook.xlsx",
      sheets: [{
        name: "Sheet1",
        rows: [
          ["Item", "Qty", "Unit Price", "Total"],
          ["Hardware", "2", "149.50", "=B2*C2"],
          ["License", "5", "29.00", "=B3*C3"],
          ["Support", "1", "80.00", "=B4*C4"],
          ["Sum", "", "", "=SUM(D2:D4)"],
          ["Avg", "", "", "=AVERAGE(D2:D4)"],
          ["Status", "", "", '=IF(D5>400,"High","OK")'],
          ["", "", "", ""],
          ["", "", "", ""],
          ["", "", "", ""],
        ],
        styles: { "0:0": { bold: true }, "0:1": { bold: true }, "0:2": { bold: true }, "0:3": { bold: true }, "4:0": { bold: true }, "4:3": { bold: true } },
      }],
    };
    let activeIdx = 0;
    let anchorR = 0, anchorC = 0, focusR = 0, focusC = 0;
    let dragMode = null; // null | "cell" | "row" | "col"
    let editing = null;  // null | { r, c, inputEl, origVal }
    const colWidths = {};

    const curSheet = () => wb.sheets[activeIdx] || wb.sheets[0];
    const getBounds = () => ({
      r1: Math.min(anchorR, focusR),
      c1: Math.min(anchorC, focusC),
      r2: Math.max(anchorR, focusR),
      c2: Math.max(anchorC, focusC),
    });
    const ensureGrid = (sh, minR, minC) => {
      while (sh.rows.length < Math.max(12, minR)) sh.rows.push([]);
      const cols = Math.max(8, minC, ...sh.rows.map(r => r.length));
      for (const r of sh.rows) while (r.length < cols) r.push("");
      if (!sh.styles) sh.styles = {};
      return { rows: sh.rows.length, cols };
    };
    const clampCoords = (sh) => {
      const { rows, cols } = ensureGrid(sh, 1, 1);
      anchorR = Math.max(0, Math.min(rows - 1, anchorR));
      anchorC = Math.max(0, Math.min(cols - 1, anchorC));
      focusR = Math.max(0, Math.min(rows - 1, focusR));
      focusC = Math.max(0, Math.min(cols - 1, focusC));
    };

    const draw = () => {
      editing = null;
      const sheet = curSheet();
      const { rows, cols } = ensureGrid(sheet, 12, 8);
      clampCoords(sheet);

      host.innerHTML = `
        <div class="ox-wrap">
          <div class="ox-bar">
            <button type="button" class="v220-btn v220-btn-primary" id="ox-open">${api.t("Open .xlsx…")}</button>
            <button type="button" class="v220-btn" id="ox-save">${api.t("Save .xlsx…")}</button>
            <span class="ox-sep"></span>
            <button type="button" class="v220-btn" id="ox-bold" title="${api.t("Toggle Bold (Selection)")}"><b>B</b></button>
            <button type="button" class="v220-btn" id="ox-sum" title="${api.t("Insert =SUM() for column above")}">Σ SUM</button>
            <span class="ox-sep"></span>
            <button type="button" class="v220-btn" id="ox-add-row">+ ${api.t("Row")}</button>
            <button type="button" class="v220-btn" id="ox-del-row">- ${api.t("Row")}</button>
            <button type="button" class="v220-btn" id="ox-add-col">+ ${api.t("Col")}</button>
            <button type="button" class="v220-btn" id="ox-del-col">- ${api.t("Col")}</button>
            <span class="ox-sep"></span>
            <button type="button" class="v220-btn" id="ox-csv">${api.t("Export CSV")}</button>
          </div>
          <div class="ox-fxbar">
            <span class="ox-cell-ref" id="ox-ref"></span>
            <span style="color:var(--muted);font-weight:600;font-style:italic">fx</span>
            <input class="ox-fx-inp" id="ox-fx" placeholder="${api.t("Value or formula, e.g. =SUM(A1:A5) or =WENN(B2>100;&quot;Hoch&quot;;&quot;OK&quot;)")}">
            <span class="ox-stats" id="ox-stats"></span>
          </div>
          <div class="ox-grid-scroll" id="ox-scroll" tabindex="0">
            <table class="ox-grid" id="ox-table" data-no-i18n></table>
          </div>
          <div class="ox-sheets" id="ox-sheets">
            ${wb.sheets.map((s, i) => `<button type="button" class="ox-stab ${i === activeIdx ? "active" : ""}" data-si="${i}"><span>${api.esc(s.name)}</span>${wb.sheets.length > 1 ? `<span class="ox-stab-x" data-del-si="${i}" title="${api.t("Delete sheet")}">✕</span>` : ""}</button>`).join("")}
            <button type="button" class="v220-btn" id="ox-add-sheet">+ ${api.t("Sheet")}</button>
          </div>
        </div>
      `;

      const scrollEl = host.querySelector("#ox-scroll");
      const tbl = host.querySelector("#ox-table");
      const refEl = host.querySelector("#ox-ref");
      const fxEl = host.querySelector("#ox-fx");
      const statsEl = host.querySelector("#ox-stats");

      // Build table DOM
      const thead = document.createElement("thead");
      const htr = document.createElement("tr");
      const corner = document.createElement("th");
      corner.className = "ox-rn ox-corner";
      corner.textContent = "◢";
      corner.title = api.t("Select All (Ctrl+A)");
      htr.appendChild(corner);
      for (let c = 0; c < cols; c++) {
        const th = document.createElement("th");
        th.dataset.c = String(c);
        th.style.width = (colWidths[c] || 110) + "px";
        th.textContent = colLetters(c);
        const resizer = document.createElement("div");
        resizer.className = "ox-col-resizer";
        resizer.addEventListener("mousedown", e => {
          e.preventDefault();
          e.stopPropagation();
          const startX = e.clientX, startW = th.offsetWidth;
          const onMove = ev => { const w = Math.max(48, startW + ev.clientX - startX); colWidths[c] = w; th.style.width = w + "px"; };
          const onUp = () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
          window.addEventListener("mousemove", onMove);
          window.addEventListener("mouseup", onUp);
        });
        th.appendChild(resizer);
        htr.appendChild(th);
      }
      thead.appendChild(htr);
      tbl.appendChild(thead);

      const tbody = document.createElement("tbody");
      const tdMatrix = [];
      for (let r = 0; r < rows; r++) {
        const tr = document.createElement("tr");
        const rth = document.createElement("th");
        rth.className = "ox-rn";
        rth.dataset.r = String(r);
        rth.textContent = String(r + 1);
        tr.appendChild(rth);
        const rowTds = [];
        for (let c = 0; c < cols; c++) {
          const td = document.createElement("td");
          td.dataset.r = String(r);
          td.dataset.c = String(c);
          tr.appendChild(td);
          rowTds.push(td);
        }
        tdMatrix.push(rowTds);
        tbody.appendChild(tr);
      }
      tbl.appendChild(tbody);

      const recalcDisplay = () => {
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const td = tdMatrix[r][c];
            if (editing && editing.r === r && editing.c === c) continue;
            const raw = String(sheet.rows[r][c] ?? "");
            const val = evalSheetCell(wb, sheet, r, c);
            td.textContent = val;
            td.title = raw.startsWith("=") ? (raw + " → " + val) : raw;
            const st = sheet.styles && sheet.styles[r + ":" + c];
            td.style.fontWeight = st && st.bold ? "700" : "";
            const isErr = isFormulaErrorVal(val);
            const isNum = !isErr && val !== "" && Number.isFinite(Number(val));
            td.classList.toggle("err", isErr);
            td.classList.toggle("num", isNum);
          }
        }
      };

      const updateSelectionUI = () => {
        const { r1, c1, r2, c2 } = getBounds();
        const isSingle = r1 === r2 && c1 === c2;
        refEl.textContent = isSingle
          ? (colLetters(c1) + (r1 + 1))
          : (colLetters(c1) + (r1 + 1) + ":" + colLetters(c2) + (r2 + 1));

        if (!editing && document.activeElement !== fxEl) {
          fxEl.value = String((sheet.rows[anchorR] && sheet.rows[anchorR][anchorC]) ?? "");
        }

        // Column & row headers highlight
        htr.querySelectorAll("th[data-c]").forEach(th => {
          const c = parseInt(th.dataset.c, 10);
          th.classList.toggle("hdr-sel", c >= c1 && c <= c2);
        });
        tbody.querySelectorAll("th[data-r]").forEach(th => {
          const r = parseInt(th.dataset.r, 10);
          th.classList.toggle("hdr-sel", r >= r1 && r <= r2);
        });

        // Cells highlight + clean outer selection border
        let numSum = 0, numCount = 0, totalCount = 0;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const td = tdMatrix[r][c];
            const inSel = r >= r1 && r <= r2 && c >= c1 && c <= c2;
            const isAct = r === anchorR && c === anchorC;
            td.classList.toggle("in-sel", inSel && !isAct);
            td.classList.toggle("active", isAct);
            td.classList.toggle("sel-top", inSel && r === r1);
            td.classList.toggle("sel-bottom", inSel && r === r2);
            td.classList.toggle("sel-left", inSel && c === c1);
            td.classList.toggle("sel-right", inSel && c === c2);
            if (inSel) {
              const v = td.textContent || "";
              if (v !== "") {
                totalCount++;
                const n = Number(v);
                if (!isFormulaErrorVal(v) && Number.isFinite(n)) { numSum += n; numCount++; }
              }
            }
          }
        }
        if (!isSingle && totalCount > 0) {
          const parts = [api.t("Count") + ": " + totalCount];
          if (numCount > 0) {
            parts.push(api.t("Sum") + ": " + formatFormulaVal(numSum));
            parts.push(api.t("Avg") + ": " + formatFormulaVal(numSum / numCount));
          }
          statsEl.textContent = parts.join(" · ");
        } else {
          statsEl.textContent = "";
        }
      };

      const commitEdit = (refocusGrid = true) => {
        if (!editing) return;
        const { r, c, inputEl } = editing;
        sheet.rows[r][c] = inputEl.value;
        const td = tdMatrix[r][c];
        td.classList.remove("editing");
        editing = null;
        recalcDisplay();
        updateSelectionUI();
        if (refocusGrid) scrollEl.focus();
      };

      const cancelEdit = () => {
        if (!editing) return;
        const { r, c, origVal } = editing;
        sheet.rows[r][c] = origVal;
        const td = tdMatrix[r][c];
        td.classList.remove("editing");
        editing = null;
        recalcDisplay();
        updateSelectionUI();
        scrollEl.focus();
      };

      const startEdit = (r, c, initialText = null) => {
        if (editing) commitEdit(false);
        anchorR = focusR = r;
        anchorC = focusC = c;
        updateSelectionUI();
        const td = tdMatrix[r][c];
        const origVal = String(sheet.rows[r][c] ?? "");
        const inp = document.createElement("input");
        inp.type = "text";
        inp.className = "ox-cell-editor";
        inp.value = initialText !== null ? initialText : origVal;
        td.textContent = "";
        td.classList.add("editing");
        td.appendChild(inp);
        editing = { r, c, inputEl: inp, origVal };
        fxEl.value = inp.value;
        inp.focus();
        if (initialText !== null) {
          inp.setSelectionRange(inp.value.length, inp.value.length);
        } else {
          inp.select();
        }
        inp.addEventListener("input", () => { fxEl.value = inp.value; });
        inp.addEventListener("keydown", e => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            commitEdit(true);
            const nextR = Math.max(0, Math.min(rows - 1, r + (e.shiftKey ? -1 : 1)));
            anchorR = focusR = nextR;
            updateSelectionUI();
          } else if (e.key === "Tab") {
            e.preventDefault();
            e.stopPropagation();
            commitEdit(true);
            const nextC = Math.max(0, Math.min(cols - 1, c + (e.shiftKey ? -1 : 1)));
            anchorC = focusC = nextC;
            updateSelectionUI();
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            cancelEdit();
          }
        });
        inp.addEventListener("blur", () => {
          if (editing && editing.inputEl === inp) commitEdit(false);
        });
      };

      // Mouse selection: cells, column headers, row headers, corner
      corner.addEventListener("mousedown", e => {
        e.preventDefault();
        if (editing) commitEdit(false);
        anchorR = 0; anchorC = 0; focusR = rows - 1; focusC = cols - 1;
        updateSelectionUI();
        scrollEl.focus();
      });

      htr.addEventListener("mousedown", e => {
        if (e.target.classList && e.target.classList.contains("ox-col-resizer")) return;
        const th = e.target.closest("th[data-c]");
        if (!th) return;
        e.preventDefault();
        if (editing) commitEdit(false);
        const c = parseInt(th.dataset.c, 10);
        if (e.shiftKey) {
          focusC = c; anchorR = 0; focusR = rows - 1;
        } else {
          anchorR = 0; focusR = rows - 1; anchorC = c; focusC = c;
        }
        dragMode = "col";
        updateSelectionUI();
        scrollEl.focus();
      });

      tbody.addEventListener("mousedown", e => {
        const rth = e.target.closest("th[data-r]");
        if (rth) {
          e.preventDefault();
          if (editing) commitEdit(false);
          const r = parseInt(rth.dataset.r, 10);
          if (e.shiftKey) {
            focusR = r; anchorC = 0; focusC = cols - 1;
          } else {
            anchorR = r; focusR = r; anchorC = 0; focusC = cols - 1;
          }
          dragMode = "row";
          updateSelectionUI();
          scrollEl.focus();
          return;
        }
        const td = e.target.closest("td[data-r]");
        if (!td) return;
        if (editing && editing.r === parseInt(td.dataset.r, 10) && editing.c === parseInt(td.dataset.c, 10)) return;
        e.preventDefault();
        if (editing) commitEdit(false);
        const r = parseInt(td.dataset.r, 10);
        const c = parseInt(td.dataset.c, 10);
        if (e.shiftKey) {
          focusR = r; focusC = c;
        } else {
          anchorR = focusR = r;
          anchorC = focusC = c;
        }
        dragMode = "cell";
        updateSelectionUI();
        scrollEl.focus();
      });

      tbody.addEventListener("dblclick", e => {
        const td = e.target.closest("td[data-r]");
        if (!td) return;
        startEdit(parseInt(td.dataset.r, 10), parseInt(td.dataset.c, 10), null);
      });

      const onGlobalMouseMove = e => {
        if (!dragMode) return;
        const el = document.elementFromPoint(e.clientX, e.clientY);
        if (!el) return;
        if (dragMode === "cell") {
          const td = el.closest && el.closest("td[data-r]");
          if (td && tbl.contains(td)) {
            focusR = parseInt(td.dataset.r, 10);
            focusC = parseInt(td.dataset.c, 10);
            updateSelectionUI();
          }
        } else if (dragMode === "col") {
          const th = el.closest && (el.closest("th[data-c]") || el.closest("td[data-c]"));
          if (th && tbl.contains(th) && th.dataset.c !== undefined) {
            focusC = parseInt(th.dataset.c, 10);
            focusR = rows - 1;
            updateSelectionUI();
          }
        } else if (dragMode === "row") {
          const rth = el.closest && (el.closest("th[data-r]") || el.closest("td[data-r]"));
          if (rth && tbl.contains(rth) && rth.dataset.r !== undefined) {
            focusR = parseInt(rth.dataset.r, 10);
            focusC = cols - 1;
            updateSelectionUI();
          }
        }
      };
      const onGlobalMouseUp = () => { dragMode = null; };
      window.addEventListener("mousemove", onGlobalMouseMove);
      window.addEventListener("mouseup", onGlobalMouseUp);

      // Keyboard navigation, direct typing, Delete, Ctrl+A, Ctrl+C/X/V (TSV)
      scrollEl.addEventListener("keydown", async e => {
        if (editing) return;
        const ctrl = e.ctrlKey || e.metaKey;

        if (ctrl && e.key.toLowerCase() === "a") {
          e.preventDefault();
          anchorR = 0; anchorC = 0; focusR = rows - 1; focusC = cols - 1;
          updateSelectionUI();
          return;
        }
        if (ctrl && (e.key.toLowerCase() === "c" || e.key.toLowerCase() === "x")) {
          e.preventDefault();
          const { r1, c1, r2, c2 } = getBounds();
          const lines = [];
          for (let r = r1; r <= r2; r++) {
            const vals = [];
            for (let c = c1; c <= c2; c++) {
              vals.push(String(sheet.rows[r][c] ?? ""));
              if (e.key.toLowerCase() === "x") sheet.rows[r][c] = "";
            }
            lines.push(vals.join("\t"));
          }
          try { await navigator.clipboard.writeText(lines.join("\n")); } catch { /* ignore */ }
          if (e.key.toLowerCase() === "x") { recalcDisplay(); updateSelectionUI(); }
          return;
        }
        if (ctrl && e.key.toLowerCase() === "v") {
          e.preventDefault();
          let clip = "";
          try { clip = await navigator.clipboard.readText(); } catch { return; }
          if (!clip) return;
          const pastedRows = clip.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
          if (pastedRows.length > 1 && pastedRows[pastedRows.length - 1] === "") pastedRows.pop();
          const parsed = pastedRows.map(line => line.split("\t"));
          const maxCols = Math.max(...parsed.map(r => r.length));
          const needR = anchorR + parsed.length;
          const needC = anchorC + maxCols;
          const grew = needR > rows || needC > cols;
          ensureGrid(sheet, needR, needC);
          for (let dr = 0; dr < parsed.length; dr++) {
            for (let dc = 0; dc < parsed[dr].length; dc++) {
              sheet.rows[anchorR + dr][anchorC + dc] = parsed[dr][dc];
            }
          }
          focusR = anchorR + parsed.length - 1;
          focusC = anchorC + maxCols - 1;
          if (grew) { draw(); return; }
          recalcDisplay();
          updateSelectionUI();
          return;
        }

        if (e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          const dr = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
          const dc = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
          if (e.shiftKey) {
            focusR = Math.max(0, Math.min(rows - 1, focusR + dr));
            focusC = Math.max(0, Math.min(cols - 1, focusC + dc));
          } else {
            anchorR = focusR = Math.max(0, Math.min(rows - 1, anchorR + dr));
            anchorC = focusC = Math.max(0, Math.min(cols - 1, anchorC + dc));
          }
          updateSelectionUI();
          tdMatrix[focusR][focusC].scrollIntoView({ block: "nearest", inline: "nearest" });
          return;
        }
        if (e.key === "Tab") {
          e.preventDefault();
          anchorC = focusC = Math.max(0, Math.min(cols - 1, anchorC + (e.shiftKey ? -1 : 1)));
          focusR = anchorR;
          updateSelectionUI();
          tdMatrix[anchorR][anchorC].scrollIntoView({ block: "nearest", inline: "nearest" });
          return;
        }
        if (e.key === "Enter") {
          e.preventDefault();
          anchorR = focusR = Math.max(0, Math.min(rows - 1, anchorR + (e.shiftKey ? -1 : 1)));
          focusC = anchorC;
          updateSelectionUI();
          tdMatrix[anchorR][anchorC].scrollIntoView({ block: "nearest", inline: "nearest" });
          return;
        }
        if (e.key === "F2") {
          e.preventDefault();
          startEdit(anchorR, anchorC, null);
          return;
        }
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          const { r1, c1, r2, c2 } = getBounds();
          for (let r = r1; r <= r2; r++) {
            for (let c = c1; c <= c2; c++) sheet.rows[r][c] = "";
          }
          recalcDisplay();
          updateSelectionUI();
          return;
        }
        if (e.key.length === 1 && !ctrl && !e.altKey) {
          e.preventDefault();
          startEdit(anchorR, anchorC, e.key);
        }
      });

      // Formula bar bidirectional sync
      fxEl.addEventListener("input", () => {
        if (editing) editing.inputEl.value = fxEl.value;
      });
      fxEl.addEventListener("keydown", e => {
        if (e.key === "Enter") {
          e.preventDefault();
          sheet.rows[anchorR][anchorC] = fxEl.value;
          if (editing) {
            tdMatrix[editing.r][editing.c].classList.remove("editing");
            editing = null;
          }
          recalcDisplay();
          anchorR = focusR = Math.min(rows - 1, anchorR + 1);
          focusC = anchorC;
          updateSelectionUI();
          scrollEl.focus();
        } else if (e.key === "Escape") {
          e.preventDefault();
          fxEl.value = String(sheet.rows[anchorR][anchorC] ?? "");
          scrollEl.focus();
        }
      });
      fxEl.addEventListener("change", () => {
        sheet.rows[anchorR][anchorC] = fxEl.value;
        recalcDisplay();
        updateSelectionUI();
      });

      // Toolbar actions
      host.querySelector("#ox-bold")?.addEventListener("click", () => {
        const { r1, c1, r2, c2 } = getBounds();
        const k0 = anchorR + ":" + anchorC;
        const nextBold = !(sheet.styles[k0] && sheet.styles[k0].bold);
        for (let r = r1; r <= r2; r++) {
          for (let c = c1; c <= c2; c++) {
            const k = r + ":" + c;
            sheet.styles[k] = { ...(sheet.styles[k] || {}), bold: nextBold };
          }
        }
        recalcDisplay();
      });
      host.querySelector("#ox-sum")?.addEventListener("click", () => {
        const col = colLetters(anchorC);
        const endRow = Math.max(1, anchorR);
        sheet.rows[anchorR][anchorC] = `=SUM(${col}1:${col}${endRow})`;
        recalcDisplay();
        updateSelectionUI();
      });
      host.querySelector("#ox-add-row")?.addEventListener("click", () => {
        sheet.rows.splice(anchorR + 1, 0, Array(cols).fill(""));
        anchorR = focusR = anchorR + 1;
        draw();
      });
      host.querySelector("#ox-del-row")?.addEventListener("click", () => {
        if (sheet.rows.length <= 1) return;
        const { r1, r2 } = getBounds();
        const delCount = Math.min(sheet.rows.length - 1, r2 - r1 + 1);
        sheet.rows.splice(r1, delCount);
        anchorR = focusR = Math.min(r1, sheet.rows.length - 1);
        draw();
      });
      host.querySelector("#ox-add-col")?.addEventListener("click", () => {
        for (const r of sheet.rows) r.splice(anchorC + 1, 0, "");
        anchorC = focusC = anchorC + 1;
        draw();
      });
      host.querySelector("#ox-del-col")?.addEventListener("click", () => {
        if (cols <= 1) return;
        const { c1, c2 } = getBounds();
        const delCount = Math.min(cols - 1, c2 - c1 + 1);
        for (const r of sheet.rows) r.splice(c1, delCount);
        anchorC = focusC = Math.min(c1, cols - delCount - 1);
        draw();
      });

      // Sheet tabs
      host.querySelectorAll(".ox-stab").forEach(btn => {
        btn.addEventListener("click", e => {
          const del = e.target.closest("[data-del-si]");
          if (del) {
            const di = parseInt(del.dataset.delSi, 10);
            if (wb.sheets.length > 1) {
              wb.sheets.splice(di, 1);
              activeIdx = Math.max(0, Math.min(activeIdx, wb.sheets.length - 1));
              draw();
            }
            return;
          }
          activeIdx = parseInt(btn.dataset.si, 10);
          anchorR = focusR = 0; anchorC = focusC = 0;
          draw();
        });
      });
      host.querySelector("#ox-add-sheet")?.addEventListener("click", () => {
        wb.sheets.push({ name: "Sheet" + (wb.sheets.length + 1), rows: Array.from({ length: 12 }, () => Array(8).fill("")), styles: {} });
        activeIdx = wb.sheets.length - 1;
        anchorR = focusR = 0; anchorC = focusC = 0;
        draw();
      });

      // File I/O
      host.querySelector("#ox-open")?.addEventListener("click", async () => {
        const p = await api.pickFile(api.t("Open Excel Workbook"), [[api.t("Excel Workbook"), ["xlsx"]]]);
        if (!p) return;
        try {
          wb = await api.invokeHelper("open_xlsx", { path: p });
          activeIdx = 0; anchorR = focusR = 0; anchorC = focusC = 0;
          draw();
        } catch (e) { ctx.toast(String(e), "error"); }
      });
      host.querySelector("#ox-save")?.addEventListener("click", async () => {
        const p = await api.pickFile(api.t("Save Excel Workbook"), [[api.t("Excel Workbook"), ["xlsx"]]], true, wb.name || "Workbook.xlsx");
        if (!p) return;
        try {
          if (editing) commitEdit(false);
          const payloadSheets = wb.sheets.map(s => ({
            name: s.name,
            rows: s.rows,
            cached: s.rows.map((row, ri) => row.map((_, ci) => evalSheetCell(wb, s, ri, ci))),
            styles: s.styles || {},
          }));
          await api.invokeHelper("save_xlsx", { path: p, sheets: payloadSheets });
          ctx.toast(api.t("Saved") + ": " + p, "ok");
        } catch (e) { ctx.toast(String(e), "error"); }
      });
      host.querySelector("#ox-csv")?.addEventListener("click", () => {
        const csv = sheet.rows.map((r, ri) => r.map((_, ci) => {
          const v = evalSheetCell(wb, sheet, ri, ci);
          return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
        }).join(",")).join("\n");
        ctx.openNewTab(sheet.name + ".csv", csv);
      });

      recalcDisplay();
      updateSelectionUI();
    };
    draw();
    const offLang = api.onLanguageChanged?.(() => { if (!host.isConnected) { offLang?.(); return; } if (editing) return; draw(); });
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
        { kind: "heading1", align: "left", runs: [{ text: api.t("Untitled Document"), bold: true, italic: false, underline: false, strike: false }], rows: [] },
        { kind: "paragraph", align: "left", runs: [{ text: api.t("Start writing with full formatting, lists and tables — saves natively as .docx."), bold: false, italic: false, underline: false, strike: false }], rows: [] },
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
            <button type="button" class="v220-btn" data-cmd="insertUnorderedList" title="${api.t("Bullet List")}">${api.t("• List")}</button>
            <button type="button" class="v220-btn" data-cmd="insertOrderedList" title="${api.t("Numbered List")}">${api.t("1. List")}</button>
            <button type="button" class="v220-btn" data-cmd="justifyLeft" title="${api.t("Align Left")}"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" style="pointer-events:none;vertical-align:-1px"><line x1="1" y1="2.5" x2="11" y2="2.5"/><line x1="1" y1="6" x2="8" y2="6"/><line x1="1" y1="9.5" x2="10" y2="9.5"/></svg></button>
            <button type="button" class="v220-btn" data-cmd="justifyCenter" title="${api.t("Align Center")}"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" style="pointer-events:none;vertical-align:-1px"><line x1="1" y1="2.5" x2="11" y2="2.5"/><line x1="2.5" y1="6" x2="9.5" y2="6"/><line x1="1.5" y1="9.5" x2="10.5" y2="9.5"/></svg></button>
            <button type="button" class="v220-btn" data-cmd="justifyRight" title="${api.t("Align Right")}"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" style="pointer-events:none;vertical-align:-1px"><line x1="1" y1="2.5" x2="11" y2="2.5"/><line x1="4" y1="6" x2="11" y2="6"/><line x1="2" y1="9.5" x2="11" y2="9.5"/></svg></button>
            <span class="ox-sep"></span>
            <button type="button" class="v220-btn" id="od-tbl">${api.t("+ Table")}</button>
            <button type="button" class="v220-btn" id="od-tbl-row">${api.t("+ Row")}</button>
            <button type="button" class="v220-btn" id="od-tbl-col">${api.t("+ Col")}</button>
            <button type="button" class="v220-btn" data-cmd="undo" title="${api.t("Undo")}">↶</button>
            <button type="button" class="v220-btn" data-cmd="redo" title="${api.t("Redo")}">↷</button>
            <span class="ox-sep"></span>
            <input type="text" id="od-find" placeholder="${api.t("Find…")}" style="width:110px" />
            <button type="button" class="v220-btn" id="od-html">${api.t("HTML Tab")}</button>
            <button type="button" class="v220-btn" id="od-md">${api.t("MD Tab")}</button>
          </div>
          <div class="od-stage">
            <div id="od-paper" class="od-paper" contenteditable="true" spellcheck="true">${blocksToHtml(data.blocks)}</div>
          </div>
          <div class="od-status">
            <span id="od-counts"></span>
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
        document.execCommand("insertHTML", false, "<table><tbody><tr><td>" + api.esc(api.t("Header")) + " 1</td><td>" + api.esc(api.t("Header")) + " 2</td></tr><tr><td>" + api.esc(api.t("Value")) + " 1</td><td>" + api.esc(api.t("Value")) + " 2</td></tr></tbody></table><p><br></p>");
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
        const p = await api.pickFile(api.t("Open Word Document"), [[api.t("Word Document"), ["docx"]]]);
        if (!p) return;
        try { data = await api.invokeHelper("open_docx", { path: p }); draw(); }
        catch (e) { ctx.toast(String(e), "error"); }
      });
      host.querySelector("#od-save")?.addEventListener("click", async () => {
        const p = await api.pickFile(api.t("Save Word Document"), [[api.t("Word Document"), ["docx"]]], true, data.name || "Document.docx");
        if (!p) return;
        try {
          const blocks = htmlToBlocks(paper);
          await api.invokeHelper("save_docx", { path: p, blocks });
          ctx.toast(api.t("Saved") + ": " + p, "ok");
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
    const offLang = api.onLanguageChanged?.(() => { if (!host.isConnected) { offLang?.(); return; } const html = host.querySelector("#od-paper")?.innerHTML; draw(); const np = host.querySelector("#od-paper"); if (np && html != null) { np.innerHTML = html; np.dispatchEvent(new Event("input")); } });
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
  const p = await api.pickFile(api.t("Open Office Document (.docx/.xlsx)…"), [[api.t("Office Documents"), ["docx", "xlsx"]]]);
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
  menu: "file.openSpecial",
  id: "open-office-special",
  labelKey: "Open Office Document (.docx/.xlsx)…",
  icon: "📊",
  order: 20,
  onClick: () => void openOfficeViaDialog(),
});

// v2.6.4: Pure file-handler plugin — opens .xlsx/.docx seamlessly via File -> Open & Drag-and-Drop (no quick button).
