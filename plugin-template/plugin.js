// HexPad community plugin template: a docked panel that shows statistics of the active document.
api.registerDockPanel({
  id: "my-plugin",
  title: "My Plugin",
  icon: "🧩",
  side: "right",
  defaultSize: 320,
  render(host, ctx) {
    host.innerHTML = `
      <div class="v220-dock-form">
        <button class="v220-btn v220-btn-primary" id="mp-run">Analyze active document</button>
        <div id="mp-out" class="v220-muted">Ready.</div>
      </div>
    `;
    host.querySelector("#mp-run").addEventListener("click", () => {
      const text = ctx.getText ? ctx.getText() : "";
      const lines = text ? text.split(/\r\n|\r|\n/).length : 0;
      const words = (text.match(/\S+/g) || []).length;
      host.querySelector("#mp-out").textContent = `${lines} lines, ${words} words, ${text.length} characters`;
    });
  }
});

api.registerCommand("Plugin: My Plugin (Docked)", () => api.openDockPanel("my-plugin", "right"));
