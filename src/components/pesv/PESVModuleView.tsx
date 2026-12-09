import React, { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Car,
  Users,
  FileWarning,
  FolderOpen,
  Search,
  MapPin,
  LayoutDashboard,
  Plus,
  CheckCircle2,
  AlertTriangle,
  QrCode,
  FileDown,
  Edit2,
  Trash2,
  Power,
  Printer,
  Download,
  ExternalLink,
  RefreshCw,
  Building2,
  FileSpreadsheet,
  Link2,
  Copy,
  Check,
  Cloud,
} from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { useAuth } from '../../context/AuthContext';
import {
  auth,
  ensureFirebaseUserDoc,
  isFirebaseConfigured,
  signInToFirebaseWithGoogle,
} from '../../config/firebase';
import { googleDriveService } from '../../services/googleDriveService';
import { pesvDriveService } from '../../services/pesvDriveService';
import { storageService } from '../../services/storageService';
import { PersonnelWorker } from '../../types';
import { PesvDriveConnectionModal } from './PesvDriveConnectionModal';
import {
  PESV_CHECKS,
  PESV_DEFAULT_AREAS,
  PESV_DOC_TYPES,
  PESV_SEDES,
  PESV_VEHICLE_TYPES,
  PesvArea,
  PesvDocument,
  PesvSede,
  PesvTicket,
  PesvVehicle,
  PesvWorker,
  buildGeneralTicketQrUrl,
  buildVehicleQrUrl,
  daysUntilPesvDate,
  downloadPesvTicketPDF,
  formatPesvDate,
  getExpectedInternalPrefix,
  getPesvPublicBaseUrl,
  getPesvVehicleLabel,
  getStoredPesvPublicBaseUrl,
  isAiStudioDevHost,
  isMaestroVirtualWorker,
  isNoPlateVehicleType,
  mapSgsstSiteToPesv,
  pesvService,
  rebuildQrUrlWithBase,
  setStoredPesvPublicBaseUrl,
} from '../../services/pesvFirebaseService';

type PesvTab =
  | 'dashboard'
  | 'workers'
  | 'vehicles'
  | 'tickets'
  | 'documents'
  | 'lookup'
  | 'areas';

interface DocAlertItem {
  workerId?: string;
  docName: string;
  expiry: string;
  days: number;
  vehicle?: PesvVehicle;
}

export const PESVModuleView: React.FC = () => {
  const { user: sgsstUser, activeSiteId, switchSite, canEdit, canAdmin } = useAuth();

  const isAdmin = canAdmin();
  const canEditPesv = canEdit();

  // Strictly enforce SG-SST site rules:
  // - Admin can view all ('TODAS') or filter any sede (synced with Header activeSiteId)
  // - Non-admin is locked strictly to their logged-in SG-SST sede (e.g., MG-HA -> HA)
  const lockedUserPesvSede = useMemo(() => {
    if (isAdmin) return null;
    const mapped = mapSgsstSiteToPesv(sgsstUser?.siteId);
    return mapped === 'TODAS' ? 'HA' : mapped;
  }, [isAdmin, sgsstUser?.siteId]);

  const sedeFilter = useMemo(() => {
    if (!isAdmin && lockedUserPesvSede) return lockedUserPesvSede;
    return mapSgsstSiteToPesv(activeSiteId);
  }, [isAdmin, lockedUserPesvSede, activeSiteId]);

  const allowedSedes = useMemo<PesvSede[]>(() => {
    if (!isAdmin && lockedUserPesvSede) return [lockedUserPesvSede];
    const base = [...PESV_SEDES];
    if (sedeFilter !== 'TODAS' && !base.includes(sedeFilter)) {
      base.push(sedeFilter);
    }
    return base;
  }, [isAdmin, lockedUserPesvSede, sedeFilter]);

  const handleAdminSedeChange = (pesvSedeCode: string) => {
    if (!isAdmin) return;
    if (pesvSedeCode === 'TODAS') {
      switchSite('TODAS');
    } else if (pesvSedeCode === 'HA' || pesvSedeCode === 'SC' || pesvSedeCode === 'MG' || pesvSedeCode === 'JA' || pesvSedeCode === 'ER') {
      switchSite(`MG-${pesvSedeCode}`);
    } else {
      switchSite(pesvSedeCode);
    }
  };

  // Active sub-view — defaults directly to Resumen de Gestión Vial
  const [activeTab, setActiveTab] = useState<PesvTab>('dashboard');
  const [realtimeSynced, setRealtimeSynced] = useState(() => pesvService.isFirebaseAuthenticated());
  const [connectingFirebase, setConnectingFirebase] = useState(false);
  const [driveConnected, setDriveConnected] = useState(() => pesvDriveService.isConfigured());
  const [driveSyncError, setDriveSyncError] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [syncingDrive, setSyncingDrive] = useState(false);
  const [driveModalOpen, setDriveModalOpen] = useState(false);

  // Domain Data
  const [workers, setWorkers] = useState<PesvWorker[]>([]);
  const [vehicles, setVehicles] = useState<PesvVehicle[]>([]);
  const [tickets, setTickets] = useState<PesvTicket[]>([]);
  const [docs, setDocs] = useState<PesvDocument[]>([]);
  const [areasList, setAreasList] = useState<PesvArea[]>([]);

  // Notice banner
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showNotice = useCallback((type: 'success' | 'error', message: string) => {
    setNotice({ type, message });
    setTimeout(() => {
      setNotice((prev) => (prev?.message === message ? null : prev));
    }, 5500);
  }, []);

  const areaNames = useMemo(() => {
    const names = areasList.map((a) => a.nombre).filter(Boolean);
    return names.length > 0 ? names : PESV_DEFAULT_AREAS;
  }, [areasList]);

  const scopedFirestoreSede = useMemo(
    () => (!isAdmin && lockedUserPesvSede ? lockedUserPesvSede : null),
    [isAdmin, lockedUserPesvSede]
  );

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingData(true);
      try {
        const data = await pesvService.loadAllData(scopedFirestoreSede);
        setWorkers(data.workers);
        setVehicles(data.vehicles);
        setTickets(data.tickets);
        setDocs(data.docs);
        setAreasList(data.areas);
        setRealtimeSynced(Boolean(data.cloudConnected || pesvService.isFirebaseAuthenticated()));
        setDriveConnected(
          Boolean(data.driveConnected || (pesvDriveService.isConfigured() && !data.driveError))
        );
        setDriveSyncError(data.driveError || null);
      } catch (err: any) {
        if (!silent) {
          showNotice('error', err?.message || 'Error al cargar datos de PESV.');
        }
      } finally {
        if (!silent) setLoadingData(false);
      }
    },
    [showNotice, scopedFirestoreSede]
  );

  const handleConnectFirebaseCloud = async () => {
    setConnectingFirebase(true);
    try {
      const fbUser = await signInToFirebaseWithGoogle(sgsstUser?.role, sgsstUser?.siteId);
      setRealtimeSynced(Boolean(fbUser.emailVerified));
      await loadAll(false);
      showNotice('success', `Nube Firebase Firestore conectada (${fbUser.email || 'Google'}).`);
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        showNotice('error', err?.message || 'No fue posible conectar con Firebase.');
      }
    } finally {
      setConnectingFirebase(false);
    }
  };

  const handleSyncDriveClick = async () => {
    if (!pesvDriveService.canAutoSync()) {
      setDriveModalOpen(true);
      return;
    }
    setSyncingDrive(true);
    try {
      const [pesvRes] = await Promise.all([
        pesvDriveService.syncFromDrive(),
        googleDriveService.isConnectedAutomatically()
          ? googleDriveService.syncFromAppsScript().catch(() => null)
          : Promise.resolve(null),
      ]);
      if (pesvRes.success) {
        setDriveSyncError(null);
        await loadAll(true);
        showNotice('success', pesvRes.message);
      } else {
        setDriveConnected(false);
        setDriveSyncError(pesvRes.message);
        showNotice('error', pesvRes.message);
      }
    } finally {
      setSyncingDrive(false);
    }
  };

  // Load immediately & subscribe to automatic Drive, SG-SST catalog & Firebase Firestore updates
  useEffect(() => {
    loadAll();
    const onDriveCfg = () => {
      setDriveConnected(pesvDriveService.isConfigured());
      loadAll(true);
    };
    window.addEventListener('mg-sst-pesv-drive-updated', onDriveCfg);
    window.addEventListener('mg-sst-apps-script-updated', onDriveCfg);

    let lastStorageSync = 0;
    const onStorageUpdate = () => {
      const now = Date.now();
      if (now - lastStorageSync < 3000) return;
      lastStorageSync = now;
      loadAll(true);
    };
    window.addEventListener('mg-sst-data-change', onStorageUpdate);

    let lastFocusSync = 0;
    const onFocusSync = () => {
      const now = Date.now();
      if (now - lastFocusSync < 15000) return;
      lastFocusSync = now;
      loadAll(true);
    };
    window.addEventListener('focus', onFocusSync);

    const intervalId = window.setInterval(() => {
      if (pesvDriveService.canAutoSync()) {
        loadAll(true);
      }
    }, 45000);

    let unsubFirestore = () => {};
    let snapshotDebounce: number | null = null;
    const triggerSnapshotRefresh = () => {
      if (snapshotDebounce !== null) window.clearTimeout(snapshotDebounce);
      snapshotDebounce = window.setTimeout(() => {
        loadAll(true);
      }, 600);
    };

    const unsubAuth = auth
      ? onAuthStateChanged(auth, (fbUser) => {
          unsubFirestore();
          unsubFirestore = () => {};
          if (fbUser && fbUser.emailVerified) {
            setRealtimeSynced(true);
            ensureFirebaseUserDoc(fbUser, sgsstUser?.role, sgsstUser?.siteId).catch(() => {});
            unsubFirestore = pesvService.subscribeToUpdates(
              scopedFirestoreSede,
              triggerSnapshotRefresh
            );
          } else {
            setRealtimeSynced(false);
          }
        })
      : () => {};

    return () => {
      window.removeEventListener('mg-sst-pesv-drive-updated', onDriveCfg);
      window.removeEventListener('mg-sst-apps-script-updated', onDriveCfg);
      window.removeEventListener('mg-sst-data-change', onStorageUpdate);
      window.removeEventListener('focus', onFocusSync);
      window.clearInterval(intervalId);
      if (snapshotDebounce !== null) window.clearTimeout(snapshotDebounce);
      unsubFirestore();
      unsubAuth();
    };
  }, [loadAll, scopedFirestoreSede, sgsstUser?.role, sgsstUser?.siteId]);

  // Strict site filtering helper
  const sedeOk = useCallback(
    <T extends { sede: string }>(row: T) => {
      const rowSede = mapSgsstSiteToPesv(row.sede);
      if (!isAdmin && lockedUserPesvSede) {
        return rowSede === lockedUserPesvSede;
      }
      if (sedeFilter === 'TODAS') return true;
      return rowSede === sedeFilter;
    },
    [isAdmin, lockedUserPesvSede, sedeFilter]
  );

  const workerMap = useMemo(() => {
    const map = new Map<string, PesvWorker>();
    workers.forEach((w) => map.set(w.id, w));
    return map;
  }, [workers]);

  const vehicleMap = useMemo(() => {
    const map = new Map<string, PesvVehicle>();
    vehicles.forEach((v) => map.set(v.id, v));
    return map;
  }, [vehicles]);

  const getWorkerName = useCallback(
    (id?: string) => (id ? workerMap.get(id)?.nombre || 'Trabajador no encontrado' : 'Trabajador no encontrado'),
    [workerMap]
  );

  // Scoped datasets (strictly isolated by sede for non-admins)
  const filteredWorkers = useMemo(() => workers.filter(sedeOk), [workers, sedeOk]);
  const filteredVehicles = useMemo(() => vehicles.filter(sedeOk), [vehicles, sedeOk]);
  const filteredTickets = useMemo(() => tickets.filter(sedeOk), [tickets, sedeOk]);
  const filteredDocs = useMemo(() => docs.filter(sedeOk), [docs, sedeOk]);

  // Inventory rows: admin sees all 3 PESV sedes + TOTAL MG; non-admin sees strictly their own sede
  const inventorySedesToShow = useMemo<PesvSede[]>(() => {
    if (!isAdmin && lockedUserPesvSede) return [lockedUserPesvSede];
    return PESV_SEDES;
  }, [isAdmin, lockedUserPesvSede]);

  // Dashboard computed KPIs & alerts
  const dashboardMetrics = useMemo(() => {
    const docAlerts: DocAlertItem[] = [];
    const seen = new Set<string>();

    const addDocAlert = (
      workerId: string | undefined,
      docName: string,
      expiry: string | null | undefined,
      vehicle?: PesvVehicle
    ) => {
      const days = daysUntilPesvDate(expiry);
      if (days === null || days > 30 || !expiry) return;
      const key = [workerId || '', docName.toLowerCase(), expiry.slice(0, 10)].join('|');
      if (seen.has(key)) return;
      seen.add(key);
      docAlerts.push({ workerId, docName, expiry, days, vehicle });
    };

    filteredVehicles.forEach((v) => {
      addDocAlert(v.trabajador_id, 'SOAT', v.soat_vencimiento, v);
      addDocAlert(v.trabajador_id, 'Tecnomecánica', v.tecnomecanica_vencimiento, v);
      addDocAlert(v.trabajador_id, 'Licencia de conducción', v.licencia_vencimiento, v);
    });

    filteredDocs.forEach((d) => {
      const v = vehicleMap.get(d.vehiculo_id);
      addDocAlert(v?.trabajador_id, d.nombre_documento, d.fecha_vencimiento, v);
    });

    docAlerts.sort((a, b) => a.days - b.days);

    const expiredAlerts = docAlerts.filter((a) => a.days < 0);
    const nearAlerts = docAlerts.filter((a) => a.days >= 0);

    const validDocsCount =
      filteredDocs.filter((x) => {
        const d = daysUntilPesvDate(x.fecha_vencimiento);
        return d !== null && d >= 0;
      }).length +
      filteredVehicles.filter((x) =>
        [x.soat_vencimiento, x.tecnomecanica_vencimiento, x.licencia_vencimiento].some((f) => {
          const d = daysUntilPesvDate(f);
          return d !== null && d >= 0;
        })
      ).length;

    const ticketCounts: Record<string, number> = {};
    filteredTickets.forEach((t) => {
      ticketCounts[t.trabajador_id] = (ticketCounts[t.trabajador_id] || 0) + 1;
    });

    const repeatPeople = Object.entries(ticketCounts)
      .filter(([, count]) => count > 3)
      .map(([id, count]) => {
        const sedesSet = Array.from(
          new Set(
            filteredTickets
              .filter((x) => x.trabajador_id === id)
              .map((x) => x.sede)
              .filter(Boolean)
          )
        );
        return {
          id,
          count,
          name: getWorkerName(id),
          sede: sedesSet.join(', '),
        };
      })
      .sort((a, b) => b.count - a.count);

    return {
      docAlerts,
      expiredAlerts,
      nearAlerts,
      validDocsCount,
      repeatPeople,
    };
  }, [filteredVehicles, filteredDocs, filteredTickets, vehicleMap, getWorkerName]);

  // Sub-view filters
  const [workerSearch, setWorkerSearch] = useState('');
  const [workerStatusFilter, setWorkerStatusFilter] = useState('Todos');
  const [workerDisplayLimit, setWorkerDisplayLimit] = useState(100);
  const [lookupSearch, setLookupSearch] = useState('');

  useEffect(() => {
    setWorkerDisplayLimit(100);
  }, [workerSearch, workerStatusFilter, sedeFilter]);

  // Modals state
  const [workerModal, setWorkerModal] = useState<{ open: boolean; editing: PesvWorker | null }>({
    open: false,
    editing: null,
  });
  const [vehicleModal, setVehicleModal] = useState<{ open: boolean; editing: PesvVehicle | null }>({
    open: false,
    editing: null,
  });
  const [ticketModalOpen, setTicketModalOpen] = useState(false);
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [areaModal, setAreaModal] = useState<{ open: boolean; editing: PesvArea | null }>({
    open: false,
    editing: null,
  });
  const [detailVehicle, setDetailVehicle] = useState<PesvVehicle | null>(null);
  const [qrModal, setQrModal] = useState<{
    title: string;
    subtitle: string;
    description: string;
    dataUrl: string;
    url: string;
  } | null>(null);
  const [qrBaseUrlInput, setQrBaseUrlInput] = useState('');
  const [qrBaseUrlError, setQrBaseUrlError] = useState<string | null>(null);
  const [qrUrlCopied, setQrUrlCopied] = useState(false);
  const [docViewer, setDocViewer] = useState<{
    title: string;
    url: string;
    isImage: boolean;
  } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const openQrModal = async (title: string, subtitle: string, description: string, url: string) => {
    try {
      const dataUrl = await QRCode.toDataURL(url, { width: 240, margin: 2 });
      setQrBaseUrlInput(getStoredPesvPublicBaseUrl() || getPesvPublicBaseUrl());
      setQrBaseUrlError(null);
      setQrUrlCopied(false);
      setQrModal({ title, subtitle, description, dataUrl, url });
    } catch {
      showNotice('error', 'No fue posible generar la imagen QR.');
    }
  };

  const handleApplyQrBaseUrl = async () => {
    if (!qrModal) return;
    try {
      setQrBaseUrlError(null);
      const savedBase = setStoredPesvPublicBaseUrl(qrBaseUrlInput);
      const effectiveBase = savedBase || getPesvPublicBaseUrl();
      const updatedUrl = rebuildQrUrlWithBase(qrModal.url, effectiveBase);
      const dataUrl = await QRCode.toDataURL(updatedUrl, { width: 240, margin: 2 });
      setQrBaseUrlInput(effectiveBase);
      setQrModal((prev) => (prev ? { ...prev, url: updatedUrl, dataUrl } : prev));
      showNotice(
        'success',
        savedBase
          ? 'URL pública guardada. Todos los códigos QR usarán ahora este enlace.'
          : 'Se restableció la URL automática para los códigos QR.'
      );
    } catch (err: any) {
      setQrBaseUrlError(err?.message || 'URL inválida.');
    }
  };

  const handleResetQrBaseUrl = async () => {
    if (!qrModal) return;
    setQrBaseUrlError(null);
    setStoredPesvPublicBaseUrl('');
    const fallbackBase = getPesvPublicBaseUrl();
    const updatedUrl = rebuildQrUrlWithBase(qrModal.url, fallbackBase);
    const dataUrl = await QRCode.toDataURL(updatedUrl, { width: 240, margin: 2 });
    setQrBaseUrlInput(fallbackBase);
    setQrModal((prev) => (prev ? { ...prev, url: updatedUrl, dataUrl } : prev));
  };

  const handleCopyQrUrl = async () => {
    if (!qrModal) return;
    try {
      await navigator.clipboard.writeText(qrModal.url);
      setQrUrlCopied(true);
      window.setTimeout(() => setQrUrlCopied(false), 2500);
    } catch {
      showNotice('error', 'No se pudo copiar el enlace al portapapeles.');
    }
  };

  const navItems: Array<{
    id: PesvTab;
    label: string;
    icon: React.ReactNode;
    adminOnly?: boolean;
  }> = [
    { id: 'dashboard', label: 'Resumen de Gestión Vial', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
    { id: 'workers', label: 'Trabajadores', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'vehicles', label: 'Vehículos', icon: <Car className="w-3.5 h-3.5" /> },
    { id: 'tickets', label: 'Comparendos educativos', icon: <FileWarning className="w-3.5 h-3.5" /> },
    { id: 'documents', label: 'Documentos y alertas', icon: <FolderOpen className="w-3.5 h-3.5" /> },
    { id: 'lookup', label: 'Consulta de vehículos', icon: <Search className="w-3.5 h-3.5" /> },
    { id: 'areas', label: 'Administrar áreas', icon: <MapPin className="w-3.5 h-3.5" />, adminOnly: true },
  ];

  return (
    <div className="space-y-5">
      {/* PESV Module Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0A2958] via-[#123970] to-[#0A2958] p-5 text-white shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-emerald-300 font-bold uppercase tracking-wider">
              <span>MG MOVILIDAD SEGURA · PESV</span>
              <span className="text-white/40">•</span>
              <span className="inline-flex items-center gap-1.5 text-slate-200 font-semibold normal-case">
                <span
                  className={`w-2 h-2 rounded-full ${
                    driveConnected || realtimeSynced ? 'bg-emerald-400' : 'bg-sky-400'
                  }`}
                />
                {driveConnected || realtimeSynced ? 'Sincronización automática activa' : 'Integrado con SG-SST'}
              </span>
            </div>
            <h1 className="text-xl font-black text-white mt-1">
              Resumen de Gestión Vial
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Sede Control: Admin can switch, non-admin is locked strictly to SG-SST site */}
            {isAdmin ? (
              <div className="inline-flex items-center gap-2 rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-xs">
                <Building2 className="w-4 h-4 text-emerald-300" />
                <select
                  aria-label="Sede PESV"
                  value={sedeFilter}
                  onChange={(e) => handleAdminSedeChange(e.target.value)}
                  className="bg-transparent text-white font-bold focus:outline-none cursor-pointer"
                >
                  <option value="TODAS" className="text-slate-900">
                    Todas (HA · SC · MG)
                  </option>
                  {PESV_SEDES.map((s) => (
                    <option key={s} value={s} className="text-slate-900">
                      MG-{s} ({s})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-xs font-bold text-white">
                <Building2 className="w-4 h-4 text-amber-300" />
                <span>
                  {sgsstUser?.siteId} ({sedeFilter}) · Sede Fija
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={handleSyncDriveClick}
              disabled={syncingDrive || loadingData}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 px-3 py-2 text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-60"
              title="Sincronizar con archivo PESV en Google Drive"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingDrive || loadingData ? 'animate-spin' : ''}`} />
              <span>{syncingDrive ? 'Sincronizando...' : 'Sincronizar Drive'}</span>
            </button>

            <button
              type="button"
              onClick={() => setDriveModalOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors cursor-pointer border ${
                driveConnected
                  ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-300/40 text-emerald-100'
                  : 'bg-amber-500 hover:bg-amber-600 border-amber-400 text-white'
              }`}
              title="Conectar archivo en blanco de Drive y generar base PESV"
            >
              {driveConnected ? (
                <Link2 className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5" />
              )}
              <span>{driveConnected ? 'Drive Conectado' : 'Configurar Drive'}</span>
            </button>

            {isFirebaseConfigured && (
              <button
                type="button"
                onClick={handleConnectFirebaseCloud}
                disabled={connectingFirebase}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors cursor-pointer border ${
                  realtimeSynced
                    ? 'bg-sky-500/25 hover:bg-sky-500/35 border-sky-300/40 text-sky-100'
                    : 'bg-white/10 hover:bg-white/20 border-white/25 text-white'
                }`}
                title={
                  realtimeSynced
                    ? 'Conectado a Firebase Firestore en tiempo real'
                    : 'Conectar con cuenta Google para sincronizar en Firebase Firestore'
                }
              >
                <Cloud className={`w-3.5 h-3.5 ${realtimeSynced ? 'text-sky-300' : 'text-amber-300'}`} />
                <span>
                  {connectingFirebase
                    ? 'Conectando...'
                    : realtimeSynced
                    ? 'Firebase Activo'
                    : 'Conectar Firebase'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                pesvDriveService.downloadPesvBaseExcel({
                  workers,
                  vehicles,
                  tickets,
                  docs,
                  areas: areasList,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-3 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
              title="Descargar archivo Excel base (.xlsx) con las 6 hojas de PESV"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Base Excel</span>
            </button>
          </div>
        </div>

        {/* PESV Internal Navigation Bar */}
        <div className="mt-4 pt-3 border-t border-white/15 flex flex-wrap gap-1.5">
          {navItems
            .filter((item) => !item.adminOnly || isAdmin)
            .map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                  activeTab === item.id
                    ? 'bg-[#E60000] text-white shadow-sm'
                    : 'bg-white/10 text-slate-200 hover:bg-white/20 hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
        </div>
      </div>

      {/* Drive Sync Diagnostic Banner */}
      {driveSyncError && (
        <div className="p-3.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Sincronización PESV pendiente: </span>
              <span>{driveSyncError}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDriveModalOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-[#0A2958] hover:bg-[#123e80] text-white text-[11px] font-bold shrink-0 cursor-pointer self-start sm:self-auto"
          >
            Configurar Drive / Ver Variables Vercel
          </button>
        </div>
      )}

      {/* Notice Toast */}
      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{notice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] font-bold underline cursor-pointer"
          >
            Ocultar
          </button>
        </div>
      )}

      {/* ==================== 1. RESUMEN DE GESTIÓN VIAL ==================== */}
      {activeTab === 'dashboard' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div>
              <h2 className="text-base font-black text-[#0A2958]">
                Resumen de Gestión Vial
              </h2>
              <p className="text-xs text-slate-500">
                Alertas e indicadores de movilidad segura de{' '}
                {isAdmin && sedeFilter === 'TODAS' ? 'todas las sedes' : `sede ${sedeFilter}`}.
              </p>
            </div>
            <span className="inline-flex items-center px-3 py-1 rounded-lg bg-blue-50 border border-blue-200 text-xs font-bold text-[#0A2958] self-start sm:self-auto">
              Sede: {sedeFilter}
            </span>
          </div>

          {/* 8 Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">Trabajadores</div>
              <div className="text-2xl font-black text-[#0A2958] mt-1 tabular-nums">
                {filteredWorkers.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Registros activos e inactivos
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">Vehículos</div>
              <div className="text-2xl font-black text-[#0A2958] mt-1 tabular-nums">
                {filteredVehicles.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Caracterizados</div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">Comparendos educativos</div>
              <div className="text-2xl font-black text-[#0A2958] mt-1 tabular-nums">
                {filteredTickets.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Historial registrado</div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">
                Personas con más de 3 comparendos
              </div>
              <div className="text-2xl font-black text-[#E60000] mt-1 tabular-nums">
                {dashboardMetrics.repeatPeople.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">4 o más comparendos</div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">Documentos vigentes</div>
              <div className="text-2xl font-black text-emerald-700 mt-1 tabular-nums">
                {dashboardMetrics.validDocsCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Según fechas registradas
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">Próximos a vencer</div>
              <div className="text-2xl font-black text-amber-600 mt-1 tabular-nums">
                {dashboardMetrics.nearAlerts.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">En los próximos 30 días</div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">Documentos vencidos</div>
              <div className="text-2xl font-black text-[#E60000] mt-1 tabular-nums">
                {dashboardMetrics.expiredAlerts.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Requieren actualización
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">Sedes</div>
              <div className="text-2xl font-black text-[#0A2958] mt-1 tabular-nums">
                {isAdmin && sedeFilter === 'TODAS' ? 3 : 1}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {isAdmin && sedeFilter === 'TODAS' ? 'HA · SC · MG' : `Sede ${sedeFilter}`}
              </div>
            </div>
          </div>

          {/* Inventario de movilidad por sede */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <h3 className="text-sm font-black text-[#0A2958]">
              Inventario de movilidad por sede
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0A2958] text-white uppercase text-[10px] font-bold tracking-wider">
                  <tr>
                    <th className="px-3.5 py-2.5">Sede</th>
                    {PESV_VEHICLE_TYPES.map((t) => (
                      <th key={t} className="px-3.5 py-2.5 text-center">
                        {t}
                      </th>
                    ))}
                    <th className="px-3.5 py-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {inventorySedesToShow.map((site) => {
                    const siteVehicles = vehicles.filter(
                      (v) => mapSgsstSiteToPesv(v.sede) === site
                    );
                    return (
                      <tr key={site} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2.5 font-bold text-[#0A2958]">{site}</td>
                        {PESV_VEHICLE_TYPES.map((type) => (
                          <td key={type} className="px-3.5 py-2.5 text-center text-slate-700">
                            {siteVehicles.filter((v) => v.tipo === type).length}
                          </td>
                        ))}
                        <td className="px-3.5 py-2.5 text-right font-bold text-slate-900">
                          {siteVehicles.length}
                        </td>
                      </tr>
                    );
                  })}
                  {isAdmin && (
                    <tr className="bg-slate-50 font-black text-[#0A2958]">
                      <td className="px-3.5 py-2.5">TOTAL MG</td>
                      {PESV_VEHICLE_TYPES.map((type) => (
                        <td key={type} className="px-3.5 py-2.5 text-center">
                          {vehicles.filter((v) => v.tipo === type).length}
                        </td>
                      ))}
                      <td className="px-3.5 py-2.5 text-right">{vehicles.length}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-slate-500">
              {isAdmin
                ? 'Como Administrador puedes consultar el consolidado de todas las sedes.'
                : `Mostrando exclusivamente los vehículos de tu sede asignada (${sedeFilter}).`}
            </p>
          </div>

          {/* Two columns: Vehículos por categoría + Alertas de vencimiento */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <h3 className="text-sm font-black text-[#0A2958]">
                Vehículos por categoría · sede seleccionada
              </h3>
              {filteredVehicles.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  Sin vehículos registrados
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {PESV_VEHICLE_TYPES.map((type) => {
                    const count = filteredVehicles.filter((v) => v.tipo === type).length;
                    return (
                      <div
                        key={type}
                        className="py-2.5 flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold text-slate-700">{type}</span>
                        <span className="font-black text-[#0A2958] tabular-nums">{count}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <h3 className="text-sm font-black text-[#0A2958]">
                Alertas de vencimiento · personas identificadas
              </h3>
              {dashboardMetrics.docAlerts.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  No hay documentos vencidos ni próximos a vencer.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto pr-1">
                  {dashboardMetrics.docAlerts.map((alert, idx) => (
                    <div key={`${alert.docName}-${alert.expiry}-${idx}`} className="py-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          {getWorkerName(alert.workerId)}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            alert.days < 0 || alert.days <= 5
                              ? 'bg-red-100 text-red-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {alert.days < 0
                            ? `Vencido hace ${Math.abs(alert.days)} día(s)`
                            : alert.days === 0
                            ? 'Vence hoy'
                            : `${alert.days} día(s)`}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {alert.docName} · {getPesvVehicleLabel(alert.vehicle)} · Vence:{' '}
                        {formatPesvDate(alert.expiry)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Alertas de comparendos > 3 */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <h3 className="text-sm font-black text-[#0A2958]">
              Alertas de comparendos · más de 3 por persona
            </h3>
            {dashboardMetrics.repeatPeople.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-500">
                Ninguna persona supera los 3 comparendos.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {dashboardMetrics.repeatPeople.map((person) => (
                  <div
                    key={person.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900">{person.name}</span>
                      <span className="text-[11px] text-slate-500 ml-2">
                        Sede: {person.sede || 'Sin sede'}
                      </span>
                    </div>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 text-[11px] font-bold tabular-nums">
                      {person.count} comparendos
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== 2. TRABAJADORES ==================== */}
      {activeTab === 'workers' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-[#0A2958]">
                Caracterización de trabajadores
              </h2>
              <p className="text-xs text-slate-500">
                Cédula, Nombre y Sede sincronizados desde la hoja <strong>Maestro</strong> de{' '}
                <strong>App_SST MG</strong>. Busca por nombre o cédula para consultar o completar datos PESV.
              </p>
            </div>
            {canEditPesv && (
              <button
                type="button"
                onClick={() => setWorkerModal({ open: true, editing: null })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E60000] hover:bg-red-700 text-white text-xs font-bold shadow-sm cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar trabajador</span>
              </button>
            )}
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="search"
                value={workerSearch}
                onChange={(e) => setWorkerSearch(e.target.value)}
                placeholder="Escribe nombre o número de cédula..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
              />
            </div>
            <select
              value={workerStatusFilter}
              onChange={(e) => setWorkerStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
            >
              <option value="Todos">Todos</option>
              <option value="Activo">Activos</option>
              <option value="Inactivo">Inactivos</option>
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            {(() => {
              const q = workerSearch.trim().toLowerCase();
              const found = filteredWorkers.filter(
                (x) =>
                  (workerStatusFilter === 'Todos' || x.estado === workerStatusFilter) &&
                  [x.nombre, x.cedula, x.area, x.sede, x.tipo_usuario]
                    .join(' ')
                    .toLowerCase()
                    .includes(q)
              );
              const visibleRows = found.slice(0, workerDisplayLimit);
              return (
                <>
                  <div className="overflow-x-auto max-h-[60vh]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#0A2958] text-white uppercase text-[10px] font-bold tracking-wider sticky top-0 z-10">
                        <tr>
                          <th className="px-4 py-3">Nombre</th>
                          <th className="px-4 py-3">Cédula</th>
                          <th className="px-4 py-3">Área</th>
                          <th className="px-4 py-3">Sede</th>
                          <th className="px-4 py-3">Tipo</th>
                          <th className="px-4 py-3">Estado</th>
                          <th className="px-4 py-3 text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {found.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="p-8 text-center text-slate-500">
                              No se encontraron personas con esos criterios.
                            </td>
                          </tr>
                        ) : (
                          visibleRows.map((w) => {
                            const isFromMaestro = isMaestroVirtualWorker(w);
                            return (
                              <tr key={w.id} className="hover:bg-slate-50">
                                <td className="px-4 py-3 font-bold text-slate-900">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span>{w.nombre}</span>
                                    {isFromMaestro && (
                                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-bold uppercase tracking-wide">
                                        Maestro
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-4 py-3 font-mono text-slate-700">{w.cedula}</td>
                                <td className="px-4 py-3 text-slate-700">{w.area}</td>
                                <td className="px-4 py-3">
                                  <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0A2958] font-bold text-[11px]">
                                    {w.sede}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-slate-700">{w.tipo_usuario}</td>
                                <td className="px-4 py-3">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      w.estado === 'Activo'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-amber-100 text-amber-800'
                                    }`}
                                  >
                                    {w.estado}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                                  {canEditPesv ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => setWorkerModal({ open: true, editing: w })}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                                      >
                                        <Edit2 className="w-3 h-3" />
                                        <span>Editar</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const next = w.estado === 'Activo' ? 'Inactivo' : 'Activo';
                                          setConfirmDialog({
                                            title:
                                              next === 'Inactivo'
                                                ? 'Desactivar trabajador'
                                                : 'Activar trabajador',
                                            message: `${
                                              next === 'Inactivo' ? '¿Desactivar' : '¿Activar'
                                            } a ${w.nombre}? Su historial y vehículos se conservarán.`,
                                            confirmLabel:
                                              next === 'Inactivo' ? 'Desactivar' : 'Activar',
                                            onConfirm: async () => {
                                              await pesvService.toggleWorkerState(w, next);
                                              showNotice(
                                                'success',
                                                next === 'Inactivo'
                                                  ? 'Persona desactivada. Su historial se conserva.'
                                                  : 'Persona activada nuevamente.'
                                              );
                                              await loadAll();
                                            },
                                          });
                                        }}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                                      >
                                        <Power className="w-3 h-3" />
                                        <span>
                                          {w.estado === 'Activo' ? 'Desactivar' : 'Activar'}
                                        </span>
                                      </button>
                                      {!isFromMaestro && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const linkedVehicle = vehicles.some(
                                              (v) => v.trabajador_id === w.id
                                            );
                                            const linkedTicket = tickets.some(
                                              (t) => t.trabajador_id === w.id
                                            );
                                            if (linkedVehicle || linkedTicket) {
                                              showNotice(
                                                'error',
                                                'No se puede eliminar definitivamente: tiene vehículos o comparendos asociados. Desactívalo para conservar el historial.'
                                              );
                                              return;
                                            }
                                            setConfirmDialog({
                                              title: 'Eliminar trabajador',
                                              message: `¿Eliminar definitivamente a ${w.nombre}? Esta acción no se puede deshacer.`,
                                              confirmLabel: 'Eliminar',
                                              danger: true,
                                              onConfirm: async () => {
                                                await pesvService.deleteWorker(w.id);
                                                showNotice('success', 'Trabajador eliminado.');
                                                await loadAll();
                                              },
                                            });
                                          }}
                                          className="inline-flex items-center px-2 py-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                                          title="Eliminar trabajador"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                  <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                    <span>
                      Mostrando <strong>{visibleRows.length}</strong> de{' '}
                      <strong>{found.length}</strong> trabajador(es)
                    </span>
                    {found.length > visibleRows.length && (
                      <button
                        type="button"
                        onClick={() => setWorkerDisplayLimit((prev) => prev + 100)}
                        className="px-3 py-1 rounded-lg bg-[#0A2958] hover:bg-[#123e80] text-white font-bold cursor-pointer"
                      >
                        Mostrar 100 más ({found.length - visibleRows.length} restantes)
                      </button>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* ==================== 3. VEHÍCULOS ==================== */}
      {activeTab === 'vehicles' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-[#0A2958]">
                Caracterización de vehículos
              </h2>
              <p className="text-xs text-slate-500">
                Cada vehículo queda asociado a una sola sede.
              </p>
            </div>
            {canEditPesv && (
              <button
                type="button"
                onClick={() => setVehicleModal({ open: true, editing: null })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E60000] hover:bg-red-700 text-white text-xs font-bold shadow-sm cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar vehículo</span>
              </button>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto max-h-[60vh]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0A2958] text-white uppercase text-[10px] font-bold tracking-wider sticky top-0 z-10">
                  <tr>
                    <th className="px-4 py-3">Identificación</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3">Responsable</th>
                    <th className="px-4 py-3">Cédula</th>
                    <th className="px-4 py-3">Área</th>
                    <th className="px-4 py-3">Sede</th>
                    <th className="px-4 py-3">Vencimientos</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredVehicles.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-500">
                        No hay vehículos registrados.
                      </td>
                    </tr>
                  ) : (
                    filteredVehicles.map((v) => {
                      const w = workerMap.get(v.trabajador_id);
                      return (
                        <tr key={v.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3">
                            <div className="font-black text-[#0A2958] font-mono">
                              {getPesvVehicleLabel(v)}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {v.tarjeta_propiedad || 'Sin tarjeta registrada'}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-700">{v.tipo}</td>
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {w?.nombre || 'Trabajador no encontrado'}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-600">
                            {w?.cedula || v.cedula_responsable || ''}
                          </td>
                          <td className="px-4 py-3 text-slate-700">{v.area}</td>
                          <td className="px-4 py-3">
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0A2958] font-bold text-[11px]">
                              {v.sede}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[11px] text-slate-600 tabular-nums">
                            <div>SOAT: {formatPesvDate(v.soat_vencimiento)}</div>
                            <div>Tecnomecánica: {formatPesvDate(v.tecnomecanica_vencimiento)}</div>
                            <div>Licencia: {formatPesvDate(v.licencia_vencimiento)}</div>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                            {canEditPesv && (
                              <button
                                type="button"
                                onClick={() => setVehicleModal({ open: true, editing: v })}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>Editar</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                openQrModal(
                                  'Identificación QR del vehículo',
                                  `${getPesvVehicleLabel(v)} · ${v.tipo} · Sede ${v.sede}`,
                                  `${getWorkerName(v.trabajador_id)}. Al escanear, cualquier persona podrá consultar los datos autorizados y actualizados del vehículo sin iniciar sesión.`,
                                  buildVehicleQrUrl(v, w?.nombre)
                                )
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-[#0A2958] cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>Ver QR</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 4. COMPARENDOS EDUCATIVOS ==================== */}
      {activeTab === 'tickets' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-[#0A2958]">Comparendos educativos</h2>
              <p className="text-xs text-slate-500">
                Registro de comportamientos, evidencia y seguimiento preventivo.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  openQrModal(
                    'QR general de comparendos educativos',
                    'Formulario público de comparendos',
                    'Al escanear, la persona busca el vehículo por placa o código MG y luego registra el comparendo sin iniciar sesión.',
                    buildGeneralTicketQrUrl()
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#0A2958] cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
                <span>QR general de comparendos</span>
              </button>
              {canEditPesv && (
                <button
                  type="button"
                  onClick={() => setTicketModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E60000] hover:bg-red-700 text-white text-xs font-bold shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Generar comparendo</span>
                </button>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto max-h-[60vh]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0A2958] text-white uppercase text-[10px] font-bold tracking-wider sticky top-0 z-10">
                  <tr>
                    <th className="px-4 py-3">Consecutivo</th>
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Trabajador</th>
                    <th className="px-4 py-3">Vehículo</th>
                    <th className="px-4 py-3">Sede</th>
                    <th className="px-4 py-3">Hallazgos</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTickets.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-500">
                        No hay comparendos registrados.
                      </td>
                    </tr>
                  ) : (
                    filteredTickets.map((t) => {
                      const w = workerMap.get(t.trabajador_id);
                      const v = vehicleMap.get(t.vehiculo_id);
                      const workerTotal = filteredTickets.filter((x) => x.trabajador_id === t.trabajador_id).length;
                      return (
                        <tr key={t.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-mono font-bold text-[#0A2958]">
                            {t.consecutivo}
                          </td>
                          <td className="px-4 py-3 text-slate-700 tabular-nums whitespace-nowrap">
                            {formatPesvDate(t.fecha)}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {w?.nombre || 'Trabajador no encontrado'}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700">
                            {getPesvVehicleLabel(v)}
                          </td>
                          <td className="px-4 py-3 font-bold text-[#0A2958]">{t.sede}</td>
                          <td className="px-4 py-3 max-w-xs text-slate-700">
                            <span className="line-clamp-2">{(t.hallazgos || []).join(', ')}</span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                t.estado_seguimiento === 'Cerrado'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {t.estado_seguimiento || 'Pendiente'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => downloadPesvTicketPDF(t, w, v, workerTotal)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 text-[#0A2958] text-[11px] font-bold cursor-pointer"
                              title="Descargar Comparendo en PDF"
                            >
                              <FileDown className="w-3.5 h-3.5 text-[#E60000]" />
                              <span>PDF</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 5. DOCUMENTOS Y ALERTAS ==================== */}
      {activeTab === 'documents' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-[#0A2958]">
                Carpetas digitales y vencimientos
              </h2>
              <p className="text-xs text-slate-500">
                Documentos asociados a cada vehículo y alertas calculadas por fecha.
              </p>
            </div>
            {canEditPesv && (
              <button
                type="button"
                onClick={() => setDocModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E60000] hover:bg-red-700 text-white text-xs font-bold shadow-sm cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-4 h-4" />
                <span>Cargar documento</span>
              </button>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto max-h-[60vh]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0A2958] text-white uppercase text-[10px] font-bold tracking-wider sticky top-0 z-10">
                  <tr>
                    <th className="px-4 py-3">Documento</th>
                    <th className="px-4 py-3">Vehículo</th>
                    <th className="px-4 py-3">Responsable</th>
                    <th className="px-4 py-3">Sede</th>
                    <th className="px-4 py-3">Vencimiento</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Archivo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDocs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        No hay documentos cargados.
                      </td>
                    </tr>
                  ) : (
                    filteredDocs.map((doc) => {
                      const v = vehicleMap.get(doc.vehiculo_id);
                      const days = daysUntilPesvDate(doc.fecha_vencimiento);
                      const status =
                        days === null
                          ? 'Pendiente'
                          : days < 0
                          ? 'Vencido'
                          : days <= 30
                          ? 'Por vencer'
                          : 'Vigente';
                      return (
                        <tr key={doc.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {doc.nombre_documento}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700">
                            {getPesvVehicleLabel(v)}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {getWorkerName(v?.trabajador_id)}
                          </td>
                          <td className="px-4 py-3 font-bold text-[#0A2958]">{doc.sede}</td>
                          <td className="px-4 py-3 tabular-nums text-slate-700">
                            {formatPesvDate(doc.fecha_vencimiento)}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                status === 'Vencido'
                                  ? 'bg-red-100 text-red-800'
                                  : status === 'Por vencer' || status === 'Pendiente'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const url = await pesvService.getDocumentUrl(doc);
                                  const lower = doc.archivo_path.toLowerCase();
                                  const isImage =
                                    url.startsWith('data:image') ||
                                    lower.endsWith('.png') ||
                                    lower.endsWith('.jpg') ||
                                    lower.endsWith('.jpeg') ||
                                    lower.endsWith('.webp');
                                  setDocViewer({
                                    title: `${doc.nombre_documento} · ${getPesvVehicleLabel(v)}`,
                                    url,
                                    isImage,
                                  });
                                } catch (err: any) {
                                  showNotice(
                                    'error',
                                    err?.message || 'No fue posible obtener el archivo.'
                                  );
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-bold text-[#0A2958] cursor-pointer"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Abrir</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 6. CONSULTA DE VEHÍCULOS ==================== */}
      {activeTab === 'lookup' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div>
              <h2 className="text-base font-black text-[#0A2958]">
                Consulta y validación de vehículos
              </h2>
              <p className="text-xs text-slate-500">
                Busca por placa, código interno, cédula o responsable.
              </p>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="search"
                value={lookupSearch}
                onChange={(e) => setLookupSearch(e.target.value)}
                placeholder="Escribe placa, código, cédula o nombre..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
              />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto max-h-[60vh]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0A2958] text-white uppercase text-[10px] font-bold tracking-wider sticky top-0 z-10">
                  <tr>
                    <th className="px-4 py-3">Vehículo</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3">Responsable</th>
                    <th className="px-4 py-3">Área</th>
                    <th className="px-4 py-3">Sede</th>
                    <th className="px-4 py-3 text-center">Documentos</th>
                    <th className="px-4 py-3 text-center">Comparendos</th>
                    <th className="px-4 py-3 text-right">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(() => {
                    const q = lookupSearch.trim().toLowerCase();
                    const found = filteredVehicles.filter((v) => {
                      const w = workerMap.get(v.trabajador_id);
                      return [
                        v.placa,
                        v.codigo_interno,
                        v.cedula_responsable,
                        w?.nombre,
                        w?.cedula,
                      ]
                        .join(' ')
                        .toLowerCase()
                        .includes(q);
                    });
                    if (found.length === 0) {
                      return (
                        <tr>
                          <td colSpan={8} className="p-8 text-center text-slate-500">
                            No se encontraron vehículos.
                          </td>
                        </tr>
                      );
                    }
                    return found.map((v) => {
                      const docsCount = filteredDocs.filter((d) => d.vehiculo_id === v.id).length;
                      const ticketsCount = filteredTickets.filter(
                        (t) => t.trabajador_id === v.trabajador_id
                      ).length;
                      return (
                        <tr key={v.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-mono font-bold text-[#0A2958]">
                            {getPesvVehicleLabel(v)}
                          </td>
                          <td className="px-4 py-3 text-slate-700">{v.tipo}</td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">
                              {getWorkerName(v.trabajador_id)}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {v.cedula_responsable}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-700">{v.area}</td>
                          <td className="px-4 py-3 font-bold text-[#0A2958]">{v.sede}</td>
                          <td className="px-4 py-3 text-center tabular-nums font-semibold">
                            {docsCount}
                          </td>
                          <td className="px-4 py-3 text-center tabular-nums font-semibold">
                            {ticketsCount}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setDetailVehicle(v)}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-[#0A2958] cursor-pointer"
                            >
                              Consultar
                            </button>
                          </td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 7. ADMINISTRAR ÁREAS (Solo Admin) ==================== */}
      {activeTab === 'areas' && isAdmin && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-[#0A2958]">Administración de áreas</h2>
              <p className="text-xs text-slate-500">
                Sincronizado automáticamente con la hoja <strong>Area</strong> de{' '}
                <strong>Entrega Epp´s MG</strong> y la hoja <strong>Áreas</strong> del archivo{' '}
                <strong>PESV</strong> en Drive.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={async () => {
                  setSyncingDrive(true);
                  try {
                    await googleDriveService.syncAllFormsFromDrive();
                    await loadAll(true);
                    showNotice('success', 'Catálogo de áreas sincronizado automáticamente desde Drive.');
                  } finally {
                    setSyncingDrive(false);
                  }
                }}
                disabled={syncingDrive}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingDrive ? 'animate-spin' : ''}`} />
                <span>Sincronizar áreas</span>
              </button>
              <button
                type="button"
                onClick={() => setAreaModal({ open: true, editing: null })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E60000] hover:bg-red-700 text-white text-xs font-bold shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Nueva área</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0A2958] text-white uppercase text-[10px] font-bold tracking-wider">
                <tr>
                  <th className="px-4 py-3">Nombre del área</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {areasList.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="p-8 text-center text-slate-500">
                      No hay áreas activas.
                    </td>
                  </tr>
                ) : (
                  areasList
                    .slice()
                    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
                    .map((area) => (
                      <tr key={area.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-bold text-slate-900">{area.nombre}</td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            Activa
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right space-x-1">
                          <button
                            type="button"
                            onClick={() => setAreaModal({ open: true, editing: area })}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDialog({
                                title: 'Desactivar área',
                                message: `¿Desactivar el área "${area.nombre}"? Las áreas asociadas a trabajadores o vehículos se conservan en sus registros históricos.`,
                                confirmLabel: 'Desactivar',
                                onConfirm: async () => {
                                  await pesvService.disableArea(area.id, area.nombre);
                                  showNotice('success', 'Área desactivada y sincronizada.');
                                  await loadAll(true);
                                },
                              })
                            }
                            className="px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-[11px] font-semibold text-red-700 cursor-pointer"
                          >
                            Desactivar
                          </button>
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== MODALS ==================== */}

      {workerModal.open && (
        <PesvWorkerModal
          editing={workerModal.editing}
          areas={areaNames}
          allowedSedes={allowedSedes}
          isAdmin={isAdmin}
          lockedSede={lockedUserPesvSede}
          onClose={() => setWorkerModal({ open: false, editing: null })}
          onSaved={async (msg) => {
            setWorkerModal({ open: false, editing: null });
            showNotice('success', msg);
            await loadAll();
          }}
          onError={(msg) => showNotice('error', msg)}
        />
      )}

      {vehicleModal.open && (
        <PesvVehicleModal
          editing={vehicleModal.editing}
          workers={filteredWorkers}
          allVehicles={vehicles}
          areas={areaNames}
          allowedSedes={allowedSedes}
          isAdmin={isAdmin}
          lockedSede={lockedUserPesvSede}
          onClose={() => setVehicleModal({ open: false, editing: null })}
          onSaved={async (msg) => {
            setVehicleModal({ open: false, editing: null });
            showNotice('success', msg);
            await loadAll();
          }}
          onError={(msg) => showNotice('error', msg)}
        />
      )}

      {ticketModalOpen && (
        <PesvTicketModal
          workers={filteredWorkers}
          vehicles={filteredVehicles}
          allowedSedes={allowedSedes}
          isAdmin={isAdmin}
          lockedSede={lockedUserPesvSede}
          onClose={() => setTicketModalOpen(false)}
          onSaved={async (savedTicket, worker, vehicle) => {
            setTicketModalOpen(false);
            await loadAll();
            const total =
              filteredTickets.filter((x) => x.trabajador_id === worker.id).length + 1;
            downloadPesvTicketPDF(savedTicket, worker, vehicle, total);
            if (total > 3) {
              showNotice(
                'error',
                `ALERTA: ${worker.nombre} acumula ${total} comparendos educativos.`
              );
            } else {
              showNotice('success', 'Comparendo guardado, sincronizado y descargado en PDF.');
            }
          }}
          onError={(msg) => showNotice('error', msg)}
        />
      )}

      {docModalOpen && (
        <PesvDocumentModal
          vehicles={filteredVehicles}
          onClose={() => setDocModalOpen(false)}
          onSaved={async () => {
            setDocModalOpen(false);
            showNotice('success', 'Documento cargado y sincronizado.');
            await loadAll();
          }}
          onError={(msg) => showNotice('error', msg)}
        />
      )}

      {areaModal.open && (
        <PesvAreaModal
          editing={areaModal.editing}
          onClose={() => setAreaModal({ open: false, editing: null })}
          onSaved={async (msg) => {
            setAreaModal({ open: false, editing: null });
            showNotice('success', msg);
            await loadAll();
          }}
          onError={(msg) => showNotice('error', msg)}
        />
      )}

      <PesvDriveConnectionModal
        isOpen={driveModalOpen}
        onClose={() => setDriveModalOpen(false)}
        currentDataset={{
          workers,
          vehicles,
          tickets,
          docs,
          areas: areasList,
        }}
        onSynced={async (msg) => {
          setDriveConnected(pesvDriveService.isConfigured());
          showNotice('success', msg);
          await loadAll();
        }}
      />

      {/* Vehicle Details Modal */}
      {detailVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-[#0A2958] text-white px-5 py-4 flex items-center justify-between border-b-2 border-[#E60000]">
              <h3 className="text-sm font-black">Consulta del vehículo</h3>
              <button
                type="button"
                onClick={() => setDetailVehicle(null)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="text-lg font-black text-[#0A2958] font-mono">
                {getPesvVehicleLabel(detailVehicle)}
              </div>
              <div className="space-y-1.5 text-slate-700">
                <div><strong>Tipo:</strong> {detailVehicle.tipo}</div>
                <div><strong>Responsable:</strong> {getWorkerName(detailVehicle.trabajador_id)}</div>
                <div><strong>Área:</strong> {detailVehicle.area}</div>
                <div><strong>Sede:</strong> {detailVehicle.sede}</div>
              </div>
              <hr className="border-slate-200" />
              {isNoPlateVehicleType(detailVehicle.tipo) ? (
                <p className="text-slate-600">
                  Este tipo de vehículo no requiere SOAT ni tecnomecánica en el registro MG.
                </p>
              ) : (
                <div className="space-y-1 text-slate-700">
                  <div><strong>SOAT:</strong> {formatPesvDate(detailVehicle.soat_vencimiento)}</div>
                  <div><strong>Tecnomecánica:</strong> {formatPesvDate(detailVehicle.tecnomecanica_vencimiento)}</div>
                </div>
              )}
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setDetailVehicle(null)}
                className="px-4 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR Code Modal */}
      {qrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="bg-[#0A2958] text-white px-5 py-4 flex items-center justify-between border-b-2 border-[#E60000] no-print shrink-0">
              <h3 className="text-sm font-black">{qrModal.title}</h3>
              <button
                type="button"
                onClick={() => setQrModal(null)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-6 text-center space-y-3 overflow-y-auto">
              <img
                src={qrModal.dataUrl}
                alt={qrModal.title}
                className="w-48 h-48 mx-auto rounded-xl border border-slate-200 p-2 bg-white"
              />
              <div className="text-sm font-black text-[#0A2958]">{qrModal.subtitle}</div>
              <p className="text-xs text-slate-600 leading-relaxed">{qrModal.description}</p>

              {/* Public QR Domain Configuration (hidden when printing sticker) */}
              <div className="no-print text-left pt-2 space-y-2.5 border-t border-slate-200">
                {isAiStudioDevHost() && !getStoredPesvPublicBaseUrl() && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-900 leading-relaxed">
                    <div className="font-bold flex items-center gap-1.5 text-amber-800 mb-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Acceso desde celular (Evitar Error 403)</span>
                    </div>
                    El enlace de edición (<code className="font-mono">ais-dev</code>) es privado y
                    da <strong>Error 403</strong> en celulares. El QR se redirigió automáticamente al
                    enlace público (<code className="font-mono">ais-pre</code>). Si ya publicaste la
                    app en <strong>Vercel</strong> u otro dominio público, pégalo abajo para que
                    cualquier celular pueda escanearlo sin iniciar sesión.
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    URL pública de la app para códigos QR (Vercel o App compartida)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-1.5">
                    <input
                      type="url"
                      value={qrBaseUrlInput}
                      onChange={(e) => {
                        setQrBaseUrlInput(e.target.value);
                        if (qrBaseUrlError) setQrBaseUrlError(null);
                      }}
                      placeholder="https://tu-app.vercel.app"
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                    />
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={handleApplyQrBaseUrl}
                        className="px-3 py-1.5 rounded-lg bg-[#0A2958] hover:bg-[#123e80] text-white text-[11px] font-bold cursor-pointer shrink-0"
                      >
                        Aplicar
                      </button>
                      {getStoredPesvPublicBaseUrl() && (
                        <button
                          type="button"
                          onClick={handleResetQrBaseUrl}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-600 cursor-pointer shrink-0"
                        >
                          Restablecer
                        </button>
                      )}
                    </div>
                  </div>
                  {qrBaseUrlError && (
                    <p className="text-[11px] text-red-600 font-semibold mt-1">{qrBaseUrlError}</p>
                  )}
                </div>

                <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-2 flex items-center justify-between gap-2">
                  <a
                    href={qrModal.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-mono text-[#0A2958] hover:underline truncate flex items-center gap-1"
                    title={qrModal.url}
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span className="truncate">{qrModal.url}</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyQrUrl}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer shrink-0"
                  >
                    {qrUrlCopied ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span className="text-emerald-700">Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 no-print shrink-0">
              <a
                href={qrModal.dataUrl}
                download={`QR_${qrModal.subtitle.replace(/[^a-zA-Z0-9_-]+/g, '_')}.png`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Descargar PNG</span>
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A2958] hover:bg-[#123e80] text-white text-xs font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimir QR</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Signed Document Viewer Modal */}
      {docViewer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-[#0A2958] text-white px-5 py-4 flex items-center justify-between border-b-2 border-[#E60000]">
              <h3 className="text-sm font-black truncate">{docViewer.title}</h3>
              <button
                type="button"
                onClick={() => setDocViewer(null)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-4 bg-slate-100 max-h-[70vh] overflow-auto flex items-center justify-center">
              {docViewer.isImage ? (
                <img
                  src={docViewer.url}
                  alt={docViewer.title}
                  className="max-h-[64vh] w-auto object-contain rounded-lg"
                />
              ) : (
                <iframe
                  src={docViewer.url}
                  title={docViewer.title}
                  className="w-full h-[64vh] rounded-lg border border-slate-200 bg-white"
                />
              )}
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setDocViewer(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Cerrar
              </button>
              <a
                href={docViewer.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A2958] hover:bg-[#123e80] text-white text-xs font-bold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Abrir / Descargar</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Generic Confirmation Modal */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-5 space-y-2">
              <h3 className="text-sm font-black text-[#0A2958]">{confirmDialog.title}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{confirmDialog.message}</p>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await confirmDialog.onConfirm();
                    setConfirmDialog(null);
                  } catch (err: any) {
                    showNotice('error', err?.message || 'Error al ejecutar la acción.');
                    setConfirmDialog(null);
                  } finally {
                    setConfirmBusy(false);
                  }
                }}
                className={`px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer disabled:opacity-60 ${
                  confirmDialog.danger
                    ? 'bg-[#E60000] hover:bg-red-700'
                    : 'bg-[#0A2958] hover:bg-[#123e80]'
                }`}
              >
                {confirmBusy ? 'Procesando...' : confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ==================== SUB-MODALS ==================== */

const PesvWorkerModal: React.FC<{
  editing: PesvWorker | null;
  areas: string[];
  allowedSedes: PesvSede[];
  isAdmin: boolean;
  lockedSede: string | null;
  onClose: () => void;
  onSaved: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}> = ({ editing, areas, allowedSedes, isAdmin, lockedSede, onClose, onSaved, onError }) => {
  const [nombre, setNombre] = useState(editing?.nombre || '');
  const [cedula, setCedula] = useState(editing?.cedula || '');
  const [area, setArea] = useState(
    editing?.area && editing.area !== 'Por definir' ? editing.area : ''
  );
  const [sede, setSede] = useState<string>(
    !isAdmin && lockedSede ? lockedSede : editing?.sede || allowedSedes[0] || ''
  );
  const [tipoUsuario, setTipoUsuario] = useState(editing?.tipo_usuario || 'Trabajador');
  const [estado, setEstado] = useState(editing?.estado || 'Activo');
  const [saving, setSaving] = useState(false);
  const [matchedMaestro, setMatchedMaestro] = useState<PersonnelWorker | null>(null);
  const [maestroAlert, setMaestroAlert] = useState<string | null>(null);

  const allMaestroWorkers = useMemo(() => storageService.getWorkers(), []);
  const scopedMaestroWorkers = useMemo(() => {
    if (isAdmin || !lockedSede) return allMaestroWorkers;
    return allMaestroWorkers.filter(
      (w) => mapSgsstSiteToPesv(w.sedeId) === lockedSede
    );
  }, [allMaestroWorkers, isAdmin, lockedSede]);

  const applyMaestroWorker = (found: PersonnelWorker) => {
    const mappedSede = mapSgsstSiteToPesv(found.sedeId);
    const effectiveSede = mappedSede && mappedSede !== 'TODAS' ? mappedSede : 'MG';
    setMatchedMaestro(found);
    setMaestroAlert(null);
    setCedula(String(found.cedula).trim());
    setNombre(String(found.nombre).trim());
    if (isAdmin) {
      setSede(effectiveSede);
    }
    if (!area && found.area) {
      const matchedArea = areas.find(
        (a) => a.toLowerCase() === String(found.area).trim().toLowerCase()
      );
      if (matchedArea) setArea(matchedArea);
    }
    if (String(found.estado || '').toUpperCase() === 'INACTIVO') {
      setEstado('Inactivo');
    } else if (!editing) {
      setEstado('Activo');
    }
  };

  const handleCedulaLookup = (val: string) => {
    setCedula(val);
    const clean = val.trim();
    if (!clean) {
      setMatchedMaestro(null);
      setMaestroAlert(null);
      return;
    }
    const found = scopedMaestroWorkers.find(
      (w) => String(w.cedula).trim() === clean
    );
    if (found) {
      applyMaestroWorker(found);
      return;
    }
    setMatchedMaestro(null);
    if (!isAdmin && lockedSede) {
      const otherSite = allMaestroWorkers.find(
        (w) => String(w.cedula).trim() === clean
      );
      if (otherSite) {
        setMaestroAlert(
          `La cédula ${clean} pertenece a la sede ${mapSgsstSiteToPesv(otherSite.sedeId)} en Maestro.`
        );
        return;
      }
    }
    setMaestroAlert(null);
  };

  const handleNombreLookup = (val: string) => {
    setNombre(val);
    const clean = val.trim().toUpperCase();
    if (!clean) return;
    const found = scopedMaestroWorkers.find(
      (w) => String(w.nombre).trim().toUpperCase() === clean
    );
    if (found) {
      applyMaestroWorker(found);
    }
  };

  useEffect(() => {
    if (editing?.cedula) {
      const found = scopedMaestroWorkers.find(
        (w) => String(w.cedula).trim() === String(editing.cedula).trim()
      );
      if (found) setMatchedMaestro(found);
    }
  }, [editing?.cedula, scopedMaestroWorkers]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const effectiveSede = !isAdmin && lockedSede ? lockedSede : sede;
      await pesvService.saveWorker(
        {
          nombre: nombre.trim().replace(/\s+/g, ' '),
          cedula: cedula.trim(),
          area,
          sede: effectiveSede,
          tipo_usuario: tipoUsuario,
          estado,
        },
        editing?.id
      );
      await onSaved(
        editing
          ? 'Datos del trabajador actualizados y sincronizados.'
          : 'Trabajador guardado y sincronizado.'
      );
    } catch (err: any) {
      onError(err?.message || 'No fue posible guardar el trabajador.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-[#0A2958] text-white px-5 py-4 flex items-center justify-between border-b-2 border-[#E60000]">
          <h3 className="text-sm font-black">
            {editing ? 'Editar trabajador' : 'Registrar trabajador'}
          </h3>
          <button type="button" onClick={onClose} className="text-white/80 hover:text-white cursor-pointer">
            ✕
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="sm:col-span-2 rounded-xl bg-blue-50/70 border border-blue-200 px-3 py-2 text-[11px] text-[#0A2958]">
            Ingresa o selecciona la <strong>Cédula</strong> o <strong>Nombre</strong> para traer
            automáticamente los datos desde la hoja <strong>Maestro</strong> de{' '}
            <strong>App_SST MG</strong>.
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Número de cédula *</label>
            <input
              type="text"
              required
              list="pesv-maestro-cedulas"
              value={cedula}
              onChange={(e) => handleCedulaLookup(e.target.value)}
              onBlur={(e) => handleCedulaLookup(e.target.value)}
              placeholder="Buscar o ingresar cédula..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono"
            />
            <datalist id="pesv-maestro-cedulas">
              {scopedMaestroWorkers
                .filter((w) => {
                  const q = cedula.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    String(w.cedula).toLowerCase().includes(q) ||
                    String(w.nombre).toLowerCase().includes(q)
                  );
                })
                .slice(0, 80)
                .map((w) => (
                  <option key={w.cedula} value={w.cedula}>
                    {w.nombre} ({mapSgsstSiteToPesv(w.sedeId)})
                  </option>
                ))}
            </datalist>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Nombres y apellidos *</label>
            <input
              type="text"
              required
              list="pesv-maestro-nombres"
              value={nombre}
              onChange={(e) => handleNombreLookup(e.target.value)}
              placeholder="Nombre completo..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
            />
            <datalist id="pesv-maestro-nombres">
              {scopedMaestroWorkers
                .filter((w) => {
                  const q = nombre.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    String(w.nombre).toLowerCase().includes(q) ||
                    String(w.cedula).toLowerCase().includes(q)
                  );
                })
                .slice(0, 80)
                .map((w) => (
                  <option key={`${w.cedula}-nom`} value={w.nombre}>
                    C.C. {w.cedula} · {mapSgsstSiteToPesv(w.sedeId)}
                  </option>
                ))}
            </datalist>
          </div>
          {matchedMaestro && (
            <div className="sm:col-span-2 text-[11px] font-bold text-emerald-700 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>
                Vinculado desde Maestro (App_SST MG) · Sede{' '}
                {mapSgsstSiteToPesv(matchedMaestro.sedeId)}
              </span>
            </div>
          )}
          {maestroAlert && (
            <div className="sm:col-span-2 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
              {maestroAlert}
            </div>
          )}
          <div>
            <label className="block font-bold text-slate-700 mb-1">Área *</label>
            <select
              required
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
            >
              <option value="">Seleccione...</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Sede *</label>
            <select
              required
              value={sede}
              disabled={!isAdmin}
              onChange={(e) => setSede(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl disabled:bg-slate-100 disabled:text-slate-600"
            >
              <option value="">Seleccione...</option>
              {(isAdmin && sede && !allowedSedes.includes(sede)
                ? [...allowedSedes, sede]
                : allowedSedes
              ).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Tipo de usuario *</label>
            <select
              required
              value={tipoUsuario}
              onChange={(e) => setTipoUsuario(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
            >
              <option value="Trabajador">Trabajador</option>
              <option value="Contratista">Contratista</option>
              <option value="Visitante">Visitante</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Estado *</label>
            <select
              required
              value={estado}
              onChange={(e) => setEstado(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
            >
              <option value="Activo">Activo</option>
              <option value="Inactivo">Inactivo</option>
            </select>
          </div>
          <div className="sm:col-span-2 pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#E60000] hover:bg-red-700 text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Guardar trabajador'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const PesvVehicleModal: React.FC<{
  editing: PesvVehicle | null;
  workers: PesvWorker[];
  allVehicles: PesvVehicle[];
  areas: string[];
  allowedSedes: PesvSede[];
  isAdmin: boolean;
  lockedSede: string | null;
  onClose: () => void;
  onSaved: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}> = ({ editing, workers, allVehicles, areas, allowedSedes, isAdmin, lockedSede, onClose, onSaved, onError }) => {
  const [tipo, setTipo] = useState(editing?.tipo || '');
  const [placa, setPlaca] = useState(editing?.placa || '');
  const [codigoManual, setCodigoManual] = useState(editing?.codigo_interno || '');
  const [tarjetaPropiedad, setTarjetaPropiedad] = useState(editing?.tarjeta_propiedad || '');
  const [workerId, setWorkerId] = useState(editing?.trabajador_id || '');
  const [area, setArea] = useState(editing?.area || '');
  const [sede, setSede] = useState<string>(
    !isAdmin && lockedSede ? lockedSede : editing?.sede || allowedSedes[0] || ''
  );
  const [soat, setSoat] = useState(editing?.soat_vencimiento || '');
  const [tecno, setTecno] = useState(editing?.tecnomecanica_vencimiento || '');
  const [licencia, setLicencia] = useState(editing?.licencia_vencimiento || '');
  const [workerFilter, setWorkerFilter] = useState('');
  const [saving, setSaving] = useState(false);

  const visibleVehicleWorkers = useMemo(() => {
    const q = workerFilter.trim().toLowerCase();
    const matched = q
      ? workers.filter(
          (w) =>
            w.nombre.toLowerCase().includes(q) ||
            w.cedula.toLowerCase().includes(q) ||
            w.sede.toLowerCase().includes(q)
        )
      : workers;
    const sliced = matched.slice(0, 150);
    if (workerId && !sliced.some((w) => w.id === workerId)) {
      const selected = workers.find((w) => w.id === workerId);
      if (selected) return [selected, ...sliced];
    }
    return sliced;
  }, [workers, workerFilter, workerId]);

  const isInternal = isNoPlateVehicleType(tipo);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const worker = workers.find((w) => w.id === workerId);
      if (!worker) throw new Error('Selecciona un responsable válido de tu sede.');

      const effectiveSede = !isAdmin && lockedSede ? lockedSede : sede;

      const cleanPlaca = isInternal ? null : placa.trim().toUpperCase();
      if (!isInternal && !cleanPlaca) {
        throw new Error('La placa es obligatoria para carros y motocicletas.');
      }

      let codigo: string | null = null;
      if (isInternal) {
        codigo = codigoManual.trim().toUpperCase();
        if (!codigo) {
          codigo = await pesvService.nextInternalVehicleCode(tipo, allVehicles);
        }
        const expectedPrefix = getExpectedInternalPrefix(tipo);
        if (
          !codigo.startsWith(expectedPrefix) ||
          !/^MG-(BIC|ME|PE)-[A-Z0-9-]{3,30}$/.test(codigo)
        ) {
          throw new Error(`Para ${tipo}, el código debe iniciar por ${expectedPrefix}`);
        }
      }

      await pesvService.saveVehicle(
        {
          tipo,
          placa: cleanPlaca || null,
          codigo_interno: codigo,
          tarjeta_propiedad: tarjetaPropiedad.trim() || null,
          trabajador_id: worker.id,
          cedula_responsable: worker.cedula,
          area,
          sede: effectiveSede,
          soat_vencimiento: isInternal ? null : soat || null,
          tecnomecanica_vencimiento: isInternal ? null : tecno || null,
          licencia_vencimiento: licencia || null,
        },
        editing?.id
      );

      await onSaved(
        editing
          ? 'Vehículo actualizado y sincronizado.'
          : 'Vehículo guardado y sincronizado.'
      );
    } catch (err: any) {
      onError(err?.message || 'No fue posible guardar el vehículo.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-[#0A2958] text-white px-5 py-4 flex items-center justify-between border-b-2 border-[#E60000]">
          <h3 className="text-sm font-black">
            {editing ? 'Editar vehículo' : 'Registrar vehículo'}
          </h3>
          <button type="button" onClick={onClose} className="text-white/80 hover:text-white cursor-pointer">
            ✕
          </button>
        </div>
        <form
          onSubmit={handleSubmit}
          className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs max-h-[80vh] overflow-y-auto"
        >
          <div>
            <label className="block font-bold text-slate-700 mb-1">Tipo de vehículo *</label>
            <select
              required
              value={tipo}
              onChange={(e) => {
                setTipo(e.target.value);
                if (isNoPlateVehicleType(e.target.value)) {
                  setPlaca('');
                  setSoat('');
                  setTecno('');
                }
              }}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
            >
              <option value="">Seleccione...</option>
              {PESV_VEHICLE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          {!isInternal ? (
            <div>
              <label className="block font-bold text-slate-700 mb-1">Placa *</label>
              <input
                type="text"
                required={!isInternal}
                value={placa}
                onChange={(e) => setPlaca(e.target.value)}
                placeholder="Obligatoria para carro y motocicleta"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl uppercase"
              />
            </div>
          ) : (
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Código interno MG (opcional, auto-generado)
              </label>
              <input
                type="text"
                value={codigoManual}
                onChange={(e) => setCodigoManual(e.target.value)}
                placeholder="Ej. MG-BIC-001"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl uppercase"
              />
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Número de tarjeta de propiedad (si aplica)
            </label>
            <input
              type="text"
              value={tarjetaPropiedad}
              onChange={(e) => setTarjetaPropiedad(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Responsable (selección vinculada) *
            </label>
            <input
              type="search"
              value={workerFilter}
              onChange={(e) => setWorkerFilter(e.target.value)}
              placeholder="Filtrar por nombre o cédula..."
              className="w-full px-3 py-1.5 mb-1.5 bg-white border border-slate-200 rounded-lg text-[11px]"
            />
            <select
              required
              value={workerId}
              onChange={(e) => {
                setWorkerId(e.target.value);
                const w = workers.find((x) => x.id === e.target.value);
                if (w) {
                  if (isAdmin) setSede(w.sede);
                  if (!area && w.area && areas.includes(w.area)) setArea(w.area);
                }
              }}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
            >
              <option value="">Seleccione trabajador...</option>
              {visibleVehicleWorkers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.nombre} · {w.cedula} ({w.sede})
                  {w.estado === 'Inactivo' ? ' (Inactivo)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Área *</label>
            <select
              required
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
            >
              <option value="">Seleccione...</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Sede (única) *</label>
            <select
              required
              value={sede}
              disabled={!isAdmin}
              onChange={(e) => setSede(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl disabled:bg-slate-100 disabled:text-slate-600"
            >
              <option value="">Seleccione...</option>
              {(isAdmin && sede && !allowedSedes.includes(sede)
                ? [...allowedSedes, sede]
                : allowedSedes
              ).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 pt-2 border-t border-slate-100">
            <h4 className="font-black text-[#0A2958]">Vencimiento de documentos</h4>
            <p className="text-[11px] text-slate-500">
              Para bicicletas, motocicletas eléctricas y patinetas eléctricas no se solicitarán SOAT ni tecnomecánica.
            </p>
          </div>

          {!isInternal && (
            <>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Fecha de vencimiento del SOAT
                </label>
                <input
                  type="date"
                  value={soat}
                  onChange={(e) => setSoat(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Fecha de vencimiento de la tecnomecánica
                </label>
                <input
                  type="date"
                  value={tecno}
                  onChange={(e) => setTecno(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>
            </>
          )}

          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">
              Fecha de vencimiento de la licencia de conducción (si aplica)
            </label>
            <input
              type="date"
              value={licencia}
              onChange={(e) => setLicencia(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>

          <div className="sm:col-span-2 pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#E60000] hover:bg-red-700 text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Guardar vehículo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const PesvTicketModal: React.FC<{
  workers: PesvWorker[];
  vehicles: PesvVehicle[];
  allowedSedes: PesvSede[];
  isAdmin: boolean;
  lockedSede: string | null;
  onClose: () => void;
  onSaved: (ticket: PesvTicket, worker: PesvWorker, vehicle: PesvVehicle) => Promise<void>;
  onError: (msg: string) => void;
}> = ({ workers, vehicles, allowedSedes, isAdmin, lockedSede, onClose, onSaved, onError }) => {
  const [sede, setSede] = useState<string>(
    !isAdmin && lockedSede ? lockedSede : allowedSedes[0] || ''
  );
  const [fecha, setFecha] = useState(() => new Date().toISOString().slice(0, 10));
  const [workerId, setWorkerId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [lugar, setLugar] = useState('');
  const [hora, setHora] = useState(() => new Date().toTimeString().slice(0, 5));
  const [observaciones, setObservaciones] = useState('');
  const [checksState, setChecksState] = useState<Record<number, string>>(() =>
    Object.fromEntries(PESV_CHECKS.map((_, i) => [i, 'No aplica']))
  );
  const [workerFilter, setWorkerFilter] = useState('');
  const [saving, setSaving] = useState(false);

  const visibleTicketWorkers = useMemo(() => {
    const q = workerFilter.trim().toLowerCase();
    const matched = q
      ? workers.filter(
          (w) =>
            w.nombre.toLowerCase().includes(q) ||
            w.cedula.toLowerCase().includes(q) ||
            w.sede.toLowerCase().includes(q)
        )
      : workers;
    const sliced = matched.slice(0, 150);
    if (workerId && !sliced.some((w) => w.id === workerId)) {
      const selected = workers.find((w) => w.id === workerId);
      if (selected) return [selected, ...sliced];
    }
    return sliced;
  }, [workers, workerFilter, workerId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveSede = !isAdmin && lockedSede ? lockedSede : sede;
    const worker = workers.find((w) => w.id === workerId);
    const vehicle = vehicles.find((v) => v.id === vehicleId);

    if (!worker || !vehicle || mapSgsstSiteToPesv(vehicle.sede) !== effectiveSede || worker.id !== vehicle.trabajador_id) {
      onError('El trabajador, vehículo y sede deben coincidir.');
      return;
    }

    const findings = PESV_CHECKS.filter((_, i) => checksState[i] === 'No cumple');
    if (findings.length === 0) {
      onError('Marca al menos un incumplimiento para generar el comparendo.');
      return;
    }

    setSaving(true);
    try {
      const consecutivo = `MG-${effectiveSede}-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
      const saved = await pesvService.saveTicket({
        consecutivo,
        trabajador_id: worker.id,
        vehiculo_id: vehicle.id,
        sede: effectiveSede,
        fecha,
        hora,
        lugar: lugar.trim(),
        observaciones: observaciones.trim(),
        respuestas: Object.fromEntries(
          PESV_CHECKS.map((q, i) => [q, checksState[i] || 'No aplica'])
        ),
        hallazgos: findings,
        estado_seguimiento: 'Pendiente',
      });
      await onSaved(saved, worker, vehicle);
    } catch (err: any) {
      onError(err?.message || 'Error al registrar comparendo.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-[#0A2958] text-white px-5 py-4 flex items-center justify-between border-b-2 border-[#E60000]">
          <h3 className="text-sm font-black">Nuevo comparendo educativo</h3>
          <button type="button" onClick={onClose} className="text-white/80 hover:text-white cursor-pointer">
            ✕
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Sede *</label>
              <select
                required
                value={sede}
                disabled={!isAdmin}
                onChange={(e) => setSede(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl disabled:bg-slate-100 disabled:text-slate-600"
              >
                <option value="">Seleccione...</option>
                {allowedSedes.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Fecha *</label>
              <input
                type="date"
                required
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Trabajador *</label>
              <input
                type="search"
                value={workerFilter}
                onChange={(e) => setWorkerFilter(e.target.value)}
                placeholder="Filtrar por nombre o cédula..."
                className="w-full px-3 py-1.5 mb-1.5 bg-white border border-slate-200 rounded-lg text-[11px]"
              />
              <select
                required
                value={workerId}
                onChange={(e) => {
                  const id = e.target.value;
                  setWorkerId(id);
                  const w = workers.find((x) => x.id === id);
                  if (w && isAdmin) setSede(w.sede);
                  const matchedVehicle = vehicles.find((v) => v.trabajador_id === id);
                  if (matchedVehicle) setVehicleId(matchedVehicle.id);
                }}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
              >
                <option value="">Seleccione...</option>
                {visibleTicketWorkers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.nombre} · {w.cedula} ({w.sede})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Vehículo *</label>
              <select
                required
                value={vehicleId}
                onChange={(e) => {
                  const vid = e.target.value;
                  setVehicleId(vid);
                  const v = vehicles.find((x) => x.id === vid);
                  if (v) {
                    setWorkerId(v.trabajador_id);
                    if (isAdmin) setSede(v.sede);
                  }
                }}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
              >
                <option value="">Seleccione...</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {getPesvVehicleLabel(v)} · {v.tipo} · {v.sede}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Lugar de la novedad *</label>
              <input
                type="text"
                required
                value={lugar}
                onChange={(e) => setLugar(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Hora *</label>
              <input
                type="time"
                required
                value={hora}
                onChange={(e) => setHora(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Observaciones</label>
              <textarea
                rows={2}
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
              />
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="font-black text-[#0A2958] uppercase tracking-wider text-[11px]">
              Lista de verificación
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {PESV_CHECKS.map((q, idx) => (
                <div
                  key={q}
                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5"
                >
                  <label className="block text-[11px] font-semibold text-slate-800">{q}</label>
                  <select
                    value={checksState[idx] || 'No aplica'}
                    onChange={(e) =>
                      setChecksState((prev) => ({ ...prev, [idx]: e.target.value }))
                    }
                    className={`w-full px-2.5 py-1.5 rounded-lg border font-bold ${
                      checksState[idx] === 'No cumple'
                        ? 'bg-red-50 border-red-300 text-red-800'
                        : checksState[idx] === 'Cumple'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-white border-slate-300 text-slate-700'
                    }`}
                  >
                    <option value="No aplica">No aplica</option>
                    <option value="Cumple">Cumple</option>
                    <option value="No cumple">No cumple</option>
                  </select>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#E60000] hover:bg-red-700 text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar y generar PDF'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const PesvDocumentModal: React.FC<{
  vehicles: PesvVehicle[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (msg: string) => void;
}> = ({ vehicles, onClose, onSaved, onError }) => {
  const [vehicleId, setVehicleId] = useState('');
  const [docType, setDocType] = useState('');
  const [docNumber, setDocNumber] = useState('');
  const [expedicion, setExpedicion] = useState('');
  const [vencimiento, setVencimiento] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = vehicles.find((x) => x.id === vehicleId);
    if (!v || !file) {
      onError('Selecciona un vehículo y un archivo válido.');
      return;
    }

    setSaving(true);
    try {
      await pesvService.saveDocument(v, {
        nombre_documento: docType,
        numero_documento: docNumber.trim() || null,
        fecha_expedicion: expedicion || null,
        fecha_vencimiento: vencimiento,
        file,
      });
      await onSaved();
    } catch (err: any) {
      onError(err?.message || 'Error al cargar el documento.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-[#0A2958] text-white px-5 py-4 flex items-center justify-between border-b-2 border-[#E60000]">
          <h3 className="text-sm font-black">Cargar documento</h3>
          <button type="button" onClick={onClose} className="text-white/80 hover:text-white cursor-pointer">
            ✕
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">Vehículo *</label>
            <select
              required
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
            >
              <option value="">Seleccione...</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {getPesvVehicleLabel(v)} · {v.tipo} · {v.sede}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Tipo de documento *</label>
            <select
              required
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
            >
              <option value="">Seleccione...</option>
              {PESV_DOC_TYPES.map((dt) => (
                <option key={dt} value={dt}>
                  {dt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Número del documento</label>
            <input
              type="text"
              value={docNumber}
              onChange={(e) => setDocNumber(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Fecha de expedición</label>
            <input
              type="date"
              value={expedicion}
              onChange={(e) => setExpedicion(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Fecha de vencimiento *</label>
            <input
              type="date"
              required
              value={vencimiento}
              onChange={(e) => setVencimiento(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">Archivo PDF o imagen *</label>
            <input
              type="file"
              accept=".pdf,image/*"
              required
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>
          <div className="sm:col-span-2 pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#E60000] hover:bg-red-700 text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Subiendo...' : 'Guardar documento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const PesvAreaModal: React.FC<{
  editing: PesvArea | null;
  onClose: () => void;
  onSaved: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}> = ({ editing, onClose, onSaved, onError }) => {
  const [nombre, setNombre] = useState(editing?.nombre || '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nombre.trim().replace(/\s+/g, ' ');
    if (!clean) {
      onError('Escribe el nombre del área.');
      return;
    }
    setSaving(true);
    try {
      await pesvService.saveArea(clean, editing?.id);
      await onSaved(
        editing ? 'Área actualizada y sincronizada.' : 'Área creada y sincronizada.'
      );
    } catch (err: any) {
      onError(err?.message || 'Error al guardar el área.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-[#0A2958] text-white px-5 py-4 flex items-center justify-between border-b-2 border-[#E60000]">
          <h3 className="text-sm font-black">{editing ? 'Editar área' : 'Registrar área'}</h3>
          <button type="button" onClick={onClose} className="text-white/80 hover:text-white cursor-pointer">
            ✕
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Nombre del área *</label>
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>
          <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#E60000] hover:bg-red-700 text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Crear área'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
