import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  LabelList,
} from 'recharts';
import { UserRound, AlertTriangle, FileX2, Filter } from 'lucide-react';
import {
  AccidentalidadKPIs,
  AccidentalidadRecord,
  MESES_CORTOS,
  RANGO_ANTIGUEDAD_ORDER,
  RANGO_EDAD_ORDER,
} from '../../types/accidentalidad';

interface AccidentalidadIndicadoresSectionProps {
  records: AccidentalidadRecord[]; // Already filtered by sede/year/contrato/tipoEvento
  allSedeYearRecords: AccidentalidadRecord[]; // For slicer option discovery
  kpis: AccidentalidadKPIs;
  contratoOptions: string[];
  selectedContrato: string;
  onSelectContrato: (val: string) => void;
  tipoEventoOptions: string[];
  selectedTipoEvento: string;
  onSelectTipoEvento: (val: string) => void;
  selectedSedeLabel: string;
  selectedYearLabel: string;
}

const TEAL = '#0F9D8A';
const NAVY = '#0A2958';
const AMBER = '#F59E0B';
const RED_LINE = '#DC2626';
const SLATE = '#64748B';
const BLUE = '#2563EB';
const SKY = '#0EA5E9';
const INDIGO = '#4F46E5';
const EMERALD = '#16A34A';

const PIE_COLORS = [
  '#2563EB',
  '#F97316',
  '#64748B',
  '#EAB308',
  '#0EA5E9',
  '#16A34A',
  '#0A2958',
  '#9333EA',
  '#EC4899',
];

const RANGE_SERIES = [
  { key: 'd0', label: 'AT 0 días de inc', color: '#0F9D8A' },
  { key: 'd1_3', label: 'AT 1-3 días de inc', color: '#0A2958' },
  { key: 'd4_15', label: 'AT 4-15 días de inc', color: '#F59E0B' },
  { key: 'd16_90', label: 'AT 16-90 días de inc', color: '#2563EB' },
  { key: 'd90p', label: 'AT más de 90 días de inc', color: '#DC2626' },
] as const;

const MiniDonut: React.FC<{ percent: number; color: string }> = ({ percent, color }) => {
  const size = 48;
  const stroke = 5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E2E8F0" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (clamped / 100) * c}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-[#0F766E] tabular-nums">
        {percent.toFixed(1)}%
      </div>
    </div>
  );
};

const ChartCard: React.FC<{
  title: string;
  subtitle?: string;
  className?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, className = '', children }) => (
  <div className={`bg-white rounded-xl border border-slate-200 p-4 flex flex-col min-w-0 ${className}`}>
    <div className="mb-2.5 flex items-baseline justify-between gap-2">
      <h3 className="text-xs font-bold text-[#0A2958] uppercase tracking-wide truncate">
        {title}
      </h3>
      {subtitle && <span className="text-[10px] text-slate-500 shrink-0">{subtitle}</span>}
    </div>
    <div className="flex-1 min-w-0">{children}</div>
  </div>
);

const shortLabel = (val: string, max = 18): string => {
  const s = String(val || '').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

function groupCountAndDays(
  items: AccidentalidadRecord[],
  keyFn: (r: AccidentalidadRecord) => string,
  orderedKeys?: string[]
): Array<{ name: string; fullName: string; eventos: number; diasEmp: number; diasArl: number }> {
  const map = new Map<string, { eventos: number; diasEmp: number; diasArl: number }>();
  items.forEach((r) => {
    const key = keyFn(r) || 'SIN DATO';
    const cur = map.get(key) || { eventos: 0, diasEmp: 0, diasArl: 0 };
    cur.eventos += 1;
    cur.diasEmp += r.diasIncapacidadEmpresa;
    cur.diasArl += r.diasIncapacidadArl;
    map.set(key, cur);
  });

  if (orderedKeys) {
    const out = orderedKeys
      .filter((k) => map.has(k))
      .map((k) => ({
        name: k,
        fullName: k,
        ...map.get(k)!,
      }));
    // Append any extra unexpected keys
    map.forEach((v, k) => {
      if (!orderedKeys.includes(k)) {
        out.push({ name: k, fullName: k, ...v });
      }
    });
    return out;
  }

  return Array.from(map.entries())
    .map(([k, v]) => ({ name: k, fullName: k, ...v }))
    .sort((a, b) => b.eventos - a.eventos || b.diasEmp - a.diasEmp);
}

function groupSimpleCount(
  items: AccidentalidadRecord[],
  keyFn: (r: AccidentalidadRecord) => string
): Array<{ name: string; short: string; count: number }> {
  const map = new Map<string, number>();
  items.forEach((r) => {
    const key = keyFn(r) || 'SIN DATO';
    if (key === 'SIN DATO' && items.length > 5) return;
    map.set(key, (map.get(key) || 0) + 1);
  });
  return Array.from(map.entries())
    .map(([name, count]) => ({ name, short: shortLabel(name, 20), count }))
    .sort((a, b) => b.count - a.count);
}

export const AccidentalidadIndicadoresSection: React.FC<AccidentalidadIndicadoresSectionProps> = ({
  records,
  kpis,
  contratoOptions,
  selectedContrato,
  onSelectContrato,
  tipoEventoOptions,
  selectedTipoEvento,
  onSelectTipoEvento,
  selectedSedeLabel,
  selectedYearLabel,
}) => {
  // Determine if user explicitly filtered to only AT NEGADO; otherwise chart analytics focus on matching records
  const chartBaseRecords = useMemo(() => {
    if (selectedTipoEvento === 'TODOS') {
      // Match Excel "Informe de Indicadores AT": core AT charts focus on SI AT by default
      const onlySi = records.filter((r) => r.tipoEvento === 'SI AT');
      return onlySi.length > 0 ? onlySi : records;
    }
    return records;
  }, [records, selectedTipoEvento]);

  // Monthly metrics (only months with data or full Jan–Dec up to last active month)
  const monthlyData = useMemo(() => {
    const activeIndices = new Set<number>();
    const buckets = MESES_CORTOS.map((mesLabel, idx) => ({
      idx,
      mes: mesLabel,
      eventos: 0,
      diasEmp: 0,
      diasArl: 0,
      tasa: 0,
      duracionPromEmp: 0,
      duracionPromArl: 0,
      actoInseguro: 0,
      condicionInsegura: 0,
      d0: 0,
      d1_3: 0,
      d4_15: 0,
      d16_90: 0,
      d90p: 0,
      cumplSum: 0,
      cumplCount: 0,
      planesProp: 0,
      planesEjec: 0,
      cumplimientoPct: 0,
    }));

    chartBaseRecords.forEach((r) => {
      if (r.mesIndex < 0 || r.mesIndex > 11) return;
      activeIndices.add(r.mesIndex);
      const b = buckets[r.mesIndex];
      b.eventos += 1;
      b.diasEmp += r.diasIncapacidadEmpresa;
      b.diasArl += r.diasIncapacidadArl;

      if (r.causaPrincipal.includes('ACTO')) b.actoInseguro += 1;
      else if (r.causaPrincipal.includes('CONDIC')) b.condicionInsegura += 1;

      const d = r.diasIncapacidadEmpresa;
      if (d <= 0) b.d0 += 1;
      else if (d <= 3) b.d1_3 += 1;
      else if (d <= 15) b.d4_15 += 1;
      else if (d <= 90) b.d16_90 += 1;
      else b.d90p += 1;

      if (r.porcentajeCumplimientoPlanes !== null) {
        b.cumplSum += r.porcentajeCumplimientoPlanes;
        b.cumplCount += 1;
      }
      b.planesProp += r.planesPropuestos;
      b.planesEjec += r.planesEjecutados;
    });

    const headcount = kpis.promedioPersonas > 0 ? kpis.promedioPersonas : 0;

    return buckets.map((b) => ({
      ...b,
      tasa: headcount > 0 ? Number(((b.eventos / headcount) * 100).toFixed(1)) : 0,
      duracionPromEmp: b.eventos > 0 ? Number((b.diasEmp / b.eventos).toFixed(1)) : 0,
      duracionPromArl: b.eventos > 0 ? Number((b.diasArl / b.eventos).toFixed(1)) : 0,
      cumplimientoPct:
        b.cumplCount > 0
          ? Number((b.cumplSum / b.cumplCount).toFixed(1))
          : b.planesProp > 0
          ? Number(((b.planesEjec / b.planesProp) * 100).toFixed(1))
          : 0,
      hasData: activeIndices.has(b.idx),
    }));
  }, [chartBaseRecords, kpis.promedioPersonas]);

  const activeMonthlyData = useMemo(() => {
    const withData = monthlyData.filter((m) => m.hasData);
    return withData.length > 0 ? withData : monthlyData;
  }, [monthlyData]);

  // 2. Sexo Biológico
  const bySexo = useMemo(() => {
    const rows = [
      { sexo: 'MASCULINO', diasEmp: 0, eventos: 0 },
      { sexo: 'FEMENINO', diasEmp: 0, eventos: 0 },
    ];
    chartBaseRecords.forEach((r) => {
      if (r.sexo === 'MASCULINO') {
        rows[0].diasEmp += r.diasIncapacidadEmpresa;
        rows[0].eventos += 1;
      } else if (r.sexo === 'FEMENINO') {
        rows[1].diasEmp += r.diasIncapacidadEmpresa;
        rows[1].eventos += 1;
      }
    });
    return rows;
  }, [chartBaseRecords]);

  // 5. Área
  const byArea = useMemo(
    () => groupCountAndDays(chartBaseRecords, (r) => r.area).slice(0, 14),
    [chartBaseRecords]
  );

  // 7. Nombre del Área (wide scrollable if many)
  const byNombreArea = useMemo(
    () => groupCountAndDays(chartBaseRecords, (r) => r.nombreArea).slice(0, 28),
    [chartBaseRecords]
  );

  // 9. Rango Antigüedad
  const byAntiguedad = useMemo(
    () =>
      groupCountAndDays(
        chartBaseRecords.filter((r) => r.rangoAntiguedad !== 'SIN DATO'),
        (r) => r.rangoAntiguedad,
        RANGO_ANTIGUEDAD_ORDER
      ),
    [chartBaseRecords]
  );

  // 10. Rango Edad
  const byEdad = useMemo(
    () =>
      groupCountAndDays(
        chartBaseRecords.filter((r) => r.rangoEdad !== 'SIN DATO'),
        (r) => r.rangoEdad,
        RANGO_EDAD_ORDER
      ),
    [chartBaseRecords]
  );

  // 11–14. Categorical lesion charts
  const byNaturaleza = useMemo(
    () => groupSimpleCount(chartBaseRecords, (r) => r.naturalezaLesion).slice(0, 12),
    [chartBaseRecords]
  );
  const byParteCuerpo = useMemo(
    () => groupSimpleCount(chartBaseRecords, (r) => r.parteCuerpo).slice(0, 14),
    [chartBaseRecords]
  );
  const byAgente = useMemo(
    () => groupSimpleCount(chartBaseRecords, (r) => r.agenteLesion).slice(0, 14),
    [chartBaseRecords]
  );
  const byTipoAccidente = useMemo(
    () => groupSimpleCount(chartBaseRecords, (r) => r.tipoAccidente).slice(0, 12),
    [chartBaseRecords]
  );

  // 15. Peligro (Pie)
  const byPeligro = useMemo(() => {
    const raw = groupSimpleCount(chartBaseRecords, (r) => r.peligro);
    const total = raw.reduce((s, i) => s + i.count, 0) || 1;
    return raw.map((item) => ({
      ...item,
      pct: Math.round((item.count / total) * 100),
    }));
  }, [chartBaseRecords]);

  return (
    <div className="space-y-5">
      {/* Header Title + Compact 6 KPI Strip */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 border-b border-slate-200 pb-2.5">
          <h2 className="text-base sm:text-lg font-bold text-[#0A2958] tracking-tight">
            Indicadores AT · {selectedSedeLabel} ({selectedYearLabel})
          </h2>
          <span className="text-xs text-slate-500">
            Base de gráficas:{' '}
            <strong className="text-slate-800 tabular-nums">{chartBaseRecords.length}</strong>{' '}
            {selectedTipoEvento === 'TODOS' ? 'eventos SI AT' : 'eventos filtrados'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div className="bg-white rounded-xl border border-emerald-600/35 px-3 py-2.5 flex items-center justify-between gap-2">
            <UserRound className="w-6 h-6 text-rose-500 shrink-0" />
            <div className="text-right min-w-0">
              <div className="text-lg font-bold text-[#0F766E] leading-none tabular-nums">
                {kpis.atFemenino}
              </div>
              <div className="text-[11px] font-semibold text-teal-800 mt-1 truncate">
                AT Femenino
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-emerald-600/35 px-3 py-2.5 flex items-center justify-between gap-2">
            <UserRound className="w-6 h-6 text-[#0A2958] shrink-0" />
            <div className="text-right min-w-0">
              <div className="text-lg font-bold text-[#0F766E] leading-none tabular-nums">
                {kpis.atMasculino}
              </div>
              <div className="text-[11px] font-semibold text-teal-800 mt-1 truncate">
                AT Masculino
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-emerald-600/35 px-3 py-2.5 flex items-center justify-between gap-2">
            <AlertTriangle className="w-6 h-6 text-[#0A2958]/70 shrink-0" />
            <div className="text-right min-w-0">
              <div className="text-lg font-bold text-[#0F766E] leading-none tabular-nums">
                {kpis.totalAT}
              </div>
              <div className="text-[11px] font-semibold text-teal-800 mt-1 truncate">
                Accidente de Trabajo
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-emerald-600/35 px-3 py-2 flex items-center justify-between gap-2">
            <MiniDonut percent={kpis.tasaAT} color={TEAL} />
            <div className="text-right min-w-0">
              <div className="text-[11px] font-semibold text-teal-800 leading-tight">
                Tasa de accidente de Trabajo
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-emerald-600/35 px-3 py-2.5 flex items-center justify-between gap-2">
            <FileX2 className="w-6 h-6 text-slate-500 shrink-0" />
            <div className="text-right min-w-0">
              <div className="text-lg font-bold text-[#0F766E] leading-none tabular-nums">
                {kpis.atNegados}
              </div>
              <div className="text-[11px] font-semibold text-teal-800 mt-1 truncate">
                AT Negados
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-emerald-600/35 px-3 py-2 flex items-center justify-between gap-2">
            <MiniDonut percent={kpis.tasaATNegados} color={NAVY} />
            <div className="text-right min-w-0">
              <div className="text-[11px] font-semibold text-teal-800 leading-tight">
                Tasa de AT Negados
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main layout: Charts Grid + Slicer Rail */}
      <div className="flex flex-col xl:flex-row gap-4 items-start">
        {/* Slicer Rail (shows on top for smaller screens, right rail on xl like reference) */}
        <aside className="w-full xl:w-48 xl:order-2 shrink-0 flex flex-row xl:flex-col gap-3 flex-wrap">
          <div className="bg-white rounded-xl border border-emerald-600/35 p-3 flex-1 min-w-[160px] xl:w-full">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0A2958] uppercase tracking-wide mb-2">
              <Filter className="w-3.5 h-3.5" />
              <span>Contrato</span>
            </div>
            <div className="flex flex-wrap xl:flex-col gap-1.5">
              {['TODOS', ...contratoOptions].map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onSelectContrato(opt)}
                  className={`text-left px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    selectedContrato === opt
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {opt === 'TODOS' ? 'Todos' : opt}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-emerald-600/35 p-3 flex-1 min-w-[160px] xl:w-full">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0A2958] uppercase tracking-wide mb-2">
              <Filter className="w-3.5 h-3.5" />
              <span>Tipo Evento</span>
            </div>
            <div className="flex flex-wrap xl:flex-col gap-1.5">
              {['TODOS', ...tipoEventoOptions].map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onSelectTipoEvento(opt)}
                  className={`text-left px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    selectedTipoEvento === opt
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {opt === 'TODOS' ? 'Todos' : opt}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* 16 Charts Grid */}
        <div className="flex-1 xl:order-1 min-w-0 w-full space-y-4">
          {/* Row 1: Eventos y Días + Sexo Biológico */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartCard title="Eventos y Días de Incapacidad">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={activeMonthlyData} margin={{ top: 18, right: 8, left: -12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="mes" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: RED_LINE }} />
                    <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    <Bar yAxisId="left" dataKey="diasEmp" name="DÍAS INC EMP" fill={TEAL} radius={[3, 3, 0, 0]}>
                      <LabelList dataKey="diasEmp" position="top" style={{ fontSize: 9, fill: '#334155' }} />
                    </Bar>
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="eventos"
                      name="EVENTOS"
                      stroke={RED_LINE}
                      strokeWidth={2}
                      dot={{ r: 3, fill: RED_LINE }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard title="Eventos y Días por Sexo Biológico">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={bySexo}
                    layout="vertical"
                    margin={{ top: 10, right: 24, left: 20, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis type="category" dataKey="sexo" width={76} tick={{ fontSize: 10, fill: '#334155' }} />
                    <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    <Bar dataKey="diasEmp" name="DÍAS INC EMP" stackId="a" fill={TEAL}>
                      <LabelList dataKey="diasEmp" position="center" style={{ fontSize: 10, fill: '#FFFFFF', fontWeight: 600 }} />
                    </Bar>
                    <Bar dataKey="eventos" name="EVENTOS" stackId="a" fill={AMBER} radius={[0, 3, 3, 0]}>
                      <LabelList dataKey="eventos" position="center" style={{ fontSize: 10, fill: '#0F172A', fontWeight: 600 }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          {/* Row 2: Tasa Accidentalidad + Duración Promedio Días Incapacidad */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartCard title="Tasa Accidentalidad (%)" subtitle="Eventos / Prom. Personas">
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeMonthlyData} margin={{ top: 18, right: 8, left: -12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="mes" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#475569' }} unit="%" />
                    <Tooltip
                      contentStyle={{ fontSize: 11, borderRadius: 8 }}
                      formatter={(val: unknown) => [`${val}%`, 'Tasa']}
                    />
                    <Bar dataKey="tasa" name="Tasa %" fill={TEAL} radius={[3, 3, 0, 0]}>
                      <LabelList dataKey="tasa" position="top" style={{ fontSize: 9, fill: '#0F766E' }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard title="Duración Promedio Días Incapacidad">
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeMonthlyData} margin={{ top: 18, right: 8, left: -12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="mes" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
                    <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    <Bar dataKey="duracionPromEmp" name="DURACIÓN PROM EMP" fill={TEAL} radius={[3, 3, 0, 0]}>
                      <LabelList dataKey="duracionPromEmp" position="top" style={{ fontSize: 8.5, fill: '#334155' }} />
                    </Bar>
                    <Bar dataKey="duracionPromArl" name="DURACIÓN PROM ARL" fill={AMBER} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          {/* Row 3: AT vs Días por Área + Accidentalidad por Causa Principal */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartCard title="AT vs Días Incapacidad por Área">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={byArea} margin={{ top: 16, right: 8, left: -12, bottom: 32 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 9, fill: '#475569' }}
                      angle={-30}
                      textAnchor="end"
                      interval={0}
                      tickFormatter={(v) => shortLabel(v, 14)}
                    />
                    <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: RED_LINE }} />
                    <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    <Bar yAxisId="left" dataKey="diasEmp" name="DÍAS INC EMP" fill={TEAL} radius={[3, 3, 0, 0]} />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="eventos"
                      name="EVENTOS"
                      stroke={RED_LINE}
                      strokeWidth={2}
                      dot={{ r: 3, fill: RED_LINE }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard title="Accidentalidad por Causa Principal">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeMonthlyData} margin={{ top: 16, right: 8, left: -12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="mes" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
                    <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    <Bar dataKey="actoInseguro" name="ACTO INSEGURO" fill={TEAL} radius={[3, 3, 0, 0]}>
                      <LabelList dataKey="actoInseguro" position="top" style={{ fontSize: 8.5, fill: '#334155' }} />
                    </Bar>
                    <Bar dataKey="condicionInsegura" name="CONDICIÓN INSEGURA" fill={AMBER} radius={[3, 3, 0, 0]}>
                      <LabelList dataKey="condicionInsegura" position="top" style={{ fontSize: 8.5, fill: '#92400E' }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          {/* Row 4: Full-width AT y Días por Nombre del Área */}
          <ChartCard title="AT y Días de Incapacidad por Nombre del Área" subtitle={`Top ${byNombreArea.length}`}>
            <div className="w-full overflow-x-auto">
              <div className="h-64" style={{ minWidth: Math.max(640, byNombreArea.length * 46) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={byNombreArea} margin={{ top: 16, right: 12, left: -12, bottom: 52 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 9, fill: '#475569' }}
                      angle={-45}
                      textAnchor="end"
                      interval={0}
                      tickFormatter={(v) => shortLabel(v, 16)}
                    />
                    <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: RED_LINE }} />
                    <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    <Bar yAxisId="left" dataKey="diasEmp" name="DÍAS INC EMP" fill={TEAL} radius={[3, 3, 0, 0]} />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="eventos"
                      name="EVENTOS"
                      stroke={RED_LINE}
                      strokeWidth={2}
                      dot={{ r: 2.5, fill: RED_LINE }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </ChartCard>

          {/* Row 5: Full-width AT por Rango de Días de Incapacidad + Matrix Table */}
          <ChartCard title="AT por Rango de Días de Incapacidad">
            <div className="space-y-3">
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyData} margin={{ top: 10, right: 8, left: -12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="mes" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
                    <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    {RANGE_SERIES.map((s) => (
                      <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} stackId="range" />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-[11px] border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="text-left px-2.5 py-1.5 font-semibold text-slate-700 whitespace-nowrap">
                        Rango
                      </th>
                      {MESES_CORTOS.map((m) => (
                        <th key={m} className="text-right px-2 py-1.5 font-semibold text-slate-600 whitespace-nowrap">
                          {m.slice(0, 3)}
                        </th>
                      ))}
                      <th className="text-right px-2.5 py-1.5 font-bold text-[#0A2958] whitespace-nowrap">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {RANGE_SERIES.map((s) => {
                      const total = monthlyData.reduce((acc, m) => acc + (m[s.key] || 0), 0);
                      return (
                        <tr key={s.key} className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50/70">
                          <td className="px-2.5 py-1.5 text-slate-700 font-medium whitespace-nowrap flex items-center gap-1.5">
                            <span
                              className="inline-block w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: s.color }}
                            />
                            {s.label}
                          </td>
                          {monthlyData.map((m) => (
                            <td key={m.mes} className="text-right px-2 py-1.5 tabular-nums text-slate-700">
                              {m[s.key]}
                            </td>
                          ))}
                          <td className="text-right px-2.5 py-1.5 tabular-nums font-bold text-[#0A2958]">
                            {total}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </ChartCard>

          {/* Row 6: Rango de Antigüedad + Rango de Edad */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartCard title="AT y Días Incapacidad por Rango de Antigüedad">
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={byAntiguedad} margin={{ top: 16, right: 8, left: -12, bottom: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 9, fill: '#475569' }}
                      tickFormatter={(v) => shortLabel(v, 14)}
                      interval={0}
                      angle={-15}
                      textAnchor="end"
                    />
                    <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: RED_LINE }} />
                    <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    <Bar yAxisId="left" dataKey="diasEmp" name="DÍAS INC EMP" fill={TEAL} radius={[3, 3, 0, 0]} />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="eventos"
                      name="EVENTOS"
                      stroke={RED_LINE}
                      strokeWidth={2}
                      dot={{ r: 3, fill: RED_LINE }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard title="AT y Días Incapacidad por Rango de Edad">
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={byEdad} margin={{ top: 16, right: 8, left: -12, bottom: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 9, fill: '#475569' }}
                      tickFormatter={(v) => shortLabel(v, 14)}
                      interval={0}
                      angle={-15}
                      textAnchor="end"
                    />
                    <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: RED_LINE }} />
                    <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    <Bar yAxisId="left" dataKey="diasEmp" name="DÍAS INC EMP" fill={TEAL} radius={[3, 3, 0, 0]} />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="eventos"
                      name="EVENTOS"
                      stroke={RED_LINE}
                      strokeWidth={2}
                      dot={{ r: 3, fill: RED_LINE }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          {/* Row 7: Naturaleza de la Lesión + Parte del Cuerpo Afectada */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartCard title="Naturaleza de la Lesión">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byNaturaleza} margin={{ top: 18, right: 8, left: -12, bottom: 48 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="short"
                      tick={{ fontSize: 8.5, fill: '#475569' }}
                      angle={-35}
                      textAnchor="end"
                      interval={0}
                    />
                    <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
                    <Tooltip
                      contentStyle={{ fontSize: 11, borderRadius: 8 }}
                      labelFormatter={(_, payload) => payload?.[0]?.payload?.name || ''}
                    />
                    <Bar dataKey="count" name="Eventos" fill={TEAL} radius={[3, 3, 0, 0]}>
                      <LabelList dataKey="count" position="top" style={{ fontSize: 9, fill: '#334155' }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard title="Parte del Cuerpo Afectada">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byParteCuerpo} margin={{ top: 18, right: 8, left: -12, bottom: 48 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="short"
                      tick={{ fontSize: 8.5, fill: '#475569' }}
                      angle={-35}
                      textAnchor="end"
                      interval={0}
                    />
                    <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
                    <Tooltip
                      contentStyle={{ fontSize: 11, borderRadius: 8 }}
                      labelFormatter={(_, payload) => payload?.[0]?.payload?.name || ''}
                    />
                    <Bar dataKey="count" name="Eventos" fill={NAVY} radius={[3, 3, 0, 0]}>
                      <LabelList dataKey="count" position="top" style={{ fontSize: 9, fill: '#0A2958' }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          {/* Row 8: Agente de la Lesión + Tipo de Accidente */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartCard title="Agente de la Lesión">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byAgente} margin={{ top: 18, right: 8, left: -12, bottom: 48 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="short"
                      tick={{ fontSize: 8.5, fill: '#475569' }}
                      angle={-35}
                      textAnchor="end"
                      interval={0}
                    />
                    <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
                    <Tooltip
                      contentStyle={{ fontSize: 11, borderRadius: 8 }}
                      labelFormatter={(_, payload) => payload?.[0]?.payload?.name || ''}
                    />
                    <Bar dataKey="count" name="Eventos" fill={BLUE} radius={[3, 3, 0, 0]}>
                      <LabelList dataKey="count" position="top" style={{ fontSize: 9, fill: '#1E3A8A' }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard title="Tipo de Accidente">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byTipoAccidente} margin={{ top: 18, right: 8, left: -12, bottom: 48 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="short"
                      tick={{ fontSize: 8.5, fill: '#475569' }}
                      angle={-35}
                      textAnchor="end"
                      interval={0}
                    />
                    <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
                    <Tooltip
                      contentStyle={{ fontSize: 11, borderRadius: 8 }}
                      labelFormatter={(_, payload) => payload?.[0]?.payload?.name || ''}
                    />
                    <Bar dataKey="count" name="Eventos" fill={SKY} radius={[3, 3, 0, 0]}>
                      <LabelList dataKey="count" position="top" style={{ fontSize: 9, fill: '#0369A1' }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          {/* Row 9: AT por Tipo de Peligro (Pie) + % Cumplimiento Planes de Acción AT */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartCard title="AT por Tipo de Peligro">
              <div className="flex flex-col sm:flex-row items-center gap-3 h-auto sm:h-64">
                <div className="h-52 sm:h-full w-full sm:w-3/5">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={byPeligro}
                        dataKey="count"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={78}
                        innerRadius={32}
                        paddingAngle={1.5}
                      >
                        {byPeligro.map((_, idx) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ fontSize: 11, borderRadius: 8 }}
                        formatter={(val: unknown, name: unknown, entry: any) => [
                          `${val} (${entry?.payload?.pct ?? 0}%)`,
                          String(name),
                        ]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="w-full sm:w-2/5 space-y-1.5 text-[11px] max-h-56 overflow-y-auto pr-1">
                  {byPeligro.map((item, idx) => (
                    <div key={item.name} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-slate-700 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                        />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="tabular-nums font-semibold text-slate-900 shrink-0">
                        {item.count} ({item.pct}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </ChartCard>

            <ChartCard title="% Cumplimiento Planes de Acción AT">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeMonthlyData} margin={{ top: 18, right: 8, left: -12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="mes" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#475569' }} unit="%" />
                    <Tooltip
                      contentStyle={{ fontSize: 11, borderRadius: 8 }}
                      formatter={(val: unknown) => [`${val}%`, 'Cumplimiento']}
                    />
                    <Bar dataKey="cumplimientoPct" name="% Cumplimiento" fill={EMERALD} radius={[3, 3, 0, 0]}>
                      <LabelList
                        dataKey="cumplimientoPct"
                        position="top"
                        formatter={(v: unknown) => `${v}%`}
                        style={{ fontSize: 8.5, fill: '#166534' }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>
        </div>
      </div>
    </div>
  );
};
