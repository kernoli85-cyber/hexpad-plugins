// HexPad Official Plugin: Format Converter (JS, Docked)
function parseIni(src) {
  const out = {}; let cur = out;
  for (const raw of src.split(/\r?\n/)) {
    const l = raw.trim(); if (!l || l.startsWith("#") || l.startsWith(";")) continue;
    const sec = l.match(/^\[(.+)\]$/);
    if (sec) { cur = out[sec[1].trim()] = {}; continue; }
    const idx = l.indexOf("=");
    if (idx > 0) cur[l.slice(0, idx).trim()] = l.slice(idx + 1).trim();
  }
  return out;
}
function toIni(obj) {
  const lines = [];
  for (const [k, v] of Object.entries(obj || {})) {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      lines.push("[" + k + "]");
      for (const [sk, sv] of Object.entries(v)) lines.push(sk + " = " + String(sv));
      lines.push("");
    } else lines.push(k + " = " + String(v));
  }
  return lines.join("\n");
}
api.registerDockPanel({
  id: "format-converter",
  title: "Format Converter",
  icon: "⇄",
  side: "right",
  defaultSize: 360,
  render(host, ctx) {
    host.innerHTML = `
      <div class="v220-dock-form">
        <div class="v220-row">
          <select id="fc-op" class="v220-inp">
            <option value="json-pretty">JSON → Pretty JSON</option>
            <option value="json-min">JSON → Minified JSON</option>
            <option value="json-ini">JSON → INI</option>
            <option value="ini-json">INI → JSON</option>
            <option value="b64-enc">Text → Base64</option>
            <option value="b64-dec">Base64 → Text</option>
            <option value="url-enc">Text → URL-Encoded</option>
            <option value="url-dec">URL-Encoded → Text</option>
          </select>
        </div>
        <div class="v220-row">
          <button class="v220-btn v220-btn-primary" id="fc-run">${api.t("Preview")}</button>
          <button class="v220-btn" id="fc-new">${api.t("Open as Tab")}</button>
          <button class="v220-btn" id="fc-rep">${api.t("Replace Tab")}</button>
        </div>
        <textarea id="fc-out" class="v220-ta" rows="14" readonly placeholder="Converted output appears here…"></textarea>
      </div>
    `;
    const opEl = host.querySelector("#fc-op");
    const outEl = host.querySelector("#fc-out");
    const convert = () => {
      const sel = ctx.getSelection(); const src = (typeof sel === 'string' ? sel : sel?.text) || ctx.getText();
      switch (opEl.value) {
        case "json-pretty": return JSON.stringify(JSON.parse(src), null, 2);
        case "json-min": return JSON.stringify(JSON.parse(src));
        case "json-ini": return toIni(JSON.parse(src));
        case "ini-json": return JSON.stringify(parseIni(src), null, 2);
        case "b64-enc": return btoa(unescape(encodeURIComponent(src)));
        case "b64-dec": return decodeURIComponent(escape(atob(src.trim())));
        case "url-enc": return encodeURIComponent(src);
        case "url-dec": return decodeURIComponent(src);
        default: return src;
      }
    };
    const preview = () => {
      try { outEl.value = convert(); } catch (e) { outEl.value = "Error: " + String(e); }
    };
    host.querySelector("#fc-run").addEventListener("click", preview);
    opEl.addEventListener("change", preview);
    host.querySelector("#fc-new").addEventListener("click", () => {
      try { ctx.openNewTab("converted.txt", convert()); } catch (e) { ctx.toast(String(e), "error"); }
    });
    host.querySelector("#fc-rep").addEventListener("click", () => {
      try { ctx.setText(convert()); ctx.toast("Document converted", "ok"); } catch (e) { ctx.toast(String(e), "error"); }
    });
  }
});
api.registerCommand("Plugin: Format Converter (Docked)", () => api.openDockPanel("format-converter", "right"));

const FMT_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 3.5C3.5 3.5 3 4 3 5v1.8c0 .7-.4 1.2-1 1.2.6 0 1 .5 1 1.2V11c0 1 .5 1.5 1.5 1.5"/><path d="M11.5 3.5c1 0 1.5.5 1.5 1.5v1.8c0 .7.4 1.2 1 1.2-.6 0-1 .5-1 1.2V11c0 1-.5 1.5-1.5 1.5"/><path d="M6 7h4M8.5 5.5L10 7 8.5 8.5M10 10H6M7.5 8.5L6 10l1.5 1.5"/></svg>';
api.registerToolbarButton({ id: "format-converter", titleKey: "Format Converter", iconSvg: FMT_ICON_SVG, order: 80, onClick: () => api.openDockPanel("format-converter", "right") });
