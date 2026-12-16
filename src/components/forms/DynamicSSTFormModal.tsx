import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Save,
  Upload,
  AlertTriangle,
  FileText,
  Camera,
  Trash2,
  CheckCircle,
  Loader2,
  Calendar,
  Plus,
  ListPlus,
  AlertCircle,
  UserPlus,
  UserCheck,
} from 'lucide-react';
import { useSST } from '../../context/SSTContext';
import { useAuth } from '../../context/AuthContext';
import { INITIAL_SEDES, SST_MODULES } from '../../config/constants';
import { CHECKLIST_STANDARDS } from '../../config/checklistStandards';
import { CATALOGO_AREAS } from '../../types/epp';
import { storageService } from '../../services/storageService';
import { googleDriveService } from '../../services/googleDriveService';
import { offlineSyncService } from '../../services/offlineSyncService';
import { SSTRecord, SSTRecordStatus, EvidenciaArchivo } from '../../types';
import { EmergencyResponsableSST } from '../../types/emergency';
import {
  addOneYearISO,
  calculateComplianceStats,
  getExtintorRechargeAlert,
  normalizeCumpleValue,
} from '../../utils/emergencyHelpers';

interface DynamicSSTFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  recordToEdit?: SSTRecord | null;
  initialMenuId?: string;
  initialSubMenuId?: string;
  onSaved: (
    record: SSTRecord,
    driveSyncResult?: { success: boolean; message: string; needsConfig?: boolean }
  ) => void;
}

const EMERGENCY_MODULE_ID = 'd19d30b0';
const EXTINTORES_SUBMENU_ID = 'sub-em-1';

export const DynamicSSTFormModal: React.FC<DynamicSSTFormModalProps> = ({
  isOpen,
  onClose,
  recordToEdit,
  initialMenuId,
  initialSubMenuId,
  onSaved,
}) => {
  const { saveRecord } = useSST();
  const { user, activeSiteId } = useAuth();

  const defaultModule = SST_MODULES.find((m) => m.id === initialMenuId) || SST_MODULES[0];
  const defaultSub =
    defaultModule.submenus.find((s) => s.id === initialSubMenuId) || defaultModule.submenus[0];

  const [menuId, setMenuId] = useState<string>(defaultModule.id);
  const [subMenuId, setSubMenuId] = useState<string>(defaultSub.id);
  const [sedeId, setSedeId] = useState<string>(activeSiteId !== 'TODAS' ? activeSiteId : 'MG-MG');
  const [area, setArea] = useState<string>('Operaciones');
  const [fecha, setFecha] = useState<string>(new Date().toISOString().split('T')[0]);
  const [estado, setEstado] = useState<SSTRecordStatus>('EN_PROCESO');
  const [observaciones, setObservaciones] = useState<string>('');
  const [hallazgos, setHallazgos] = useState<string>('');
  const [planesAccionOptions, setPlanesAccionOptions] = useState<string[]>(() =>
    storageService.getPlanesAccion()
  );
  const [isManagingPlanesAccion, setIsManagingPlanesAccion] = useState(false);
  const [newPlanAccion, setNewPlanAccion] = useState('');
  const [planAccionError, setPlanAccionError] = useState<string | null>(null);
  const [accionesPropuestas, setAccionesPropuestas] = useState<string>('');
  const [evidencias, setEvidencias] = useState<EvidenciaArchivo[]>([]);
  const [evaluacionChecklist, setEvaluacionChecklist] = useState<
    Record<string, 'Cumple' | 'No Cumple'>
  >({});
  const [fechaRecarga, setFechaRecarga] = useState<string>('');
  const [responsableInspeccion, setResponsableInspeccion] = useState<string>('');
  const loadFallbackResponsables = (): EmergencyResponsableSST[] => {
    const fromDrive = storageService.getEmergencyResponsables();
    if (fromDrive.length > 0) return fromDrive;
    return storageService.getSSTResponsables().map((item) => ({
      nombre: item.nombre,
      sedeId: item.sedeId,
      cargo: 'Responsable SST',
    }));
  };

  const [allResponsablesSST, setAllResponsablesSST] = useState<EmergencyResponsableSST[]>(() =>
    loadFallbackResponsables()
  );
  const [isManagingResponsables, setIsManagingResponsables] = useState(false);
  const [newResponsableName, setNewResponsableName] = useState('');
  const [responsableManagerError, setResponsableManagerError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const refreshResp = () => {
      setAllResponsablesSST(loadFallbackResponsables());
      setPlanesAccionOptions(storageService.getPlanesAccion());
    };
    refreshResp();
    window.addEventListener('mg-sst-data-change', refreshResp);
    return () => window.removeEventListener('mg-sst-data-change', refreshResp);
  }, [isOpen]);

  const isAdmin = user?.role === 'admin';
  const lockedSiteId =
    !isAdmin && user?.siteId && user.siteId !== 'TODAS' ? user.siteId.trim() : null;
  const scopedSiteId =
    lockedSiteId || (activeSiteId && activeSiteId !== 'TODAS' ? activeSiteId.trim() : '');

  const availableSedes = scopedSiteId
    ? INITIAL_SEDES.filter((s) => s.id.toUpperCase() === scopedSiteId.toUpperCase())
    : INITIAL_SEDES;

  const isEmergencyModule = menuId === EMERGENCY_MODULE_ID;
  const isExtintores = isEmergencyModule && subMenuId === EXTINTORES_SUBMENU_ID;
  const effectiveLoggedSede = lockedSiteId || sedeId;

  const extintoresResponsables = useMemo(() => {
    if (!isExtintores) return [];
    const resolvedTarget = storageService.resolveEmergencySedeCode(effectiveLoggedSede).toUpperCase();
    if (!resolvedTarget || resolvedTarget === 'TODAS') {
      return allResponsablesSST;
    }
    return allResponsablesSST.filter((item) => {
      const itemSede = storageService
        .resolveEmergencySedeCode(item.sedeId || item.sedeRaw || '')
        .toUpperCase();
      return itemSede === resolvedTarget || itemSede === 'TODAS' || !itemSede;
    });
  }, [isExtintores, effectiveLoggedSede, allResponsablesSST]);

  const emergencyChecklistItems = useMemo(
    () => (isEmergencyModule ? CHECKLIST_STANDARDS[subMenuId] || [] : []),
    [isEmergencyModule, subMenuId]
  );

  const hasNoCumple = useMemo(
    () => Object.values(evaluacionChecklist).some((v) => v === 'No Cumple'),
    [evaluacionChecklist]
  );

  const complianceStats = useMemo(
    () => calculateComplianceStats(Object.values(evaluacionChecklist)),
    [evaluacionChecklist]
  );

  const fechaProximaRecarga = useMemo(
    () => (isExtintores ? addOneYearISO(fechaRecarga) : ''),
    [isExtintores, fechaRecarga]
  );

  const extintorAlert = useMemo(
    () => (isExtintores ? getExtintorRechargeAlert(fechaProximaRecarga, fechaRecarga) : null),
    [isExtintores, fechaProximaRecarga, fechaRecarga]
  );

  useEffect(() => {
    if (recordToEdit) {
      setMenuId(recordToEdit.menuId);
      setSubMenuId(recordToEdit.subMenuId);
      setSedeId(lockedSiteId || recordToEdit.sedeId);
      setArea(recordToEdit.area);
      setFecha(recordToEdit.fecha);
      setEstado(recordToEdit.estado);
      setObservaciones(recordToEdit.observaciones || '');
      setHallazgos(recordToEdit.hallazgos || '');
      setAccionesPropuestas(recordToEdit.accionesPropuestas || '');
      setEvidencias(recordToEdit.evidencias || []);

      const savedEval = recordToEdit.datosEspecificos?.evaluacionChecklist;
      if (savedEval && typeof savedEval === 'object') {
        const normalized: Record<string, 'Cumple' | 'No Cumple'> = {};
        Object.entries(savedEval).forEach(([k, v]) => {
          const norm = normalizeCumpleValue(String(v));
          if (norm) normalized[k] = norm;
        });
        setEvaluacionChecklist(normalized);
      } else {
        setEvaluacionChecklist({});
      }
      setFechaRecarga(String(recordToEdit.datosEspecificos?.fechaRecarga || ''));
      setResponsableInspeccion(recordToEdit.responsableRegistro || '');
    } else {
      const m = SST_MODULES.find((mod) => mod.id === initialMenuId) || SST_MODULES[0];
      const s = m.submenus.find((sub) => sub.id === initialSubMenuId) || m.submenus[0];
      const initSede = scopedSiteId || 'MG-MG';
      setMenuId(m.id);
      setSubMenuId(s.id);
      setSedeId(initSede);
      setArea('Operaciones');
      setFecha(new Date().toISOString().split('T')[0]);
      setEstado('EN_PROCESO');
      setObservaciones('');
      setHallazgos('');
      setAccionesPropuestas('');
      setEvidencias([]);
      setEvaluacionChecklist({});
      setFechaRecarga('');

      const sedeResp = storageService.getEmergencyResponsablesBySede(lockedSiteId || initSede);
      if (m.id === EMERGENCY_MODULE_ID && s.id === EXTINTORES_SUBMENU_ID && sedeResp.length > 0) {
        const matched = sedeResp.find(
          (r) => r.nombre.trim().toUpperCase() === String(user?.displayName || '').trim().toUpperCase()
        );
        setResponsableInspeccion(matched ? matched.nombre : sedeResp.length === 1 ? sedeResp[0].nombre : '');
      } else {
        setResponsableInspeccion(user?.displayName || 'Responsable SST');
      }
    }
    setIsManagingPlanesAccion(false);
    setNewPlanAccion('');
    setPlanAccionError(null);
    setIsManagingResponsables(false);
    setNewResponsableName('');
    setResponsableManagerError(null);
    setErrorMsg(null);
  }, [recordToEdit, initialMenuId, initialSubMenuId, activeSiteId, lockedSiteId, scopedSiteId, isOpen, user]);

  const currentModule = SST_MODULES.find((m) => m.id === menuId) || SST_MODULES[0];
  const currentSub =
    currentModule.submenus.find((s) => s.id === subMenuId) || currentModule.submenus[0];

  const handleAddResponsableInspeccion = () => {
    const res = storageService.addInspectionResponsable(
      effectiveLoggedSede,
      newResponsableName,
      'Responsable SST',
      {
        email: user?.email || 'sst@mgconsultores.com',
        name: user?.displayName || 'Responsable SST',
      }
    );
    if (!res.added || !res.item) {
      setResponsableManagerError(res.error || 'No se pudo agregar el responsable.');
      return;
    }
    setAllResponsablesSST(loadFallbackResponsables());
    setResponsableInspeccion(res.item.nombre);
    setNewResponsableName('');
    setResponsableManagerError(null);
  };

  const handleDeleteResponsableInspeccion = (resp: EmergencyResponsableSST) => {
    const targetSede = resp.sedeId || effectiveLoggedSede;
    const removed = storageService.deleteInspectionResponsable(targetSede, resp.nombre, {
      email: user?.email || 'sst@mgconsultores.com',
      name: user?.displayName || 'Responsable SST',
    });
    if (!removed) return;
    setAllResponsablesSST(loadFallbackResponsables());
    if (
      responsableInspeccion.trim().toUpperCase() === resp.nombre.trim().toUpperCase()
    ) {
      setResponsableInspeccion('');
    }
    setResponsableManagerError(null);
  };

  const handleAddPlanAccionOption = () => {
    const res = storageService.addPlanAccion(newPlanAccion, {
      email: user?.email || 'sst@mgconsultores.com',
      name: user?.displayName || 'Responsable SST',
    });
    if (!res.added || !res.item) {
      setPlanAccionError(res.error || 'No se pudo agregar la opción.');
      return;
    }
    setPlanesAccionOptions(res.options);
    setHallazgos(res.item);
    setNewPlanAccion('');
    setPlanAccionError(null);
  };

  const handleDeletePlanAccionOption = (option: string) => {
    const updated = storageService.deletePlanAccion(option, {
      email: user?.email || 'sst@mgconsultores.com',
      name: user?.displayName || 'Responsable SST',
    });
    setPlanesAccionOptions(updated);
    if (hallazgos.trim().toLowerCase() === option.trim().toLowerCase()) {
      setHallazgos('');
    }
    setPlanAccionError(null);
  };

  const handleChecklistEvalChange = (itemId: string, val: 'Cumple' | 'No Cumple') => {
    setEvaluacionChecklist((prev) => ({ ...prev, [itemId]: val }));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((f) => {
      if (f.size > 8 * 1024 * 1024) {
        setErrorMsg(`El archivo ${f.name} supera el límite de 8 MB.`);
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const rawUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!rawUrl) return;

        const addEvidence = (finalUrl: string) => {
          const item: EvidenciaArchivo = {
            id: 'ev-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
            nombre: f.name,
            tipo: f.type.startsWith('image/') ? 'image/jpeg' : f.type || 'application/octet-stream',
            url: finalUrl,
            tamanoKb: Math.max(1, Math.round((finalUrl.length * 0.75) / 1024)),
            fecha: new Date().toISOString().split('T')[0],
          };
          setEvidencias((prev) => [...prev, item]);
        };

        if (f.type.startsWith('image/')) {
          const img = new Image();
          img.onerror = () => addEvidence(rawUrl);
          img.onload = () => {
            const maxSide = 960;
            let { width, height } = img;
            if (width > maxSide || height > maxSide) {
              if (width > height) {
                height = Math.round((height * maxSide) / width);
                width = maxSide;
              } else {
                width = Math.round((width * maxSide) / height);
                height = maxSide;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              addEvidence(rawUrl);
              return;
            }
            ctx.drawImage(img, 0, 0, width, height);
            addEvidence(canvas.toDataURL('image/jpeg', 0.72));
          };
          img.src = rawUrl;
        } else {
          addEvidence(rawUrl);
        }
      };
      reader.readAsDataURL(f);
    });
    e.target.value = '';
  };

  const removeEvidence = (id: string) => {
    setEvidencias((prev) => prev.filter((ev) => ev.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    if (isEmergencyModule && emergencyChecklistItems.length > 0) {
      const unanswered = emergencyChecklistItems.filter((item) => !evaluacionChecklist[item.id]);
      if (unanswered.length > 0) {
        setErrorMsg('Por favor evalúa todos los criterios con Cumple o No Cumple.');
        return;
      }
    }

    setIsSaving(true);
    setErrorMsg(null);

    const correlative = Math.floor(100 + Math.random() * 900);
    const prefix = currentSub.codigo || 'SST';
    const numeroRegistro =
      recordToEdit?.numeroRegistro || `${prefix}-${new Date().getFullYear()}-${correlative}`;

    const finalEvidencias = evidencias;

    const datosEspecificos = isEmergencyModule
      ? {
          ...(recordToEdit?.datosEspecificos || {}),
          evaluacionChecklist,
          porcentajeCumplimiento: complianceStats.formatted,
          ...(isExtintores
            ? {
                fechaRecarga,
                fechaProximaRecarga,
              }
            : {}),
        }
      : recordToEdit?.datosEspecificos;

    const newRecord: SSTRecord = {
      id: recordToEdit?.id || 'rec-' + Date.now(),
      numeroRegistro,
      menuId,
      subMenuId,
      moduloNombre: currentModule.nombre,
      subModuloNombre: currentSub.nombre,
      fecha,
      sedeId: lockedSiteId || sedeId,
      area,
      supervisor: recordToEdit?.supervisor || undefined,
      cedulaTrabajador: recordToEdit?.cedulaTrabajador || undefined,
      nombreTrabajador: recordToEdit?.nombreTrabajador || undefined,
      puestoTrabajador: recordToEdit?.puestoTrabajador || undefined,
      responsableRegistro:
        (isExtintores && responsableInspeccion.trim()) || user?.displayName || 'Responsable SST',
      responsableEmail: user?.email || 'sst@mgconsultores.com',
      estado,
      observaciones: observaciones.trim(),
      hallazgos: hallazgos || undefined,
      accionesPropuestas: accionesPropuestas || undefined,
      evidencias: finalEvidencias,
      datosEspecificos,
      createdAt: recordToEdit?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: recordToEdit?.createdBy || user?.email || 'sistema',
    };

    try {
      saveRecord(newRecord);
      const isDriveReady = googleDriveService.isConnectedAutomatically();
      const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
      onSaved(
        newRecord,
        isDriveReady
          ? {
              success: true,
              message: isOffline
                ? `Registro guardado en caché local en "${currentSub.nombre}" (sin internet). Se enviará a Drive al volver la red.`
                : `Registro guardado en "${currentSub.nombre}". Enviando a Google Drive...`,
            }
          : undefined
      );
      onClose();

      if (isDriveReady) {
        if (isOffline) {
          offlineSyncService.enqueueSSTRecord(newRecord);
          return;
        }
        googleDriveService
          .saveSSTRecordToDrive(newRecord)
          .then((driveResult) => {
            if (!driveResult.success) {
              offlineSyncService.enqueueSSTRecord(newRecord);
            }
            onSaved(newRecord, driveResult.success
              ? driveResult
              : {
                  success: true,
                  message: `Guardado en caché local. Se reintentará sincronizar con Drive al tener conexión.`,
                }
            );
          })
          .catch(() => {
            offlineSyncService.enqueueSSTRecord(newRecord);
            onSaved(newRecord, {
              success: true,
              message: `Guardado en caché local (sin conexión). Se enviará a Drive al restablecer la red.`,
            });
          });
      }
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-3xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-[#0A2958] px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-600/30 border border-red-500/40 text-white">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">
                {recordToEdit ? 'Editar Registro Operativo SST' : 'Nuevo Registro Operativo SST'}
              </h2>
              <p className="text-xs text-slate-300">
                {currentModule.nombre} ➔ {currentSub.nombre}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Notice of Form Architecture */}
        {currentSub.formularioOficialPendiente && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 py-2.5 text-xs text-amber-900 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 flex-shrink-0" />
              <span>
                <strong>Estructura oficial extensible:</strong> Módulo preparado con campos maestros estándar. Los formatos específicos de SST se integrarán según la entrega oficial.
              </span>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-2 font-medium">
              <AlertTriangle className="h-4 w-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Module & Submenu Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-100">
            <div>
              <label htmlFor="field-menu-id" className="block font-bold text-[#0A2958] mb-1">
                Módulo SST:
              </label>
              <select
                id="field-menu-id"
                value={menuId}
                disabled={Boolean(initialMenuId)}
                onChange={(e) => {
                  const mId = e.target.value;
                  setMenuId(mId);
                  const m = SST_MODULES.find((mod) => mod.id === mId);
                  if (m && m.submenus[0]) {
                    setSubMenuId(m.submenus[0].id);
                  }
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0A2958] disabled:bg-slate-100"
              >
                {SST_MODULES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="field-submenu-id" className="block font-bold text-[#0A2958] mb-1">
                Submódulo / Proceso:
              </label>
              <select
                id="field-submenu-id"
                value={subMenuId}
                onChange={(e) => {
                  setSubMenuId(e.target.value);
                  setEvaluacionChecklist({});
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
              >
                {currentModule.submenus.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Date, Sede, Area, Status */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="field-fecha" className="block font-bold text-slate-700 mb-1">
                Fecha:
              </label>
              <input
                id="field-fecha"
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-slate-800 focus:ring-2 focus:ring-[#0A2958]"
                required
              />
            </div>

            <div>
              <label htmlFor="field-sede" className="block font-bold text-slate-700 mb-1">
                Sede:
              </label>
              <select
                id="field-sede"
                value={sedeId}
                onChange={(e) => setSedeId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-semibold text-slate-800 focus:ring-2 focus:ring-[#0A2958] disabled:bg-slate-100"
                disabled={Boolean(lockedSiteId)}
              >
                {(availableSedes.length > 0 ? availableSedes : INITIAL_SEDES).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.codigo}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="field-area" className="block font-bold text-slate-700 mb-1">
                Área / Sección:
              </label>
              <input
                id="field-area"
                type="text"
                list="sst-areas-list"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="Ej. MIPE, GYPSO, Poscosecha"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-slate-800 focus:ring-2 focus:ring-[#0A2958]"
                required
              />
              <datalist id="sst-areas-list">
                {Array.from(new Set([...storageService.getAreas(), ...CATALOGO_AREAS])).map((ar) => (
                  <option key={ar} value={ar} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="field-estado" className="block font-bold text-slate-700 mb-1">
                Estado:
              </label>
              <select
                id="field-estado"
                value={estado}
                onChange={(e) => setEstado(e.target.value as SSTRecordStatus)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-bold text-slate-800 focus:ring-2 focus:ring-[#0A2958]"
              >
                <option value="BORRADOR">Borrador</option>
                <option value="PENDIENTE">Pendiente</option>
                <option value="EN_PROCESO">En Proceso</option>
                <option value="CERRADO">Cerrado</option>
              </select>
            </div>
          </div>

          {/* Extintores Recharge Dates (+1 Year Auto-Calculation) & Responsable Inspección */}
          {isExtintores && (
            <div className="space-y-3 rounded-xl border border-orange-200 bg-orange-50/50 p-3.5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="field-responsable-ext" className="block font-bold text-[#0A2958]">
                    Responsable Inspección:
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                      Responsables_SST ({effectiveLoggedSede})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsManagingResponsables((prev) => !prev);
                        setResponsableManagerError(null);
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border transition-colors cursor-pointer ${
                        isManagingResponsables
                          ? 'bg-[#0A2958] text-white border-[#0A2958]'
                          : 'bg-white text-[#0A2958] border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{isManagingResponsables ? 'Cerrar' : 'Agregar / Eliminar'}</span>
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <select
                    id="field-responsable-ext"
                    value={responsableInspeccion}
                    onChange={(e) => setResponsableInspeccion(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 font-semibold text-slate-800 focus:ring-2 focus:ring-[#0A2958]"
                  >
                    <option value="">
                      {extintoresResponsables.length > 0
                        ? 'Seleccionar responsable de inspección...'
                        : `Sin responsables en ${effectiveLoggedSede} — usa "Agregar / Eliminar"`}
                    </option>
                    {responsableInspeccion &&
                      !extintoresResponsables.some(
                        (r) =>
                          r.nombre.trim().toUpperCase() ===
                          responsableInspeccion.trim().toUpperCase()
                      ) && <option value={responsableInspeccion}>{responsableInspeccion}</option>}
                    {extintoresResponsables.map((resp) => (
                      <option key={`${resp.sedeId}-${resp.nombre}`} value={resp.nombre}>
                        {resp.nombre}
                        {resp.cargo ? ` — ${resp.cargo}` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {isManagingResponsables && (
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5 space-y-2 shadow-xs">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newResponsableName}
                        onChange={(e) => {
                          setNewResponsableName(e.target.value);
                          if (responsableManagerError) setResponsableManagerError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddResponsableInspeccion();
                          }
                        }}
                        placeholder={`Nuevo responsable para ${effectiveLoggedSede}...`}
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                      />
                      <button
                        type="button"
                        onClick={handleAddResponsableInspeccion}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0A2958] hover:bg-[#123e80] px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Agregar</span>
                      </button>
                    </div>

                    {responsableManagerError && (
                      <p className="text-[11px] font-semibold text-red-600 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{responsableManagerError}</span>
                      </p>
                    )}

                    <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white max-h-40 overflow-y-auto">
                      {extintoresResponsables.length === 0 ? (
                        <div className="px-2.5 py-2 text-center text-[11px] text-slate-500">
                          Sin responsables registrados en {effectiveLoggedSede}. Agrega uno arriba.
                        </div>
                      ) : (
                        extintoresResponsables.map((resp) => {
                          const isSelected =
                            responsableInspeccion.trim().toUpperCase() ===
                            resp.nombre.trim().toUpperCase();
                          return (
                            <div
                              key={`${resp.sedeId}-${resp.nombre}`}
                              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 ${
                                isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setResponsableInspeccion(resp.nombre)}
                                className="text-left flex-1 truncate font-semibold text-slate-700 cursor-pointer"
                              >
                                {resp.nombre}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteResponsableInspeccion(resp)}
                                title={`Eliminar ${resp.nombre}`}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 text-red-600 hover:bg-red-50 rounded text-[11px] font-semibold cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Eliminar</span>
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="field-fecha-recarga" className="block font-bold text-[#0A2958] mb-1">
                    Fecha de Recarga:
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      id="field-fecha-recarga"
                      type="date"
                      value={fechaRecarga}
                      onChange={(e) => setFechaRecarga(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 focus:ring-2 focus:ring-[#0A2958]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="field-fecha-proxima-recarga" className="block font-bold text-[#0A2958]">
                      Fecha próxima Recarga:
                    </label>
                    <span className="text-[10px] font-bold text-[#0A2958] bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                      Calculada (+1 año)
                    </span>
                  </div>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      id="field-fecha-proxima-recarga"
                      type="date"
                      value={fechaProximaRecarga}
                      readOnly
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-slate-100 font-bold text-[#0A2958] cursor-not-allowed"
                    />
                  </div>
                  {extintorAlert &&
                    (extintorAlert.status === 'expired' || extintorAlert.status === 'upcoming') && (
                      <p
                        className={`mt-1 text-[10px] font-bold flex items-center gap-1 ${
                          extintorAlert.status === 'expired' ? 'text-red-600' : 'text-amber-700'
                        }`}
                      >
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>{extintorAlert.label}</span>
                      </p>
                    )}
                </div>
              </div>
            </div>
          )}

          {/* Checklist section starts below */}

          {/* Emergency Checklist Evaluation: strictly Cumple / No Cumple */}
          {isEmergencyModule && emergencyChecklistItems.length > 0 && (
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-[#0A2958]">
                    Criterios de Evaluación — {currentSub.nombre}
                  </h3>
                  <span className="text-[10px] font-semibold text-slate-500">
                    Cumple = 1, No Cumple = 0 · dividido entre ítems evaluados
                  </span>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-black border ${
                    complianceStats.percentage === null
                      ? 'bg-white text-slate-600 border-slate-300'
                      : complianceStats.percentage >= 90
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : complianceStats.percentage >= 70
                      ? 'bg-amber-100 text-amber-800 border-amber-300'
                      : 'bg-red-100 text-red-800 border-red-300'
                  }`}
                >
                  {complianceStats.evaluatedCount > 0
                    ? `% Cumplimiento: ${complianceStats.formatted} (${complianceStats.cumpleCount}/${complianceStats.evaluatedCount})`
                    : '% Cumplimiento: Pendiente'}
                </span>
              </div>

              <div className="space-y-2">
                {emergencyChecklistItems.map((item, idx) => {
                  const currentVal = evaluacionChecklist[item.id];
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5"
                    >
                      <span className="font-medium text-slate-800">
                        <strong className="text-[#0A2958] mr-1.5">{idx + 1}.</strong>
                        {item.criterio}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleChecklistEvalChange(item.id, 'Cumple')}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                            currentVal === 'Cumple'
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                              : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-emerald-50'
                          }`}
                        >
                          Cumple
                        </button>
                        <button
                          type="button"
                          onClick={() => handleChecklistEvalChange(item.id, 'No Cumple')}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                            currentVal === 'No Cumple'
                              ? 'bg-[#E60000] text-white border-[#E60000] shadow-xs'
                              : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-red-50'
                          }`}
                        >
                          No Cumple
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Observaciones (Opcional) */}
          <div>
            <label htmlFor="field-observaciones" className="block font-bold text-slate-700 mb-1">
              Observaciones / Descripción del Registro:
            </label>
            <textarea
              id="field-observaciones"
              rows={3}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Detalla observaciones, condiciones observadas, elementos inspeccionados o novedad (opcional)..."
              className="w-full rounded-lg border border-slate-200 p-3 text-slate-800 focus:ring-2 focus:ring-[#0A2958]"
            />
          </div>

          {/* Espacio para Tomar o Adjuntar Foto / Evidencia */}
          <div
            className={`rounded-xl border p-3.5 transition-colors ${
              isEmergencyModule && hasNoCumple
                ? 'border-red-300 bg-red-50/50'
                : 'border-slate-200 bg-slate-50/70'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <label
                className={`font-bold flex items-center gap-1.5 ${
                  isEmergencyModule && hasNoCumple ? 'text-red-800' : 'text-slate-700'
                }`}
              >
                <Camera
                  className={`h-4 w-4 ${
                    isEmergencyModule && hasNoCumple ? 'text-red-600' : 'text-[#0A2958]'
                  }`}
                />
                <span>
                  {isEmergencyModule && hasNoCumple
                    ? 'Tomar o Adjuntar Foto (Evidencia No Cumple):'
                    : 'Tomar o Adjuntar Foto / Evidencias:'}
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <label
                  className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    isEmergencyModule && hasNoCumple
                      ? 'bg-[#E60000] text-white hover:bg-red-700'
                      : 'bg-[#0A2958] text-white hover:bg-[#123e80]'
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Tomar Foto</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>

                <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors">
                  <Upload className="h-3.5 w-3.5 text-[#0A2958]" />
                  <span>Adjuntar Foto / Archivo</span>
                  <input
                    type="file"
                    multiple
                    accept="image/*,.pdf,.doc,.docx"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {evidencias.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-white/80 px-3 py-4 text-center text-slate-500">
                <p className="text-xs font-medium">
                  No se han tomado ni adjuntado fotos o archivos en este registro.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                {evidencias.map((ev) => (
                  <div
                    key={ev.id}
                    className="relative rounded-lg border border-slate-200 bg-white p-2 text-center group"
                  >
                    {ev.url.startsWith('data:image') ? (
                      <img
                        src={ev.url}
                        alt={ev.nombre}
                        className="h-20 w-full object-cover rounded mb-1 border border-slate-100"
                      />
                    ) : (
                      <div className="h-20 w-full flex items-center justify-center rounded mb-1 bg-slate-50 border border-slate-100 text-slate-400">
                        <FileText className="h-7 w-7" />
                      </div>
                    )}
                    <span className="block truncate text-[11px] font-semibold text-slate-700">
                      {ev.nombre}
                    </span>
                    <span className="text-[10px] text-slate-600">{ev.tamanoKb || 150} KB</span>
                    <button
                      type="button"
                      onClick={() => removeEvidence(ev.id)}
                      title="Eliminar evidencia"
                      className="absolute -top-1.5 -right-1.5 rounded-full bg-red-600 p-1 text-white shadow-xs hover:bg-red-700 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Planes de Acción y Acciones Inmediatas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="field-planes-accion" className="block font-bold text-slate-700">
                  Planes de Acción:
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setIsManagingPlanesAccion((prev) => !prev);
                    setPlanAccionError(null);
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border transition-colors cursor-pointer ${
                    isManagingPlanesAccion
                      ? 'bg-[#0A2958] text-white border-[#0A2958]'
                      : 'bg-white text-[#0A2958] border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <ListPlus className="w-3.5 h-3.5" />
                  <span>{isManagingPlanesAccion ? 'Cerrar' : 'Agregar / Eliminar'}</span>
                </button>
              </div>

              <select
                id="field-planes-accion"
                value={hallazgos}
                onChange={(e) => setHallazgos(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-800 focus:ring-2 focus:ring-[#0A2958]"
              >
                <option value="">-- Seleccionar plan de acción --</option>
                {hallazgos.trim() &&
                  !planesAccionOptions.some(
                    (opt) => opt.trim().toLowerCase() === hallazgos.trim().toLowerCase()
                  ) && (
                    <option value={hallazgos}>{hallazgos} (Guardado)</option>
                  )}
                {planesAccionOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>

              {isManagingPlanesAccion && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-2">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newPlanAccion}
                      onChange={(e) => {
                        setNewPlanAccion(e.target.value);
                        if (planAccionError) setPlanAccionError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddPlanAccionOption();
                        }
                      }}
                      placeholder="Nueva opción de plan de acción..."
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                    />
                    <button
                      type="button"
                      onClick={handleAddPlanAccionOption}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0A2958] hover:bg-[#123e80] px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar</span>
                    </button>
                  </div>

                  {planAccionError && (
                    <p className="text-[11px] font-semibold text-red-600 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{planAccionError}</span>
                    </p>
                  )}

                  <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white max-h-36 overflow-y-auto">
                    {planesAccionOptions.length === 0 ? (
                      <div className="px-2.5 py-2 text-center text-[11px] text-slate-500">
                        Sin opciones registradas. Agrega una arriba.
                      </div>
                    ) : (
                      planesAccionOptions.map((opt) => {
                        const isSelected =
                          hallazgos.trim().toLowerCase() === opt.trim().toLowerCase();
                        return (
                          <div
                            key={opt}
                            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 ${
                              isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setHallazgos(opt)}
                              className="text-left flex-1 truncate font-semibold text-slate-700 cursor-pointer"
                            >
                              {opt}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePlanAccionOption(opt)}
                              title={`Eliminar ${opt}`}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-red-600 hover:bg-red-50 rounded text-[11px] font-semibold cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Eliminar</span>
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="field-acciones"
                className="font-bold text-slate-700 mb-1 flex items-center gap-1.5"
              >
                <Calendar className="h-3.5 w-3.5 text-[#0A2958]" />
                <span>Fecha de ejecución de Plan de acción:</span>
              </label>
              <input
                id="field-acciones"
                type="date"
                value={/^\d{4}-\d{2}-\d{2}$/.test(accionesPropuestas) ? accionesPropuestas : ''}
                onChange={(e) => setAccionesPropuestas(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-800 focus:ring-2 focus:ring-[#0A2958]"
              />
              {accionesPropuestas && !/^\d{4}-\d{2}-\d{2}$/.test(accionesPropuestas) && (
                <p className="mt-1 text-[11px] text-slate-500">
                  Valor anterior: {accionesPropuestas}
                </p>
              )}
            </div>
          </div>

        </form>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            Cancelar
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSaving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#E60000] px-5 py-2 text-xs font-bold text-white hover:bg-red-700 shadow-md disabled:opacity-60 cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Guardando...</span>
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                <span>Guardar Registro SST</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
