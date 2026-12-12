import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  Plus,
  Search,
  Download,
  FileText,
  AlertTriangle,
  Trash2,
  Edit3,
  RefreshCw,
  FileSpreadsheet,
  CheckCircle2,
  Link2,
  ClipboardCheck,
  ShieldAlert,
  Radio,
  Wrench,
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
} from 'lucide-react';
import { useSST } from '../../context/SSTContext';
import { useAuth } from '../../context/AuthContext';
import { SST_MODULES, INITIAL_SEDES } from '../../config/constants';
import { exportService } from '../../services/exportService';
import { storageService } from '../../services/storageService';
import { googleDriveService } from '../../services/googleDriveService';
import { SSTRecord, SSTRecordStatus } from '../../types';
import { EmergencySheetData, EmergencySheetRow } from '../../types/emergency';
import { DynamicSSTFormModal } from './DynamicSSTFormModal';
import { EmergencyDriveConnectionModal } from '../emergency/EmergencyDriveConnectionModal';
import { EmergencySheetFormModal } from '../emergency/EmergencySheetFormModal';
import { AppsScriptConnectionModal } from '../epp/AppsScriptConnectionModal';
import {
  isExtintoresSheetName,
  isFechaRecargaHeader,
  isFechaProximaRecargaHeader,
  getExtintorRechargeAlert,
  addOneYearISO,
  isCompliancePercentageHeader,
  isEvaluationHeader,
  calculateComplianceStats,
  matchEmergencySheetsToSubmenus,
  ExtintorRechargeAlert,
} from '../../utils/emergencyHelpers';

interface SSTModuleViewProps {
  moduleId: string;
  activeSubMenuId?: string;
  onSelectSubMenu: (subId: string) => void;
}

const EMERGENCY_MODULE_ID = 'd19d30b0';

const normalizeSheetKey = (val: string): string =>
  String(val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\bde\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const isIdHeader = (header: string): boolean => {
  const n = normalizeSheetKey(header);
  return (
    n === 'id' ||
    n.startsWith('id ') ||
    n.endsWith(' id') ||
    n === 'idregistro' ||
    n === 'n registro' ||
    n === 'nro registro'
  );
};

const parseDateTimestamp = (val: string | undefined): number => {
  const str = String(val || '').trim();
  if (!str) return 0;
  const iso = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])).getTime();
  }
  const dmy = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])).getTime();
  }
  const parsed = Date.parse(str);
  return Number.isNaN(parsed) ? 0 : parsed;
};

export const SSTModuleView: React.FC<SSTModuleViewProps> = ({
  moduleId,
  activeSubMenuId,
  onSelectSubMenu,
}) => {
  const { records, deleteRecord } = useSST();
  const { user, canEdit, canAdmin, activeSiteId, switchSite } = useAuth();

  const isEmergencyModule = moduleId === EMERGENCY_MODULE_ID;
  const currentModule = SST_MODULES.find((m) => m.id === moduleId) || SST_MODULES[0];

  const [emergencySheets, setEmergencySheets] = useState<EmergencySheetData[]>(() =>
    storageService.getEmergencySheets()
  );
  const [isSyncingDrive, setIsSyncingDrive] = useState(false);
  const [driveBanner, setDriveBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isEmergencyDriveModalOpen, setIsEmergencyDriveModalOpen] = useState(false);
  const [isUnifiedDriveModalOpen, setIsUnifiedDriveModalOpen] = useState(false);
  const [isEmergencyFormOpen, setIsEmergencyFormOpen] = useState(false);
  const [emergencyRowToEdit, setEmergencyRowToEdit] = useState<EmergencySheetRow | null>(null);

  const [search, setSearch] = useState('');
  const selectedSede =
    user?.role === 'admin'
      ? activeSiteId || 'TODAS'
      : user?.siteId || 'TODAS';
  const [selectedEstado, setSelectedEstado] = useState<string>('TODOS');
  const [emergencySection, setEmergencySection] = useState<'inspecciones' | 'brigada' | 'coe'>('inspecciones');
  const [isFormDropdownOpen, setIsFormDropdownOpen] = useState(false);
  const [formDropdownSearch, setFormDropdownSearch] = useState('');
  const formDropdownRef = useRef<HTMLDivElement | null>(null);
  const [onlyRechargeAlerts, setOnlyRechargeAlerts] = useState(false);
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [recordToEdit, setRecordToEdit] = useState<SSTRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    code: string;
    emergencySheetName?: string;
    rowNumber?: number;
  } | null>(null);

  useEffect(() => {
    if (!isFormDropdownOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        formDropdownRef.current &&
        !formDropdownRef.current.contains(event.target as Node)
      ) {
        setIsFormDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isFormDropdownOpen]);

  // Refresh emergency sheets when storage changes
  useEffect(() => {
    const refresh = () => {
      setEmergencySheets(storageService.getEmergencySheets());
    };
    refresh();
    window.addEventListener('mg-sst-data-change', refresh);
    window.addEventListener('mg-sst-emergency-script-updated', refresh);
    window.addEventListener('mg-sst-apps-script-updated', refresh);
    return () => {
      window.removeEventListener('mg-sst-data-change', refresh);
      window.removeEventListener('mg-sst-emergency-script-updated', refresh);
      window.removeEventListener('mg-sst-apps-script-updated', refresh);
    };
  }, []);

  const handleSyncModuleDrive = useCallback(async (silent = false) => {
    setIsSyncingDrive(true);
    if (!silent) setDriveBanner(null);

    if (isEmergencyModule) {
      const [emRes] = await Promise.all([
        googleDriveService.syncEmergencySheetsFromDrive(),
        googleDriveService.syncSSTRecordsFromDrive().catch(() => null),
      ]);
      setIsSyncingDrive(false);

      if (emRes.success) {
        setEmergencySheets(emRes.sheets);
        if (!silent) {
          setDriveBanner({ type: 'success', message: emRes.message });
        }
      } else if (!silent) {
        if (emRes.needsConfig) {
          if (canAdmin()) {
            setIsEmergencyDriveModalOpen(true);
          } else {
            setDriveBanner({
              type: 'error',
              message: 'La conexión con Google Drive debe ser configurada por un Administrador.',
            });
          }
        } else {
          setDriveBanner({ type: 'error', message: emRes.message });
        }
      } else if (canAdmin() && emRes.message && !emRes.message.includes('Sin conexión')) {
        setDriveBanner({ type: 'error', message: emRes.message });
      }
      return;
    }

    const sstRes = await googleDriveService.syncSSTRecordsFromDrive();
    setIsSyncingDrive(false);

    if (sstRes.success) {
      if (!silent) {
        setDriveBanner({ type: 'success', message: sstRes.message });
      }
    } else if (!silent) {
      if (sstRes.needsConfig) {
        if (canAdmin()) {
          setIsUnifiedDriveModalOpen(true);
        } else {
          setDriveBanner({
            type: 'error',
            message: 'La conexión con Google Drive debe ser configurada por un Administrador.',
          });
        }
      } else {
        setDriveBanner({ type: 'error', message: sstRes.message });
      }
    }
  }, [isEmergencyModule, canAdmin]);

  // Auto-sync silently on module open or when Drive connection updates
  useEffect(() => {
    const syncIfConnected = () => {
      if (googleDriveService.isConnectedAutomatically()) {
        handleSyncModuleDrive(true);
      }
    };
    syncIfConnected();
    window.addEventListener('mg-sst-apps-script-updated', syncIfConnected);
    window.addEventListener('mg-sst-emergency-script-updated', syncIfConnected);
    return () => {
      window.removeEventListener('mg-sst-apps-script-updated', syncIfConnected);
      window.removeEventListener('mg-sst-emergency-script-updated', syncIfConnected);
    };
  }, [handleSyncModuleDrive]);

  // Switch back to Inspecciones automatically if navigated to a specific inspection form
  useEffect(() => {
    if (isEmergencyModule && activeSubMenuId) {
      setEmergencySection('inspecciones');
    }
  }, [isEmergencyModule, activeSubMenuId]);

  // Build unified tabs: official submenus + any extra sheets discovered in Drive workbook
  const moduleTabs = useMemo(() => {
    if (!isEmergencyModule) {
      return currentModule.submenus.map((sub) => ({
        ...sub,
        linkedSheet: undefined as EmergencySheetData | undefined,
      }));
    }

    const visibleSheets = emergencySheets.filter(
      (sh) => !storageService.isExcludedEmergencySheet(sh.sheetName)
    );

    const { matchedBySubId, unmatchedSheets } = matchEmergencySheetsToSubmenus(
      currentModule.submenus,
      visibleSheets
    );

    const baseTabs = currentModule.submenus.map((sub) => ({
      ...sub,
      linkedSheet: matchedBySubId[sub.id],
    }));

    const extraTabs = unmatchedSheets.map((sh, idx) => ({
      id: `drive-sheet-${sh.sheetName}`,
      menuId: EMERGENCY_MODULE_ID,
      nombre: sh.sheetName,
      descripcion: `Hoja vinculada desde Google Drive (${sh.headers.length} columnas).`,
      codigo: `DRIVE_${idx + 1}`,
      headerColor: idx % 2 === 0 ? 'bg-[#EA580C]' : 'bg-[#C2410C]',
      buttonColor: idx % 2 === 0 ? 'bg-[#EA580C] hover:bg-orange-700' : 'bg-[#C2410C] hover:bg-orange-800',
      formularioOficialPendiente: false,
      linkedSheet: sh,
    }));

    return [...baseTabs, ...extraTabs];
  }, [isEmergencyModule, currentModule.submenus, emergencySheets]);

  const activeTab =
    moduleTabs.find((s) => s.id === activeSubMenuId) || moduleTabs[0];
  const linkedSheet = activeTab?.linkedSheet;

  // Filter local SST records (used for non-emergency modules or when sheet is not yet synced)
  const filteredRecords = useMemo(() => {
    return records
      .filter((r) => {
        if (r.menuId !== currentModule.id) return false;
        if (activeTab && r.subMenuId !== activeTab.id) return false;
        const recSede = String(r.sedeId || '').trim().toUpperCase();
        if (user?.role !== 'admin' && user?.siteId && user.siteId !== 'TODAS') {
          if (recSede !== user.siteId.trim().toUpperCase()) return false;
        } else if (selectedSede !== 'TODAS') {
          if (recSede !== selectedSede.trim().toUpperCase()) return false;
        }
        if (selectedEstado !== 'TODOS' && r.estado !== selectedEstado) return false;
        if (search.trim()) {
          const query = search.toLowerCase();
          const matches =
            r.area.toLowerCase().includes(query) ||
            (r.nombreTrabajador && r.nombreTrabajador.toLowerCase().includes(query)) ||
            (r.cedulaTrabajador && r.cedulaTrabajador.includes(query)) ||
            r.observaciones.toLowerCase().includes(query);
          if (!matches) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const diff = parseDateTimestamp(b.fecha) - parseDateTimestamp(a.fecha);
        if (diff !== 0) return diff;
        return (
          parseDateTimestamp(b.updatedAt || b.createdAt) -
          parseDateTimestamp(a.updatedAt || a.createdAt)
        );
      });
  }, [records, currentModule.id, activeTab, selectedSede, selectedEstado, search, user]);

  // Filter synced Google Drive rows for active emergency sheet (sorted descending, newest first)
  const getFilteredEmergencyRows = useCallback(
    (sheet: EmergencySheetData | undefined, searchQuery: string) => {
      if (!sheet) return [];
      const sedeHeader = sheet.headers.find((h) => normalizeSheetKey(h).includes('sede'));
      const dateHeader =
        sheet.headers.find((h) => {
          const nh = normalizeSheetKey(h);
          return (
            nh === 'fecha' ||
            nh === 'fecha inspeccion' ||
            nh === 'fecha registro' ||
            nh === 'marca temporal' ||
            nh === 'timestamp'
          );
        }) || sheet.headers.find((h) => normalizeSheetKey(h).includes('fecha'));

      const effectiveSede =
        user?.role !== 'admin' && user?.siteId && user.siteId !== 'TODAS'
          ? user.siteId
          : selectedSede;

      return sheet.rows
        .filter((row) => {
          if (sedeHeader && effectiveSede && effectiveSede !== 'TODAS') {
            const rowSede = String(row.values[sedeHeader] || '').trim().toUpperCase();
            if (rowSede && rowSede !== effectiveSede.trim().toUpperCase()) {
              return false;
            }
          }
          if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            const anyMatch = Object.entries(row.values).some(
              ([k, v]) => !isIdHeader(k) && String(v || '').toLowerCase().includes(q)
            );
            if (!anyMatch) return false;
          }
          return true;
        })
        .sort((a, b) => {
          if (dateHeader) {
            const dateDiff =
              parseDateTimestamp(b.values[dateHeader]) -
              parseDateTimestamp(a.values[dateHeader]);
            if (dateDiff !== 0) return dateDiff;
          }
          return (b.rowNumber || 0) - (a.rowNumber || 0);
        });
    },
    [selectedSede, user]
  );

  const filteredEmergencyRows = useMemo(
    () => getFilteredEmergencyRows(linkedSheet, search),
    [linkedSheet, search, getFilteredEmergencyRows]
  );

  const visibleEmergencyHeaders = useMemo(
    () => (linkedSheet ? linkedSheet.headers.filter((h) => !isIdHeader(h)) : []),
    [linkedSheet]
  );

  const isExtintoresTab =
    isEmergencyModule &&
    (activeTab?.id === 'sub-em-1' ||
      (linkedSheet ? isExtintoresSheetName(linkedSheet.sheetName) : false) ||
      normalizeSheetKey(activeTab?.nombre || '').includes('extintor'));

  const extintorDateHeaders = useMemo(() => {
    if (!linkedSheet || !isExtintoresTab) {
      return { recargaHeader: '', proximaHeader: '' };
    }
    return {
      recargaHeader: linkedSheet.headers.find((h) => isFechaRecargaHeader(h)) || '',
      proximaHeader: linkedSheet.headers.find((h) => isFechaProximaRecargaHeader(h)) || '',
    };
  }, [linkedSheet, isExtintoresTab]);

  const getRowRechargeAlert = useCallback(
    (row: EmergencySheetRow): ExtintorRechargeAlert => {
      if (!isExtintoresTab) {
        return { status: 'none', daysRemaining: null, nextDateISO: '', label: '' };
      }
      const proximaVal = extintorDateHeaders.proximaHeader
        ? row.values[extintorDateHeaders.proximaHeader]
        : '';
      const recargaVal = extintorDateHeaders.recargaHeader
        ? row.values[extintorDateHeaders.recargaHeader]
        : '';
      return getExtintorRechargeAlert(proximaVal, recargaVal);
    },
    [isExtintoresTab, extintorDateHeaders]
  );

  const extintorAlertSummary = useMemo(() => {
    if (!isExtintoresTab) return { expired: 0, upcoming: 0 };
    if (linkedSheet) {
      let expired = 0;
      let upcoming = 0;
      filteredEmergencyRows.forEach((row) => {
        const alert = getRowRechargeAlert(row);
        if (alert.status === 'expired') expired += 1;
        else if (alert.status === 'upcoming') upcoming += 1;
      });
      return { expired, upcoming };
    }
    let expired = 0;
    let upcoming = 0;
    filteredRecords.forEach((rec) => {
      const alert = getExtintorRechargeAlert(
        rec.datosEspecificos?.fechaProximaRecarga,
        rec.datosEspecificos?.fechaRecarga
      );
      if (alert.status === 'expired') expired += 1;
      else if (alert.status === 'upcoming') upcoming += 1;
    });
    return { expired, upcoming };
  }, [isExtintoresTab, linkedSheet, filteredEmergencyRows, filteredRecords, getRowRechargeAlert]);

  const displayedEmergencyRows = useMemo(() => {
    if (!isExtintoresTab || !onlyRechargeAlerts) return filteredEmergencyRows;
    return filteredEmergencyRows.filter((row) => {
      const st = getRowRechargeAlert(row).status;
      return st === 'expired' || st === 'upcoming';
    });
  }, [isExtintoresTab, onlyRechargeAlerts, filteredEmergencyRows, getRowRechargeAlert]);

  const displayedFallbackRecords = useMemo(() => {
    if (!isExtintoresTab || !onlyRechargeAlerts) return filteredRecords;
    return filteredRecords.filter((rec) => {
      const st = getExtintorRechargeAlert(
        rec.datosEspecificos?.fechaProximaRecarga,
        rec.datosEspecificos?.fechaRecarga
      ).status;
      return st === 'expired' || st === 'upcoming';
    });
  }, [isExtintoresTab, onlyRechargeAlerts, filteredRecords]);

  useEffect(() => {
    setOnlyRechargeAlerts(false);
  }, [activeTab?.id]);

  const handleCreateNew = (targetTab = activeTab) => {
    if (isEmergencyModule && targetTab?.linkedSheet) {
      setEmergencyRowToEdit(null);
      setIsEmergencyFormOpen(true);
      return;
    }
    setRecordToEdit(null);
    setIsFormModalOpen(true);
  };

  const handleEditRecord = (rec: SSTRecord) => {
    setRecordToEdit(rec);
    setIsFormModalOpen(true);
  };

  const handleEditEmergencyRow = (row: EmergencySheetRow) => {
    setEmergencyRowToEdit(row);
    setIsEmergencyFormOpen(true);
  };

  const handleDelete = (id: string, code: string) => {
    setDeleteTarget({ id, code });
  };

  const handleDeleteEmergencyRow = (row: EmergencySheetRow) => {
    if (!linkedSheet) return;
    setDeleteTarget({
      id: row.rowId,
      code: row.rowId,
      emergencySheetName: linkedSheet.sheetName,
      rowNumber: row.rowNumber,
    });
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;

    if (deleteTarget.emergencySheetName) {
      const sheetName = deleteTarget.emergencySheetName;
      const rowId = deleteTarget.id;
      const rowNumber = deleteTarget.rowNumber;
      setDeleteTarget(null);

      storageService.deleteEmergencySheetRow(sheetName, rowId, rowNumber, {
        email: user?.email || 'admin@mgconsultores.com',
        name: user?.displayName || 'Administrador',
      });
      const remoteRes = await googleDriveService.deleteEmergencyRowFromDrive(
        sheetName,
        rowId,
        rowNumber
      );
      setDriveBanner({
        type: remoteRes.success ? 'success' : 'error',
        message: remoteRes.message,
      });
      return;
    }

    const targetRec = records.find((r) => r.id === deleteTarget.id);
    deleteRecord(deleteTarget.id);
    setDeleteTarget(null);

    if (targetRec && googleDriveService.isConnectedAutomatically()) {
      const remoteRes = await googleDriveService.deleteSSTRecordFromDrive(targetRec);
      setDriveBanner({
        type: remoteRes.success ? 'success' : 'error',
        message: remoteRes.message,
      });
    }
  };

  const getStatusBadge = (status: SSTRecordStatus) => {
    switch (status) {
      case 'CERRADO':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'EN_PROCESO':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'PENDIENTE':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-300';
    }
  };

  const renderRechargeBadge = (alert: ExtintorRechargeAlert) => {
    if (alert.status === 'expired') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 border border-red-300 text-red-800 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap">
          <AlertTriangle className="h-3 w-3 text-red-600 shrink-0" />
          <span>{alert.label}</span>
        </span>
      );
    }
    if (alert.status === 'upcoming') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 text-amber-900 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap">
          <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0" />
          <span>{alert.label}</span>
        </span>
      );
    }
    if (alert.status === 'ok') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap">
          <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
          <span>{alert.label}</span>
        </span>
      );
    }
    return <span className="text-slate-400 text-[10px]">Sin fecha</span>;
  };

  const renderEmergencyCell = (header: string, val: string, row?: EmergencySheetRow) => {
    const clean = String(val || '').trim();
    const nh = normalizeSheetKey(header);

    if (isExtintoresTab && isFechaProximaRecargaHeader(header)) {
      const recargaRaw =
        row && extintorDateHeaders.recargaHeader
          ? row.values[extintorDateHeaders.recargaHeader]
          : '';
      const alert = getExtintorRechargeAlert(clean, recargaRaw);
      const displayDate = clean || addOneYearISO(recargaRaw);
      if (!displayDate) return <span className="text-slate-300">—</span>;
      return (
        <div className="flex flex-col gap-1">
          <span className="font-semibold text-slate-800">{displayDate}</span>
          {(alert.status === 'expired' || alert.status === 'upcoming') && renderRechargeBadge(alert)}
        </div>
      );
    }

    if (isCompliancePercentageHeader(header)) {
      const evalCols = linkedSheet
        ? linkedSheet.headers.filter((h) =>
            isEvaluationHeader(h, linkedSheet.suggestions?.[h])
          )
        : [];
      const rowStats =
        row && evalCols.length > 0
          ? calculateComplianceStats(evalCols.map((eh) => row.values[eh]))
          : null;

      let pctNum: number | null = rowStats?.percentage ?? null;
      let pctText = rowStats?.formatted || '';

      if (pctNum === null && clean) {
        const parsed = parseFloat(clean.replace('%', '').replace(',', '.').trim());
        if (!Number.isNaN(parsed)) {
          const normalized =
            !clean.includes('%') && parsed >= 0 && parsed <= 1
              ? parsed * 100
              : parsed;
          pctNum = Math.round(normalized * 10) / 10;
          pctText = `${Number.isInteger(pctNum) ? pctNum : pctNum.toFixed(1)}%`;
        } else {
          pctText = clean;
        }
      }

      if (!pctText) return <span className="text-slate-300">—</span>;

      const badgeColor =
        pctNum === null
          ? 'bg-slate-100 text-slate-700 border-slate-300'
          : pctNum >= 90
          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
          : pctNum >= 70
          ? 'bg-amber-100 text-amber-800 border-amber-300'
          : 'bg-red-100 text-red-800 border-red-300';

      return (
        <span
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-black whitespace-nowrap ${badgeColor}`}
          title={
            rowStats && rowStats.evaluatedCount > 0
              ? `${rowStats.cumpleCount} / ${rowStats.evaluatedCount} ítems cumplen`
              : pctText
          }
        >
          {pctText}
        </span>
      );
    }

    if (!clean) return <span className="text-slate-300">—</span>;

    if (clean.startsWith('data:image') || clean.includes('Inspeccion_Emergencias_Images/')) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-bold text-blue-700">
          {nh.includes('firma') ? '✍️ Firma' : '📷 Foto'}
        </span>
      );
    }

    const upper = clean.toUpperCase();
    if (upper === 'BUENO' || upper === 'SI' || upper === 'CUMPLE' || upper === 'OPTIMO') {
      return (
        <span className="inline-flex rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold">
          {clean}
        </span>
      );
    }
    if (upper === 'MALO' || upper === 'NO' || upper === 'NO CUMPLE' || upper === 'CRITICO') {
      return (
        <span className="inline-flex rounded-full bg-red-100 text-red-800 px-2 py-0.5 text-[10px] font-bold">
          {clean}
        </span>
      );
    }
    if (upper === 'REGULAR' || upper === 'PENDIENTE') {
      return (
        <span className="inline-flex rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-bold">
          {clean}
        </span>
      );
    }
    if (nh.includes('sede')) {
      return (
        <span className="font-bold text-[#0A2958] bg-slate-100 px-1.5 py-0.5 rounded">
          {clean}
        </span>
      );
    }
    return <span className="text-slate-700">{clean}</span>;
  };

  const isEmergencyDriveConnected = googleDriveService.isEmergencyDriveConfigured();
  const isUnifiedDriveConnected = googleDriveService.isConnectedAutomatically();
  const activeCount = linkedSheet ? filteredEmergencyRows.length : filteredRecords.length;

  return (
    <div className="space-y-6">
      {/* Module Title Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0A2958] to-[#123970] p-6 text-white shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-white">{currentModule.nombre}</h1>
            <p className="mt-1 text-xs text-slate-200 max-w-2xl">
              {currentModule.descripcion}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            {canEdit() && (
              <button
                type="button"
                onClick={() => handleSyncModuleDrive(false)}
                disabled={isSyncingDrive}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 px-3.5 py-2.5 text-xs font-bold text-white transition-all cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${isSyncingDrive ? 'animate-spin' : ''}`} />
                <span>{isSyncingDrive ? 'Sincronizando...' : 'Sincronizar Drive'}</span>
              </button>
            )}

            {canAdmin() && (
              <button
                type="button"
                onClick={() =>
                  isEmergencyModule
                    ? setIsEmergencyDriveModalOpen(true)
                    : setIsUnifiedDriveModalOpen(true)
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 px-3.5 py-2.5 text-xs font-bold text-slate-950 shadow-md transition-all cursor-pointer"
              >
                <Link2 className="h-4 w-4" />
                <span>
                  {(isEmergencyModule ? isEmergencyDriveConnected : isUnifiedDriveConnected)
                    ? 'Configurar Drive'
                    : 'Conectar Drive'}
                </span>
              </button>
            )}

            {canEdit() && (!isEmergencyModule || emergencySection === 'inspecciones') && (
              <button
                type="button"
                onClick={() => handleCreateNew(activeTab)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#E60000] px-4 py-2.5 text-xs font-bold text-white shadow-md hover:bg-red-700 transition-all hover:scale-[1.02] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Nuevo Registro en {activeTab?.nombre}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Drive Sync Banner */}
      {driveBanner && (
        <div
          className={`rounded-xl border p-3.5 text-xs font-semibold flex items-center justify-between gap-3 ${
            driveBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {driveBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{driveBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setDriveBanner(null)}
            className="text-[11px] font-bold underline cursor-pointer"
          >
            Ocultar
          </button>
        </div>
      )}

      {/* Prompt to connect Plan Emergencias only for admin if Drive is not connected yet */}
      {isEmergencyModule && emergencySheets.length === 0 && canAdmin() && !isEmergencyDriveConnected && !isSyncingDrive && (
        <div className="rounded-xl border border-orange-200 bg-orange-50/80 p-4 text-xs text-orange-950 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <FileSpreadsheet className="h-5 w-5 text-[#EA580C] flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[#0A2958]">
                Vincula el archivo "Plan Emergencias" de Google Drive
              </p>
              <p className="text-slate-700 mt-0.5">
                Conecta tu Google Sheet para detectar automáticamente todas las hojas de Inspecciones (Salida Emergencias, Extintores, Cilindros de Gas, Camillas, Kit Derrames, Botiquines, etc.) y vincular cada pestaña con su formulario.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsEmergencyDriveModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] hover:bg-orange-700 px-4 py-2 text-xs font-bold text-white shadow-sm flex-shrink-0 cursor-pointer"
          >
            <Link2 className="h-4 w-4" />
            <span>Vincular Archivo Drive</span>
          </button>
        </div>
      )}

      {/* Three Sections for Plan Emergencias: Inspecciones, Brigada, COE */}
      {isEmergencyModule && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setEmergencySection('inspecciones')}
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-all cursor-pointer ${
              emergencySection === 'inspecciones'
                ? 'bg-[#0A2958] text-white border-[#0A2958] shadow-md ring-2 ring-[#EA580C]/40'
                : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  emergencySection === 'inspecciones'
                    ? 'bg-white/15 text-orange-300'
                    : 'bg-orange-50 text-[#EA580C] border border-orange-200'
                }`}
              >
                <ClipboardCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black uppercase tracking-wide">Inspecciones</div>
                <div
                  className={`text-[11px] truncate ${
                    emergencySection === 'inspecciones' ? 'text-slate-200' : 'text-slate-500'
                  }`}
                >
                  {moduleTabs.length} formularios operativos
                </div>
              </div>
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                emergencySection === 'inspecciones'
                  ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-300/30'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              }`}
            >
              Activo
            </span>
          </button>

          <button
            type="button"
            onClick={() => setEmergencySection('brigada')}
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-all cursor-pointer ${
              emergencySection === 'brigada'
                ? 'bg-[#0A2958] text-white border-[#0A2958] shadow-md ring-2 ring-amber-400/50'
                : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  emergencySection === 'brigada'
                    ? 'bg-white/15 text-amber-300'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                }`}
              >
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black uppercase tracking-wide">Brigada</div>
                <div
                  className={`text-[11px] truncate ${
                    emergencySection === 'brigada' ? 'text-slate-200' : 'text-slate-500'
                  }`}
                >
                  Brigada de emergencias
                </div>
              </div>
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                emergencySection === 'brigada'
                  ? 'bg-amber-400/20 text-amber-200 border border-amber-300/30'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              En construcción
            </span>
          </button>

          <button
            type="button"
            onClick={() => setEmergencySection('coe')}
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-all cursor-pointer ${
              emergencySection === 'coe'
                ? 'bg-[#0A2958] text-white border-[#0A2958] shadow-md ring-2 ring-amber-400/50'
                : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  emergencySection === 'coe'
                    ? 'bg-white/15 text-amber-300'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                }`}
              >
                <Radio className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black uppercase tracking-wide">COE</div>
                <div
                  className={`text-[11px] truncate ${
                    emergencySection === 'coe' ? 'text-slate-200' : 'text-slate-500'
                  }`}
                >
                  Comité Operativo de Emergencias
                </div>
              </div>
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                emergencySection === 'coe'
                  ? 'bg-amber-400/20 text-amber-200 border border-amber-300/30'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              En construcción
            </span>
          </button>
        </div>
      )}

      {/* Brigada & COE Active Under-Construction Panels */}
      {isEmergencyModule && (emergencySection === 'brigada' || emergencySection === 'coe') && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 shadow-xs text-center space-y-5 animate-in fade-in duration-200">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
            <Wrench className="w-8 h-8" />
          </div>

          <div className="flex items-center justify-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[11px] font-bold text-emerald-700">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Sección Activa
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-[11px] font-bold text-amber-800">
              <Wrench className="w-3.5 h-3.5" />
              En construcción
            </span>
          </div>

          <div className="max-w-xl mx-auto space-y-2">
            <h2 className="text-xl font-black text-[#0A2958]">
              {emergencySection === 'brigada'
                ? 'Brigada de Emergencias'
                : 'COE — Comité Operativo de Emergencias'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {emergencySection === 'brigada'
                ? 'Esta sección del Plan Emergencias se encuentra activa y en construcción para administrar la conformación de brigadistas por sede, capacitaciones, dotación e historial de simulacros.'
                : 'Esta sección del Plan Emergencias se encuentra activa y en construcción para gestionar la estructura de comando por sede, cadena de llamadas, Procedimientos Operativos Normalizados (PON) y actas de activación.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto text-left">
            {(emergencySection === 'brigada'
              ? [
                  {
                    title: 'Conformación por Sede',
                    desc: 'Registro de brigadistas activos vinculados al Maestro de Personal.',
                  },
                  {
                    title: 'Capacitación y Entrenamiento',
                    desc: 'Control de asistencia a prácticas contra incendio, evacuación y primeros auxilios.',
                  },
                  {
                    title: 'Simulacros y Dotación',
                    desc: 'Evaluación de tiempos de respuesta, actas y equipamiento asignado.',
                  },
                ]
              : [
                  {
                    title: 'Estructura de Comando',
                    desc: 'Roles de coordinación general, logística, comunicaciones y seguridad por sede.',
                  },
                  {
                    title: 'Cadena de Llamadas y PON',
                    desc: 'Directorio de contacto interno, entidades de socorro y protocolos por amenaza.',
                  },
                  {
                    title: 'Actas y Activaciones',
                    desc: 'Trazabilidad de reuniones del comité y seguimiento a planes de acción.',
                  },
                ]
            ).map((card) => (
              <div
                key={card.title}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1"
              >
                <div className="text-xs font-bold text-[#0A2958]">{card.title}</div>
                <div className="text-[11px] text-slate-600 leading-snug">{card.desc}</div>
              </div>
            ))}
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => setEmergencySection('inspecciones')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0A2958] hover:bg-[#123970] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Ir a Inspecciones ({moduleTabs.length} formularios)</span>
            </button>
          </div>
        </div>
      )}

      {/* Compact Inspection Form Dropdown Selector */}
      {(!isEmergencyModule || emergencySection === 'inspecciones') && (
        <>
      {moduleTabs.length > 1 && (() => {
        const activeIndex = Math.max(
          0,
          moduleTabs.findIndex((t) => t.id === activeTab?.id)
        );
        const getTabCount = (tab: (typeof moduleTabs)[number]) =>
          tab.linkedSheet
            ? getFilteredEmergencyRows(tab.linkedSheet, '').length
            : records.filter((r) => {
                if (r.subMenuId !== tab.id) return false;
                if (selectedSede !== 'TODAS') {
                  return (
                    String(r.sedeId || '').trim().toUpperCase() ===
                    selectedSede.trim().toUpperCase()
                  );
                }
                return true;
              }).length;

        const filteredTabs = formDropdownSearch.trim()
          ? moduleTabs.filter((t) =>
              normalizeSheetKey(t.nombre).includes(normalizeSheetKey(formDropdownSearch))
            )
          : moduleTabs;

        const goRelativeTab = (delta: number) => {
          const nextIdx = (activeIndex + delta + moduleTabs.length) % moduleTabs.length;
          onSelectSubMenu(moduleTabs[nextIdx].id);
          setIsFormDropdownOpen(false);
        };

        return (
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-xs">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              {/* Dropdown Selector */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Formulario de Inspección ({activeIndex + 1} de {moduleTabs.length})
                  </span>
                  {activeTab?.linkedSheet && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Drive: {activeTab.linkedSheet.sheetName}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2" ref={formDropdownRef}>
                  <div className="relative flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        setIsFormDropdownOpen((prev) => !prev);
                        setFormDropdownSearch('');
                      }}
                      aria-expanded={isFormDropdownOpen}
                      aria-haspopup="listbox"
                      className="w-full flex items-center justify-between gap-2 rounded-xl border border-slate-300 hover:border-[#0A2958] bg-slate-50/70 px-3.5 py-2.5 text-left transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#0A2958] text-white text-[11px] font-black shrink-0">
                          {activeIndex + 1}
                        </span>
                        <span className="text-xs sm:text-sm font-black text-[#0A2958] truncate">
                          {activeTab?.nombre}
                        </span>
                        <span className="rounded-full bg-[#0A2958]/10 text-[#0A2958] px-2 py-0.5 text-[10px] font-bold shrink-0">
                          {activeCount} reg.
                        </span>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-150 ${
                          isFormDropdownOpen ? 'rotate-180 text-[#0A2958]' : ''
                        }`}
                      />
                    </button>

                    {isFormDropdownOpen && (
                      <div className="absolute left-0 right-0 mt-1.5 z-30 rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                        <div className="p-2.5 border-b border-slate-100 bg-slate-50">
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                            <input
                              type="text"
                              value={formDropdownSearch}
                              onChange={(e) => setFormDropdownSearch(e.target.value)}
                              placeholder="Buscar formulario (ej. Extintores, Botiquín)..."
                              className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                            />
                          </div>
                        </div>

                        <div
                          role="listbox"
                          aria-label="Lista de formularios de inspección"
                          className="max-h-72 overflow-y-auto divide-y divide-slate-100"
                        >
                          {filteredTabs.length === 0 ? (
                            <div className="p-4 text-center text-xs text-slate-500">
                              No se encontraron formularios con "{formDropdownSearch}".
                            </div>
                          ) : (
                            filteredTabs.map((tab) => {
                              const isSelected = activeTab?.id === tab.id;
                              const count = getTabCount(tab);
                              const originalNum =
                                moduleTabs.findIndex((t) => t.id === tab.id) + 1;

                              return (
                                <button
                                  key={tab.id}
                                  type="button"
                                  role="option"
                                  aria-selected={isSelected}
                                  onClick={() => {
                                    onSelectSubMenu(tab.id);
                                    setIsFormDropdownOpen(false);
                                    setFormDropdownSearch('');
                                  }}
                                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                                    isSelected
                                      ? 'bg-[#0A2958] text-white font-bold'
                                      : 'text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span
                                      className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-black shrink-0 ${
                                        isSelected
                                          ? 'bg-white/20 text-white'
                                          : 'bg-slate-100 text-slate-600'
                                      }`}
                                    >
                                      {originalNum}
                                    </span>
                                    <span className="truncate font-semibold">
                                      {tab.nombre}
                                    </span>
                                    {tab.linkedSheet && (
                                      <span
                                        className={`h-2 w-2 rounded-full shrink-0 ${
                                          isSelected ? 'bg-emerald-300' : 'bg-emerald-500'
                                        }`}
                                        title={`Vinculado a hoja Drive "${tab.linkedSheet.sheetName}"`}
                                      />
                                    )}
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    <span
                                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                        isSelected
                                          ? 'bg-white/20 text-white'
                                          : 'bg-slate-100 text-slate-600'
                                      }`}
                                    >
                                      {count}
                                    </span>
                                    {isSelected && <Check className="w-3.5 h-3.5 text-emerald-300" />}
                                  </div>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Prev / Next Form Quick Switchers */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => goRelativeTab(-1)}
                      title="Formulario anterior"
                      className="p-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#0A2958] transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => goRelativeTab(1)}
                      title="Siguiente formulario"
                      className="p-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#0A2958] transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Active Form Description */}
              {activeTab?.descripcion && (
                <div className="lg:max-w-sm text-[11px] text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2 leading-relaxed">
                  {activeTab.descripcion}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Table View (Filters and Records) */}
      {(
        <div className="space-y-4">
          {activeTab?.formularioOficialPendiente && !linkedSheet && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold">
                  Submódulo: {activeTab.nombre} (Espacio de trabajo operativo listo)
                </p>
                <p className="text-amber-800">
                  Este submódulo opera con el motor estándar de registros SST (sede, área, supervisor, trabajador del maestro, evidencias fotográficas, observaciones y trazabilidad).
                </p>
              </div>
            </div>
          )}

          {/* Filter and Action Toolbar */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder={
                    linkedSheet
                      ? `Buscar en hoja "${linkedSheet.sheetName}" por cualquier columna...`
                      : `Buscar en ${activeTab?.nombre || 'este módulo'} (área, trabajador, hallazgo)...`
                  }
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedSede}
                  onChange={(e) => switchSite(e.target.value)}
                  disabled={user?.role !== 'admin'}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0A2958] disabled:bg-slate-100"
                >
                  <option value="TODAS">Todas las Sedes</option>
                  {INITIAL_SEDES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.codigo}
                    </option>
                  ))}
                </select>

                {!linkedSheet && (
                  <select
                    value={selectedEstado}
                    onChange={(e) => setSelectedEstado(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                  >
                    <option value="TODOS">Todos los Estados</option>
                    <option value="CERRADO">Cerrado</option>
                    <option value="EN_PROCESO">En Proceso</option>
                    <option value="PENDIENTE">Pendiente</option>
                    <option value="BORRADOR">Borrador</option>
                  </select>
                )}

                <button
                  type="button"
                  onClick={() =>
                    linkedSheet
                      ? exportService.exportEmergencySheetToExcel(
                          linkedSheet.sheetName,
                          visibleEmergencyHeaders,
                          filteredEmergencyRows
                        )
                      : exportService.exportRecordsToExcel(
                          filteredRecords,
                          `Reporte_${activeTab?.nombre}`
                        )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-xs cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Excel</span>
                </button>
              </div>
            </div>
          </div>

          {/* Extintores Recharge Alert Summary Banner */}
          {isExtintoresTab && (extintorAlertSummary.expired > 0 || extintorAlertSummary.upcoming > 0) && (
            <div
              className={`rounded-xl border p-3.5 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                extintorAlertSummary.expired > 0
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle
                  className={`h-5 w-5 shrink-0 ${
                    extintorAlertSummary.expired > 0 ? 'text-red-600' : 'text-amber-600'
                  }`}
                />
                <div>
                  <p className="font-bold">
                    Alerta de Recarga de Extintores
                  </p>
                  <p className="text-[11px]">
                    {extintorAlertSummary.expired > 0 && (
                      <span className="font-bold text-red-700 mr-2">
                        {extintorAlertSummary.expired} vencido(s).
                      </span>
                    )}
                    {extintorAlertSummary.upcoming > 0 && (
                      <span className="font-bold text-amber-800">
                        {extintorAlertSummary.upcoming} próximo(s) a recargar (≤ 30 días).
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOnlyRechargeAlerts((v) => !v)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer shrink-0 ${
                  onlyRechargeAlerts
                    ? 'bg-[#0A2958] text-white border-[#0A2958]'
                    : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {onlyRechargeAlerts ? 'Ver todos los extintores' : 'Filtrar solo alertas de recarga'}
              </button>
            </div>
          )}

          {/* Dynamic Drive Table when sheet is linked */}
          {linkedSheet ? (
            <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="overflow-x-auto overflow-y-auto max-h-[60vh]">
                <table
                  className="w-full text-left text-xs"
                  aria-label={`Registros de ${linkedSheet.sheetName}`}
                >
                  <thead className="bg-[#0A2958] text-white font-bold uppercase text-[10px] tracking-wider sticky top-0 z-10">
                    <tr>
                      {isExtintoresTab && (
                        <th scope="col" className="px-3.5 py-3 whitespace-nowrap">
                          Alerta Recarga
                        </th>
                      )}
                      {visibleEmergencyHeaders.map((h) => (
                        <th key={h} scope="col" className="px-3.5 py-3 whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                      {(canEdit() || canAdmin()) && (
                        <th scope="col" className="px-3.5 py-3 text-right whitespace-nowrap sticky right-0 z-20 bg-[#0A2958]">
                          Acciones
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {displayedEmergencyRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={
                            visibleEmergencyHeaders.length +
                            (isExtintoresTab ? 1 : 0) +
                            (canEdit() || canAdmin() ? 1 : 0)
                          }
                          className="p-8 text-center text-slate-500"
                        >
                          <FileSpreadsheet className="mx-auto h-10 w-10 text-slate-300 mb-2" />
                          <p className="font-semibold text-slate-700">
                            {onlyRechargeAlerts
                              ? 'No hay extintores próximos a recargar o vencidos.'
                              : `No hay registros en la hoja "${linkedSheet.sheetName}".`}
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {onlyRechargeAlerts
                              ? 'Desactiva el filtro de alertas para ver todos los registros.'
                              : `Haz clic en "Nuevo Registro en ${activeTab?.nombre}" para guardar directamente en esta hoja.`}
                          </p>
                        </td>
                      </tr>
                    ) : (
                      displayedEmergencyRows.map((row, rIdx) => {
                        const rowAlert = getRowRechargeAlert(row);
                        const rowBgClass =
                          rowAlert.status === 'expired'
                            ? 'bg-red-50/50 hover:bg-red-50/80'
                            : rowAlert.status === 'upcoming'
                            ? 'bg-amber-50/60 hover:bg-amber-50/90'
                            : 'hover:bg-slate-50/80';

                        return (
                          <tr
                            key={`${row.rowId}-${row.rowNumber || rIdx}`}
                            className={`${rowBgClass} transition-colors`}
                          >
                            {isExtintoresTab && (
                              <td className="px-3.5 py-3 whitespace-nowrap">
                                {renderRechargeBadge(rowAlert)}
                              </td>
                            )}
                            {visibleEmergencyHeaders.map((h) => (
                              <td
                                key={`${rIdx}-${h}`}
                                className="px-3.5 py-3 max-w-[220px] truncate"
                                title={row.values[h] || ''}
                              >
                                {renderEmergencyCell(h, row.values[h] || '', row)}
                              </td>
                            ))}

                            {(canEdit() || canAdmin()) && (
                              <td className="px-3.5 py-3 text-right whitespace-nowrap space-x-1 sticky right-0 bg-white/95">
                                {canEdit() && (
                                  <button
                                    type="button"
                                    onClick={() => handleEditEmergencyRow(row)}
                                    title="Editar registro en Drive"
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                    <span>Editar</span>
                                  </button>
                                )}
                                {canAdmin() && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteEmergencyRow(row)}
                                    title="Eliminar registro de la hoja (Solo Admin)"
                                    className="inline-flex items-center rounded-lg border border-red-200 bg-red-50 p-1 text-red-600 hover:bg-red-100 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* Standard SST Records Table fallback */
            <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="overflow-x-auto overflow-y-auto max-h-[60vh]">
                <table
                  className="w-full text-left text-xs"
                  aria-label={`Registros e inspecciones de ${activeTab?.nombre || 'SST'}`}
                >
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider sticky top-0 z-10">
                    <tr>
                      <th scope="col" className="px-4 py-3">Fecha</th>
                      {isExtintoresTab && (
                        <th scope="col" className="px-4 py-3">Próxima Recarga / Alerta</th>
                      )}
                      <th scope="col" className="px-4 py-3">Sede & Área</th>
                      <th scope="col" className="px-4 py-3">Trabajador / Sujeto</th>
                      <th scope="col" className="px-4 py-3">Observaciones / Hallazgo</th>
                      <th scope="col" className="px-4 py-3">Estado</th>
                      <th scope="col" className="px-4 py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {displayedFallbackRecords.length === 0 ? (
                      <tr>
                        <td colSpan={isExtintoresTab ? 7 : 6} className="p-8 text-center text-slate-500">
                          <FileText className="mx-auto h-10 w-10 text-slate-300 mb-2" />
                          <p className="font-semibold text-slate-700">
                            {onlyRechargeAlerts
                              ? 'No hay extintores próximos a recargar o vencidos.'
                              : `No hay registros en ${activeTab?.nombre}.`}
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {onlyRechargeAlerts
                              ? 'Desactiva el filtro de alertas para ver todos los registros.'
                              : 'Haz clic en "Nuevo Registro" para diligenciar el formato.'}
                          </p>
                        </td>
                      </tr>
                    ) : (
                      displayedFallbackRecords.map((rec) => {
                        const recAlert = isExtintoresTab
                          ? getExtintorRechargeAlert(
                              rec.datosEspecificos?.fechaProximaRecarga,
                              rec.datosEspecificos?.fechaRecarga
                            )
                          : null;
                        const recRowBg =
                          recAlert?.status === 'expired'
                            ? 'bg-red-50/50 hover:bg-red-50/80'
                            : recAlert?.status === 'upcoming'
                            ? 'bg-amber-50/60 hover:bg-amber-50/90'
                            : 'hover:bg-slate-50/80';

                        return (
                        <tr key={rec.id} className={`${recRowBg} transition-colors`}>
                          <td className="px-4 py-3 text-slate-700 font-semibold whitespace-nowrap">
                            {rec.fecha}
                          </td>
                          {isExtintoresTab && (
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="flex flex-col gap-1">
                                {recAlert?.nextDateISO && (
                                  <span className="font-semibold text-slate-800">
                                    {recAlert.nextDateISO}
                                  </span>
                                )}
                                {recAlert && renderRechargeBadge(recAlert)}
                              </div>
                            </td>
                          )}
                          <td className="px-4 py-3">
                            <span className="font-bold text-[#0A2958] bg-slate-100 px-1.5 py-0.5 rounded mr-1">
                              {rec.sedeId}
                            </span>
                            <span className="text-slate-700">{rec.area}</span>
                          </td>
                          <td className="px-4 py-3">
                            {rec.nombreTrabajador ? (
                              <div>
                                <div className="font-bold text-slate-800">{rec.nombreTrabajador}</div>
                                <div className="text-[10px] text-slate-600">C.C. {rec.cedulaTrabajador}</div>
                              </div>
                            ) : (
                              <span className="text-slate-400 italic">Inspección general de área</span>
                            )}
                          </td>
                          <td className="px-4 py-3 max-w-xs">
                            <p className="truncate text-slate-700 font-medium">{rec.observaciones}</p>
                            {rec.evidencias && rec.evidencias.length > 0 && (
                              <span className="inline-block mt-0.5 text-[10px] text-blue-600 font-semibold">
                                📷 {rec.evidencias.length} evidencias adjuntas
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${getStatusBadge(
                                  rec.estado
                                )}`}
                              >
                                {rec.estado}
                              </span>
                              {isEmergencyModule &&
                                (() => {
                                  const evalObj = rec.datosEspecificos?.evaluacionChecklist;
                                  const stats =
                                    evalObj && typeof evalObj === 'object'
                                      ? calculateComplianceStats(
                                          Object.values(evalObj) as Array<string | undefined>
                                        )
                                      : null;
                                  const pctVal =
                                    stats && stats.evaluatedCount > 0
                                      ? stats.formatted
                                      : String(
                                          rec.datosEspecificos?.porcentajeCumplimiento || ''
                                        );
                                  if (!pctVal) return null;
                                  const num = stats?.percentage ?? parseFloat(pctVal);
                                  const badgeStyle =
                                    Number.isNaN(num) || num === null
                                      ? 'bg-slate-100 text-slate-700 border-slate-300'
                                      : num >= 90
                                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                      : num >= 70
                                      ? 'bg-amber-100 text-amber-800 border-amber-300'
                                      : 'bg-red-100 text-red-800 border-red-300';
                                  return (
                                    <span
                                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-black ${badgeStyle}`}
                                    >
                                      {pctVal} Cumplimiento
                                    </span>
                                  );
                                })()}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              onClick={() => exportService.generateRecordPDF(rec)}
                              title="Descargar PDF Oficial con membrete de MG Consultores"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-[#0A2958] hover:bg-blue-50 hover:border-blue-200 transition-colors cursor-pointer"
                            >
                              <FileText className="h-3.5 w-3.5 text-[#E60000]" />
                              <span>PDF</span>
                            </button>

                            {canEdit() && (
                              <button
                                type="button"
                                onClick={() => handleEditRecord(rec)}
                                title="Editar registro"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                <span>Editar</span>
                              </button>
                            )}

                            {canAdmin() && (
                              <button
                                type="button"
                                onClick={() => handleDelete(rec.id, rec.numeroRegistro)}
                                title="Eliminar registro (Solo Admin)"
                                className="inline-flex items-center rounded-lg border border-red-200 bg-red-50 p-1 text-red-600 hover:bg-red-100 transition-colors cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
        </>
      )}

      {/* Standard Dynamic SST Form Modal */}
      <DynamicSSTFormModal
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        recordToEdit={recordToEdit}
        initialMenuId={moduleId}
        initialSubMenuId={activeTab?.id || activeSubMenuId}
        onSaved={(_rec, driveResult) => {
          if (driveResult) {
            setDriveBanner({
              type: driveResult.success ? 'success' : 'error',
              message: driveResult.message,
            });
          }
        }}
      />

      {/* Unified Drive Connection Modal for Standard SST Modules (Admin only) */}
      {!isEmergencyModule && canAdmin() && (
        <AppsScriptConnectionModal
          isOpen={isUnifiedDriveModalOpen}
          onClose={() => setIsUnifiedDriveModalOpen(false)}
          onConnected={(message) => {
            setDriveBanner({ type: 'success', message });
            handleSyncModuleDrive(true);
          }}
        />
      )}

      {/* Google Drive Emergency Connection Modal (Admin only) */}
      {isEmergencyModule && canAdmin() && (
        <EmergencyDriveConnectionModal
          isOpen={isEmergencyDriveModalOpen}
          onClose={() => setIsEmergencyDriveModalOpen(false)}
          onSynced={(sheets, message) => {
            setEmergencySheets(sheets);
            setDriveBanner({ type: 'success', message });
          }}
        />
      )}

      {/* Dynamic Emergency Sheet Form Modal (1-to-1 with Drive Sheet) */}
      {isEmergencyModule && (
        <EmergencySheetFormModal
          isOpen={isEmergencyFormOpen}
          onClose={() => setIsEmergencyFormOpen(false)}
          sheet={linkedSheet || null}
          rowToEdit={emergencyRowToEdit}
          onSaved={(message) => {
            setDriveBanner({ type: 'success', message });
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
                <p className="text-[11px] text-red-700">Esta acción quedará registrada en la auditoría.</p>
              </div>
            </div>
            <div className="p-5 text-xs text-slate-700">
              ¿Está seguro de eliminar este registro
              {deleteTarget.emergencySheetName
                ? ` de la hoja "${deleteTarget.emergencySheetName}"`
                : ''}
              ?
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl bg-[#E60000] hover:bg-red-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                Sí, Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
