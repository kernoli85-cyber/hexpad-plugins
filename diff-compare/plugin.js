// HexPad Official Plugin: Diff & Compare (JS, Docked)
const T = (k) => api.t(k);
const TF = (k, v) => api.tf(k, v);
const E = (s) => api.esc(s);
const selText = (ctx) => { const s = ctx.getSelection(); return (typeof s === "string" ? s : s?.text) || ""; };
const copyText = async (s) => { try { await navigator.clipboard.writeText(s); api.toast(T("Copied to clipboard"), "ok"); } catch (e) { api.toast(String(e), "error"); } };

function diffLines(a, b) {
  let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let ea = a.length, eb = b.length; while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
  const A = a.slice(s, ea), B = b.slice(s, eb), n = A.length, m = B.length;
  const ops = [];
  for (let i = 0; i < s; i++) ops.push([" ", i, i]);
  if (n * m > 16e6) throw new Error(T("Documents are too large to compare"));
  // Myers O(ND)
  const max = n + m; const off = max + 1; const v = new Int32Array(2 * max + 3); const trace = [];
  outer: for (let d = 0; d <= max; d++) {
    trace.push(v.slice(off - d - 1, off + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = (k === -d || (k !== d && v[off + k - 1] < v[off + k + 1])) ? v[off + k + 1] : v[off + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && A[x] === B[y]) { x++; y++; }
      v[off + k] = x;
      if (x >= n && y >= m) break outer;
    }
    if (d > 20000) throw new Error(T("Documents differ too much to compare"));
  }
  const mid = []; let x = n, y = m;
  for (let d = trace.length - 1; d >= 0; d--) {
    const tv = trace[d]; const g = (k) => tv[k + d + 1]; const k = x - y;
    const pk = (k === -d || (k !== d && g(k - 1) < g(k + 1))) ? k + 1 : k - 1;
    const px = d === 0 ? 0 : g(pk), py = d === 0 ? 0 : px - pk;
    while (x > px && y > py) { mid.push([" ", s + x - 1, s + y - 1]); x--; y--; }
    if (d > 0) { if (x === px) mid.push(["+", s + x, s + y - 1]); else mid.push(["-", s + x - 1, s + y]); }
    x = px; y = py;
  }
  mid.reverse(); for (const o of mid) ops.push(o);
  for (let i = ea, j = eb; i < a.length; i++, j++) ops.push([" ", i, j]);
  return ops;
}
const st = { left: null, right: null, ws: false, ic: false, only: true, ctxN: 2, file: null, res: null };
api.registerDockPanel({
  id: "diff-compare", title: "Diff & Compare", icon: "±", side: "bottom", defaultSize: 300,
  render(host, ctx) {
    const rerender = () => this.render(host, ctx);
    const docs = ctx.listDocs();
    const all = st.file ? [...docs, { id: "file", name: "📄 " + st.file.name }] : docs;
    const act = ctx.activeDoc()?.id;
    if (!all.some(d => d.id === st.left)) st.left = docs.find(d => d.id === act)?.id ?? all[0]?.id ?? null;
    if (!all.some(d => d.id === st.right)) st.right = all.find(d => d.id !== st.left)?.id ?? st.left;
    const opts = (cur) => all.map(d => '<option value="' + d.id + '"' + (d.id === cur ? " selected" : "") + ">" + E(d.name) + "</option>").join("");
    const text = (id) => id === "file" ? st.file.text : ctx.getDocText(id);
    const name = (id) => all.find(d => d.id === id)?.name || "";
    const r = st.res;
    host.innerHTML = '<div class="v220-dock-form"><div class="v220-row v270-wrap"><select id="dc-l" class="v220-inp" style="max-width:220px">' + opts(st.left) + '</select><button class="v220-btn" id="dc-swap" title="' + E(T("Swap")) + '">⇄</button><select id="dc-r" class="v220-inp" style="max-width:220px">' + opts(st.right) + '</select><button class="v220-btn" id="dc-file">' + E(T("File…")) + '</button><button class="v220-btn v220-btn-primary" id="dc-run">' + E(T("Compare")) + "</button>" +
      '<label class="v270-check"><input type="checkbox" id="dc-ws"' + (st.ws ? " checked" : "") + ">" + E(T("Ignore whitespace")) + '</label><label class="v270-check"><input type="checkbox" id="dc-ic"' + (st.ic ? " checked" : "") + ">" + E(T("Ignore case")) + '</label><label class="v270-check"><input type="checkbox" id="dc-only"' + (st.only ? " checked" : "") + ">" + E(T("Changes only")) + "</label>" +
      (r && !r.err ? '<span class="v220-muted">+' + r.add + " / −" + r.del + '</span><button class="v220-btn" id="dc-patch">' + E(T("Open as patch")) + "</button>" : "") + "</div>" +
      (r ? (r.err ? '<div class="v270-err">' + E(r.err) + "</div>" : (!r.add && !r.del) ? '<div class="v270-ok">' + E(T("No differences")) + "</div>" : '<pre id="dc-out" class="v270-pre" data-no-i18n style="max-height:none;white-space:pre">' + r.html + "</pre>") : '<div class="v220-empty-sm">' + E(T("Choose two documents and press Compare.")) + "</div>") + "</div>";
    const on = (id, ev, fn) => { const el = host.querySelector("#" + id); if (el) el[ev] = fn; };
    const idv = (v) => v === "file" ? v : +v;
    on("dc-l", "onchange", e => st.left = idv(e.target.value));
    on("dc-r", "onchange", e => st.right = idv(e.target.value));
    on("dc-swap", "onclick", () => { [st.left, st.right] = [st.right, st.left]; run(); });
    on("dc-ws", "onchange", e => { st.ws = e.target.checked; if (st.res) run(); });
    on("dc-ic", "onchange", e => { st.ic = e.target.checked; if (st.res) run(); });
    on("dc-only", "onchange", e => { st.only = e.target.checked; if (st.res) run(); });
    on("dc-file", "onclick", async () => { const f = await api.importText(T("Choose file to compare")); if (f) { st.file = f; st.right = "file"; rerender(); } });
    const run = () => {
      if (st.left == null || st.right == null) return;
      const a = text(st.left).split(/\r?\n/), b = text(st.right).split(/\r?\n/);
      const norm = (l) => { if (st.ws) l = l.replace(/\s+/g, " ").trim(); return st.ic ? l.toLowerCase() : l; };
      try {
        const ops = diffLines(a.map(norm), b.map(norm));
        const add = ops.filter(o => o[0] === "+").length, del = ops.filter(o => o[0] === "-").length;
        const keep = new Uint8Array(ops.length);
        if (!st.only) keep.fill(1); else ops.forEach((o, i) => { if (o[0] !== " ") for (let j = Math.max(0, i - st.ctxN); j <= Math.min(ops.length - 1, i + st.ctxN); j++) keep[j] = 1; });
        let html = "", gap = false, shown = 0;
        for (let i = 0; i < ops.length && shown < 5000; i++) {
          if (!keep[i]) { if (!gap) html += '<span class="v220-muted" style="display:block">⋯</span>'; gap = true; continue; }
          gap = false; shown++;
          const [t, x, y] = ops[i];
          const line = t === "+" ? b[y] : a[x];
          const ln = (t === "+" ? "     " : String(x + 1).padStart(5)) + " " + (t === "-" ? "     " : String(y + 1).padStart(5));
          html += '<span class="' + (t === "+" ? "v270-diff-add" : t === "-" ? "v270-diff-del" : "") + '" style="display:block"><span class="v220-muted">' + ln + "</span> " + t + " " + E(line) + "</span>";
        }
        st.res = { add, del, html, ops, a, b, ln: name(st.left), rn: name(st.right) };
      } catch (e) { st.res = { err: e.message || String(e) }; }
      rerender();
    };
    on("dc-run", "onclick", run);
    on("dc-patch", "onclick", () => {
      const { ops, a, b } = r; const out = ["--- " + r.ln, "+++ " + r.rn];
      let i = 0;
      while (i < ops.length) {
        if (ops[i][0] === " ") { i++; continue; }
        let s = Math.max(0, i - 3), e = i;
        while (e < ops.length) { let j = e; while (j < ops.length && ops[j][0] !== " ") j++; let k = j; while (k < ops.length && ops[k][0] === " " && k - j < 7) k++; if (k < ops.length && ops[k][0] !== " " && k - j < 7) { e = k; continue; } e = Math.min(ops.length, j + 3); break; }
        const h = ops.slice(s, e); const ac = h.filter(o => o[0] !== "+").length, bc = h.filter(o => o[0] !== "-").length;
        out.push("@@ -" + (h[0][1] + (ac ? 1 : 0)) + "," + ac + " +" + (h[0][2] + (bc ? 1 : 0)) + "," + bc + " @@");
        for (const [t, x, y] of h) out.push(t + (t === "+" ? b[y] : a[x]));
        i = e;
      }
      ctx.openNewTab("changes.diff", out.join("\n") + "\n");
    });
  }
});
api.registerCommand("Plugin: Diff & Compare", () => api.openDockPanel("diff-compare", "bottom"));
api.registerToolbarButton({ id: "diff-compare", titleKey: "Diff & Compare", iconSvg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2.5" width="5" height="11" rx="1"/><rect x="9" y="2.5" width="5" height="11" rx="1"/><path d="M3.5 6h2M4.5 5v2M10.5 9h2"/></svg>', order: 96, onClick: () => api.openDockPanel("diff-compare", "bottom") });
