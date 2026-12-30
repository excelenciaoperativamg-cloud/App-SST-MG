import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Save,
  FileText,
  Plus,
  Trash2,
  Waves,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Users,
  ShieldCheck,
  ClipboardCheck,
  Ban,
} from 'lucide-react';
import {
  RESERVORIO_CATEGORIAS,
  RESERVORIO_CHECKLIST_ITEMS,
  RESERVORIO_NOTA_ENCABEZADO,
  RESERVORIO_TEXTO_AUTORIZACION,
  RESERVORIO_TEXTO_SOCIALIZACION,
  ReservorioCancelacion,
  ReservorioChecklistResponse,
  ReservorioFirmaCargo,
  ReservorioPermisoRecord,
  ReservorioSocializacionRow,
  computeReservorioEstado,
  createEmptyReservorioRespuestas,
} from '../../types/reservorio';
import { useAuth } from '../../context/AuthContext';
import { useSST } from '../../context/SSTContext';
import { formatSedeShort } from '../../config/constants';
import { storageService } from '../../services/storageService';
import { reservorioPdfService } from '../../services/reservorioPdfService';
import { GeneratedPdfResult } from '../../services/brigadaPdfService';
import { SignaturePad } from '../common/SignaturePad';

interface ReservorioPermisoModalProps {
  isOpen: boolean;
  onClose: () => void;
  recordToEdit?: ReservorioPermisoRecord | null;
  defaultSedeId?: string;
  onSaved: (saved: ReservorioPermisoRecord) => void;
  onPreviewPdf?: (pdf: GeneratedPdfResult) => void;
}

const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/15 transition-all';
const labelCls = 'block text-[11px] font-bold text-slate-700 mb-1';

const createEmptySocializacionRow = (): ReservorioSocializacionRow => ({
  id: `soc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  nombre: '',
  cedula: '',
  firma: '',
});

const emptyFirma = (): ReservorioFirmaCargo => ({ nombre: '', firma: '' });

const emptyCancelacion = (): ReservorioCancelacion => ({
  cancelado: false,
  situacionRiesgo: '',
  fechaCancelacion: '',
  hora: '',
  informadaPor: '',
  informadaCargo: '',
  verificadaPor: '',
  verificadaCargo: '',
});

export const ReservorioPermisoModal: React.FC<ReservorioPermisoModalProps> = ({
  isOpen,
  onClose,
  recordToEdit,
  defaultSedeId,
  onSaved,
  onPreviewPdf,
}) => {
  const { user } = useAuth();
  const { sedes, workers } = useSST();

  const activeWorkers = useMemo(
    () => (workers || []).filter((w) => !w.estado || w.estado.toUpperCase() !== 'INACTIVO'),
    [workers]
  );

  const workerByName = useMemo(() => {
    const map = new Map<string, { cedula: string; cargo: string }>();
    activeWorkers.forEach((w) => {
      if (w.nombre) {
        map.set(w.nombre.trim().toLowerCase(), {
          cedula: String(w.cedula || w.id || ''),
          cargo: String(w.cargo || w.puesto || ''),
        });
      }
    });
    return map;
  }, [activeWorkers]);

  const [consecutivo, setConsecutivo] = useState('');
  const [versionDocumento, setVersionDocumento] = useState('versión 2');
  const [fechaDocumento, setFechaDocumento] = useState('sep-25');
  const [sedeId, setSedeId] = useState('');
  const [ubicacion, setUbicacion] = useState('');
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [horaInicio, setHoraInicio] = useState('');
  const [horaFinalizacion, setHoraFinalizacion] = useState('');
  const [descripcionTrabajo, setDescripcionTrabajo] = useState('');

  const [respuestas, setRespuestas] = useState<
    Record<string, ReservorioChecklistResponse>
  >(createEmptyReservorioRespuestas);

  const [socializacion, setSocializacion] = useState<ReservorioSocializacionRow[]>([
    createEmptySocializacionRow(),
  ]);

  const [trabajoAutorizado, setTrabajoAutorizado] = useState<'SI' | 'NO' | ''>('');
  const [autorizadoMantenimiento, setAutorizadoMantenimiento] =
    useState<ReservorioFirmaCargo>(emptyFirma);
  const [autorizadoMirfe, setAutorizadoMirfe] =
    useState<ReservorioFirmaCargo>(emptyFirma);
  const [autorizadoCoordinadorTsa, setAutorizadoCoordinadorTsa] =
    useState<ReservorioFirmaCargo>(emptyFirma);
  const [autorizadoJefeSst, setAutorizadoJefeSst] =
    useState<ReservorioFirmaCargo>(emptyFirma);

  const [revisadoMirfe, setRevisadoMirfe] =
    useState<ReservorioFirmaCargo>(emptyFirma);
  const [revisadoJefeSst, setRevisadoJefeSst] =
    useState<ReservorioFirmaCargo>(emptyFirma);

  const [cancelacion, setCancelacion] =
    useState<ReservorioCancelacion>(emptyCancelacion);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (recordToEdit) {
      setConsecutivo(recordToEdit.consecutivo || '');
      setVersionDocumento(recordToEdit.versionDocumento || 'versión 2');
      setFechaDocumento(recordToEdit.fechaDocumento || 'sep-25');
      setSedeId(recordToEdit.sedeId || '');
      setUbicacion(recordToEdit.ubicacion || '');
      setFechaInicio(recordToEdit.fechaInicio || '');
      setFechaFin(recordToEdit.fechaFin || '');
      setHoraInicio(recordToEdit.horaInicio || '');
      setHoraFinalizacion(recordToEdit.horaFinalizacion || '');
      setDescripcionTrabajo(recordToEdit.descripcionTrabajo || '');
      setRespuestas({
        ...createEmptyReservorioRespuestas(),
        ...(recordToEdit.respuestas || {}),
      });
      setSocializacion(
        recordToEdit.socializacion && recordToEdit.socializacion.length > 0
          ? recordToEdit.socializacion
          : [createEmptySocializacionRow()]
      );
      setTrabajoAutorizado(recordToEdit.trabajoAutorizado || '');
      setAutorizadoMantenimiento(recordToEdit.autorizadoMantenimiento || emptyFirma());
      setAutorizadoMirfe(recordToEdit.autorizadoMirfe || emptyFirma());
      setAutorizadoCoordinadorTsa(recordToEdit.autorizadoCoordinadorTsa || emptyFirma());
      setAutorizadoJefeSst(recordToEdit.autorizadoJefeSst || emptyFirma());
      setRevisadoMirfe(recordToEdit.revisadoMirfe || emptyFirma());
      setRevisadoJefeSst(recordToEdit.revisadoJefeSst || emptyFirma());
      setCancelacion(recordToEdit.cancelacion || emptyCancelacion());
    } else {
      const today = new Date().toISOString().slice(0, 10);
      const initSede =
        defaultSedeId && defaultSedeId !== 'TODAS'
          ? defaultSedeId
          : user?.siteId && user.siteId !== 'TODAS'
          ? user.siteId
          : '';
      setConsecutivo(storageService.getNextReservorioConsecutivo());
      setVersionDocumento('versión 2');
      setFechaDocumento('sep-25');
      setSedeId(initSede);
      setUbicacion('');
      setFechaInicio(today);
      setFechaFin(today);
      setHoraInicio('');
      setHoraFinalizacion('');
      setDescripcionTrabajo('');
      setRespuestas(createEmptyReservorioRespuestas());
      setSocializacion([createEmptySocializacionRow()]);
      setTrabajoAutorizado('');
      setAutorizadoMantenimiento(emptyFirma());
      setAutorizadoMirfe(emptyFirma());
      setAutorizadoCoordinadorTsa(emptyFirma());
      setAutorizadoJefeSst(emptyFirma());
      setRevisadoMirfe(emptyFirma());
      setRevisadoJefeSst(emptyFirma());
      setCancelacion(emptyCancelacion());
    }
  }, [isOpen, recordToEdit, defaultSedeId, user?.siteId]);

  if (!isOpen) return null;

  const setRespuesta = (id: string, val: 'SI' | 'NO') => {
    setRespuestas((prev) => ({
      ...prev,
      [id]: {
        respuesta: prev[id]?.respuesta === val ? '' : val,
        observaciones: prev[id]?.observaciones || '',
      },
    }));
  };

  const setObservacion = (id: string, obs: string) => {
    setRespuestas((prev) => ({
      ...prev,
      [id]: {
        respuesta: prev[id]?.respuesta || '',
        observaciones: obs,
      },
    }));
  };

  const buildRecord = (): ReservorioPermisoRecord => {
    const partial = {
      cancelacion,
      revisadoMirfe,
      revisadoJefeSst,
      trabajoAutorizado,
    };
    return {
      id: recordToEdit?.id || `res-${Date.now()}`,
      consecutivo: consecutivo.trim() || storageService.getNextReservorioConsecutivo(),
      versionDocumento: versionDocumento.trim() || 'versión 2',
      fechaDocumento: fechaDocumento.trim() || 'sep-25',
      sedeId: sedeId.trim(),
      ubicacion: ubicacion.trim(),
      fechaInicio,
      fechaFin,
      horaInicio,
      horaFinalizacion,
      descripcionTrabajo: descripcionTrabajo.trim(),
      respuestas,
      socializacion: socializacion.filter(
        (r) => r.nombre.trim() || r.cedula.trim() || r.firma
      ),
      trabajoAutorizado,
      autorizadoMantenimiento,
      autorizadoMirfe,
      autorizadoCoordinadorTsa,
      autorizadoJefeSst,
      revisadoMirfe,
      revisadoJefeSst,
      cancelacion,
      estado: computeReservorioEstado(partial),
      createdAt: recordToEdit?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  };

  const validate = (): string | null => {
    if (!fechaInicio) return 'Debes ingresar la fecha de inicio de la labor.';
    if (!ubicacion.trim() && !sedeId.trim()) {
      return 'Debes indicar la sede o ubicación del reservorio.';
    }
    if (!descripcionTrabajo.trim()) {
      return 'Debes ingresar la descripción del trabajo a realizar.';
    }
    return null;
  };

  const handleSave = () => {
    const err = validate();
    if (err) {
      setErrorMsg(err);
      return;
    }
    const saved = storageService.saveReservorioPermiso(buildRecord(), {
      email: user?.email || 'sistema',
      name: user?.displayName || 'Usuario SST',
    });
    onSaved(saved);
    onClose();
  };

  const handlePreviewPdf = async () => {
    setExportingPdf(true);
    try {
      const pdf = await reservorioPdfService.generatePdf(buildRecord());
      if (onPreviewPdf) onPreviewPdf(pdf);
      else pdf.save();
    } finally {
      setExportingPdf(false);
    }
  };

  const estadoActual = computeReservorioEstado({
    cancelacion,
    revisadoMirfe,
    revisadoJefeSst,
    trabajoAutorizado,
  });

  const answeredCount = RESERVORIO_CHECKLIST_ITEMS.filter(
    (item) => respuestas[item.id]?.respuesta === 'SI' || respuestas[item.id]?.respuesta === 'NO'
  ).length;
  const noCount = RESERVORIO_CHECKLIST_ITEMS.filter(
    (item) => respuestas[item.id]?.respuesta === 'NO'
  ).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-2 sm:p-4">
      <div className="flex max-h-[95vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-[#0A2958] via-[#0c4a6e] to-[#0284C7] px-5 py-3.5 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 border border-white/25">
              <Waves className="h-5 w-5 text-cyan-200" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black tracking-tight leading-tight truncate">
                {recordToEdit
                  ? `Editar Permiso de Trabajo en Reservorio · ${consecutivo}`
                  : 'Nuevo Permiso para Trabajo Seguro en Reservorio'}
              </h2>
              <p className="text-[11px] text-white/85 truncate">
                {versionDocumento} · {fechaDocumento} · {answeredCount}/{RESERVORIO_CHECKLIST_ITEMS.length} ítems respondidos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 bg-slate-50/60">
          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Header Notice */}
          <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-center text-[11px] font-bold tracking-wide text-[#0A2958]">
            {RESERVORIO_NOTA_ENCABEZADO}
          </div>

          {/* 1. DATOS GENERALES */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0A2958] px-4 py-2 text-white">
              <span className="text-xs font-black uppercase tracking-wider">
                Datos Generales del Permiso
              </span>
              <span className="text-[11px] font-bold bg-white/15 px-2.5 py-0.5 rounded">
                N° {consecutivo} · {estadoActual.replace('_', ' ')}
              </span>
            </div>
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className={labelCls}>Fecha inicio de la labor *</label>
                <input
                  type="date"
                  value={fechaInicio}
                  onChange={(e) => setFechaInicio(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Fecha fin de la labor</label>
                <input
                  type="date"
                  value={fechaFin}
                  onChange={(e) => setFechaFin(e.target.value)}
                  className={inputCls}
                />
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
                    <option key={s.id} value={formatSedeShort(s.codigo)}>
                      {formatSedeShort(s.codigo)} — {s.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Ubicación *</label>
                <input
                  type="text"
                  value={ubicacion}
                  onChange={(e) => setUbicacion(e.target.value)}
                  placeholder="Ej: Reservorio principal bloque norte"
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
                  value={horaFinalizacion}
                  onChange={(e) => setHoraFinalizacion(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className={labelCls}>Descripción del trabajo a realizar *</label>
                <textarea
                  rows={2}
                  value={descripcionTrabajo}
                  onChange={(e) => setDescripcionTrabajo(e.target.value)}
                  placeholder="Describe detalladamente la labor a realizar en el reservorio..."
                  className={inputCls}
                />
              </div>
            </div>
          </section>

          {/* 2. LISTA DE CHEQUEO (INSTALACIONES, PROCESO, PERSONAS) */}
          {noCount > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                Hay <strong>{noCount}</strong> ítem(s) marcados en <strong>NO</strong>. Verifica observaciones y controles antes de autorizar la labor.
              </span>
            </div>
          )}

          {RESERVORIO_CATEGORIAS.map((categoria) => {
            const items = RESERVORIO_CHECKLIST_ITEMS.filter(
              (item) => item.categoria === categoria
            );
            return (
              <section
                key={categoria}
                className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs"
              >
                <div className="bg-slate-200 px-4 py-2 text-xs font-black uppercase tracking-wider text-slate-900 flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <ClipboardCheck className="h-4 w-4 text-[#0A2958]" />
                    {categoria}
                  </span>
                  <span className="text-[11px] font-bold text-slate-600">
                    {items.length} ítems
                  </span>
                </div>
                <div className="divide-y divide-slate-200">
                  {items.map((item, idx) => {
                    const current = respuestas[item.id] || {
                      respuesta: '',
                      observaciones: '',
                    };
                    return (
                      <div
                        key={item.id}
                        className="p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center hover:bg-slate-50/70 transition-colors"
                      >
                        <div className="lg:col-span-6 text-xs text-slate-800 leading-relaxed font-medium">
                          <span className="font-black text-[#0A2958] mr-1.5">
                            {idx + 1}.
                          </span>
                          {item.pregunta}
                        </div>
                        <div className="lg:col-span-2 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setRespuesta(item.id, 'SI')}
                            className={`flex-1 flex items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                              current.respuesta === 'SI'
                                ? 'bg-emerald-600 border-emerald-700 text-white shadow-xs'
                                : 'bg-white border-slate-300 text-slate-600 hover:bg-emerald-50 hover:border-emerald-300'
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            SI
                          </button>
                          <button
                            type="button"
                            onClick={() => setRespuesta(item.id, 'NO')}
                            className={`flex-1 flex items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                              current.respuesta === 'NO'
                                ? 'bg-red-600 border-red-700 text-white shadow-xs'
                                : 'bg-white border-slate-300 text-slate-600 hover:bg-red-50 hover:border-red-300'
                            }`}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            NO
                          </button>
                        </div>
                        <div className="lg:col-span-4">
                          <input
                            type="text"
                            value={current.observaciones}
                            onChange={(e) => setObservacion(item.id, e.target.value)}
                            placeholder="Observaciones..."
                            className={inputCls}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {/* 3. SOCIALIZACIÓN ANTES DE INICIAR LA LABOR */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-200 px-4 py-2 text-slate-900">
              <span className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
                <Users className="h-4 w-4 text-[#0A2958]" />
                Socialización antes de iniciar la labor
              </span>
              <button
                type="button"
                onClick={() =>
                  setSocializacion((prev) => [...prev, createEmptySocializacionRow()])
                }
                className="inline-flex items-center gap-1 rounded-lg bg-[#0A2958] hover:bg-[#123c7d] px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar trabajador
              </button>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-xs italic text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3 leading-relaxed">
                {RESERVORIO_TEXTO_SOCIALIZACION}
              </p>

              <datalist id="reservorio-workers-list">
                {activeWorkers.map((w) => (
                  <option key={w.id} value={w.nombre}>
                    {w.cedula} — {w.cargo}
                  </option>
                ))}
              </datalist>

              <div className="space-y-3">
                {socializacion.map((row, idx) => (
                  <div
                    key={row.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black text-[#0A2958]">
                        Trabajador #{idx + 1}
                      </span>
                      {socializacion.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSocializacion((prev) =>
                              prev.filter((r) => r.id !== row.id)
                            )
                          }
                          className="text-red-600 hover:bg-red-50 rounded-lg p-1 cursor-pointer"
                          title="Quitar fila"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className={labelCls}>Nombre</label>
                        <input
                          type="text"
                          list="reservorio-workers-list"
                          value={row.nombre}
                          onChange={(e) => {
                            const nombre = e.target.value;
                            const match = workerByName.get(nombre.trim().toLowerCase());
                            setSocializacion((prev) =>
                              prev.map((r) =>
                                r.id === row.id
                                  ? {
                                      ...r,
                                      nombre,
                                      cedula: match ? match.cedula : r.cedula,
                                    }
                                  : r
                              )
                            );
                          }}
                          placeholder="Nombre completo del trabajador"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Cédula</label>
                        <input
                          type="text"
                          value={row.cedula}
                          onChange={(e) => {
                            const cedula = e.target.value;
                            setSocializacion((prev) =>
                              prev.map((r) =>
                                r.id === row.id ? { ...r, cedula } : r
                              )
                            );
                          }}
                          placeholder="Número de documento"
                          className={inputCls}
                        />
                      </div>
                    </div>
                    <SignaturePad
                      label="Firma del trabajador"
                      value={row.firma}
                      onChange={(firma) =>
                        setSocializacion((prev) =>
                          prev.map((r) => (r.id === row.id ? { ...r, firma } : r))
                        )
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 4. AUTORIZACIÓN PARA LA REALIZACIÓN DE LA LABOR */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <div className="bg-slate-200 px-4 py-2 text-xs font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#008C56]" />
              Autorización para la realización de la labor
            </div>
            <div className="p-4 space-y-4">
              <p className="text-xs italic text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3 leading-relaxed">
                {RESERVORIO_TEXTO_AUTORIZACION}
              </p>

              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <span className="text-xs font-black text-slate-800">
                  Trabajo autorizado:
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setTrabajoAutorizado((prev) => (prev === 'SI' ? '' : 'SI'))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-1.5 text-xs font-bold cursor-pointer transition-all ${
                    trabajoAutorizado === 'SI'
                      ? 'bg-emerald-600 border-emerald-700 text-white shadow-xs'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-emerald-50'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  SI
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTrabajoAutorizado((prev) => (prev === 'NO' ? '' : 'NO'))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-1.5 text-xs font-bold cursor-pointer transition-all ${
                    trabajoAutorizado === 'NO'
                      ? 'bg-red-600 border-red-700 text-white shadow-xs'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-red-50'
                  }`}
                >
                  <XCircle className="h-4 w-4" />
                  NO
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(
                  [
                    {
                      title: 'Jefatura de Mantenimiento',
                      value: autorizadoMantenimiento,
                      onChange: setAutorizadoMantenimiento,
                    },
                    {
                      title: 'Jefatura MIRFE',
                      value: autorizadoMirfe,
                      onChange: setAutorizadoMirfe,
                    },
                    {
                      title: 'Coordinador TSA',
                      value: autorizadoCoordinadorTsa,
                      onChange: setAutorizadoCoordinadorTsa,
                    },
                    {
                      title: 'Jefe SST',
                      value: autorizadoJefeSst,
                      onChange: setAutorizadoJefeSst,
                    },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.title}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
                  >
                    <div className="text-[11px] font-black uppercase tracking-wide text-[#0A2958]">
                      Autorizado por — {item.title}
                    </div>
                    <div>
                      <label className={labelCls}>Nombre</label>
                      <input
                        type="text"
                        list="reservorio-workers-list"
                        value={item.value.nombre}
                        onChange={(e) =>
                          item.onChange({ ...item.value, nombre: e.target.value })
                        }
                        placeholder={`Nombre ${item.title}`}
                        className={inputCls}
                      />
                    </div>
                    <SignaturePad
                      label={`Firma ${item.title}`}
                      value={item.value.firma}
                      onChange={(firma) =>
                        item.onChange({ ...item.value, firma })
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 5. INSPECCIÓN DE LA LABOR - FINALIZADA */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <div className="bg-slate-200 px-4 py-2 text-xs font-black uppercase tracking-wider text-slate-900">
              Inspección de la labor - Finalizada
            </div>
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
              {(
                [
                  {
                    title: 'Jefatura MIRFE',
                    value: revisadoMirfe,
                    onChange: setRevisadoMirfe,
                  },
                  {
                    title: 'Jefe SST',
                    value: revisadoJefeSst,
                    onChange: setRevisadoJefeSst,
                  },
                ] as const
              ).map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
                >
                  <div className="text-[11px] font-black uppercase tracking-wide text-[#0A2958]">
                    Revisado por — {item.title}
                  </div>
                  <div>
                    <label className={labelCls}>Nombre</label>
                    <input
                      type="text"
                      list="reservorio-workers-list"
                      value={item.value.nombre}
                      onChange={(e) =>
                        item.onChange({ ...item.value, nombre: e.target.value })
                      }
                      placeholder={`Nombre ${item.title}`}
                      className={inputCls}
                    />
                  </div>
                  <SignaturePad
                    label={`Firma ${item.title}`}
                    value={item.value.firma}
                    onChange={(firma) => item.onChange({ ...item.value, firma })}
                  />
                </div>
              ))}
            </div>
          </section>

          {/* 6. CANCELACIÓN DEL PERMISO */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-200 px-4 py-2 text-slate-900">
              <span className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
                <Ban className="h-4 w-4 text-red-600" />
                Cancelación del permiso
              </span>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cancelacion.cancelado}
                  onChange={(e) =>
                    setCancelacion((prev) => ({
                      ...prev,
                      cancelado: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-400 text-red-600 focus:ring-red-500"
                />
                <span>Permiso cancelado</span>
              </label>
            </div>
            {cancelacion.cancelado && (
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-red-50/30">
                <div className="sm:col-span-2">
                  <label className={labelCls}>Situación de riesgo</label>
                  <textarea
                    rows={2}
                    value={cancelacion.situacionRiesgo}
                    onChange={(e) =>
                      setCancelacion((prev) => ({
                        ...prev,
                        situacionRiesgo: e.target.value,
                      }))
                    }
                    placeholder="Describe la situación de riesgo que motivó la cancelación..."
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Fecha de cancelación</label>
                  <input
                    type="date"
                    value={cancelacion.fechaCancelacion}
                    onChange={(e) =>
                      setCancelacion((prev) => ({
                        ...prev,
                        fechaCancelacion: e.target.value,
                      }))
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Hora</label>
                  <input
                    type="time"
                    value={cancelacion.hora}
                    onChange={(e) =>
                      setCancelacion((prev) => ({
                        ...prev,
                        hora: e.target.value,
                      }))
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Informada por</label>
                  <input
                    type="text"
                    list="reservorio-workers-list"
                    value={cancelacion.informadaPor}
                    onChange={(e) => {
                      const informadaPor = e.target.value;
                      const match = workerByName.get(
                        informadaPor.trim().toLowerCase()
                      );
                      setCancelacion((prev) => ({
                        ...prev,
                        informadaPor,
                        informadaCargo: match ? match.cargo : prev.informadaCargo,
                      }));
                    }}
                    placeholder="Nombre de quien informa"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Cargo (Informada por)</label>
                  <input
                    type="text"
                    value={cancelacion.informadaCargo}
                    onChange={(e) =>
                      setCancelacion((prev) => ({
                        ...prev,
                        informadaCargo: e.target.value,
                      }))
                    }
                    placeholder="Cargo"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Verificada por</label>
                  <input
                    type="text"
                    list="reservorio-workers-list"
                    value={cancelacion.verificadaPor}
                    onChange={(e) => {
                      const verificadaPor = e.target.value;
                      const match = workerByName.get(
                        verificadaPor.trim().toLowerCase()
                      );
                      setCancelacion((prev) => ({
                        ...prev,
                        verificadaPor,
                        verificadaCargo: match ? match.cargo : prev.verificadaCargo,
                      }));
                    }}
                    placeholder="Nombre de quien verifica"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Cargo (Verificada por)</label>
                  <input
                    type="text"
                    value={cancelacion.verificadaCargo}
                    onChange={(e) =>
                      setCancelacion((prev) => ({
                        ...prev,
                        verificadaCargo: e.target.value,
                      }))
                    }
                    placeholder="Cargo"
                    className={inputCls}
                  />
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-5 py-3">
          <button
            type="button"
            onClick={handlePreviewPdf}
            disabled={exportingPdf}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-bold text-[#0A2958] cursor-pointer disabled:opacity-60"
          >
            <FileText className="h-4 w-4 text-[#008C56]" />
            <span>{exportingPdf ? 'Generando PDF...' : 'Vista previa PDF'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-2 rounded-xl bg-[#008C56] hover:bg-[#007346] px-5 py-2 text-xs font-bold text-white shadow-sm cursor-pointer"
            >
              <Save className="h-4 w-4" />
              <span>{recordToEdit ? 'Guardar cambios' : 'Guardar permiso'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
