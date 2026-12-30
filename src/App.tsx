import React, { useState, useMemo } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SSTProvider } from './context/SSTContext';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { LoginView } from './components/auth/LoginView';
import { DashboardSSTView } from './components/dashboard/DashboardSSTView';
import { EPPDeliveryModuleView } from './components/epp/EPPDeliveryModuleView';
import { CondicionesInsegurasView } from './components/personal/CondicionesInsegurasView';
import { PersonnelMasterView } from './components/personnel/PersonnelMasterView';
import { PermissionsView } from './components/admin/PermissionsView';
import { SSTModuleView } from './components/forms/SSTModuleView';
import { PESVModuleView } from './components/pesv/PESVModuleView';
import { PESVPublicView } from './components/pesv/PESVPublicView';
import { ModuleWorkspaceView } from './components/modules/ModuleWorkspaceView';
import { ReservorioModuleView } from './components/reservorio/ReservorioModuleView';
import { Lock, Shield, ArrowRight } from 'lucide-react';
import { googleDriveService } from './services/googleDriveService';
import { offlineSyncService } from './services/offlineSyncService';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { AppModulePermissionKey } from './types/permissions';

function InactiveModuleNotice({ onGoToEPP }: { onGoToEPP: () => void }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 text-center max-w-2xl mx-auto shadow-xs my-8 animate-in fade-in zoom-in-95">
      <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto mb-4 text-amber-600">
        <Lock className="w-8 h-8" />
      </div>
      <span className="text-xs font-bold uppercase tracking-wider text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full">
        Módulo Inactivo - Fase de Implementación
      </span>
      <h2 className="text-xl font-black text-[#0A2958] mt-4">
        Este módulo y formulario se encuentran inactivos
      </h2>
      <p className="text-xs text-slate-500 mt-2 max-w-lg mx-auto leading-relaxed">
        Siguiendo las directrices operativas del proyecto SST de MG Consultores, actualmente se encuentran habilitados <strong>Dashboard SST</strong>, <strong>Personal (Entrega Epp´s MG)</strong>, <strong>Plan Emergencias</strong>, <strong>PESV (Movilidad Segura)</strong>, <strong>Alturas</strong>, <strong>Reservorio</strong> y <strong>MIPE</strong>. Los demás módulos se habilitarán progresivamente.
      </p>
      <div className="mt-6 flex items-center justify-center gap-3">
        <button
          onClick={onGoToEPP}
          className="flex items-center gap-2 px-5 py-2.5 bg-[#0A2958] hover:bg-[#123e80] text-white rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer"
        >
          <Shield className="w-4 h-4 text-[#E60000]" />
          <span>Ir a Entrega de EPP's</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

function NoAccessNotice() {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 text-center max-w-xl mx-auto shadow-xs my-8 animate-in fade-in zoom-in-95">
      <div className="w-14 h-14 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center mx-auto mb-4 text-[#E60000]">
        <Lock className="w-7 h-7" />
      </div>
      <h2 className="text-lg font-black text-[#0A2958]">
        Sin permisos para este formulario
      </h2>
      <p className="text-xs text-slate-500 mt-2 leading-relaxed">
        Tu cuenta no tiene acceso habilitado a esta sección. Si necesitas ingresar, solicita al administrador actualizar tus permisos en <strong>Permisos Formularios</strong>.
      </p>
    </div>
  );
}

const ORDERED_MODULE_ROUTES: Array<{
  key: AppModulePermissionKey;
  view: string;
  personal?: 'epp' | 'condiciones_inseguras';
  emergency?: 'inspecciones' | 'brigada' | 'coe' | 'lideres_evacuacion';
  alturas?: 'hv_escaleras' | 'hv_arnes' | 'hv_eslinga' | 'permiso_tsa';
}> = [
  { key: 'dashboard_sst', view: 'dashboard_sst' },
  { key: 'epp', view: 'epp_delivery', personal: 'epp' },
  { key: 'condiciones_inseguras', view: 'epp_delivery', personal: 'condiciones_inseguras' },
  { key: 'emergencias_inspecciones', view: 'emergencias', emergency: 'inspecciones' },
  { key: 'emergencias_brigada', view: 'emergencias', emergency: 'brigada' },
  { key: 'emergencias_coe', view: 'emergencias', emergency: 'coe' },
  { key: 'emergencias_lideres', view: 'emergencias', emergency: 'lideres_evacuacion' },
  { key: 'pesv', view: 'pesv' },
  { key: 'alturas_hv', view: 'alturas', alturas: 'hv_escaleras' },
  { key: 'alturas_permiso_tsa', view: 'alturas', alturas: 'permiso_tsa' },
  { key: 'reservorio', view: 'reservorio' },
  { key: 'mipe', view: 'mipe' },
];

function MainApp() {
  const { isAuthenticated, user, canViewModule } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [activeView, setActiveView] = useState('dashboard_sst');
  const [activeEmergencySection, setActiveEmergencySection] = useState<'inspecciones' | 'brigada' | 'coe' | 'lideres_evacuacion'>('inspecciones');
  const [activeEmergencySubMenuId, setActiveEmergencySubMenuId] = useState('sub-em-9');
  const [activeAlturasSection, setActiveAlturasSection] = useState<'hv_escaleras' | 'hv_arnes' | 'hv_eslinga' | 'permiso_tsa'>('hv_escaleras');
  const [activePersonalSection, setActivePersonalSection] = useState<'epp' | 'condiciones_inseguras'>('epp');

  // Determine the permission key corresponding to the currently active view/section
  const activePermissionKey = useMemo<AppModulePermissionKey | null>(() => {
    if (activeView === 'dashboard_sst') return 'dashboard_sst';
    if (activeView === 'epp_delivery') {
      return activePersonalSection === 'condiciones_inseguras' ? 'condiciones_inseguras' : 'epp';
    }
    if (activeView === 'emergencias') {
      if (activeEmergencySection === 'brigada') return 'emergencias_brigada';
      if (activeEmergencySection === 'coe') return 'emergencias_coe';
      if (activeEmergencySection === 'lideres_evacuacion') return 'emergencias_lideres';
      return 'emergencias_inspecciones';
    }
    if (activeView === 'pesv') return 'pesv';
    if (activeView === 'alturas') {
      return activeAlturasSection === 'permiso_tsa' ? 'alturas_permiso_tsa' : 'alturas_hv';
    }
    if (activeView === 'reservorio') return 'reservorio';
    if (activeView === 'mipe') return 'mipe';
    return null;
  }, [activeView, activePersonalSection, activeEmergencySection, activeAlturasSection]);

  // Redirect non-admin users automatically if their current module is restricted
  React.useEffect(() => {
    if (!isAuthenticated || !user || user.role === 'admin') return;
    if (activePermissionKey && canViewModule(activePermissionKey)) return;

    const firstAllowed = ORDERED_MODULE_ROUTES.find((r) => canViewModule(r.key));
    if (firstAllowed) {
      setActiveView(firstAllowed.view);
      if (firstAllowed.personal) setActivePersonalSection(firstAllowed.personal);
      if (firstAllowed.emergency) setActiveEmergencySection(firstAllowed.emergency);
      if (firstAllowed.alturas) setActiveAlturasSection(firstAllowed.alturas);
    }
  }, [isAuthenticated, user, activePermissionKey, activeView, canViewModule]);

  // Show the navigation menu first when opening or logging in on mobile
  React.useEffect(() => {
    if (isAuthenticated && typeof window !== 'undefined' && window.innerWidth < 1024) {
      setSidebarOpen(true);
    }
  }, [isAuthenticated]);

  // Public PESV QR routes (?vehiculo=... or ?comparendo=publico) work without SG-SST login
  const publicQrRoute = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const vehiculoId = params.get('vehiculo');
    const isPublicTicket = params.get('comparendo') === 'publico';
    if (vehiculoId && !isPublicTicket) {
      return { mode: 'vehicle' as const, vehicleId: vehiculoId };
    }
    if (isPublicTicket) {
      return { mode: 'ticket' as const, vehicleId: vehiculoId || undefined };
    }
    return null;
  }, []);

  // Automatic background sync with Google Drive across all forms (deferred slightly so UI renders immediately)
  React.useEffect(() => {
    if (!isAuthenticated) return;
    let lastSyncAt = 0;
    const runAutoSync = (force = false) => {
      const now = Date.now();
      if (!force && now - lastSyncAt < 180000) return;
      lastSyncAt = now;
      googleDriveService.syncAllFormsFromDrive({ force: false }).catch(() => {});
    };
    const onFocus = () => runAutoSync(false);
    const onForcedSync = () => {
      lastSyncAt = Date.now();
      googleDriveService.syncAllFormsFromDrive({ force: true }).catch(() => {});
    };

    const startupTimer = setTimeout(() => {
      if (navigator.onLine) {
        offlineSyncService.flushQueue().catch(() => {});
      }
      runAutoSync(true);
    }, 250);
    const handleOnlineReconnect = () => {
      offlineSyncService.flushQueue().catch(() => {});
      runAutoSync(false);
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', handleOnlineReconnect);
    window.addEventListener('mg-sst-apps-script-updated', onForcedSync);
    window.addEventListener('mg-sst-emergency-script-updated', onForcedSync);
    window.addEventListener('mg-sst-pesv-drive-updated', onForcedSync);
    return () => {
      clearTimeout(startupTimer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', handleOnlineReconnect);
      window.removeEventListener('mg-sst-apps-script-updated', onForcedSync);
      window.removeEventListener('mg-sst-emergency-script-updated', onForcedSync);
      window.removeEventListener('mg-sst-pesv-drive-updated', onForcedSync);
    };
  }, [isAuthenticated]);

  if (publicQrRoute) {
    return (
      <PESVPublicView
        mode={publicQrRoute.mode}
        initialVehicleId={publicQrRoute.vehicleId}
      />
    );
  }

  if (!isAuthenticated) {
    return <LoginView />;
  }

  const handleNavigate = (view: string) => {
    setActiveView(view);
    setSidebarOpen(false);
  };

  const handleSelectEmergencySection = (section: 'inspecciones' | 'brigada' | 'coe' | 'lideres_evacuacion') => {
    setActiveView('emergencias');
    setActiveEmergencySection(section);
    setSidebarOpen(false);
  };

  const handleSelectAlturasSection = (section: 'hv_escaleras' | 'hv_arnes' | 'hv_eslinga' | 'permiso_tsa') => {
    setActiveView('alturas');
    setActiveAlturasSection(section);
    setSidebarOpen(false);
  };

  const handleSelectPersonalSection = (section: 'epp' | 'condiciones_inseguras') => {
    setActiveView('epp_delivery');
    setActivePersonalSection(section);
    setSidebarOpen(false);
  };

  return (
    <div className="app-container flex h-screen w-full overflow-hidden bg-slate-50 font-sans text-slate-800 antialiased">
      {/* Skip to Main Content Link for Accessibility */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-[#0A2958] focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-white focus:shadow-xl focus:ring-2 focus:ring-[#E60000]"
      >
        Saltar al contenido principal
      </a>

      {/* Sidebar Navigation */}
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeView={activeView}
        onNavigate={handleNavigate}
        activeEmergencySection={activeEmergencySection}
        onSelectEmergencySection={handleSelectEmergencySection}
        activeAlturasSection={activeAlturasSection}
        onSelectAlturasSection={handleSelectAlturasSection}
        activePersonalSection={activePersonalSection}
        onSelectPersonalSection={handleSelectPersonalSection}
      />

      {/* Main Content Column */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top Header */}
        <Header onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} />

        {/* Semantic Main Content Viewport */}
        <main id="main-content" role="main" tabIndex={-1} className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl space-y-6">
            {activeView === 'dashboard_sst' &&
              (canViewModule('dashboard_sst') ? (
                <DashboardSSTView
                  onNavigateToView={(view, subMenuId) => {
                    if (view === 'emergencias' && !canViewModule('emergencias_inspecciones')) return;
                    if (view === 'epp_delivery' && !canViewModule('epp')) return;
                    if (view === 'pesv' && !canViewModule('pesv')) return;
                    if (view === 'alturas' && !canViewModule('alturas_hv') && !canViewModule('alturas_permiso_tsa')) return;
                    if (view === 'reservorio' && !canViewModule('reservorio')) return;
                    if (view === 'mipe' && !canViewModule('mipe')) return;
                    setActiveView(view);
                    if (view === 'emergencias') {
                      setActiveEmergencySection('inspecciones');
                      if (subMenuId) {
                        setActiveEmergencySubMenuId(subMenuId);
                      }
                    }
                  }}
                />
              ) : (
                <NoAccessNotice />
              ))}

            {activeView === 'epp_delivery' &&
              (activePersonalSection === 'condiciones_inseguras' ? (
                canViewModule('condiciones_inseguras') ? (
                  <CondicionesInsegurasView />
                ) : (
                  <NoAccessNotice />
                )
              ) : canViewModule('epp') ? (
                <EPPDeliveryModuleView />
              ) : (
                <NoAccessNotice />
              ))}

            {activeView === 'emergencias' &&
              (activePermissionKey && canViewModule(activePermissionKey) ? (
                <SSTModuleView
                  moduleId="d19d30b0"
                  activeSubMenuId={activeEmergencySubMenuId}
                  onSelectSubMenu={setActiveEmergencySubMenuId}
                  emergencySection={activeEmergencySection}
                  onSelectEmergencySection={setActiveEmergencySection}
                />
              ) : (
                <NoAccessNotice />
              ))}

            {activeView === 'pesv' &&
              (canViewModule('pesv') ? <PESVModuleView /> : <NoAccessNotice />)}

            {activeView === 'alturas' &&
              (canViewModule('alturas_hv') || canViewModule('alturas_permiso_tsa') ? (
                <ModuleWorkspaceView
                  moduleKey="alturas"
                  activeAlturasSection={activeAlturasSection}
                  onSelectAlturasSection={setActiveAlturasSection}
                  onOpenEmergencyForm={(subMenuId) => {
                    if (!canViewModule('emergencias_inspecciones')) return;
                    setActiveView('emergencias');
                    setActiveEmergencySection('inspecciones');
                    setActiveEmergencySubMenuId(subMenuId);
                  }}
                />
              ) : (
                <NoAccessNotice />
              ))}

            {activeView === 'reservorio' &&
              (canViewModule('reservorio') ? (
                <ReservorioModuleView />
              ) : (
                <NoAccessNotice />
              ))}

            {activeView === 'mipe' &&
              (canViewModule('mipe') ? (
                <ModuleWorkspaceView
                  moduleKey="mipe"
                  onOpenEmergencyForm={(subMenuId) => {
                    if (!canViewModule('emergencias_inspecciones')) return;
                    setActiveView('emergencias');
                    setActiveEmergencySection('inspecciones');
                    setActiveEmergencySubMenuId(subMenuId);
                  }}
                />
              ) : (
                <NoAccessNotice />
              ))}

            {activeView === 'personnel' && user?.role === 'admin' && <PersonnelMasterView />}

            {activeView === 'permissions' && user?.role === 'admin' && <PermissionsView />}

            {activeView.startsWith('inactive_') && user?.role === 'admin' && (
              <InactiveModuleNotice onGoToEPP={() => setActiveView('epp_delivery')} />
            )}

            {/* Semantic Footer */}
            <footer role="contentinfo" className="border-t border-slate-200/80 pt-4 text-center text-xs text-slate-500 no-print">
              <p className="font-semibold text-slate-700">
                MG CONSULTORES S.A.S. &copy; {new Date().getFullYear()} – Plataforma Web Interna de Gestión SST
              </p>
            </footer>
          </div>
        </main>
      </div>
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <SSTProvider>
        <MainApp />
      </SSTProvider>
    </AuthProvider>
  );
}
