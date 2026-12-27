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
        <textarea id="ht-body" class="v220-ta" rows="4" placeholder="Optional JSON request body…"></textarea>
        <div class="v220-row">
          <button class="v220-btn v220-btn-primary" id="ht-send">▶ Send Request</button>
          <span id="ht-status" class="v220-muted"></span>
        </div>
        <textarea id="ht-resp" class="v220-ta" rows="12" readonly placeholder="Response body…"></textarea>
      </div>
    `;
    const mEl = host.querySelector("#ht-method");
    const uEl = host.querySelector("#ht-url");
    const bEl = host.querySelector("#ht-body");
    const sEl = host.querySelector("#ht-status");
    const rEl = host.querySelector("#ht-resp");
    host.querySelector("#ht-send").addEventListener("click", async () => {
      sEl.textContent = "Sending…";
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
