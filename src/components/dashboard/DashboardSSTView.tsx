import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  DollarSign,
  Flame,
  Layers,
  Shield,
  TrendingUp,
  Users,
  ArrowRight,
  FileSpreadsheet,
  Car,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSST } from '../../context/SSTContext';
import { INITIAL_SEDES, SST_MODULES } from '../../config/constants';
import { storageService } from '../../services/storageService';
import { EntregaEPPMGRecord, formatCOP } from '../../types/epp';
import { EmergencySheetData } from '../../types/emergency';
import { SedesCostosLineChart } from '../epp/SedesCostosLineChart';
import { TipoEntregaBarChart } from '../epp/TipoEntregaBarChart';
import { EPPEspecificoBreakdown } from '../epp/EPPEspecificoBreakdown';

interface DashboardSSTViewProps {
  onNavigateToView: (view: string, subMenuId?: string) => void;
}

const EMERGENCY_MODULE_ID = 'd19d30b0';

const normalizeKey = (val: string): string =>
  String(val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\bde\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export const DashboardSSTView: React.FC<DashboardSSTViewProps> = ({
  onNavigateToView,
}) => {
  const { user, activeSiteId, switchSite } = useAuth();
  const { stats, records } = useSST();
  const sedes = storageService.getSedes();

  const [deliveries, setDeliveries] = useState<EntregaEPPMGRecord[]>(() =>
    storageService.getEntregaEPPRecords()
  );
  const [emergencySheets, setEmergencySheets] = useState<EmergencySheetData[]>(() =>
    storageService.getEmergencySheets()
  );

  // Analytics progressive tabs (General -> Especifico)
  const [activeChartTab, setActiveChartTab] = useState<
    'sedes_line' | 'tipo_entrega' | 'especifico'
  >('sedes_line');
  const [selectedTipo, setSelectedTipo] = useState<string>('TODOS');
  const [detailMonthFocus, setDetailMonthFocus] = useState<number | null>(null);
  const [detailYearFocus, setDetailYearFocus] = useState<number | 'TODOS'>(() =>
    new Date().getFullYear()
  );

  const selectedSede =
    user?.role === 'admin'
      ? activeSiteId || 'TODAS'
      : user?.siteId || 'MG-MG';

  useEffect(() => {
    const refresh = () => {
      setDeliveries(storageService.getEntregaEPPRecords());
      setEmergencySheets(storageService.getEmergencySheets());
    };
    refresh();
    window.addEventListener('mg-sst-data-change', refresh);
    window.addEventListener('mg-sst-apps-script-updated', refresh);
    window.addEventListener('mg-sst-emergency-script-updated', refresh);
    return () => {
      window.removeEventListener('mg-sst-data-change', refresh);
      window.removeEventListener('mg-sst-apps-script-updated', refresh);
      window.removeEventListener('mg-sst-emergency-script-updated', refresh);
    };
  }, []);

  // Scoped EPP deliveries
  const scopedDeliveries = useMemo(() => {
    return deliveries.filter((item) => {
      const itemSede = String(item.Sede || '').trim().toUpperCase();
      if (user?.role !== 'admin') {
        return itemSede === String(user?.siteId || '').trim().toUpperCase();
      }
      if (selectedSede !== 'TODAS') {
        return itemSede === selectedSede.trim().toUpperCase();
      }
      return true;
    });
  }, [deliveries, selectedSede, user]);

  // Keep all sedes visible for admin line comparison (while respecting Tipo filter)
  const chartDeliveriesForSedes = useMemo(() => {
    return deliveries.filter((item) => {
      const itemSede = String(item.Sede || '').trim().toUpperCase();
      if (user?.role !== 'admin') {
        if (itemSede !== String(user?.siteId || '').trim().toUpperCase()) return false;
      }
      if (
        selectedTipo !== 'TODOS' &&
        String(item.Tipo_Entrega || '').trim().toUpperCase() !==
          selectedTipo.trim().toUpperCase()
      ) {
        return false;
      }
      return true;
    });
  }, [deliveries, selectedTipo, user]);

  const tiposEntregaOptions = useMemo(() => {
    const seen = new Map<string, string>();
    storageService.getTiposEntrega().forEach((t) => {
      const clean = String(t || '').trim();
      if (clean && !seen.has(clean.toUpperCase())) seen.set(clean.toUpperCase(), clean);
    });
    deliveries.forEach((d) => {
      const clean = String(d.Tipo_Entrega || '').trim();
      if (clean && !seen.has(clean.toUpperCase())) seen.set(clean.toUpperCase(), clean);
    });
    return Array.from(seen.values());
  }, [deliveries]);

  const filteredDeliveriesForTipo = useMemo(() => {
    if (selectedTipo === 'TODOS') return scopedDeliveries;
    return scopedDeliveries.filter(
      (item) =>
        String(item.Tipo_Entrega || '').trim().toUpperCase() ===
        selectedTipo.trim().toUpperCase()
    );
  }, [scopedDeliveries, selectedTipo]);

  const totalRegistrosEPP = filteredDeliveriesForTipo.length;
  const costoTotalEPP = filteredDeliveriesForTipo.reduce(
    (sum, d) => sum + (Number(d.Costo) || 0),
    0
  );

  // Scoped Emergency Inspections (Drive sheets + fallback local records)
  const emergencySummary = useMemo(() => {
    const emergencyModule = SST_MODULES.find((m) => m.id === EMERGENCY_MODULE_ID);
    const visibleSheets = emergencySheets.filter(
      (sh) => !storageService.isExcludedEmergencySheet(sh.sheetName)
    );

    const effectiveSede =
      user?.role !== 'admin' && user?.siteId && user.siteId !== 'TODAS'
        ? user.siteId.trim().toUpperCase()
        : selectedSede.trim().toUpperCase();

    const bySubmodule: Array<{
      id: string;
      nombre: string;
      count: number;
      isDrive: boolean;
    }> = [];

    const usedSheets = new Set<string>();
    const bySedeCounts: Record<string, number> = {};
    INITIAL_SEDES.forEach((s) => {
      bySedeCounts[s.codigo] = 0;
    });

    (emergencyModule?.submenus || []).forEach((sub) => {
      const target = normalizeKey(sub.nombre);
      const matched =
        visibleSheets.find((s) => normalizeKey(s.sheetName) === target) ||
        visibleSheets.find((s) => {
          const sk = normalizeKey(s.sheetName);
          return sk.includes(target) || target.includes(sk);
        });

      if (matched) {
        usedSheets.add(matched.sheetName);
        const sedeHeader = matched.headers.find((h) => normalizeKey(h).includes('sede'));
        const rows = matched.rows.filter((row) => {
          const rowSede = sedeHeader
            ? String(row.values[sedeHeader] || '').trim().toUpperCase()
            : '';
          if (sedeHeader && rowSede && bySedeCounts[rowSede] !== undefined) {
            bySedeCounts[rowSede] += 1;
          }
          if (sedeHeader && effectiveSede !== 'TODAS') {
            return !rowSede || rowSede === effectiveSede;
          }
          return true;
        });
        bySubmodule.push({
          id: sub.id,
          nombre: sub.nombre,
          count: rows.length,
          isDrive: true,
        });
      } else {
        const localMatches = records.filter((r) => {
          if (r.menuId !== EMERGENCY_MODULE_ID || r.subMenuId !== sub.id) return false;
          const rSede = String(r.sedeId || '').trim().toUpperCase();
          if (bySedeCounts[rSede] !== undefined) bySedeCounts[rSede] += 1;
          if (effectiveSede !== 'TODAS' && rSede !== effectiveSede) return false;
          return true;
        });
        bySubmodule.push({
          id: sub.id,
          nombre: sub.nombre,
          count: localMatches.length,
          isDrive: false,
        });
      }
    });

    visibleSheets
      .filter((sh) => !usedSheets.has(sh.sheetName))
      .forEach((sh) => {
        const sedeHeader = sh.headers.find((h) => normalizeKey(h).includes('sede'));
        const rows = sh.rows.filter((row) => {
          const rowSede = sedeHeader
            ? String(row.values[sedeHeader] || '').trim().toUpperCase()
            : '';
          if (sedeHeader && rowSede && bySedeCounts[rowSede] !== undefined) {
            bySedeCounts[rowSede] += 1;
          }
          if (sedeHeader && effectiveSede !== 'TODAS') {
            return !rowSede || rowSede === effectiveSede;
          }
          return true;
        });
        bySubmodule.push({
          id: `drive-sheet-${sh.sheetName}`,
          nombre: sh.sheetName,
          count: rows.length,
          isDrive: true,
        });
      });

    const totalEmergency = bySubmodule.reduce((sum, item) => sum + item.count, 0);
    const maxSubCount = Math.max(...bySubmodule.map((i) => i.count), 1);

    return {
      totalEmergency,
      bySubmodule,
      maxSubCount,
      bySedeCounts,
      connectedSheetsCount: visibleSheets.length,
    };
  }, [emergencySheets, records, selectedSede, user]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0A2958] via-[#123970] to-[#0A2958] p-6 text-white shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              Centro Analítico Consolidado
            </p>
            <h1 className="text-2xl font-black text-white mt-0.5">
              Dashboard SST
            </h1>
            <p className="mt-1 text-xs text-slate-200 max-w-2xl">
              Indicadores clave, costos por sede y comparativos de Entrega Epp´s MG e Inspección de Emergencias.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {user?.role === 'admin' ? (
              <div className="inline-flex items-center gap-2 rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-xs">
                <Building2 className="w-4 h-4 text-emerald-300" />
                <select
                  aria-label="Filtrar sede en Dashboard SST"
                  value={selectedSede}
                  onChange={(e) => switchSite(e.target.value)}
                  className="bg-transparent text-white font-bold focus:outline-none cursor-pointer"
                >
                  <option value="TODAS" className="text-slate-900">
                    Todas las Sedes
                  </option>
                  {sedes.map((s) => (
                    <option key={s.id} value={s.id} className="text-slate-900">
                      {s.codigo}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-xs font-bold">
                <Building2 className="w-4 h-4 text-emerald-300" />
                <span>Sede {user?.siteId}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => onNavigateToView('epp_delivery')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              <Shield className="w-4 h-4 text-emerald-300" />
              <span>Ir a Entrega EPP</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateToView('emergencias')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              <Flame className="w-4 h-4 text-orange-300" />
              <span>Ir a Emergencias</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateToView('pesv')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#E60000] hover:bg-red-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors cursor-pointer"
            >
              <Car className="w-4 h-4" />
              <span>Abrir PESV</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards Grid (Consolidated from EPP & Emergencias) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 block">
              Total Registros (Entrega Epp´s MG)
            </span>
            <div className="text-2xl font-black text-[#0A2958] mt-1 tabular-nums">
              {totalRegistrosEPP}
            </div>
            <span className="text-[11px] text-slate-500">
              {user?.role === 'admin' && selectedSede === 'TODAS'
                ? 'Todas las sedes'
                : `Sede ${selectedSede}`}
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#0A2958] shrink-0">
            <Layers className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 block">
              Costo Total Suministrado
            </span>
            <div className="text-xl sm:text-2xl font-black text-emerald-700 mt-1 tabular-nums">
              {formatCOP(costoTotalEPP)}
            </div>
            <span className="text-[11px] text-emerald-600 font-medium">
              Tarifas hoja Epp´s
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700 shrink-0">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 block">
              Inspección Emergencias
            </span>
            <div className="text-2xl font-black text-[#0A2958] mt-1 tabular-nums">
              {emergencySummary.totalEmergency}
            </div>
            <span className="text-[11px] text-slate-500">
              {emergencySummary.connectedSheetsCount > 0
                ? `${emergencySummary.connectedSheetsCount} hojas vinculadas`
                : `${emergencySummary.bySubmodule.length} submódulos activos`}
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-orange-600 shrink-0">
            <Flame className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 block">
              Trabajadores Activos (Maestro)
            </span>
            <div className="text-2xl font-black text-[#0A2958] mt-1 tabular-nums">
              {stats.activeWorkers}
            </div>
            <span className="text-[11px] text-slate-500">
              Maestro de Personal MG
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Analítica Progresiva por Pestañas (Entrega Epp´s MG) */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200/80">
            <button
              type="button"
              onClick={() => setActiveChartTab('sedes_line')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeChartTab === 'sedes_line'
                  ? 'bg-[#0A2958] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>1. General: Sedes por Costos y Mes</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveChartTab('tipo_entrega')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeChartTab === 'tipo_entrega'
                  ? 'bg-[#0A2958] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>2. Tipo de Entrega</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveChartTab('especifico')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeChartTab === 'especifico'
                  ? 'bg-[#0A2958] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>3. Específico: Detalle por Sede y EPP</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onNavigateToView('epp_delivery')}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0A2958] hover:text-[#E60000] transition-colors cursor-pointer self-start sm:self-auto"
          >
            <span>Ver tabla de Entrega Epp´s MG</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {activeChartTab === 'sedes_line' && (
          <SedesCostosLineChart
            deliveries={chartDeliveriesForSedes}
            sedes={sedes}
            selectedSede={selectedSede}
            isAdmin={user?.role === 'admin'}
            onSelectSede={(sedeId) => {
              if (user?.role === 'admin') switchSite(sedeId);
            }}
            onGoToDetail={(sedeId, monthIdx, yr) => {
              if (user?.role === 'admin' && sedeId) switchSite(sedeId);
              setDetailMonthFocus(monthIdx);
              setDetailYearFocus(yr);
              setActiveChartTab('especifico');
            }}
          />
        )}

        {activeChartTab === 'tipo_entrega' && (
          <TipoEntregaBarChart
            deliveries={scopedDeliveries}
            tiposCatalog={tiposEntregaOptions}
            selectedTipo={selectedTipo}
            onSelectTipo={setSelectedTipo}
            scopeLabel={
              user?.role === 'admin' && selectedSede === 'TODAS'
                ? 'Todas las sedes'
                : `Sede ${selectedSede}`
            }
            embedded
          />
        )}

        {activeChartTab === 'especifico' && (
          <EPPEspecificoBreakdown
            key={`${selectedSede}-${detailMonthFocus ?? 'all'}-${detailYearFocus}`}
            deliveries={chartDeliveriesForSedes}
            selectedSede={selectedSede}
            isAdmin={user?.role === 'admin'}
            initialMonth={detailMonthFocus}
            initialYear={detailYearFocus}
            onSelectSede={(sedeId) => {
              if (user?.role === 'admin') switchSite(sedeId);
            }}
            onFilterBySearch={() => onNavigateToView('epp_delivery')}
            onBackToGeneral={() => setActiveChartTab('sedes_line')}
          />
        )}
      </div>

      {/* Consolidado de Inspección Emergencias */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-orange-600 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0A2958]">
                Resumen por Submódulo · Inspección Emergencias
              </h2>
              <p className="text-[11px] text-slate-500">
                Distribución de inspecciones registradas en Extintores, Cilindros, Camillas y equipos de respuesta.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateToView('emergencias')}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0A2958] hover:text-[#E60000] transition-colors cursor-pointer self-start sm:self-auto"
          >
            <span>Abrir módulo de Emergencias</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {emergencySummary.bySubmodule.map((item) => {
            const pct = Math.round((item.count / emergencySummary.maxSubCount) * 100);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigateToView('emergencias', item.id)}
                className="text-left p-3.5 rounded-xl border border-slate-200 hover:border-[#0A2958] hover:bg-slate-50/70 transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 truncate">
                    {item.nombre}
                  </span>
                  <span className="text-sm font-black text-[#0A2958] tabular-nums shrink-0">
                    {item.count}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-orange-500"
                    style={{ width: `${item.count > 0 ? Math.max(pct, 6) : 0}%` }}
                  />
                </div>
                <div className="mt-1.5 text-[10px] text-slate-500">
                  {item.isDrive ? 'Sincronizado con Drive' : 'Registro estándar SST'}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
