// HexPad Official Modular Plugin: Local Offline OCR v2.6.0
// 100% Cross-Platform Offline Neural OCR (PP-OCRv5 Latin + ocrs DBNet) + RAM-only Screen Snipping

const OCR_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2"/><path d="M8 10h8M8 14h5"/></svg>';

let activeSnipRunner = null;

api.registerDockPanel({
  id: "local-ocr",
  title: api.t("Local Offline OCR"),
  icon: "👁",
  side: "right",
  render(host, ctx) {
    host.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:8px;height:100%">
        <div id="ocr-status" class="v220-muted" style="font-size:11.5px;line-height:1.45">${api.t("Checking local OCR engine…")}</div>
        <div class="v220-row" style="flex-wrap:wrap;gap:6px">
          <button id="ocr-snip" class="v220-btn primary" title="${api.t("Capture screen region directly into RAM (no file saved)")}">✂ ${api.t("Screen Snip (RAM)")}</button>
          <button id="ocr-pick" class="v220-btn">${api.t("Pick Image…")}</button>
          <button id="ocr-dl" class="v220-btn" style="display:none">${api.t("Download Models (~10 MB)")}</button>
        </div>
        <label style="display:flex;align-items:center;gap:6px;font-size:11.5px;cursor:pointer;user-select:none">
          <input id="ocr-autocopy" type="checkbox" checked />
          <span>${api.t("Auto-copy OCR result to clipboard")}</span>
        </label>
        <input id="ocr-file" type="file" accept="image/png,image/jpeg,image/webp,image/bmp" style="display:none" />
        <div id="ocr-drop" style="border:1.5px dashed var(--border);border-radius:8px;padding:12px;text-align:center;cursor:pointer;font-size:12px;color:var(--muted)">
          ${api.t("Drop an image here, click to browse, or press Ctrl+V to paste a screenshot")}
        </div>
        <div id="ocr-preview-wrap" style="display:none;max-height:130px;overflow:hidden;border:1px solid var(--border);border-radius:6px;background:var(--panel);text-align:center">
          <img id="ocr-preview" style="max-width:100%;max-height:126px;object-fit:contain;vertical-align:middle" />
        </div>
        <textarea id="ocr-out" class="v220-input" style="flex:1;min-height:140px;font-family:var(--mono);font-size:12px;resize:none" placeholder="${api.t("Recognized text will appear here…")}"></textarea>
        <div class="v220-row" style="flex-wrap:wrap;gap:6px">
          <button id="ocr-tab" class="v220-btn primary">${api.t("Open in New Tab")}</button>
          <button id="ocr-copy" class="v220-btn">${api.t("Copy")}</button>
          <button id="ocr-insert" class="v220-btn">${api.t("Insert at Cursor")}</button>
          <button id="ocr-clear" class="v220-btn">${api.t("Clear")}</button>
        </div>
      </div>
    `;

    const stEl = host.querySelector("#ocr-status");
    const snipBtn = host.querySelector("#ocr-snip");
    const pickBtn = host.querySelector("#ocr-pick");
    const dlBtn = host.querySelector("#ocr-dl");
    const autoCopyEl = host.querySelector("#ocr-autocopy");
    const fileInp = host.querySelector("#ocr-file");
    const dropEl = host.querySelector("#ocr-drop");
    const prevWrap = host.querySelector("#ocr-preview-wrap");
    const prevImg = host.querySelector("#ocr-preview");
    const outEl = host.querySelector("#ocr-out");

    const showResult = async (res) => {
      outEl.value = res.text || "";
      const extras = [];
      if (res.dark_mode_inverted) extras.push("Dark-Mode Invert");
      if (res.scale_factor && res.scale_factor > 1.05) extras.push(res.scale_factor.toFixed(1) + "×");
      const meta = extras.length ? " · " + extras.join(" · ") : "";
      stEl.textContent = `${res.engine_used}${meta} · ${res.line_count} ${api.t("lines")} · ${res.word_count} ${api.t("words")} · ${res.elapsed_ms} ms`;
      if (autoCopyEl.checked && outEl.value) {
        try {
          await navigator.clipboard.writeText(outEl.value);
          ctx.toast(api.t("OCR complete & copied to clipboard"), "ok");
          return;
        } catch { /* fallback toast below */ }
      }
      ctx.toast(`${api.t("OCR complete")}: ${res.word_count} ${api.t("words")}`, "ok");
    };

    const check = async () => {
      try {
        const s = await api.invokeHelper("status", {});
        if (s.models_ready && s.latin_rec_ready) {
          stEl.textContent = `✓ ${s.engine} (${(s.detection_size / 1e6).toFixed(1)} + ${(s.recognition_size / 1e6).toFixed(1)} MB)`;
          dlBtn.style.display = "none";
        } else if (s.models_ready && !s.latin_rec_ready) {
          stEl.textContent = `⚠ ${s.engine}`;
          dlBtn.textContent = api.t("Download Models (~10 MB)");
          dlBtn.style.display = "inline-flex";
        } else {
          stEl.textContent = `${api.t("Models not cached yet")} (${s.platform}). ${api.t("Click Download once (~10 MB) for 100% offline PP-OCRv5 Latin OCR.")}`;
          dlBtn.style.display = "inline-flex";
        }
      } catch (e) {
        stEl.textContent = String(e);
      }
    };

    const runBase64 = async (dataUrl) => {
      prevImg.src = dataUrl;
      prevWrap.style.display = "block";
      stEl.textContent = api.t("Running local PP-OCRv5 neural OCR…");
      try {
        const res = await api.invokeHelper("recognize_base64", { base64_data: dataUrl });
        await showResult(res);
      } catch (e) {
        stEl.textContent = String(e);
        ctx.toast(String(e), "error");
      }
    };

    const readBlobFile = (file) => {
      const fr = new FileReader();
      fr.onload = () => runBase64(String(fr.result || ""));
      fr.readAsDataURL(file);
    };

    const runScreenSnip = async () => {
      if (!api.captureScreenRegion) {
        ctx.toast(api.t("Screen snipping requires HexPad v2.6.0 desktop app"), "error");
        return;
      }
      snipBtn.disabled = true;
      stEl.textContent = api.t("Select a region on screen (Esc to cancel)…");
      try {
        const dataUrl = await api.captureScreenRegion();
        if (!dataUrl) {
          stEl.textContent = api.t("Screen snip cancelled");
          return;
        }
        await runBase64(dataUrl);
      } catch (e) {
        stEl.textContent = String(e);
        ctx.toast(String(e), "error");
      } finally {
        snipBtn.disabled = false;
      }
    };
    activeSnipRunner = runScreenSnip;

    snipBtn.addEventListener("click", runScreenSnip);

    dlBtn.addEventListener("click", async () => {
      dlBtn.disabled = true;
      stEl.textContent = api.t("Downloading PP-OCRv5 Latin models (~10 MB)…");
      try {
        await api.invokeHelper("download_models", { force: false });
        ctx.toast(api.t("OCR models cached — ready for 100% offline use!"), "ok");
        await check();
      } catch (e) {
        stEl.textContent = String(e);
        ctx.toast(String(e), "error");
      } finally {
        dlBtn.disabled = false;
      }
    });

    const pickAndRun = async () => {
      try {
        const p = await api.pickFile(api.t("Select image for OCR"), [["Images", ["png", "jpg", "jpeg", "webp", "bmp"]]]);
        if (!p) { fileInp.click(); return; }
        stEl.textContent = api.t("Running local PP-OCRv5 neural OCR…");
        const res = await api.invokeHelper("recognize_file", { path: p });
        await showResult(res);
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
    host.querySelector("#ocr-clear").addEventListener("click", () => {
      outEl.value = "";
      prevWrap.style.display = "none";
      prevImg.removeAttribute("src");
    });

    check();
  }
});

const triggerDirectSnip = () => {
  api.openDockPanel("local-ocr", "right");
  setTimeout(() => { if (activeSnipRunner) void activeSnipRunner(); }, 60);
};

api.registerToolbarButton({
  id: "local-ocr",
  titleKey: "OCR from Image / Screenshot…",
  iconSvg: OCR_ICON_SVG,
  order: 10,
  onClick: () => api.openDockPanel("local-ocr", "right"),
});

api.registerMenuItem({
  menu: "tools",
  id: "local-ocr-open",
  labelKey: "OCR from Image / Screenshot…",
  icon: "👁",
  order: 20,
  onClick: () => api.openDockPanel("local-ocr", "right"),
});

api.registerMenuItem({
  menu: "tools",
  id: "local-ocr-snip",
  labelKey: "Screen Snip → OCR (RAM)…",
  icon: "✂",
  order: 21,
  onClick: triggerDirectSnip,
});

api.registerCommand("OCR: Local Offline OCR Panel", () => api.openDockPanel("local-ocr", "right"));
api.registerCommand("OCR: Screen Snip → OCR (RAM)", triggerDirectSnip);
