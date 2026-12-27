// HexPad Official Plugin: HTTP / REST Scratchpad (Native Helper, Docked)
api.registerDockPanel({
  id: "http-scratchpad",
  title: "HTTP Scratchpad",
  icon: "🌐",
  side: "right",
  defaultSize: 400,
  render(host, ctx) {
    host.innerHTML = `
      <div class="v220-dock-form">
        <div class="v220-row">
          <select id="ht-method" class="v220-inp v220-inp-sm">
            <option>GET</option><option>POST</option><option>PUT</option><option>PATCH</option><option>DELETE</option><option>HEAD</option>
          </select>
          <input id="ht-url" class="v220-inp" placeholder="https://httpbin.org/get" value="https://httpbin.org/get" />
        </div>
        <textarea id="ht-body" class="v220-ta" rows="4" placeholder="${api.t("Optional JSON request body…")}"></textarea>
        <div class="v220-row">
          <button class="v220-btn v220-btn-primary" id="ht-send">▶ ${api.t("Send Request")}</button>
          <span id="ht-status" class="v220-muted"></span>
        </div>
        <textarea id="ht-resp" class="v220-ta" rows="12" readonly placeholder="${api.t("Response body…")}"></textarea>
      </div>
    `;
    const mEl = host.querySelector("#ht-method");
    const uEl = host.querySelector("#ht-url");
    const bEl = host.querySelector("#ht-body");
    const sEl = host.querySelector("#ht-status");
    const rEl = host.querySelector("#ht-resp");
    host.querySelector("#ht-send").addEventListener("click", async () => {
      sEl.textContent = api.t("Sending…");
      try {
        const res = await api.invokeHelper("send_request", {
          method: mEl.value,
          url: uEl.value.trim(),
          headers: bEl.value.trim() ? [["Content-Type", "application/json"]] : [],
          body: bEl.value.trim() || null,
          timeout_ms: 15000
        });
        sEl.textContent = res.status + " " + res.status_text + " · " + res.duration_ms + " ms · " + api.humanBytes(res.size_bytes);
        try { rEl.value = JSON.stringify(JSON.parse(res.body), null, 2); } catch { rEl.value = res.body; }
      } catch (e) { sEl.textContent = "Error: " + String(e); }
    });
  }
});
api.registerStatusItem({
  id: "http-send-status",
  text: "▶ HTTP",
  title: "Open HTTP / REST Scratchpad",
  when: d => /\.(http|rest)$/i.test(d.name || ""),
  onClick: () => api.openDockPanel("http-scratchpad", "right")
});
api.registerCommand("Plugin: HTTP / REST Scratchpad (Docked)", () => api.openDockPanel("http-scratchpad", "right"));


const HTTP_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="5.8"/><path d="M2.5 8h11M8 2.2c1.8 1.6 2.6 3.7 2.6 5.8S9.8 12.2 8 13.8M8 2.2C6.2 3.8 5.4 5.9 5.4 8s.8 4.2 2.6 5.8"/></svg>';
api.registerMenuItem({ menu: "tools", id: "http-scratchpad", labelKey: "HTTP / REST Scratchpad", icon: "🌐", order: 20, onClick: () => api.openDockPanel("http-scratchpad", "right") });
api.registerToolbarButton({ id: "http-scratchpad", titleKey: "HTTP / REST Scratchpad", iconSvg: HTTP_ICON_SVG, order: 60, onClick: () => api.openDockPanel("http-scratchpad", "right") });
