import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutGrid,
  BarChart3,
  RefreshCw,
  Upload,
  Settings2,
  AlertCircle,
  CheckCircle2,
  Calendar,
  Building2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatSedeShort } from '../../config/constants';
import { storageService } from '../../services/storageService';
import {
  AccidentalidadDataset,
  AccidentalidadViewMode,
  computeAccidentalidadKPIs,
} from '../../types/accidentalidad';
import { accidentalidadDriveService } from '../../services/accidentalidadDriveService';
import { AccidentalidadResumenSection } from './AccidentalidadResumenSection';
import { AccidentalidadIndicadoresSection } from './AccidentalidadIndicadoresSection';
import { AccidentalidadDriveModal } from './AccidentalidadDriveModal';

interface AccidentalidadViewProps {
  selectedSede: string;
  onChangeSede?: (sedeId: string) => void;
}

export const AccidentalidadView: React.FC<AccidentalidadViewProps> = ({
  selectedSede,
  onChangeSede,
}) => {
  const { user } = useAuth();
  const [viewMode, setViewMode] = useState<AccidentalidadViewMode>('resumen');
  const [dataset, setDataset] = useState<AccidentalidadDataset | null>(() =>
    accidentalidadDriveService.getDataset()
  );
  const [headcountMap, setHeadcountMap] = useState(() =>
    accidentalidadDriveService.getHeadcountMap()
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [selectedYear, setSelectedYear] = useState<string>('TODOS');
  const [selectedContrato, setSelectedContrato] = useState<string>('TODOS');
  const [selectedTipoEvento, setSelectedTipoEvento] = useState<string>('TODOS');

  const quickUploadRef = useRef<HTMLInputElement | null>(null);

  // Listen to storage updates from modal or Drive sync
  useEffect(() => {
    const refresh = () => {
      setDataset(accidentalidadDriveService.getDataset());
      setHeadcountMap(accidentalidadDriveService.getHeadcountMap());
    };
    window.addEventListener('mg-sst-accidentalidad-updated', refresh);
    return () => window.removeEventListener('mg-sst-accidentalidad-updated', refresh);
  }, []);

  // Load dataset on first open: try Drive auto-sync if configured, otherwise load the user's attached CSV
  useEffect(() => {
    let cancelled = false;
    const bootstrap = async () => {
      if (dataset) return;
      setIsLoading(true);
      try {
        if (accidentalidadDriveService.isConfigured()) {
          const res = await accidentalidadDriveService.syncFromDrive();
          if (!cancelled && res.success && res.dataset) {
            setDataset(res.dataset);
            return;
          }
        }
        const attached = await accidentalidadDriveService.loadAttachedSample();
        if (!cancelled && attached) {
          setDataset(attached);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    bootstrap();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const records = useMemo(() => dataset?.records || [], [dataset]);

  const availableSedes = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      if (r.sede) set.add(r.sede);
    });
    return Array.from(set).sort();
  }, [records]);

  const availableYears = useMemo(() => {
    const set = new Set<number>();
    records.forEach((r) => {
      if (r.anio >= 2000) set.add(r.anio);
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [records]);

  const effectiveSede =
    user?.role === 'admin'
      ? selectedSede || 'TODAS'
      : user?.siteId || 'MG-MG';

  // Filter by Sede & Año first
  const sedeYearRecords = useMemo(() => {
    return records.filter((r) => {
      if (effectiveSede !== 'TODAS' && r.sede.toUpperCase() !== effectiveSede.toUpperCase()) {
        return false;
      }
      if (selectedYear !== 'TODOS' && String(r.anio) !== selectedYear) {
        return false;
      }
      return true;
    });
  }, [records, effectiveSede, selectedYear]);

  const contratoOptions = useMemo(() => {
    const set = new Set<string>();
    sedeYearRecords.forEach((r) => {
      if (r.tipoContratacion) set.add(r.tipoContratacion);
    });
    return Array.from(set).sort();
  }, [sedeYearRecords]);

  const tipoEventoOptions = useMemo(() => {
    const set = new Set<string>();
    sedeYearRecords.forEach((r) => {
      if (r.tipoEvento && r.tipoEvento !== 'SIN DATO') set.add(r.tipoEvento);
    });
    return Array.from(set).sort();
  }, [sedeYearRecords]);

  const filteredRecords = useMemo(() => {
    return sedeYearRecords.filter((r) => {
      if (selectedContrato !== 'TODOS' && r.tipoContratacion !== selectedContrato) return false;
      if (selectedTipoEvento !== 'TODOS' && r.tipoEvento !== selectedTipoEvento) return false;
      return true;
    });
  }, [sedeYearRecords, selectedContrato, selectedTipoEvento]);

  // Fallback worker headcount from Maestro de Personal
  const fallbackWorkerCounts = useMemo(() => {
    const map: Record<string, number> = {};
    try {
      storageService.getWorkers().forEach((w) => {
        const s = String(w.sedeId || '').trim().toUpperCase();
        if (s) map[s] = (map[s] || 0) + 1;
      });
    } catch {
      // ignore
    }
    return map;
  }, []);

  const promedioPersonas = useMemo(() => {
    const sedesScope =
      effectiveSede !== 'TODAS'
        ? [effectiveSede]
        : availableSedes.length > 0
        ? availableSedes
        : Object.keys(headcountMap);
    return accidentalidadDriveService.resolveHeadcount(
      effectiveSede,
      sedesScope,
      headcountMap,
      fallbackWorkerCounts
    );
  }, [effectiveSede, availableSedes, headcountMap, fallbackWorkerCounts]);

  const kpis = useMemo(
    () => computeAccidentalidadKPIs(filteredRecords, promedioPersonas),
    [filteredRecords, promedioPersonas]
  );

  const handleSyncNow = useCallback(async () => {
    if (!accidentalidadDriveService.isConfigured()) {
      setIsModalOpen(true);
      return;
    }
    setIsSyncing(true);
    setFeedback(null);
    try {
      const res = await accidentalidadDriveService.syncFromDrive();
      if (!res.success) {
        setFeedback({ type: 'error', message: res.message });
      } else {
        setFeedback({ type: 'success', message: res.message });
        if (res.dataset) setDataset(res.dataset);
      }
    } finally {
      setIsSyncing(false);
    }
  }, []);

  const handleQuickUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsSyncing(true);
    setFeedback(null);
    try {
      const res = await accidentalidadDriveService.importFromFile(file);
      if (!res.success) {
        setFeedback({ type: 'error', message: res.message });
      } else {
        setFeedback({ type: 'success', message: res.message });
        if (res.dataset) setDataset(res.dataset);
      }
    } finally {
      setIsSyncing(false);
      if (quickUploadRef.current) quickUploadRef.current.value = '';
    }
  };

  const selectedSedeLabel =
    effectiveSede === 'TODAS' ? 'Todas las sedes' : `Sede ${formatSedeShort(effectiveSede)}`;
  const selectedYearLabel =
    selectedYear === 'TODOS'
      ? availableYears.length === 1
        ? String(availableYears[0])
        : 'Todos los años'
      : selectedYear;

  const isDriveConnected = accidentalidadDriveService.isConfigured();

  return (
    <div className="space-y-5">
      {/* Toolbar: View Switcher + Filters + Drive Actions */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        {/* Segmented View Switcher */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setViewMode('resumen')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'resumen'
                ? 'bg-[#0A2958] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Resumen Accidentalidad</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('indicadores')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'indicadores'
                ? 'bg-[#0A2958] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Informe de Indicadores AT</span>
          </button>
        </div>

        {/* Filters & Sync Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {user?.role === 'admin' && onChangeSede && availableSedes.length > 0 && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs">
              <Building2 className="w-3.5 h-3.5 text-slate-500" />
              <select
                aria-label="Filtrar sede de accidentalidad"
                value={effectiveSede}
                onChange={(e) => onChangeSede(e.target.value)}
                className="bg-transparent font-semibold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="TODAS">Todas las sedes</option>
                {availableSedes.map((s) => (
                  <option key={s} value={s}>
                    {formatSedeShort(s)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {availableYears.length > 0 && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <select
                aria-label="Filtrar año de accidentalidad"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="bg-transparent font-semibold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="TODOS">Todos los años</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={String(yr)}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
          )}

          <input
            ref={quickUploadRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleQuickUpload}
            className="hidden"
            aria-label="Importar archivo Excel o CSV de Accidentalidad"
          />

          <button
            type="button"
            disabled={isSyncing}
            onClick={handleSyncNow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isDriveConnected ? 'Sincronizar Drive' : 'Conectar Drive'}</span>
          </button>

          <button
            type="button"
            disabled={isSyncing}
            onClick={() => quickUploadRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Cargar Excel</span>
          </button>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            aria-label="Configurar Drive y Promedio de Personas"
            title="Configurar Drive y Promedio de Personas"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer shrink-0"
          >
            <Settings2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Source Metadata Strip (unboxed clean typography) */}
      {dataset && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-1">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Fuente: <strong className="text-slate-700">{dataset.spreadsheetName}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {dataset.sheets.length} {dataset.sheets.length === 1 ? 'hoja' : 'hojas'} ({dataset.sheets.map((s) => formatSedeShort(s.sedeCode)).join(', ')})
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{dataset.records.length} registros</span>
            {dataset.source === 'attached' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-700 font-medium">
                  Base cargada del archivo adjunto; conecta Drive para sincronización automática
                </span>
              </>
            )}
          </div>
          <span className="tabular-nums">
            Actualizado: {new Date(dataset.syncedAt).toLocaleString('es-CO')}
          </span>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border text-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold underline cursor-pointer shrink-0"
          >
            Ocultar
          </button>
        </div>
      )}

      {/* Loading State */}
      {isLoading && !dataset && (
        <div className="bg-white rounded-xl border border-slate-200 p-8 space-y-4">
          <div className="h-5 w-48 bg-slate-200 rounded animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-24 bg-slate-100 rounded-xl animate-pulse" />
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && (!dataset || records.length === 0) && (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
          <h3 className="text-base font-bold text-[#0A2958]">
            Aún no hay registros de accidentalidad cargados
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Conecta el archivo &ldquo;Accidentalidad&rdquo; desde Google Drive (lee una sede por cada hoja) o carga tu archivo Excel (.xlsx) o CSV.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0A2958] text-white text-xs font-semibold hover:bg-[#123970] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Conectar Google Drive</span>
            </button>
            <button
              type="button"
              onClick={() => quickUploadRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Cargar Excel / CSV</span>
            </button>
          </div>
        </div>
      )}

      {/* Empty Filter State */}
      {!isLoading && dataset && records.length > 0 && filteredRecords.length === 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-700">
            No hay registros que coincidan con los filtros seleccionados.
          </p>
          <p className="text-xs text-slate-500">
            {selectedSedeLabel} · {selectedYearLabel}
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedYear('TODOS');
              setSelectedContrato('TODOS');
              setSelectedTipoEvento('TODOS');
              if (onChangeSede && user?.role === 'admin') onChangeSede('TODAS');
            }}
            className="mt-2 inline-flex items-center px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Limpiar filtros
          </button>
        </div>
      )}

      {/* Active View */}
      {!isLoading && dataset && filteredRecords.length > 0 && viewMode === 'resumen' && (
        <AccidentalidadResumenSection
          kpis={kpis}
          selectedSedeLabel={selectedSedeLabel}
          selectedYearLabel={selectedYearLabel}
        />
      )}

      {!isLoading && dataset && filteredRecords.length > 0 && viewMode === 'indicadores' && (
        <AccidentalidadIndicadoresSection
          records={filteredRecords}
          allSedeYearRecords={sedeYearRecords}
          kpis={kpis}
          contratoOptions={contratoOptions}
          selectedContrato={selectedContrato}
          onSelectContrato={setSelectedContrato}
          tipoEventoOptions={tipoEventoOptions}
          selectedTipoEvento={selectedTipoEvento}
          onSelectTipoEvento={setSelectedTipoEvento}
          selectedSedeLabel={selectedSedeLabel}
          selectedYearLabel={selectedYearLabel}
        />
      )}

      {/* Drive & Headcount Modal */}
      <AccidentalidadDriveModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        availableSedes={availableSedes}
        currentDataset={dataset}
        onUpdated={(nextDataset, message) => {
          setDataset(nextDataset);
          setHeadcountMap(accidentalidadDriveService.getHeadcountMap());
          setFeedback({ type: 'success', message });
        }}
      />
    </div>
  );
};
