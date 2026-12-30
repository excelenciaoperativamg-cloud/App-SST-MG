import React from 'react';
import {
  HardHat,
  Sprout,
  ArrowRight,
  FileSpreadsheet,
  ShieldCheck,
  Shield,
  Link2,
  Stethoscope,
} from 'lucide-react';
import { HVEscalerasView } from '../alturas/HVEscalerasView';
import { HVEPCCView } from '../alturas/HVEPCCView';
import { PermisoTSAView } from '../alturas/PermisoTSAView';
import { MipeExamenesView } from '../mipe/MipeExamenesView';

export type DedicatedModuleKey = 'alturas' | 'mipe';
export type AlturasSectionKey =
  | 'hv_escaleras'
  | 'hv_arnes'
  | 'hv_eslinga'
  | 'permiso_tsa';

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
    subtitle: 'Seguimiento Exámenes MIPE · Manejo Integrado de Plagas y Enfermedades',
    description:
      'Seguimiento conectado a Google Drive de exámenes médicos ocupacionales, turnos y curso SENA para Asperjadores, Bomberos, Supervisores y Jefes MIPE.',
    headerGradient: 'from-[#0A2958] via-[#114232] to-[#15803D]',
    iconBg: 'bg-green-50 border-green-200',
    iconColor: 'text-green-700',
    cards: [],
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
            {onOpenEmergencyForm && (
              <button
                type="button"
                onClick={() => onOpenEmergencyForm(meta.relatedSubMenuId)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 px-3 py-1 text-[11px] font-bold text-white transition-colors cursor-pointer"
              >
                <span>{meta.relatedLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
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
              onClick={() => onSelectAlturasSection?.('hv_arnes')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                activeAlturasSection === 'hv_arnes'
                  ? 'bg-[#008C56] text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>HV Arnés</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectAlturasSection?.('hv_eslinga')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                activeAlturasSection === 'hv_eslinga'
                  ? 'bg-[#008C56] text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Link2 className="w-4 h-4" />
              <span>HV Eslinga</span>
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
          {activeAlturasSection === 'hv_arnes' && <HVEPCCView tipoEquipo="arnes" />}
          {activeAlturasSection === 'hv_eslinga' && <HVEPCCView tipoEquipo="eslinga" />}
          {activeAlturasSection === 'permiso_tsa' && <PermisoTSAView />}
        </div>
      ) : (
        /* MIPE Active Workspace: Seguimiento Exámenes MIPE */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
            <div className="inline-flex items-center gap-2 rounded-xl bg-[#008C56] px-4 py-2 text-xs font-bold text-white shadow-sm">
              <Stethoscope className="w-4 h-4" />
              <span>Seguimiento Exámenes MIPE</span>
            </div>
          </div>

          <MipeExamenesView />
        </div>
      )}
    </div>
  );
};
