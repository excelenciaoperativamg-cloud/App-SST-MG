import React, { useState, useEffect } from 'react';
import {
  Users2,
  Shield,
  Lock,
  LogOut,
  X,
  Building2,
  LayoutDashboard,
  Car,
  Flame,
  ChevronDown,
  ClipboardCheck,
  ShieldAlert,
  Radio,
  Navigation,
  HardHat,
  Sprout,
  FileSpreadsheet,
  ShieldCheck,
  AlertTriangle,
  Link2,
  Waves,
} from 'lucide-react';
import { MGLogo } from '../common/MGLogo';
import { useAuth } from '../../context/AuthContext';
import { useSST } from '../../context/SSTContext';

type EmergencySectionKey = 'inspecciones' | 'brigada' | 'coe' | 'lideres_evacuacion';
type AlturasSectionKey = 'hv_escaleras' | 'hv_arnes' | 'hv_eslinga' | 'permiso_tsa';
type PersonalSectionKey = 'epp' | 'condiciones_inseguras';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  activeView: string;
  onNavigate: (view: string) => void;
  activeEmergencySection?: EmergencySectionKey;
  onSelectEmergencySection?: (section: EmergencySectionKey) => void;
  activeAlturasSection?: AlturasSectionKey;
  onSelectAlturasSection?: (section: AlturasSectionKey) => void;
  activePersonalSection?: PersonalSectionKey;
  onSelectPersonalSection?: (section: PersonalSectionKey) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  onClose,
  activeView,
  onNavigate,
  activeEmergencySection = 'inspecciones',
  onSelectEmergencySection,
  activeAlturasSection = 'hv_escaleras',
  onSelectAlturasSection,
  activePersonalSection = 'epp',
  onSelectPersonalSection,
}) => {
  const { user, logout, canViewModule } = useAuth();
  const { stats } = useSST();
  const [personalExpanded, setPersonalExpanded] = useState(
    activeView === 'epp_delivery'
  );
  const [emergenciasExpanded, setEmergenciasExpanded] = useState(
    activeView === 'emergencias'
  );
  const [alturasExpanded, setAlturasExpanded] = useState(
    activeView === 'alturas'
  );

  useEffect(() => {
    if (activeView === 'epp_delivery') {
      setPersonalExpanded(true);
    }
    if (activeView === 'emergencias') {
      setEmergenciasExpanded(true);
    }
    if (activeView === 'alturas') {
      setAlturasExpanded(true);
    }
  }, [activeView]);

  const INACTIVE_MODULES = [
    { id: 'salud', nombre: 'Salud', submenus: ['Agenda Médica', 'Atenciones en Campo', 'Pausas Saludables', 'Reporte Salud'] },
    { id: '5s', nombre: '5S', submenus: ['Orden y Aseo'] },
    { id: 'contratistas', nombre: 'Contratistas', submenus: ['Seguimiento Contratistas', 'Selección Contratistas'] },
    { id: 'integrales', nombre: 'Inspecciones Integrales', submenus: ['Inspecciones Integrales'] },
    { id: 'rondas', nombre: 'Rondas de Cuidado', submenus: ['Rondas de Cuidado'] },
  ];

  const personalItems = (
    [
      {
        key: 'epp' as const,
        permKey: 'epp' as const,
        label: 'Entrega Epp´s MG',
        icon: Shield,
      },
      {
        key: 'condiciones_inseguras' as const,
        permKey: 'condiciones_inseguras' as const,
        label: 'Condiciones Inseguras',
        icon: AlertTriangle,
      },
    ] as const
  ).filter((item) => canViewModule(item.permKey));

  const emergencyItems = (
    [
      {
        key: 'inspecciones' as const,
        permKey: 'emergencias_inspecciones' as const,
        label: 'Inspecciones',
        hint: '18 formularios',
        icon: ClipboardCheck,
        statusLabel: 'Activo',
      },
      {
        key: 'brigada' as const,
        permKey: 'emergencias_brigada' as const,
        label: 'Brigada',
        hint: 'Brigada de emergencias',
        icon: ShieldAlert,
        statusLabel: 'Activo',
      },
      {
        key: 'coe' as const,
        permKey: 'emergencias_coe' as const,
        label: 'COE',
        hint: 'Comité Operativo',
        icon: Radio,
        statusLabel: 'En construcción',
      },
      {
        key: 'lideres_evacuacion' as const,
        permKey: 'emergencias_lideres' as const,
        label: 'Lideres Evacuación',
        hint: 'Rutas y conteo por sede',
        icon: Navigation,
        statusLabel: 'Activo',
      },
    ] as const
  ).filter((item) => canViewModule(item.permKey));

  const canViewAlturasHv = canViewModule('alturas_hv');
  const canViewAlturasTsa = canViewModule('alturas_permiso_tsa');
  const canViewAlturas = canViewAlturasHv || canViewAlturasTsa;

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs lg:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-[#0A2958] text-white shadow-2xl transition-transform duration-300 ease-in-out lg:static lg:max-w-none lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Top Branding Section */}
        <div className="flex min-h-[4.75rem] items-center justify-between border-b border-white/10 px-3.5 py-2.5 bg-[#071d3f]">
          <MGLogo size="md" variant="dark" showSubtitle={true} />
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Navigation Landmark */}
        <nav
          aria-label="Menú principal de módulos SST"
          className="flex-1 overflow-y-auto px-3 py-4 space-y-6 scrollbar-thin scrollbar-thumb-white/20"
        >
          {/* Active Modules Section */}
          <div>
            <div className="flex items-center justify-between px-3 mb-2">
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                MÓDULOS ACTIVOS
              </p>
              <span className="text-[9px] font-bold text-emerald-300 bg-emerald-950/80 border border-emerald-800 px-1.5 py-0.2 rounded">
                OPERATIVOS
              </span>
            </div>

            <div className="space-y-1.5">
              {/* Dashboard SST - Analytics & KPIs */}
              {canViewModule('dashboard_sst') && (
                <button
                  onClick={() => onNavigate('dashboard_sst')}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition-all cursor-pointer ${
                    activeView === 'dashboard_sst'
                      ? 'bg-[#E60000] text-white shadow-lg ring-2 ring-red-400/50'
                      : 'text-white bg-white/10 hover:bg-white/20'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <LayoutDashboard className="h-4 w-4 text-sky-300 flex-shrink-0" />
                    <div className="text-left">
                      <div className="leading-tight">Dashboard SST</div>
                      <div className="text-[11px] opacity-90 font-normal">Gráficas y KPIs</div>
                    </div>
                  </div>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                    Activo
                  </span>
                </button>
              )}

              {/* Personal (Collapsible Submenu: Entrega Epp´s MG, Condiciones Inseguras) */}
              {personalItems.length > 0 && (
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setPersonalExpanded((prev) => !prev)}
                    aria-expanded={personalExpanded}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition-all cursor-pointer ${
                      activeView === 'epp_delivery'
                        ? 'bg-white/20 text-white shadow-md ring-1 ring-emerald-400/50'
                        : 'text-white bg-white/10 hover:bg-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Shield className="h-4 w-4 text-emerald-300 flex-shrink-0" />
                      <div className="text-left min-w-0">
                        <div className="leading-tight">Personal</div>
                        <div className="text-[11px] opacity-90 font-normal truncate">
                          EPP's · Condiciones Inseguras
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                        Activo
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-slate-200 transition-transform duration-150 ${
                          personalExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {personalExpanded && (
                    <div className="pl-3 space-y-1 pt-0.5">
                      {personalItems.map((item) => {
                        const Icon = item.icon;
                        const isSubActive =
                          activeView === 'epp_delivery' &&
                          activePersonalSection === item.key;

                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => {
                              if (onSelectPersonalSection) {
                                onSelectPersonalSection(item.key);
                              } else {
                                onNavigate('epp_delivery');
                              }
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs transition-all cursor-pointer ${
                              isSubActive
                                ? 'bg-[#E60000] text-white font-bold shadow-md ring-1 ring-red-400/50'
                                : 'text-slate-200 bg-white/5 hover:bg-white/15 font-medium'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Icon
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  isSubActive ? 'text-white' : 'text-emerald-300'
                                }`}
                              />
                              <span className="truncate">{item.label}</span>
                            </div>
                            <span
                              className={`text-[10px] shrink-0 whitespace-nowrap ${
                                isSubActive
                                  ? 'text-white/90 font-semibold'
                                  : 'text-emerald-300 font-semibold'
                              }`}
                            >
                              Activo
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Plan Emergencias (Collapsible Submenu: Inspecciones, Brigada, COE) */}
              {emergencyItems.length > 0 && (
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setEmergenciasExpanded((prev) => !prev)}
                    aria-expanded={emergenciasExpanded}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition-all cursor-pointer ${
                      activeView === 'emergencias'
                        ? 'bg-white/20 text-white shadow-md ring-1 ring-orange-400/50'
                        : 'text-white bg-white/10 hover:bg-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Flame className="h-4 w-4 text-orange-300 flex-shrink-0" />
                      <div className="text-left min-w-0">
                        <div className="leading-tight">Plan Emergencias</div>
                        <div className="text-[11px] opacity-90 font-normal truncate">
                          Inspecciones, Brigada, COE y Líderes
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                        Activo
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-slate-200 transition-transform duration-150 ${
                          emergenciasExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {emergenciasExpanded && (
                    <div className="pl-3 space-y-1 pt-0.5">
                      {emergencyItems.map((item) => {
                        const Icon = item.icon;
                        const isSubActive =
                          activeView === 'emergencias' &&
                          activeEmergencySection === item.key;

                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => {
                              if (onSelectEmergencySection) {
                                onSelectEmergencySection(item.key);
                              } else {
                                onNavigate('emergencias');
                              }
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs transition-all cursor-pointer ${
                              isSubActive
                                ? 'bg-[#E60000] text-white font-bold shadow-md ring-1 ring-red-400/50'
                                : 'text-slate-200 bg-white/5 hover:bg-white/15 font-medium'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Icon
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  isSubActive ? 'text-white' : 'text-orange-300'
                                }`}
                              />
                              <span className="truncate">{item.label}</span>
                            </div>
                            <span
                              className={`text-[10px] shrink-0 whitespace-nowrap ${
                                isSubActive
                                  ? 'text-white/90 font-semibold'
                                  : item.statusLabel === 'Activo'
                                  ? 'text-emerald-300 font-semibold'
                                  : 'text-amber-300/90'
                              }`}
                            >
                              {item.statusLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* PESV - MG Movilidad Segura */}
              {canViewModule('pesv') && (
                <button
                  onClick={() => onNavigate('pesv')}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition-all cursor-pointer ${
                    activeView === 'pesv'
                      ? 'bg-[#E60000] text-white shadow-lg ring-2 ring-red-400/50'
                      : 'text-white bg-white/10 hover:bg-white/20'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Car className="h-4 w-4 text-amber-300 flex-shrink-0" />
                    <div className="text-left">
                      <div className="leading-tight">PESV</div>
                      <div className="text-[11px] opacity-90 font-normal">Movilidad Segura</div>
                    </div>
                  </div>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                    Activo
                  </span>
                </button>
              )}

              {/* Alturas - Trabajo Seguro en Alturas (Collapsible Submenu) */}
              {canViewAlturas && (
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setAlturasExpanded((prev) => !prev)}
                    aria-expanded={alturasExpanded}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition-all cursor-pointer ${
                      activeView === 'alturas'
                        ? 'bg-white/20 text-white shadow-md ring-1 ring-sky-400/50'
                        : 'text-white bg-white/10 hover:bg-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <HardHat className="h-4 w-4 text-sky-300 flex-shrink-0" />
                      <div className="text-left min-w-0">
                        <div className="leading-tight">Alturas</div>
                        <div className="text-[11px] opacity-90 font-normal truncate">
                          Escaleras · Arnés · Eslinga · TSA
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                        Activo
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-slate-200 transition-transform duration-150 ${
                          alturasExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {alturasExpanded && (
                    <div className="pl-3 space-y-1 pt-0.5">
                      {canViewAlturasHv && (
                        <button
                          type="button"
                          onClick={() => {
                            if (onSelectAlturasSection) {
                              onSelectAlturasSection('hv_escaleras');
                            } else {
                              onNavigate('alturas');
                            }
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs transition-all cursor-pointer ${
                            activeView === 'alturas' &&
                            activeAlturasSection === 'hv_escaleras'
                              ? 'bg-[#E60000] text-white font-bold shadow-md ring-1 ring-red-400/50'
                              : 'text-slate-200 bg-white/5 hover:bg-white/15 font-medium'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileSpreadsheet
                              className={`h-3.5 w-3.5 shrink-0 ${
                                activeView === 'alturas' &&
                                activeAlturasSection === 'hv_escaleras'
                                  ? 'text-white'
                                  : 'text-sky-300'
                              }`}
                            />
                            <span className="truncate">HV Escaleras</span>
                          </div>
                          <span
                            className={`text-[10px] shrink-0 whitespace-nowrap ${
                              activeView === 'alturas' &&
                              activeAlturasSection === 'hv_escaleras'
                                ? 'text-white/90 font-semibold'
                                : 'text-emerald-300 font-semibold'
                            }`}
                          >
                            Activo
                          </span>
                        </button>
                      )}

                      {canViewAlturasHv && (
                        <button
                          type="button"
                          onClick={() => {
                            if (onSelectAlturasSection) {
                              onSelectAlturasSection('hv_arnes');
                            } else {
                              onNavigate('alturas');
                            }
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs transition-all cursor-pointer ${
                            activeView === 'alturas' &&
                            activeAlturasSection === 'hv_arnes'
                              ? 'bg-[#E60000] text-white font-bold shadow-md ring-1 ring-red-400/50'
                              : 'text-slate-200 bg-white/5 hover:bg-white/15 font-medium'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Shield
                              className={`h-3.5 w-3.5 shrink-0 ${
                                activeView === 'alturas' &&
                                activeAlturasSection === 'hv_arnes'
                                  ? 'text-white'
                                  : 'text-sky-300'
                              }`}
                            />
                            <span className="truncate">HV Arnés</span>
                          </div>
                          <span
                            className={`text-[10px] shrink-0 whitespace-nowrap ${
                              activeView === 'alturas' &&
                              activeAlturasSection === 'hv_arnes'
                                ? 'text-white/90 font-semibold'
                                : 'text-emerald-300 font-semibold'
                            }`}
                          >
                            Activo
                          </span>
                        </button>
                      )}

                      {canViewAlturasHv && (
                        <button
                          type="button"
                          onClick={() => {
                            if (onSelectAlturasSection) {
                              onSelectAlturasSection('hv_eslinga');
                            } else {
                              onNavigate('alturas');
                            }
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs transition-all cursor-pointer ${
                            activeView === 'alturas' &&
                            activeAlturasSection === 'hv_eslinga'
                              ? 'bg-[#E60000] text-white font-bold shadow-md ring-1 ring-red-400/50'
                              : 'text-slate-200 bg-white/5 hover:bg-white/15 font-medium'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Link2
                              className={`h-3.5 w-3.5 shrink-0 ${
                                activeView === 'alturas' &&
                                activeAlturasSection === 'hv_eslinga'
                                  ? 'text-white'
                                  : 'text-sky-300'
                              }`}
                            />
                            <span className="truncate">HV Eslinga</span>
                          </div>
                          <span
                            className={`text-[10px] shrink-0 whitespace-nowrap ${
                              activeView === 'alturas' &&
                              activeAlturasSection === 'hv_eslinga'
                                ? 'text-white/90 font-semibold'
                                : 'text-emerald-300 font-semibold'
                            }`}
                          >
                            Activo
                          </span>
                        </button>
                      )}

                      {canViewAlturasTsa && (
                        <button
                          type="button"
                          onClick={() => {
                            if (onSelectAlturasSection) {
                              onSelectAlturasSection('permiso_tsa');
                            } else {
                              onNavigate('alturas');
                            }
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs transition-all cursor-pointer ${
                            activeView === 'alturas' &&
                            activeAlturasSection === 'permiso_tsa'
                              ? 'bg-[#E60000] text-white font-bold shadow-md ring-1 ring-red-400/50'
                              : 'text-slate-200 bg-white/5 hover:bg-white/15 font-medium'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <ShieldCheck
                              className={`h-3.5 w-3.5 shrink-0 ${
                                activeView === 'alturas' &&
                                activeAlturasSection === 'permiso_tsa'
                                  ? 'text-white'
                                  : 'text-emerald-300'
                              }`}
                            />
                            <span className="truncate">Permiso TSA</span>
                          </div>
                          <span
                            className={`text-[10px] shrink-0 whitespace-nowrap ${
                              activeView === 'alturas' &&
                              activeAlturasSection === 'permiso_tsa'
                                ? 'text-white/90 font-semibold'
                                : 'text-emerald-300 font-semibold'
                            }`}
                          >
                            Activo
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Reservorio - Permiso Trabajo Seguro en Reservorio */}
              {canViewModule('reservorio') && (
                <button
                  onClick={() => onNavigate('reservorio')}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition-all cursor-pointer ${
                    activeView === 'reservorio'
                      ? 'bg-[#E60000] text-white shadow-lg ring-2 ring-red-400/50'
                      : 'text-white bg-white/10 hover:bg-white/20'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Waves className="h-4 w-4 text-cyan-300 flex-shrink-0" />
                    <div className="text-left min-w-0">
                      <div className="leading-tight">Reservorio</div>
                      <div className="text-[11px] opacity-90 font-normal truncate">
                        Permiso de Trabajo Seguro
                      </div>
                    </div>
                  </div>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold shrink-0 whitespace-nowrap">
                    Activo
                  </span>
                </button>
              )}

              {/* MIPE - Manejo Integrado de Plagas y Enfermedades */}
              {canViewModule('mipe') && (
                <button
                  onClick={() => onNavigate('mipe')}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition-all cursor-pointer ${
                    activeView === 'mipe'
                      ? 'bg-[#E60000] text-white shadow-lg ring-2 ring-red-400/50'
                      : 'text-white bg-white/10 hover:bg-white/20'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Sprout className="h-4 w-4 text-lime-300 flex-shrink-0" />
                    <div className="text-left min-w-0">
                      <div className="leading-tight">MIPE</div>
                      <div className="text-[11px] opacity-90 font-normal truncate">Seguimiento Exámenes MIPE</div>
                    </div>
                  </div>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold shrink-0 whitespace-nowrap">
                    Activo
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Inactive Modules Section: Módulos Inactivos (Admin Only) */}
          {user?.role === 'admin' && (
            <div>
              <div className="flex items-center justify-between px-3 mb-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Módulos Inactivos (Fase 2)
                </p>
                <span className="text-[9px] font-bold text-slate-400 bg-white/5 border border-white/10 px-1.5 py-0.2 rounded">
                  INACTIVOS
                </span>
              </div>

              <div className="space-y-1">
                {INACTIVE_MODULES.map((mod) => (
                  <div
                    key={mod.id}
                    onClick={() => onNavigate(`inactive_${mod.id}`)}
                    className={`flex w-full items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-all ${
                      activeView === `inactive_${mod.id}`
                        ? 'bg-white/15 text-white'
                        : 'text-slate-400 hover:text-slate-300 hover:bg-white/5'
                    }`}
                    title={`${mod.nombre} se encuentra inactivo por directriz de implementación`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <Lock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                      <span className="truncate">{mod.nombre}</span>
                    </div>
                    <span className="text-[9px] text-slate-400 bg-white/5 px-1.5 py-0.2 rounded shrink-0">
                      Inactivo
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* System & Operations (Admin Only) */}
          {user?.role === 'admin' && (
            <div>
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Administración
              </p>
              <div className="space-y-1">
                <button
                  onClick={() => onNavigate('personnel')}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-all cursor-pointer ${
                    activeView === 'personnel'
                      ? 'bg-[#E60000] text-white shadow-md'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Users2 className="h-4 w-4 flex-shrink-0" />
                    <span>Maestro de Personal</span>
                  </div>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                    {stats.activeWorkers}
                  </span>
                </button>

                <button
                  onClick={() => onNavigate('permissions')}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-all cursor-pointer ${
                    activeView === 'permissions'
                      ? 'bg-[#E60000] text-white shadow-md'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="h-4 w-4 flex-shrink-0" />
                    <span>Permisos Formularios</span>
                  </div>
                </button>
              </div>
            </div>
          )}
        </nav>

        {/* Footer User Info & Logout */}
        <div className="border-t border-white/10 p-3 bg-[#071d3f]">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#E60000] text-white font-black text-xs flex items-center justify-center shrink-0">
                {user?.displayName ? user.displayName.substring(0, 2).toUpperCase() : 'MG'}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate leading-tight">
                  {user?.displayName}
                </p>
                <div className="flex items-center gap-1 text-[10px] text-slate-400">
                  <Building2 className="w-3 h-3 text-[#E60000]" />
                  <span className="truncate font-semibold text-slate-300">
                    {user?.role === 'admin' ? 'Todas las Sedes (Admin)' : `Sede ${user?.siteId}`}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 py-1.5 px-3 rounded-lg bg-white/10 hover:bg-red-950/50 hover:text-red-300 text-xs text-slate-300 font-medium transition-colors border border-white/10"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </aside>
    </>
  );
};
