// HexPad Official Plugin: Text Toolbox (JS, Docked)
api.registerDockPanel({
  id: "text-toolbox",
  title: "Text Toolbox",
  icon: "✂",
  side: "right",
  defaultSize: 320,
  render(host, ctx) {
    const actions = [
      ["Sort Lines A→Z", s => s.split("\n").sort((a, b) => a.localeCompare(b)).join("\n")],
      ["Sort Lines Z→A", s => s.split("\n").sort((a, b) => b.localeCompare(a)).join("\n")],
      ["Remove Duplicate Lines", s => [...new Set(s.split("\n"))].join("\n")],
      ["Remove Empty Lines", s => s.split("\n").filter(l => l.trim().length > 0).join("\n")],
      ["Trim Line Whitespace", s => s.split("\n").map(l => l.trim()).join("\n")],
      ["UPPERCASE", s => s.toUpperCase()],
      ["lowercase", s => s.toLowerCase()],
      ["Insert UUID v4", s => s + (s.endsWith("\n") || !s ? "" : "\n") + crypto.randomUUID()],
      ["Reverse Lines", s => s.split("\n").reverse().join("\n")],
    ];
    host.innerHTML = `
      <div class="v220-dock-form">
        <div id="tt-stats" class="v220-muted"></div>
        <div class="v220-btn-grid">
          ${actions.map(([label], i) => `<button class="v220-btn" data-i="${i}">${api.esc(label)}</button>`).join("")}
        </div>
      </div>
    `;
    const refreshStats = () => {
      const t = ctx.getText();
      const lines = t ? t.split("\n").length : 0;
      const words = t.trim() ? t.trim().split(/\s+/).length : 0;
      host.querySelector("#tt-stats").textContent = lines + " lines · " + words + " words · " + t.length + " chars";
    };
    host.querySelectorAll("[data-i]").forEach(btn => {
      btn.addEventListener("click", () => {
        const [, fn] = actions[Number(btn.getAttribute("data-i"))];
        ctx.setText(fn(ctx.getText()));
        refreshStats();
        ctx.toast("Applied: " + btn.textContent, "ok");
      });
    });
    refreshStats();
  }
});
api.registerCommand("Plugin: Text Toolbox (Docked)", () => api.openDockPanel("text-toolbox", "right"));

const TXT_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12L5.5 4l3 8M3.5 9.5h4"/><path d="M10.5 7.5c1.2-.8 3-.5 3 1.2V12M13.5 9.8c-1.8 0-3 .6-3 1.5s1 1 2 1 1-.5 1-1"/></svg>';
api.registerToolbarButton({ id: "text-toolbox", titleKey: "Text Toolbox", iconSvg: TXT_ICON_SVG, order: 85, onClick: () => api.openDockPanel("text-toolbox", "right") });
