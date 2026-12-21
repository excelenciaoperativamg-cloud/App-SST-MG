import React from 'react';
import { HardHat, Sprout, Wrench, ArrowRight, FileSpreadsheet, ShieldCheck } from 'lucide-react';
import { HVEscalerasView } from '../alturas/HVEscalerasView';
import { PermisoTSAView } from '../alturas/PermisoTSAView';

export type DedicatedModuleKey = 'alturas' | 'mipe';
export type AlturasSectionKey = 'hv_escaleras' | 'permiso_tsa';

interface ModuleWorkspaceViewProps {
  moduleKey: DedicatedModuleKey;
  activeAlturasSection?: AlturasSectionKey;
  onSelectAlturasSection?: (section: AlturasSectionKey) => void;
  onOpenEmergencyForm?: (subMenuId: string) => void;
}

interface ModuleCardConfig {
  title: string;
  desc: string;
}

const MODULE_META: Record<
  DedicatedModuleKey,
  {
    title: string;
    subtitle: string;
    description: string;
    headerGradient: string;
    iconBg: string;
    iconColor: string;
    cards: ModuleCardConfig[];
    relatedLabel: string;
    relatedSubMenuId: string;
  }
> = {
  alturas: {
    title: 'Alturas',
    subtitle: 'Trabajo Seguro en Alturas',
    description:
      'Gestión de hojas de vida de escaleras, equipos contra caídas y documentación del programa de trabajo seguro en alturas.',
    headerGradient: 'from-[#0A2958] via-[#0c3f7a] to-[#0284C7]',
    iconBg: 'bg-sky-50 border-sky-200',
    iconColor: 'text-sky-700',
    cards: [],
    relatedLabel: 'Ir a Inspección Botiquín Alturas',
    relatedSubMenuId: 'sub-em-12',
  },
  mipe: {
    title: 'MIPE',
    subtitle: 'Manejo Integrado de Plagas y Enfermedades',
    description:
      'Este módulo se encuentra habilitado y en construcción para gestionar los formularios de control, verificación de bioseguridad, elementos de protección y trazabilidad operativa del área MIPE por sede.',
    headerGradient: 'from-[#0A2958] via-[#114232] to-[#15803D]',
    iconBg: 'bg-green-50 border-green-200',
    iconColor: 'text-green-700',
    cards: [
      {
        title: 'Seguimiento Operativo',
        desc: 'Registro de actividades, monitoreos y cumplimiento de cronogramas MIPE por sede.',
      },
      {
        title: 'Bioseguridad y EPP',
        desc: 'Inspección de dotación, elementos de protección química y protocolos de manejo seguro.',
      },
      {
        title: 'Casetas y Almacenamiento',
        desc: 'Verificación de condiciones de orden, señalización, ventilación y control de insumos.',
      },
    ],
    relatedLabel: 'Ir a Botiquín Caseta MIPE, MIRFE y Almacén',
    relatedSubMenuId: 'sub-em-15',
  },
};

export const ModuleWorkspaceView: React.FC<ModuleWorkspaceViewProps> = ({
  moduleKey,
  activeAlturasSection = 'hv_escaleras',
  onSelectAlturasSection,
  onOpenEmergencyForm,
}) => {
  const meta = MODULE_META[moduleKey];
  const Icon = moduleKey === 'alturas' ? HardHat : Sprout;
  const isAlturas = moduleKey === 'alturas';

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Module Header Banner */}
      <div
        className={`relative overflow-hidden rounded-2xl bg-gradient-to-r ${meta.headerGradient} p-6 sm:p-7 text-white shadow-md`}
      >
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-xs border border-white/20">
              <Icon className="h-6 w-6 text-white" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                Módulo SG-SST
              </p>
              <h1 className="text-2xl font-black tracking-tight leading-tight">
                {meta.title}
              </h1>
              <p className="text-xs sm:text-sm text-white/85 mt-0.5">
                {meta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-3 py-1 text-[11px] font-bold text-white">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Activo
            </span>
            {isAlturas ? (
              onOpenEmergencyForm && (
                <button
                  type="button"
                  onClick={() => onOpenEmergencyForm(meta.relatedSubMenuId)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 px-3 py-1 text-[11px] font-bold text-white transition-colors cursor-pointer"
                >
                  <span>{meta.relatedLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/40 px-3 py-1 text-[11px] font-bold text-amber-100">
                <Wrench className="w-3.5 h-3.5" />
                En construcción
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Alturas Sections */}
      {isAlturas ? (
        <div className="space-y-4">
          {/* Section tabs */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
            <button
              type="button"
              onClick={() => onSelectAlturasSection?.('hv_escaleras')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                activeAlturasSection === 'hv_escaleras'
                  ? 'bg-[#008C56] text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>HV Escaleras</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectAlturasSection?.('permiso_tsa')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                activeAlturasSection === 'permiso_tsa'
                  ? 'bg-[#0A2958] text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Permiso TSA</span>
            </button>
          </div>

          {activeAlturasSection === 'hv_escaleras' && <HVEscalerasView />}
          {activeAlturasSection === 'permiso_tsa' && <PermisoTSAView />}
        </div>
      ) : (
        /* MIPE Under-Construction Panel */
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 shadow-xs text-center space-y-5">
          <div
            className={`w-16 h-16 rounded-2xl border flex items-center justify-center mx-auto ${meta.iconBg} ${meta.iconColor}`}
          >
            <Icon className="w-8 h-8" />
          </div>

          <div className="max-w-xl mx-auto space-y-2">
            <h2 className="text-xl font-black text-[#0A2958]">
              {meta.title} — {meta.subtitle}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {meta.description}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-3xl mx-auto text-left">
            {meta.cards.map((card) => (
              <div
                key={card.title}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5"
              >
                <div className="text-xs font-bold text-[#0A2958]">{card.title}</div>
                <div className="text-[11px] text-slate-600 leading-snug">
                  {card.desc}
                </div>
              </div>
            ))}
          </div>

          {onOpenEmergencyForm && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onOpenEmergencyForm(meta.relatedSubMenuId)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0A2958] hover:bg-[#123970] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors cursor-pointer"
              >
                <span>{meta.relatedLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
