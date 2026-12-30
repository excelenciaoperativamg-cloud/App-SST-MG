import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatSedeShort } from '../../config/constants';
import {
  X,
  Save,
  Camera,
  Trash2,
  Plus,
  HardHat,
  FileText,
  AlertCircle,
  UserCheck,
} from 'lucide-react';
import {
  EscaleraHojaVida,
  EscaleraInspeccionRegistro,
  EstadoEscalera,
} from '../../types/alturas';
import { useAuth } from '../../context/AuthContext';
import { useSST } from '../../context/SSTContext';
import { storageService } from '../../services/storageService';
import { hvEscalerasPdfService } from '../../services/hvEscalerasPdfService';
import { GeneratedPdfResult } from '../../services/brigadaPdfService';

interface HVEscaleraModalProps {
  isOpen: boolean;
  onClose: () => void;
  recordToEdit?: EscaleraHojaVida | null;
  defaultSedeId?: string;
  onSaved: (record: EscaleraHojaVida) => void;
  onPreviewPdf?: (pdf: GeneratedPdfResult) => void;
}

const compressImageFile = (
  file: File,
  maxDim = 1000,
  quality = 0.78
): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });

const createEmptyInspectionRow = (): EscaleraInspeccionRegistro => ({
  id: `insp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  fecha: '',
  estado: '',
  personaCompetente: '',
});

const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#008C56] focus:outline-none focus:ring-2 focus:ring-emerald-100 transition-colors';
const labelCls = 'block text-[11px] font-semibold text-slate-700 mb-1';

export const HVEscaleraModal: React.FC<HVEscaleraModalProps> = ({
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
    () => workers.filter((w) => w.estado === 'ACTIVO'),
    [workers]
  );

  // Form state matching all 5 sections of the attached PDF
  const [versionDocumento, setVersionDocumento] = useState('Versión 1');
  const [fechaDocumento, setFechaDocumento] = useState('Junio 2023');

  // 1. Registro fotográfico
  const [foto1, setFoto1] = useState('');
  const [foto2, setFoto2] = useState('');
  const [foto3, setFoto3] = useState('');

  // 2. Ubicación
  const [nombreEmpresa, setNombreEmpresa] = useState('');
  const [sedeId, setSedeId] = useState('');
  const [centroTrabajo, setCentroTrabajo] = useState('');
  const [ubicacionFisica, setUbicacionFisica] = useState('');

  // 3. Datos generales del equipo
  const [identificador, setIdentificador] = useState('');
  const [familiaEquipo, setFamiliaEquipo] = useState('');
  const [tipo, setTipo] = useState('Extensión');
  const [normativaCumple, setNormativaCumple] = useState('');
  const [tamanoEscalera, setTamanoEscalera] = useState('');
  const [alturaMaximoTrabajo, setAlturaMaximoTrabajo] = useState('');
  const [caracteristicas, setCaracteristicas] = useState('');
  const [capacidadCarga, setCapacidadCarga] = useState('');
  const [nivelMaximoPararse, setNivelMaximoPararse] = useState('');
  const [marca, setMarca] = useState('');
  const [longitudTotalSecciones, setLongitudTotalSecciones] = useState('');
  const [modeloReferencia, setModeloReferencia] = useState('');
  const [fechaFabricacion, setFechaFabricacion] = useState('');
  const [lote, setLote] = useState('');
  const [fechaCompra, setFechaCompra] = useState('');
  const [serie, setSerie] = useState('');
  const [fechaPrimerUso, setFechaPrimerUso] = useState('');

  // 4. Personal encargado
  const [responsableElemento, setResponsableElemento] = useState('');
  const [cargoPersona, setCargoPersona] = useState('');
  const [area, setArea] = useState('');

  // 5. Fecha última inspección
  const [inspecciones, setInspecciones] = useState<EscaleraInspeccionRegistro[]>([
    createEmptyInspectionRow(),
  ]);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [workerSuggestionsOpen, setWorkerSuggestionsOpen] = useState(false);

  const fileInputRef1 = useRef<HTMLInputElement | null>(null);
  const fileInputRef2 = useRef<HTMLInputElement | null>(null);
  const fileInputRef3 = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setWorkerSuggestionsOpen(false);

    if (recordToEdit) {
      setVersionDocumento(recordToEdit.versionDocumento || 'Versión 1');
      setFechaDocumento(recordToEdit.fechaDocumento || 'Junio 2023');
      setFoto1(recordToEdit.foto1 || '');
      setFoto2(recordToEdit.foto2 || '');
      setFoto3(recordToEdit.foto3 || '');
      setNombreEmpresa(
        /gesti[oó]n(?:es)?\s+y\s+representaciones\s+ch[ií]a/i.test(
          recordToEdit.nombreEmpresa || ''
        )
          ? ''
          : recordToEdit.nombreEmpresa || ''
      );
      setSedeId(recordToEdit.sedeId || '');
      setCentroTrabajo(recordToEdit.centroTrabajo || '');
      setUbicacionFisica(recordToEdit.ubicacionFisica || '');
      setIdentificador(recordToEdit.identificador || '');
      setFamiliaEquipo(recordToEdit.familiaEquipo || '');
      setTipo(recordToEdit.tipo || '');
      setNormativaCumple(recordToEdit.normativaCumple || '');
      setTamanoEscalera(recordToEdit.tamanoEscalera || '');
      setAlturaMaximoTrabajo(recordToEdit.alturaMaximoTrabajo || '');
      setCaracteristicas(recordToEdit.caracteristicas || '');
      setCapacidadCarga(recordToEdit.capacidadCarga || '');
      setNivelMaximoPararse(recordToEdit.nivelMaximoPararse || '');
      setMarca(recordToEdit.marca || '');
      setLongitudTotalSecciones(recordToEdit.longitudTotalSecciones || '');
      setModeloReferencia(recordToEdit.modeloReferencia || '');
      setFechaFabricacion(recordToEdit.fechaFabricacion || '');
      setLote(recordToEdit.lote || '');
      setFechaCompra(recordToEdit.fechaCompra || '');
      setSerie(recordToEdit.serie || '');
      setFechaPrimerUso(recordToEdit.fechaPrimerUso || '');
      setResponsableElemento(recordToEdit.responsableElemento || '');
      setCargoPersona(recordToEdit.cargoPersona || '');
      setArea(recordToEdit.area || '');
      setInspecciones(
        recordToEdit.inspecciones && recordToEdit.inspecciones.length > 0
          ? recordToEdit.inspecciones
          : [createEmptyInspectionRow()]
      );
    } else {
      const initSede =
        defaultSedeId && defaultSedeId !== 'TODAS'
          ? defaultSedeId
          : user?.siteId && user.siteId !== 'TODAS'
          ? user.siteId
          : '';
      const matchedSede = sedes.find((s) => s.codigo === initSede);

      setVersionDocumento('Versión 1');
      setFechaDocumento('Junio 2023');
      setFoto1('');
      setFoto2('');
      setFoto3('');
      setNombreEmpresa('');
      setSedeId(initSede);
      setCentroTrabajo(matchedSede ? `${matchedSede.codigo} - ${matchedSede.nombre}` : '');
      setUbicacionFisica('');
      setIdentificador('');
      setFamiliaEquipo('');
      setTipo('Extensión');
      setNormativaCumple('');
      setTamanoEscalera('');
      setAlturaMaximoTrabajo('');
      setCaracteristicas('');
      setCapacidadCarga('');
      setNivelMaximoPararse('');
      setMarca('');
      setLongitudTotalSecciones('');
      setModeloReferencia('');
      setFechaFabricacion('');
      setLote('');
      setFechaCompra('');
      setSerie('');
      setFechaPrimerUso('');
      setResponsableElemento('');
      setCargoPersona('');
      setArea('');
      setInspecciones([createEmptyInspectionRow()]);
    }
  }, [isOpen, recordToEdit, defaultSedeId, user, sedes]);

  const filteredWorkers = useMemo(() => {
    const q = responsableElemento.trim().toLowerCase();
    if (!q) return activeWorkers.slice(0, 8);
    return activeWorkers
      .filter(
        (w) =>
          w.nombre.toLowerCase().includes(q) ||
          w.cedula.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [activeWorkers, responsableElemento]);

  if (!isOpen) return null;

  const handlePhotoSelect = async (
    slot: 1 | 2 | 3,
    file: File | undefined
  ) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Solo se permiten archivos de imagen (JPG, PNG, WEBP).');
      return;
    }
    try {
      const compressed = await compressImageFile(file);
      if (slot === 1) setFoto1(compressed);
      if (slot === 2) setFoto2(compressed);
      if (slot === 3) setFoto3(compressed);
      setErrorMsg(null);
    } catch {
      setErrorMsg('No se pudo procesar la fotografía seleccionada.');
    }
  };

  const handleCentroTrabajoChange = (val: string) => {
    setCentroTrabajo(val);
    const upper = val.trim().toUpperCase();
    const matched = sedes.find(
      (s) =>
        upper.includes(s.codigo.toUpperCase()) ||
        upper.includes(s.nombre.toUpperCase())
    );
    setSedeId(matched ? matched.codigo : '');
  };

  const handleSelectWorker = (worker: {
    nombre: string;
    cargo?: string;
    puesto: string;
    area?: string;
  }) => {
    setResponsableElemento(worker.nombre);
    setCargoPersona(worker.cargo || worker.puesto || '');
    setArea(worker.area || '');
    setWorkerSuggestionsOpen(false);
  };

  const updateInspectionRow = (
    id: string,
    patch: Partial<EscaleraInspeccionRegistro>
  ) => {
    setInspecciones((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const addInspectionRow = () => {
    setInspecciones((prev) => [...prev, createEmptyInspectionRow()]);
  };

  const removeInspectionRow = (id: string) => {
    setInspecciones((prev) =>
      prev.length > 1
        ? prev.filter((row) => row.id !== id)
        : [createEmptyInspectionRow()]
    );
  };

  const buildPayload = (): EscaleraHojaVida => {
    const now = new Date().toISOString();
    const cleanInspections = inspecciones.filter(
      (r) => r.fecha || r.estado || r.personaCompetente.trim()
    );
    return {
      id: recordToEdit?.id || `esc-${Date.now()}`,
      versionDocumento: versionDocumento.trim() || 'Versión 1',
      fechaDocumento: fechaDocumento.trim() || 'Junio 2023',
      foto1: foto1 || undefined,
      foto2: foto2 || undefined,
      foto3: foto3 || undefined,
      nombreEmpresa: nombreEmpresa.trim(),
      sedeId: sedeId.trim(),
      centroTrabajo: centroTrabajo.trim(),
      ubicacionFisica: ubicacionFisica.trim(),
      identificador: identificador.trim(),
      familiaEquipo: familiaEquipo.trim(),
      tipo: tipo.trim(),
      normativaCumple: normativaCumple.trim(),
      tamanoEscalera: tamanoEscalera.trim(),
      alturaMaximoTrabajo: alturaMaximoTrabajo.trim(),
      caracteristicas: caracteristicas.trim(),
      capacidadCarga: capacidadCarga.trim(),
      nivelMaximoPararse: nivelMaximoPararse.trim(),
      marca: marca.trim(),
      longitudTotalSecciones: longitudTotalSecciones.trim(),
      modeloReferencia: modeloReferencia.trim(),
      fechaFabricacion,
      lote: lote.trim(),
      fechaCompra,
      serie: serie.trim(),
      fechaPrimerUso,
      responsableElemento: responsableElemento.trim(),
      cargoPersona: cargoPersona.trim(),
      area: area.trim(),
      inspecciones: cleanInspections,
      createdAt: recordToEdit?.createdAt || now,
      updatedAt: now,
      createdBy: recordToEdit?.createdBy || user?.email || 'sistema',
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!identificador.trim()) {
      setErrorMsg('El campo "Identificador" es obligatorio.');
      return;
    }
    const payload = buildPayload();
    const saved = storageService.saveAlturasHVEscalera(payload, {
      email: user?.email || 'desconocido',
      name: user?.displayName || 'Usuario SST',
    });
    onSaved(saved);
    onClose();
  };

  const handlePreviewCurrent = async () => {
    if (!identificador.trim()) {
      setErrorMsg(
        'Ingresa al menos el "Identificador" para generar la vista previa PDF.'
      );
      return;
    }
    const pdf = await hvEscalerasPdfService.generatePdf(buildPayload());
    if (onPreviewPdf) {
      onPreviewPdf(pdf);
    } else {
      pdf.save();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="w-full max-w-5xl max-h-[94vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="bg-[#0A2958] text-white px-5 py-3.5 flex items-center justify-between gap-3 border-b-4 border-[#008C56]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <HardHat className="w-5 h-5 text-sky-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black truncate">
                {recordToEdit
                  ? `Editar hoja de vida — ${recordToEdit.identificador}`
                  : 'Nueva hoja de vida de escaleras de extensión'}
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

        {/* Scrollable Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 bg-slate-50/60"
        >
          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Encabezado documental */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white border border-slate-200 rounded-xl p-4">
            <div>
              <label className={labelCls}>Versión del formato</label>
              <input
                type="text"
                value={versionDocumento}
                onChange={(e) => setVersionDocumento(e.target.value)}
                placeholder="Versión 1"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Fecha del formato</label>
              <input
                type="text"
                value={fechaDocumento}
                onChange={(e) => setFechaDocumento(e.target.value)}
                placeholder="Junio 2023"
                className={inputCls}
              />
            </div>
          </div>

          {/* 1. REGISTRO FOTOGRÁFICO */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <div className="bg-[#008C56] px-4 py-2 text-xs font-black tracking-wide text-white uppercase">
              1. Registro fotográfico
            </div>
            <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Left 2 stacked landscape slots matching PDF */}
              <div className="md:col-span-2 grid grid-rows-2 gap-3">
                {([
                  { slot: 1 as const, img: foto1, clear: () => setFoto1(''), ref: fileInputRef1, label: 'Fotografía 1 (vista general)' },
                  { slot: 2 as const, img: foto2, clear: () => setFoto2(''), ref: fileInputRef2, label: 'Fotografía 2 (etiqueta / serie)' },
                ]).map((item) => (
                  <div
                    key={item.slot}
                    className="relative h-36 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center overflow-hidden hover:border-[#008C56] transition-colors"
                  >
                    <input
                      ref={item.ref}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        handlePhotoSelect(item.slot, e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                    {item.img ? (
                      <>
                        <img
                          src={item.img}
                          alt={item.label}
                          className="w-full h-full object-contain bg-white"
                        />
                        <div className="absolute top-2 right-2 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => item.ref.current?.click()}
                            className="rounded-lg bg-slate-900/75 hover:bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white cursor-pointer"
                          >
                            Cambiar
                          </button>
                          <button
                            type="button"
                            onClick={item.clear}
                            aria-label={`Eliminar ${item.label}`}
                            className="rounded-lg bg-red-600/90 hover:bg-red-700 p-1 text-white cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => item.ref.current?.click()}
                        className="flex flex-col items-center gap-1.5 text-slate-500 hover:text-[#008C56] cursor-pointer px-4 py-2"
                      >
                        <Camera className="w-6 h-6" />
                        <span className="text-[11px] font-semibold">{item.label}</span>
                        <span className="text-[10px] text-slate-400">
                          Haz clic para subir imagen
                        </span>
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Right tall slot matching PDF */}
              <div className="relative h-56 md:h-auto min-h-[18.75rem] rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center overflow-hidden hover:border-[#008C56] transition-colors">
                <input
                  ref={fileInputRef3}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handlePhotoSelect(3, e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                {foto3 ? (
                  <>
                    <img
                      src={foto3}
                      alt="Fotografía 3 (detalle)"
                      className="w-full h-full object-contain bg-white"
                    />
                    <div className="absolute top-2 right-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef3.current?.click()}
                        className="rounded-lg bg-slate-900/75 hover:bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white cursor-pointer"
                      >
                        Cambiar
                      </button>
                      <button
                        type="button"
                        onClick={() => setFoto3('')}
                        aria-label="Eliminar fotografía 3"
                        className="rounded-lg bg-red-600/90 hover:bg-red-700 p-1 text-white cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef3.current?.click()}
                    className="flex flex-col items-center gap-1.5 text-slate-500 hover:text-[#008C56] cursor-pointer px-4 py-2 text-center"
                  >
                    <Camera className="w-6 h-6" />
                    <span className="text-[11px] font-semibold">
                      Fotografía 3 (detalle / vertical)
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Haz clic para subir imagen
                    </span>
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* 2. UBICACIÓN */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <div className="bg-[#008C56] px-4 py-2 text-xs font-black tracking-wide text-white uppercase">
              2. Ubicación
            </div>
            <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div className="md:col-span-3">
                <label className={labelCls}>Nombre empresa</label>
                <input
                  type="text"
                  value={nombreEmpresa}
                  onChange={(e) => setNombreEmpresa(e.target.value)}
                  placeholder="Nombre de la empresa"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Centro de trabajo</label>
                <input
                  type="text"
                  list="alturas-sedes-list"
                  value={centroTrabajo}
                  onChange={(e) => handleCentroTrabajoChange(e.target.value)}
                  placeholder="Selecciona o escribe el centro de trabajo"
                  className={inputCls}
                />
                <datalist id="alturas-sedes-list">
                  {sedes.map((s) => (
                    <option key={s.id} value={formatSedeShort(s.codigo)} />
                  ))}
                </datalist>
              </div>
              <div className="md:col-span-2">
                <label className={labelCls}>Ubicación física</label>
                <input
                  type="text"
                  value={ubicacionFisica}
                  onChange={(e) => setUbicacionFisica(e.target.value)}
                  placeholder="Ej. Bodega mantenimiento, cuarto de herramientas"
                  className={inputCls}
                />
              </div>
            </div>
          </section>

          {/* 3. DATOS GENERALES DEL EQUIPO */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <div className="bg-[#008C56] px-4 py-2 text-xs font-black tracking-wide text-white uppercase">
              3. Datos generales del equipo
            </div>
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className={labelCls}>
                  Identificador <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={identificador}
                  onChange={(e) => setIdentificador(e.target.value)}
                  placeholder="Ej. ESC-01"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Normativa que cumple</label>
                <input
                  type="text"
                  value={normativaCumple}
                  onChange={(e) => setNormativaCumple(e.target.value)}
                  placeholder="Ej. ANSI A14.5 / NTC 1641"
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Familia de equipo</label>
                <input
                  type="text"
                  value={familiaEquipo}
                  onChange={(e) => setFamiliaEquipo(e.target.value)}
                  placeholder="Ej. Sistema de acceso para trabajo en alturas"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Tamaño de la escalera</label>
                <input
                  type="text"
                  value={tamanoEscalera}
                  onChange={(e) => setTamanoEscalera(e.target.value)}
                  placeholder="Ej. 24 pies / 7.3 m"
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Tipo</label>
                <input
                  type="text"
                  list="alturas-tipos-escalera"
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value)}
                  placeholder="Ej. Extensión"
                  className={inputCls}
                />
                <datalist id="alturas-tipos-escalera">
                  <option value="Extensión" />
                  <option value="Tijera" />
                  <option value="Recta / Simple" />
                  <option value="Plataforma" />
                  <option value="Multipropósito" />
                </datalist>
              </div>
              <div>
                <label className={labelCls}>Altura máximo de trabajo</label>
                <input
                  type="text"
                  value={alturaMaximoTrabajo}
                  onChange={(e) => setAlturaMaximoTrabajo(e.target.value)}
                  placeholder="Ej. 6.4 m"
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelCls}>Características</label>
                <textarea
                  rows={2}
                  value={caracteristicas}
                  onChange={(e) => setCaracteristicas(e.target.value)}
                  placeholder="Material (fibra de vidrio / aluminio), peldaños antideslizantes, zapatas giratorias, cuerda y polea..."
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Capacidad de carga</label>
                <input
                  type="text"
                  value={capacidadCarga}
                  onChange={(e) => setCapacidadCarga(e.target.value)}
                  placeholder="Ej. 136 kg / 300 lb"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Nivel máximo para pararse</label>
                <input
                  type="text"
                  value={nivelMaximoPararse}
                  onChange={(e) => setNivelMaximoPararse(e.target.value)}
                  placeholder="Ej. 4.° peldaño desde arriba"
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Marca</label>
                <input
                  type="text"
                  value={marca}
                  onChange={(e) => setMarca(e.target.value)}
                  placeholder="Ej. Werner / Escalumex"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Longitud total de secciones</label>
                <input
                  type="text"
                  value={longitudTotalSecciones}
                  onChange={(e) => setLongitudTotalSecciones(e.target.value)}
                  placeholder="Ej. 2 secciones de 3.65 m"
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Modelo/referencia</label>
                <input
                  type="text"
                  value={modeloReferencia}
                  onChange={(e) => setModeloReferencia(e.target.value)}
                  placeholder="Ej. D6224-2"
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

              <div>
                <label className={labelCls}>Lote</label>
                <input
                  type="text"
                  value={lote}
                  onChange={(e) => setLote(e.target.value)}
                  placeholder="Número de lote"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Fecha de compra</label>
                <input
                  type="date"
                  value={fechaCompra}
                  onChange={(e) => setFechaCompra(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Serie</label>
                <input
                  type="text"
                  value={serie}
                  onChange={(e) => setSerie(e.target.value)}
                  placeholder="Número de serie"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Fecha primer uso</label>
                <input
                  type="date"
                  value={fechaPrimerUso}
                  onChange={(e) => setFechaPrimerUso(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          </section>

          {/* 4. PERSONAL ENCARGADO */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-visible shadow-2xs">
            <div className="bg-[#008C56] px-4 py-2 text-xs font-black tracking-wide text-white uppercase rounded-t-xl">
              4. Personal encargado
            </div>
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="md:col-span-2 relative">
                <label className={labelCls}>Responsable del elemento</label>
                <div className="relative">
                  <input
                    type="text"
                    value={responsableElemento}
                    onFocus={() => setWorkerSuggestionsOpen(true)}
                    onBlur={() =>
                      setTimeout(() => setWorkerSuggestionsOpen(false), 160)
                    }
                    onChange={(e) => {
                      setResponsableElemento(e.target.value);
                      setWorkerSuggestionsOpen(true);
                    }}
                    placeholder="Busca en el maestro de personal activo o escribe el nombre"
                    className={inputCls}
                  />
                  {workerSuggestionsOpen && filteredWorkers.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                      {filteredWorkers.map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectWorker(w);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-emerald-50 border-b border-slate-100 last:border-b-0 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-800 truncate flex items-center gap-1.5">
                              <UserCheck className="w-3.5 h-3.5 text-[#008C56] shrink-0" />
                              <span>{w.nombre}</span>
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              C.C. {w.cedula} · {w.cargo || w.puesto}
                              {w.area ? ` · ${w.area}` : ''}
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
              </div>

              <div>
                <label className={labelCls}>Cargo de la persona</label>
                <input
                  type="text"
                  value={cargoPersona}
                  onChange={(e) => setCargoPersona(e.target.value)}
                  placeholder="Cargo del responsable"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Área</label>
                <input
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="Área asignada"
                  className={inputCls}
                />
              </div>
            </div>
          </section>

          {/* 5. FECHA ULTIMA INSPECCIÓN */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <div className="bg-[#008C56] px-4 py-2 flex items-center justify-between gap-2">
              <span className="text-xs font-black tracking-wide text-white uppercase">
                5. Fecha última inspección
              </span>
              <button
                type="button"
                onClick={addInspectionRow}
                className="inline-flex items-center gap-1 rounded-lg bg-white/20 hover:bg-white/30 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar registro</span>
              </button>
            </div>
            <div className="p-4 space-y-2.5">
              <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-1 text-[11px] font-semibold text-slate-600">
                <div className="sm:col-span-3">Fecha</div>
                <div className="sm:col-span-3">Estado (apto / no apto)</div>
                <div className="sm:col-span-5">Persona competente</div>
                <div className="sm:col-span-1 text-center">Acción</div>
              </div>

              {inspecciones.map((row) => (
                <div
                  key={row.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 sm:p-2"
                >
                  <div className="sm:col-span-3">
                    <label className="sm:hidden text-[10px] font-semibold text-slate-600 mb-0.5 block">
                      Fecha
                    </label>
                    <input
                      type="date"
                      value={row.fecha}
                      onChange={(e) =>
                        updateInspectionRow(row.id, { fecha: e.target.value })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="sm:hidden text-[10px] font-semibold text-slate-600 mb-0.5 block">
                      Estado (apto / no apto)
                    </label>
                    <select
                      value={row.estado}
                      onChange={(e) =>
                        updateInspectionRow(row.id, {
                          estado: e.target.value as EstadoEscalera | '',
                        })
                      }
                      className={inputCls}
                    >
                      <option value="">Selecciona...</option>
                      <option value="APTO">Apto</option>
                      <option value="NO_APTO">No apto</option>
                    </select>
                  </div>
                  <div className="sm:col-span-5">
                    <label className="sm:hidden text-[10px] font-semibold text-slate-600 mb-0.5 block">
                      Persona competente
                    </label>
                    <input
                      type="text"
                      value={row.personaCompetente}
                      onChange={(e) =>
                        updateInspectionRow(row.id, {
                          personaCompetente: e.target.value,
                        })
                      }
                      placeholder="Nombre de la persona competente"
                      className={inputCls}
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end sm:justify-center">
                    <button
                      type="button"
                      onClick={() => removeInspectionRow(row.id)}
                      aria-label="Eliminar fila de inspección"
                      className="p-2 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Footer Actions inside form */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={handlePreviewCurrent}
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
                <span>{recordToEdit ? 'Guardar cambios' : 'Guardar hoja de vida'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
