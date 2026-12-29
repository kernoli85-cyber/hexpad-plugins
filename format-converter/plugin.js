// HexPad Official Plugin: Format Converter (JS, Docked)
// Two-way conversion between JSON, YAML, TOML, XML, INI, CSV, TSV, Properties and NDJSON.
const T = (k) => api.t(k);
const TF = (k, v) => api.tf ? api.tf(k, v) : k;
const E = (s) => api.esc(s);

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
function scalar(s) {
  const v = s.trim();
  if (v === "" ) return "";
  if ((v.startsWith('"') && v.endsWith('"') && v.length > 1)) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } }
  if (v.startsWith("'") && v.endsWith("'") && v.length > 1) return v.slice(1, -1).replace(/''/g, "'");
  if (v === "true") return true;
  if (v === "false") return false;
  if (v === "null" || v === "~") return null;
  if (/^[-+]?(0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?$/.test(v)) return Number(v);
  return v;
}
function stripComment(line) {
  let q = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === "\\" && q === '"') i++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if (c === "#" && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i);
  }
  return line;
}
function splitTop(s, sep = ",") {
  const out = []; let d = 0, q = null, cur = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { cur += c; if (c === "\\" && q === '"') { cur += s[++i] ?? ""; } else if (c === q) q = null; continue; }
    if (c === '"' || c === "'") q = c;
    else if (c === "[" || c === "{") d++;
    else if (c === "]" || c === "}") d--;
    else if (c === sep && d === 0) { out.push(cur); cur = ""; continue; }
    cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

/* ---------- YAML ---------- */
function yamlValue(raw) {
  const v = raw.trim();
  if (v.startsWith("[") && v.endsWith("]")) return splitTop(v.slice(1, -1)).map(yamlValue);
  if (v.startsWith("{") && v.endsWith("}")) {
    const o = {};
    for (const p of splitTop(v.slice(1, -1))) { const i = p.indexOf(":"); if (i > 0) o[String(scalar(p.slice(0, i)))] = yamlValue(p.slice(i + 1)); }
    return o;
  }
  return scalar(v);
}
function yamlKeySplit(s) {
  let q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q) q = null; continue; }
    if ((c === '"' || c === "'") && i === 0) { q = c; continue; }
    if (c === ":" && (i === s.length - 1 || s[i + 1] === " ")) return [String(scalar(s.slice(0, i))), s.slice(i + 1).trim()];
  }
  return null;
}
function parseYaml(src) {
  const lines = [];
  const rawLines = src.replace(/\r\n?/g, "\n").split("\n");
  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i];
    const t = raw.trim();
    if (!t || t.startsWith("#") || t === "---" || t === "...") continue;
    const ind = raw.length - raw.trimStart().length;
    const body = stripComment(t).trimEnd();
    const blk = /^(.*?)[:\-]\s*([|>])[-+]?$/.exec(body);
    if (blk) {
      const buf = []; let bi = -1;
      while (i + 1 < rawLines.length) {
        const n = rawLines[i + 1];
        const ni = n.length - n.trimStart().length;
        if (n.trim() && ni <= ind) break;
        if (bi < 0 && n.trim()) bi = ni;
        buf.push(n.slice(Math.max(0, bi)));
        i++;
      }
      const text = buf.join(blk[2] === ">" ? " " : "\n").trimEnd() + "\n";
      const head = body.slice(0, body.lastIndexOf(blk[2])).trimEnd();
      lines.push({ ind, text: head + " " + JSON.stringify(text) });
      continue;
    }
    lines.push({ ind, text: body });
  }
  let p = 0;
  function block(ind) {
    if (p >= lines.length) return null;
    if (lines[p].text === "-" || lines[p].text.startsWith("- ")) {
      const arr = [];
      while (p < lines.length && lines[p].ind === ind && (lines[p].text === "-" || lines[p].text.startsWith("- "))) {
        const rest = lines[p].text.slice(1).trim();
        if (!rest) { p++; arr.push(p < lines.length && lines[p].ind > ind ? block(lines[p].ind) : null); continue; }
        if (yamlKeySplit(rest) && !rest.startsWith("{") && !rest.startsWith("[")) {
          lines[p] = { ind: ind + 2, text: rest };
          arr.push(block(ind + 2));
          continue;
        }
        arr.push(yamlValue(rest)); p++;
      }
      return arr;
    }
    if (!yamlKeySplit(lines[p].text)) { const v = yamlValue(lines[p].text); p++; return v; }
    const obj = {};
    while (p < lines.length && lines[p].ind === ind) {
      const kv = yamlKeySplit(lines[p].text);
      if (!kv) throw new Error("YAML: " + lines[p].text);
      p++;
      const [k, v] = kv;
      if (v) obj[k] = yamlValue(v);
      else if (p < lines.length && (lines[p].ind > ind || (lines[p].ind === ind && lines[p].text.startsWith("- ")))) obj[k] = block(lines[p].ind);
      else obj[k] = null;
    }
    return obj;
  }
  if (!lines.length) return {};
  const res = block(lines[0].ind);
  if (p < lines.length) throw new Error("YAML: " + lines[p].text);
  return res;
}
function yStr(s) {
  if (s === "" || typeof scalar(s) !== "string" || scalar(s) !== s || /[:#\[\]{},&*!|>'"%@\x60\n]|^\s|\s$|^-/.test(s)) return JSON.stringify(s);
  return s;
}
function yScalar(v) { return v === null || v === undefined ? "null" : typeof v === "string" ? yStr(v) : String(v); }
function toYaml(v, ind = 0) {
  const pad = " ".repeat(ind);
  if (Array.isArray(v)) {
    if (!v.length) return pad + "[]";
    return v.map(x => {
      if ((isObj(x) && Object.keys(x).length) || (Array.isArray(x) && x.length)) return pad + "- " + toYaml(x, ind + 2).trimStart();
      return pad + "- " + (isObj(x) ? "{}" : Array.isArray(x) ? "[]" : yScalar(x));
    }).join("\n");
  }
  if (isObj(v)) {
    const es = Object.entries(v);
    if (!es.length) return pad + "{}";
    return es.map(([k, x]) => {
      if ((isObj(x) && Object.keys(x).length) || (Array.isArray(x) && x.length)) return pad + yStr(k) + ":\n" + toYaml(x, ind + 2);
      return pad + yStr(k) + ": " + (isObj(x) ? "{}" : Array.isArray(x) ? "[]" : yScalar(x));
    }).join("\n");
  }
  return pad + yScalar(v);
}

/* ---------- TOML ---------- */
function tomlKeys(s) {
  const out = []; let cur = "", q = null;
  for (const c of s.trim()) {
    if (q) { if (c === q) q = null; else cur += c; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if (c === ".") { out.push(cur.trim()); cur = ""; continue; }
    cur += c;
  }
  out.push(cur.trim());
  if (out.some(k => !k)) throw new Error("TOML key: " + s);
  return out;
}
function tomlValue(raw) {
  const v = raw.trim();
  if (!v) throw new Error("TOML: missing value");
  if (v.startsWith('"""') && v.endsWith('"""')) return v.slice(3, -3).replace(/^\n/, "").replace(/\\n/g, "\n").replace(/\\t/g, "\t");
  if (v.startsWith("'''") && v.endsWith("'''")) return v.slice(3, -3).replace(/^\n/, "");
  if (v.startsWith('"') && v.endsWith('"')) return JSON.parse(v);
  if (v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1);
  if (v.startsWith("[") && v.endsWith("]")) return splitTop(v.slice(1, -1)).map(tomlValue);
  if (v.startsWith("{") && v.endsWith("}")) {
    const o = {};
    for (const p of splitTop(v.slice(1, -1))) { const i = p.indexOf("="); if (i < 0) throw new Error("TOML: " + p); setPath(o, tomlKeys(p.slice(0, i)), tomlValue(p.slice(i + 1))); }
    return o;
  }
  if (v === "true") return true;
  if (v === "false") return false;
  const n = v.replace(/_/g, "");
  if (/^[-+]?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(n)) return Number(n);
  if (/^0x[0-9a-fA-F]+$/.test(n)) return parseInt(n.slice(2), 16);
  if (/^0o[0-7]+$/.test(n)) return parseInt(n.slice(2), 8);
  if (/^0b[01]+$/.test(n)) return parseInt(n.slice(2), 2);
  if (/^[-+]?inf$/.test(v)) return v.startsWith("-") ? -Infinity : Infinity;
  if (/^[-+]?nan$/.test(v)) return NaN;
  if (/^\d{4}-\d{2}-\d{2}/.test(v) || /^\d{2}:\d{2}:\d{2}/.test(v)) return v;
  throw new Error("TOML: " + v);
}
function setPath(o, keys, val) {
  let c = o;
  for (const k of keys.slice(0, -1)) { if (!isObj(c[k])) c[k] = {}; c = c[k]; }
  c[keys[keys.length - 1]] = val;
}
function balanced(s) {
  let d = 0, q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === "\\" && q === '"') i++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'") q = c; else if (c === "[" || c === "{") d++; else if (c === "]" || c === "}") d--;
  }
  return d <= 0;
}
function parseToml(src) {
  const root = {}; let cur = root;
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const l = stripComment(lines[i]).trim();
    if (!l) continue;
    let m;
    if ((m = /^\[\[(.+)\]\]$/.exec(l))) {
      const ks = tomlKeys(m[1]); let c = root;
      for (const k of ks.slice(0, -1)) { c = c[k] ??= {}; if (Array.isArray(c)) c = c[c.length - 1]; }
      const last = ks[ks.length - 1];
      (c[last] ??= []).push(cur = {});
      continue;
    }
    if ((m = /^\[(.+)\]$/.exec(l))) {
      let c = root;
      for (const k of tomlKeys(m[1])) { c = c[k] ??= {}; if (Array.isArray(c)) c = c[c.length - 1]; }
      cur = c; continue;
    }
    const eq = lines[i].indexOf("=");
    if (eq < 0) throw new Error("TOML line " + (i + 1) + ": " + l);
    const key = lines[i].slice(0, eq);
    let val = lines[i].slice(eq + 1).trim();
    const ml = val.startsWith('"""') ? '"""' : val.startsWith("'''") ? "'''" : null;
    if (ml) {
      while ((val.length < 6 || !val.includes(ml, 3)) && i + 1 < lines.length) val += "\n" + lines[++i];
      val = val.slice(0, val.indexOf(ml, 3) + 3);
    } else {
      val = stripComment(val).trim();
      while (!balanced(val) && i + 1 < lines.length) val += " " + stripComment(lines[++i]).trim();
    }
    setPath(cur, tomlKeys(key), tomlValue(val));
  }
  return root;
}
const tKey = (k) => /^[A-Za-z0-9_-]+$/.test(k) ? k : JSON.stringify(k);
function tVal(v) {
  if (v === null || v === undefined) return '""';
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : Number.isNaN(v) ? "nan" : v > 0 ? "inf" : "-inf";
  if (typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return "[" + v.map(tVal).join(", ") + "]";
  return "{ " + Object.entries(v).map(([k, x]) => tKey(k) + " = " + tVal(x)).join(", ") + " }";
}
function toToml(obj) {
  if (!isObj(obj)) obj = { items: obj };
  const out = [];
  const isTableArr = (v) => Array.isArray(v) && v.length && v.every(isObj);
  function table(o, path) {
    const es = Object.entries(o);
    for (const [k, v] of es) if (!isObj(v) && !isTableArr(v) && v !== null && v !== undefined) out.push(tKey(k) + " = " + tVal(v));
    for (const [k, v] of es) {
      const p = [...path, tKey(k)];
      if (isObj(v)) {
        if (Object.values(v).some(x => !isObj(x) && !isTableArr(x)) || !Object.keys(v).length) out.push("", "[" + p.join(".") + "]");
        table(v, p);
      } else if (isTableArr(v)) {
        for (const item of v) { out.push("", "[[" + p.join(".") + "]]"); table(item, p); }
      }
    }
  }
  table(obj, []);
  return out.join("\n").trim() + "\n";
}

/* ---------- XML ---------- */
function parseXml(src) {
  const doc = new DOMParser().parseFromString(src, "application/xml");
  const err = doc.querySelector("parsererror");
  if (err) throw new Error("XML: " + err.textContent.split("\n")[0]);
  const conv = (el) => {
    const o = {};
    for (const a of el.attributes) o["@" + a.name] = scalar(a.value);
    const kids = [...el.children];
    for (const c of kids) {
      const v = conv(c);
      if (c.tagName in o) { if (!Array.isArray(o[c.tagName])) o[c.tagName] = [o[c.tagName]]; o[c.tagName].push(v); }
      else o[c.tagName] = v;
    }
    const text = [...el.childNodes].filter(n => n.nodeType === 3 || n.nodeType === 4).map(n => n.nodeValue).join("").trim();
    if (!Object.keys(o).length) return scalar(text);
    if (text) o["#text"] = scalar(text);
    return o;
  };
  return { [doc.documentElement.tagName]: conv(doc.documentElement) };
}
const xEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const xName = (k) => { const n = String(k).replace(/[^\w.:-]/g, "_"); return /^[A-Za-z_]/.test(n) ? n : "_" + n; };
function toXml(v) {
  const node = (name, x, ind) => {
    const pad = "  ".repeat(ind), n = xName(name);
    if (Array.isArray(x)) return x.map(i => node(name, i, ind)).join("\n");
    if (isObj(x)) {
      const attrs = Object.entries(x).filter(([k]) => k.startsWith("@")).map(([k, a]) => " " + xName(k.slice(1)) + '="' + xEsc(a) + '"').join("");
      const kids = Object.entries(x).filter(([k]) => !k.startsWith("@") && k !== "#text");
      const text = x["#text"] !== undefined ? xEsc(x["#text"]) : "";
      if (!kids.length) return pad + "<" + n + attrs + (text ? ">" + text + "</" + n + ">" : "/>");
      return pad + "<" + n + attrs + ">\n" + (text ? pad + "  " + text + "\n" : "") + kids.map(([k, c]) => node(k, c, ind + 1)).join("\n") + "\n" + pad + "</" + n + ">";
    }
    if (x === null || x === undefined) return pad + "<" + n + "/>";
    return pad + "<" + n + ">" + xEsc(x) + "</" + n + ">";
  };
  let body;
  if (isObj(v) && Object.keys(v).length === 1 && !Array.isArray(Object.values(v)[0])) { const [k, x] = Object.entries(v)[0]; body = node(k, x, 0); }
  else body = node("root", Array.isArray(v) ? { item: v } : isObj(v) ? v : { value: v }, 0);
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + body + "\n";
}

/* ---------- INI / Properties ---------- */
function parseIni(src) {
  const out = {}; let cur = out;
  for (const raw of src.split(/\r?\n/)) {
    const l = raw.trim(); if (!l || l.startsWith("#") || l.startsWith(";")) continue;
    const sec = l.match(/^\[(.+)\]$/);
    if (sec) { cur = out[sec[1].trim()] ??= {}; continue; }
    const idx = l.search(/[=:]/);
    if (idx <= 0) throw new Error("INI: " + l);
    cur[l.slice(0, idx).trim()] = scalar(l.slice(idx + 1));
  }
  return out;
}
function flatten(o, pre = "", out = {}) {
  for (const [k, v] of Object.entries(o)) {
    const key = pre ? pre + "." + k : k;
    if (isObj(v)) flatten(v, key, out); else out[key] = Array.isArray(v) ? v.map(x => isObj(x) ? JSON.stringify(x) : x).join(",") : v;
  }
  return out;
}
function toIni(obj) {
  if (!isObj(obj)) obj = { items: { value: obj } };
  const top = [], secs = [];
  for (const [k, v] of Object.entries(obj)) {
    if (isObj(v)) secs.push("[" + k + "]\n" + Object.entries(flatten(v)).map(([a, b]) => a + " = " + (b ?? "")).join("\n"));
    else top.push(k + " = " + (Array.isArray(v) ? (v.some(isObj) ? JSON.stringify(v) : v.join(",")) : (v ?? "")));
  }
  return [top.join("\n"), ...secs].filter(Boolean).join("\n\n") + "\n";
}
function parseProps(src) {
  const o = {};
  for (const raw of src.split(/\r?\n/)) {
    const l = raw.trim().replace(/^export\s+/, ""); if (!l || l.startsWith("#") || l.startsWith("!")) continue;
    const i = l.search(/[=:]/); if (i <= 0) throw new Error("Properties: " + l);
    setPath(o, l.slice(0, i).trim().split("."), scalar(l.slice(i + 1)));
  }
  return o;
}
function toProps(o) { return Object.entries(flatten(isObj(o) ? o : { value: o })).map(([k, v]) => k + "=" + (v ?? "")).join("\n") + "\n"; }

/* ---------- CSV ---------- */
function parseCsvRows(src, sep) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) { if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c !== ""));
}
function parseCsv(src, sep) {
  if (sep === "," ) { const h = src.split("\n")[0]; if (!h.includes(",") && h.includes(";")) sep = ";"; }
  const rows = parseCsvRows(src, sep);
  if (!rows.length) return [];
  const hdr = rows[0].map((h, i) => h.trim() || "col" + (i + 1));
  return rows.slice(1).map(r => Object.fromEntries(hdr.map((h, i) => [h, scalar(r[i] ?? "")])));
}
function toCsv(v, sep) {
  let arr = Array.isArray(v) ? v : isObj(v) ? (Object.values(v).find(Array.isArray) || [v]) : [{ value: v }];
  if (arr.length && Array.isArray(arr[0])) return arr.map(r => r.join(sep)).join("\n") + "\n";
  arr = arr.map(x => isObj(x) ? flatten(x) : { value: x });
  const cols = [...new Set(arr.flatMap(o => Object.keys(o)))];
  const cell = (c) => { const s = c === null || c === undefined ? "" : String(c); return s.includes(sep) || /["\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return [cols.map(cell).join(sep), ...arr.map(o => cols.map(c => cell(o[c])).join(sep))].join("\n") + "\n";
}

const FORMATS = {
  json: { label: "JSON", ext: "json", parse: s => JSON.parse(s), out: (v, o) => JSON.stringify(v, null, o.minify ? 0 : o.indent) },
  yaml: { label: "YAML", ext: "yaml", parse: parseYaml, out: v => toYaml(v) + "\n" },
  toml: { label: "TOML", ext: "toml", parse: parseToml, out: toToml },
  xml: { label: "XML", ext: "xml", parse: parseXml, out: toXml },
  ini: { label: "INI", ext: "ini", parse: parseIni, out: toIni },
  csv: { label: "CSV", ext: "csv", parse: s => parseCsv(s, ","), out: v => toCsv(v, ",") },
  tsv: { label: "TSV", ext: "tsv", parse: s => parseCsv(s, "\t"), out: v => toCsv(v, "\t") },
  props: { label: "Properties / .env", ext: "properties", parse: parseProps, out: toProps },
  ndjson: { label: "NDJSON", ext: "ndjson", parse: s => s.split(/\r?\n/).filter(l => l.trim()).map(l => JSON.parse(l)), out: v => (Array.isArray(v) ? v : [v]).map(x => JSON.stringify(x)).join("\n") + "\n" },
};
function detect(src, name = "") {
  const s = src.trim();
  const ext = (name.split(".").pop() || "").toLowerCase();
  const byExt = { json: "json", yml: "yaml", yaml: "yaml", toml: "toml", xml: "xml", ini: "ini", cfg: "ini", csv: "csv", tsv: "tsv", properties: "props", env: "props", ndjson: "ndjson", jsonl: "ndjson" }[ext];
  if (byExt) return byExt;
  if (s.startsWith("<")) return "xml";
  if (s.startsWith("{") || s.startsWith("[")) {
    try { JSON.parse(s); return "json"; } catch {}
    const ls = s.split(/\r?\n/).filter(Boolean);
    if (ls.length > 1 && ls.every(l => l.trim().startsWith("{"))) return "ndjson";
  }
  const ls = s.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith("#") && !l.startsWith(";"));
  const first = ls[0] || "";
  if (/^\t|\t/.test(first) && !first.includes("=")) return "tsv";
  if (ls.some(l => /^[\w."-]+\s*=\s*("|'|\[|\{|true|false|\d)/.test(l)) && !ls.some(l => /^[\w.-]+\s*=\s*[A-Za-z]/.test(l) && !/=\s*(true|false)\s*$/.test(l))) return "toml";
  if (ls.some(l => /^\[.+\]$/.test(l))) return "ini";
  if (ls.every(l => /^[\w.-]+\s*=/.test(l))) return "props";
  if (ls.length > 1 && first.includes(",") && !first.includes(":")) return "csv";
  return "yaml";
}
function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (isObj(v)) return Object.fromEntries(Object.keys(v).sort().map(k => [k, sortKeys(v[k])]));
  return v;
}
function convertData(src, from, to, opts = {}) {
  const f = from === "auto" ? detect(src, opts.name) : from;
  let data = FORMATS[f].parse(src);
  if (opts.sort) data = sortKeys(data);
  return { from: f, text: FORMATS[to].out(data, { indent: opts.indent ?? 2, minify: !!opts.minify }) };
}

const ENCODINGS = {
  "b64e": ["Text → Base64", s => { let b = ""; for (const x of new TextEncoder().encode(s)) b += String.fromCharCode(x); return btoa(b); }],
  "b64d": ["Base64 → Text", s => new TextDecoder().decode(Uint8Array.from(atob(s.trim()), c => c.charCodeAt(0)))],
  "urle": ["Text → URL", s => encodeURIComponent(s)],
  "urld": ["URL → Text", s => decodeURIComponent(s)],
  "hexe": ["Text → Hex", s => [...new TextEncoder().encode(s)].map(b => b.toString(16).padStart(2, "0")).join(" ")],
  "hexd": ["Hex → Text", s => new TextDecoder().decode(Uint8Array.from((s.replace(/0x/gi, "").match(/[0-9a-fA-F]{2}/g) || []).map(h => parseInt(h, 16))))],
};

const st = { from: "auto", to: "json", mode: "data", enc: "b64e", useInput: false, input: "", output: "", status: "", err: "", indent: 2, minify: false, sort: false };

api.registerDockPanel({
  id: "format-converter", title: "Format Converter", icon: "⇄", side: "right", defaultSize: 380,
  render(host, ctx) {
    const opts = (sel, auto) => (auto ? '<option value="auto"' + (sel === "auto" ? " selected" : "") + ">" + E(T("Auto-detect")) + "</option>" : "") +
      Object.entries(FORMATS).map(([k, f]) => '<option value="' + k + '"' + (k === sel ? " selected" : "") + ">" + f.label + "</option>").join("");
    host.innerHTML = '<div class="v220-dock-form">' +
      '<div class="v270-tabs"><button class="v220-btn' + (st.mode === "data" ? " active" : "") + '" data-mode="data">' + E(T("Data formats")) + '</button>' +
      '<button class="v220-btn' + (st.mode === "enc" ? " active" : "") + '" data-mode="enc">' + E(T("Encoding")) + "</button></div>" +
      (st.mode === "data"
        ? '<div class="v220-row" style="flex-wrap:nowrap"><select id="fc-from" class="v220-inp" style="flex:1;min-width:0" title="' + E(T("From")) + '">' + opts(st.from, true) + '</select>' +
          '<button class="v220-btn" id="fc-swap" title="' + E(T("Swap")) + '">⇄</button>' +
          '<select id="fc-to" class="v220-inp" style="flex:1;min-width:0" title="' + E(T("To")) + '">' + opts(st.to, false) + "</select></div>" +
          '<div class="v220-row"><label class="v270-check"><input type="checkbox" id="fc-sort"' + (st.sort ? " checked" : "") + ">" + E(T("Sort keys")) + "</label>" +
          '<label class="v270-check"><input type="checkbox" id="fc-min"' + (st.minify ? " checked" : "") + ">" + E(T("Minify JSON")) + "</label></div>"
        : '<select id="fc-enc" class="v220-inp">' + Object.entries(ENCODINGS).map(([k, e]) => '<option value="' + k + '"' + (k === st.enc ? " selected" : "") + ">" + e[0] + "</option>").join("") + "</select>") +
      '<label class="v270-check"><input type="checkbox" id="fc-useinput"' + (st.useInput ? " checked" : "") + ">" + E(T("Use input field")) + "</label>" +
      (st.useInput
        ? '<textarea id="fc-in" class="v220-ta" rows="5" spellcheck="false" placeholder="' + E(T("Paste or type input here…")) + '">' + E(st.input) + "</textarea>" +
          '<div class="v220-row"><button class="v220-btn" id="fc-load">' + E(T("Load from editor")) + '</button><button class="v220-btn" id="fc-clear">' + E(T("Clear")) + "</button></div>"
        : '<div class="v220-muted" style="font-size:11.5px">' + E(T("Source: selection or active editor tab")) + "</div>") +
      '<div class="v220-row"><button class="v220-btn v220-btn-primary" id="fc-run">' + E(T("Convert")) + "</button>" +
      '<button class="v220-btn" id="fc-new">' + E(T("Open as Tab")) + "</button>" +
      '<button class="v220-btn" id="fc-rep">' + E(T("Replace Tab")) + "</button>" +
      '<button class="v220-btn" id="fc-copy">' + E(T("Copy")) + "</button></div>" +
      '<div id="fc-status"></div>' +
      '<textarea id="fc-out" class="v220-ta" rows="12" readonly spellcheck="false" placeholder="' + E(T("Converted output appears here…")) + '"></textarea></div>';
    const $ = (id) => host.querySelector("#" + id);
    const rerender = () => this.render(host, ctx);
    const source = () => {
      if (st.useInput) return st.input;
      const sel = ctx.getSelection();
      return (typeof sel === "string" ? sel : sel?.text) || ctx.getText();
    };
    const paint = () => {
      $("fc-out").value = st.output;
      const s = $("fc-status");
      s.className = st.err ? "v270-err" : "v270-ok";
      s.textContent = st.err || st.status;
    };
    const run = () => {
      const src = source();
      st.err = ""; st.status = "";
      if (!src.trim()) { st.output = ""; st.err = T("No input to convert."); paint(); return false; }
      try {
        if (st.mode === "enc") { st.output = ENCODINGS[st.enc][1](src); st.status = ENCODINGS[st.enc][0]; }
        else {
          const r = convertData(src, st.from, st.to, { name: st.useInput ? "" : ctx.activeDoc()?.name || "", sort: st.sort, minify: st.minify, indent: st.indent });
          st.output = r.text; st.detected = r.from;
          st.status = FORMATS[r.from].label + " → " + FORMATS[st.to].label;
        }
      } catch (e) { st.output = ""; st.err = T("Error") + ": " + (e.message || e); }
      paint();
      return !st.err;
    };
    host.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => { st.mode = b.dataset.mode; st.output = ""; st.err = ""; st.status = ""; rerender(); });
    $("fc-from")?.addEventListener("change", e => { st.from = e.target.value; run(); });
    $("fc-to")?.addEventListener("change", e => { st.to = e.target.value; run(); });
    $("fc-enc")?.addEventListener("change", e => { st.enc = e.target.value; run(); });
    $("fc-sort")?.addEventListener("change", e => { st.sort = e.target.checked; run(); });
    $("fc-min")?.addEventListener("change", e => { st.minify = e.target.checked; run(); });
    $("fc-swap")?.addEventListener("click", () => {
      const f = st.from === "auto" ? (st.detected || detect(source() || "")) : st.from;
      if (st.useInput && st.output) st.input = st.output;
      st.from = st.to; st.to = f; rerender();
      if (st.useInput) host.querySelector("#fc-run").click();
    });
    $("fc-useinput").onchange = e => { st.useInput = e.target.checked; rerender(); host.querySelector("#fc-in")?.focus(); };
    $("fc-in")?.addEventListener("input", e => { st.input = e.target.value; clearTimeout(st.timer); st.timer = setTimeout(run, 250); });
    $("fc-load")?.addEventListener("click", () => { st.input = ctx.getText(); $("fc-in").value = st.input; run(); });
    $("fc-clear")?.addEventListener("click", () => { st.input = ""; st.output = ""; st.err = ""; st.status = ""; $("fc-in").value = ""; paint(); });
    $("fc-run").onclick = run;
    $("fc-new").onclick = () => { if (run()) ctx.openNewTab("converted." + (st.mode === "data" ? FORMATS[st.to].ext : "txt"), st.output); };
    $("fc-rep").onclick = () => { if (run()) { ctx.setText(st.output); ctx.toast(T("Document converted"), "ok"); } };
    $("fc-copy").onclick = async () => { if (run()) { await navigator.clipboard.writeText(st.output).catch(() => {}); ctx.toast(T("Copied to clipboard"), "ok"); } };
    paint();
  }
});
api.registerCommand("Plugin: Format Converter", () => api.openDockPanel("format-converter", "right"));
api.registerContextMenu({ id: "ctx-format-converter", label: "Convert with Format Converter", target: "editor", action: () => api.openDockPanel("format-converter", "right") });
const FMT_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 3.5C3.5 3.5 3 4 3 5v1.8c0 .7-.4 1.2-1 1.2.6 0 1 .5 1 1.2V11c0 1 .5 1.5 1.5 1.5"/><path d="M11.5 3.5c1 0 1.5.5 1.5 1.5v1.8c0 .7.4 1.2 1 1.2-.6 0-1 .5-1 1.2V11c0 1-.5 1.5-1.5 1.5"/><path d="M6 7h4M8.5 5.5L10 7 8.5 8.5M10 10H6M7.5 8.5L6 10l1.5 1.5"/></svg>';
api.registerToolbarButton({ id: "format-converter", titleKey: "Format Converter", iconSvg: FMT_ICON_SVG, order: 80, onClick: () => api.openDockPanel("format-converter", "right") });
