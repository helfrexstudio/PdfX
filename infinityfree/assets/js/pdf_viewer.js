(function () {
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
    renderTask: null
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
    canvasStack: () => document.getElementById("pdf-canvas-stack")
  };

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

  async function renderPage(pageNum) {
    if (!state.pdfDoc) return;
    const { t } = window.HelfrexI18n;
    const renderCanvas = els.renderCanvas();
    const drawCanvas = els.drawCanvas();
    const nbCanvas = els.notebookDrawCanvas();
    const stage = els.readerStage();
    if (!renderCanvas || !drawCanvas || !nbCanvas) return;

    try {
      if (state.renderTask) {
        state.renderTask.cancel();
      }

      const page = await state.pdfDoc.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const stageWidth = stage ? Math.max(320, stage.clientWidth - 40) : 780;
      const targetScale = state.notebookOpen
        ? Math.min(1.25, stageWidth / baseViewport.width)
        : Math.min(1.45, stageWidth / baseViewport.width);

      const viewport = page.getViewport({ scale: targetScale });
      const w = Math.floor(viewport.width);
      const h = Math.floor(viewport.height);

      renderCanvas.width = w;
      renderCanvas.height = h;
      drawCanvas.width = w;
      drawCanvas.height = h;
      nbCanvas.width = w;
      nbCanvas.height = h;

      const ctx = renderCanvas.getContext("2d");
      state.renderTask = page.render({ canvasContext: ctx, viewport });
      await state.renderTask.promise;
      state.renderTask = null;

      restoreCanvasImage(drawCanvas, state.pageDrawings[pageNum]);
      restoreCanvasImage(nbCanvas, state.pageNotebookDrawings[pageNum]);
      updateControlsUI();
    } catch (err) {
      if (err && err.name === "RenderingCancelledException") {
        return;
      }
      showError(t("pdfLoadError") + (err && err.message ? ` (${err.message})` : ""));
    }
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
    await renderPage(state.currentPage);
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

    clearError();
    const stack = els.canvasStack();
    if (stack) stack.classList.add("hidden");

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

      await renderPage(1);
    } catch (err) {
      if (loading) loading.classList.add("hidden");
      state.totalPages = 0;
      state.currentPage = 0;
      updateControlsUI();
      showError(t("pdfLoadError") + (err && err.message ? ` (${err.message})` : ""));
    }
  }

  function closeReader() {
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
      state[flagName] = true;
      canvas.setPointerCapture(evt.pointerId);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const pos = getCoords(evt);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = state.penColor;
      ctx.lineWidth = state.penWidth;
    });

    canvas.addEventListener("pointermove", (evt) => {
      if (!state[flagName]) return;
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
        await renderPage(state.currentPage);
      }
    });

    els.clearAllBtn()?.addEventListener("click", clearCurrentPageDrawings);

    document.addEventListener("helfrex:langchange", () => {
      if (!els.readerView()?.classList.contains("hidden")) {
        updateControlsUI();
      }
    });

    bindPenCanvas(els.drawCanvas(), true, "isDrawingPdf");
    bindPenCanvas(els.notebookDrawCanvas(), false, "isDrawingNotebook");
  }

  document.addEventListener("DOMContentLoaded", initEvents);

  window.HelfrexPdfViewer = {
    openBook,
    closeReader
  };
})();
