import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  DollarSign,
  Layers,
  Calendar,
  ArrowRight,
  X,
} from 'lucide-react';
import { EntregaEPPMGRecord, formatCOP } from '../../types/epp';
import { Sede } from '../../types';

interface SedesCostosLineChartProps {
  deliveries: EntregaEPPMGRecord[];
  sedes: Sede[];
  selectedSede: string;
  isAdmin: boolean;
  onSelectSede: (sedeId: string) => void;
  onGoToDetail?: (sedeId: string, monthIndex: number | null, year: number | 'TODOS') => void;
}

const MONTH_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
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

const SPANISH_MONTH_INDEX: Record<string, number> = {
  enero: 0,
  ene: 0,
  febrero: 1,
  feb: 1,
  marzo: 2,
  mar: 2,
  abril: 3,
  abr: 3,
  mayo: 4,
  may: 4,
  junio: 5,
  jun: 5,
  julio: 6,
  jul: 6,
  agosto: 7,
  ago: 7,
  septiembre: 8,
  setiembre: 8,
  sep: 8,
  octubre: 9,
  oct: 9,
  noviembre: 10,
  nov: 10,
  diciembre: 11,
  dic: 11,
};

const SEDE_PALETTE: Record<string, string> = {
  'MG-MG': '#0A2958',
  'MG-HA': '#E60000',
  'MG-SC': '#059669',
  'MG-JA': '#D97706',
  'MG-ER': '#4F46E5',
};

const FALLBACK_COLORS = ['#0A2958', '#E60000', '#059669', '#D97706', '#4F46E5', '#0891B2', '#BE185D'];

export const extractRecordYearMonth = (rec: EntregaEPPMGRecord): { year: number; month: number } | null => {
  const fechaStr = String(rec.Fecha || '').trim();
  const iso = fechaStr.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]) - 1;
    if (y >= 2000 && m >= 0 && m <= 11) return { year: y, month: m };
  }
  const dmy = fechaStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    const y = Number(dmy[3]);
    const m = Number(dmy[2]) - 1;
    if (y >= 2000 && m >= 0 && m <= 11) return { year: y, month: m };
  }

  const fallbackYear = Number(rec.Año);
  let monthIdx = -1;
  if (typeof rec.Mes === 'number') {
    monthIdx = rec.Mes - 1;
  } else {
    const mesStr = String(rec.Mes || '').trim().toLowerCase();
    const numeric = Number(mesStr);
    if (!Number.isNaN(numeric) && numeric >= 1 && numeric <= 12) {
      monthIdx = numeric - 1;
    } else if (mesStr) {
      const normalized = mesStr.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (SPANISH_MONTH_INDEX[normalized] !== undefined) {
        monthIdx = SPANISH_MONTH_INDEX[normalized];
      }
    }
  }

  if (fallbackYear >= 2000 && monthIdx >= 0 && monthIdx <= 11) {
    return { year: fallbackYear, month: monthIdx };
  }
  return null;
};

const formatCompactAxis = (val: number, metric: 'cost' | 'count'): string => {
  if (metric === 'count') return String(Math.round(val));
  if (val === 0) return '$0';
  if (val >= 1_000_000) {
    const m = val / 1_000_000;
    return `$${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (val >= 1_000) {
    const k = val / 1_000;
    return `$${Number.isInteger(k) ? k : k.toFixed(0)}k`;
  }
  return `$${Math.round(val)}`;
};

const computeNiceMax = (rawMax: number, metric: 'cost' | 'count'): number => {
  if (rawMax <= 0) return metric === 'cost' ? 100_000 : 4;
  if (metric === 'count') {
    if (rawMax <= 4) return 4;
    const step = Math.ceil(rawMax / 4);
    return step * 4;
  }
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  let niceNorm = 1;
  if (normalized <= 1) niceNorm = 1;
  else if (normalized <= 1.2) niceNorm = 1.2;
  else if (normalized <= 1.6) niceNorm = 1.6;
  else if (normalized <= 2) niceNorm = 2;
  else if (normalized <= 2.4) niceNorm = 2.4;
  else if (normalized <= 3.2) niceNorm = 3.2;
  else if (normalized <= 4) niceNorm = 4;
  else if (normalized <= 5) niceNorm = 5;
  else if (normalized <= 6) niceNorm = 6;
  else if (normalized <= 8) niceNorm = 8;
  else niceNorm = 10;
  return Math.ceil(niceNorm * magnitude);
};

export const SedesCostosLineChart: React.FC<SedesCostosLineChartProps> = ({
  deliveries,
  sedes,
  selectedSede,
  isAdmin,
  onSelectSede,
  onGoToDetail,
}) => {
  const [metric, setMetric] = useState<'cost' | 'count'>('cost');
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);
  const [pinnedMonth, setPinnedMonth] = useState<number | null>(null);

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    deliveries.forEach((d) => {
      const ym = extractRecordYearMonth(d);
      if (ym) years.add(ym.year);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [deliveries]);

  const [selectedYear, setSelectedYear] = useState<number | 'TODOS'>(() => {
    const currentYear = new Date().getFullYear();
    return currentYear;
  });

  const effectiveYear = useMemo<number | 'TODOS'>(() => {
    if (selectedYear === 'TODOS') return 'TODOS';
    if (availableYears.length === 0) return selectedYear;
    if (availableYears.includes(selectedYear)) return selectedYear;
    return availableYears[0];
  }, [selectedYear, availableYears]);

  // Visible Sedes list respecting strict site isolation
  const seriesSedes = useMemo(() => {
    const codes = new Map<string, string>();
    if (!isAdmin && selectedSede && selectedSede !== 'TODAS') {
      const upper = selectedSede.trim().toUpperCase();
      codes.set(upper, upper);
    } else {
      sedes.forEach((s) => {
        const code = String(s.codigo || s.id).trim().toUpperCase();
        if (code) codes.set(code, code);
      });
      deliveries.forEach((d) => {
        const code = String(d.Sede || '').trim().toUpperCase();
        if (code && !codes.has(code)) codes.set(code, code);
      });
    }

    return Array.from(codes.values()).map((code, idx) => ({
      code,
      color: SEDE_PALETTE[code] || FALLBACK_COLORS[idx % FALLBACK_COLORS.length],
    }));
  }, [sedes, deliveries, isAdmin, selectedSede]);

  // Filter deliveries by selectedYear
  const yearDeliveries = useMemo(() => {
    return deliveries.filter((d) => {
      if (effectiveYear === 'TODOS') return true;
      const ym = extractRecordYearMonth(d);
      return ym?.year === effectiveYear;
    });
  }, [deliveries, effectiveYear]);

  // Build 12-month series per Sede
  const seriesMatrix = useMemo(() => {
    const bySede: Record<string, Array<{ cost: number; count: number }>> = {};
    seriesSedes.forEach((s) => {
      bySede[s.code] = Array.from({ length: 12 }, () => ({ cost: 0, count: 0 }));
    });

    yearDeliveries.forEach((d) => {
      const ym = extractRecordYearMonth(d);
      if (!ym) return;
      const code = String(d.Sede || '').trim().toUpperCase();
      if (!bySede[code]) return;
      bySede[code][ym.month].cost += Number(d.Costo) || 0;
      bySede[code][ym.month].count += 1;
    });

    return bySede;
  }, [seriesSedes, yearDeliveries]);

  // Totals per Sede across the selected period
  const sedeTotals = useMemo(() => {
    const totals: Record<string, { cost: number; count: number }> = {};
    seriesSedes.forEach((s) => {
      const months = seriesMatrix[s.code] || [];
      totals[s.code] = months.reduce(
        (acc, m) => ({ cost: acc.cost + m.cost, count: acc.count + m.count }),
        { cost: 0, count: 0 }
      );
    });
    return totals;
  }, [seriesSedes, seriesMatrix]);

  const activeMonth = hoveredMonth !== null ? hoveredMonth : pinnedMonth;

  // Determine which Sedes are emphasized
  const visibleSeries = useMemo(() => {
    if (!isAdmin) return seriesSedes;
    if (selectedSede && selectedSede !== 'TODAS') {
      const target = selectedSede.trim().toUpperCase();
      const matched = seriesSedes.filter((s) => s.code === target);
      if (matched.length > 0) return matched;
    }
    return seriesSedes;
  }, [seriesSedes, isAdmin, selectedSede]);

  const maxDataVal = useMemo(() => {
    let max = 0;
    visibleSeries.forEach((s) => {
      const arr = seriesMatrix[s.code] || [];
      arr.forEach((pt) => {
        const v = metric === 'cost' ? pt.cost : pt.count;
        if (v > max) max = v;
      });
    });
    return max;
  }, [visibleSeries, seriesMatrix, metric]);

  const niceMax = useMemo(() => computeNiceMax(maxDataVal, metric), [maxDataVal, metric]);

  const totalCostPeriod = useMemo(
    () =>
      visibleSeries.reduce((sum, s) => sum + (sedeTotals[s.code]?.cost || 0), 0),
    [visibleSeries, sedeTotals]
  );

  const totalCountPeriod = useMemo(
    () =>
      visibleSeries.reduce((sum, s) => sum + (sedeTotals[s.code]?.count || 0), 0),
    [visibleSeries, sedeTotals]
  );

  // SVG Layout geometry
  const W = 920;
  const H = 290;
  const padLeft = 68;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 38;
  const plotW = W - padLeft - padRight;
  const plotH = H - padTop - padBottom;

  const getX = (monthIdx: number) => padLeft + (monthIdx / 11) * plotW;
  const getY = (val: number) => padTop + plotH - (Math.min(val, niceMax) / niceMax) * plotH;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    value: niceMax * ratio,
    y: getY(niceMax * ratio),
  }));

  // Active month breakdown sorted by metric descending
  const activeMonthBreakdown = useMemo(() => {
    if (activeMonth === null) return [];
    return visibleSeries
      .map((s) => {
        const pt = seriesMatrix[s.code]?.[activeMonth] || { cost: 0, count: 0 };
        return {
          code: s.code,
          color: s.color,
          cost: pt.cost,
          count: pt.count,
        };
      })
      .sort((a, b) => (metric === 'cost' ? b.cost - a.cost : b.count - a.count));
  }, [activeMonth, visibleSeries, seriesMatrix, metric]);

  // Specific top EPP items when a month or a single sede is focused
  const focusedDeliveriesSummary = useMemo(() => {
    if (activeMonth === null && selectedSede === 'TODAS') return null;

    const matching = yearDeliveries.filter((d) => {
      const code = String(d.Sede || '').trim().toUpperCase();
      if (selectedSede !== 'TODAS' && code !== selectedSede.trim().toUpperCase()) return false;
      if (activeMonth !== null) {
        const ym = extractRecordYearMonth(d);
        if (!ym || ym.month !== activeMonth) return false;
      }
      return true;
    });

    const eppMap = new Map<string, { epp: string; count: number; cost: number }>();
    matching.forEach((d) => {
      const key = String(d.Epp || d.Código_Epp || 'EPP').trim();
      const prev = eppMap.get(key) || { epp: key, count: 0, cost: 0 };
      prev.count += 1;
      prev.cost += Number(d.Costo) || 0;
      eppMap.set(key, prev);
    });

    const topEpps = Array.from(eppMap.values())
      .sort((a, b) => b.cost - a.cost)
      .slice(0, 4);

    return {
      totalCount: matching.length,
      totalCost: matching.reduce((s, d) => s + (Number(d.Costo) || 0), 0),
      topEpps,
    };
  }, [yearDeliveries, activeMonth, selectedSede]);

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#0A2958] shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-[#0A2958]">
                Comparativo Mensual por Sede
              </h2>
              <span className="text-xs text-slate-400">·</span>
              <span className="text-xs font-semibold text-slate-600 tabular-nums">
                {effectiveYear === 'TODOS' ? 'Todos los años' : `Año ${effectiveYear}`}
              </span>
              <span className="text-xs text-slate-400">·</span>
              <span className="text-xs font-bold text-emerald-700 tabular-nums">
                {formatCOP(totalCostPeriod)} ({totalCountPeriod}{' '}
                {totalCountPeriod === 1 ? 'entrega' : 'entregas'})
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Pasa el cursor o haz clic en un mes o sede para ir de la vista general al detalle específico.
            </p>
          </div>
        </div>

        {/* Year + Metric controls */}
        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-2.5 py-1 border border-slate-200">
            <Calendar className="w-3.5 h-3.5 text-[#0A2958]" />
            <select
              aria-label="Filtrar año de comparativo"
              value={String(effectiveYear)}
              onChange={(e) =>
                setSelectedYear(e.target.value === 'TODOS' ? 'TODOS' : Number(e.target.value))
              }
              className="bg-transparent text-[11px] font-bold text-[#0A2958] focus:outline-none cursor-pointer pr-1"
            >
              <option value="TODOS">Todos los años</option>
              {(availableYears.length > 0 ? availableYears : [new Date().getFullYear()]).map((yr) => (
                <option key={yr} value={String(yr)}>
                  Año {yr}
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 border border-slate-200">
            <button
              type="button"
              onClick={() => setMetric('cost')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold transition-all cursor-pointer ${
                metric === 'cost'
                  ? 'bg-[#0A2958] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <DollarSign className="w-3.5 h-3.5" />
              <span>Costos (COP)</span>
            </button>
            <button
              type="button"
              onClick={() => setMetric('count')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold transition-all cursor-pointer ${
                metric === 'count'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Cantidad</span>
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Sede Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {isAdmin && seriesSedes.length > 1 && (
            <button
              type="button"
              onClick={() => onSelectSede('TODAS')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold border transition-colors cursor-pointer ${
                selectedSede === 'TODAS'
                  ? 'bg-[#0A2958] text-white border-[#0A2958]'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <span>Todas las sedes</span>
            </button>
          )}

          {seriesSedes.map((s) => {
            const tot = sedeTotals[s.code] || { cost: 0, count: 0 };
            const isSelected = selectedSede !== 'TODAS' && selectedSede.toUpperCase() === s.code;
            const isDimmed = selectedSede !== 'TODAS' && !isSelected;

            return (
              <button
                key={s.code}
                type="button"
                disabled={!isAdmin}
                onClick={() => {
                  if (!isAdmin) return;
                  onSelectSede(isSelected ? 'TODAS' : s.code);
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11px] border transition-all ${
                  isAdmin ? 'cursor-pointer' : 'cursor-default'
                } ${
                  isSelected
                    ? 'bg-slate-900/5 border-[#0A2958] font-bold text-[#0A2958]'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                } ${isDimmed ? 'opacity-45 hover:opacity-85' : 'opacity-100'}`}
                title={
                  isAdmin
                    ? `${s.code}: ${formatCOP(tot.cost)} (${tot.count} entregas). Clic para filtrar.`
                    : `${s.code}: ${formatCOP(tot.cost)}`
                }
              >
                <span
                  className="w-3 h-1 rounded-full shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                <span className="font-bold">{s.code}</span>
                <span className="font-mono text-[10px] text-slate-600 tabular-nums">
                  {metric === 'cost' ? formatCOP(tot.cost) : `${tot.count}`}
                </span>
              </button>
            );
          })}
        </div>

        {pinnedMonth !== null && (
          <button
            type="button"
            onClick={() => setPinnedMonth(null)}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E60000] hover:underline cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Soltar mes ({MONTH_FULL[pinnedMonth]})</span>
          </button>
        )}
      </div>

      {/* Month Inspector Strip */}
      <div className="min-h-[40px] rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        {activeMonth !== null ? (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-bold text-[#0A2958]">
                {MONTH_FULL[activeMonth]}
                {effectiveYear !== 'TODOS' ? ` ${effectiveYear}` : ''}:
              </span>
              {activeMonthBreakdown.map((item) => (
                <span key={item.code} className="inline-flex items-center gap-1.5 text-[11px] tabular-nums">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <strong className="text-slate-800">{item.code}</strong>
                  <span className="font-mono font-bold text-emerald-700">
                    {formatCOP(item.cost)}
                  </span>
                  <span className="text-slate-400">({item.count})</span>
                </span>
              ))}
            </div>
            {onGoToDetail && (
              <button
                type="button"
                onClick={() => onGoToDetail(selectedSede, activeMonth, effectiveYear)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0A2958] hover:text-[#E60000] transition-colors cursor-pointer"
              >
                <span>Ver detalle específico</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </>
        ) : (
          <div className="w-full flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              Comparativo lineal de <strong className="text-slate-800">{visibleSeries.length}</strong>{' '}
              {visibleSeries.length === 1 ? 'sede' : 'sedes'} a lo largo de los 12 meses del año
            </span>
            <span>Pasa el cursor o haz clic en un mes para inspeccionar costos</span>
          </div>
        )}
      </div>

      {/* Responsive SVG Line Chart */}
      <div className="overflow-x-auto pb-1">
        <div className="min-w-[660px]">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full h-auto select-none"
            role="img"
            aria-label="Gráfica lineal comparando sedes por costos y por mes"
          >
            {/* Horizontal gridlines & Y ticks */}
            {yTicks.map((tick, i) => (
              <g key={i}>
                <line
                  x1={padLeft}
                  x2={W - padRight}
                  y1={tick.y}
                  y2={tick.y}
                  stroke={i === 0 ? '#CBD5E1' : '#E2E8F0'}
                  strokeDasharray={i === 0 ? undefined : '4 4'}
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 10}
                  y={tick.y + 4}
                  textAnchor="end"
                  className="fill-slate-500 text-[11px] font-mono tabular-nums"
                >
                  {formatCompactAxis(tick.value, metric)}
                </text>
              </g>
            ))}

            {/* Active Month vertical guide line */}
            {activeMonth !== null && (
              <line
                x1={getX(activeMonth)}
                x2={getX(activeMonth)}
                y1={padTop}
                y2={padTop + plotH}
                stroke="#0A2958"
                strokeOpacity={0.25}
                strokeWidth={1.5}
                strokeDasharray="3 3"
              />
            )}

            {/* X-axis month labels */}
            {MONTH_SHORT.map((label, mIdx) => {
              const x = getX(mIdx);
              const isCurrent = activeMonth === mIdx;
              const isPinned = pinnedMonth === mIdx;
              return (
                <text
                  key={label}
                  x={x}
                  y={H - 12}
                  textAnchor="middle"
                  className={`text-[11px] transition-colors ${
                    isPinned
                      ? 'fill-[#E60000] font-bold'
                      : isCurrent
                      ? 'fill-[#0A2958] font-bold'
                      : 'fill-slate-500 font-medium'
                  }`}
                >
                  {label}
                </text>
              );
            })}

            {/* Lines per Sede */}
            {visibleSeries.map((s) => {
              const months = seriesMatrix[s.code] || [];
              const points = months
                .map((pt, mIdx) => {
                  const val = metric === 'cost' ? pt.cost : pt.count;
                  return `${getX(mIdx).toFixed(1)},${getY(val).toFixed(1)}`;
                })
                .join(' ');

              return (
                <g key={s.code}>
                  <polyline
                    fill="none"
                    stroke={s.color}
                    strokeWidth={visibleSeries.length === 1 ? 3 : 2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={points}
                  />

                  {/* Data Points */}
                  {months.map((pt, mIdx) => {
                    const val = metric === 'cost' ? pt.cost : pt.count;
                    const cx = getX(mIdx);
                    const cy = getY(val);
                    const isHighlighted = activeMonth === mIdx;
                    const hasValue = val > 0;

                    if (!hasValue && !isHighlighted) return null;

                    return (
                      <circle
                        key={`${s.code}-${mIdx}`}
                        cx={cx}
                        cy={cy}
                        r={isHighlighted ? 5.5 : 3.5}
                        fill={hasValue ? s.color : '#FFFFFF'}
                        stroke="#FFFFFF"
                        strokeWidth={isHighlighted ? 2 : 1.5}
                      />
                    );
                  })}
                </g>
              );
            })}

            {/* Interactive Month Hit Columns */}
            {MONTH_SHORT.map((label, mIdx) => {
              const colW = plotW / 11;
              const xStart = Math.max(padLeft - colW / 2, getX(mIdx) - colW / 2);
              return (
                <rect
                  key={`hit-${label}`}
                  x={xStart}
                  y={padTop - 8}
                  width={colW}
                  height={plotH + 36}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredMonth(mIdx)}
                  onMouseLeave={() => setHoveredMonth(null)}
                  onClick={() => setPinnedMonth((prev) => (prev === mIdx ? null : mIdx))}
                />
              );
            })}
          </svg>
        </div>
      </div>

      {/* Inline General -> Specific Drill-Down Strip when Month or Sede is Focused */}
      {focusedDeliveriesSummary && focusedDeliveriesSummary.totalCount > 0 && (
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-[11px] font-bold text-[#0A2958]">
              Resumen específico
              {selectedSede !== 'TODAS' ? ` · ${selectedSede}` : ''}
              {activeMonth !== null ? ` · ${MONTH_FULL[activeMonth]}` : ''}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
              {focusedDeliveriesSummary.topEpps.map((item) => (
                <span key={item.epp} className="inline-flex items-center gap-1.5 tabular-nums">
                  <span className="font-semibold text-slate-800 truncate max-w-[180px]">
                    {item.epp}
                  </span>
                  <span className="font-mono font-bold text-emerald-700">
                    {formatCOP(item.cost)}
                  </span>
                  <span className="text-slate-400">({item.count})</span>
                </span>
              ))}
            </div>
          </div>

          {onGoToDetail && (
            <button
              type="button"
              onClick={() => onGoToDetail(selectedSede, activeMonth, effectiveYear)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-[#0A2958] shrink-0 cursor-pointer transition-colors"
            >
              <span>Abrir desglose completo</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
