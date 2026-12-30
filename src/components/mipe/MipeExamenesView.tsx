import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  RefreshCw,
  Upload,
  Settings2,
  Search,
  Download,
  Copy,
  Check,
  Users,
  CheckCircle2,
  UserX,
  Stethoscope,
  GraduationCap,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Cloud,
} from 'lucide-react';
import {
  MIPE_TABS,
  MipeDataset,
  MipeExamenRecord,
  MipeTabKey,
  hasRealExamValue,
  hasRealSenaDate,
  normalizeMipeText,
} from '../../types/mipe';
import { mipeDriveService } from '../../services/mipeDriveService';
import { MIPE_APPS_SCRIPT_CODE } from '../../config/appsScriptTemplate';
import { useAuth } from '../../context/AuthContext';

function parseTurnoSortKey(turno: string): number {
  const m = String(turno || '').match(/(II|I)\s*-\s*(\d{4})/i);
  if (!m) return -1;
  const sem = m[1].toUpperCase() === 'II' ? 2 : 1;
  const year = parseInt(m[2], 10);
  return year * 10 + sem;
}

function renderExamBadge(val?: string) {
  const clean = String(val || '').trim();
  if (!clean) return <span className="text-slate-300">—</span>;
  const norm = normalizeMipeText(clean);
  if (norm === 'n/a' || norm === 'na') {
    return (
      <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
        {clean}
      </span>
    );
  }
  if (norm.includes('carta') || norm.includes('retiro')) {
    return (
      <span className="inline-block rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 whitespace-nowrap">
        {clean}
      </span>
    );
  }
  if (
    norm.includes('sin lectura') ||
    norm.includes('aplazado') ||
    norm.includes('pte') ||
    norm.includes('revisar')
  ) {
    return (
      <span className="inline-block rounded bg-orange-50 border border-orange-200 px-1.5 py-0.5 text-[10px] font-bold text-orange-800 whitespace-nowrap">
        {clean}
      </span>
    );
  }
  return <span className="text-slate-700 whitespace-nowrap">{clean}</span>;
}

function renderSenaBadge(val?: string) {
  const clean = String(val || '').trim();
  if (!clean) return <span className="text-slate-300">—</span>;
  const norm = normalizeMipeText(clean);
  if (norm.includes('sin curso')) {
    return (
      <span className="inline-block rounded bg-red-50 border border-red-200 px-1.5 py-0.5 text-[10px] font-bold text-red-700 whitespace-nowrap">
        {clean}
      </span>
    );
  }
  return (
    <span className="inline-block rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 whitespace-nowrap">
      {clean}
    </span>
  );
}

export const MipeExamenesView: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [activeTab, setActiveTab] = useState<MipeTabKey>('asperjadores');
  const [dataset, setDataset] = useState<MipeDataset | null>(() =>
    mipeDriveService.getDataset()
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [scriptUrlInput, setScriptUrlInput] = useState(() =>
    mipeDriveService.getDedicatedAppsScriptUrl()
  );
  const [sheetIdInput, setSheetIdInput] = useState(() =>
    mipeDriveService.getSpreadsheetId()
  );
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [turnoFilter, setTurnoFilter] = useState('TODOS');
  const [estadoFilter, setEstadoFilter] = useState<'TODOS' | 'ACTIVO' | 'RETIRO'>('TODOS');
  const [senaFilter, setSenaFilter] = useState<'TODOS' | 'CON_CURSO' | 'SIN_CURSO'>('TODOS');
  const [pageSize, setPageSize] = useState<number>(25);
  const [page, setPage] = useState(1);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Keep state in sync with global MIPE storage events
  useEffect(() => {
    const refresh = () => setDataset(mipeDriveService.getDataset());
    window.addEventListener('mg-sst-mipe-updated', refresh);
    return () => window.removeEventListener('mg-sst-mipe-updated', refresh);
  }, []);

  // Auto-connect to Drive on open; if no data cached yet, preload the attached MIPE CSV
  useEffect(() => {
    let cancelled = false;
    const bootstrap = async () => {
      const cached = mipeDriveService.getDataset();
      if (!cached || cached.records.length === 0) {
        const sample = await mipeDriveService.loadAttachedSample();
        if (!cancelled && sample) {
          setDataset(sample);
        }
      }

      if (mipeDriveService.isConfigured()) {
        setIsSyncing(true);
        const shouldForce =
          !cached ||
          cached.source === 'attached' ||
          cached.sheets.length <= 1;
        const res = await mipeDriveService.tryAutoSyncFromDrive({
          force: shouldForce,
        });
        if (!cancelled) {
          setIsSyncing(false);
          if (res.dataset) {
            setDataset(res.dataset);
            if (
              res.dataset.skippedSheets &&
              res.dataset.skippedSheets.length > 0
            ) {
              setStatusBanner({
                type: 'info',
                message: res.message,
              });
            }
          } else if (!res.success) {
            setStatusBanner({
              type: 'error',
              message: res.message,
            });
          }
        }
      }
    };
    bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  // Reset pagination & turno filter when tab changes
  useEffect(() => {
    setPage(1);
    setTurnoFilter('TODOS');
  }, [activeTab]);

  useEffect(() => {
    setPage(1);
  }, [search, turnoFilter, estadoFilter, senaFilter, pageSize]);

  const tabCounts = useMemo(() => {
    const counts: Record<MipeTabKey, number> = {
      asperjadores: 0,
      bomberos: 0,
      supervisores: 0,
      jefes: 0,
    };
    (dataset?.records || []).forEach((r) => {
      counts[r.tab] = (counts[r.tab] || 0) + 1;
    });
    return counts;
  }, [dataset]);

  const activeRecords = useMemo<MipeExamenRecord[]>(() => {
    return (dataset?.records || []).filter((r) => r.tab === activeTab);
  }, [dataset, activeTab]);

  const activeExtraHeaders = useMemo<string[]>(() => {
    const set = new Set<string>();
    (dataset?.sheets || [])
      .filter((s) => s.tab === activeTab)
      .forEach((s) => s.extraHeaders.forEach((h) => set.add(h)));
    return Array.from(set);
  }, [dataset, activeTab]);

  const availableTurnos = useMemo(() => {
    const set = new Set<string>();
    activeRecords.forEach((r) => {
      if (r.turno) set.add(r.turno);
    });
    return Array.from(set).sort(
      (a, b) => parseTurnoSortKey(b) - parseTurnoSortKey(a)
    );
  }, [activeRecords]);

  const stats = useMemo(() => {
    let activos = 0;
    let retiros = 0;
    let conExPeriodico = 0;
    let conSena = 0;
    activeRecords.forEach((r) => {
      const est = r.estado.toUpperCase();
      if (est.includes('ACTIVO')) activos += 1;
      else if (est.includes('RETIRO')) retiros += 1;
      if (hasRealExamValue(r.fechaExPeriodico)) conExPeriodico += 1;
      if (hasRealSenaDate(r.cursoSena)) conSena += 1;
    });
    return {
      total: activeRecords.length,
      activos,
      retiros,
      conExPeriodico,
      conSena,
    };
  }, [activeRecords]);

  const filteredRecords = useMemo(() => {
    const q = normalizeMipeText(search);
    return activeRecords.filter((r) => {
      if (turnoFilter !== 'TODOS' && r.turno !== turnoFilter) return false;
      if (estadoFilter === 'ACTIVO' && !r.estado.toUpperCase().includes('ACTIVO')) {
        return false;
      }
      if (estadoFilter === 'RETIRO' && !r.estado.toUpperCase().includes('RETIRO')) {
        return false;
      }
      if (senaFilter === 'CON_CURSO' && !hasRealSenaDate(r.cursoSena)) {
        return false;
      }
      if (senaFilter === 'SIN_CURSO' && hasRealSenaDate(r.cursoSena)) {
        return false;
      }
      if (!q) return true;
      const haystack = normalizeMipeText(
        [
          r.turno,
          r.cargo,
          r.estado,
          r.idRh,
          r.nombre,
          r.tipoDocumento,
          r.numeroDocumento,
          r.observacion,
          r.cursoSena,
          ...(r.extraFields ? Object.values(r.extraFields) : []),
        ].join(' ')
      );
      return haystack.includes(q);
    });
  }, [activeRecords, search, turnoFilter, estadoFilter, senaFilter]);

  const totalPages =
    pageSize <= 0 ? 1 : Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRecords = useMemo(() => {
    if (pageSize <= 0) return filteredRecords;
    const start = (safePage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, pageSize, safePage]);

  const handleSyncDrive = async () => {
    setIsSyncing(true);
    setStatusBanner(null);
    const res = await mipeDriveService.syncFromDrive();
    setIsSyncing(false);
    setStatusBanner({
      type: res.success ? 'success' : 'error',
      message: res.message,
    });
    if (res.dataset) setDataset(res.dataset);
  };

  const handleSaveConfigAndSync = async () => {
    mipeDriveService.setAppsScriptUrl(scriptUrlInput);
    mipeDriveService.setSpreadsheetId(sheetIdInput);
    setIsSyncing(true);
    setStatusBanner(null);
    const effectiveUrl =
      scriptUrlInput.trim() || mipeDriveService.getMainAppsScriptUrl();
    const res = await mipeDriveService.syncFromDrive(
      effectiveUrl,
      sheetIdInput
    );
    setIsSyncing(false);
    setStatusBanner({
      type: res.success ? 'success' : 'error',
      message: res.message,
    });
    if (res.dataset) {
      setDataset(res.dataset);
      setIsConfigOpen(false);
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsSyncing(true);
    setStatusBanner(null);
    const res = await mipeDriveService.importFromFile(file, activeTab);
    setIsSyncing(false);
    setStatusBanner({
      type: res.success ? 'success' : 'error',
      message: res.message,
    });
    if (res.dataset) setDataset(res.dataset);
  };

  const handleExportExcel = () => {
    if (filteredRecords.length === 0) return;
    const tabMeta = MIPE_TABS.find((t) => t.key === activeTab);
    const rows = filteredRecords.map((r) => {
      const base: Record<string, string> = {
        TURNO: r.turno,
        CARGO: r.cargo,
        ESTADO: r.estado,
        'ID RH': r.idRh,
        NOMBRE: r.nombre,
        'TIPO DOCUMENTO': r.tipoDocumento,
        'NUMERO DOCUMENTO': r.numeroDocumento,
        'FECHA EXPEDICION DOCUMENTO': r.fechaExpedicionDocumento,
        'FECHA NACIMIENTO': r.fechaNacimiento,
        EDAD: r.edad,
        'FECHA INGRESO TURNO': r.fechaIngresoTurno,
        'FECHA EX INGRESO': r.fechaExIngreso,
        'FECHA EX PERIODICO': r.fechaExPeriodico,
        'FECHA EX RETIRO': r.fechaExRetiro,
        'CURSO SENA': r.cursoSena,
        OBSERVACION: r.observacion,
      };
      activeExtraHeaders.forEach((h) => {
        base[h] = r.extraFields?.[h] || '';
      });
      return base;
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, tabMeta?.label || activeTab);
    XLSX.writeFile(
      wb,
      `MIPE_Examenes_${tabMeta?.label || activeTab}_${new Date()
        .toISOString()
        .slice(0, 10)}.xlsx`
    );
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(MIPE_APPS_SCRIPT_CODE);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const vercelEnvText = mipeDriveService.getVercelEnvSnippet(
    scriptUrlInput,
    sheetIdInput
  );

  const handleCopyVercelEnv = async () => {
    try {
      await navigator.clipboard.writeText(vercelEnvText);
      setCopiedEnv(true);
      setTimeout(() => setCopiedEnv(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const isDriveConnected = mipeDriveService.isConfigured();
  const activeTabMeta = MIPE_TABS.find((t) => t.key === activeTab)!;

  return (
    <div className="space-y-4">
      {/* Drive Sync Toolbar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-[#008C56]">
              <Cloud className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-black text-[#0A2958]">
                  Seguimiento Exámenes MIPE
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                    dataset?.source === 'drive'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : isDriveConnected
                      ? 'bg-sky-50 text-sky-700 border-sky-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {dataset?.source === 'drive'
                    ? 'Sincronizado con Drive'
                    : dataset?.source === 'upload'
                    ? 'Archivo importado'
                    : dataset?.source === 'attached'
                    ? 'Base inicial MIPE'
                    : 'Pendiente de conexión'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                {dataset
                  ? `Archivo: ${dataset.spreadsheetName} · ${dataset.records.length} registros${
                      dataset.syncedAt
                        ? ` · Actualizado ${new Date(
                            dataset.syncedAt
                          ).toLocaleString('es-CO', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}`
                        : ''
                    }`
                  : 'Conecta el archivo "MIPE" de Google Drive o importa un Excel/CSV.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSyncDrive}
              disabled={isSyncing || !isDriveConnected}
              title={
                isDriveConnected
                  ? 'Sincronizar automáticamente con el archivo MIPE en Drive'
                  : 'Configura la conexión Drive primero'
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#008C56] hover:bg-[#007346] disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
              />
              <span>{isSyncing ? 'Sincronizando...' : 'Sincronizar Drive'}</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={handleFileImport}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5 text-[#0A2958]" />
              <span>Importar Excel/CSV</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filteredRecords.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-emerald-700" />
              <span>Exportar</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setIsConfigOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
                  isConfigOpen
                    ? 'border-[#0A2958] bg-[#0A2958] text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Settings2 className="h-3.5 w-3.5" />
                <span>Configurar Drive</span>
              </button>
            )}
          </div>
        </div>

        {/* Status feedback */}
        {statusBanner && (
          <div
            className={`flex items-start justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              statusBanner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : statusBanner.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-sky-50 border-sky-200 text-sky-800'
            }`}
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span className="break-words">{statusBanner.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="text-[11px] underline shrink-0 cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Detected & skipped sheets diagnostics */}
        {dataset &&
          dataset.source === 'drive' &&
          (dataset.detectedSheetNames?.length ||
            dataset.skippedSheets?.length) ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            <span className="font-bold text-[#0A2958]">Hojas en Drive:</span>
            <span>
              {(dataset.detectedSheetNames || []).join(', ') || 'Ninguna'}
            </span>
            {dataset.skippedSheets && dataset.skippedSheets.length > 0 && (
              <span className="text-amber-700 font-semibold">
                · Omitidas:{' '}
                {dataset.skippedSheets
                  .map((s) => `${s.sheetName} (${s.reason})`)
                  .join('; ')}
              </span>
            )}
          </div>
        ) : null}

        {/* Collapsible Drive Config Drawer (Admin Only) */}
        {isAdmin && isConfigOpen && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  URL Google Apps Script dedicada (opcional si ya conectaste el script principal)
                </label>
                <input
                  type="url"
                  value={scriptUrlInput}
                  onChange={(e) => setScriptUrlInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#0A2958] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  ID o URL del archivo Google Sheets &quot;MIPE&quot; (opcional)
                </label>
                <input
                  type="text"
                  value={sheetIdInput}
                  onChange={(e) => setSheetIdInput(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#0A2958] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyScript}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-[#0A2958] cursor-pointer"
              >
                {copiedCode ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Código copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copiar código Apps Script MIPE</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-2">
                {mipeDriveService.getDedicatedAppsScriptUrl() && (
                  <button
                    type="button"
                    onClick={() => {
                      mipeDriveService.disconnect();
                      setScriptUrlInput('');
                      setSheetIdInput('');
                    }}
                    className="rounded-lg border border-red-200 bg-white hover:bg-red-50 px-3 py-1.5 text-[11px] font-bold text-red-600 cursor-pointer"
                  >
                    Desconectar URL dedicada
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveConfigAndSync}
                  disabled={isSyncing}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2958] hover:bg-[#123d80] px-4 py-1.5 text-[11px] font-bold text-white cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                  />
                  <span>Guardar y sincronizar</span>
                </button>
              </div>
            </div>

            {/* Vercel Environment Variables Box */}
            <div className="bg-slate-900 text-slate-100 rounded-xl p-4 border border-slate-700 space-y-2 mt-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold text-emerald-300 text-xs">
                    Variables para Vercel (para sincronizar todas las hojas en producción)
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
                  {copiedEnv ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedEnv ? 'Variables Copiadas' : 'Copiar Variables'}
                  </span>
                </button>
              </div>
              <pre className="rounded-lg bg-slate-950 p-3 font-mono text-[11px] text-emerald-200 overflow-x-auto leading-relaxed">
                {vercelEnvText}
              </pre>
              <p className="text-[11px] text-slate-400">
                Si ya usas <code>VITE_APPS_SCRIPT_URL</code> en Vercel, actualiza ese Apps Script con la función <code>getMipe</code> y publica una <strong>Nueva versión</strong> (Acceso: <em>Cualquier usuario</em>); luego agrega <code>VITE_MIPE_SPREADSHEET_ID</code> (o usa el script dedicado MIPE con <code>VITE_MIPE_APPS_SCRIPT_URL</code>) y haz <strong>Redeploy</strong>.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* 4 Tabs: Asperjadores / Bomberos / Supervisores / Jefes */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {MIPE_TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          const count = tabCounts[tab.key] || 0;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#0A2958] text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Total</span>
            <Users className="h-4 w-4 text-[#0A2958]" />
          </div>
          <div className="mt-1 text-2xl font-black text-[#0A2958]">
            {stats.total}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700 uppercase">
            <span>Activos</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1 text-2xl font-black text-emerald-700">
            {stats.activos}
          </div>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50/50 p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-red-700 uppercase">
            <span>Retiros</span>
            <UserX className="h-4 w-4 text-red-600" />
          </div>
          <div className="mt-1 text-2xl font-black text-red-700">
            {stats.retiros}
          </div>
        </div>
        <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-sky-700 uppercase">
            <span>Ex. Periódico</span>
            <Stethoscope className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-1 text-2xl font-black text-sky-700">
            {stats.conExPeriodico}
          </div>
        </div>
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 shadow-2xs col-span-2 md:col-span-1">
          <div className="flex items-center justify-between text-[11px] font-bold text-indigo-700 uppercase">
            <span>Curso SENA</span>
            <GraduationCap className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-1 text-2xl font-black text-indigo-700">
            {stats.conSena}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs flex flex-col md:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Buscar en ${activeTabMeta.label} por nombre, cédula, ID RH, cargo u observación...`}
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/15"
          />
        </div>
        <select
          value={turnoFilter}
          onChange={(e) => setTurnoFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-[#0A2958] focus:outline-none"
        >
          <option value="TODOS">Todos los turnos</option>
          {availableTurnos.map((t) => (
            <option key={t} value={t}>
              Turno {t}
            </option>
          ))}
        </select>
        <select
          value={estadoFilter}
          onChange={(e) =>
            setEstadoFilter(e.target.value as 'TODOS' | 'ACTIVO' | 'RETIRO')
          }
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-[#0A2958] focus:outline-none"
        >
          <option value="TODOS">Todos los estados</option>
          <option value="ACTIVO">Activos</option>
          <option value="RETIRO">Retiro</option>
        </select>
        <select
          value={senaFilter}
          onChange={(e) =>
            setSenaFilter(e.target.value as 'TODOS' | 'CON_CURSO' | 'SIN_CURSO')
          }
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-[#0A2958] focus:outline-none"
        >
          <option value="TODOS">Curso SENA (Todos)</option>
          <option value="CON_CURSO">Con curso SENA</option>
          <option value="SIN_CURSO">Sin curso SENA</option>
        </select>
      </div>

      {/* Data Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        {activeRecords.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 border border-slate-200 text-slate-500">
              <FileSpreadsheet className="h-7 w-7" />
            </div>
            <h3 className="text-sm font-black text-[#0A2958]">
              No hay datos cargados para la hoja &quot;{activeTabMeta.label}&quot;
            </h3>
            <p className="text-xs text-slate-500 max-w-lg mx-auto">
              {dataset?.source === 'attached' ? (
                <>
                  El archivo inicial de vista previa solo incluye la hoja{' '}
                  <strong>Asperjadores</strong>. Para cargar automáticamente{' '}
                  <strong>{activeTabMeta.label}</strong> desde Google Drive en Vercel,
                  sincroniza tu libro <strong>MIPE</strong> (actualizando el Apps Script
                  con una nueva versión y agregando{' '}
                  <code>VITE_MIPE_APPS_SCRIPT_URL</code> /{' '}
                  <code>VITE_MIPE_SPREADSHEET_ID</code>) o importa el archivo Excel (.xlsx).
                </>
              ) : (
                <>
                  Sincroniza el archivo <strong>MIPE</strong> desde Google Drive para
                  cargar automáticamente la hoja <strong>{activeTabMeta.label}</strong>,
                  o impórtala manualmente en formato Excel (.xlsx) o CSV.
                </>
              )}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleSyncDrive}
                disabled={isSyncing || !isDriveConnected}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#008C56] hover:bg-[#007346] disabled:opacity-50 px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                />
                <span>Sincronizar Drive</span>
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setIsConfigOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#0A2958] bg-white hover:bg-slate-50 px-4 py-2 text-xs font-bold text-[#0A2958] cursor-pointer"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  <span>Configurar Drive / Vercel</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5 text-[#0A2958]" />
                <span>Importar hoja {activeTabMeta.label}</span>
              </button>
            </div>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 font-semibold">
            No se encontraron registros en {activeTabMeta.label} con los filtros seleccionados.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px] border-collapse">
                <thead className="bg-[#0A2958] text-white text-[10px] font-black uppercase tracking-wider sticky top-0">
                  <tr>
                    <th className="px-3 py-2.5 whitespace-nowrap">Turno</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Cargo</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Estado</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">ID RH</th>
                    <th className="px-3 py-2.5 min-w-[200px]">Nombre</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Tipo Doc.</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">N° Documento</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">F. Exp. Doc.</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">F. Nacimiento</th>
                    <th className="px-3 py-2.5 whitespace-nowrap text-center">Edad</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">F. Ingreso Turno</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">F. Ex. Ingreso</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">F. Ex. Periódico</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">F. Ex. Retiro</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Curso SENA</th>
                    <th className="px-3 py-2.5 min-w-[160px]">Observación</th>
                    {activeExtraHeaders.map((h) => (
                      <th key={h} className="px-3 py-2.5 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedRecords.map((r) => {
                    const estUpper = r.estado.toUpperCase();
                    const isActivo = estUpper.includes('ACTIVO');
                    const isRetiro = estUpper.includes('RETIRO');
                    return (
                      <tr
                        key={r.id}
                        className="hover:bg-slate-50 transition-colors"
                      >
                        <td className="px-3 py-2 font-bold text-[#0A2958] whitespace-nowrap">
                          {r.turno || '—'}
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-700 whitespace-nowrap">
                          {r.cargo || '—'}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {isActivo ? (
                            <span className="inline-block rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                              ACTIVO
                            </span>
                          ) : isRetiro ? (
                            <span className="inline-block rounded bg-red-50 border border-red-200 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                              RETIRO
                            </span>
                          ) : (
                            <span className="text-slate-400">
                              {r.estado || '—'}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-slate-600 whitespace-nowrap font-mono">
                          {r.idRh || '—'}
                        </td>
                        <td className="px-3 py-2 font-bold text-slate-900">
                          {r.nombre || '—'}
                        </td>
                        <td className="px-3 py-2 text-slate-600 whitespace-nowrap text-center">
                          {r.tipoDocumento || '—'}
                        </td>
                        <td className="px-3 py-2 text-slate-700 whitespace-nowrap font-mono">
                          {r.numeroDocumento || '—'}
                        </td>
                        <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                          {r.fechaExpedicionDocumento || '—'}
                        </td>
                        <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                          {r.fechaNacimiento || '—'}
                        </td>
                        <td className="px-3 py-2 text-slate-700 whitespace-nowrap text-center">
                          {r.edad || '—'}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {renderExamBadge(r.fechaIngresoTurno)}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {renderExamBadge(r.fechaExIngreso)}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {renderExamBadge(r.fechaExPeriodico)}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {renderExamBadge(r.fechaExRetiro)}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {renderSenaBadge(r.cursoSena)}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {r.observacion || '—'}
                        </td>
                        {activeExtraHeaders.map((h) => (
                          <td
                            key={h}
                            className="px-3 py-2 text-slate-600 whitespace-nowrap"
                          >
                            {r.extraFields?.[h] || '—'}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span>
                  Mostrando{' '}
                  <strong>
                    {pageSize <= 0
                      ? filteredRecords.length
                      : `${(safePage - 1) * pageSize + 1}–${Math.min(
                          safePage * pageSize,
                          filteredRecords.length
                        )}`}
                  </strong>{' '}
                  de <strong>{filteredRecords.length}</strong> registros
                </span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700"
                >
                  <option value={25}>25 / pág.</option>
                  <option value={50}>50 / pág.</option>
                  <option value={100}>100 / pág.</option>
                  <option value={0}>Todos</option>
                </select>
              </div>

              {pageSize > 0 && totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-slate-300 bg-white p-1.5 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="px-2 text-[11px] font-bold">
                    Página {safePage} de {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-lg border border-slate-300 bg-white p-1.5 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
