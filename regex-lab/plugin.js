// HexPad Official Plugin: Regex Lab (JS, Docked)
const T = (k) => api.t(k);
const TF = (k, v) => api.tf(k, v);
const E = (s) => api.esc(s);
const selText = (ctx) => { const s = ctx.getSelection(); return (typeof s === "string" ? s : s?.text) || ""; };
const copyText = async (s) => { try { await navigator.clipboard.writeText(s); api.toast(T("Copied to clipboard"), "ok"); } catch (e) { api.toast(String(e), "error"); } };

const PRESETS = [
  ["E-mail", "[\\w.+-]+@[\\w-]+\\.[\\w.-]+"], ["URL", "https?://[^\\s\"'<>]+"], ["IPv4", "\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b"],
  ["Date (ISO)", "\\b(\\d{4})-(\\d{2})-(\\d{2})\\b"], ["Time", "\\b\\d{1,2}:\\d{2}(?::\\d{2})?\\b"], ["Number", "-?\\b\\d+(?:\\.\\d+)?\\b"],
  ["Hex color", "#[0-9a-fA-F]{6}\\b|#[0-9a-fA-F]{3}\\b"], ["UUID", "\\b[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}\\b"],
  ["HTML tag", "</?([a-zA-Z][\\w-]*)[^>]*>"], ["Key = value", "^\\s*([\\w.-]+)\\s*=\\s*(.*)$"], ["Trailing whitespace", "[ \\t]+$"],
  ["Duplicate word", "\\b(\\w+)\\s+\\1\\b"], ["Identifier", "\\b[A-Za-z_]\\w*\\b"],
];
const CHEAT = [[".", "any char"], ["\\d", "digit"], ["\\w", "word char"], ["\\s", "whitespace"], ["^ $", "start / end"], ["\\b", "word boundary"], ["* + ?", "0+, 1+, 0-1"], ["{2,4}", "2 to 4"], ["(…)", "group"], ["(?<n>…)", "named group"], ["a|b", "or"], ["[a-z]", "set"]];
const st = { pat: "\\b[A-Za-z_]\\w*\\b", flags: "gm", rep: "", own: false, text: "", saved: [], loaded: false, hits: [] };

api.registerDockPanel({
  id: "regex-lab", title: "Regex Lab", icon: "🔎", side: "right", defaultSize: 380,
  render(host, ctx) {
    const rerender = () => this.render(host, ctx);
    if (!st.loaded) { st.loaded = true; api.storage.get("saved", []).then(s => { if (Array.isArray(s) && s.length) { st.saved = s; if (host.isConnected) rerender(); } }); }
    host.innerHTML = '<div class="v220-dock-form">' +
      '<div class="v220-row"><select id="rx-preset" class="v220-inp"><option value="">' + E(T("Presets…")) + "</option>" +
      st.saved.map((p, i) => '<option value="s' + i + '">★ ' + E(p[0]) + "</option>").join("") +
      PRESETS.map((p, i) => '<option value="p' + i + '">' + E(T(p[0])) + "</option>").join("") + "</select>" +
      '<button class="v220-btn" id="rx-save" title="' + E(T("Save pattern")) + '">★</button>' +
      '<button class="v220-btn" id="rx-del" title="' + E(T("Delete saved pattern")) + '">✕</button></div>' +
      '<label class="v220-lbl">' + E(T("Pattern")) + '</label><input id="rx-pat" class="v220-inp" spellcheck="false" style="font-family:var(--mono)" value="' + E(st.pat) + '">' +
      '<div class="v220-row">' + ["g", "i", "m", "s", "u"].map(f => '<label class="v270-check"><input type="checkbox" data-flag="' + f + '"' + (st.flags.includes(f) ? " checked" : "") + ">" + f + "</label>").join("") + "</div>" +
      '<label class="v220-lbl">' + E(T("Replacement (optional)")) + '</label><input id="rx-rep" class="v220-inp" spellcheck="false" placeholder="$1" value="' + E(st.rep) + '">' +
      '<label class="v270-check"><input type="checkbox" id="rx-own"' + (st.own ? " checked" : "") + ">" + E(T("Use own test text")) + "</label>" +
      (st.own ? '<textarea id="rx-text" class="v220-ta" rows="5" spellcheck="false">' + E(st.text) + "</textarea>" : "") +
      '<div class="v220-row"><button class="v220-btn v220-btn-primary" id="rx-run">' + E(T("Test")) + "</button>" +
      '<button class="v220-btn" id="rx-apply">' + E(T("Replace in Tab")) + "</button>" +
      '<button class="v220-btn" id="rx-extract">' + E(T("Extract matches")) + "</button>" +
      '<button class="v220-btn" id="rx-find">' + E(T("Find in editor")) + "</button></div>" +
      '<div id="rx-status" class="v220-muted"></div><pre id="rx-hl" class="v270-pre"></pre>' +
      '<pre id="rx-prev" class="v270-pre" style="display:none"></pre>' +
      '<div id="rx-matches" class="v220-list" data-no-i18n></div>' +
      '<details class="v270-sec"><summary>' + E(T("Cheat sheet")) + "</summary>" + CHEAT.map(c => "<div style=\"font-size:11.5px\"><code>" + E(c[0]) + "</code> — " + E(T(c[1])) + "</div>").join("") + "</details></div>";
    const $ = (id) => host.querySelector("#" + id);
    const src = () => st.own ? st.text : ctx.getText();
    const run = () => {
      const s = src(); const status = $("rx-status");
      try {
        if (!st.pat) { status.textContent = T("Enter a pattern."); $("rx-hl").textContent = ""; $("rx-matches").innerHTML = ""; return; }
        const rx = new RegExp(st.pat, st.flags.includes("g") ? st.flags : st.flags + "g");
        const hits = []; let m; let line = 1, last = 0;
        while ((m = rx.exec(s)) !== null && hits.length < 1000) {
          for (let i = last; i < m.index; i++) if (s.charCodeAt(i) === 10) line++;
          last = m.index;
          hits.push({ i: m.index, line, text: m[0], groups: m.slice(1), named: m.groups });
          if (m[0].length === 0) rx.lastIndex++;
          if (!st.flags.includes("g")) break;
        }
        st.hits = hits;
        status.className = "v220-muted";
        status.textContent = TF("{n} matches", { n: hits.length }) + (hits.length === 1000 ? " (max)" : "");
        const lim = Math.min(s.length, 20000); let h = "", p = 0;
        for (const x of hits) { if (x.i >= lim) break; h += E(s.slice(p, x.i)) + "<mark>" + E(x.text) + "</mark>"; p = x.i + x.text.length; }
        $("rx-hl").innerHTML = h + E(s.slice(p, Math.max(p, lim)));
        const prev = $("rx-prev");
        prev.style.display = st.rep ? "" : "none";
        if (st.rep) prev.textContent = s.slice(0, 20000).replace(new RegExp(st.pat, st.flags), st.rep.replace(/\\n/g, "\n").replace(/\\t/g, "\t"));
        $("rx-matches").innerHTML = hits.slice(0, 200).map((x, k) => '<div class="v220-list-item" data-k="' + k + '"><span class="v220-badge">L' + x.line + "</span> <code>" + E(x.text.slice(0, 80)) + "</code>" +
          (x.groups.length ? ' <span class="v220-muted">[' + (x.named ? Object.entries(x.named).map(([n, v]) => E(n + "=" + (v ?? ""))).join(", ") : x.groups.map((g, gi) => "$" + (gi + 1) + "=" + E(g ?? "")).join(", ")) + "]</span>" : "") + "</div>").join("");
        $("rx-matches").querySelectorAll("[data-k]").forEach(el => el.onclick = () => { const x = hits[+el.dataset.k]; if (!st.own) ctx.selectRange ? ctx.selectRange(x.i, x.i + x.text.length) : ctx.gotoLine(x.line); });
      } catch (e) { status.className = "v270-err"; status.textContent = T("Regex error") + ": " + e.message; $("rx-matches").innerHTML = ""; $("rx-hl").textContent = ""; st.hits = []; }
    };
    $("rx-preset").onchange = e => {
      const v = e.target.value; if (!v) return;
      const p = v[0] === "s" ? st.saved[+v.slice(1)] : PRESETS[+v.slice(1)];
      st.pat = p[1]; if (p[2]) st.flags = p[2]; if (p[3] !== undefined) st.rep = p[3];
      rerender();
    };
    $("rx-save").onclick = () => { const n = st.pat.slice(0, 30); if (!n) return; st.saved = st.saved.filter(p => p[1] !== st.pat); st.saved.unshift([n, st.pat, st.flags, st.rep]); api.storage.set("saved", st.saved); rerender(); };
    $("rx-del").onclick = () => { const i = st.saved.findIndex(p => p[1] === st.pat); if (i < 0) { ctx.toast(T("Select a saved pattern first."), "warn"); return; } st.saved.splice(i, 1); api.storage.set("saved", st.saved); rerender(); };
    $("rx-pat").oninput = e => { st.pat = e.target.value; run(); };
    $("rx-rep").oninput = e => { st.rep = e.target.value; run(); };
    host.querySelectorAll("[data-flag]").forEach(c => c.onchange = () => { st.flags = [...host.querySelectorAll("[data-flag]:checked")].map(x => x.dataset.flag).join(""); run(); });
    $("rx-own").onchange = e => { st.own = e.target.checked; if (st.own && !st.text) st.text = selText(ctx); rerender(); };
    $("rx-text")?.addEventListener("input", e => { st.text = e.target.value; run(); });
    $("rx-run").onclick = run;
    $("rx-apply").onclick = () => {
      try {
        const rx = new RegExp(st.pat, st.flags); const r = st.rep.replace(/\\n/g, "\n").replace(/\\t/g, "\t");
        if (st.own) { st.text = st.text.replace(rx, r); rerender(); } else ctx.setText(ctx.getText().replace(rx, r));
        ctx.toast(T("Regex replacement applied"), "ok");
      } catch (e) { ctx.toast(e.message, "error"); }
    };
    $("rx-extract").onclick = () => { if (st.hits.length) ctx.openNewTab("matches.txt", st.hits.map(h => h.text).join("\n")); };
    $("rx-find").onclick = () => ctx.openFindWithPattern?.(st.pat, true);
    run();
  }
});
api.registerContextMenu({ id: "ctx-regex-lab", label: "Test in Regex Lab", target: "editor", action: () => api.openDockPanel("regex-lab", "right") });
api.registerCommand("Plugin: Regex Lab", () => api.openDockPanel("regex-lab", "right"));
const REGEX_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="4" cy="11.5" r="1.2" fill="currentColor"/><path d="M10.5 3.5v6M7.9 5l5.2 3M13.1 5l-5.2 3"/></svg>';
api.registerToolbarButton({ id: "regex-lab", titleKey: "Regex Lab", iconSvg: REGEX_ICON_SVG, order: 70, onClick: () => api.openDockPanel("regex-lab", "right") });
