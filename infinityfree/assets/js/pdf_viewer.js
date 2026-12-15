(function () {
  const MIN_ZOOM = 0.6;
  const MAX_ZOOM = 4;

  const state = {
    pdfDoc: null,
    currentPage: 1,
    totalPages: 0,
    penEnabled: false,
    notebookOpen: false,
    isDrawingPdf: false,
    isDrawingNotebook: false,
    penColor: "#1e293b",
    penWidth: 3,
    pageDrawings: {},
    pageNotebookDrawings: {},
    onBackCallback: null,
    renderTask: null,
    zoom: 1,
    baseWidth: 0,
    baseHeight: 0,
    baseScale: 1,
    activeTouchCount: 0,
    zoomRenderTimer: null
  };

  const els = {
    readerView: () => document.getElementById("reader-view"),
    bookTitle: () => document.getElementById("reader-book-title"),
    backBtn: () => document.getElementById("reader-back-btn"),
    prevBtn: () => document.getElementById("reader-prev-btn"),
    nextBtn: () => document.getElementById("reader-next-btn"),
    pageTotal: () => document.getElementById("reader-page-total"),
    jumpForm: () => document.getElementById("reader-jump-form"),
    pageInput: () => document.getElementById("reader-page-input"),
    penToggleBtn: () => document.getElementById("pen-toggle-btn"),
    penColorInput: () => document.getElementById("pen-color-input"),
    penWidthInput: () => document.getElementById("pen-width-input"),
    penWidthLabel: () => document.getElementById("pen-width-label"),
    clearAllBtn: () => document.getElementById("clear-all-btn"),
    notebookToggleBtn: () => document.getElementById("notebook-toggle-btn"),
    workspace: () => document.getElementById("reader-workspace"),
    readerStage: () => document.getElementById("reader-stage"),
    notebookPanel: () => document.getElementById("notebook-panel"),
    notebookPaperStack: () => document.getElementById("notebook-paper-stack"),
    notebookDrawCanvas: () => document.getElementById("notebook-draw-canvas"),
    renderCanvas: () => document.getElementById("pdf-render-canvas"),
    drawCanvas: () => document.getElementById("pdf-draw-canvas"),
    loadingEl: () => document.getElementById("reader-loading"),
    errorBanner: () => document.getElementById("reader-error-banner"),
    canvasStack: () => document.getElementById("pdf-canvas-stack"),
    zoomHud: () => document.getElementById("pdf-zoom-hud"),
    zoomOutBtn: () => document.getElementById("pdf-zoom-out-btn"),
    zoomResetBtn: () => document.getElementById("pdf-zoom-reset-btn"),
    zoomInBtn: () => document.getElementById("pdf-zoom-in-btn")
  };

  function clampZoom(value) {
    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 1000) / 1000));
  }

  function showError(msg) {
    const banner = els.errorBanner();
    if (!banner) return;
    banner.textContent = msg;
    banner.classList.remove("hidden");
  }

  function clearError() {
    const banner = els.errorBanner();
    if (!banner) return;
    banner.textContent = "";
    banner.classList.add("hidden");
  }

  function updateZoomUI() {
    const resetBtn = els.zoomResetBtn();
    if (resetBtn) {
      resetBtn.textContent = `${Math.round(state.zoom * 100)}%`;
    }
  }

  function updateControlsUI() {
    const { t } = window.HelfrexI18n;
    const totalEl = els.pageTotal();
    if (totalEl) {
      totalEl.textContent = `/ ${state.totalPages}`;
    }

    const input = els.pageInput();
    if (input) {
      input.value = String(state.currentPage);
      input.max = String(Math.max(1, state.totalPages));
    }

    const prev = els.prevBtn();
    const next = els.nextBtn();
    if (prev) prev.disabled = state.currentPage <= 1 || state.totalPages === 0;
    if (next) next.disabled = state.currentPage >= state.totalPages || state.totalPages === 0;

    const penBtn = els.penToggleBtn();
    if (penBtn) {
      penBtn.setAttribute("aria-pressed", state.penEnabled ? "true" : "false");
      penBtn.textContent = state.penEnabled ? t("penOn") : t("penOff");
      penBtn.classList.toggle("btn-primary", state.penEnabled);
      penBtn.classList.toggle("btn-secondary", !state.penEnabled);
    }

    const drawCanvas = els.drawCanvas();
    if (drawCanvas) {
      drawCanvas.classList.toggle("is-drawing", state.penEnabled);
    }

    const workspace = els.workspace();
    const nbPanel = els.notebookPanel();
    const nbBtn = els.notebookToggleBtn();
    if (workspace) workspace.classList.toggle("is-split", state.notebookOpen);
    if (nbPanel) nbPanel.classList.toggle("hidden", !state.notebookOpen);
    if (nbBtn) nbBtn.setAttribute("aria-pressed", state.notebookOpen ? "true" : "false");

    updateZoomUI();
  }

  function saveCurrentDrawings() {
    const pdfCanvas = els.drawCanvas();
    if (pdfCanvas && pdfCanvas.width > 0 && pdfCanvas.height > 0 && state.currentPage > 0) {
      state.pageDrawings[state.currentPage] = pdfCanvas.toDataURL("image/png");
    }
    const nbCanvas = els.notebookDrawCanvas();
    if (nbCanvas && nbCanvas.width > 0 && nbCanvas.height > 0 && state.currentPage > 0) {
      state.pageNotebookDrawings[state.currentPage] = nbCanvas.toDataURL("image/png");
    }
  }

  function restoreCanvasImage(canvas, dataUrl) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!dataUrl) return;
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = dataUrl;
  }

  function applyDisplayZoomStyles(targetZoom) {
    const stack = els.canvasStack();
    const renderCanvas = els.renderCanvas();
    if (!stack || !renderCanvas || state.baseWidth <= 0 || state.baseHeight <= 0) return;

    const displayW = Math.max(1, Math.round(state.baseWidth * targetZoom));
    const displayH = Math.max(1, Math.round(state.baseHeight * targetZoom));
    stack.style.width = `${displayW}px`;
    stack.style.height = `${displayH}px`;
    renderCanvas.style.width = `${displayW}px`;
    renderCanvas.style.height = `${displayH}px`;
  }

  async function renderPage(pageNum, updateOverlaySizes) {
    if (!state.pdfDoc) return;
    const { t } = window.HelfrexI18n;
    const renderCanvas = els.renderCanvas();
    const drawCanvas = els.drawCanvas();
    const nbCanvas = els.notebookDrawCanvas();
    const stack = els.canvasStack();
    const stage = els.readerStage();
    if (!renderCanvas || !drawCanvas || !nbCanvas || !stack) return;

    try {
      if (state.renderTask) {
        state.renderTask.cancel();
      }

      const page = await state.pdfDoc.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });

      if (updateOverlaySizes || state.baseWidth <= 0 || state.baseHeight <= 0) {
        const stageWidth = stage ? Math.max(280, stage.clientWidth - 36) : 780;
        const maxScale = state.notebookOpen ? 1.25 : 1.45;
        state.baseScale = Math.min(maxScale, stageWidth / baseViewport.width);
        const fittedViewport = page.getViewport({ scale: state.baseScale });
        state.baseWidth = Math.floor(fittedViewport.width);
        state.baseHeight = Math.floor(fittedViewport.height);

        const overlayDpr = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
        drawCanvas.width = Math.floor(state.baseWidth * overlayDpr);
        drawCanvas.height = Math.floor(state.baseHeight * overlayDpr);

        nbCanvas.width = Math.floor(state.baseWidth * overlayDpr);
        nbCanvas.height = Math.floor(state.baseHeight * overlayDpr);
        nbCanvas.style.width = `${state.baseWidth}px`;
        nbCanvas.style.height = `${state.baseHeight}px`;
      }

      const displayW = Math.max(1, Math.round(state.baseWidth * state.zoom));
      const displayH = Math.max(1, Math.round(state.baseHeight * state.zoom));
      stack.style.width = `${displayW}px`;
      stack.style.height = `${displayH}px`;
      renderCanvas.style.width = `${displayW}px`;
      renderCanvas.style.height = `${displayH}px`;

      // High-DPI backing resolution for sharp text on phones, Retina displays, and zoomed views
      const rawDpr = window.devicePixelRatio || 1;
      const targetDpr = Math.min(3, Math.max(2, rawDpr));
      const maxCanvasDim = 4096;
      const idealBackingW = displayW * targetDpr;
      const idealBackingH = displayH * targetDpr;
      const clampRatio = Math.min(1, maxCanvasDim / Math.max(idealBackingW, idealBackingH, 1));
      const backingW = Math.max(1, Math.floor(idealBackingW * clampRatio));
      const renderScale = backingW / baseViewport.width;
      const hiResViewport = page.getViewport({ scale: renderScale });

      renderCanvas.width = Math.floor(hiResViewport.width);
      renderCanvas.height = Math.floor(hiResViewport.height);

      const ctx = renderCanvas.getContext("2d");
      state.renderTask = page.render({ canvasContext: ctx, viewport: hiResViewport });
      await state.renderTask.promise;
      state.renderTask = null;

      if (updateOverlaySizes) {
        restoreCanvasImage(drawCanvas, state.pageDrawings[pageNum]);
        restoreCanvasImage(nbCanvas, state.pageNotebookDrawings[pageNum]);
      }
      updateControlsUI();
    } catch (err) {
      if (err && err.name === "RenderingCancelledException") {
        return;
      }
      showError(t("pdfLoadError") + (err && err.message ? ` (${err.message})` : ""));
    }
  }

  function scheduleHiResZoomRender() {
    if (state.zoomRenderTimer !== null) {
      window.clearTimeout(state.zoomRenderTimer);
    }
    state.zoomRenderTimer = window.setTimeout(() => {
      state.zoomRenderTimer = null;
      renderPage(state.currentPage, false);
    }, 110);
  }

  function updateZoomAroundPoint(nextZoomRaw, clientX, clientY) {
    if (!state.pdfDoc) return;
    const stage = els.readerStage();
    const stack = els.canvasStack();
    const prevZoom = state.zoom;
    const nextZoom = clampZoom(nextZoomRaw);

    if (Math.abs(nextZoom - prevZoom) < 0.001) return;

    let ratioX = 0.5;
    let ratioY = 0.5;
    let offsetInStageX = stage ? stage.clientWidth / 2 : 0;
    let offsetInStageY = stage ? stage.clientHeight / 2 : 0;

    if (stage && stack && typeof clientX === "number" && typeof clientY === "number") {
      const stageRect = stage.getBoundingClientRect();
      const stackRect = stack.getBoundingClientRect();
      offsetInStageX = clientX - stageRect.left;
      offsetInStageY = clientY - stageRect.top;
      if (stackRect.width > 0 && stackRect.height > 0) {
        ratioX = Math.min(1, Math.max(0, (clientX - stackRect.left) / stackRect.width));
        ratioY = Math.min(1, Math.max(0, (clientY - stackRect.top) / stackRect.height));
      }
    }

    state.zoom = nextZoom;
    updateZoomUI();
    applyDisplayZoomStyles(nextZoom);

    if (stage && stack) {
      const nextStackRect = stack.getBoundingClientRect();
      const stageRect = stage.getBoundingClientRect();
      const targetClientX = nextStackRect.left + ratioX * nextStackRect.width;
      const targetClientY = nextStackRect.top + ratioY * nextStackRect.height;
      stage.scrollLeft += targetClientX - (stageRect.left + offsetInStageX);
      stage.scrollTop += targetClientY - (stageRect.top + offsetInStageY);
    }

    scheduleHiResZoomRender();
  }

  async function goToPage(targetPage) {
    if (!state.pdfDoc) return;
    const clamped = Math.max(1, Math.min(state.totalPages, targetPage));
    if (clamped === state.currentPage) {
      updateControlsUI();
      return;
    }
    saveCurrentDrawings();
    state.currentPage = clamped;
    await renderPage(state.currentPage, true);
  }

  async function openBook(book, onBack) {
    const { t } = window.HelfrexI18n;
    state.onBackCallback = onBack;
    state.pdfDoc = null;
    state.currentPage = 1;
    state.totalPages = 0;
    state.pageDrawings = {};
    state.pageNotebookDrawings = {};
    state.penEnabled = false;
    state.notebookOpen = false;
    state.zoom = 1;
    state.baseWidth = 0;
    state.baseHeight = 0;
    state.baseScale = 1;
    if (state.zoomRenderTimer !== null) {
      window.clearTimeout(state.zoomRenderTimer);
      state.zoomRenderTimer = null;
    }

    clearError();
    const stack = els.canvasStack();
    if (stack) stack.classList.add("hidden");

    const zoomHud = els.zoomHud();
    if (zoomHud) zoomHud.classList.add("hidden");

    const loading = els.loadingEl();
    if (loading) loading.classList.remove("hidden");

    const titleEl = els.bookTitle();
    if (titleEl) titleEl.textContent = book.title || "";

    const view = els.readerView();
    if (view) view.classList.remove("hidden");

    updateControlsUI();

    if (!window.pdfjsLib) {
      if (loading) loading.classList.add("hidden");
      showError(t("pdfLoadError"));
      return;
    }

    try {
      const base = window.__HELFREX_BASE__ || "";
      const pdfUrl = book.pdf_path.startsWith("http")
        ? book.pdf_path
        : `${base}/${book.pdf_path.replace(/^\/+/, "")}`;

      const loadingTask = window.pdfjsLib.getDocument({ url: pdfUrl });
      const pdfDoc = await loadingTask.promise;

      if (!pdfDoc || !pdfDoc.numPages || pdfDoc.numPages < 1) {
        throw new Error("Empty PDF document");
      }

      state.pdfDoc = pdfDoc;
      state.totalPages = pdfDoc.numPages;
      state.currentPage = 1;

      if (loading) loading.classList.add("hidden");
      if (stack) stack.classList.remove("hidden");
      if (zoomHud) zoomHud.classList.remove("hidden");

      await renderPage(1, true);
    } catch (err) {
      if (loading) loading.classList.add("hidden");
      state.totalPages = 0;
      state.currentPage = 0;
      updateControlsUI();
      showError(t("pdfLoadError") + (err && err.message ? ` (${err.message})` : ""));
    }
  }

  function closeReader() {
    if (state.zoomRenderTimer !== null) {
      window.clearTimeout(state.zoomRenderTimer);
      state.zoomRenderTimer = null;
    }
    const view = els.readerView();
    if (view) view.classList.add("hidden");
    state.pdfDoc = null;
    if (typeof state.onBackCallback === "function") {
      state.onBackCallback();
    }
  }

  function clearCurrentPageDrawings() {
    const drawCanvas = els.drawCanvas();
    if (drawCanvas) {
      const ctx = drawCanvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
    }
    delete state.pageDrawings[state.currentPage];

    const nbCanvas = els.notebookDrawCanvas();
    if (nbCanvas) {
      const nbCtx = nbCanvas.getContext("2d");
      if (nbCtx) nbCtx.clearRect(0, 0, nbCanvas.width, nbCanvas.height);
    }
    delete state.pageNotebookDrawings[state.currentPage];
  }

  function bindPenCanvas(canvas, requirePenToggle, flagName) {
    if (!canvas) return;

    function getCoords(evt) {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      return {
        x: (evt.clientX - rect.left) * scaleX,
        y: (evt.clientY - rect.top) * scaleY
      };
    }

    canvas.addEventListener("pointerdown", (evt) => {
      if (requirePenToggle && !state.penEnabled) return;
      if (requirePenToggle && state.activeTouchCount >= 2) return;
      state[flagName] = true;
      canvas.setPointerCapture(evt.pointerId);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const pos = getCoords(evt);
      const strokeScale = state.baseWidth > 0 ? canvas.width / state.baseWidth : 1;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = state.penColor;
      ctx.lineWidth = state.penWidth * strokeScale;
    });

    canvas.addEventListener("pointermove", (evt) => {
      if (!state[flagName]) return;
      if (requirePenToggle && state.activeTouchCount >= 2) {
        state[flagName] = false;
        return;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const pos = getCoords(evt);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    });

    const endStroke = () => {
      if (!state[flagName]) return;
      state[flagName] = false;
      saveCurrentDrawings();
    };

    canvas.addEventListener("pointerup", endStroke);
    canvas.addEventListener("pointercancel", endStroke);
  }

  function bindPdfZoomGestures() {
    const stage = els.readerStage();
    if (!stage) return;

    let pinchStartDist = 0;
    let pinchStartZoom = 1;

    function getTouchDist(touches) {
      const t0 = touches[0];
      const t1 = touches[1];
      return Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
    }

    function getTouchMid(touches) {
      return {
        x: (touches[0].clientX + touches[1].clientX) / 2,
        y: (touches[0].clientY + touches[1].clientY) / 2
      };
    }

    stage.addEventListener("wheel", (evt) => {
      if (!state.pdfDoc) return;
      if (evt.ctrlKey || evt.metaKey) {
        evt.preventDefault();
        evt.stopPropagation();
        const factor = Math.exp(-evt.deltaY * 0.0045);
        updateZoomAroundPoint(state.zoom * factor, evt.clientX, evt.clientY);
      }
    }, { passive: false });

    stage.addEventListener("touchstart", (evt) => {
      state.activeTouchCount = evt.touches.length;
      if (!state.pdfDoc) return;
      if (evt.touches.length === 2) {
        evt.preventDefault();
        state.isDrawingPdf = false;
        pinchStartDist = getTouchDist(evt.touches);
        pinchStartZoom = state.zoom;
      }
    }, { passive: false });

    stage.addEventListener("touchmove", (evt) => {
      state.activeTouchCount = evt.touches.length;
      if (!state.pdfDoc) return;
      if (evt.touches.length === 2 && pinchStartDist > 0) {
        evt.preventDefault();
        const dist = getTouchDist(evt.touches);
        const mid = getTouchMid(evt.touches);
        updateZoomAroundPoint(pinchStartZoom * (dist / pinchStartDist), mid.x, mid.y);
      }
    }, { passive: false });

    const onTouchEnd = (evt) => {
      state.activeTouchCount = evt.touches.length;
      if (evt.touches.length < 2) {
        pinchStartDist = 0;
      }
    };

    stage.addEventListener("touchend", onTouchEnd, { passive: true });
    stage.addEventListener("touchcancel", onTouchEnd, { passive: true });
    stage.addEventListener("gesturestart", (evt) => evt.preventDefault(), { passive: false });
    stage.addEventListener("gesturechange", (evt) => evt.preventDefault(), { passive: false });
  }

  function initEvents() {
    els.backBtn()?.addEventListener("click", closeReader);

    els.prevBtn()?.addEventListener("click", () => {
      if (state.currentPage > 1) goToPage(state.currentPage - 1);
    });

    els.nextBtn()?.addEventListener("click", () => {
      if (state.currentPage < state.totalPages) goToPage(state.currentPage + 1);
    });

    els.jumpForm()?.addEventListener("submit", (evt) => {
      evt.preventDefault();
      const { t } = window.HelfrexI18n;
      const val = parseInt(els.pageInput()?.value || "", 10);
      if (!Number.isFinite(val) || val < 1 || val > state.totalPages) {
        showError(t("invalidPageInput"));
        return;
      }
      clearError();
      goToPage(val);
    });

    els.penToggleBtn()?.addEventListener("click", () => {
      state.penEnabled = !state.penEnabled;
      updateControlsUI();
    });

    els.penColorInput()?.addEventListener("input", (evt) => {
      state.penColor = evt.target.value;
    });

    els.penWidthInput()?.addEventListener("input", (evt) => {
      state.penWidth = parseInt(evt.target.value, 10) || 3;
      const lbl = els.penWidthLabel();
      if (lbl) lbl.textContent = `${state.penWidth}px`;
    });

    els.notebookToggleBtn()?.addEventListener("click", async () => {
      saveCurrentDrawings();
      state.notebookOpen = !state.notebookOpen;
      updateControlsUI();
      if (state.pdfDoc) {
        await renderPage(state.currentPage, true);
      }
    });

    els.clearAllBtn()?.addEventListener("click", clearCurrentPageDrawings);

    els.zoomOutBtn()?.addEventListener("click", () => {
      updateZoomAroundPoint(state.zoom - 0.25);
    });
    els.zoomResetBtn()?.addEventListener("click", () => {
      updateZoomAroundPoint(1);
    });
    els.zoomInBtn()?.addEventListener("click", () => {
      updateZoomAroundPoint(state.zoom + 0.25);
    });

    document.addEventListener("helfrex:langchange", () => {
      if (!els.readerView()?.classList.contains("hidden")) {
        updateControlsUI();
      }
    });

    bindPenCanvas(els.drawCanvas(), true, "isDrawingPdf");
    bindPenCanvas(els.notebookDrawCanvas(), false, "isDrawingNotebook");
    bindPdfZoomGestures();
  }

  document.addEventListener("DOMContentLoaded", initEvents);

  window.HelfrexPdfViewer = {
    openBook,
    closeReader
  };
})();
