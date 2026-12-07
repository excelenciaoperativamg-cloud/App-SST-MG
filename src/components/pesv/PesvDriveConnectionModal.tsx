import React, { useEffect, useState } from 'react';
import {
  X,
  FileSpreadsheet,
  ExternalLink,
  Copy,
  Check,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Link2,
  Trash2,
  Download,
  Code2,
  Database,
} from 'lucide-react';
import { APPS_SCRIPT_CODE, PESV_APPS_SCRIPT_CODE } from '../../config/appsScriptTemplate';
import { TARGET_DRIVE_FOLDER } from '../../services/googleDriveService';
import { pesvDriveService } from '../../services/pesvDriveService';
import type { PesvDataset } from '../../services/pesvFirebaseService';

interface PesvDriveConnectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentDataset: PesvDataset;
  onSynced: (message: string) => void;
}

const PESV_SHEETS_STRUCTURE = [
  {
    name: 'Resumen_PESV',
    desc: 'Tablero automático por sede (HA, SC, MG) con fórmulas de conteo de trabajadores, vehículos y comparendos.',
  },
  {
    name: 'Trabajadores',
    desc: 'ID, Cédula, Nombre, Sede, Área, Tipo_Usuario, Estado, Fecha_Registro, Última_Actualización.',
  },
  {
    name: 'Vehículos',
    desc: 'ID, Sede, Tipo_Vehículo, Placa, Código_Interno, Tarjeta_Propiedad, Responsable, Área, SOAT, Tecnomecánica, Licencia, URL_QR.',
  },
  {
    name: 'Comparendos_Educativos',
    desc: 'ID, Consecutivo, Fecha, Hora, Sede, Trabajador, Vehículo, Lugar, Hallazgos, Observaciones, Estado, Respuestas JSON.',
  },
  {
    name: 'Documentos_Vehículos',
    desc: 'ID, Sede, Vehículo, Responsable, Documento, Número, Expedición, Vencimiento, Vigencia, Enlace Drive del archivo.',
  },
  {
    name: 'Áreas',
    desc: 'ID, Nombre_Área, Activo (incluye automáticamente las 19 áreas operativas de MG).',
  },
];

export const PesvDriveConnectionModal: React.FC<PesvDriveConnectionModalProps> = ({
  isOpen,
  onClose,
  currentDataset,
  onSynced,
}) => {
  const [webAppUrl, setWebAppUrl] = useState('');
  const [spreadsheetInput, setSpreadsheetInput] = useState('');
  const [scriptMode, setScriptMode] = useState<'pesv' | 'unified'>('pesv');
  const [showCode, setShowCode] = useState(true);
  const [copied, setCopied] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setWebAppUrl(pesvDriveService.getDedicatedAppsScriptUrl());
      setSpreadsheetInput(pesvDriveService.getPesvSpreadsheetId());
      setStatus(null);
      setCopied(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const hasMainScript = Boolean(
    pesvDriveService.getMainAppsScriptUrl()?.startsWith('https://script.google.com/')
  );
  const activeCode = scriptMode === 'pesv' ? PESV_APPS_SCRIPT_CODE : APPS_SCRIPT_CODE;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = activeCode;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    }
  };

  const vercelEnvText = [
    `VITE_PESV_APPS_SCRIPT_URL=${webAppUrl.trim() || pesvDriveService.getEffectiveAppsScriptUrl() || 'https://script.google.com/macros/s/TU_SCRIPT_PESV/exec'}`,
    `VITE_PESV_SPREADSHEET_ID=${spreadsheetInput.trim() || pesvDriveService.getPesvSpreadsheetId() || 'ID_DE_TU_HOJA_PESV_EN_DRIVE'}`,
    `VITE_PUBLIC_APP_URL=${typeof window !== 'undefined' ? window.location.origin : 'https://app-sst-mg.vercel.app'}`,
  ].join('\n');

  const handleCopyVercelEnv = async () => {
    try {
      await navigator.clipboard.writeText(vercelEnvText);
      setCopiedEnv(true);
      setTimeout(() => setCopiedEnv(false), 3000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSetupAndSync = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = webAppUrl.trim();
    const effectiveUrl = cleanUrl || pesvDriveService.getMainAppsScriptUrl();

    if (!effectiveUrl || !effectiveUrl.startsWith('https://script.google.com/')) {
      setStatus({
        type: 'error',
        message:
          'Pega la URL de la Aplicación Web generada desde Apps Script (debe iniciar con https://script.google.com/...).',
      });
      return;
    }

    setBusy(true);
    setStatus(null);
    try {
      if (cleanUrl) {
        pesvDriveService.setPesvAppsScriptUrl(cleanUrl);
      }
      if (spreadsheetInput.trim()) {
        pesvDriveService.setPesvSpreadsheetId(spreadsheetInput.trim());
      }

      const res = await pesvDriveService.setupAndSync(
        effectiveUrl,
        spreadsheetInput.trim() || undefined
      );

      if (!res.success) {
        setStatus({ type: 'error', message: res.message });
        return;
      }

      if (res.spreadsheetId && !spreadsheetInput.trim()) {
        setSpreadsheetInput(res.spreadsheetId);
      }
      setStatus({ type: 'success', message: res.message });
      onSynced(res.message);
    } catch (err: any) {
      setStatus({
        type: 'error',
        message: err?.message || 'No fue posible conectar con el archivo PESV en Drive.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = () => {
    pesvDriveService.disconnect();
    setWebAppUrl('');
    setSpreadsheetInput('');
    setStatus({
      type: 'success',
      message: 'Desvinculado el archivo PESV de Google Drive en este navegador.',
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-6">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0A2958] via-[#123970] to-[#0A2958] text-white p-5 flex items-start justify-between border-b-2 border-[#E60000]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
              <FileSpreadsheet className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-[#0A2958] bg-emerald-300 px-2.5 py-0.5 rounded-full">
                Base de Datos PESV en Google Drive
              </span>
              <h2 className="text-lg font-bold text-white mt-1">
                Conectar e Inicializar Archivo PESV en Google Sheets
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto text-xs">
          {/* Excel Download Quick Box */}
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-black text-emerald-950 text-xs flex items-center gap-1.5">
                <Database className="w-4 h-4 text-emerald-700" />
                Estructura de la Base de Datos PESV (6 Hojas)
              </h3>
              <p className="text-[11px] text-emerald-900 mt-0.5">
                Puedes descargar la plantilla Excel ya armada (con los encabezados y áreas listas) para importarla en tu archivo en blanco de Drive, o dejar que el Script de abajo la cree automáticamente.
              </p>
            </div>
            <button
              type="button"
              onClick={() => pesvDriveService.downloadPesvBaseExcel(currentDataset)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold shrink-0 cursor-pointer shadow-xs"
            >
              <Download className="w-4 h-4" />
              <span>Descargar Base Excel (.xlsx)</span>
            </button>
          </div>

          {/* 6 Sheets Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {PESV_SHEETS_STRUCTURE.map((sh) => (
              <div
                key={sh.name}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1"
              >
                <div className="font-bold text-[#0A2958] flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#E60000]" />
                  {sh.name}
                </div>
                <p className="text-[11px] text-slate-600 leading-snug">{sh.desc}</p>
              </div>
            ))}
          </div>

          {/* Setup Instructions */}
          <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-[#0A2958] text-xs uppercase tracking-wide">
                Pasos para conectar tu archivo en blanco de Drive:
              </h3>
              <a
                href={TARGET_DRIVE_FOLDER.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-bold text-[#0A2958] hover:underline inline-flex items-center gap-1"
              >
                <span>Abrir carpeta {TARGET_DRIVE_FOLDER.name}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <ol className="list-decimal pl-5 space-y-1 text-slate-700 leading-relaxed">
              <li>
                Abre tu archivo en blanco de Google Sheets en Drive y ve a{' '}
                <strong>Extensiones ➔ Apps Script</strong>.
              </li>
              <li>
                Borra el contenido de <code>Código.gs</code>, copia el{' '}
                <strong>Script Dedicado PESV</strong> de abajo y pégalo. Guarda (💾).
              </li>
              <li>
                Haz clic en <strong>Implementar ➔ Nueva implementación ➔ Aplicación web</strong>, elige{' '}
                <em>Ejecutar como: Yo</em> y <em>Quién tiene acceso: Cualquier usuario</em>.
              </li>
              <li>
                Pega la URL de la aplicación web abajo (y opcionalmente el enlace de tu archivo) y presiona{' '}
                <strong>Crear Base en Drive y Sincronizar</strong>. El sistema creará automáticamente las 6 hojas en tu archivo en blanco.
              </li>
            </ol>
            {hasMainScript && (
              <p className="text-[11px] text-blue-900 bg-white/80 p-2 rounded-lg border border-blue-200">
                Nota: Si prefieres usar tu variable actual <code>VITE_APPS_SCRIPT_URL</code> sin crear otra en Vercel, actualiza ese script con la pestaña{' '}
                <strong>Script Unificado</strong> y pega aquí abajo únicamente el enlace de tu archivo PESV en blanco.
              </p>
            )}
          </div>

          {/* Connection Form */}
          <form onSubmit={handleSetupAndSync} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div>
              <label className="block font-bold text-[#0A2958] mb-1">
                URL o ID de tu archivo Google Sheets en blanco (PESV):
              </label>
              <input
                type="text"
                value={spreadsheetInput}
                onChange={(e) => setSpreadsheetInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/... (Opcional si pegas el script dentro del mismo archivo)"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#0A2958] mb-1">
                URL de la Aplicación Web (Apps Script de PESV):
              </label>
              <div className="relative">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="url"
                  value={webAppUrl}
                  onChange={(e) => setWebAppUrl(e.target.value)}
                  placeholder={
                    hasMainScript
                      ? 'Pega aquí la URL del script PESV (o déjalo vacío si actualizaste tu Script Unificado)'
                      : 'https://script.google.com/macros/s/AKfycb.../exec'
                  }
                  className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl font-mono text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#0A2958] hover:bg-[#123e80] text-white rounded-xl font-bold transition-colors disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
                <span>
                  {busy ? 'Creando base y sincronizando...' : 'Crear Base en Drive y Sincronizar'}
                </span>
              </button>

              {pesvDriveService.isConfigured() && (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-red-50 text-red-600 border border-red-200 rounded-xl font-semibold transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Desvincular</span>
                </button>
              )}
            </div>

            {status && (
              <div
                className={`p-3 rounded-xl border flex items-start gap-2 font-semibold ${
                  status.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {status.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                )}
                <span>{status.message}</span>
              </div>
            )}
          </form>

          {/* Vercel Environment Variables Box */}
          <div className="bg-slate-900 text-slate-100 rounded-xl p-4 border border-slate-700 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-bold text-emerald-300 text-xs">
                  Variables para Vercel (para sincronizar automáticamente en producción)
                </h4>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  En Vercel (Settings ➔ Environment Variables) agrega estas variables y vuelve a desplegar (Redeploy):
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyVercelEnv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer shrink-0"
              >
                {copiedEnv ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedEnv ? 'Variables Copiadas' : 'Copiar Variables'}</span>
              </button>
            </div>
            <pre className="rounded-lg bg-slate-950 p-3 font-mono text-[11px] text-emerald-200 overflow-x-auto leading-relaxed">
              {vercelEnvText}
            </pre>
            <p className="text-[11px] text-slate-400">
              Si ya tienes <code>VITE_APPS_SCRIPT_URL</code> en Vercel y actualizaste ese mismo Script con la pestaña <strong>Script Unificado</strong>, te basta con agregar <code>VITE_PESV_SPREADSHEET_ID</code> (el ID de tu libro PESV) y <code>VITE_PUBLIC_APP_URL</code>.
            </p>
          </div>

          {/* Code Block */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCode(!showCode)}
                  className="font-bold text-[#0A2958] hover:underline flex items-center gap-1.5 cursor-pointer"
                >
                  <Code2 className="w-4 h-4 text-[#E60000]" />
                  <span>{showCode ? 'Ocultar Código.gs' : 'Mostrar Código.gs'}</span>
                </button>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setScriptMode('pesv');
                      setCopied(false);
                    }}
                    className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                      scriptMode === 'pesv' ? 'bg-[#0A2958] text-white' : 'text-slate-600'
                    }`}
                  >
                    Script Dedicado PESV (Archivo Nuevo)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScriptMode('unified');
                      setCopied(false);
                    }}
                    className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                      scriptMode === 'unified' ? 'bg-[#E60000] text-white' : 'text-slate-600'
                    }`}
                  >
                    Script Unificado SG-SST
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopy}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                  copied
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#E60000] hover:bg-red-700 text-white shadow-xs'
                }`}
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? '¡Script Copiado!' : 'Copiar Script'}</span>
              </button>
            </div>

            {showCode && (
              <pre className="rounded-xl bg-slate-900 text-slate-100 p-4 font-mono text-[11px] overflow-x-auto max-h-72 overflow-y-auto border border-slate-700 leading-relaxed">
                {activeCode}
              </pre>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
