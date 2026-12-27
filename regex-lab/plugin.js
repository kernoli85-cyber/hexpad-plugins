// HexPad Official Plugin: Regex Lab (JS, Docked)
api.registerDockPanel({
  id: "regex-lab",
  title: "Regex Lab",
  icon: "🔎",
  side: "right",
  defaultSize: 360,
  render(host, ctx) {
    host.innerHTML = `
      <div class="v220-dock-form">
        <label class="v220-lbl">${api.t("Pattern")}</label>
        <div class="v220-row">
          <input id="rx-pat" class="v220-inp" placeholder="(\\w+)@(\\w+\\.\\w+)" value="\\b[A-Za-z_][A-Za-z0-9_]*\\b" />
          <input id="rx-flags" class="v220-inp v220-inp-sm" value="gm" title="Flags (g, i, m, s, u)" />
        </div>
        <label class="v220-lbl">${api.t("Replacement (optional)")}</label>
        <input id="rx-rep" class="v220-inp" placeholder="$1" />
        <div class="v220-row">
          <button class="v220-btn v220-btn-primary" id="rx-run">${api.t("Test on Active Tab")}</button>
          <button class="v220-btn" id="rx-apply">${api.t("Replace in Tab")}</button>
        </div>
        <div id="rx-status" class="v220-muted">Ready — tests against the active editor document.</div>
        <div id="rx-matches" class="v220-list"></div>
      </div>
    `;
    const patEl = host.querySelector("#rx-pat");
    const flagsEl = host.querySelector("#rx-flags");
    const repEl = host.querySelector("#rx-rep");
    const statusEl = host.querySelector("#rx-status");
    const listEl = host.querySelector("#rx-matches");
    const run = () => {
      const src = ctx.getText();
      try {
        const flags = flagsEl.value.includes("g") ? flagsEl.value : flagsEl.value + "g";
        const rx = new RegExp(patEl.value, flags);
        const hits = [];
        let m;
        while ((m = rx.exec(src)) !== null && hits.length < 200) {
          const line = src.slice(0, m.index).split("\n").length;
          hits.push({ line, text: m[0], groups: m.slice(1) });
          if (m[0].length === 0) rx.lastIndex++;
        }
        statusEl.textContent = hits.length + " match" + (hits.length === 1 ? "" : "es") + (hits.length === 200 ? " (capped at 200)" : "");
        listEl.innerHTML = hits.map((h, i) =>
          `<div class="v220-list-item" data-line="${h.line}"><span class="v220-badge">L${h.line}</span> <code>${api.esc(h.text.slice(0, 80))}</code>${h.groups.length ? ` <span class="v220-muted">[${h.groups.map(g => api.esc(String(g ?? ""))).join(", ")}]</span>` : ""}</div>`
        ).join("") || '<div class="v220-empty-sm">No matches found.</div>';
        listEl.querySelectorAll("[data-line]").forEach(el => {
          el.addEventListener("click", () => ctx.gotoLine(Number(el.getAttribute("data-line"))));
        });
      } catch (e) {
        statusEl.textContent = "Regex error: " + String(e);
        listEl.innerHTML = "";
      }
    };
    host.querySelector("#rx-run").addEventListener("click", run);
    patEl.addEventListener("input", run);
    flagsEl.addEventListener("input", run);
    host.querySelector("#rx-apply").addEventListener("click", () => {
      try {
        const rx = new RegExp(patEl.value, flagsEl.value);
        ctx.setText(ctx.getText().replace(rx, repEl.value));
        ctx.toast("Regex replacement applied", "ok");
        run();
      } catch (e) { ctx.toast(String(e), "error"); }
    });
    run();
  }
});
api.registerContextMenu({
  id: "ctx-regex-lab",
  label: "Test in Regex Lab (Docked)",
  target: "editor",
  action: () => api.openDockPanel("regex-lab", "right")
});
api.registerCommand("Plugin: Regex Lab (Docked)", () => api.openDockPanel("regex-lab", "right"));


const REGEX_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="4" cy="11.5" r="1.2" fill="currentColor"/><path d="M10.5 3.5v6M7.9 5l5.2 3M13.1 5l-5.2 3"/></svg>';
api.registerMenuItem({ menu: "tools", id: "regex-lab", labelKey: "Regex Lab", icon: "🔎", order: 30, onClick: () => api.openDockPanel("regex-lab", "right") });
api.registerToolbarButton({ id: "regex-lab", titleKey: "Regex Lab", iconSvg: REGEX_ICON_SVG, order: 70, onClick: () => api.openDockPanel("regex-lab", "right") });
