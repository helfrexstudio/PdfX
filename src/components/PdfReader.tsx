import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Eraser,
  NotebookPen,
  PenTool,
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

  const pageDrawingsRef = useRef<Record<number, string>>({});
  const pageNotebookDrawingsRef = useRef<Record<number, string>>({});
  const stageRef = useRef<HTMLDivElement | null>(null);
  const renderCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const notebookCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const isDrawingPdfRef = useRef<boolean>(false);
  const isDrawingNotebookRef = useRef<boolean>(false);

  // Load PDF document
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMessage(null);
    setPdfDoc(null);
    setCurrentPage(1);
    setTotalPages(0);
    setPageInput('1');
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

  // Render active page and match yellowed notebook sheet dimensions identically
  useEffect(() => {
    if (!pdfDoc || currentPage < 1) return;
    let cancelled = false;

    const frameId = window.requestAnimationFrame(async () => {
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
        }
        const page = await pdfDoc.getPage(currentPage);
        if (cancelled) return;

        const renderCanvas = renderCanvasRef.current;
        const drawCanvas = drawCanvasRef.current;
        const nbCanvas = notebookCanvasRef.current;
        if (!renderCanvas || !drawCanvas) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const stageWidth = stageRef.current
          ? Math.max(300, stageRef.current.clientWidth - 40)
          : 760;
        const maxScale = notebookOpen ? 1.2 : 1.45;
        const targetScale = Math.min(maxScale, stageWidth / baseViewport.width);

        const viewport = page.getViewport({ scale: targetScale });
        const w = Math.floor(viewport.width);
        const h = Math.floor(viewport.height);

        renderCanvas.width = w;
        renderCanvas.height = h;
        drawCanvas.width = w;
        drawCanvas.height = h;
        if (nbCanvas) {
          nbCanvas.width = w;
          nbCanvas.height = h;
        }

        const ctx = renderCanvas.getContext('2d');
        if (!ctx) return;

        const task = page.render({
          canvasContext: ctx,
          canvas: renderCanvas,
          viewport,
        });
        renderTaskRef.current = task;
        await task.promise;
        if (cancelled) return;

        restoreCanvasImage(drawCanvas, pageDrawingsRef.current[currentPage]);
        restoreCanvasImage(
          nbCanvas,
          pageNotebookDrawingsRef.current[currentPage]
        );
        setPageInput(String(currentPage));
      } catch (err) {
        if (
          err &&
          typeof err === 'object' &&
          'name' in err &&
          (err as { name: string }).name === 'RenderingCancelledException'
        ) {
          return;
        }
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : '';
          setErrorMessage(msg ? `${t.pdfLoadError} (${msg})` : t.pdfLoadError);
        }
      }
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frameId);
    };
  }, [pdfDoc, currentPage, notebookOpen]);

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
    activeFlag.current = true;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPointerCoords(canvas, e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = penColor;
    ctx.lineWidth = penWidth;
  };

  const handleCanvasPointerMove = (
    canvas: HTMLCanvasElement | null,
    activeFlag: React.MutableRefObject<boolean>,
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    if (!canvas || !activeFlag.current) return;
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
        <div
          ref={stageRef}
          className="flex min-h-[65vh] flex-col items-center justify-start overflow-auto rounded-xl border border-[#2f343d] bg-[#1b1e23] p-4"
        >
          {loading && (
            <div className="my-12 text-sm text-[#a1a8b3]">{t.loadingPdf}</div>
          )}

          {!loading && pdfDoc && (
            <div className="relative inline-block bg-white shadow-2xl">
              <canvas
                ref={renderCanvasRef}
                className="block h-auto max-w-full"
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

        {notebookOpen && (
          <aside
            aria-label={t.notebookBtn}
            className="flex min-h-[65vh] flex-col items-center justify-start overflow-auto rounded-xl border border-[#2f343d] bg-[#1b1e23] p-4"
          >
            <div className="notebook-paper-sheet relative inline-block shadow-2xl">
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
                    e
                  )
                }
                onPointerUp={() => handleCanvasPointerUp(isDrawingNotebookRef)}
                onPointerCancel={() =>
                  handleCanvasPointerUp(isDrawingNotebookRef)
                }
                className="block h-auto max-w-full touch-none cursor-crosshair"
              />
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}
