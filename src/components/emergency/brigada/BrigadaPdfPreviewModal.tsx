import React, { useEffect } from 'react';
import { X, Download, FileText, CheckCircle2 } from 'lucide-react';
import { GeneratedPdfResult } from '../../../services/brigadaPdfService';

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
  useEffect(() => {
    const currentUrl = pdfResult?.blobUrl;
    return () => {
      if (currentUrl) {
        URL.revokeObjectURL(currentUrl);
      }
    };
  }, [pdfResult]);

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

        {/* Embedded PDF Viewer + Mobile Fallback */}
        <div className="flex-1 bg-slate-100 relative overflow-hidden flex flex-col">
          <iframe
            src={pdfResult.blobUrl}
            title={pdfResult.title}
            className="w-full h-full border-0 flex-1"
          />
          <div className="sm:hidden bg-white border-t border-slate-200 px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-slate-600">
            <span>Si tu dispositivo no previsualiza el PDF integrado:</span>
            <button
              type="button"
              onClick={() => pdfResult.save()}
              className="font-bold text-[#0A2958] underline shrink-0 cursor-pointer"
            >
              Guardar archivo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
