import React, { useMemo, useState } from 'react';
import { Layers, Building2, Calendar, ArrowLeft, Search } from 'lucide-react';
import { EntregaEPPMGRecord, formatCOP } from '../../types/epp';
import { extractRecordYearMonth } from './SedesCostosLineChart';

interface EPPEspecificoBreakdownProps {
  deliveries: EntregaEPPMGRecord[];
  selectedSede: string;
  isAdmin: boolean;
  initialMonth: number | null;
  initialYear: number | 'TODOS';
  onSelectSede: (sedeId: string) => void;
  onFilterBySearch: (query: string) => void;
  onBackToGeneral: () => void;
}

const MONTH_FULL = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export const EPPEspecificoBreakdown: React.FC<EPPEspecificoBreakdownProps> = ({
  deliveries,
  selectedSede,
  isAdmin,
  initialMonth,
  initialYear,
  onSelectSede,
  onFilterBySearch,
  onBackToGeneral,
}) => {
  const [monthFilter, setMonthFilter] = useState<number | 'TODOS'>(
    initialMonth !== null ? initialMonth : 'TODOS'
  );
  const [yearFilter, setYearFilter] = useState<number | 'TODOS'>(initialYear);

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    deliveries.forEach((d) => {
      const ym = extractRecordYearMonth(d);
      if (ym) years.add(ym.year);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [deliveries]);

  const scopedDeliveries = useMemo(() => {
    return deliveries.filter((d) => {
      const code = String(d.Sede || '').trim().toUpperCase();
      if (selectedSede !== 'TODAS' && code !== selectedSede.trim().toUpperCase()) {
        return false;
      }
      const ym = extractRecordYearMonth(d);
      if (yearFilter !== 'TODOS' && (!ym || ym.year !== yearFilter)) return false;
      if (monthFilter !== 'TODOS' && (!ym || ym.month !== monthFilter)) return false;
      return true;
    });
  }, [deliveries, selectedSede, yearFilter, monthFilter]);

  // 1. Sede ranking
  const bySede = useMemo(() => {
    const map = new Map<string, { sede: string; count: number; cost: number }>();
    scopedDeliveries.forEach((d) => {
      const sede = String(d.Sede || 'SIN SEDE').trim().toUpperCase();
      const prev = map.get(sede) || { sede, count: 0, cost: 0 };
      prev.count += 1;
      prev.cost += Number(d.Costo) || 0;
      map.set(sede, prev);
    });
    const list = Array.from(map.values()).sort((a, b) => b.cost - a.cost);
    const total = list.reduce((s, r) => s + r.cost, 0) || 1;
    return list.map((r) => ({ ...r, pct: Math.round((r.cost / total) * 100) }));
  }, [scopedDeliveries]);

  // 2. Elemento EPP ranking
  const byEpp = useMemo(() => {
    const map = new Map<string, { codigo: string; epp: string; count: number; cost: number }>();
    scopedDeliveries.forEach((d) => {
      const codigo = String(d.Código_Epp || '').trim();
      const epp = String(d.Epp || codigo || 'Elemento EPP').trim();
      const key = `${codigo}::${epp}`;
      const prev = map.get(key) || { codigo, epp, count: 0, cost: 0 };
      prev.count += 1;
      prev.cost += Number(d.Costo) || 0;
      map.set(key, prev);
    });
    const list = Array.from(map.values()).sort((a, b) => b.cost - a.cost);
    const maxCost = list[0]?.cost || 1;
    return list.slice(0, 8).map((r) => ({ ...r, ratio: Math.round((r.cost / maxCost) * 100) }));
  }, [scopedDeliveries]);

  // 3. Labor / Area ranking
  const byArea = useMemo(() => {
    const map = new Map<string, { area: string; count: number; cost: number }>();
    scopedDeliveries.forEach((d) => {
      const area = String(d.Area || d.Labor || 'Sin área').trim();
      const prev = map.get(area) || { area, count: 0, cost: 0 };
      prev.count += 1;
      prev.cost += Number(d.Costo) || 0;
      map.set(area, prev);
    });
    return Array.from(map.values())
      .sort((a, b) => b.cost - a.cost)
      .slice(0, 8);
  }, [scopedDeliveries]);

  const totalCost = useMemo(
    () => scopedDeliveries.reduce((sum, d) => sum + (Number(d.Costo) || 0), 0),
    [scopedDeliveries]
  );

  return (
    <div className="space-y-4">
      {/* Header & Progressive Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#0A2958] shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-[#0A2958]">
                Desglose Específico de Costos
              </h2>
              <span className="text-xs text-slate-400">·</span>
              <span className="text-xs font-semibold text-slate-600">
                {selectedSede === 'TODAS' ? 'Todas las sedes' : selectedSede}
              </span>
              <span className="text-xs text-slate-400">·</span>
              <span className="text-xs font-bold text-emerald-700 tabular-nums">
                {formatCOP(totalCost)} ({scopedDeliveries.length}{' '}
                {scopedDeliveries.length === 1 ? 'registro' : 'registros'})
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Analiza qué sede, elemento EPP o área concentra el costo en el periodo seleccionado.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-2.5 py-1.5 border border-slate-200">
            <Calendar className="w-3.5 h-3.5 text-[#0A2958]" />
            <select
              aria-label="Año en detalle específico"
              value={String(yearFilter)}
              onChange={(e) =>
                setYearFilter(e.target.value === 'TODOS' ? 'TODOS' : Number(e.target.value))
              }
              className="bg-transparent text-[11px] font-bold text-[#0A2958] focus:outline-none cursor-pointer"
            >
              <option value="TODOS">Todos los años</option>
              {availableYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <select
            aria-label="Mes en detalle específico"
            value={String(monthFilter)}
            onChange={(e) =>
              setMonthFilter(e.target.value === 'TODOS' ? 'TODOS' : Number(e.target.value))
            }
            className="rounded-xl bg-slate-100 px-3 py-1.5 border border-slate-200 text-[11px] font-bold text-[#0A2958] focus:outline-none cursor-pointer"
          >
            <option value="TODOS">Todos los meses</option>
            {MONTH_FULL.map((name, idx) => (
              <option key={name} value={String(idx)}>
                {name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onBackToGeneral}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Volver al comparativo general</span>
          </button>
        </div>
      </div>

      {scopedDeliveries.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-500 border-t border-slate-100">
          No hay entregas registradas para los filtros seleccionados.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 border-t border-slate-100">
          {/* Column 1: Costo por Sede */}
          <div className="lg:col-span-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#0A2958]">
              <Building2 className="w-3.5 h-3.5 text-[#E60000]" />
              <span>1. Resumen por Sede</span>
            </div>
            <div className="space-y-2">
              {bySede.map((row) => {
                const isFocused = selectedSede !== 'TODAS' && selectedSede.toUpperCase() === row.sede;
                return (
                  <button
                    key={row.sede}
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => {
                      if (!isAdmin) return;
                      onSelectSede(isFocused ? 'TODAS' : row.sede);
                    }}
                    className={`w-full text-left py-2 px-3 rounded-xl border transition-colors ${
                      isAdmin ? 'cursor-pointer' : 'cursor-default'
                    } ${
                      isFocused
                        ? 'border-[#0A2958] bg-blue-50/50'
                        : 'border-slate-200/80 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#0A2958]">{row.sede}</span>
                      <span className="font-mono font-bold text-emerald-700 tabular-nums">
                        {formatCOP(row.cost)}
                      </span>
                    </div>
                    <div className="mt-1.5 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#0A2958] rounded-full"
                        style={{ width: `${Math.max(row.pct, 4)}%` }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500 tabular-nums">
                      <span>{row.count} {row.count === 1 ? 'entrega' : 'entregas'}</span>
                      <span>{row.pct}% del costo</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Column 2: Top Elementos EPP */}
          <div className="lg:col-span-5 space-y-2.5">
            <div className="text-xs font-bold text-[#0A2958]">
              2. Elementos EPP con Mayor Costo
            </div>
            <div className="divide-y divide-slate-100">
              {byEpp.map((item) => (
                <button
                  key={`${item.codigo}-${item.epp}`}
                  type="button"
                  onClick={() => onFilterBySearch(item.codigo || item.epp)}
                  className="w-full text-left py-2 hover:bg-slate-50 px-2 rounded-lg transition-colors cursor-pointer group"
                  title="Filtrar la tabla por este elemento EPP"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800 truncate flex items-center gap-1.5">
                      <Search className="w-3 h-3 text-slate-400 opacity-0 group-hover:opacity-100 shrink-0" />
                      <span className="truncate">{item.epp}</span>
                    </span>
                    <span className="font-mono font-bold text-emerald-700 shrink-0 tabular-nums">
                      {formatCOP(item.cost)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#E60000] rounded-full"
                        style={{ width: `${Math.max(item.ratio, 4)}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                      {item.count} {item.count === 1 ? 'und' : 'unds'}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Column 3: Áreas / Labores */}
          <div className="lg:col-span-3 space-y-2.5">
            <div className="text-xs font-bold text-[#0A2958]">
              3. Costo por Área / Labor
            </div>
            <div className="divide-y divide-slate-100">
              {byArea.map((row) => (
                <button
                  key={row.area}
                  type="button"
                  onClick={() => onFilterBySearch(row.area)}
                  className="w-full text-left py-2 px-2 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer flex items-center justify-between gap-2"
                  title="Filtrar la tabla por esta área"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 truncate">
                      {row.area}
                    </div>
                    <div className="text-[10px] text-slate-500 tabular-nums">
                      {row.count} {row.count === 1 ? 'entrega' : 'entregas'}
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#0A2958] shrink-0 tabular-nums">
                    {formatCOP(row.cost)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
