import React, { useState, useEffect } from 'react';
import {
  Shield,
  Plus,
  Search,
  FileDown,
  Edit2,
  Trash2,
  CheckCircle2,
  Clock,
  DollarSign,
  Building2,
  Package,
  Layers,
  FileSpreadsheet,
  ExternalLink,
  Camera,
  PenTool,
  Code2,
  AlertTriangle,
  TrendingUp,
  BarChart3,
} from 'lucide-react';
import { EntregaEPPMGRecord, formatCOP } from '../../types/epp';
import { storageService } from '../../services/storageService';
import { exportService } from '../../services/exportService';
import { googleDriveService } from '../../services/googleDriveService';
import { useAuth } from '../../context/AuthContext';
import { EPPDeliveryFormModal } from './EPPDeliveryFormModal';
import { AppsScriptConnectionModal } from './AppsScriptConnectionModal';
import { TipoEntregaBarChart } from './TipoEntregaBarChart';
import { SedesCostosLineChart } from './SedesCostosLineChart';
import { EPPEspecificoBreakdown } from './EPPEspecificoBreakdown';

const parseEppDateTimestamp = (value: unknown): number => {
  if (value === null || value === undefined) return 0;
  const str = String(value).trim();
  if (!str) return 0;
  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3])).getTime();
  }
  const dmyMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmyMatch) {
    return new Date(Number(dmyMatch[3]), Number(dmyMatch[2]) - 1, Number(dmyMatch[1])).getTime();
  }
  const parsed = Date.parse(str);
  return Number.isNaN(parsed) ? 0 : parsed;
};

export const EPPDeliveryModuleView: React.FC = () => {
  const { user, activeSiteId, switchSite } = useAuth();
  const sedes = storageService.getSedes();

  // Selected filters (for admin, directly synchronized with Header activeSiteId)
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTipo, setSelectedTipo] = useState<string>('TODOS');

  const selectedSede =
    user?.role === 'admin'
      ? activeSiteId || 'TODAS'
      : user?.siteId || 'MG-MG';

  // Data state
  const [deliveries, setDeliveries] = useState<EntregaEPPMGRecord[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDelivery, setEditingDelivery] = useState<EntregaEPPMGRecord | null>(null);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Detail inspection modal & photo zoom modal
  const [inspectDelivery, setInspectDelivery] = useState<EntregaEPPMGRecord | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  // Apps Script connection modal & state
  const [isScriptModalOpen, setIsScriptModalOpen] = useState(false);
  const [isAppsScriptConnected, setIsAppsScriptConnected] = useState(() =>
    googleDriveService.isAppsScriptConfigured()
  );

  // Delete confirmation modal state (replaces window.confirm blocked in iframes)
  const [deleteTarget, setDeleteTarget] = useState<EntregaEPPMGRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Analytics progressive tabs (General -> Especifico)
  const [activeChartTab, setActiveChartTab] = useState<'sedes_line' | 'tipo_entrega' | 'especifico'>('sedes_line');
  const [detailMonthFocus, setDetailMonthFocus] = useState<number | null>(null);
  const [detailYearFocus, setDetailYearFocus] = useState<number | 'TODOS'>(() => new Date().getFullYear());

  // Load deliveries
  const loadDeliveries = () => {
    const list = storageService.getEntregaEPPRecords();
    setDeliveries(list);
  };

  useEffect(() => {
    loadDeliveries();

    const handleDataChange = () => {
      loadDeliveries();
    };
    const handleScriptUpdate = () => {
      setIsAppsScriptConnected(googleDriveService.isAppsScriptConfigured());
    };

    window.addEventListener('mg-sst-data-change', handleDataChange);
    window.addEventListener('mg-sst-apps-script-updated', handleScriptUpdate);

    // Auto-sync silently on mount when Apps Script URL is configured
    if (googleDriveService.isAppsScriptConfigured()) {
      googleDriveService.syncFromAppsScript().then((res) => {
        if (res.success) loadDeliveries();
      }).catch(() => {});
    }

    return () => {
      window.removeEventListener('mg-sst-data-change', handleDataChange);
      window.removeEventListener('mg-sst-apps-script-updated', handleScriptUpdate);
    };
  }, []);

  // Filter deliveries according to user role, sede, and search (before Tipo filter for chart comparison)
  const sedeAndSearchFilteredDeliveries = deliveries.filter((item) => {
    const itemSede = String(item.Sede || '').trim().toUpperCase();
    // Sede restriction
    if (user?.role !== 'admin') {
      if (itemSede !== String(user?.siteId || '').trim().toUpperCase()) return false;
    } else {
      if (selectedSede !== 'TODAS' && itemSede !== selectedSede.trim().toUpperCase()) return false;
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matches =
        (item.Nombre && item.Nombre.toLowerCase().includes(q)) ||
        (item.Cédula && item.Cédula.toLowerCase().includes(q)) ||
        (item.Labor && item.Labor.toLowerCase().includes(q)) ||
        (item.Area && item.Area.toLowerCase().includes(q)) ||
        (item.Supervisor && item.Supervisor.toLowerCase().includes(q)) ||
        (item.Código_Epp && item.Código_Epp.toLowerCase().includes(q)) ||
        (item.Epp && item.Epp.toLowerCase().includes(q));
      if (!matches) return false;
    }

    return true;
  });

  // Deliveries scoped by role, search, and tipo (keeps all sedes visible for admin line comparison)
  const chartDeliveriesForSedes = deliveries.filter((item) => {
    const itemSede = String(item.Sede || '').trim().toUpperCase();
    if (user?.role !== 'admin') {
      if (itemSede !== String(user?.siteId || '').trim().toUpperCase()) return false;
    }

    if (
      selectedTipo !== 'TODOS' &&
      String(item.Tipo_Entrega || '').trim().toUpperCase() !== selectedTipo.trim().toUpperCase()
    ) {
      return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matches =
        (item.Nombre && item.Nombre.toLowerCase().includes(q)) ||
        (item.Cédula && item.Cédula.toLowerCase().includes(q)) ||
        (item.Labor && item.Labor.toLowerCase().includes(q)) ||
        (item.Area && item.Area.toLowerCase().includes(q)) ||
        (item.Supervisor && item.Supervisor.toLowerCase().includes(q)) ||
        (item.Código_Epp && item.Código_Epp.toLowerCase().includes(q)) ||
        (item.Epp && item.Epp.toLowerCase().includes(q));
      if (!matches) return false;
    }

    return true;
  });

  const tiposEntregaOptions = React.useMemo(() => {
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

  const filteredDeliveries = sedeAndSearchFilteredDeliveries
    .filter((item) => {
      // Tipo entrega filter
      if (
        selectedTipo !== 'TODOS' &&
        String(item.Tipo_Entrega || '').trim().toUpperCase() !== selectedTipo.trim().toUpperCase()
      ) {
        return false;
      }
      return true;
    })
    .slice()
    .sort((a, b) => {
      const dateDiff = parseEppDateTimestamp(b.Fecha) - parseEppDateTimestamp(a.Fecha);
      if (dateDiff !== 0) return dateDiff;
      const timeB = parseEppDateTimestamp(b.updatedAt || b.createdAt);
      const timeA = parseEppDateTimestamp(a.updatedAt || a.createdAt);
      return timeB - timeA;
    });

  // Calculate KPIs
  const totalRegistros = filteredDeliveries.length;
  const costoTotalEPP = filteredDeliveries.reduce((sum, d) => sum + (Number(d.Costo) || 0), 0);

  const handleCreateNew = () => {
    setEditingDelivery(null);
    setIsModalOpen(true);
  };

  const handleEdit = (delivery: EntregaEPPMGRecord) => {
    setEditingDelivery(delivery);
    setIsModalOpen(true);
  };

  const handleDelete = (delivery: EntregaEPPMGRecord) => {
    setDeleteTarget(delivery);
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !user) return;
    setIsDeleting(true);
    try {
      storageService.deleteEntregaEPPRecord(deleteTarget.id || deleteTarget.Id_Epp, {
        email: user.email,
        name: user.displayName,
      });

      if (googleDriveService.isAppsScriptConfigured()) {
        const driveRes = await googleDriveService.deleteEntregaEPPRecordFromDrive(deleteTarget.Id_Epp);
        loadDeliveries();
        if (driveRes.success) {
          showNotification('success', `Registro de ${deleteTarget.Nombre} eliminado del sistema y de Entrega Epp´s MG.`);
        } else {
          showNotification('success', `Registro de ${deleteTarget.Nombre} eliminado localmente. (${driveRes.message})`);
        }
      } else {
        loadDeliveries();
        showNotification('success', `Registro de ${deleteTarget.Nombre} eliminado.`);
      }
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const [isSyncingDrive, setIsSyncingDrive] = useState(false);

  const handleSave = (
    record: EntregaEPPMGRecord,
    driveSyncResult?: { success: boolean; message: string; needsConfig?: boolean }
  ) => {
    if (user) {
      storageService.saveEntregaEPPRecord(record, { email: user.email, name: user.displayName });
      setIsModalOpen(false);
      if (driveSyncResult?.success) {
        showNotification('success', `Registro de ${record.Nombre} guardado localmente y sincronizado en Entrega Epp´s MG (Drive).`);
      } else if (driveSyncResult && !driveSyncResult.success) {
        showNotification('error', driveSyncResult.message);
      } else {
        showNotification('success', `Registro de ${record.Nombre} guardado en la hoja Entrega Epp´s MG.`);
      }
    }
  };

  const handleSyncDrive = async () => {
    setIsSyncingDrive(true);
    try {
      const result = await googleDriveService.fetchDeliveriesFromDrive();
      if (result.needsConfig) {
        if (user?.role === 'admin') {
          setIsScriptModalOpen(true);
        }
        showNotification(
          'error',
          user?.role === 'admin'
            ? result.message
            : 'La conexión con Google Drive debe ser configurada por un Administrador.'
        );
      } else if (result.success) {
        storageService.syncDeliveriesFromRemote(result.records);
        loadDeliveries();
        showNotification('success', result.message);
      } else {
        showNotification('error', result.message);
      }
    } catch (err: any) {
      showNotification('error', `Error al conectar con Drive: ${err.message}`);
    } finally {
      setIsSyncingDrive(false);
    }
  };

  const showNotification = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification(null);
    }, 5000);
  };

  const handleExportPDF = (delivery: EntregaEPPMGRecord) => {
    exportService.generateEPPDeliveryPDF(delivery);
    showNotification('success', `Generando Acta oficial en PDF para ${delivery.Nombre}...`);
  };

  const handleExportExcel = () => {
    exportService.exportEntregaEPPMGToExcel(filteredDeliveries, 'Entrega_Epps_MG');
    showNotification('success', 'Archivo Excel exportado con la hoja Entrega Epp´s MG y sus 19 campos.');
  };

  return (
    <div className="space-y-6">
      {/* Top Banner / Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-[#0A2958] bg-slate-100 px-2.5 py-0.5 rounded-full">
              Módulo: Personal
            </span>
          </div>
          <h1 className="text-2xl font-black text-[#0A2958] flex items-center gap-2.5">
            <Shield className="w-7 h-7 text-[#E60000]" />
            Entrega Epp´s MG
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">

          <button
            onClick={handleSyncDrive}
            disabled={isSyncingDrive}
            className="flex items-center gap-2 px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-colors border border-slate-300 shadow-xs disabled:opacity-60"
            title="Sincronizar registros con Google Drive"
          >
            {isSyncingDrive ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-slate-700 border-t-transparent rounded-full animate-spin" />
                <span>Sincronizando...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Sincronizar Drive</span>
              </>
            )}
          </button>

          {user?.role === 'admin' && (
            <button
              onClick={() => setIsScriptModalOpen(true)}
              className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors border shadow-xs cursor-pointer ${
                isAppsScriptConnected
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
              }`}
              title="Ver Script de Google Apps Script y configurar conexión automática con Entrega Epp´s MG"
            >
              <Code2 className={`w-4 h-4 ${isAppsScriptConnected ? 'text-emerald-600' : 'text-amber-600'}`} />
              <span>{isAppsScriptConnected ? 'Drive Conectado' : 'Script Conexión Drive'}</span>
            </button>
          )}

          <button
            onClick={handleExportExcel}
            className="flex items-center gap-2 px-3.5 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xl text-xs font-bold transition-colors border border-emerald-300 shadow-xs cursor-pointer"
            title="Exportar archivo Excel (.xlsx) con hoja 'Entrega Epp´s MG'"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Exportar Excel</span>
          </button>

          <button
            onClick={handleCreateNew}
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-[#E60000] to-[#b30000] hover:from-[#d10000] hover:to-[#990000] text-white rounded-xl text-xs font-bold shadow-md hover:shadow-lg transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Entrega Epp´s MG</span>
          </button>
        </div>
      </div>

      {/* Notification banner */}
      {notification && (
        <div
          className={`p-4 rounded-xl border flex items-center gap-3 text-xs font-semibold animate-in fade-in duration-200 ${
            notification.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{notification.message}</span>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Card 1: Total Registros */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 block">Total Registros (Entrega Epp´s MG)</span>
            <div className="text-2xl font-black text-[#0A2958] mt-1">{totalRegistros}</div>
            <span className="text-[11px] text-slate-400">
              {user?.role === 'admin' && selectedSede === 'TODAS' ? 'Todas las sedes' : `Sede ${selectedSede}`}
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#0A2958]">
            <Layers className="w-6 h-6" />
          </div>
        </div>

        {/* Card 2: Costo Total Invertido */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 block">Costo Total Suministrado</span>
            <div className="text-xl sm:text-2xl font-black text-emerald-700 mt-1">{formatCOP(costoTotalEPP)}</div>
            <span className="text-[11px] text-emerald-600 font-medium">Tarifas hoja Epp´s</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Analítica Progresiva por Pestañas (De lo General a lo Específico) */}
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

          <span className="text-[11px] font-medium text-slate-500">
            {activeChartTab === 'sedes_line'
              ? 'Vista general comparativa'
              : activeChartTab === 'tipo_entrega'
              ? 'Distribución por categoría'
              : 'Desglose específico de costos'}
          </span>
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
            deliveries={sedeAndSearchFilteredDeliveries}
            tiposCatalog={tiposEntregaOptions}
            selectedTipo={selectedTipo}
            onSelectTipo={setSelectedTipo}
            scopeLabel={user?.role === 'admin' && selectedSede === 'TODAS' ? 'Todas las sedes' : `Sede ${selectedSede}`}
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
            onFilterBySearch={(query) => setSearchQuery(query)}
            onBackToGeneral={() => setActiveChartTab('sedes_line')}
          />
        )}
      </div>

      {/* Filters and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search Input */}
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Buscar por trabajador, cédula, labor, área o EPP..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
            />
          </div>

          {/* Sede Selector */}
          <div className="md:col-span-3">
            {user?.role === 'admin' ? (
              <select
                value={selectedSede}
                onChange={(e) => switchSite(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
              >
                <option value="TODAS">🏢 Todas las Sedes (Admin General)</option>
                {sedes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id}
                  </option>
                ))}
              </select>
            ) : (
              <div className="flex items-center gap-2 px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold">
                <Building2 className="w-4 h-4 text-[#0A2958]" />
                <span>Sede: {user?.siteId} (Fijada)</span>
              </div>
            )}
          </div>

          {/* Tipo Entrega Selector */}
          <div className="md:col-span-3">
            <select
              value={selectedTipo}
              onChange={(e) => setSelectedTipo(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
            >
              <option value="TODOS">Todos los Tipos</option>
              {tiposEntregaOptions.map((tipo) => (
                <option key={tipo} value={tipo}>
                  {tipo}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Applied filters tags */}
        <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
          <div>
            Mostrando <span className="font-bold text-slate-800">{filteredDeliveries.length}</span> registros en la hoja <span className="font-semibold text-[#0A2958]">Entrega Epp´s MG</span>
            {selectedSede !== 'TODAS' && ` (Sede ${selectedSede})`}
          </div>
          {(searchQuery || selectedTipo !== 'TODOS' || (user?.role === 'admin' && selectedSede !== 'TODAS')) && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedTipo('TODOS');
                if (user?.role === 'admin') switchSite('TODAS');
              }}
              className="text-[#E60000] hover:underline text-[11px] font-semibold cursor-pointer"
            >
              Limpiar todos los filtros
            </button>
          )}
        </div>
      </div>

      {/* Main Table: Conforming to the 19 Fields */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {filteredDeliveries.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-4 text-slate-400">
              <Shield className="w-8 h-8" />
            </div>
            <h3 className="text-base font-bold text-slate-800">No se encontraron registros en Entrega Epp´s MG</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              No hay registros que coincidan con los filtros seleccionados. Puede registrar uno haciendo clic en "Nueva Entrega Epp´s MG".
            </p>
            <button
              onClick={handleCreateNew}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-[#0A2958] text-white rounded-xl text-xs font-semibold hover:bg-[#123e80] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Diligenciar Primer Formulario</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto overflow-y-auto max-h-[60vh]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0A2958] text-white uppercase text-[10px] font-bold tracking-wider sticky top-0 z-10">
                <tr>
                  <th className="px-3.5 py-3">Fecha</th>
                  <th className="px-3 py-3">Sede</th>
                  <th className="px-3.5 py-3">Trabajador (Cédula & Nombre)</th>
                  <th className="px-3 py-3">Labor / Area</th>
                  <th className="px-3.5 py-3">Elemento (Código Epp & Epp)</th>
                  <th className="px-3 py-3">Tipo Entrega</th>
                  <th className="px-3 py-3 text-right">Costo (Epp´s)</th>
                  <th className="px-3 py-3 text-center">Estado</th>
                  <th className="px-3 py-3 text-center">Foto / Firmas</th>
                  <th className="px-3.5 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredDeliveries.map((delivery) => (
                  <tr key={delivery.id || delivery.Id_Epp} className="hover:bg-slate-50 transition-colors">
                    {/* Fecha (Año, Mes) */}
                    <td className="px-3.5 py-3 whitespace-nowrap">
                      <div className="font-bold text-[#0A2958]">{delivery.Fecha}</div>
                      <div className="text-[11px] text-slate-500">
                        {delivery.Mes} {delivery.Año}
                      </div>
                    </td>

                    {/* 5. Sede */}
                    <td className="px-3 py-3">
                      <span className="inline-block px-2.5 py-1 bg-slate-100 text-slate-800 font-bold rounded-lg text-[11px] border border-slate-200">
                        {delivery.Sede}
                      </span>
                    </td>

                    {/* 6. Cédula & 7. Nombre */}
                    <td className="px-3.5 py-3">
                      <div className="font-bold text-slate-900">{delivery.Nombre}</div>
                      <div className="text-[11px] text-slate-500 font-mono">C.C. {delivery.Cédula}</div>
                    </td>

                    {/* 8. Labor & 9. Area & 10. Supervisor */}
                    <td className="px-3 py-3">
                      <div className="text-slate-800 font-medium">{delivery.Labor}</div>
                      <div className="text-[11px] text-slate-500">{delivery.Area}</div>
                      <div className="text-[10px] text-slate-400 italic">Sup: {delivery.Supervisor}</div>
                    </td>

                    {/* 11. Código Epp & 12. Epp */}
                    <td className="px-3.5 py-3 max-w-xs">
                      <span className="inline-block font-mono text-[10px] font-bold text-[#0A2958] bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 mb-0.5">
                        {delivery.Código_Epp}
                      </span>
                      <div className="font-medium text-slate-900 truncate" title={delivery.Epp}>
                        {delivery.Epp}
                      </div>
                    </td>

                    {/* 13. Tipo_Entrega */}
                    <td className="px-3 py-3">
                      <span className="text-[11px] text-slate-700 font-medium">
                        {delivery.Tipo_Entrega}
                      </span>
                    </td>

                    {/* 14. Costo */}
                    <td className="px-3 py-3 text-right">
                      <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {formatCOP(delivery.Costo)}
                      </span>
                    </td>

                    {/* 15. Estado */}
                    <td className="px-3 py-3 text-center">
                      {delivery.Estado === 'Entregado y Firmado' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          Firmado
                        </span>
                      ) : delivery.Estado === 'Pendiente de Firma' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                          <Clock className="w-3 h-3 text-amber-600" />
                          Pendiente
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                          Borrador
                        </span>
                      )}
                    </td>

                    {/* 16. Foto_Entrega & 17, 19. Firmas */}
                    <td className="px-3 py-3 text-center">
                      <div className="flex items-center justify-center gap-2">
                        {delivery.Foto_Entrega ? (
                          <button
                            onClick={() => setPreviewPhoto(delivery.Foto_Entrega || null)}
                            className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
                            title="Ver Foto_Entrega"
                          >
                            <Camera className="w-4 h-4 text-blue-600" />
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-300">-</span>
                        )}

                        <span
                          className={`inline-flex p-1 rounded text-[10px] ${
                            delivery.Firma_Trabajador && delivery.Firma_SST
                              ? 'bg-emerald-50 text-emerald-700 font-bold'
                              : 'bg-slate-50 text-slate-400'
                          }`}
                          title={`Firma Trabajador: ${delivery.Firma_Trabajador ? 'Si' : 'No'} | Firma SST: ${delivery.Firma_SST ? 'Si' : 'No'}`}
                        >
                          <PenTool className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </td>

                    {/* Acciones */}
                    <td className="px-3.5 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleExportPDF(delivery)}
                          className="p-1.5 text-blue-600 hover:text-white hover:bg-[#0A2958] rounded-lg transition-colors cursor-pointer"
                          title="Descargar Acta Oficial en PDF (Formato Res. 2400)"
                        >
                          <FileDown className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setInspectDelivery(delivery)}
                          className="p-1.5 text-slate-600 hover:text-[#0A2958] hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                          title="Ver los 19 campos completos"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleEdit(delivery)}
                          className="p-1.5 text-slate-600 hover:text-[#0A2958] hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                          title="Editar registro"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(delivery)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          title="Eliminar registro"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detail Inspection Modal (Shows all 19 Fields clearly) */}
      {inspectDelivery && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-[#0A2958] text-white p-5 flex items-center justify-between border-b-2 border-[#E60000]">
              <div>
                <span className="text-xs uppercase font-mono text-emerald-300 font-bold">
                  Hoja: Entrega Epp´s MG
                </span>
                <h3 className="text-lg font-bold text-white mt-0.5">
                  Detalle Oficial del Registro
                </h3>
              </div>
              <button
                onClick={() => setInspectDelivery(null)}
                className="text-white/80 hover:text-white p-1 rounded-lg hover:bg-white/10"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
              {/* Grid with detail fields */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500 text-[10px] uppercase font-bold block">2, 3, 4. Fecha / Periodo:</span>
                  <span className="font-semibold text-slate-900">
                    {inspectDelivery.Fecha} (Año: {inspectDelivery.Año} | Mes: {inspectDelivery.Mes})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 text-[10px] uppercase font-bold block">5. Sede:</span>
                  <span className="font-bold text-[#0A2958]">{inspectDelivery.Sede}</span>
                </div>
                <div>
                  <span className="text-slate-500 text-[10px] uppercase font-bold block">6, 7. Trabajador Receptor:</span>
                  <span className="font-bold text-slate-900">{inspectDelivery.Nombre}</span>
                  <span className="text-slate-500 block font-mono text-[11px]">C.C. {inspectDelivery.Cédula}</span>
                </div>
                <div>
                  <span className="text-slate-500 text-[10px] uppercase font-bold block">8, 9. Labor y Area:</span>
                  <span className="font-semibold text-slate-800">{inspectDelivery.Labor}</span>
                  <span className="text-slate-500 block text-[11px]">{inspectDelivery.Area}</span>
                </div>
                <div>
                  <span className="text-slate-500 text-[10px] uppercase font-bold block">10. Supervisor:</span>
                  <span className="font-semibold text-slate-800">{inspectDelivery.Supervisor}</span>
                </div>
                <div>
                  <span className="text-slate-500 text-[10px] uppercase font-bold block">11, 12. Código Epp & Epp:</span>
                  <span className="font-mono font-bold text-[#0A2958] block">{inspectDelivery.Código_Epp}</span>
                  <span className="font-medium text-slate-800">{inspectDelivery.Epp}</span>
                </div>
                <div>
                  <span className="text-slate-500 text-[10px] uppercase font-bold block">13. Tipo_Entrega:</span>
                  <span className="font-semibold text-slate-800">{inspectDelivery.Tipo_Entrega}</span>
                </div>
                <div>
                  <span className="text-slate-500 text-[10px] uppercase font-bold block">14. Costo (Hoja Epp´s):</span>
                  <span className="font-mono font-bold text-emerald-700 text-sm">
                    {formatCOP(inspectDelivery.Costo)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 text-[10px] uppercase font-bold block">15. Estado:</span>
                  <span className="inline-block px-2.5 py-0.5 rounded-full font-bold text-[10px] bg-emerald-100 text-emerald-800">
                    {inspectDelivery.Estado}
                  </span>
                </div>
                <div className="md:col-span-2">
                  <span className="text-slate-500 text-[10px] uppercase font-bold block">18. Responsable SST:</span>
                  <span className="font-semibold text-slate-800">{inspectDelivery.Responsable_SST}</span>
                </div>
              </div>

              {/* 16. Foto_Entrega & Digital Signatures (17, 19) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Foto_Entrega */}
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col items-center justify-center text-center">
                  <span className="text-[10px] font-bold text-slate-500 uppercase mb-2">16. Foto_Entrega</span>
                  {inspectDelivery.Foto_Entrega ? (
                    <img
                      src={inspectDelivery.Foto_Entrega}
                      alt="Foto Entrega"
                      className="w-full h-24 object-cover rounded-lg cursor-pointer hover:opacity-90"
                      onClick={() => setPreviewPhoto(inspectDelivery.Foto_Entrega || null)}
                    />
                  ) : (
                    <span className="text-slate-400 text-[11px] italic">Sin foto adjunta</span>
                  )}
                </div>

                {/* 17. Firma_Trabajador */}
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col items-center justify-center text-center">
                  <span className="text-[10px] font-bold text-slate-500 uppercase mb-2">17. Firma_Trabajador</span>
                  {inspectDelivery.Firma_Trabajador ? (
                    <img
                      src={inspectDelivery.Firma_Trabajador}
                      alt="Firma Trabajador"
                      className="w-full h-24 object-contain bg-white rounded-lg p-1 border border-slate-200"
                    />
                  ) : (
                    <span className="text-amber-600 text-[11px] font-medium">Pendiente de firma</span>
                  )}
                </div>

                {/* 19. Firma SST */}
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col items-center justify-center text-center">
                  <span className="text-[10px] font-bold text-slate-500 uppercase mb-2">19. Firma SST</span>
                  {inspectDelivery.Firma_SST ? (
                    <img
                      src={inspectDelivery.Firma_SST}
                      alt="Firma SST"
                      className="w-full h-24 object-contain bg-white rounded-lg p-1 border border-slate-200"
                    />
                  ) : (
                    <span className="text-amber-600 text-[11px] font-medium">Pendiente de firma</span>
                  )}
                </div>
              </div>

              {inspectDelivery.observaciones && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Observaciones:</span>
                  <p className="text-slate-700 italic">{inspectDelivery.observaciones}</p>
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <button
                onClick={() => setInspectDelivery(null)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cerrar
              </button>
              <button
                onClick={() => handleExportPDF(inspectDelivery)}
                className="flex items-center gap-2 px-4 py-2 bg-[#0A2958] hover:bg-[#123e80] text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
              >
                <FileDown className="w-4 h-4" />
                <span>Descargar Acta PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Photo Preview Modal */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          onClick={() => setPreviewPhoto(null)}
        >
          <div className="relative max-w-2xl max-h-[90vh] bg-white rounded-2xl overflow-hidden p-2">
            <img
              src={previewPhoto}
              alt="Evidencia Foto Entrega"
              className="max-h-[80vh] w-auto object-contain rounded-xl"
            />
            <div className="p-2 text-center text-xs font-bold text-[#0A2958]">
              Foto_Entrega - Evidencia de Cumplimiento SG-SST
            </div>
          </div>
        </div>
      )}

      {/* Form Modal */}
      <EPPDeliveryFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSave}
        editingDelivery={editingDelivery}
      />

      {/* Apps Script Connection Modal (Admin only) */}
      {user?.role === 'admin' && (
        <AppsScriptConnectionModal
          isOpen={isScriptModalOpen}
          onClose={() => setIsScriptModalOpen(false)}
          onConnected={(msg) => {
            setIsAppsScriptConnected(true);
            loadDeliveries();
            showNotification('success', msg);
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-red-50 border-b border-red-100 p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-red-900">Confirmar Eliminación</h3>
                <p className="text-[11px] text-red-700">Esta acción eliminará el registro seleccionado.</p>
              </div>
            </div>
            <div className="p-5 text-xs text-slate-700 space-y-2">
              <p>
                ¿Está seguro de eliminar el registro de{' '}
                <span className="font-bold text-slate-900">{deleteTarget.Nombre}</span> ({deleteTarget.Fecha})?
              </p>
              {isAppsScriptConnected && (
                <p className="text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                  También se eliminará la fila correspondiente en la hoja <strong>Entrega Epp´s</strong> de Google Drive.
                </p>
              )}
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl bg-[#E60000] hover:bg-red-700 text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
              >
                {isDeleting ? 'Eliminando...' : 'Sí, Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
