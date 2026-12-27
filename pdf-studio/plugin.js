// HexPad Official Plugin: PDF Studio v2.5.0 (Continuous Scroll Canvas Viewer + Thumbnails + Native Page Toolkit)
const PDF_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2h5.5L13 5.5V14H4z"/><path d="M9.5 2v3.5H13"/><path d="M6 9.5h4M6 12h2.5"/></svg>';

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

async function openPdfViaDialog() {
  const p = await api.pickFile(api.t("Open PDF Document"), [["PDF Document", ["pdf"]]]);
  if (!p) {
    api.openPluginViewTab({ viewId: "pdf-viewer", name: "Document.pdf", badge: "PDF" });
    return;
  }
  try {
    const pdf = await api.invokeHelper("open_pdf", { path: p });
    api.openPluginViewTab({ viewId: "pdf-viewer", name: pdf.name, path: p, badge: "PDF", data: pdf });
  } catch (e) {
    api.toast(String(e), "error");
  }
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
    let zoom = 1.15;
    let fitMode = "custom"; // custom | width | page
    let scrollMode = "continuous"; // continuous | single
    let rotation = 0;
    let showThumbs = true;
    let showMeta = false;
    let searchQuery = "";
    let searchHits = [];
    let searchHitIdx = -1;
    let renderToken = 0;
    let thumbToken = 0;
    let errorMsg = "";
    let suppressScrollSync = false;
    let renderedPages = new Set();
    let pageObserver = null;

    const styleId = "hexpad-pdf-studio-css-v250";
    if (!document.getElementById(styleId)) {
      const st = document.createElement("style");
      st.id = styleId;
      st.textContent = `
        .pdf-studio { display:flex; flex-direction:column; flex:1 1 0; min-height:0; min-width:0; height:100%; width:100%; overflow:hidden; background:var(--bg); color:var(--text); }
        .pdf-bar { display:flex; flex-wrap:wrap; align-items:center; gap:5px; padding:6px 10px; background:var(--chrome); border-bottom:1px solid var(--border); font-size:12px; flex-shrink:0; }
        .pdf-bar .pdf-sep { width:1px; height:18px; background:var(--border); margin:0 2px; }
        .pdf-bar input[type="number"], .pdf-bar input[type="text"], .pdf-bar select { background:var(--bg); color:var(--text); border:1px solid var(--border); border-radius:4px; padding:3px 6px; font-size:12px; }
        .pdf-meta { padding:6px 12px; background:var(--panel); border-bottom:1px solid var(--border); font-size:11.5px; display:flex; flex-wrap:wrap; gap:14px; color:var(--muted); flex-shrink:0; }
        .pdf-meta strong { color:var(--text); }
        .pdf-err { margin:12px; padding:10px 14px; border-radius:6px; background:color-mix(in srgb, #ef4444 14%, var(--bg)); border:1px solid #ef4444; color:var(--text); font-size:12.5px; flex-shrink:0; }
        .pdf-body { display:flex; flex:1 1 0; min-height:0; min-width:0; overflow:hidden; }
        .pdf-thumbs { width:164px; flex:0 0 164px; min-height:0; overflow-y:auto; overflow-x:hidden; padding:8px; background:var(--chrome); border-right:1px solid var(--border); display:flex; flex-direction:column; gap:8px; box-sizing:border-box; }
        .pdf-thumb { display:flex; flex-direction:column; align-items:center; gap:4px; padding:6px; border-radius:6px; border:2px solid transparent; background:var(--panel); color:var(--text); cursor:pointer; flex-shrink:0; width:100%; box-sizing:border-box; transition:border-color 0.12s, background 0.12s; }
        .pdf-thumb:hover { border-color:color-mix(in srgb, var(--accent) 55%, transparent); }
        .pdf-thumb.active { border-color:var(--accent); background:color-mix(in srgb, var(--accent) 12%, var(--panel)); box-shadow:0 0 0 1px var(--accent); }
        .pdf-thumb canvas { max-width:130px; min-height:48px; height:auto; display:block; background:#fff; border-radius:2px; pointer-events:none; box-shadow:0 1px 4px rgba(0,0,0,0.18); }
        .pdf-thumb span { font-size:11px; color:var(--muted); pointer-events:none; }
        .pdf-thumb.active span { color:var(--accent); font-weight:600; }
        .pdf-stage { flex:1 1 0; min-height:0; min-width:0; overflow:auto; padding:18px; background:color-mix(in srgb, var(--chrome) 55%, var(--bg)); box-sizing:border-box; outline:none; }
        .pdf-pages-col { display:flex; flex-direction:column; align-items:center; gap:18px; min-width:min-content; margin:0 auto; padding-bottom:24px; }
        .pdf-page-slot { position:relative; flex:0 0 auto; box-shadow:0 6px 24px rgba(0,0,0,0.28); background:#fff; border-radius:3px; overflow:hidden; transition:box-shadow 0.15s; }
        .pdf-page-slot.search-hit { box-shadow:0 0 0 3px var(--accent), 0 6px 24px rgba(0,0,0,0.3); }
        .pdf-page-slot canvas { display:block; }
        .pdf-page-badge { position:absolute; top:6px; right:8px; background:rgba(15,23,42,0.72); color:#fff; font-size:10.5px; padding:2px 6px; border-radius:4px; pointer-events:none; }
        .pdf-empty { margin:48px auto; text-align:center; padding:32px; color:var(--muted); max-width:420px; }
      `;
      document.head.appendChild(st);
    }

    function updatePageControls() {
      const total = pdfDoc ? pdfDoc.numPages : (pdf.page_count || 0);
      const inp = host.querySelector("#pdf-page-inp");
      if (inp) inp.value = String(curPage);
      const prev = host.querySelector("#pdf-prev");
      const next = host.querySelector("#pdf-next");
      if (prev) prev.disabled = curPage <= 1;
      if (next) next.disabled = curPage >= total;
      host.querySelectorAll(".pdf-thumb").forEach(el => {
        const isAct = Number(el.getAttribute("data-pg")) === curPage;
        el.classList.toggle("active", isAct);
        if (isAct && !suppressScrollSync) {
          el.scrollIntoView({ block: "nearest" });
        }
      });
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

    async function computeScale(page) {
      const stage = host.querySelector("#pdf-stage");
      const baseVp = page.getViewport({ scale: 1, rotation });
      let scale = zoom;
      if (stage) {
        if (fitMode === "width") {
          scale = Math.max(0.4, (stage.clientWidth - 48) / baseVp.width);
          zoom = Math.round(scale * 100) / 100;
        } else if (fitMode === "page") {
          const sw = (stage.clientWidth - 48) / baseVp.width;
          const sh = (stage.clientHeight - 48) / baseVp.height;
          scale = Math.max(0.4, Math.min(sw, sh));
          zoom = Math.round(scale * 100) / 100;
        }
      }
      return scale;
    }

    async function renderPageIntoSlot(pageNum, slot, myToken) {
      if (!pdfDoc || !slot || myToken !== renderToken) return;
      if (renderedPages.has(pageNum)) return;
      renderedPages.add(pageNum);
      try {
        const page = await pdfDoc.getPage(pageNum);
        if (myToken !== renderToken) return;
        const scale = await computeScale(page);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const vp = page.getViewport({ scale: scale * dpr, rotation });
        const cssVp = page.getViewport({ scale, rotation });
        const canvas = slot.querySelector("canvas");
        if (!canvas) return;
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        canvas.style.width = Math.max(1, Math.floor(cssVp.width)) + "px";
        canvas.style.height = Math.max(1, Math.floor(cssVp.height)) + "px";
        slot.style.width = canvas.style.width;
        slot.style.height = canvas.style.height;
        const c2d = canvas.getContext("2d");
        await page.render({ canvasContext: c2d, viewport: vp }).promise;
        const zoomLbl = host.querySelector("#pdf-zoom-lbl");
        if (zoomLbl) zoomLbl.textContent = Math.round(scale * 100) + "%";
      } catch (e) {
        renderedPages.delete(pageNum);
        if (myToken === renderToken) ctx.toast("Render failed: " + String(e), "error");
      }
    }

    async function renderStagePages(scrollToCurrent = false) {
      const stage = host.querySelector("#pdf-stage");
      if (!pdfDoc || !stage) return;
      if (pageObserver) { pageObserver.disconnect(); pageObserver = null; }
      const myToken = ++renderToken;
      renderedPages = new Set();

      const col = document.createElement("div");
      col.className = "pdf-pages-col";
      stage.innerHTML = "";
      stage.appendChild(col);

      const hitPages = new Set(searchHits.map(h => h.page));
      const firstPage = await pdfDoc.getPage(Math.min(curPage, pdfDoc.numPages));
      if (myToken !== renderToken) return;
      const estScale = await computeScale(firstPage);
      const estVp = firstPage.getViewport({ scale: estScale, rotation });
      const estW = Math.max(100, Math.floor(estVp.width));
      const estH = Math.max(120, Math.floor(estVp.height));

      const zoomLbl = host.querySelector("#pdf-zoom-lbl");
      if (zoomLbl) zoomLbl.textContent = Math.round(estScale * 100) + "%";

      const pagesToBuild = scrollMode === "single"
        ? [curPage]
        : Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1);

      for (const pNum of pagesToBuild) {
        const slot = document.createElement("div");
        slot.className = "pdf-page-slot" + (hitPages.has(pNum) ? " search-hit" : "");
        slot.setAttribute("data-pg", String(pNum));
        slot.style.width = estW + "px";
        slot.style.height = estH + "px";
        const cv = document.createElement("canvas");
        cv.style.width = estW + "px";
        cv.style.height = estH + "px";
        const badge = document.createElement("span");
        badge.className = "pdf-page-badge";
        badge.textContent = api.t("Page") + " " + pNum + " / " + pdfDoc.numPages;
        slot.append(cv, badge);
        col.appendChild(slot);
      }

      if (scrollMode === "single") {
        const slot = col.querySelector(`.pdf-page-slot[data-pg="${curPage}"]`);
        await renderPageIntoSlot(curPage, slot, myToken);
        stage.scrollTop = 0;
      } else {
        // Eagerly render current page + immediate neighbors, and observe all slots for smooth scrolling
        const immediate = [curPage, curPage - 1, curPage + 1, curPage + 2].filter(p => p >= 1 && p <= pdfDoc.numPages);
        if (pdfDoc.numPages <= 12) {
          for (let i = 1; i <= pdfDoc.numPages; i++) {
            const slot = col.querySelector(`.pdf-page-slot[data-pg="${i}"]`);
            await renderPageIntoSlot(i, slot, myToken);
            if (myToken !== renderToken) return;
          }
        } else {
          for (const pNum of immediate) {
            const slot = col.querySelector(`.pdf-page-slot[data-pg="${pNum}"]`);
            await renderPageIntoSlot(pNum, slot, myToken);
            if (myToken !== renderToken) return;
          }
          pageObserver = new IntersectionObserver((entries) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              const pNum = Number(entry.target.getAttribute("data-pg"));
              if (pNum) void renderPageIntoSlot(pNum, entry.target, myToken);
            }
          }, { root: stage, rootMargin: "400px 0px" });
          col.querySelectorAll(".pdf-page-slot").forEach(s => pageObserver.observe(s));
        }

        if (scrollToCurrent) {
          const targetSlot = col.querySelector(`.pdf-page-slot[data-pg="${curPage}"]`);
          if (targetSlot) {
            suppressScrollSync = true;
            targetSlot.scrollIntoView({ behavior: "auto", block: "start" });
            setTimeout(() => { suppressScrollSync = false; }, 120);
          }
        }
      }
      updatePageControls();
    }

    function goPage(p, fromUserClick = true) {
      if (!pdfDoc) return;
      const nextP = Math.max(1, Math.min(pdfDoc.numPages, Number(p) || 1));
      curPage = nextP;
      updatePageControls();
      if (scrollMode === "single") {
        void renderStagePages(false);
        return;
      }
      const stage = host.querySelector("#pdf-stage");
      const slot = stage?.querySelector(`.pdf-page-slot[data-pg="${curPage}"]`);
      if (slot && stage) {
        suppressScrollSync = true;
        const slotTop = slot.offsetTop - 14;
        stage.scrollTo({ top: Math.max(0, slotTop), behavior: fromUserClick ? "smooth" : "auto" });
        void renderPageIntoSlot(curPage, slot, renderToken);
        setTimeout(() => { suppressScrollSync = false; }, 250);
      } else {
        void renderStagePages(true);
      }
    }

    async function renderThumbnails() {
      const box = host.querySelector("#pdf-thumbs");
      if (!box || !pdfDoc || !showThumbs) return;
      const myThumbToken = ++thumbToken;
      box.innerHTML = "";
      const total = Math.min(pdfDoc.numPages, 80);
      for (let i = 1; i <= total; i++) {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "pdf-thumb" + (i === curPage ? " active" : "");
        item.setAttribute("data-pg", String(i));
        item.setAttribute("aria-label", api.t("Page") + " " + i);
        const cv = document.createElement("canvas");
        const lb = document.createElement("span");
        lb.textContent = api.t("Page") + " " + i;
        item.append(cv, lb);
        box.appendChild(item);
      }
      // Render thumbnail canvases progressively without blocking click handlers
      for (let i = 1; i <= total; i++) {
        if (myThumbToken !== thumbToken) return;
        const cv = box.querySelector(`.pdf-thumb[data-pg="${i}"] canvas`);
        if (!cv) continue;
        try {
          const page = await pdfDoc.getPage(i);
          if (myThumbToken !== thumbToken) return;
          const vp = page.getViewport({ scale: 0.22, rotation });
          cv.width = Math.max(20, Math.floor(vp.width));
          cv.height = Math.max(20, Math.floor(vp.height));
          await page.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
        } catch { /* ignore individual thumb error */ }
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
          goPage(searchHits[0].page, true);
        }
      }
      const hitSet = new Set(searchHits.map(h => h.page));
      host.querySelectorAll(".pdf-page-slot").forEach(el => {
        el.classList.toggle("search-hit", hitSet.has(Number(el.getAttribute("data-pg"))));
      });
      const stat = host.querySelector("#pdf-search-stat");
      if (stat) {
        const totalMatches = searchHits.reduce((s, h) => s + h.count, 0);
        stat.textContent = searchQuery ? (searchHits.length ? `${searchHitIdx + 1}/${searchHits.length} pg (${totalMatches})` : "0") : "";
      }
    }

    const draw = async () => {
      const total = pdf.page_count || 0;
      host.innerHTML = `
        <div class="pdf-studio">
          <div class="pdf-bar">
            <button type="button" class="v220-btn v220-btn-primary" id="pdf-open">${api.t("Open .pdf…")}</button>
            <button type="button" class="v220-btn" id="pdf-toggle-thumbs" title="${api.t("Thumbs")}">${showThumbs ? "◧ " + api.t("Thumbs") : "□ " + api.t("Thumbs")}</button>
            <button type="button" class="v220-btn" id="pdf-toggle-mode">${scrollMode === "continuous" ? "↕ " + api.t("Continuous") : "▢ " + api.t("Single Page")}</button>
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
            <input type="text" id="pdf-search" placeholder="${api.t("Search PDF…")}" value="${api.esc(searchQuery)}" style="width:128px" />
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
            <div class="pdf-stage" id="pdf-stage" tabindex="0">
              ${pdfDoc ? "" : `<div class="pdf-empty"><div style="font-size:32px;margin-bottom:8px">📕</div><strong>PDF Studio</strong><p style="margin:6px 0">${api.t("Open any local .pdf file for High-DPI visual rendering, continuous scrolling, thumbnail navigation, full-text search, and native page operations.")}</p></div>`}
            </div>
          </div>
        </div>
      `;

      // Reliable delegated thumbnail click handler
      host.querySelector("#pdf-thumbs")?.addEventListener("click", (e) => {
        const btn = e.target?.closest?.(".pdf-thumb[data-pg]");
        if (!btn) return;
        const pNum = Number(btn.getAttribute("data-pg"));
        if (pNum) goPage(pNum, true);
      });

      // Scroll-sync current page + Ctrl+Wheel zoom on stage
      const stageEl = host.querySelector("#pdf-stage");
      let scrollRaf = 0;
      stageEl?.addEventListener("scroll", () => {
        if (suppressScrollSync || scrollMode !== "continuous" || !pdfDoc) return;
        if (scrollRaf) return;
        scrollRaf = requestAnimationFrame(() => {
          scrollRaf = 0;
          const midY = stageEl.scrollTop + stageEl.clientHeight * 0.35;
          let bestPage = curPage;
          let bestDist = Infinity;
          stageEl.querySelectorAll(".pdf-page-slot").forEach(slot => {
            const top = slot.offsetTop;
            const bottom = top + slot.offsetHeight;
            const dist = midY >= top && midY <= bottom ? 0 : Math.min(Math.abs(midY - top), Math.abs(midY - bottom));
            if (dist < bestDist) {
              bestDist = dist;
              bestPage = Number(slot.getAttribute("data-pg")) || bestPage;
            }
          });
          if (bestPage !== curPage) {
            curPage = bestPage;
            updatePageControls();
          }
        });
      });

      stageEl?.addEventListener("wheel", (e) => {
        if (!e.ctrlKey || !pdfDoc) return;
        e.preventDefault();
        fitMode = "custom";
        const delta = e.deltaY < 0 ? 0.15 : -0.15;
        zoom = Math.max(0.5, Math.min(3.0, Math.round((zoom + delta) * 100) / 100));
        void renderStagePages(true);
      }, { passive: false });

      stageEl?.addEventListener("keydown", (e) => {
        if (!pdfDoc) return;
        if (e.key === "PageDown" || e.key === "ArrowRight") { e.preventDefault(); goPage(curPage + 1, true); }
        else if (e.key === "PageUp" || e.key === "ArrowLeft") { e.preventDefault(); goPage(curPage - 1, true); }
      });

      host.querySelector("#pdf-open")?.addEventListener("click", async () => {
        const p = await api.pickFile(api.t("Open PDF Document"), [["PDF Document", ["pdf"]]]);
        if (!p) return;
        try {
          pdf = await api.invokeHelper("open_pdf", { path: p });
          curPage = 1; rotation = 0; fitMode = "custom"; zoom = 1.15;
          await loadDocumentFromPdfData();
          await draw();
        } catch (e) { errorMsg = String(e); await draw(); }
      });

      host.querySelector("#pdf-toggle-thumbs")?.addEventListener("click", () => { showThumbs = !showThumbs; void draw(); });
      host.querySelector("#pdf-toggle-mode")?.addEventListener("click", () => {
        scrollMode = scrollMode === "continuous" ? "single" : "continuous";
        void draw();
      });
      host.querySelector("#pdf-meta-btn")?.addEventListener("click", () => { showMeta = !showMeta; void draw(); });

      host.querySelector("#pdf-prev")?.addEventListener("click", () => goPage(curPage - 1, true));
      host.querySelector("#pdf-next")?.addEventListener("click", () => goPage(curPage + 1, true));
      host.querySelector("#pdf-page-inp")?.addEventListener("change", (e) => goPage(Number(e.target.value) || 1, true));

      host.querySelector("#pdf-zout")?.addEventListener("click", () => { fitMode = "custom"; zoom = Math.max(0.5, Math.round((zoom - 0.25) * 100) / 100); void renderStagePages(true); });
      host.querySelector("#pdf-zin")?.addEventListener("click", () => { fitMode = "custom"; zoom = Math.min(3.0, Math.round((zoom + 0.25) * 100) / 100); void renderStagePages(true); });
      host.querySelector("#pdf-fit-w")?.addEventListener("click", () => { fitMode = "width"; void renderStagePages(true); });
      host.querySelector("#pdf-fit-p")?.addEventListener("click", () => { fitMode = "page"; void renderStagePages(true); });
      host.querySelector("#pdf-rot")?.addEventListener("click", () => { rotation = (rotation + 90) % 360; void renderStagePages(true); void renderThumbnails(); });

      host.querySelector("#pdf-search")?.addEventListener("input", (e) => runSearch(e.target.value));
      host.querySelector("#pdf-search-next")?.addEventListener("click", () => {
        if (!searchHits.length) return;
        searchHitIdx = (searchHitIdx + 1) % searchHits.length;
        goPage(searchHits[searchHitIdx].page, true);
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
        await renderStagePages(curPage > 1);
        void renderThumbnails();
      }
    };

    void (async () => {
      await loadDocumentFromPdfData();
      await draw();
    })();
  }
});

api.registerFileHandler({
  extensions: [".pdf"],
  labelKey: "Open PDF…",
  async onOpen(path, group) {
    const pdf = await api.invokeHelper("open_pdf", { path });
    api.openPluginViewTab({ viewId: "pdf-viewer", name: pdf.name, path, badge: "PDF", data: pdf, group });
    return true;
  },
});

api.registerMenuItem({
  menu: "file",
  id: "open-pdf",
  labelKey: "Open PDF…",
  icon: "📄",
  order: 10,
  onClick: () => void openPdfViaDialog(),
});

api.registerMenuItem({
  menu: "file.openSpecial",
  id: "open-pdf-special",
  labelKey: "Open PDF…",
  icon: "📄",
  order: 10,
  onClick: () => void openPdfViaDialog(),
});

api.registerToolbarButton({
  id: "pdf-studio",
  titleKey: "PDF Studio",
  iconSvg: PDF_ICON_SVG,
  order: 20,
  onClick: () => void openPdfViaDialog(),
});

api.registerCommand("Plugin: PDF Studio (.pdf)", () => {
  api.openPluginViewTab({ viewId: "pdf-viewer", name: "Document.pdf", badge: "PDF" });
});
