import React, { useEffect, useMemo, useState } from 'react';
import { formatSedeShort } from '../../config/constants';
import {
  X,
  Save,
  FileText,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Wrench,
  Sprout,
} from 'lucide-react';
import {
  CHECKLIST_INVERNADEROS_ITEMS,
  CHECKLIST_SISTEMAS_ACCESO_ITEMS,
  ChecklistTSARespuesta,
  EvaluacionPosteInvernadero,
  InspeccionTSAChecklistRecord,
  PermisoTSARecord,
  RespuestaTSA,
  TipoChecklistTSA,
} from '../../types/alturas';
import { useAuth } from '../../context/AuthContext';
import { useSST } from '../../context/SSTContext';
import { storageService } from '../../services/storageService';
import { permisoTsaPdfService } from '../../services/permisoTsaPdfService';
import { GeneratedPdfResult } from '../../services/brigadaPdfService';
import { SignaturePad } from '../common/SignaturePad';

interface ChecklistTSAModalProps {
  isOpen: boolean;
  tipoLista: TipoChecklistTSA;
  onClose: () => void;
  recordToEdit?: InspeccionTSAChecklistRecord | null;
  linkedPermiso?: PermisoTSARecord | null;
  defaultSedeId?: string;
  onSaved: (record: InspeccionTSAChecklistRecord) => void;
  onPreviewPdf?: (pdf: GeneratedPdfResult) => void;
}

const todayISO = () => new Date().toISOString().split('T')[0];

const buildEmptyItems = (tipoLista: TipoChecklistTSA): Record<string, ChecklistTSARespuesta> => {
  const source =
    tipoLista === 'invernaderos'
      ? CHECKLIST_INVERNADEROS_ITEMS
      : CHECKLIST_SISTEMAS_ACCESO_ITEMS;
  const map: Record<string, ChecklistTSARespuesta> = {};
  source.forEach((it) => {
    map[it.id] =
      tipoLista === 'invernaderos'
        ? { respuesta: '', observaciones: '', poste1: '', poste2: '', poste3: '' }
        : { respuesta: '', observaciones: '' };
  });
  return map;
};

const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#008C56] focus:outline-none focus:ring-2 focus:ring-emerald-100 transition-colors';
const labelCls = 'block text-[11px] font-semibold text-slate-700 mb-1';

export const ChecklistTSAModal: React.FC<ChecklistTSAModalProps> = ({
  isOpen,
  tipoLista,
  onClose,
  recordToEdit,
  linkedPermiso,
  defaultSedeId,
  onSaved,
  onPreviewPdf,
}) => {
  const { user } = useAuth();
  const { sedes } = useSST();

  const isInvernadero = tipoLista === 'invernaderos';
  const itemsDef = isInvernadero
    ? CHECKLIST_INVERNADEROS_ITEMS
    : CHECKLIST_SISTEMAS_ACCESO_ITEMS;

  const [allResponsables, setAllResponsables] = useState(() =>
    storageService.getEmergencyResponsablesBySede('TODAS')
  );
  const [permisosList, setPermisosList] = useState<PermisoTSARecord[]>(() =>
    storageService.getAlturasPermisosTSA()
  );
  const [allChecklists, setAllChecklists] = useState<InspeccionTSAChecklistRecord[]>(() =>
    storageService.getAlturasChecklistsTSA()
  );

  const [permisoId, setPermisoId] = useState('');
  const [permisoConsecutivo, setPermisoConsecutivo] = useState('');
  const [versionDocumento, setVersionDocumento] = useState('Versión 1');
  const [fechaDocumento, setFechaDocumento] = useState('dic-26');
  const [sedeId, setSedeId] = useState('');
  const [area, setArea] = useState('');
  const [fechaInspeccion, setFechaInspeccion] = useState(todayISO());

  // Invernaderos
  const [bloqueInvernadero, setBloqueInvernadero] = useState('');

  // Responsable
  const [responsableNombre, setResponsableNombre] = useState('');
  const [firma, setFirma] = useState('');

  // Items
  const [items, setItems] = useState(() => buildEmptyItems(tipoLista));
  const [enOptimasCondiciones, setEnOptimasCondiciones] = useState<'SI' | 'NO' | ''>('');
  const [observacionesGenerales, setObservacionesGenerales] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const refreshResp = () => {
      setAllResponsables(storageService.getEmergencyResponsablesBySede('TODAS'));
      setPermisosList(storageService.getAlturasPermisosTSA());
      setAllChecklists(storageService.getAlturasChecklistsTSA());
    };
    refreshResp();
    window.addEventListener('mg-sst-data-change', refreshResp);
    return () => window.removeEventListener('mg-sst-data-change', refreshResp);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setAllResponsables(storageService.getEmergencyResponsablesBySede('TODAS'));
    setPermisosList(storageService.getAlturasPermisosTSA());
    setAllChecklists(storageService.getAlturasChecklistsTSA());

    if (recordToEdit) {
      setPermisoId(recordToEdit.permisoId || '');
      setPermisoConsecutivo(recordToEdit.permisoConsecutivo || '');
      setVersionDocumento(recordToEdit.versionDocumento || 'Versión 1');
      setFechaDocumento(recordToEdit.fechaDocumento || 'dic-26');
      setSedeId(recordToEdit.sedeId || '');
      setArea(recordToEdit.area || '');
      setFechaInspeccion(recordToEdit.fechaInspeccion || todayISO());
      setBloqueInvernadero(recordToEdit.bloqueInvernadero || '');
      setResponsableNombre(recordToEdit.responsableNombre || '');
      setFirma(recordToEdit.firma || '');
      const merged = buildEmptyItems(tipoLista);
      Object.entries(recordToEdit.items || {}).forEach(([k, v]) => {
        if (merged[k]) merged[k] = { ...v };
      });
      setItems(merged);
      setEnOptimasCondiciones(recordToEdit.enOptimasCondiciones || '');
      setObservacionesGenerales(recordToEdit.observacionesGenerales || '');
    } else {
      const initSede =
        linkedPermiso?.sedeId ||
        (defaultSedeId && defaultSedeId !== 'TODAS'
          ? defaultSedeId
          : user?.siteId && user.siteId !== 'TODAS'
          ? user.siteId
          : '');
      setPermisoId(linkedPermiso?.id || '');
      setPermisoConsecutivo(linkedPermiso?.consecutivo || '');
      setVersionDocumento('Versión 1');
      setFechaDocumento('dic-26');
      setSedeId(initSede);
      setArea(linkedPermiso?.area || (isInvernadero ? 'Invernaderos' : ''));
      setFechaInspeccion(linkedPermiso?.fechaTrabajo || todayISO());
      setBloqueInvernadero('');
      setResponsableNombre('');
      setFirma('');
      setItems(buildEmptyItems(tipoLista));
      setEnOptimasCondiciones('');
      setObservacionesGenerales('');
    }
  }, [isOpen, recordToEdit, linkedPermiso, tipoLista, isInvernadero, defaultSedeId, user]);

  const sistemasAccesoDoneKeys = useMemo(() => {
    const ids = new Set<string>();
    const cons = new Set<string>();
    allChecklists.forEach((c) => {
      if (c.tipoLista !== 'sistemas_acceso') return;
      if (c.permisoId) ids.add(c.permisoId);
      if (c.permisoConsecutivo) cons.add(c.permisoConsecutivo);
    });
    return { ids, cons };
  }, [allChecklists]);

  const eligiblePermisos = useMemo(() => {
    if (!isInvernadero) return permisosList;
    return permisosList.filter((p) => {
      if (recordToEdit?.permisoId && p.id === recordToEdit.permisoId) return true;
      if (
        recordToEdit?.permisoConsecutivo &&
        p.consecutivo === recordToEdit.permisoConsecutivo
      ) {
        return true;
      }
      if (linkedPermiso?.id && p.id === linkedPermiso.id) return true;
      return (
        sistemasAccesoDoneKeys.ids.has(p.id) ||
        sistemasAccesoDoneKeys.cons.has(p.consecutivo)
      );
    });
  }, [isInvernadero, permisosList, sistemasAccesoDoneKeys, recordToEdit, linkedPermiso]);

  const hasCurrentPermisoInList = useMemo(() => {
    if (!permisoId && !permisoConsecutivo) return true;
    return eligiblePermisos.some(
      (p) => p.id === permisoId || (permisoConsecutivo && p.consecutivo === permisoConsecutivo)
    );
  }, [eligiblePermisos, permisoId, permisoConsecutivo]);

  const handleSelectPermiso = (selectedId: string) => {
    setPermisoId(selectedId);
    const found = permisosList.find((p) => p.id === selectedId);
    if (found) {
      setPermisoConsecutivo(found.consecutivo || '');
      if (found.sedeId) setSedeId(found.sedeId);
      if (found.area && !area.trim()) setArea(found.area);
      if (found.fechaTrabajo && !recordToEdit) setFechaInspeccion(found.fechaTrabajo);
    } else {
      setPermisoConsecutivo('');
    }
  };

  const responsablesForSede = useMemo(() => {
    const resolvedTarget = storageService.resolveEmergencySedeCode(sedeId || '').toUpperCase();
    if (!resolvedTarget || resolvedTarget === 'TODAS') return allResponsables;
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

  const hasCurrentResponsableInList = useMemo(() => {
    const q = responsableNombre.trim().toLowerCase();
    if (!q) return true;
    const pool = sedeId ? responsablesForSede : allResponsables;
    return pool.some((item) => item.nombre.trim().toLowerCase() === q);
  }, [responsableNombre, sedeId, responsablesForSede, allResponsables]);

  const summary = useMemo(() => {
    if (isInvernadero) {
      let c = 0;
      let nc = 0;
      itemsDef.forEach((it) => {
        const entry = items[it.id];
        (['poste1', 'poste2', 'poste3'] as const).forEach((p) => {
          const val = entry?.[p];
          if (val === 'C') c += 1;
          else if (val === 'NC') nc += 1;
        });
      });
      return { si: c, no: nc, na: 0, answered: c + nc, total: itemsDef.length * 3 };
    }
    let si = 0;
    let no = 0;
    let na = 0;
    itemsDef.forEach((it) => {
      const r = items[it.id]?.respuesta;
      if (r === 'SI') si += 1;
      else if (r === 'NO') no += 1;
      else if (r === 'NA') na += 1;
    });
    return { si, no, na, answered: si + no + na, total: itemsDef.length };
  }, [items, itemsDef, isInvernadero]);

  const invernaderoGroups = useMemo(() => {
    if (!isInvernadero) return [];
    const groups: { grupo: string; items: typeof itemsDef }[] = [];
    itemsDef.forEach((it) => {
      const gName = it.grupo || 'GENERAL';
      const last = groups[groups.length - 1];
      if (!last || last.grupo !== gName) {
        groups.push({ grupo: gName, items: [it] });
      } else {
        last.items.push(it);
      }
    });
    return groups;
  }, [isInvernadero, itemsDef]);

  if (!isOpen) return null;

  const handleMarkAllSI = () => {
    setItems((prev) => {
      const next = { ...prev };
      itemsDef.forEach((it) => {
        if (isInvernadero) {
          next[it.id] = {
            ...(next[it.id] || { respuesta: '', observaciones: '' }),
            poste1: 'C',
            poste2: 'C',
            poste3: 'C',
          };
        } else {
          next[it.id] = { ...(next[it.id] || { observaciones: '' }), respuesta: 'SI' };
        }
      });
      return next;
    });
  };

  const handleTogglePoste = (
    itemId: string,
    poste: 'poste1' | 'poste2' | 'poste3',
    value: EvaluacionPosteInvernadero
  ) => {
    setItems((prev) => {
      const current = prev[itemId] || {
        respuesta: '',
        observaciones: '',
        poste1: '',
        poste2: '',
        poste3: '',
      };
      const nextVal: EvaluacionPosteInvernadero = current[poste] === value ? '' : value;
      return {
        ...prev,
        [itemId]: { ...current, [poste]: nextVal },
      };
    });
  };

  const handleMarkPosteColumnAll = (
    poste: 'poste1' | 'poste2' | 'poste3',
    value: EvaluacionPosteInvernadero
  ) => {
    setItems((prev) => {
      const next = { ...prev };
      itemsDef.forEach((it) => {
        next[it.id] = {
          ...(next[it.id] || { respuesta: '', observaciones: '', poste1: '', poste2: '', poste3: '' }),
          [poste]: value,
        };
      });
      return next;
    });
  };

  const buildRecord = (): InspeccionTSAChecklistRecord => ({
    id: recordToEdit?.id || `chk-${tipoLista}-${Date.now()}`,
    tipoLista,
    versionDocumento: versionDocumento.trim() || 'Versión 1',
    fechaDocumento: fechaDocumento.trim() || 'dic-26',
    permisoId: permisoId || undefined,
    permisoConsecutivo: permisoConsecutivo.trim() || undefined,
    sedeId: sedeId.trim(),
    area: area.trim(),
    fechaInspeccion,
    bloqueInvernadero: isInvernadero ? bloqueInvernadero.trim() : undefined,
    responsableNombre: responsableNombre.trim(),
    cargo: '',
    firma,
    items,
    enOptimasCondiciones,
    observacionesGenerales: observacionesGenerales.trim(),
    createdAt: recordToEdit?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    createdBy: recordToEdit?.createdBy || user?.email || 'sistema',
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!permisoId && !permisoConsecutivo.trim()) {
      setErrorMsg(
        isInvernadero
          ? 'Debes enlazar esta verificación a un Permiso TSA que ya cuente con la verificación de Sistemas de acceso.'
          : 'Debes seleccionar el Permiso TSA (consecutivo) al que se enlaza esta verificación.'
      );
      return;
    }
    if (
      isInvernadero &&
      permisoId &&
      !recordToEdit &&
      !sistemasAccesoDoneKeys.ids.has(permisoId) &&
      !sistemasAccesoDoneKeys.cons.has(permisoConsecutivo)
    ) {
      setErrorMsg(
        'Primero debes completar la verificación de Sistemas de acceso para este Permiso TSA.'
      );
      return;
    }
    if (!sedeId) {
      setErrorMsg('Selecciona la sede.');
      return;
    }
    if (!responsableNombre.trim()) {
      setErrorMsg('Selecciona el responsable de la inspección.');
      return;
    }
    if (!fechaInspeccion) {
      setErrorMsg('Indica la fecha de inspección.');
      return;
    }
    if (isInvernadero && !bloqueInvernadero.trim()) {
      setErrorMsg('Indica el bloque o nombre del invernadero.');
      return;
    }

    const saved = storageService.saveAlturasChecklistTSA(buildRecord(), {
      email: user?.email || 'sistema',
      name: user?.displayName || 'Usuario SST',
    });
    onSaved(saved);
    onClose();
  };

  const handlePreview = async () => {
    const pdf = await permisoTsaPdfService.generateChecklistPdf(buildRecord());
    if (onPreviewPdf) onPreviewPdf(pdf);
  };

  const HeaderIcon = isInvernadero ? Sprout : Wrench;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-2 sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div
          className={`flex items-center justify-between px-5 py-3.5 text-white ${
            isInvernadero
              ? 'bg-gradient-to-r from-[#0A2958] via-[#115E3F] to-[#15803D]'
              : 'bg-gradient-to-r from-[#0A2958] via-[#0c3f7a] to-[#0284C7]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 border border-white/25">
              <HeaderIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black leading-tight truncate">
                {recordToEdit ? 'Editar lista de verificación' : 'Nueva lista de verificación'} ·{' '}
                {isInvernadero ? 'Invernaderos' : 'Sistemas de acceso'}
              </h2>
              <p className="text-[11px] text-white/85 truncate">
                {isInvernadero ? 'Paso 3 de 3' : 'Paso 2 de 3'} · Trabajo Seguro en Alturas (TSA)
                {permisoConsecutivo ? ` · Permiso: ${permisoConsecutivo}` : ''}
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

          {/* Datos generales */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56] border-b border-slate-100 pb-2">
              1. Datos generales de la inspección
            </h3>

            {/* Permiso TSA vinculado */}
            <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-3 space-y-1.5">
              <label className={labelCls}>
                Permiso TSA asociado (consecutivo) <span className="text-red-600">*</span>
              </label>
              <select
                required
                value={permisoId}
                onChange={(e) => handleSelectPermiso(e.target.value)}
                disabled={Boolean(linkedPermiso && !recordToEdit)}
                className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-700 font-semibold`}
              >
                <option value="">
                  {isInvernadero
                    ? eligiblePermisos.length === 0
                      ? 'No hay permisos con Sistemas de acceso verificado...'
                      : 'Selecciona el Permiso TSA verificado...'
                    : permisosList.length === 0
                    ? 'Primero genera un Permiso TSA...'
                    : 'Selecciona el Permiso TSA...'}
                </option>
                {!hasCurrentPermisoInList && permisoConsecutivo && (
                  <option value={permisoId || ''}>{permisoConsecutivo}</option>
                )}
                {eligiblePermisos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.consecutivo} · {p.sedeId || 'Sin sede'} · {p.lugarExacto || p.area || 'Sin lugar'} ({p.fechaTrabajo})
                  </option>
                ))}
              </select>
              {isInvernadero && eligiblePermisos.length === 0 && (
                <p className="text-[11px] font-medium text-amber-800">
                  Para registrar la lista de Invernaderos, primero debe existir un Permiso TSA con la verificación de Sistemas de acceso completada.
                </p>
              )}
              {!isInvernadero && permisosList.length === 0 && (
                <p className="text-[11px] font-medium text-amber-800">
                  Primero crea el Permiso TSA para generar el consecutivo que enlazará las verificaciones.
                </p>
              )}
            </div>

            <div
              className={`grid grid-cols-1 gap-3 ${
                isInvernadero ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'
              }`}
            >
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
              <div>
                <label className={labelCls}>
                  Fecha de inspección <span className="text-red-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={fechaInspeccion}
                  onChange={(e) => setFechaInspeccion(e.target.value)}
                  className={inputCls}
                />
              </div>
              {isInvernadero && (
                <div>
                  <label className={labelCls}>
                    Bloque <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={bloqueInvernadero}
                    onChange={(e) => setBloqueInvernadero(e.target.value)}
                    placeholder="Ej. Bloque 3"
                    className={inputCls}
                  />
                </div>
              )}
            </div>
          </section>

          {/* Checklist */}
          <section className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56]">
                  2. {isInvernadero ? 'Lista de verificación para invernaderos' : 'Aspectos a inspeccionar'} ({itemsDef.length} ítems)
                </h3>
                {isInvernadero ? (
                  <p className="text-[11px] text-slate-600">
                    Evaluación por poste: <strong>{summary.answered}/{summary.total}</strong> · C (Cumple): {summary.si} · NC (No cumple): {summary.no}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-600">
                    Avance: <strong>{summary.answered}/{summary.total}</strong> · SI: {summary.si} · NO: {summary.no} · N/A: {summary.na}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleMarkAllSI}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isInvernadero ? 'Marcar todo C' : 'Marcar todo SI'}
              </button>
            </div>

            {isInvernadero ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs min-w-[760px]">
                  <thead>
                    <tr className="bg-[#008C56] text-white">
                      <th
                        rowSpan={3}
                        className="border border-emerald-700/60 px-3 py-2 text-center text-[11px] font-black uppercase w-36"
                      >
                        Componente
                      </th>
                      <th
                        rowSpan={3}
                        className="border border-emerald-700/60 px-3 py-2 text-center text-[11px] font-black uppercase"
                      >
                        Ítem a evaluar
                      </th>
                      <th
                        colSpan={6}
                        className="border border-emerald-700/60 px-2 py-1.5 text-center text-[11px] font-black uppercase"
                      >
                        BLOQUE: {bloqueInvernadero.trim() || '____'}
                      </th>
                    </tr>
                    <tr className="bg-[#008C56] text-white">
                      {(['poste1', 'poste2', 'poste3'] as const).map((poste, pIdx) => (
                        <th
                          key={poste}
                          colSpan={2}
                          className="border border-emerald-700/60 px-1 py-1 text-center text-[10px] font-bold uppercase w-24"
                        >
                          <div className="flex items-center justify-center gap-1">
                            <span>Poste {pIdx + 1}</span>
                            <button
                              type="button"
                              onClick={() => handleMarkPosteColumnAll(poste, 'C')}
                              title={`Marcar todo C en Poste ${pIdx + 1}`}
                              className="rounded bg-white/20 hover:bg-white/35 px-1 text-[9px] font-black cursor-pointer"
                            >
                              C
                            </button>
                          </div>
                        </th>
                      ))}
                    </tr>
                    <tr className="bg-[#007346] text-white text-[10px] font-bold">
                      {(['poste1', 'poste2', 'poste3'] as const).map((poste) => (
                        <React.Fragment key={`${poste}-sub`}>
                          <th className="border border-emerald-800/60 px-1 py-1 text-center w-12">C</th>
                          <th className="border border-emerald-800/60 px-1 py-1 text-center w-12">NC</th>
                        </React.Fragment>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {invernaderoGroups.map((grp) =>
                      grp.items.map((it, rowIdx) => {
                        const current = items[it.id] || {
                          respuesta: '',
                          observaciones: '',
                          poste1: '',
                          poste2: '',
                          poste3: '',
                        };
                        return (
                          <tr key={it.id} className="hover:bg-slate-50/70">
                            {rowIdx === 0 && (
                              <td
                                rowSpan={grp.items.length}
                                className="border border-slate-200 bg-slate-50 px-2.5 py-2 text-center align-middle text-[11px] font-black text-[#0A2958] uppercase"
                              >
                                {grp.grupo}
                              </td>
                            )}
                            <td className="border border-slate-200 px-3 py-2 text-xs text-slate-800 leading-snug">
                              {it.aspecto}
                            </td>
                            {(['poste1', 'poste2', 'poste3'] as const).map((poste) => {
                              const val = current[poste] || '';
                              return (
                                <React.Fragment key={`${it.id}-${poste}`}>
                                  <td className="border border-slate-200 p-1 text-center align-middle">
                                    <button
                                      type="button"
                                      onClick={() => handleTogglePoste(it.id, poste, 'C')}
                                      className={`w-full rounded-md py-1.5 text-[11px] font-black transition-colors cursor-pointer ${
                                        val === 'C'
                                          ? 'bg-emerald-600 text-white shadow-2xs'
                                          : 'bg-white text-slate-400 hover:bg-emerald-50 hover:text-emerald-700'
                                      }`}
                                    >
                                      {val === 'C' ? 'X' : 'C'}
                                    </button>
                                  </td>
                                  <td className="border border-slate-200 p-1 text-center align-middle">
                                    <button
                                      type="button"
                                      onClick={() => handleTogglePoste(it.id, poste, 'NC')}
                                      className={`w-full rounded-md py-1.5 text-[11px] font-black transition-colors cursor-pointer ${
                                        val === 'NC'
                                          ? 'bg-red-600 text-white shadow-2xs'
                                          : 'bg-white text-slate-400 hover:bg-red-50 hover:text-red-700'
                                      }`}
                                    >
                                      {val === 'NC' ? 'X' : 'NC'}
                                    </button>
                                  </td>
                                </React.Fragment>
                              );
                            })}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {itemsDef.map((it, idx) => {
                  const prev = idx > 0 ? itemsDef[idx - 1] : null;
                  const showGrupo = Boolean(it.grupo && it.grupo !== prev?.grupo);
                  const showSubgrupo = Boolean(
                    it.subgrupo && (it.subgrupo !== prev?.subgrupo || it.grupo !== prev?.grupo)
                  );
                  const current = items[it.id] || { respuesta: '', observaciones: '' };

                  const handleMarkGrupo = (grupoName: string, val: RespuestaTSA) => {
                    setItems((prevItems) => {
                      const next = { ...prevItems };
                      itemsDef
                        .filter((x) => x.grupo === grupoName)
                        .forEach((x) => {
                          next[x.id] = { ...(next[x.id] || { observaciones: '' }), respuesta: val };
                        });
                      return next;
                    });
                  };

                  return (
                    <React.Fragment key={it.id}>
                      {showGrupo && it.grupo && (
                        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0A2958] px-4 py-2 text-white">
                          <span className="text-xs font-bold tracking-wide">
                            {it.grupo}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleMarkGrupo(it.grupo!, 'SI')}
                              className="rounded bg-emerald-600 hover:bg-emerald-700 px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                            >
                              Todo SI
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMarkGrupo(it.grupo!, 'NA')}
                              className="rounded bg-white/20 hover:bg-white/30 px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                            >
                              Todo N/A
                            </button>
                          </div>
                        </div>
                      )}
                      {showSubgrupo && it.subgrupo && (
                        <div className="bg-slate-100/90 px-4 py-1.5 border-y border-slate-200/80">
                          <span className="text-xs font-bold text-[#008C56]">
                            {it.subgrupo}
                          </span>
                        </div>
                      )}
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 p-3 items-center hover:bg-slate-50/60">
                        <div className="lg:col-span-6 flex items-start gap-2.5">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[10px] font-bold text-slate-600 mt-0.5 tabular-nums">
                            {idx + 1}
                          </span>
                          <span className="text-xs text-slate-800 leading-snug">{it.aspecto}</span>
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
                                  setItems((prevItems) => ({
                                    ...prevItems,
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
                              setItems((prevItems) => ({
                                ...prevItems,
                                [it.id]: { ...current, observaciones: e.target.value },
                              }))
                            }
                            placeholder="Observaciones..."
                            className={inputCls}
                          />
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </section>

          {/* Concepto final */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#0A2958] border-b border-slate-100 pb-2">
              3. Concepto final y observaciones generales
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-center">
              <div className="md:col-span-7 text-xs font-bold text-slate-800">
                {isInvernadero
                  ? '¿El invernadero se encuentra en condiciones seguras para trabajo en alturas?'
                  : '¿El sistema de acceso se encuentra en óptimas condiciones para continuar en uso?'}
              </div>
              <div className="md:col-span-5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEnOptimasCondiciones('SI')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
                    enOptimasCondiciones === 'SI'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  SI (Apto)
                </button>
                <button
                  type="button"
                  onClick={() => setEnOptimasCondiciones('NO')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
                    enOptimasCondiciones === 'NO'
                      ? 'bg-red-600 text-white border-red-600'
                      : 'bg-white text-red-700 border-red-200 hover:bg-red-50'
                  }`}
                >
                  <XCircle className="w-4 h-4" />
                  NO (No apto)
                </button>
              </div>
            </div>

            <div>
              <label className={labelCls}>Observaciones generales</label>
              <textarea
                rows={2}
                value={observacionesGenerales}
                onChange={(e) => setObservacionesGenerales(e.target.value)}
                placeholder="Registra hallazgos, acciones correctivas o restricciones de uso..."
                className={inputCls}
              />
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56] border-b border-slate-100 pb-2">
              4. Responsable de la inspección y firma
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-start">
              <div className="md:col-span-5">
                <label className={labelCls}>
                  Responsable de la inspección <span className="text-red-600">*</span>
                </label>
                <select
                  required
                  value={responsableNombre}
                  onChange={(e) => setResponsableNombre(e.target.value)}
                  className={inputCls}
                >
                  <option value="">
                    {sedeId
                      ? `Seleccionar responsable (${storageService.resolveEmergencySedeCode(sedeId).replace('MG-', 'Sede ')})...`
                      : 'Seleccionar responsable de la inspección...'}
                  </option>
                  {!hasCurrentResponsableInList && responsableNombre && (
                    <option value={responsableNombre}>{responsableNombre}</option>
                  )}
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
                </select>
              </div>
              <div className="md:col-span-7">
                <SignaturePad
                  label="Firma del responsable de la inspección"
                  value={firma}
                  onChange={setFirma}
                />
              </div>
            </div>
          </section>
        </form>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-5 py-3">
          <button
            type="button"
            onClick={handlePreview}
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
              Guardar verificación
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
