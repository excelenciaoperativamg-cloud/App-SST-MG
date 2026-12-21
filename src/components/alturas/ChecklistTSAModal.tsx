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
  InspeccionTSAChecklistRecord,
  RespuestaTSA,
  SISTEMAS_ACCESO_TIPOS,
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
  defaultSedeId?: string;
  onSaved: (record: InspeccionTSAChecklistRecord) => void;
  onPreviewPdf?: (pdf: GeneratedPdfResult) => void;
}

const todayISO = () => new Date().toISOString().split('T')[0];

const buildEmptyItems = (tipoLista: TipoChecklistTSA) => {
  const source =
    tipoLista === 'invernaderos'
      ? CHECKLIST_INVERNADEROS_ITEMS
      : CHECKLIST_SISTEMAS_ACCESO_ITEMS;
  const map: Record<string, { respuesta: RespuestaTSA; observaciones: string }> = {};
  source.forEach((it) => {
    map[it.id] = { respuesta: '', observaciones: '' };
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

  const [versionDocumento, setVersionDocumento] = useState('Versión 1');
  const [fechaDocumento, setFechaDocumento] = useState('dic-26');
  const [sedeId, setSedeId] = useState('');
  const [area, setArea] = useState('');
  const [fechaInspeccion, setFechaInspeccion] = useState(todayISO());

  // Sistemas de acceso
  const [tipoSistemaAcceso, setTipoSistemaAcceso] = useState(SISTEMAS_ACCESO_TIPOS[0]);
  const [identificadorEquipo, setIdentificadorEquipo] = useState('');
  const [marca, setMarca] = useState('');
  const [serial, setSerial] = useState('');
  const [ubicacionEspecifica, setUbicacionEspecifica] = useState('');

  // Invernaderos
  const [bloqueInvernadero, setBloqueInvernadero] = useState('');
  const [naveSector, setNaveSector] = useState('');
  const [laborARealizar, setLaborARealizar] = useState('');
  const [condicionClimatica, setCondicionClimatica] = useState('Despejado / seco');
  const [velocidadViento, setVelocidadViento] = useState('');

  // Responsable
  const [responsableNombre, setResponsableNombre] = useState('');
  const [cargo, setCargo] = useState('');
  const [firma, setFirma] = useState('');

  // Items
  const [items, setItems] = useState(() => buildEmptyItems(tipoLista));
  const [enOptimasCondiciones, setEnOptimasCondiciones] = useState<'SI' | 'NO' | ''>('');
  const [observacionesGenerales, setObservacionesGenerales] = useState('');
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
    setAllResponsables(storageService.getEmergencyResponsablesBySede('TODAS'));

    if (recordToEdit) {
      setVersionDocumento(recordToEdit.versionDocumento || 'Versión 1');
      setFechaDocumento(recordToEdit.fechaDocumento || 'dic-26');
      setSedeId(recordToEdit.sedeId || '');
      setArea(recordToEdit.area || '');
      setFechaInspeccion(recordToEdit.fechaInspeccion || todayISO());
      setTipoSistemaAcceso(recordToEdit.tipoSistemaAcceso || SISTEMAS_ACCESO_TIPOS[0]);
      setIdentificadorEquipo(recordToEdit.identificadorEquipo || '');
      setMarca(recordToEdit.marca || '');
      setSerial(recordToEdit.serial || '');
      setUbicacionEspecifica(recordToEdit.ubicacionEspecifica || '');
      setBloqueInvernadero(recordToEdit.bloqueInvernadero || '');
      setNaveSector(recordToEdit.naveSector || '');
      setLaborARealizar(recordToEdit.laborARealizar || '');
      setCondicionClimatica(recordToEdit.condicionClimatica || 'Despejado / seco');
      setVelocidadViento(recordToEdit.velocidadViento || '');
      setResponsableNombre(recordToEdit.responsableNombre || '');
      setCargo(recordToEdit.cargo || '');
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
        defaultSedeId && defaultSedeId !== 'TODAS'
          ? defaultSedeId
          : user?.siteId && user.siteId !== 'TODAS'
          ? user.siteId
          : '';
      setVersionDocumento('Versión 1');
      setFechaDocumento('dic-26');
      setSedeId(initSede);
      setArea(isInvernadero ? 'Invernaderos' : '');
      setFechaInspeccion(todayISO());
      setTipoSistemaAcceso(SISTEMAS_ACCESO_TIPOS[0]);
      setIdentificadorEquipo('');
      setMarca('');
      setSerial('');
      setUbicacionEspecifica('');
      setBloqueInvernadero('');
      setNaveSector('');
      setLaborARealizar('');
      setCondicionClimatica('Despejado / seco');
      setVelocidadViento('');
      setResponsableNombre('');
      setCargo('');
      setFirma('');
      setItems(buildEmptyItems(tipoLista));
      setEnOptimasCondiciones('');
      setObservacionesGenerales('');
    }
  }, [isOpen, recordToEdit, tipoLista, isInvernadero, defaultSedeId, user]);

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
  }, [items, itemsDef]);

  if (!isOpen) return null;

  const handleMarkAllSI = () => {
    setItems((prev) => {
      const next = { ...prev };
      itemsDef.forEach((it) => {
        next[it.id] = { ...(next[it.id] || { observaciones: '' }), respuesta: 'SI' };
      });
      return next;
    });
  };

  const buildRecord = (): InspeccionTSAChecklistRecord => ({
    id: recordToEdit?.id || `chk-${tipoLista}-${Date.now()}`,
    tipoLista,
    versionDocumento: versionDocumento.trim() || 'Versión 1',
    fechaDocumento: fechaDocumento.trim() || 'dic-26',
    sedeId: sedeId.trim(),
    area: area.trim(),
    fechaInspeccion,
    tipoSistemaAcceso: isInvernadero ? undefined : tipoSistemaAcceso,
    identificadorEquipo: isInvernadero ? undefined : identificadorEquipo.trim(),
    marca: isInvernadero ? undefined : marca.trim(),
    serial: isInvernadero ? undefined : serial.trim(),
    ubicacionEspecifica: isInvernadero ? undefined : ubicacionEspecifica.trim(),
    bloqueInvernadero: isInvernadero ? bloqueInvernadero.trim() : undefined,
    naveSector: isInvernadero ? naveSector.trim() : undefined,
    laborARealizar: isInvernadero ? laborARealizar.trim() : undefined,
    condicionClimatica: isInvernadero ? condicionClimatica : undefined,
    velocidadViento: isInvernadero ? velocidadViento.trim() : undefined,
    responsableNombre: responsableNombre.trim(),
    cargo: cargo.trim(),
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
    if (!isInvernadero && !identificadorEquipo.trim() && !serial.trim()) {
      setErrorMsg('Indica el identificador o serial del sistema de acceso.');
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
                Trabajo Seguro en Alturas (TSA) · Gestiones y Representaciones Chía S.A.S.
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
              <div>
                <label className={labelCls}>Cargo</label>
                <input
                  type="text"
                  value={cargo}
                  onChange={(e) => setCargo(e.target.value)}
                  placeholder="Cargo del responsable"
                  className={inputCls}
                />
              </div>
            </div>

            {isInvernadero ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className={labelCls}>
                    Bloque / invernadero <span className="text-red-600">*</span>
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
                <div>
                  <label className={labelCls}>Nave / sector</label>
                  <input
                    type="text"
                    value={naveSector}
                    onChange={(e) => setNaveSector(e.target.value)}
                    placeholder="Ej. Nave 2 - Costado norte"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Condición climática</label>
                  <select
                    value={condicionClimatica}
                    onChange={(e) => setCondicionClimatica(e.target.value)}
                    className={inputCls}
                  >
                    <option value="Despejado / seco">Despejado / seco</option>
                    <option value="Nublado sin lluvia">Nublado sin lluvia</option>
                    <option value="Viento moderado">Viento moderado</option>
                    <option value="Lluvia / tormenta (no apto)">Lluvia / tormenta (no apto)</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Velocidad viento (opcional)</label>
                  <input
                    type="text"
                    value={velocidadViento}
                    onChange={(e) => setVelocidadViento(e.target.value)}
                    placeholder="Ej. 12 km/h"
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-4">
                  <label className={labelCls}>Labor a realizar en el invernadero</label>
                  <input
                    type="text"
                    value={laborARealizar}
                    onChange={(e) => setLaborARealizar(e.target.value)}
                    placeholder="Ej. Cambio de plástico, reparación de canal, instalación de cortina..."
                    className={inputCls}
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className={labelCls}>Tipo de sistema de acceso</label>
                  <select
                    value={tipoSistemaAcceso}
                    onChange={(e) => setTipoSistemaAcceso(e.target.value)}
                    className={inputCls}
                  >
                    {SISTEMAS_ACCESO_TIPOS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>
                    Identificador / código <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={identificadorEquipo}
                    onChange={(e) => setIdentificadorEquipo(e.target.value)}
                    placeholder="Ej. ESC-HA-01"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Marca</label>
                  <input
                    type="text"
                    value={marca}
                    onChange={(e) => setMarca(e.target.value)}
                    placeholder="Marca del equipo"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Serial</label>
                  <input
                    type="text"
                    value={serial}
                    onChange={(e) => setSerial(e.target.value)}
                    placeholder="Número de serie"
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className={labelCls}>Ubicación específica</label>
                  <input
                    type="text"
                    value={ubicacionEspecifica}
                    onChange={(e) => setUbicacionEspecifica(e.target.value)}
                    placeholder="Lugar donde se inspecciona / utiliza el equipo"
                    className={inputCls}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-start pt-1">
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

          {/* Checklist */}
          <section className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56]">
                  2. Aspectos a inspeccionar ({itemsDef.length} ítems)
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
              {itemsDef.map((it, idx) => {
                const current = items[it.id] || { respuesta: '', observaciones: '' };
                return (
                  <div
                    key={it.id}
                    className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 p-3 items-center hover:bg-slate-50/60"
                  >
                    <div className="lg:col-span-6 flex items-start gap-2.5">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[10px] font-bold text-slate-600 mt-0.5">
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
                              setItems((prev) => ({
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
                          setItems((prev) => ({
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
