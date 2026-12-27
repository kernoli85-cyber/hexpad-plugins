// HexPad Official Plugin: Local Offline OCR v2.5.0 (Docked + Toolbar Quick-Button + Drag&Drop/Paste)
const OCR_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5V3a1 1 0 0 1 1-1h2M11 2h2a1 1 0 0 1 1 1v2M14 11v2a1 1 0 0 1-1 1h-2M5 14H3a1 1 0 0 1-1-1v-2"/><path d="M5 6h6M5 9h6M5 12h4"/></svg>';

api.registerDockPanel({
  id: "local-ocr",
  title: api.t("Local OCR"),
  icon: "👁",
  side: "right",
  defaultSize: 380,
  render(host, ctx) {
    host.innerHTML = `
      <div class="v220-dock-form" id="ocr-root">
        <div id="ocr-st" class="v220-muted" style="padding:6px 8px;border:1px solid var(--border);border-radius:5px;background:var(--panel)">${api.t("Checking local OCR engine…")}</div>
        <div class="v220-row">
          <button type="button" class="v220-btn v220-btn-primary" id="ocr-pick">${api.t("Recognize Image…")}</button>
          <button type="button" class="v220-btn" id="ocr-dl">${api.t("Download Models")}</button>
        </div>
        <div id="ocr-drop" class="v220-empty-sm" style="cursor:pointer;user-select:none">
          ${api.t("Drop an image here, paste a screenshot (Ctrl+V), or click to pick a file…")}
        </div>
        <input type="file" id="ocr-file-inp" accept="image/png,image/jpeg,image/webp,image/bmp" style="display:none" />
        <textarea id="ocr-out" class="v220-ta" style="flex:1 1 160px;min-height:140px" placeholder="${api.t("Recognized text will appear here…")}"></textarea>
        <div class="v220-row">
          <button type="button" class="v220-btn v220-btn-primary" id="ocr-tab">${api.t("Open as New Tab")}</button>
          <button type="button" class="v220-btn" id="ocr-copy">${api.t("Copy")}</button>
          <button type="button" class="v220-btn" id="ocr-insert">${api.t("Insert at Cursor")}</button>
        </div>
      </div>
    `;

    const stEl = host.querySelector("#ocr-st");
    const outEl = host.querySelector("#ocr-out");
    const dlBtn = host.querySelector("#ocr-dl");
    const pickBtn = host.querySelector("#ocr-pick");
    const dropEl = host.querySelector("#ocr-drop");
    const fileInp = host.querySelector("#ocr-file-inp");

    const check = async () => {
      try {
        const st = await api.invokeHelper("status", {});
        const totalSz = (st.detection_size || 0) + (st.recognition_size || 0);
        if (st.models_ready) {
          stEl.innerHTML = `<strong style="color:var(--accent)">● ${api.t("Models Ready (Offline)")}</strong><br><span>${api.esc(st.engine)} · ${api.humanBytes(totalSz)}</span>`;
          dlBtn.textContent = api.t("Re-download Models");
        } else {
          stEl.innerHTML = `<strong>○ ${api.t("Models not downloaded yet (~12 MB)")}</strong><br><span>${api.esc(st.engine)}</span>`;
          dlBtn.textContent = api.t("Download Models");
        }
      } catch (e) {
        stEl.textContent = api.t("Helper status:") + " " + String(e);
      }
    };

    const showResult = (res) => {
      outEl.value = res.text || "";
      const ms = res.elapsed_ms ?? res.duration_ms ?? 0;
      const lines = res.line_count ?? (Array.isArray(res.lines) ? res.lines.length : 0);
      const words = res.word_count ?? 0;
      stEl.innerHTML = `<strong style="color:var(--accent)">✓ ${api.t("OCR complete")}</strong> · ${ms} ms · ${lines} ${api.t("lines")} · ${words} ${api.t("words")} (${res.width || 0}×${res.height || 0})`;
    };

    const recognizeBase64 = async (dataUrl, label) => {
      stEl.textContent = api.t("Running offline OCR…") + (label ? " (" + label + ")" : "");
      try {
        const res = await api.invokeHelper("recognize_base64", { base64_data: dataUrl });
        showResult(res);
      } catch (e) {
        stEl.textContent = String(e);
        ctx.toast(String(e), "error");
      }
    };

    const readBlobFile = (file) => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") void recognizeBase64(reader.result, file.name);
      };
      reader.readAsDataURL(file);
    };

    dlBtn.addEventListener("click", async () => {
      dlBtn.disabled = true;
      stEl.textContent = api.t("Downloading OCR models (~12 MB)…");
      try {
        await api.invokeHelper("download_models", {});
        await check();
        ctx.toast(api.t("OCR models ready!"), "ok");
      } catch (e) {
        stEl.textContent = String(e);
        ctx.toast(String(e), "error");
      } finally {
        dlBtn.disabled = false;
      }
    });

    const pickAndRun = async () => {
      const p = await api.pickFile(api.t("Select Image for OCR"), [["Images", ["png", "jpg", "jpeg", "webp", "bmp"]]]);
      if (!p) {
        if (typeof window.__TAURI_INTERNALS__ === "undefined") fileInp.click();
        return;
      }
      stEl.textContent = api.t("Running offline OCR…");
      try {
        const res = await api.invokeHelper("recognize_file", { path: p });
        showResult(res);
      } catch (e) {
        stEl.textContent = String(e);
        ctx.toast(String(e), "error");
      }
    };

    pickBtn.addEventListener("click", pickAndRun);
    dropEl.addEventListener("click", pickAndRun);
    fileInp.addEventListener("change", () => { if (fileInp.files?.[0]) readBlobFile(fileInp.files[0]); fileInp.value = ""; });

    dropEl.addEventListener("dragover", (e) => { e.preventDefault(); dropEl.style.borderColor = "var(--accent)"; });
    dropEl.addEventListener("dragleave", () => { dropEl.style.borderColor = ""; });
    dropEl.addEventListener("drop", (e) => {
      e.preventDefault();
      dropEl.style.borderColor = "";
      const f = e.dataTransfer?.files?.[0];
      if (f) readBlobFile(f);
    });

    host.addEventListener("paste", (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const it of items) {
        if (it.type.startsWith("image/")) {
          e.preventDefault();
          const f = it.getAsFile();
          if (f) readBlobFile(f);
          break;
        }
      }
    });

    host.querySelector("#ocr-tab").addEventListener("click", () => {
      ctx.openNewTab("ocr-result.txt", outEl.value);
    });
    host.querySelector("#ocr-copy").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(outEl.value); ctx.toast(api.t("Copied to clipboard"), "ok"); } catch { /* ignore */ }
    });
    host.querySelector("#ocr-insert").addEventListener("click", () => {
      if (ctx.insertAtCursor) ctx.insertAtCursor(outEl.value);
      else if (ctx.replaceSelection) ctx.replaceSelection(outEl.value);
      else ctx.openNewTab("ocr-result.txt", outEl.value);
    });

    check();
  }
});

api.registerToolbarButton({
  id: "local-ocr",
  titleKey: "OCR from Image / Screenshot…",
  iconSvg: OCR_ICON_SVG,
  order: 10,
  onClick: () => api.openDockPanel("local-ocr", "right"),
});

api.registerMenuItem({
  menu: "tools",
  id: "ocr-open",
  labelKey: "OCR from Image / Screenshot…",
  icon: "👁",
  order: 10,
  onClick: () => api.openDockPanel("local-ocr", "right"),
});

api.registerCommand("Plugin: Local Offline OCR (Docked)", () => api.openDockPanel("local-ocr", "right"));
