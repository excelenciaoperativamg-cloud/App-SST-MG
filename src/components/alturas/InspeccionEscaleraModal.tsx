import React, { useEffect, useMemo, useState } from 'react';
import { formatSedeShort } from '../../config/constants';
import {
  X,
  Save,
  FileText,
  AlertCircle,
  CheckCircle2,
  XCircle,
  ClipboardCheck,
} from 'lucide-react';
import {
  EscaleraHojaVida,
  EscaleraInspeccionFormato,
  INSPECCION_ESCALERA_ITEMS,
  InspeccionEscaleraRespuesta,
  RespuestaInspeccionEscalera,
} from '../../types/alturas';
import { useAuth } from '../../context/AuthContext';
import { useSST } from '../../context/SSTContext';
import { storageService } from '../../services/storageService';
import { inspeccionEscaleraPdfService } from '../../services/inspeccionEscaleraPdfService';
import { GeneratedPdfResult } from '../../services/brigadaPdfService';
import { SignaturePad } from '../common/SignaturePad';

interface InspeccionEscaleraModalProps {
  isOpen: boolean;
  onClose: () => void;
  recordToEdit?: EscaleraInspeccionFormato | null;
  defaultSedeId?: string;
  onSaved: (record: EscaleraInspeccionFormato) => void;
  onPreviewPdf?: (pdf: GeneratedPdfResult) => void;
}

const buildEmptyItems = (): Record<string, InspeccionEscaleraRespuesta> => {
  const map: Record<string, InspeccionEscaleraRespuesta> = {};
  INSPECCION_ESCALERA_ITEMS.forEach((it) => {
    map[it.id] = { respuesta: '', observaciones: '' };
  });
  return map;
};

const todayISO = () => new Date().toISOString().split('T')[0];

const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#008C56] focus:outline-none focus:ring-2 focus:ring-emerald-100 transition-colors';
const labelCls = 'block text-[11px] font-semibold text-slate-700 mb-1';

export const InspeccionEscaleraModal: React.FC<InspeccionEscaleraModalProps> = ({
  isOpen,
  onClose,
  recordToEdit,
  defaultSedeId,
  onSaved,
  onPreviewPdf,
}) => {
  const { user } = useAuth();
  const { sedes } = useSST();

  const [escalerasHV, setEscalerasHV] = useState<EscaleraHojaVida[]>([]);
  const [allResponsables, setAllResponsables] = useState(() =>
    storageService.getEmergencyResponsablesBySede('TODAS')
  );

  // Header metadata
  const [versionDocumento, setVersionDocumento] = useState('Versión 1');
  const [fechaDocumento, setFechaDocumento] = useState('jun-23');
  const [escaleraId, setEscaleraId] = useState('');
  const [escaleraIdentificador, setEscaleraIdentificador] = useState('');
  const [sedeId, setSedeId] = useState('');

  // Inspection header
  const [area, setArea] = useState('');
  const [responsableNombre, setResponsableNombre] = useState('');
  const [cargo, setCargo] = useState('');
  const [firma, setFirma] = useState('');
  const [fechaInspeccion, setFechaInspeccion] = useState(todayISO());

  // Equipment data
  const [marca, setMarca] = useState('');
  const [serial, setSerial] = useState('');
  const [fechaFabricacion, setFechaFabricacion] = useState('');

  // 13 checklist items
  const [items, setItems] =
    useState<Record<string, InspeccionEscaleraRespuesta>>(buildEmptyItems);

  // Closing fields
  const [enOptimasCondiciones, setEnOptimasCondiciones] = useState<'SI' | 'NO' | ''>(
    ''
  );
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
    setEscalerasHV(storageService.getAlturasHVEscaleras());
    setAllResponsables(storageService.getEmergencyResponsablesBySede('TODAS'));

    if (recordToEdit) {
      setVersionDocumento(recordToEdit.versionDocumento || 'Versión 1');
      setFechaDocumento(recordToEdit.fechaDocumento || 'jun-23');
      setEscaleraId(recordToEdit.escaleraId || '');
      setEscaleraIdentificador(recordToEdit.escaleraIdentificador || '');
      setSedeId(recordToEdit.sedeId || '');
      setArea(recordToEdit.area || '');
      setResponsableNombre(recordToEdit.responsableNombre || '');
      setCargo(recordToEdit.cargo || '');
      setFirma(recordToEdit.firma || '');
      setFechaInspeccion(recordToEdit.fechaInspeccion || todayISO());
      setMarca(recordToEdit.marca || '');
      setSerial(recordToEdit.serial || '');
      setFechaFabricacion(recordToEdit.fechaFabricacion || '');
      const merged = buildEmptyItems();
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
      setFechaDocumento('jun-23');
      setEscaleraId('');
      setEscaleraIdentificador('');
      setSedeId(initSede);
      setArea('');
      setResponsableNombre('');
      setCargo('');
      setFirma('');
      setFechaInspeccion(todayISO());
      setMarca('');
      setSerial('');
      setFechaFabricacion('');
      setItems(buildEmptyItems());
      setEnOptimasCondiciones('');
      setObservacionesGenerales('');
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
      const code = storageService.resolveEmergencySedeCode(item.sedeId || item.sedeRaw || '').toUpperCase() || 'OTRAS';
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
    INSPECCION_ESCALERA_ITEMS.forEach((it) => {
      const r = items[it.id]?.respuesta;
      if (r === 'SI') si += 1;
      else if (r === 'NO') no += 1;
      else if (r === 'NA') na += 1;
    });
    return {
      si,
      no,
      na,
      answered: si + no + na,
      total: INSPECCION_ESCALERA_ITEMS.length,
    };
  }, [items]);

  if (!isOpen) return null;

  const handleSelectHV = (selectedId: string) => {
    setEscaleraId(selectedId);
    const hv = escalerasHV.find((h) => h.id === selectedId);
    if (!hv) {
      setEscaleraIdentificador('');
      return;
    }
    setEscaleraIdentificador(hv.identificador);
    if (hv.sedeId) setSedeId(hv.sedeId);
    if (hv.marca) setMarca(hv.marca);
    if (hv.serie) setSerial(hv.serie);
    if (hv.fechaFabricacion) setFechaFabricacion(hv.fechaFabricacion);
    if (hv.area && !area) setArea(hv.area);
  };

  const handleSelectResponsable = (selectedName: string) => {
    setResponsableNombre(selectedName);
    if (!selectedName) return;
    const pool = sedeId ? responsablesForSede : allResponsables;
    const matched = pool.find((item) => item.nombre === selectedName);
    if (matched?.cargo && !cargo.trim()) {
      setCargo(matched.cargo);
    }
  };

  const setItemResponse = (id: string, respuesta: RespuestaInspeccionEscalera) => {
    setItems((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || { respuesta: '', observaciones: '' }), respuesta },
    }));
  };

  const setItemObs = (id: string, observaciones: string) => {
    setItems((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || { respuesta: '', observaciones: '' }), observaciones },
    }));
  };

  const handleMarkAllSI = () => {
    setItems((prev) => {
      const next = { ...prev };
      INSPECCION_ESCALERA_ITEMS.forEach((it) => {
        next[it.id] = { ...(next[it.id] || { observaciones: '' }), respuesta: 'SI' };
      });
      return next;
    });
  };

  const buildPayload = (): EscaleraInspeccionFormato => {
    const now = new Date().toISOString();
    return {
      id: recordToEdit?.id || `iesc-${Date.now()}`,
      versionDocumento: versionDocumento.trim() || 'Versión 1',
      fechaDocumento: fechaDocumento.trim() || 'jun-23',
      escaleraId: escaleraId || undefined,
      escaleraIdentificador: escaleraIdentificador.trim() || undefined,
      sedeId: sedeId.trim(),
      area: area.trim(),
      responsableNombre: responsableNombre.trim(),
      cargo: cargo.trim(),
      firma,
      fechaInspeccion,
      marca: marca.trim(),
      serial: serial.trim(),
      fechaFabricacion,
      items,
      enOptimasCondiciones,
      observacionesGenerales: observacionesGenerales.trim(),
      createdAt: recordToEdit?.createdAt || now,
      updatedAt: now,
      createdBy: recordToEdit?.createdBy || user?.email || 'sistema',
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fechaInspeccion) {
      setErrorMsg('Selecciona la fecha de inspección.');
      return;
    }
    if (!responsableNombre.trim()) {
      setErrorMsg('Ingresa el nombre del responsable de la inspección.');
      return;
    }
    const unanswered = INSPECCION_ESCALERA_ITEMS.filter(
      (it) => !items[it.id]?.respuesta
    );
    if (unanswered.length > 0) {
      setErrorMsg(
        `Faltan ${unanswered.length} aspecto(s) por evaluar (SI, NO o N/A).`
      );
      return;
    }
    if (!enOptimasCondiciones) {
      setErrorMsg(
        'Indica si el mecanismo de acceso está en óptimas condiciones para continuar en uso (SI o NO).'
      );
      return;
    }

    const saved = storageService.saveAlturasInspeccionEscalera(buildPayload(), {
      email: user?.email || 'desconocido',
      name: user?.displayName || 'Usuario SST',
    });
    onSaved(saved);
    onClose();
  };

  const handlePreviewPdf = async () => {
    const pdf = await inspeccionEscaleraPdfService.generatePdf(buildPayload());
    if (onPreviewPdf) {
      onPreviewPdf(pdf);
    } else {
      pdf.save();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="w-full max-w-5xl max-h-[94vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-[#0A2958] text-white px-5 py-3.5 flex items-center justify-between gap-3 border-b-4 border-[#009E60]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black truncate">
                {recordToEdit
                  ? `Editar inspección de escalera — ${recordToEdit.escaleraIdentificador || recordToEdit.serial || recordToEdit.fechaInspeccion}`
                  : 'Nueva inspección de escalera de extensión dieléctrica'}
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {versionDocumento} · {fechaDocumento} · Módulo Alturas
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar formulario"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-slate-50/60"
        >
          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Vinculación opcional con HV Escalera + Sede */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-3 gap-3.5 shadow-2xs">
            <div className="md:col-span-2">
              <label className={labelCls}>
                Vincular con hoja de vida registrada (opcional)
              </label>
              <select
                value={escaleraId}
                onChange={(e) => handleSelectHV(e.target.value)}
                className={inputCls}
              >
                <option value="">— Selecciona una escalera o diligencia manualmente —</option>
                {escalerasHV.map((hv) => (
                  <option key={hv.id} value={hv.id}>
                    {hv.identificador}
                    {hv.marca ? ` · ${hv.marca}` : ''}
                    {hv.serie ? ` · Serie: ${hv.serie}` : ''}
                    {hv.sedeId ? ` (${hv.sedeId})` : ''}
                  </option>
                ))}
              </select>
              {escaleraId && (
                <p className="text-[10px] text-emerald-700 font-medium mt-1">
                  Al guardar, esta inspección actualizará automáticamente la sección 5 (Última inspección) de la hoja de vida vinculada.
                </p>
              )}
            </div>

            <div>
              <label className={labelCls}>Sede</label>
              <select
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
          </section>

          {/* Datos del responsable y fecha */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className={labelCls}>Área</label>
                <input
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="Ej. Mantenimiento / MIPE"
                  className={inputCls}
                />
              </div>

              <div className="lg:col-span-2">
                <label className={labelCls}>
                  Nombre del responsable de la inspección{' '}
                  <span className="text-red-600">*</span>
                </label>
                <select
                  required
                  value={responsableNombre}
                  onChange={(e) => handleSelectResponsable(e.target.value)}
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

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-start">
              <div className="md:col-span-4 space-y-3">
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
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] text-amber-900 leading-snug">
                  <strong>Recuerde:</strong> Verifique todos los componentes de la
                  escalera, esto podría salvaguardar su vida; notifique al
                  coordinador si identifica o tiene alguna duda durante la
                  inspección.
                </div>
              </div>

              <div className="md:col-span-8">
                <SignaturePad
                  label="Firma del responsable de la inspección"
                  value={firma}
                  onChange={setFirma}
                />
              </div>
            </div>
          </section>

          {/* Datos del equipo + referencia visual */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <div className="bg-[#009E60] px-4 py-2 text-xs font-black uppercase tracking-wide text-white">
              Datos del equipo — Escalera de extensión
            </div>
            <div className="p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-2 flex justify-center">
                <img
                  src="/assets/alturas/escalera_extension.png"
                  alt="Escalera de extensión dieléctrica"
                  className="h-28 w-auto object-contain"
                />
              </div>
              <div className="md:col-span-10 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className={labelCls}>Marca</label>
                  <input
                    type="text"
                    value={marca}
                    onChange={(e) => setMarca(e.target.value)}
                    placeholder="Ej. Werner"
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
                <div>
                  <label className={labelCls}>Fecha de fabricación</label>
                  <input
                    type="date"
                    value={fechaFabricacion}
                    onChange={(e) => setFechaFabricacion(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Tabla de 13 aspectos a inspeccionar */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <div className="bg-[#009E60] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-black uppercase tracking-wide text-white">
                Aspectos a inspeccionar — Componentes ({summary.answered}/
                {summary.total})
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleMarkAllSI}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/20 hover:bg-white/30 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Marcar todos SI</span>
                </button>
                <span className="rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-black text-[#0A2958]">
                  SI: {summary.si} · NO: {summary.no} · N/A: {summary.na}
                </span>
              </div>
            </div>

            <div className="divide-y divide-slate-200">
              {INSPECCION_ESCALERA_ITEMS.map((item, idx) => {
                const entry = items[item.id] || {
                  respuesta: '',
                  observaciones: '',
                };
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3 items-start ${
                      entry.respuesta === 'NO' ? 'bg-red-50/40' : 'bg-white'
                    }`}
                  >
                    <div className="lg:col-span-5 text-xs">
                      <p className="font-semibold text-slate-800 leading-snug">
                        <strong className="text-[#0A2958] mr-1.5">
                          {idx + 1}.
                        </strong>
                        {item.aspecto}
                      </p>
                      {item.detalle && (
                        <p className="text-[11px] text-slate-500 mt-0.5 pl-4 leading-snug">
                          {item.detalle}
                        </p>
                      )}
                    </div>

                    <div className="lg:col-span-3 flex items-center gap-1.5 shrink-0">
                      {(['SI', 'NO', 'NA'] as const).map((opt) => {
                        const active = entry.respuesta === opt;
                        const label = opt === 'NA' ? 'N/A' : opt;
                        const activeCls =
                          opt === 'SI'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : opt === 'NO'
                            ? 'bg-[#E60000] text-white border-[#E60000] shadow-xs'
                            : 'bg-slate-600 text-white border-slate-600 shadow-xs';
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setItemResponse(item.id, opt)}
                            className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                              active
                                ? activeCls
                                : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="lg:col-span-4">
                      <input
                        type="text"
                        value={entry.observaciones}
                        onChange={(e) => setItemObs(item.id, e.target.value)}
                        placeholder="Especifique, describa observaciones..."
                        className={inputCls}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Resultado final & Observaciones generales */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-xs font-black text-[#0A2958] uppercase">
                Mecanismo de acceso en óptimas condiciones para continuar en uso{' '}
                <span className="text-red-600">*</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setEnOptimasCondiciones('SI')}
                  className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-black border transition-all cursor-pointer ${
                    enOptimasCondiciones === 'SI'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-50'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>SI</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEnOptimasCondiciones('NO')}
                  className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-black border transition-all cursor-pointer ${
                    enOptimasCondiciones === 'NO'
                      ? 'bg-[#E60000] text-white border-[#E60000] shadow-xs'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-red-50'
                  }`}
                >
                  <XCircle className="w-4 h-4" />
                  <span>NO</span>
                </button>
              </div>
            </div>

            <div>
              <label className={labelCls}>Observaciones generales</label>
              <textarea
                rows={3}
                value={observacionesGenerales}
                onChange={(e) => setObservacionesGenerales(e.target.value)}
                placeholder="Registra hallazgos generales, recomendaciones o acciones correctivas..."
                className={inputCls}
              />
            </div>
          </section>

          {/* Footer actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={handlePreviewPdf}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#008C56] bg-emerald-50 hover:bg-emerald-100 px-4 py-2.5 text-xs font-bold text-[#007346] transition-colors cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>Vista previa PDF</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-4 py-2.5 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#008C56] hover:bg-[#007346] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>
                  {recordToEdit ? 'Guardar cambios' : 'Guardar inspección'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
