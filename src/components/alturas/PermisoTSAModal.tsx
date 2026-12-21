import React, { useEffect, useMemo, useState } from 'react';
import { formatSedeShort } from '../../config/constants';
import {
  X,
  Save,
  FileText,
  AlertCircle,
  CheckCircle2,
  Plus,
  Trash2,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  EstadoPermisoTSA,
  PERMISO_TSA_EPP_ITEMS,
  PERMISO_TSA_PELIGROS_ITEMS,
  PERMISO_TSA_VERIFICACIONES,
  PermisoTSARecord,
  RespuestaTSA,
  SISTEMAS_ACCESO_TIPOS,
  TrabajadorAutorizadoTSA,
} from '../../types/alturas';
import { useAuth } from '../../context/AuthContext';
import { useSST } from '../../context/SSTContext';
import { storageService } from '../../services/storageService';
import { permisoTsaPdfService } from '../../services/permisoTsaPdfService';
import { GeneratedPdfResult } from '../../services/brigadaPdfService';
import { SignaturePad } from '../common/SignaturePad';

interface PermisoTSAModalProps {
  isOpen: boolean;
  onClose: () => void;
  recordToEdit?: PermisoTSARecord | null;
  defaultSedeId?: string;
  onSaved: (record: PermisoTSARecord) => void;
  onPreviewPdf?: (pdf: GeneratedPdfResult) => void;
}

const todayISO = () => new Date().toISOString().split('T')[0];

const buildEmptyVerificaciones = (): Record<
  string,
  { respuesta: RespuestaTSA; observaciones: string }
> => {
  const map: Record<string, { respuesta: RespuestaTSA; observaciones: string }> = {};
  PERMISO_TSA_VERIFICACIONES.forEach((it) => {
    map[it.id] = { respuesta: '', observaciones: '' };
  });
  return map;
};

const buildConsecutive = () => {
  const existing = storageService.getAlturasPermisosTSA();
  const nextNum = existing.length + 1;
  const year = new Date().getFullYear();
  return `TSA-${year}-${String(nextNum).padStart(4, '0')}`;
};

const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#008C56] focus:outline-none focus:ring-2 focus:ring-emerald-100 transition-colors';
const labelCls = 'block text-[11px] font-semibold text-slate-700 mb-1';

export const PermisoTSAModal: React.FC<PermisoTSAModalProps> = ({
  isOpen,
  onClose,
  recordToEdit,
  defaultSedeId,
  onSaved,
  onPreviewPdf,
}) => {
  const { user } = useAuth();
  const { sedes, workers } = useSST();

  const [allResponsables, setAllResponsables] = useState(() =>
    storageService.getEmergencyResponsablesBySede('TODAS')
  );

  const [consecutivo, setConsecutivo] = useState('');
  const [versionDocumento, setVersionDocumento] = useState('Versión 1');
  const [fechaDocumento, setFechaDocumento] = useState('dic-26');
  const [sedeId, setSedeId] = useState('');
  const [area, setArea] = useState('');
  const [lugarExacto, setLugarExacto] = useState('');
  const [fechaTrabajo, setFechaTrabajo] = useState(todayISO());
  const [horaInicio, setHoraInicio] = useState('07:00');
  const [horaFin, setHoraFin] = useState('17:00');
  const [alturaAproximada, setAlturaAproximada] = useState('');
  const [tipoActividad, setTipoActividad] = useState('');
  const [sistemaAcceso, setSistemaAcceso] = useState(SISTEMAS_ACCESO_TIPOS[0]);
  const [descripcionTarea, setDescripcionTarea] = useState('');

  const [trabajadores, setTrabajadores] = useState<TrabajadorAutorizadoTSA[]>([]);
  const [workerSearch, setWorkerSearch] = useState('');

  const [eppSeleccionados, setEppSeleccionados] = useState<string[]>([
    'epp-casco',
    'epp-arnes',
    'epp-eslinga',
    'epp-guantes',
    'epp-botas',
  ]);
  const [peligrosSeleccionados, setPeligrosSeleccionados] = useState<string[]>([
    'pel-caida-distinto',
  ]);
  const [controlesAdicionales, setControlesAdicionales] = useState('');

  const [verificaciones, setVerificaciones] = useState(buildEmptyVerificaciones);

  const [ayudanteSeguridad, setAyudanteSeguridad] = useState('');
  const [coordinadorTSA, setCoordinadorTSA] = useState('');
  const [firmaCoordinador, setFirmaCoordinador] = useState('');
  const [responsableEmision, setResponsableEmision] = useState('');
  const [cargoEmision, setCargoEmision] = useState('');
  const [firmaEmision, setFirmaEmision] = useState('');

  const [estado, setEstado] = useState<EstadoPermisoTSA>('VIGENTE');
  const [horaCierre, setHoraCierre] = useState('');
  const [observacionesCierre, setObservacionesCierre] = useState('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const refreshResp = () => {
      setAllResponsables(storageService.getEmergencyResponsablesBySede('TODAS'));
    };
    refreshResp();
    window.addEventListener('mg-sst-data-change', refreshResp);
    return () => window.removeEventListener('mg-sst-data-change', refreshResp);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setWorkerSearch('');
    setAllResponsables(storageService.getEmergencyResponsablesBySede('TODAS'));

    if (recordToEdit) {
      setConsecutivo(recordToEdit.consecutivo || '');
      setVersionDocumento(recordToEdit.versionDocumento || 'Versión 1');
      setFechaDocumento(recordToEdit.fechaDocumento || 'dic-26');
      setSedeId(recordToEdit.sedeId || '');
      setArea(recordToEdit.area || '');
      setLugarExacto(recordToEdit.lugarExacto || '');
      setFechaTrabajo(recordToEdit.fechaTrabajo || todayISO());
      setHoraInicio(recordToEdit.horaInicio || '07:00');
      setHoraFin(recordToEdit.horaFin || '17:00');
      setAlturaAproximada(recordToEdit.alturaAproximada || '');
      setTipoActividad(recordToEdit.tipoActividad || '');
      setSistemaAcceso(recordToEdit.sistemaAcceso || SISTEMAS_ACCESO_TIPOS[0]);
      setDescripcionTarea(recordToEdit.descripcionTarea || '');
      setTrabajadores(recordToEdit.trabajadores || []);
      setEppSeleccionados(recordToEdit.eppSeleccionados || []);
      setPeligrosSeleccionados(recordToEdit.peligrosSeleccionados || []);
      setControlesAdicionales(recordToEdit.controlesAdicionales || '');
      const merged = buildEmptyVerificaciones();
      Object.entries(recordToEdit.verificaciones || {}).forEach(([k, v]) => {
        if (merged[k]) merged[k] = { ...v };
      });
      setVerificaciones(merged);
      setAyudanteSeguridad(recordToEdit.ayudanteSeguridad || '');
      setCoordinadorTSA(recordToEdit.coordinadorTSA || '');
      setFirmaCoordinador(recordToEdit.firmaCoordinador || '');
      setResponsableEmision(recordToEdit.responsableEmision || '');
      setCargoEmision(recordToEdit.cargoEmision || '');
      setFirmaEmision(recordToEdit.firmaEmision || '');
      setEstado(recordToEdit.estado || 'VIGENTE');
      setHoraCierre(recordToEdit.horaCierre || '');
      setObservacionesCierre(recordToEdit.observacionesCierre || '');
    } else {
      const initSede =
        defaultSedeId && defaultSedeId !== 'TODAS'
          ? defaultSedeId
          : user?.siteId && user.siteId !== 'TODAS'
          ? user.siteId
          : '';
      setConsecutivo(buildConsecutive());
      setVersionDocumento('Versión 1');
      setFechaDocumento('dic-26');
      setSedeId(initSede);
      setArea('');
      setLugarExacto('');
      setFechaTrabajo(todayISO());
      setHoraInicio('07:00');
      setHoraFin('17:00');
      setAlturaAproximada('');
      setTipoActividad('');
      setSistemaAcceso(SISTEMAS_ACCESO_TIPOS[0]);
      setDescripcionTarea('');
      setTrabajadores([]);
      setEppSeleccionados([
        'epp-casco',
        'epp-arnes',
        'epp-eslinga',
        'epp-guantes',
        'epp-botas',
      ]);
      setPeligrosSeleccionados(['pel-caida-distinto']);
      setControlesAdicionales('');
      setVerificaciones(buildEmptyVerificaciones());
      setAyudanteSeguridad('');
      setCoordinadorTSA('');
      setFirmaCoordinador('');
      setResponsableEmision('');
      setCargoEmision('');
      setFirmaEmision('');
      setEstado('VIGENTE');
      setHoraCierre('');
      setObservacionesCierre('');
    }
  }, [isOpen, recordToEdit, defaultSedeId, user]);

  const responsablesForSede = useMemo(() => {
    const resolvedTarget = storageService.resolveEmergencySedeCode(sedeId || '').toUpperCase();
    if (!resolvedTarget || resolvedTarget === 'TODAS') {
      return allResponsables;
    }
    return allResponsables.filter((item) => {
      const itemSede = storageService
        .resolveEmergencySedeCode(item.sedeId || item.sedeRaw || '')
        .toUpperCase();
      return itemSede === resolvedTarget || itemSede === 'TODAS' || !itemSede;
    });
  }, [allResponsables, sedeId]);

  const groupedResponsables = useMemo(() => {
    const groups: Record<string, typeof allResponsables> = {};
    allResponsables.forEach((item) => {
      const code =
        storageService.resolveEmergencySedeCode(item.sedeId || item.sedeRaw || '').toUpperCase() ||
        'OTRAS';
      if (!groups[code]) groups[code] = [];
      groups[code].push(item);
    });
    return groups;
  }, [allResponsables]);

  const activeWorkerMatches = useMemo(() => {
    const q = workerSearch.trim().toLowerCase();
    if (!q) return [];
    return workers
      .filter(
        (w) =>
          w.estado === 'ACTIVO' &&
          (w.nombre.toLowerCase().includes(q) || w.cedula.toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [workers, workerSearch]);

  const summary = useMemo(() => {
    let si = 0;
    let no = 0;
    let na = 0;
    PERMISO_TSA_VERIFICACIONES.forEach((it) => {
      const r = verificaciones[it.id]?.respuesta;
      if (r === 'SI') si += 1;
      else if (r === 'NO') no += 1;
      else if (r === 'NA') na += 1;
    });
    return {
      si,
      no,
      na,
      answered: si + no + na,
      total: PERMISO_TSA_VERIFICACIONES.length,
    };
  }, [verificaciones]);

  if (!isOpen) return null;

  const renderResponsableOptions = (currentValue: string) => {
    const pool = sedeId ? responsablesForSede : allResponsables;
    const exists =
      !currentValue.trim() ||
      pool.some((r) => r.nombre.trim().toLowerCase() === currentValue.trim().toLowerCase());
    return (
      <>
        <option value="">
          {sedeId
            ? `Seleccionar responsable (${storageService.resolveEmergencySedeCode(sedeId).replace('MG-', 'Sede ')})...`
            : 'Seleccionar responsable...'}
        </option>
        {!exists && <option value={currentValue}>{currentValue}</option>}
        {sedeId
          ? responsablesForSede.map((item, idx) => (
              <option key={`${item.sedeId}-${item.nombre}-${idx}`} value={item.nombre}>
                {item.nombre}
              </option>
            ))
          : Object.entries(groupedResponsables).map(([code, list]) => (
              <optgroup key={code} label={code.replace('MG-', 'Sede ')}>
                {list.map((item, idx) => (
                  <option key={`${code}-${item.nombre}-${idx}`} value={item.nombre}>
                    {item.nombre}
                  </option>
                ))}
              </optgroup>
            ))}
      </>
    );
  };

  const toggleEpp = (id: string) => {
    setEppSeleccionados((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const togglePeligro = (id: string) => {
    setPeligrosSeleccionados((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const addWorkerFromMaster = (w: {
    nombre: string;
    cedula: string;
    cargo?: string;
    puesto?: string;
  }) => {
    if (trabajadores.some((t) => t.cedula && t.cedula === w.cedula)) {
      setWorkerSearch('');
      return;
    }
    setTrabajadores((prev) => [
      ...prev,
      {
        id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        nombre: w.nombre,
        cedula: w.cedula,
        cargo: w.cargo || w.puesto || '',
        vigenciaCursoAlturas: '',
        aptoMedico: 'SI',
        firma: '',
      },
    ]);
    setWorkerSearch('');
  };

  const addEmptyWorker = () => {
    setTrabajadores((prev) => [
      ...prev,
      {
        id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        nombre: '',
        cedula: '',
        cargo: '',
        vigenciaCursoAlturas: '',
        aptoMedico: 'SI',
        firma: '',
      },
    ]);
  };

  const updateWorker = (
    id: string,
    patch: Partial<TrabajadorAutorizadoTSA>
  ) => {
    setTrabajadores((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const removeWorker = (id: string) => {
    setTrabajadores((prev) => prev.filter((t) => t.id !== id));
  };

  const handleMarkAllSI = () => {
    setVerificaciones((prev) => {
      const next = { ...prev };
      PERMISO_TSA_VERIFICACIONES.forEach((it) => {
        next[it.id] = { ...(next[it.id] || { observaciones: '' }), respuesta: 'SI' };
      });
      return next;
    });
  };

  const buildRecordObject = (): PermisoTSARecord => ({
    id: recordToEdit?.id || `ptsa-${Date.now()}`,
    consecutivo: consecutivo.trim() || buildConsecutive(),
    versionDocumento: versionDocumento.trim() || 'Versión 1',
    fechaDocumento: fechaDocumento.trim() || 'dic-26',
    sedeId: sedeId.trim(),
    area: area.trim(),
    lugarExacto: lugarExacto.trim(),
    fechaTrabajo,
    horaInicio,
    horaFin,
    alturaAproximada: alturaAproximada.trim(),
    tipoActividad: tipoActividad.trim(),
    sistemaAcceso: sistemaAcceso.trim(),
    descripcionTarea: descripcionTarea.trim(),
    trabajadores,
    eppSeleccionados,
    peligrosSeleccionados,
    controlesAdicionales: controlesAdicionales.trim(),
    verificaciones,
    ayudanteSeguridad: ayudanteSeguridad.trim(),
    coordinadorTSA: coordinadorTSA.trim(),
    firmaCoordinador,
    responsableEmision: responsableEmision.trim(),
    cargoEmision: cargoEmision.trim(),
    firmaEmision,
    estado,
    horaCierre: horaCierre.trim(),
    observacionesCierre: observacionesCierre.trim(),
    createdAt: recordToEdit?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    createdBy: recordToEdit?.createdBy || user?.email || 'sistema',
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sedeId) {
      setErrorMsg('Selecciona la sede donde se realizará el trabajo en alturas.');
      return;
    }
    if (!fechaTrabajo) {
      setErrorMsg('Indica la fecha del trabajo.');
      return;
    }
    if (!lugarExacto.trim() && !area.trim()) {
      setErrorMsg('Indica el área o el lugar exacto de la labor.');
      return;
    }
    if (!responsableEmision.trim()) {
      setErrorMsg('Selecciona el responsable de inspección / emisión del permiso.');
      return;
    }

    const record = buildRecordObject();
    const saved = storageService.saveAlturasPermisoTSA(record, {
      email: user?.email || 'sistema',
      name: user?.displayName || 'Usuario SST',
    });
    onSaved(saved);
    onClose();
  };

  const handleGeneratePdfPreview = async () => {
    const record = buildRecordObject();
    const pdf = await permisoTsaPdfService.generatePermisoPdf(record);
    if (onPreviewPdf) onPreviewPdf(pdf);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-2 sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-emerald-700 bg-gradient-to-r from-[#008C56] via-[#059669] to-[#0A2958] px-5 py-3.5 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 border border-white/25">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black leading-tight truncate">
                {recordToEdit
                  ? `Editar Permiso TSA · ${recordToEdit.consecutivo}`
                  : 'Nuevo permiso de trabajo seguro en alturas (TSA)'}
              </h2>
              <p className="text-[11px] text-white/85 truncate">
                Gestiones y Representaciones Chía S.A.S. · Resolución 4272 de 2021
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-slate-50">
          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. Datos generales */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56]">
                1. Información general y vigencia del permiso
              </h3>
              <span className="text-[11px] font-bold text-slate-600">
                Consecutivo: <span className="text-[#0A2958]">{consecutivo}</span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className={labelCls}>
                  Sede <span className="text-red-600">*</span>
                </label>
                <select
                  required
                  value={sedeId}
                  onChange={(e) => setSedeId(e.target.value)}
                  className={inputCls}
                >
                  <option value="">Selecciona sede...</option>
                  {sedes.map((s) => (
                    <option key={s.id} value={s.codigo}>
                      {formatSedeShort(s.codigo)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Área</label>
                <input
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="Ej. Mantenimiento / Invernaderos"
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>
                  Lugar exacto <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={lugarExacto}
                  onChange={(e) => setLugarExacto(e.target.value)}
                  placeholder="Ej. Bloque 4 - Cubierta / Postes / Bodega"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className={labelCls}>
                  Fecha del trabajo <span className="text-red-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={fechaTrabajo}
                  onChange={(e) => setFechaTrabajo(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Hora inicio</label>
                <input
                  type="time"
                  value={horaInicio}
                  onChange={(e) => setHoraInicio(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Hora finalización</label>
                <input
                  type="time"
                  value={horaFin}
                  onChange={(e) => setHoraFin(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Altura aproximada</label>
                <input
                  type="text"
                  value={alturaAproximada}
                  onChange={(e) => setAlturaAproximada(e.target.value)}
                  placeholder="Ej. 4.5 m"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Tipo de actividad</label>
                <input
                  type="text"
                  value={tipoActividad}
                  onChange={(e) => setTipoActividad(e.target.value)}
                  placeholder="Ej. Cambio de plástico, mantenimiento de canal, luminarias..."
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Sistema de acceso principal</label>
                <select
                  value={sistemaAcceso}
                  onChange={(e) => setSistemaAcceso(e.target.value)}
                  className={inputCls}
                >
                  {SISTEMAS_ACCESO_TIPOS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className={labelCls}>Descripción detallada de la tarea</label>
              <textarea
                rows={2}
                value={descripcionTarea}
                onChange={(e) => setDescripcionTarea(e.target.value)}
                placeholder="Describe brevemente el paso a paso de la labor en alturas..."
                className={inputCls}
              />
            </div>
          </section>

          {/* 2. Trabajadores autorizados */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                2. Trabajadores autorizados ({trabajadores.length})
              </h3>
              <button
                type="button"
                onClick={addEmptyWorker}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 text-[11px] font-bold text-[#008C56] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar fila manual
              </button>
            </div>

            <div className="relative">
              <input
                type="text"
                value={workerSearch}
                onChange={(e) => setWorkerSearch(e.target.value)}
                placeholder="Buscar trabajador activo por nombre o cédula para agregar..."
                className={inputCls}
              />
              {activeWorkerMatches.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                  {activeWorkerMatches.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => addWorkerFromMaster(w)}
                      className="w-full px-3 py-2 text-left hover:bg-emerald-50 border-b border-slate-100 last:border-b-0 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5 truncate">
                          <UserCheck className="w-3.5 h-3.5 text-[#008C56] shrink-0" />
                          <span>{w.nombre}</span>
                        </div>
                        <div className="text-[10px] text-slate-500">
                          C.C. {w.cedula} · {w.cargo || w.puesto}
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                        {w.sedeId}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {trabajadores.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-[11px] text-slate-500">
                Aún no hay trabajadores agregados. Busca en el maestro o usa "Agregar fila manual".
              </div>
            ) : (
              <div className="space-y-2">
                {trabajadores.map((t, idx) => (
                  <div
                    key={t.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[#0A2958]">
                        Trabajador #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeWorker(t.id)}
                        className="text-red-600 hover:text-red-700 p-1 cursor-pointer"
                        title="Quitar trabajador"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                      <input
                        type="text"
                        value={t.nombre}
                        onChange={(e) => updateWorker(t.id, { nombre: e.target.value })}
                        placeholder="Nombre completo"
                        className={`${inputCls} lg:col-span-2`}
                      />
                      <input
                        type="text"
                        value={t.cedula}
                        onChange={(e) => updateWorker(t.id, { cedula: e.target.value })}
                        placeholder="Cédula"
                        className={inputCls}
                      />
                      <input
                        type="text"
                        value={t.cargo}
                        onChange={(e) => updateWorker(t.id, { cargo: e.target.value })}
                        placeholder="Cargo"
                        className={inputCls}
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="date"
                          title="Vigencia curso alturas"
                          value={t.vigenciaCursoAlturas}
                          onChange={(e) =>
                            updateWorker(t.id, { vigenciaCursoAlturas: e.target.value })
                          }
                          className={inputCls}
                        />
                        <select
                          value={t.aptoMedico}
                          onChange={(e) =>
                            updateWorker(t.id, {
                              aptoMedico: e.target.value as 'SI' | 'NO' | '',
                            })
                          }
                          className={inputCls}
                        >
                          <option value="SI">Apto: SI</option>
                          <option value="NO">Apto: NO</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <SignaturePad
                        label="Firma del trabajador"
                        value={t.firma}
                        onChange={(val) => updateWorker(t.id, { firma: val })}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 3. EPP y Peligros */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2.5">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56] border-b border-slate-100 pb-2">
                3. EPP y equipos contra caídas
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PERMISO_TSA_EPP_ITEMS.map((it) => {
                  const checked = eppSeleccionados.includes(it.id);
                  return (
                    <label
                      key={it.id}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                        checked
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEpp(it.id)}
                        className="accent-[#008C56]"
                      />
                      <span>{it.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2.5">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56] border-b border-slate-100 pb-2">
                4. Peligros identificados
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PERMISO_TSA_PELIGROS_ITEMS.map((it) => {
                  const checked = peligrosSeleccionados.includes(it.id);
                  return (
                    <label
                      key={it.id}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                        checked
                          ? 'border-amber-300 bg-amber-50 text-amber-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePeligro(it.id)}
                        className="accent-amber-600"
                      />
                      <span>{it.label}</span>
                    </label>
                  );
                })}
              </div>
              <div className="pt-1">
                <label className={labelCls}>Controles adicionales / precauciones</label>
                <input
                  type="text"
                  value={controlesAdicionales}
                  onChange={(e) => setControlesAdicionales(e.target.value)}
                  placeholder="Ej. Desenergizar circuito, vientos de aseguramiento, señalización..."
                  className={inputCls}
                />
              </div>
            </div>
          </section>

          {/* 5. Lista de verificación previa */}
          <section className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56]">
                  5. Verificación de condiciones previas de seguridad
                </h3>
                <p className="text-[11px] text-slate-600">
                  Avance: <strong>{summary.answered}/{summary.total}</strong> · SI: {summary.si} · NO: {summary.no} · N/A: {summary.na}
                </p>
              </div>
              <button
                type="button"
                onClick={handleMarkAllSI}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Marcar todo SI
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {PERMISO_TSA_VERIFICACIONES.map((it, idx) => {
                const current = verificaciones[it.id] || {
                  respuesta: '',
                  observaciones: '',
                };
                return (
                  <div
                    key={it.id}
                    className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 p-3 items-center hover:bg-slate-50/60"
                  >
                    <div className="lg:col-span-6 flex items-start gap-2.5">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[10px] font-bold text-slate-600 mt-0.5">
                        {idx + 1}
                      </span>
                      <span className="text-xs text-slate-800 leading-snug">
                        {it.label}
                      </span>
                    </div>
                    <div className="lg:col-span-3 flex items-center gap-1.5">
                      {(['SI', 'NO', 'NA'] as const).map((opt) => {
                        const active = current.respuesta === opt;
                        const activeCls =
                          opt === 'SI'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : opt === 'NO'
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-slate-700 text-white border-slate-700';
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              setVerificaciones((prev) => ({
                                ...prev,
                                [it.id]: { ...current, respuesta: opt },
                              }))
                            }
                            className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                              active
                                ? activeCls
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {opt === 'NA' ? 'N/A' : opt}
                          </button>
                        );
                      })}
                    </div>
                    <div className="lg:col-span-3">
                      <input
                        type="text"
                        value={current.observaciones}
                        onChange={(e) =>
                          setVerificaciones((prev) => ({
                            ...prev,
                            [it.id]: { ...current, observaciones: e.target.value },
                          }))
                        }
                        placeholder="Observaciones..."
                        className={inputCls}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 6. Autorización y firmas */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56] border-b border-slate-100 pb-2">
              6. Autorización, responsables y firmas
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className={labelCls}>Ayudante de seguridad</label>
                <input
                  type="text"
                  value={ayudanteSeguridad}
                  onChange={(e) => setAyudanteSeguridad(e.target.value)}
                  placeholder="Nombre o N/A"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Coordinador de trabajo en alturas</label>
                <select
                  value={coordinadorTSA}
                  onChange={(e) => setCoordinadorTSA(e.target.value)}
                  className={inputCls}
                >
                  {renderResponsableOptions(coordinadorTSA)}
                </select>
              </div>
              <div>
                <label className={labelCls}>
                  Responsable inspección / emisión <span className="text-red-600">*</span>
                </label>
                <select
                  required
                  value={responsableEmision}
                  onChange={(e) => setResponsableEmision(e.target.value)}
                  className={inputCls}
                >
                  {renderResponsableOptions(responsableEmision)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <SignaturePad
                  label="Firma del coordinador de trabajo en alturas"
                  value={firmaCoordinador}
                  onChange={setFirmaCoordinador}
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-end">
                  <input
                    type="text"
                    value={cargoEmision}
                    onChange={(e) => setCargoEmision(e.target.value)}
                    placeholder="Cargo del emisor (opcional)"
                    className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 w-48"
                  />
                </div>
                <SignaturePad
                  label="Firma del responsable de emisión"
                  value={firmaEmision}
                  onChange={setFirmaEmision}
                />
              </div>
            </div>
          </section>

          {/* 7. Estado y cierre */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#0A2958] border-b border-slate-100 pb-2">
              7. Estado y cierre del permiso
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelCls}>Estado del permiso</label>
                <select
                  value={estado}
                  onChange={(e) => setEstado(e.target.value as EstadoPermisoTSA)}
                  className={inputCls}
                >
                  <option value="VIGENTE">Vigente (en ejecución)</option>
                  <option value="CERRADO">Cerrado (finalizado)</option>
                  <option value="SUSPENDIDO">Suspendido</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Hora de cierre / suspensión</label>
                <input
                  type="time"
                  value={horaCierre}
                  onChange={(e) => setHoraCierre(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Observaciones de cierre</label>
                <input
                  type="text"
                  value={observacionesCierre}
                  onChange={(e) => setObservacionesCierre(e.target.value)}
                  placeholder="Sin novedades / motivo de suspensión..."
                  className={inputCls}
                />
              </div>
            </div>
          </section>
        </form>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-5 py-3">
          <button
            type="button"
            onClick={handleGeneratePdfPreview}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-[#0A2958]" />
            Vista previa PDF
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#008C56] hover:bg-[#007346] px-5 py-2 text-xs font-bold text-white shadow-sm cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Guardar permiso TSA
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
