import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Link2,
  RefreshCw,
  Upload,
  Check,
  Copy,
  Code2,
  AlertCircle,
  CheckCircle2,
  Users,
  ExternalLink,
  Trash2,
  FileSpreadsheet,
} from 'lucide-react';
import {
  ACCIDENTALIDAD_APPS_SCRIPT_CODE,
  APPS_SCRIPT_CODE,
} from '../../config/appsScriptTemplate';
import {
  HeadcountMap,
  accidentalidadDriveService,
} from '../../services/accidentalidadDriveService';
import { TARGET_DRIVE_FOLDER } from '../../services/googleDriveService';
import { AccidentalidadDataset } from '../../types/accidentalidad';
import { formatSedeShort } from '../../config/constants';

interface AccidentalidadDriveModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableSedes: string[];
  currentDataset: AccidentalidadDataset | null;
  onUpdated: (dataset: AccidentalidadDataset | null, message: string) => void;
}

export const AccidentalidadDriveModal: React.FC<AccidentalidadDriveModalProps> = ({
  isOpen,
  onClose,
  availableSedes,
  currentDataset,
  onUpdated,
}) => {
  const [webAppUrl, setWebAppUrl] = useState('');
  const [spreadsheetInput, setSpreadsheetInput] = useState('');
  const [scriptMode, setScriptMode] = useState<'standalone' | 'unified'>('standalone');
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [headcountDraft, setHeadcountDraft] = useState<HeadcountMap>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setWebAppUrl(accidentalidadDriveService.getDedicatedAppsScriptUrl());
    setSpreadsheetInput(accidentalidadDriveService.getSpreadsheetId());
    setHeadcountDraft(accidentalidadDriveService.getHeadcountMap());
    setStatus(null);
    setCopied(false);
  }, [isOpen]);

  if (!isOpen) return null;

  const activeScript =
    scriptMode === 'standalone' ? ACCIDENTALIDAD_APPS_SCRIPT_CODE : APPS_SCRIPT_CODE;
  const mainUrl = accidentalidadDriveService.getMainAppsScriptUrl();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeScript);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = activeScript;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleSyncDrive = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = webAppUrl.trim();
    const effectiveUrl = cleanUrl || mainUrl;

    if (!effectiveUrl || !effectiveUrl.startsWith('https://script.google.com/')) {
      setStatus({
        type: 'error',
        message: 'Pega una URL válida de Aplicación Web de Google Apps Script (https://script.google.com/...).',
      });
      return;
    }

    setIsBusy(true);
    setStatus(null);
    try {
      if (cleanUrl) accidentalidadDriveService.setAppsScriptUrl(cleanUrl);
      if (spreadsheetInput.trim()) accidentalidadDriveService.setSpreadsheetId(spreadsheetInput.trim());

      const res = await accidentalidadDriveService.syncFromDrive(
        effectiveUrl,
        spreadsheetInput.trim() || undefined
      );
      if (!res.success || !res.dataset) {
        setStatus({ type: 'error', message: res.message });
        return;
      }
      setStatus({ type: 'success', message: res.message });
      onUpdated(res.dataset, res.message);
    } finally {
      setIsBusy(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsBusy(true);
    setStatus(null);
    try {
      const res = await accidentalidadDriveService.importFromFile(file);
      if (!res.success || !res.dataset) {
        setStatus({ type: 'error', message: res.message });
        return;
      }
      setStatus({ type: 'success', message: res.message });
      onUpdated(res.dataset, res.message);
    } finally {
      setIsBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveHeadcount = () => {
    accidentalidadDriveService.saveHeadcountMap(headcountDraft);
    setStatus({
      type: 'success',
      message: 'Promedio de personas guardado. Las tasas se recalcularon automáticamente.',
    });
    if (currentDataset) {
      onUpdated(currentDataset, 'Promedio de personas actualizado.');
    }
  };

  const handleDisconnect = () => {
    accidentalidadDriveService.disconnect();
    setWebAppUrl('');
    setSpreadsheetInput('');
    setStatus({
      type: 'success',
      message: 'Configuración de Google Drive eliminada en este navegador.',
    });
  };

  const sedesForInputs = Array.from(new Set(['MG-MG', ...availableSedes])).sort();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="acc-modal-title"
    >
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#0A2958] text-white flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="acc-modal-title" className="text-sm font-bold text-[#0A2958] truncate">
                Conexión de Accidentalidad (Google Drive y Excel)
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Lee todas las hojas del archivo &ldquo;Accidentalidad&rdquo;, una por sede.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="w-9 h-9 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-6">
          {status && (
            <div
              className={`flex items-start gap-2.5 px-3.5 py-3 rounded-lg border text-xs ${
                status.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {status.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{status.message}</span>
            </div>
          )}

          {/* Option 1: Direct Excel / CSV Upload */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-900">
                1. Cargar archivo local (.xlsx, .xls o .csv)
              </h3>
              <span className="text-[11px] text-slate-500">Soporta varias hojas por sede</span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileUpload}
                className="hidden"
                aria-label="Seleccionar archivo Excel o CSV de Accidentalidad"
              />
              <button
                type="button"
                disabled={isBusy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-4 h-4 text-[#0A2958]" />
                <span>Seleccionar Excel / CSV</span>
              </button>
              {currentDataset && (
                <span className="text-[11px] text-slate-500">
                  Actual: <strong className="text-slate-700">{currentDataset.spreadsheetName}</strong>
                  {' · '}
                  {currentDataset.records.length} registros en {currentDataset.sheets.length}{' '}
                  {currentDataset.sheets.length === 1 ? 'hoja' : 'hojas'}
                </span>
              )}
            </div>
          </section>

          <hr className="border-slate-200" />

          {/* Option 2: Google Drive Apps Script */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-900">
                2. Sincronizar en línea con Google Drive
              </h3>
              <a
                href={TARGET_DRIVE_FOLDER.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0A2958] hover:underline"
              >
                <span>Abrir {TARGET_DRIVE_FOLDER.name}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <form onSubmit={handleSyncDrive} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  URL o ID de la hoja de cálculo &ldquo;Accidentalidad&rdquo; (opcional si está en la carpeta)
                </label>
                <input
                  type="text"
                  value={spreadsheetInput}
                  onChange={(e) => setSpreadsheetInput(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-[#0A2958] focus:ring-2 focus:ring-[#0A2958]/10"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  URL Aplicación Web de Google Apps Script{' '}
                  {mainUrl ? '(opcional si ya actualizaste tu Script Unificado)' : ''}
                </label>
                <input
                  type="url"
                  value={webAppUrl}
                  onChange={(e) => setWebAppUrl(e.target.value)}
                  placeholder={mainUrl || 'https://script.google.com/macros/s/.../exec'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-[#0A2958] focus:ring-2 focus:ring-[#0A2958]/10"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={isBusy}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0A2958] text-white text-xs font-semibold hover:bg-[#123970] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                  <span>{isBusy ? 'Sincronizando...' : 'Conectar y sincronizar Drive'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowCode((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span>{showCode ? 'Ocultar script' : 'Ver script Apps Script'}</span>
                </button>

                {(webAppUrl || spreadsheetInput) && (
                  <button
                    type="button"
                    onClick={handleDisconnect}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-50 transition-colors cursor-pointer ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Desconectar</span>
                  </button>
                )}
              </div>
            </form>

            {showCode && (
              <div className="mt-2 rounded-lg border border-slate-200 overflow-hidden bg-slate-950">
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-900 border-b border-slate-800">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setScriptMode('standalone')}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        scriptMode === 'standalone'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Solo Accidentalidad
                    </button>
                    <button
                      type="button"
                      onClick={() => setScriptMode('unified')}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        scriptMode === 'unified'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Script Unificado
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copiado' : 'Copiar código'}</span>
                  </button>
                </div>
                <pre className="p-3 text-[10px] leading-relaxed text-slate-200 max-h-48 overflow-auto font-mono">
                  {activeScript.slice(0, 4500)}
                  {activeScript.length > 4500 ? '\n// ... (al copiar se copia el script completo)' : ''}
                </pre>
              </div>
            )}
          </section>

          <hr className="border-slate-200" />

          {/* Option 3: Promedio Personas */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0A2958]" />
              <h3 className="text-xs font-bold text-slate-900">
                3. Promedio de personas (base para tasa de accidentalidad)
              </h3>
            </div>
            <p className="text-[11px] text-slate-500">
              Ajusta el promedio de trabajadores por sede para calcular la Tasa de AT y la Tasa de AT Negados. Si se deja en blanco, se usa el conteo activo del Maestro de Personal.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {sedesForInputs.map((sede) => (
                <div key={sede}>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Sede {formatSedeShort(sede)}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={headcountDraft[sede] ?? ''}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setHeadcountDraft((prev) => ({
                        ...prev,
                        [sede]: Number.isFinite(val) && val > 0 ? Math.round(val) : 0,
                      }));
                    }}
                    placeholder="Ej. 822"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs tabular-nums focus:outline-none focus:border-[#0A2958]"
                  />
                </div>
              ))}
            </div>
            <div>
              <button
                type="button"
                onClick={handleSaveHeadcount}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition-colors cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Guardar promedio de personas</span>
              </button>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
