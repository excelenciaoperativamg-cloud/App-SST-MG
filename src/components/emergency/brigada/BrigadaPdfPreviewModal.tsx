import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Download,
  FileText,
  CheckCircle2,
  Loader2,
  ZoomIn,
  ZoomOut,
  AlertTriangle,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { GeneratedPdfResult } from '../../../services/brigadaPdfService';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

interface BrigadaPdfPreviewModalProps {
  pdfResult: GeneratedPdfResult | null;
  onClose: () => void;
  subtitle?: string;
}

export const BrigadaPdfPreviewModal: React.FC<BrigadaPdfPreviewModalProps> = ({
  pdfResult,
  onClose,
  subtitle,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const currentUrl = pdfResult?.blobUrl;
    return () => {
      if (currentUrl) {
        URL.revokeObjectURL(currentUrl);
      }
    };
  }, [pdfResult]);

  useEffect(() => {
    if (!pdfResult) {
      setPageCount(0);
      setRenderError(null);
      return;
    }

    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    const renderPdf = async () => {
      const container = containerRef.current;
      if (!container) return;

      setRendering(true);
      setRenderError(null);
      container.innerHTML = '';

      try {
        const buffer = await pdfResult.blob.arrayBuffer();
        if (cancelled) return;

        loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        const pdf = await loadingTask.promise;
        if (cancelled) return;

        setPageCount(pdf.numPages);
        const availableWidth = Math.max(280, Math.min(820, container.clientWidth - 32));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
          if (cancelled) break;
          const page = await pdf.getPage(pageNum);
          const unscaledViewport = page.getViewport({ scale: 1 });
          const baseScale = availableWidth / unscaledViewport.width;
          const cssScale = baseScale * zoom;
          const viewport = page.getViewport({ scale: cssScale * dpr });

          const pageWrapper = document.createElement('div');
          pageWrapper.className =
            'mx-auto bg-white shadow-md rounded-lg overflow-hidden border border-slate-300/80 mb-4 relative';
          pageWrapper.style.width = `${Math.round(unscaledViewport.width * cssScale)}px`;

          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          canvas.style.width = '100%';
          canvas.style.height = 'auto';
          canvas.style.display = 'block';

          const ctx = canvas.getContext('2d');
          if (!ctx) continue;

          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
          if (cancelled) break;

          const badge = document.createElement('div');
          badge.className =
            'text-[10px] font-bold text-slate-500 bg-slate-50 border-t border-slate-200 px-3 py-1 text-right';
          badge.textContent = `Página ${pageNum} de ${pdf.numPages}`;

          pageWrapper.appendChild(canvas);
          pageWrapper.appendChild(badge);
          container.appendChild(pageWrapper);
        }
      } catch (err: any) {
        if (!cancelled) {
          setRenderError(
            err?.message || 'No se pudo mostrar la vista previa. Puedes descargar el archivo directamente.'
          );
        }
      } finally {
        if (!cancelled) {
          setRendering(false);
        }
      }
    };

    renderPdf();

    return () => {
      cancelled = true;
      if (loadingTask) {
        loadingTask.destroy().catch(() => {});
      }
    };
  }, [pdfResult, zoom]);

  if (!pdfResult) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="w-full max-w-4xl h-[92vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Top Bar */}
        <div className="bg-[#0A2958] text-white px-4 py-3 flex items-center justify-between gap-3 border-b-2 border-[#E60000]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black truncate">{pdfResult.title}</h3>
              <p className="text-[11px] text-slate-300 flex items-center gap-1.5 truncate">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{subtitle || 'Documento PDF oficial generado — MG Consultores S.A.S.'}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-1 rounded-xl bg-white/10 px-1.5 py-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))}
                aria-label="Alejar"
                className="p-1 rounded-lg hover:bg-white/15 text-white cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-bold w-11 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2, Number((z + 0.2).toFixed(2))))}
                aria-label="Acercar"
                className="p-1 rounded-lg hover:bg-white/15 text-white cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => pdfResult.save()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#E60000] hover:bg-red-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Descargar PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar vista previa PDF"
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-bar with page info */}
        {pageCount > 0 && !renderError && (
          <div className="bg-slate-50 border-b border-slate-200 px-4 py-1.5 flex items-center justify-between text-[11px] text-slate-600">
            <span className="font-semibold truncate">{pdfResult.fileName}</span>
            <span className="font-bold text-[#0A2958] shrink-0">
              {pageCount} {pageCount === 1 ? 'página' : 'páginas'}
            </span>
          </div>
        )}

        {/* Canvas PDF Viewer */}
        <div className="flex-1 bg-slate-200/80 relative overflow-auto p-3 sm:p-5">
          {rendering && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-200/80 backdrop-blur-[1px] gap-2">
              <Loader2 className="w-7 h-7 animate-spin text-[#0A2958]" />
              <span className="text-xs font-bold text-slate-700">
                Preparando vista previa del PDF...
              </span>
            </div>
          )}

          {renderError ? (
            <div className="max-w-md mx-auto mt-10 rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-sm space-y-3">
              <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
              <p className="text-xs font-semibold text-slate-700">{renderError}</p>
              <button
                type="button"
                onClick={() => pdfResult.save()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A2958] hover:bg-[#123e80] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Descargar PDF
              </button>
            </div>
          ) : (
            <div ref={containerRef} className="w-full min-h-[200px]" />
          )}
        </div>
      </div>
    </div>
  );
};
