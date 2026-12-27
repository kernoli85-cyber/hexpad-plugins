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
