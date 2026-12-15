import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Minus,
  NotebookPen,
  PenTool,
  Plus,
} from 'lucide-react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { LangCode, TRANSLATIONS } from '../i18n';
import { pdfjsLib } from '../pdfUtils';
import { BookItem } from '../types';

interface PdfReaderProps {
  book: BookItem;
  lang: LangCode;
  onBack: () => void;
}

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 4;

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 1000) / 1000));
}

export function PdfReader({ book, lang, onBack }: PdfReaderProps) {
  const t = TRANSLATIONS[lang];

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [pageInput, setPageInput] = useState<string>('1');
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [penEnabled, setPenEnabled] = useState<boolean>(false);
  const [penColor, setPenColor] = useState<string>('#1e293b');
  const [penWidth, setPenWidth] = useState<number>(3);
  const [notebookOpen, setNotebookOpen] = useState<boolean>(false);
  const [zoomPercent, setZoomPercent] = useState<number>(100);

  const pageDrawingsRef = useRef<Record<number, string>>({});
  const pageNotebookDrawingsRef = useRef<Record<number, string>>({});

  const stageRef = useRef<HTMLDivElement | null>(null);
  const pdfStackRef = useRef<HTMLDivElement | null>(null);
  const renderCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const notebookCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const renderTaskRef = useRef<RenderTask | null>(null);
  const isDrawingPdfRef = useRef<boolean>(false);
  const isDrawingNotebookRef = useRef<boolean>(false);

  const zoomRef = useRef<number>(1);
  const baseSizeRef = useRef<{ width: number; height: number; baseScale: number }>({
    width: 0,
    height: 0,
    baseScale: 1,
  });
  const activeTouchCountRef = useRef<number>(0);
  const zoomRenderTimerRef = useRef<number | null>(null);
  const renderedPageMetaRef = useRef<{ page: number; notebookOpen: boolean }>({
    page: 0,
    notebookOpen: false,
  });

  // Load PDF document
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMessage(null);
    setPdfDoc(null);
    setCurrentPage(1);
    setTotalPages(0);
    setPageInput('1');
    zoomRef.current = 1;
    setZoomPercent(100);
    baseSizeRef.current = { width: 0, height: 0, baseScale: 1 };
    renderedPageMetaRef.current = { page: 0, notebookOpen: false };
    pageDrawingsRef.current = {};
    pageNotebookDrawingsRef.current = {};

    const pdfUrl =
      book.pdf_path.startsWith('/') || book.pdf_path.startsWith('http')
        ? book.pdf_path
        : `/${book.pdf_path}`;

    (async () => {
      try {
        const loaded = await pdfjsLib.getDocument({ url: pdfUrl }).promise;
        if (cancelled) return;
        if (!loaded || !loaded.numPages || loaded.numPages < 1) {
          throw new Error('Empty PDF document');
        }
        setPdfDoc(loaded);
        setTotalPages(loaded.numPages);
        setCurrentPage(1);
        setPageInput('1');
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '';
        setErrorMessage(msg ? `${t.pdfLoadError} (${msg})` : t.pdfLoadError);
        setTotalPages(0);
        setCurrentPage(0);
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (zoomRenderTimerRef.current !== null) {
        window.clearTimeout(zoomRenderTimerRef.current);
      }
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
      }
    };
  }, [book.id, book.pdf_path]);

  const restoreCanvasImage = (
    canvas: HTMLCanvasElement | null,
    dataUrl: string | undefined
  ) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!dataUrl) return;
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = dataUrl;
  };

  const applyDisplayZoomStyles = useCallback((nextZoom: number) => {
    const { width, height } = baseSizeRef.current;
    const stack = pdfStackRef.current;
    const renderCanvas = renderCanvasRef.current;
    if (!stack || !renderCanvas || width <= 0 || height <= 0) return;

    const displayW = Math.max(1, Math.round(width * nextZoom));
    const displayH = Math.max(1, Math.round(height * nextZoom));
    stack.style.width = `${displayW}px`;
    stack.style.height = `${displayH}px`;
    renderCanvas.style.width = `${displayW}px`;
    renderCanvas.style.height = `${displayH}px`;
  }, []);

  const renderPdfAtZoom = useCallback(
    async (pageNumber: number, targetZoom: number, updateOverlaySizes: boolean) => {
      if (!pdfDoc || pageNumber < 1) return;

      const renderCanvas = renderCanvasRef.current;
      const drawCanvas = drawCanvasRef.current;
      const nbCanvas = notebookCanvasRef.current;
      const stack = pdfStackRef.current;
      if (!renderCanvas || !drawCanvas || !stack) return;

      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
        }

        const page = await pdfDoc.getPage(pageNumber);
        const baseViewport = page.getViewport({ scale: 1 });

        let baseWidth = baseSizeRef.current.width;
        let baseHeight = baseSizeRef.current.height;
        let baseScale = baseSizeRef.current.baseScale;

        if (updateOverlaySizes || baseWidth <= 0 || baseHeight <= 0) {
          const stageWidth = stageRef.current
            ? Math.max(280, stageRef.current.clientWidth - 36)
            : 760;
          const maxScale = notebookOpen ? 1.25 : 1.45;
          baseScale = Math.min(maxScale, stageWidth / baseViewport.width);
          const fittedViewport = page.getViewport({ scale: baseScale });
          baseWidth = Math.floor(fittedViewport.width);
          baseHeight = Math.floor(fittedViewport.height);
          baseSizeRef.current = { width: baseWidth, height: baseHeight, baseScale };

          const overlayDpr = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
          drawCanvas.width = Math.floor(baseWidth * overlayDpr);
          drawCanvas.height = Math.floor(baseHeight * overlayDpr);

          if (nbCanvas) {
            nbCanvas.width = Math.floor(baseWidth * overlayDpr);
            nbCanvas.height = Math.floor(baseHeight * overlayDpr);
            nbCanvas.style.width = `${baseWidth}px`;
            nbCanvas.style.height = `${baseHeight}px`;
          }
        }

        const displayW = Math.max(1, Math.round(baseWidth * targetZoom));
        const displayH = Math.max(1, Math.round(baseHeight * targetZoom));

        stack.style.width = `${displayW}px`;
        stack.style.height = `${displayH}px`;
        renderCanvas.style.width = `${displayW}px`;
        renderCanvas.style.height = `${displayH}px`;

        // High-DPI backing resolution so text stays razor-sharp on mobile, Retina, and zoomed views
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

        const ctx = renderCanvas.getContext('2d');
        if (!ctx) return;

        const task = page.render({
          canvasContext: ctx,
          canvas: renderCanvas,
          viewport: hiResViewport,
        });
        renderTaskRef.current = task;
        await task.promise;
        renderTaskRef.current = null;

        if (updateOverlaySizes) {
          restoreCanvasImage(drawCanvas, pageDrawingsRef.current[pageNumber]);
          restoreCanvasImage(nbCanvas, pageNotebookDrawingsRef.current[pageNumber]);
        }
        setPageInput(String(pageNumber));
      } catch (err) {
        if (
          err &&
          typeof err === 'object' &&
          'name' in err &&
          (err as { name: string }).name === 'RenderingCancelledException'
        ) {
          return;
        }
        const msg = err instanceof Error ? err.message : '';
        setErrorMessage(msg ? `${t.pdfLoadError} (${msg})` : t.pdfLoadError);
      }
    },
    [pdfDoc, notebookOpen, t.pdfLoadError]
  );

  // Render active page when page, document, or split notebook mode changes
  useEffect(() => {
    if (!pdfDoc || currentPage < 1) return;
    const frameId = window.requestAnimationFrame(() => {
      renderedPageMetaRef.current = { page: currentPage, notebookOpen };
      renderPdfAtZoom(currentPage, zoomRef.current, true);
    });
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [pdfDoc, currentPage, notebookOpen, renderPdfAtZoom]);

  const scheduleHiResZoomRender = useCallback(
    (nextZoom: number) => {
      if (zoomRenderTimerRef.current !== null) {
        window.clearTimeout(zoomRenderTimerRef.current);
      }
      zoomRenderTimerRef.current = window.setTimeout(() => {
        zoomRenderTimerRef.current = null;
        renderPdfAtZoom(currentPage, nextZoom, false);
      }, 110);
    },
    [currentPage, renderPdfAtZoom]
  );

  const updateZoomAroundPoint = useCallback(
    (nextZoomRaw: number, clientX?: number, clientY?: number) => {
      const stage = stageRef.current;
      const stack = pdfStackRef.current;
      const prevZoom = zoomRef.current;
      const nextZoom = clampZoom(nextZoomRaw);

      if (Math.abs(nextZoom - prevZoom) < 0.001) return;

      let ratioX = 0.5;
      let ratioY = 0.5;
      let offsetInStageX = stage ? stage.clientWidth / 2 : 0;
      let offsetInStageY = stage ? stage.clientHeight / 2 : 0;

      if (stage && stack && typeof clientX === 'number' && typeof clientY === 'number') {
        const stageRect = stage.getBoundingClientRect();
        const stackRect = stack.getBoundingClientRect();
        offsetInStageX = clientX - stageRect.left;
        offsetInStageY = clientY - stageRect.top;
        if (stackRect.width > 0 && stackRect.height > 0) {
          ratioX = Math.min(1, Math.max(0, (clientX - stackRect.left) / stackRect.width));
          ratioY = Math.min(1, Math.max(0, (clientY - stackRect.top) / stackRect.height));
        }
      }

      zoomRef.current = nextZoom;
      setZoomPercent(Math.round(nextZoom * 100));
      applyDisplayZoomStyles(nextZoom);

      if (stage && stack) {
        const nextStackRect = stack.getBoundingClientRect();
        const stageRect = stage.getBoundingClientRect();
        const targetClientX = nextStackRect.left + ratioX * nextStackRect.width;
        const targetClientY = nextStackRect.top + ratioY * nextStackRect.height;
        stage.scrollLeft += targetClientX - (stageRect.left + offsetInStageX);
        stage.scrollTop += targetClientY - (stageRect.top + offsetInStageY);
      }

      scheduleHiResZoomRender(nextZoom);
    },
    [applyDisplayZoomStyles, scheduleHiResZoomRender]
  );

  // Bind PDF-only zoom gestures: Ctrl+Wheel, Laptop Trackpad Pinch, Mobile 2-finger Pinch
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || loading || !pdfDoc) return;

    let pinchStartDist = 0;
    let pinchStartZoom = 1;

    const getTouchDist = (touches: TouchList) => {
      const t0 = touches[0];
      const t1 = touches[1];
      return Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
    };

    const getTouchMid = (touches: TouchList) => ({
      x: (touches[0].clientX + touches[1].clientX) / 2,
      y: (touches[0].clientY + touches[1].clientY) / 2,
    });

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        e.stopPropagation();
        const factor = Math.exp(-e.deltaY * 0.0045);
        updateZoomAroundPoint(zoomRef.current * factor, e.clientX, e.clientY);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      activeTouchCountRef.current = e.touches.length;
      if (e.touches.length === 2) {
        e.preventDefault();
        isDrawingPdfRef.current = false;
        pinchStartDist = getTouchDist(e.touches);
        pinchStartZoom = zoomRef.current;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      activeTouchCountRef.current = e.touches.length;
      if (e.touches.length === 2 && pinchStartDist > 0) {
        e.preventDefault();
        const dist = getTouchDist(e.touches);
        const mid = getTouchMid(e.touches);
        updateZoomAroundPoint(pinchStartZoom * (dist / pinchStartDist), mid.x, mid.y);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      activeTouchCountRef.current = e.touches.length;
      if (e.touches.length < 2) {
        pinchStartDist = 0;
      }
    };

    const onGesturePrevent = (e: Event) => {
      e.preventDefault();
    };

    stage.addEventListener('wheel', onWheel, { passive: false });
    stage.addEventListener('touchstart', onTouchStart, { passive: false });
    stage.addEventListener('touchmove', onTouchMove, { passive: false });
    stage.addEventListener('touchend', onTouchEnd, { passive: true });
    stage.addEventListener('touchcancel', onTouchEnd, { passive: true });
    stage.addEventListener('gesturestart', onGesturePrevent, { passive: false });
    stage.addEventListener('gesturechange', onGesturePrevent, { passive: false });

    return () => {
      stage.removeEventListener('wheel', onWheel);
      stage.removeEventListener('touchstart', onTouchStart);
      stage.removeEventListener('touchmove', onTouchMove);
      stage.removeEventListener('touchend', onTouchEnd);
      stage.removeEventListener('touchcancel', onTouchEnd);
      stage.removeEventListener('gesturestart', onGesturePrevent);
      stage.removeEventListener('gesturechange', onGesturePrevent);
    };
  }, [loading, pdfDoc, updateZoomAroundPoint]);

  const saveCurrentCanvases = () => {
    const drawCanvas = drawCanvasRef.current;
    if (drawCanvas && drawCanvas.width > 0 && currentPage >= 1) {
      pageDrawingsRef.current[currentPage] = drawCanvas.toDataURL('image/png');
    }
    const nbCanvas = notebookCanvasRef.current;
    if (nbCanvas && nbCanvas.width > 0 && currentPage >= 1) {
      pageNotebookDrawingsRef.current[currentPage] =
        nbCanvas.toDataURL('image/png');
    }
  };

  const navigatePage = (nextPage: number) => {
    if (!pdfDoc || totalPages < 1) return;
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    if (clamped === currentPage) {
      setPageInput(String(currentPage));
      return;
    }
    saveCurrentCanvases();
    setErrorMessage(null);
    setCurrentPage(clamped);
  };

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageInput, 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > totalPages) {
      setErrorMessage(t.invalidPageInput);
      setPageInput(String(currentPage));
      return;
    }
    setErrorMessage(null);
    navigatePage(parsed);
  };

  const handleToggleNotebook = () => {
    saveCurrentCanvases();
    setNotebookOpen((v) => !v);
  };

  const handleClearCurrentPage = () => {
    const drawCanvas = drawCanvasRef.current;
    if (drawCanvas) {
      drawCanvas
        .getContext('2d')
        ?.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
    }
    delete pageDrawingsRef.current[currentPage];

    const nbCanvas = notebookCanvasRef.current;
    if (nbCanvas) {
      nbCanvas
        .getContext('2d')
        ?.clearRect(0, 0, nbCanvas.width, nbCanvas.height);
    }
    delete pageNotebookDrawingsRef.current[currentPage];
  };

  const getPointerCoords = (
    canvas: HTMLCanvasElement,
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    };
  };

  const handleCanvasPointerDown = (
    canvas: HTMLCanvasElement | null,
    activeFlag: React.MutableRefObject<boolean>,
    requirePenToggle: boolean,
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    if (!canvas || (requirePenToggle && !penEnabled)) return;
    if (requirePenToggle && activeTouchCountRef.current >= 2) return;
    activeFlag.current = true;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPointerCoords(canvas, e);
    const strokeScale = baseSizeRef.current.width > 0 ? canvas.width / baseSizeRef.current.width : 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = penColor;
    ctx.lineWidth = penWidth * strokeScale;
  };

  const handleCanvasPointerMove = (
    canvas: HTMLCanvasElement | null,
    activeFlag: React.MutableRefObject<boolean>,
    requirePenToggle: boolean,
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    if (!canvas || !activeFlag.current) return;
    if (requirePenToggle && activeTouchCountRef.current >= 2) {
      activeFlag.current = false;
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPointerCoords(canvas, e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handleCanvasPointerUp = (activeFlag: React.MutableRefObject<boolean>) => {
    if (!activeFlag.current) return;
    activeFlag.current = false;
    saveCurrentCanvases();
  };

  return (
    <section className="flex min-h-screen flex-col bg-[#141619]">
      {/* Reader Toolbar */}
      <header className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-3 border-b border-[#2f343d] bg-[#1b1e23] px-5 py-3 pl-44 max-md:pl-5 max-md:pt-16">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-lg border border-[#2f343d] bg-[#23272e] px-3.5 py-2 text-sm font-semibold text-[#f1f3f5] transition-colors hover:border-[#404754] hover:bg-[#2b3038] whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t.backToMenu}</span>
          </button>
          <h2 className="truncate max-w-[220px] text-sm font-semibold text-[#f1f3f5]">
            {book.title}
          </h2>
        </div>

        {/* Inline < [ 1 ] / 5 > Page Control */}
        <div className="flex items-center">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#2f343d] bg-[#23272e] p-1">
            <button
              type="button"
              disabled={currentPage <= 1 || totalPages === 0}
              onClick={() => navigatePage(currentPage - 1)}
              aria-label="Previous page"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#f1f3f5] transition-colors hover:bg-[#2b3038] disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <form
              onSubmit={handleJumpSubmit}
              className="inline-flex items-center gap-1.5"
            >
              <input
                type="number"
                min={1}
                max={Math.max(1, totalPages)}
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                aria-label="Page number"
                className="font-mono-nums h-[30px] w-12 rounded-md border border-[#404754] bg-[#141619] px-1 text-center text-sm font-semibold text-[#f1f3f5] focus:border-[#10b981] focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <span className="font-mono-nums pr-1 text-sm text-[#a1a8b3]">
                / {totalPages}
              </span>
            </form>

            <button
              type="button"
              disabled={currentPage >= totalPages || totalPages === 0}
              onClick={() => navigatePage(currentPage + 1)}
              aria-label="Next page"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#f1f3f5] transition-colors hover:bg-[#2b3038] disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Pen + Clear + Split Yellowed Notebook Tools */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={penEnabled}
            onClick={() => setPenEnabled((v) => !v)}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg border px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap ${
              penEnabled
                ? 'border-[#10b981] bg-[#10b981] text-[#06281e]'
                : 'border-[#2f343d] bg-[#23272e] text-[#f1f3f5] hover:bg-[#2b3038]'
            }`}
          >
            <PenTool className="h-4 w-4" />
            <span>{penEnabled ? t.penOn : t.penOff}</span>
          </button>

          <input
            type="color"
            value={penColor}
            onChange={(e) => setPenColor(e.target.value)}
            title={t.penColor}
            aria-label={t.penColor}
            className="h-[38px] w-[38px] cursor-pointer rounded-lg border border-[#2f343d] bg-[#23272e] p-0.5"
          />

          <label className="inline-flex h-[38px] items-center gap-2 rounded-lg border border-[#2f343d] bg-[#23272e] px-2.5">
            <span className="font-mono-nums min-w-[30px] text-xs text-[#a1a8b3]">
              {penWidth}px
            </span>
            <input
              type="range"
              min={1}
              max={16}
              value={penWidth}
              onChange={(e) => setPenWidth(Number(e.target.value) || 3)}
              className="w-20 accent-[#10b981]"
            />
          </label>

          <button
            type="button"
            onClick={handleClearCurrentPage}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-400/35 bg-red-500/10 px-3.5 py-1.5 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500/20 whitespace-nowrap"
          >
            <Eraser className="h-4 w-4" />
            <span>{t.clearBtn}</span>
          </button>

          <button
            type="button"
            aria-pressed={notebookOpen}
            onClick={handleToggleNotebook}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap ${
              notebookOpen
                ? 'bg-[#059669] text-white'
                : 'bg-[#10b981] text-[#06281e] hover:bg-[#059669] hover:text-white'
            }`}
          >
            <NotebookPen className="h-4 w-4" />
            <span>{t.notebookBtn}</span>
          </button>
        </div>
      </header>

      {errorMessage && (
        <div
          role="alert"
          className="mx-5 mt-4 rounded-lg border border-red-400/35 bg-red-500/10 px-4 py-3 text-sm text-red-300"
        >
          {errorMessage}
        </div>
      )}

      {/* Workspace (Single or Equal 50/50 Split with Yellowed Pen-Only Notebook Sheet) */}
      <div
        className={`grid flex-1 items-start gap-4 p-5 pb-20 ${
          notebookOpen ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        <div className="relative flex min-h-[65vh] flex-col rounded-xl border border-[#2f343d] bg-[#1b1e23]">
          <div
            ref={stageRef}
            style={{ touchAction: 'pan-x pan-y' }}
            className="flex max-h-[82vh] min-h-[65vh] flex-1 flex-col items-start overflow-auto p-4"
          >
            {loading && (
              <div className="mx-auto my-12 text-sm text-[#a1a8b3]">{t.loadingPdf}</div>
            )}

            {!loading && pdfDoc && (
              <div
                ref={pdfStackRef}
                className="relative mx-auto shrink-0 bg-white shadow-2xl"
              >
                <canvas
                  ref={renderCanvasRef}
                  className="block"
                />
                <canvas
                  ref={drawCanvasRef}
                  onPointerDown={(e) =>
                    handleCanvasPointerDown(
                      drawCanvasRef.current,
                      isDrawingPdfRef,
                      true,
                      e
                    )
                  }
                  onPointerMove={(e) =>
                    handleCanvasPointerMove(
                      drawCanvasRef.current,
                      isDrawingPdfRef,
                      true,
                      e
                    )
                  }
                  onPointerUp={() => handleCanvasPointerUp(isDrawingPdfRef)}
                  onPointerCancel={() => handleCanvasPointerUp(isDrawingPdfRef)}
                  className={`absolute inset-0 h-full w-full touch-none ${
                    penEnabled
                      ? 'pointer-events-auto cursor-crosshair'
                      : 'pointer-events-none'
                  }`}
                />
              </div>
            )}
          </div>

          {!loading && pdfDoc && (
            <div className="pointer-events-auto absolute right-3 bottom-3 z-20 inline-flex items-center gap-1 rounded-lg border border-[#2f343d] bg-[#141619]/92 p-1 shadow-lg backdrop-blur-sm">
              <button
                type="button"
                onClick={() => updateZoomAroundPoint(zoomRef.current - 0.25)}
                aria-label="Zoom out PDF"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#f1f3f5] transition-colors hover:bg-[#23272e]"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => updateZoomAroundPoint(1)}
                className="font-mono-nums min-w-[48px] rounded-md px-1.5 py-1 text-center text-xs font-semibold text-[#f1f3f5] transition-colors hover:bg-[#23272e]"
              >
                {zoomPercent}%
              </button>
              <button
                type="button"
                onClick={() => updateZoomAroundPoint(zoomRef.current + 0.25)}
                aria-label="Zoom in PDF"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#f1f3f5] transition-colors hover:bg-[#23272e]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {notebookOpen && (
          <aside
            aria-label={t.notebookBtn}
            className="flex min-h-[65vh] flex-col items-start justify-start overflow-auto rounded-xl border border-[#2f343d] bg-[#1b1e23] p-4"
          >
            <div className="notebook-paper-sheet relative mx-auto shrink-0 shadow-2xl">
              <canvas
                ref={notebookCanvasRef}
                onPointerDown={(e) =>
                  handleCanvasPointerDown(
                    notebookCanvasRef.current,
                    isDrawingNotebookRef,
                    false,
                    e
                  )
                }
                onPointerMove={(e) =>
                  handleCanvasPointerMove(
                    notebookCanvasRef.current,
                    isDrawingNotebookRef,
                    false,
                    e
                  )
                }
                onPointerUp={() => handleCanvasPointerUp(isDrawingNotebookRef)}
                onPointerCancel={() =>
                  handleCanvasPointerUp(isDrawingNotebookRef)
                }
                className="block touch-none cursor-crosshair"
              />
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}
