// HexPad Official Plugin: PDF Studio v2.4.0 (Visual Canvas Viewer + Native Page Toolkit)
let _pdfjsPromise = null;

async function loadPdfJs() {
  if (_pdfjsPromise) return _pdfjsPromise;
  _pdfjsPromise = (async () => {
    const [libCode, workerCode] = await Promise.all([
      api.readPluginAsset("pdf.min.mjs"),
      api.readPluginAsset("pdf.worker.min.mjs"),
    ]);
    const workerUrl = URL.createObjectURL(new Blob([workerCode], { type: "text/javascript" }));
    const libUrl = URL.createObjectURL(new Blob([libCode], { type: "text/javascript" }));
    const mod = await import(/* @vite-ignore */ libUrl);
    mod.GlobalWorkerOptions.workerSrc = workerUrl;
    return mod;
  })();
  return _pdfjsPromise;
}

function b64ToUint8(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function parsePageRange(spec, maxPage) {
  const out = new Set();
  for (const part of String(spec || "").split(",")) {
    const p = part.trim();
    if (!p) continue;
    const m = /^(\d+)\s*-\s*(\d+)$/.exec(p);
    if (m) {
      const a = Math.max(1, Math.min(maxPage, Number(m[1])));
      const b = Math.max(1, Math.min(maxPage, Number(m[2])));
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) out.add(i);
    } else if (/^\d+$/.test(p)) {
      const n = Number(p);
      if (n >= 1 && n <= maxPage) out.add(n);
    }
  }
  return [...out].sort((a, b) => a - b);
}

api.registerView({
  id: "pdf-viewer",
  title: "PDF Studio",
  badge: "PDF",
  extensions: ["pdf"],
  render(host, doc, ctx) {
    let pdf = doc.data || {
      path: doc.path || "",
      name: doc.name || "Document.pdf",
      size_bytes: 0,
      page_count: 0,
      pdf_version: "",
      title: "",
      author: "",
      subject: "",
      creator: "",
      full_text: "",
      pages: [],
      pdf_base64: "",
    };
    let pdfDoc = null;
    let curPage = 1;
    let zoom = 1.25;
    let fitMode = "custom"; // custom | width | page
    let rotation = 0;
    let showThumbs = true;
    let showMeta = false;
    let searchQuery = "";
    let searchHits = []; // [{ page, count }]
    let searchHitIdx = -1;
    let renderToken = 0;
    let errorMsg = "";

    const styleId = "hexpad-pdf-studio-css";
    if (!document.getElementById(styleId)) {
      const st = document.createElement("style");
      st.id = styleId;
      st.textContent = `
        .pdf-studio { display:flex; flex-direction:column; height:100%; width:100%; overflow:hidden; background:var(--bg); color:var(--fg); }
        .pdf-bar { display:flex; flex-wrap:wrap; align-items:center; gap:5px; padding:6px 10px; background:var(--chrome); border-bottom:1px solid var(--border); font-size:12px; }
        .pdf-bar .pdf-sep { width:1px; height:18px; background:var(--border); margin:0 2px; }
        .pdf-bar input[type="number"], .pdf-bar input[type="text"], .pdf-bar select { background:var(--bg); color:var(--fg); border:1px solid var(--border); border-radius:4px; padding:3px 6px; font-size:12px; }
        .pdf-meta { padding:6px 12px; background:color-mix(in srgb, var(--chrome) 70%, var(--bg)); border-bottom:1px solid var(--border); font-size:11.5px; display:flex; flex-wrap:wrap; gap:14px; color:var(--muted); }
        .pdf-meta strong { color:var(--fg); }
        .pdf-err { margin:12px; padding:10px 14px; border-radius:6px; background:color-mix(in srgb, #ef4444 14%, var(--bg)); border:1px solid #ef4444; color:var(--fg); font-size:12.5px; }
        .pdf-body { display:flex; flex:1; min-height:0; overflow:hidden; }
        .pdf-thumbs { width:156px; flex-shrink:0; overflow-y:auto; padding:8px; background:var(--chrome); border-right:1px solid var(--border); display:flex; flex-direction:column; gap:8px; }
        .pdf-thumb { display:flex; flex-direction:column; align-items:center; gap:4px; padding:6px; border-radius:6px; border:2px solid transparent; background:var(--bg); cursor:pointer; }
        .pdf-thumb.active { border-color:var(--accent); box-shadow:0 0 0 1px var(--accent); }
        .pdf-thumb canvas { max-width:124px; height:auto; display:block; background:#fff; border-radius:2px; }
        .pdf-thumb span { font-size:11px; color:var(--muted); }
        .pdf-stage { flex:1; overflow:auto; display:flex; flex-direction:column; align-items:center; padding:18px; background:color-mix(in srgb, var(--chrome) 45%, var(--bg)); }
        .pdf-canvas-wrap { position:relative; box-shadow:0 6px 24px rgba(0,0,0,0.28); background:#fff; border-radius:3px; overflow:hidden; }
        .pdf-canvas-wrap canvas { display:block; }
        .pdf-empty { margin:auto; text-align:center; padding:32px; color:var(--muted); max-width:420px; }
      `;
      document.head.appendChild(st);
    }

    async function loadDocumentFromPdfData() {
      pdfDoc = null;
      errorMsg = "";
      if (!pdf.pdf_base64) return;
      try {
        const pdfjs = await loadPdfJs();
        const task = pdfjs.getDocument({ data: b64ToUint8(pdf.pdf_base64) });
        pdfDoc = await task.promise;
        pdf.page_count = pdfDoc.numPages;
        curPage = Math.max(1, Math.min(curPage, pdfDoc.numPages));
      } catch (e) {
        errorMsg = "PDF render error: " + String(e?.message || e);
      }
    }

    async function renderCurrentPage() {
      const stage = host.querySelector("#pdf-stage");
      const canvas = host.querySelector("#pdf-canvas");
      if (!pdfDoc || !canvas || !stage) return;
      const myToken = ++renderToken;
      try {
        const page = await pdfDoc.getPage(curPage);
        if (myToken !== renderToken) return;
        const baseVp = page.getViewport({ scale: 1, rotation });
        let scale = zoom;
        if (fitMode === "width") {
          scale = Math.max(0.4, (stage.clientWidth - 44) / baseVp.width);
          zoom = Math.round(scale * 100) / 100;
        } else if (fitMode === "page") {
          const sw = (stage.clientWidth - 44) / baseVp.width;
          const sh = (stage.clientHeight - 44) / baseVp.height;
          scale = Math.max(0.4, Math.min(sw, sh));
          zoom = Math.round(scale * 100) / 100;
        }
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const vp = page.getViewport({ scale: scale * dpr, rotation });
        const cssVp = page.getViewport({ scale, rotation });
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        canvas.style.width = Math.floor(cssVp.width) + "px";
        canvas.style.height = Math.floor(cssVp.height) + "px";
        const c2d = canvas.getContext("2d");
        await page.render({ canvasContext: c2d, viewport: vp }).promise;
        const zoomLbl = host.querySelector("#pdf-zoom-lbl");
        if (zoomLbl) zoomLbl.textContent = Math.round(scale * 100) + "%";
        host.querySelectorAll(".pdf-thumb").forEach(el => {
          el.classList.toggle("active", Number(el.getAttribute("data-pg")) === curPage);
        });
      } catch (e) {
        ctx.toast("Render failed: " + String(e), "error");
      }
    }

    async function renderThumbnails() {
      const box = host.querySelector("#pdf-thumbs");
      if (!box || !pdfDoc || !showThumbs) return;
      box.innerHTML = "";
      const total = Math.min(pdfDoc.numPages, 60);
      for (let i = 1; i <= total; i++) {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "pdf-thumb" + (i === curPage ? " active" : "");
        item.setAttribute("data-pg", String(i));
        const cv = document.createElement("canvas");
        const lb = document.createElement("span");
        lb.textContent = api.t("Page") + " " + i;
        item.append(cv, lb);
        item.addEventListener("click", () => {
          curPage = i;
          const pgInp = host.querySelector("#pdf-page-inp");
          if (pgInp) pgInp.value = String(curPage);
          void renderCurrentPage();
        });
        box.appendChild(item);
        try {
          const page = await pdfDoc.getPage(i);
          const vp = page.getViewport({ scale: 0.22, rotation });
          cv.width = Math.max(20, Math.floor(vp.width));
          cv.height = Math.max(20, Math.floor(vp.height));
          await page.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
        } catch { /* ignore */ }
      }
    }

    function runSearch(q) {
      searchQuery = q.trim();
      searchHits = [];
      searchHitIdx = -1;
      if (searchQuery && pdf.pages?.length) {
        const low = searchQuery.toLowerCase();
        for (const pg of pdf.pages) {
          const txt = (pg.text || "").toLowerCase();
          let pos = 0, cnt = 0;
          while ((pos = txt.indexOf(low, pos)) !== -1) { cnt++; pos += low.length; }
          if (cnt > 0) searchHits.push({ page: pg.page, count: cnt });
        }
        if (searchHits.length) {
          searchHitIdx = 0;
          curPage = searchHits[0].page;
        }
      }
      const stat = host.querySelector("#pdf-search-stat");
      if (stat) {
        const totalMatches = searchHits.reduce((s, h) => s + h.count, 0);
        stat.textContent = searchQuery ? (searchHits.length ? `${searchHitIdx + 1}/${searchHits.length} pg (${totalMatches})` : "0") : "";
      }
      const pgInp = host.querySelector("#pdf-page-inp");
      if (pgInp) pgInp.value = String(curPage);
      void renderCurrentPage();
    }

    const draw = async () => {
      const total = pdf.page_count || 0;
      host.innerHTML = `
        <div class="pdf-studio">
          <div class="pdf-bar">
            <button type="button" class="v220-btn v220-btn-primary" id="pdf-open">${api.t("Open .pdf…")}</button>
            <button type="button" class="v220-btn" id="pdf-toggle-thumbs" title="Thumbnails">${showThumbs ? "◧ " + api.t("Thumbs") : "□ " + api.t("Thumbs")}</button>
            <span class="pdf-sep"></span>
            <button type="button" class="v220-btn" id="pdf-prev" ${curPage <= 1 ? "disabled" : ""}>◀</button>
            <input type="number" id="pdf-page-inp" min="1" max="${Math.max(1, total)}" value="${curPage}" style="width:48px;text-align:center" />
            <span class="v220-muted">/ ${total}</span>
            <button type="button" class="v220-btn" id="pdf-next" ${curPage >= total ? "disabled" : ""}>▶</button>
            <span class="pdf-sep"></span>
            <button type="button" class="v220-btn" id="pdf-zout">−</button>
            <span id="pdf-zoom-lbl" style="min-width:42px;text-align:center">${Math.round(zoom * 100)}%</span>
            <button type="button" class="v220-btn" id="pdf-zin">+</button>
            <button type="button" class="v220-btn" id="pdf-fit-w">${api.t("Fit Width")}</button>
            <button type="button" class="v220-btn" id="pdf-fit-p">${api.t("Fit Page")}</button>
            <button type="button" class="v220-btn" id="pdf-rot" title="Rotate 90°">↻ 90°</button>
            <span class="pdf-sep"></span>
            <input type="text" id="pdf-search" placeholder="${api.t("Search PDF…")}" value="${api.esc(searchQuery)}" style="width:130px" />
            <button type="button" class="v220-btn" id="pdf-search-next">↓</button>
            <span id="pdf-search-stat" class="v220-muted"></span>
            <span class="pdf-sep"></span>
            <button type="button" class="v220-btn" id="pdf-meta-btn">${api.t("Info")}</button>
            <button type="button" class="v220-btn" id="pdf-tab">${api.t("Text → Tab")}</button>
            <button type="button" class="v220-btn" id="pdf-op-extract">${api.t("Extract…")}</button>
            <button type="button" class="v220-btn" id="pdf-op-del">${api.t("Del Page…")}</button>
            <button type="button" class="v220-btn" id="pdf-op-rotsave">${api.t("Save Rotated…")}</button>
            <button type="button" class="v220-btn" id="pdf-op-merge">${api.t("Merge…")}</button>
          </div>
          ${showMeta ? `
            <div class="pdf-meta">
              <span><strong>${api.t("File")}:</strong> ${api.esc(pdf.name)}</span>
              <span><strong>${api.t("Pages")}:</strong> ${total}</span>
              <span><strong>PDF:</strong> v${api.esc(pdf.pdf_version || "1.x")}</span>
              <span><strong>${api.t("Size")}:</strong> ${api.humanBytes(pdf.size_bytes || 0)}</span>
              ${pdf.title ? `<span><strong>${api.t("Title")}:</strong> ${api.esc(pdf.title)}</span>` : ""}
              ${pdf.author ? `<span><strong>${api.t("Author")}:</strong> ${api.esc(pdf.author)}</span>` : ""}
              ${pdf.creator ? `<span><strong>${api.t("Creator")}:</strong> ${api.esc(pdf.creator)}</span>` : ""}
            </div>
          ` : ""}
          ${errorMsg ? `<div class="pdf-err">${api.esc(errorMsg)}</div>` : ""}
          <div class="pdf-body">
            ${showThumbs && pdfDoc ? `<div class="pdf-thumbs" id="pdf-thumbs"></div>` : ""}
            <div class="pdf-stage" id="pdf-stage">
              ${pdfDoc
                ? `<div class="pdf-canvas-wrap"><canvas id="pdf-canvas"></canvas></div>`
                : `<div class="pdf-empty"><div style="font-size:32px;margin-bottom:8px">📕</div><strong>PDF Studio</strong><p style="margin:6px 0">Open any local .pdf file for High-DPI visual rendering, thumbnail navigation, full-text search, and native page operations.</p></div>`
              }
            </div>
          </div>
        </div>
      `;

      host.querySelector("#pdf-open")?.addEventListener("click", async () => {
        const p = await api.pickFile("Open PDF Document", [["PDF Document", ["pdf"]]]);
        if (!p) return;
        try {
          pdf = await api.invokeHelper("open_pdf", { path: p });
          curPage = 1; rotation = 0; fitMode = "custom"; zoom = 1.25;
          await loadDocumentFromPdfData();
          await draw();
        } catch (e) { errorMsg = String(e); await draw(); }
      });

      host.querySelector("#pdf-toggle-thumbs")?.addEventListener("click", () => { showThumbs = !showThumbs; void draw(); });
      host.querySelector("#pdf-meta-btn")?.addEventListener("click", () => { showMeta = !showMeta; void draw(); });

      const goPage = (p) => {
        if (!pdfDoc) return;
        curPage = Math.max(1, Math.min(pdfDoc.numPages, p));
        const inp = host.querySelector("#pdf-page-inp");
        if (inp) inp.value = String(curPage);
        const prev = host.querySelector("#pdf-prev");
        const next = host.querySelector("#pdf-next");
        if (prev) prev.disabled = curPage <= 1;
        if (next) next.disabled = curPage >= pdfDoc.numPages;
        void renderCurrentPage();
      };

      host.querySelector("#pdf-prev")?.addEventListener("click", () => goPage(curPage - 1));
      host.querySelector("#pdf-next")?.addEventListener("click", () => goPage(curPage + 1));
      host.querySelector("#pdf-page-inp")?.addEventListener("change", (e) => goPage(Number(e.target.value) || 1));

      host.querySelector("#pdf-zout")?.addEventListener("click", () => { fitMode = "custom"; zoom = Math.max(0.5, Math.round((zoom - 0.25) * 100) / 100); void renderCurrentPage(); });
      host.querySelector("#pdf-zin")?.addEventListener("click", () => { fitMode = "custom"; zoom = Math.min(3.0, Math.round((zoom + 0.25) * 100) / 100); void renderCurrentPage(); });
      host.querySelector("#pdf-fit-w")?.addEventListener("click", () => { fitMode = "width"; void renderCurrentPage(); });
      host.querySelector("#pdf-fit-p")?.addEventListener("click", () => { fitMode = "page"; void renderCurrentPage(); });
      host.querySelector("#pdf-rot")?.addEventListener("click", () => { rotation = (rotation + 90) % 360; void renderCurrentPage(); void renderThumbnails(); });

      host.querySelector("#pdf-search")?.addEventListener("input", (e) => runSearch(e.target.value));
      host.querySelector("#pdf-search-next")?.addEventListener("click", () => {
        if (!searchHits.length) return;
        searchHitIdx = (searchHitIdx + 1) % searchHits.length;
        goPage(searchHits[searchHitIdx].page);
        const stat = host.querySelector("#pdf-search-stat");
        const totalMatches = searchHits.reduce((s, h) => s + h.count, 0);
        if (stat) stat.textContent = `${searchHitIdx + 1}/${searchHits.length} pg (${totalMatches})`;
      });

      host.querySelector("#pdf-tab")?.addEventListener("click", () => {
        ctx.openNewTab((pdf.name || "document") + ".txt", pdf.full_text || "(no extractable text)");
      });

      host.querySelector("#pdf-op-extract")?.addEventListener("click", async () => {
        if (!pdf.path || !total) return;
        const spec = window.prompt("Pages to extract (e.g. 1-2, 4):", String(curPage));
        if (!spec) return;
        const pages = parsePageRange(spec, total);
        if (!pages.length) { ctx.toast("Invalid page range", "warn"); return; }
        const outPath = await api.pickFile("Save Extracted PDF", [["PDF Document", ["pdf"]]], true, "extracted.pdf");
        if (!outPath) return;
        try {
          await api.invokeHelper("extract_pages", { path: pdf.path, out_path: outPath, pages });
          ctx.toast(`Extracted ${pages.length} page(s) → ${outPath}`, "ok");
        } catch (e) { ctx.toast(String(e), "error"); }
      });

      host.querySelector("#pdf-op-del")?.addEventListener("click", async () => {
        if (!pdf.path || total < 2) { ctx.toast("Need at least 2 pages to delete a page", "warn"); return; }
        const outPath = await api.pickFile("Save PDF Without Page " + curPage, [["PDF Document", ["pdf"]]], true, "trimmed.pdf");
        if (!outPath) return;
        try {
          await api.invokeHelper("delete_pages", { path: pdf.path, out_path: outPath, pages: [curPage] });
          ctx.toast(`Deleted page ${curPage} → ${outPath}`, "ok");
        } catch (e) { ctx.toast(String(e), "error"); }
      });

      host.querySelector("#pdf-op-rotsave")?.addEventListener("click", async () => {
        if (!pdf.path || !total) return;
        const deg = rotation || 90;
        const outPath = await api.pickFile("Save Rotated PDF", [["PDF Document", ["pdf"]]], true, "rotated.pdf");
        if (!outPath) return;
        try {
          await api.invokeHelper("rotate_pages", { path: pdf.path, out_path: outPath, pages: [curPage], degrees: deg });
          ctx.toast(`Rotated page ${curPage} by ${deg}° → ${outPath}`, "ok");
        } catch (e) { ctx.toast(String(e), "error"); }
      });

      host.querySelector("#pdf-op-merge")?.addEventListener("click", async () => {
        if (!pdf.path) return;
        const other = await api.pickFile("Select Second PDF to Append", [["PDF Document", ["pdf"]]]);
        if (!other) return;
        const outPath = await api.pickFile("Save Merged PDF", [["PDF Document", ["pdf"]]], true, "merged.pdf");
        if (!outPath) return;
        try {
          await api.invokeHelper("merge_pdfs", { paths: [pdf.path, other], out_path: outPath });
          ctx.toast(`Merged PDFs → ${outPath}`, "ok");
        } catch (e) { ctx.toast(String(e), "error"); }
      });

      if (pdfDoc) {
        await renderCurrentPage();
        void renderThumbnails();
      }
    };

    void (async () => {
      await loadDocumentFromPdfData();
      await draw();
    })();
  }
});

api.registerFileHandler(["pdf"], async (path, group) => {
  const pdf = await api.invokeHelper("open_pdf", { path });
  api.openPluginViewTab({ viewId: "pdf-viewer", name: pdf.name, path, badge: "PDF", data: pdf, group });
  return true;
});

api.registerCommand("Plugin: PDF Studio (.pdf)", () => {
  api.openPluginViewTab({ viewId: "pdf-viewer", name: "Document.pdf", badge: "PDF" });
});
