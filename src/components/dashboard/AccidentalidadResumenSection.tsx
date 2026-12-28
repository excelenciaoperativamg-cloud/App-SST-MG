import React from 'react';
import {
  Users,
  AlertTriangle,
  CalendarClock,
  Ambulance,
  Landmark,
  FileX2,
  UserRound,
  FileSpreadsheet,
} from 'lucide-react';
import { AccidentalidadKPIs } from '../../types/accidentalidad';

interface AccidentalidadResumenSectionProps {
  kpis: AccidentalidadKPIs;
  selectedSedeLabel: string;
  selectedYearLabel: string;
}

const formatCOP = (val: number): string => {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(val || 0);
};

const formatNum = (val: number): string => {
  return new Intl.NumberFormat('es-CO', {
    maximumFractionDigits: 1,
  }).format(val || 0);
};

const RateDonut: React.FC<{
  percent: number;
  strokeColor: string;
  trackColor?: string;
  size?: number;
}> = ({ percent, strokeColor, trackColor = '#E2E8F0', size = 84 }) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const strokeWidth = 8;
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const dashOffset = c - (clamped / 100) * c;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={dashOffset}
          className="transition-all duration-300"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-sm font-bold text-[#0F766E] tabular-nums">
          {percent.toFixed(1)}%
        </span>
      </div>
    </div>
  );
};

const KpiCard: React.FC<{
  label: string;
  value: string | number;
  icon: React.ReactNode;
  valueClass?: string;
}> = ({ label, value, icon, valueClass = 'text-[#0F766E]' }) => (
  <div className="bg-white rounded-xl border border-emerald-600/40 px-4 py-4 flex items-center justify-between gap-3 hover:border-emerald-600 transition-colors">
    <div className="w-11 h-11 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center text-[#0A2958]/70 shrink-0">
      {icon}
    </div>
    <div className="text-right min-w-0">
      <div className={`text-2xl sm:text-[26px] font-bold leading-tight tabular-nums ${valueClass}`}>
        {value}
      </div>
      <div className="text-xs font-semibold text-teal-800 mt-1 leading-snug">
        {label}
      </div>
    </div>
  </div>
);

export const AccidentalidadResumenSection: React.FC<AccidentalidadResumenSectionProps> = ({
  kpis,
  selectedSedeLabel,
  selectedYearLabel,
}) => {
  return (
    <div className="space-y-5">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 border-b border-slate-200 pb-3">
        <div>
          <h2 className="text-lg font-bold text-[#0A2958] tracking-tight">
            Registro Accidentalidad · MG Consultores S.A.S.
          </h2>
          <p className="text-xs text-slate-500">
            {selectedSedeLabel} · {selectedYearLabel}
          </p>
        </div>
        <div className="text-xs text-slate-500 tabular-nums">
          Eventos totales analizados:{' '}
          <strong className="text-slate-800">{kpis.totalAT + kpis.atNegados}</strong>
        </div>
      </div>

      {/* Row 1: 6 Core KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <KpiCard
          label="Promedio Personas"
          value={kpis.promedioPersonas > 0 ? formatNum(kpis.promedioPersonas) : '—'}
          icon={<Users className="w-6 h-6 text-[#0A2958]/75" />}
        />

        <KpiCard
          label="Accidente de Trabajo"
          value={formatNum(kpis.totalAT)}
          icon={<AlertTriangle className="w-6 h-6 text-[#0A2958]/70" />}
        />

        {/* Donut: Tasa de accidente de Trabajo */}
        <div className="bg-white rounded-xl border border-emerald-600/40 px-4 py-3 flex items-center justify-between gap-2 hover:border-emerald-600 transition-colors">
          <RateDonut percent={kpis.tasaAT} strokeColor="#0F766E" size={76} />
          <div className="text-right min-w-0">
            <div className="text-xs font-semibold text-teal-800 leading-snug">
              Tasa de accidente de Trabajo
            </div>
            <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
              {kpis.promedioPersonas > 0 ? `${kpis.totalAT} / ${kpis.promedioPersonas}` : 'Sin base'}
            </div>
          </div>
        </div>

        <KpiCard
          label="Días Incapacidad AT Empresa"
          value={formatNum(kpis.diasIncEmpresa)}
          icon={<CalendarClock className="w-6 h-6 text-[#0A2958]/70" />}
        />

        <KpiCard
          label="AT Graves"
          value={formatNum(kpis.atGraves)}
          icon={<Ambulance className="w-6 h-6 text-red-700/80" />}
          valueClass={kpis.atGraves > 0 ? 'text-red-700' : 'text-[#0F766E]'}
        />

        <KpiCard
          label="AT Severos"
          value={formatNum(kpis.atSeveros)}
          icon={<Ambulance className="w-6 h-6 text-[#0A2958]/70" />}
          valueClass={kpis.atSeveros > 0 ? 'text-amber-700' : 'text-[#0F766E]'}
        />
      </div>

      {/* Row 2: 4 Financial & Denied AT Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="Siniestralidad AT Año Actual"
          value={formatCOP(kpis.siniestralidadAnioActual)}
          icon={<Landmark className="w-6 h-6 text-[#0A2958]" />}
        />

        <KpiCard
          label="Siniestralidad AT Total Año"
          value={formatCOP(kpis.siniestralidadTotal)}
          icon={<Landmark className="w-6 h-6 text-[#0A2958]" />}
        />

        <KpiCard
          label="AT Negados"
          value={formatNum(kpis.atNegados)}
          icon={<FileX2 className="w-6 h-6 text-slate-500" />}
        />

        <div className="bg-white rounded-xl border border-emerald-600/40 px-4 py-3 flex items-center justify-between gap-3 hover:border-emerald-600 transition-colors">
          <RateDonut percent={kpis.tasaATNegados} strokeColor="#0A2958" size={76} />
          <div className="text-right min-w-0">
            <div className="text-xs font-semibold text-teal-800 leading-snug">
              Tasa de AT Negados
            </div>
            <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
              {kpis.promedioPersonas > 0 ? `${kpis.atNegados} / ${kpis.promedioPersonas}` : 'Sin base'}
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: 5 Sex & ARL Disability Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <KpiCard
          label="AT Femenino"
          value={formatNum(kpis.atFemenino)}
          icon={<UserRound className="w-6 h-6 text-rose-600/80" />}
        />

        <KpiCard
          label="AT Masculino"
          value={formatNum(kpis.atMasculino)}
          icon={<UserRound className="w-6 h-6 text-[#0A2958]/80" />}
        />

        <KpiCard
          label="Días Incapacidad AT ARL"
          value={formatNum(kpis.diasIncArl)}
          icon={<FileSpreadsheet className="w-6 h-6 text-[#0A2958]/75" />}
        />

        <KpiCard
          label="AT Negados Femenino"
          value={formatNum(kpis.atNegadosFemenino)}
          icon={<UserRound className="w-6 h-6 text-rose-400" />}
        />

        <KpiCard
          label="AT Negados Masculino"
          value={formatNum(kpis.atNegadosMasculino)}
          icon={<UserRound className="w-6 h-6 text-slate-400" />}
        />
      </div>
    </div>
  );
};
