// HexPad Official Plugin: Local Offline OCR (Docked)
api.registerDockPanel({
  id: "local-ocr",
  title: "Local OCR",
  icon: "👁",
  side: "right",
  defaultSize: 360,
  render(host, ctx) {
    host.innerHTML = `
      <div class="v220-dock-form">
        <div id="ocr-st" class="v220-muted">Checking local OCR engine…</div>
        <div class="v220-row">
          <button class="v220-btn v220-btn-primary" id="ocr-pick">${api.t("Recognize Image…")}</button>
          <button class="v220-btn" id="ocr-dl">${api.t("Download Models")}</button>
        </div>
        <textarea id="ocr-out" class="v220-ta" rows="12" placeholder="Recognized text will appear here…"></textarea>
        <div class="v220-row">
          <button class="v220-btn" id="ocr-tab">${api.t("Open as New Tab")}</button>
        </div>
      </div>
    `;
    const stEl = host.querySelector("#ocr-st");
    const outEl = host.querySelector("#ocr-out");
    const check = async () => {
      try {
        const st = await api.invokeHelper("status", {});
        stEl.textContent = st.engine + " — " + (st.models_ready ? "Models Ready (Offline)" : "Models not downloaded yet (~18 MB)");
      } catch (e) { stEl.textContent = "Helper status: " + String(e); }
    };
    host.querySelector("#ocr-dl").addEventListener("click", async () => {
      stEl.textContent = "Downloading OCR models (~18 MB)…";
      try { await api.invokeHelper("download_models", {}); await check(); ctx.toast("OCR models ready!", "ok"); } catch (e) { stEl.textContent = String(e); }
    });
    host.querySelector("#ocr-pick").addEventListener("click", async () => {
      const p = await api.pickFile("Select Image for OCR", [["Images", ["png", "jpg", "jpeg", "webp", "bmp"]]]);
      if (!p) return;
      stEl.textContent = "Running offline OCR…";
      try {
        const res = await api.invokeHelper("recognize_file", { path: p });
        outEl.value = res.text || "";
        stEl.textContent = "Done in " + res.duration_ms + " ms (" + res.line_count + " lines)";
      } catch (e) { stEl.textContent = String(e); }
    });
    host.querySelector("#ocr-tab").addEventListener("click", () => ctx.openNewTab("ocr-result.txt", outEl.value));
    check();
  }
});
api.registerCommand("Plugin: Local Offline OCR (Docked)", () => api.openDockPanel("local-ocr", "right"));
