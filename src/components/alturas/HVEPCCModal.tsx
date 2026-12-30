import React, { useEffect, useState } from 'react';
import { formatSedeShort } from '../../config/constants';
import {
  X,
  Save,
  FileText,
  AlertCircle,
  Camera,
  Trash2,
  Plus,
  Shield,
  Link2,
} from 'lucide-react';
import {
  ARNES_CRITERIOS_INSPECCION,
  ARNES_NORMAS_FABRICACION,
  EPCCControlCambioRow,
  EPCCInspeccionPeriodicaRow,
  EPCCLimpiezaMantenimientoRow,
  EPCCNovedadEventoRow,
  ESLINGA_CRITERIOS_INSPECCION,
  ESLINGA_NORMAS_FABRICACION,
  EpccHojaVidaRecord,
  EstadoActualEPCC,
  TipoEPCCAlturas,
} from '../../types/alturas';
import { useAuth } from '../../context/AuthContext';
import { useSST } from '../../context/SSTContext';
import { storageService } from '../../services/storageService';
import { hvEpccPdfService } from '../../services/hvEpccPdfService';
import { GeneratedPdfResult } from '../../services/brigadaPdfService';
import { SignaturePad } from '../common/SignaturePad';

interface HVEPCCModalProps {
  isOpen: boolean;
  tipoEquipo: TipoEPCCAlturas;
  onClose: () => void;
  recordToEdit?: EpccHojaVidaRecord | null;
  defaultSedeId?: string;
  onSaved: (record: EpccHojaVidaRecord) => void;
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

const emptyInspeccion = (): EPCCInspeccionPeriodicaRow => ({
  id: `ip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  fecha: '',
  tipo: 'P',
  resultado: '',
  hallazgos: '',
  inspector: '',
  firma: '',
});

const emptyLimpieza = (): EPCCLimpiezaMantenimientoRow => ({
  id: `lm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  fecha: '',
  actividad: '',
  descripcion: '',
  responsable: '',
  firma: '',
});

const emptyNovedad = (): EPCCNovedadEventoRow => ({
  id: `nv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  fecha: '',
  novedad: '',
  accionTomada: '',
  actaBajaNo: '',
  responsable: '',
});

const emptyCambio = (): EPCCControlCambioRow => ({
  id: `cc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  version: '',
  fecha: '',
  descripcion: '',
});

const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#008C56] focus:outline-none focus:ring-2 focus:ring-emerald-100 transition-colors';
const labelCls = 'block text-[11px] font-semibold text-slate-700 mb-1';

export const HVEPCCModal: React.FC<HVEPCCModalProps> = ({
  isOpen,
  tipoEquipo,
  onClose,
  recordToEdit,
  defaultSedeId,
  onSaved,
  onPreviewPdf,
}) => {
  const { user } = useAuth();
  const { sedes } = useSST();
  const isArnes = tipoEquipo === 'arnes';
  const normasDef = isArnes
    ? ARNES_NORMAS_FABRICACION
    : ESLINGA_NORMAS_FABRICACION;
  const criteriosDef = isArnes
    ? ARNES_CRITERIOS_INSPECCION
    : ESLINGA_CRITERIOS_INSPECCION;

  // 1. Identificación
  const [empresa, setEmpresa] = useState('');
  const [sedeId, setSedeId] = useState('');
  const [centroTrabajo, setCentroTrabajo] = useState('');
  const [tipoEpcc, setTipoEpcc] = useState('');
  const [codigoInterno, setCodigoInterno] = useState('');
  const [marcaFabricante, setMarcaFabricante] = useState('');
  const [referenciaModelo, setReferenciaModelo] = useState('');
  const [descripcionComercial, setDescripcionComercial] = useState('');
  const [tallaOLongitud, setTallaOLongitud] = useState('');
  const [lote, setLote] = useState('');
  const [noSerie, setNoSerie] = useState('');
  const [fechaFabricacion, setFechaFabricacion] = useState('');
  const [cantidad, setCantidad] = useState('1');
  const [proveedor, setProveedor] = useState('');
  const [facturaRemision, setFacturaRemision] = useState('');
  const [fechaAdquisicion, setFechaAdquisicion] = useState('');
  const [fechaPuestaServicio, setFechaPuestaServicio] = useState('');
  const [vidaUtil, setVidaUtil] = useState('');
  const [fechaEstimadaRetiro, setFechaEstimadaRetiro] = useState('');
  const [certificadoConformidad, setCertificadoConformidad] = useState<'SI' | 'NO' | ''>('');
  const [certificadoDetalle, setCertificadoDetalle] = useState('');
  const [fichaTecnicaManual, setFichaTecnicaManual] = useState<'SI' | 'NO' | ''>('');
  const [fichaTecnicaDetalle, setFichaTecnicaDetalle] = useState('');

  // 2. Registro fotográfico
  const [fotoEquipo, setFotoEquipo] = useState<string | undefined>(undefined);
  const [fotoEtiqueta, setFotoEtiqueta] = useState<string | undefined>(undefined);

  // 3. Características técnicas
  const [capacidadCarga, setCapacidadCarga] = useState('');
  const [reata, setReata] = useState('');
  const [costuras, setCosturas] = useState('');
  const [normasFabricacion, setNormasFabricacion] = useState<string[]>([]);

  // Arnés
  const [tipoArnes, setTipoArnes] = useState('');
  const [argollaDorsal, setArgollaDorsal] = useState('');
  const [argollaEsternal, setArgollaEsternal] = useState('');
  const [argollasCadera, setArgollasCadera] = useState('');
  const [argollasD, setArgollasD] = useState('');
  const [hebillasConexion, setHebillasConexion] = useState('');
  const [indicadorImpacto, setIndicadorImpacto] = useState('');
  const [tallaAjuste, setTallaAjuste] = useState('');
  const [usoPrevisto, setUsoPrevisto] = useState('');

  // Eslinga
  const [tipoEslinga, setTipoEslinga] = useState('');
  const [funcion, setFuncion] = useState('');
  const [conexionArnes, setConexionArnes] = useState('');
  const [longitudTecnica, setLongitudTecnica] = useState('');
  const [ganchos, setGanchos] = useState('');
  const [hebillaAjuste, setHebillaAjuste] = useState('');
  const [restriccionUso, setRestriccionUso] = useState('');

  // 5. Inspecciones periódicas
  const [inspeccionesPeriodicas, setInspeccionesPeriodicas] = useState<
    EPCCInspeccionPeriodicaRow[]
  >([]);
  // 6. Limpieza y mantenimiento
  const [limpiezaMantenimiento, setLimpiezaMantenimiento] = useState<
    EPCCLimpiezaMantenimientoRow[]
  >([]);
  // 7. Novedades, eventos y retiro
  const [novedadesEventos, setNovedadesEventos] = useState<EPCCNovedadEventoRow[]>([]);
  const [estadoActual, setEstadoActual] = useState<EstadoActualEPCC>('EN_SERVICIO');
  const [observacionesRetiro, setObservacionesRetiro] = useState('');
  // 8. Control de elaboración y aprobación
  const [elaboroNombre, setElaboroNombre] = useState('');
  const [elaboroCargo, setElaboroCargo] = useState('');
  const [revisoNombre, setRevisoNombre] = useState('');
  const [revisoCargo, setRevisoCargo] = useState('');
  const [aproboNombre, setAproboNombre] = useState('');
  const [aproboCargo, setAproboCargo] = useState('');
  const [controlCambios, setControlCambios] = useState<EPCCControlCambioRow[]>([]);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (recordToEdit) {
      setEmpresa(recordToEdit.empresa || '');
      setSedeId(recordToEdit.sedeId || '');
      setCentroTrabajo(recordToEdit.centroTrabajo || '');
      setTipoEpcc(
        recordToEdit.tipoEpcc ||
          (isArnes ? 'Arnés de cuerpo entero' : 'Eslinga de posicionamiento regulable')
      );
      setCodigoInterno(recordToEdit.codigoInterno || '');
      setMarcaFabricante(recordToEdit.marcaFabricante || '');
      setReferenciaModelo(recordToEdit.referenciaModelo || '');
      setDescripcionComercial(recordToEdit.descripcionComercial || '');
      setTallaOLongitud(recordToEdit.tallaOLongitud || '');
      setLote(recordToEdit.lote || '');
      setNoSerie(recordToEdit.noSerie || '');
      setFechaFabricacion(recordToEdit.fechaFabricacion || '');
      setCantidad(recordToEdit.cantidad || '1');
      setProveedor(recordToEdit.proveedor || '');
      setFacturaRemision(recordToEdit.facturaRemision || '');
      setFechaAdquisicion(recordToEdit.fechaAdquisicion || '');
      setFechaPuestaServicio(recordToEdit.fechaPuestaServicio || '');
      setVidaUtil(recordToEdit.vidaUtil || '');
      setFechaEstimadaRetiro(recordToEdit.fechaEstimadaRetiro || '');
      setCertificadoConformidad(recordToEdit.certificadoConformidad || '');
      setCertificadoDetalle(recordToEdit.certificadoDetalle || '');
      setFichaTecnicaManual(recordToEdit.fichaTecnicaManual || '');
      setFichaTecnicaDetalle(recordToEdit.fichaTecnicaDetalle || '');
      setFotoEquipo(recordToEdit.fotoEquipo);
      setFotoEtiqueta(recordToEdit.fotoEtiqueta);
      setCapacidadCarga(recordToEdit.capacidadCarga || '');
      setReata(recordToEdit.reata || '');
      setCosturas(recordToEdit.costuras || '');
      setNormasFabricacion(recordToEdit.normasFabricacion || []);
      setTipoArnes(recordToEdit.tipoArnes || '');
      setArgollaDorsal(recordToEdit.argollaDorsal || '');
      setArgollaEsternal(recordToEdit.argollaEsternal || '');
      setArgollasCadera(recordToEdit.argollasCadera || '');
      setArgollasD(recordToEdit.argollasD || '');
      setHebillasConexion(recordToEdit.hebillasConexion || '');
      setIndicadorImpacto(recordToEdit.indicadorImpacto || '');
      setTallaAjuste(recordToEdit.tallaAjuste || '');
      setUsoPrevisto(recordToEdit.usoPrevisto || '');
      setTipoEslinga(recordToEdit.tipoEslinga || '');
      setFuncion(recordToEdit.funcion || '');
      setConexionArnes(recordToEdit.conexionArnes || '');
      setLongitudTecnica(recordToEdit.longitudTecnica || '');
      setGanchos(recordToEdit.ganchos || '');
      setHebillaAjuste(recordToEdit.hebillaAjuste || '');
      setRestriccionUso(recordToEdit.restriccionUso || '');
      setInspeccionesPeriodicas(recordToEdit.inspeccionesPeriodicas || []);
      setLimpiezaMantenimiento(recordToEdit.limpiezaMantenimiento || []);
      setNovedadesEventos(recordToEdit.novedadesEventos || []);
      setEstadoActual(recordToEdit.estadoActual || 'EN_SERVICIO');
      setObservacionesRetiro(recordToEdit.observacionesRetiro || '');
      setElaboroNombre(recordToEdit.elaboroNombre || '');
      setElaboroCargo(recordToEdit.elaboroCargo || '');
      setRevisoNombre(recordToEdit.revisoNombre || '');
      setRevisoCargo(recordToEdit.revisoCargo || '');
      setAproboNombre(recordToEdit.aproboNombre || '');
      setAproboCargo(recordToEdit.aproboCargo || '');
      setControlCambios(recordToEdit.controlCambios || []);
    } else {
      const initSede =
        defaultSedeId && defaultSedeId !== 'TODAS'
          ? defaultSedeId
          : user?.siteId && user.siteId !== 'TODAS'
          ? user.siteId
          : '';
      setEmpresa('');
      setSedeId(initSede);
      setCentroTrabajo(initSede ? formatSedeShort(initSede) : '');
      setTipoEpcc(
        isArnes ? 'Arnés de cuerpo entero' : 'Eslinga de posicionamiento regulable'
      );
      setCodigoInterno('');
      setMarcaFabricante('');
      setReferenciaModelo('');
      setDescripcionComercial('');
      setTallaOLongitud('');
      setLote('');
      setNoSerie('');
      setFechaFabricacion('');
      setCantidad('1');
      setProveedor('');
      setFacturaRemision('');
      setFechaAdquisicion('');
      setFechaPuestaServicio('');
      setVidaUtil('');
      setFechaEstimadaRetiro('');
      setCertificadoConformidad('');
      setCertificadoDetalle('');
      setFichaTecnicaManual('');
      setFichaTecnicaDetalle('');
      setFotoEquipo(undefined);
      setFotoEtiqueta(undefined);
      setCapacidadCarga('');
      setReata('');
      setCosturas('');
      setNormasFabricacion([]);
      setTipoArnes('');
      setArgollaDorsal('');
      setArgollaEsternal('');
      setArgollasCadera('');
      setArgollasD('');
      setHebillasConexion('');
      setIndicadorImpacto('');
      setTallaAjuste('');
      setUsoPrevisto('');
      setTipoEslinga('');
      setFuncion('');
      setConexionArnes('');
      setLongitudTecnica('');
      setGanchos('');
      setHebillaAjuste('');
      setRestriccionUso('');
      setInspeccionesPeriodicas([]);
      setLimpiezaMantenimiento([]);
      setNovedadesEventos([]);
      setEstadoActual('EN_SERVICIO');
      setObservacionesRetiro('');
      setElaboroNombre('');
      setElaboroCargo('');
      setRevisoNombre('');
      setRevisoCargo('');
      setAproboNombre('');
      setAproboCargo('');
      setControlCambios([]);
    }
  }, [isOpen, recordToEdit, isArnes, defaultSedeId, user]);

  if (!isOpen) return null;

  const toggleNorma = (norma: string) => {
    setNormasFabricacion((prev) =>
      prev.includes(norma) ? prev.filter((x) => x !== norma) : [...prev, norma]
    );
  };

  const handlePhotoUpload = async (
    target: 'equipo' | 'etiqueta',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      if (target === 'equipo') setFotoEquipo(dataUrl);
      else setFotoEtiqueta(dataUrl);
    } catch {
      setErrorMsg('No se pudo cargar la fotografía seleccionada.');
    } finally {
      e.target.value = '';
    }
  };

  const buildRecord = (): EpccHojaVidaRecord => ({
    id: recordToEdit?.id || `epcc-${tipoEquipo}-${Date.now()}`,
    tipoEquipo,
    empresa: empresa.trim(),
    sedeId: sedeId.trim(),
    centroTrabajo: centroTrabajo.trim(),
    tipoEpcc: tipoEpcc.trim(),
    codigoInterno: codigoInterno.trim(),
    marcaFabricante: marcaFabricante.trim(),
    referenciaModelo: referenciaModelo.trim(),
    descripcionComercial: descripcionComercial.trim(),
    tallaOLongitud: tallaOLongitud.trim(),
    lote: lote.trim(),
    noSerie: noSerie.trim(),
    fechaFabricacion,
    cantidad: cantidad.trim(),
    proveedor: proveedor.trim(),
    facturaRemision: facturaRemision.trim(),
    fechaAdquisicion,
    fechaPuestaServicio,
    vidaUtil: vidaUtil.trim(),
    fechaEstimadaRetiro,
    certificadoConformidad,
    certificadoDetalle: certificadoDetalle.trim(),
    fichaTecnicaManual,
    fichaTecnicaDetalle: fichaTecnicaDetalle.trim(),
    fotoEquipo,
    fotoEtiqueta,
    capacidadCarga: capacidadCarga.trim(),
    reata: reata.trim(),
    costuras: costuras.trim(),
    normasFabricacion,
    tipoArnes: isArnes ? tipoArnes.trim() : undefined,
    argollaDorsal: isArnes ? argollaDorsal.trim() : undefined,
    argollaEsternal: isArnes ? argollaEsternal.trim() : undefined,
    argollasCadera: isArnes ? argollasCadera.trim() : undefined,
    argollasD: isArnes ? argollasD.trim() : undefined,
    hebillasConexion: isArnes ? hebillasConexion.trim() : undefined,
    indicadorImpacto: isArnes ? indicadorImpacto.trim() : undefined,
    tallaAjuste: isArnes ? tallaAjuste.trim() : undefined,
    usoPrevisto: isArnes ? usoPrevisto.trim() : undefined,
    tipoEslinga: !isArnes ? tipoEslinga.trim() : undefined,
    funcion: !isArnes ? funcion.trim() : undefined,
    conexionArnes: !isArnes ? conexionArnes.trim() : undefined,
    longitudTecnica: !isArnes ? longitudTecnica.trim() : undefined,
    ganchos: !isArnes ? ganchos.trim() : undefined,
    hebillaAjuste: !isArnes ? hebillaAjuste.trim() : undefined,
    restriccionUso: !isArnes ? restriccionUso.trim() : undefined,
    inspeccionesPeriodicas,
    limpiezaMantenimiento,
    novedadesEventos,
    estadoActual,
    observacionesRetiro: observacionesRetiro.trim(),
    elaboroNombre: elaboroNombre.trim(),
    elaboroCargo: elaboroCargo.trim(),
    revisoNombre: revisoNombre.trim(),
    revisoCargo: revisoCargo.trim(),
    aproboNombre: aproboNombre.trim(),
    aproboCargo: aproboCargo.trim(),
    controlCambios,
    createdAt: recordToEdit?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    createdBy: recordToEdit?.createdBy || user?.email || 'sistema',
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!codigoInterno.trim()) {
      setErrorMsg('Ingresa el código interno del equipo.');
      return;
    }
    if (!sedeId && !centroTrabajo.trim()) {
      setErrorMsg('Selecciona la sede o indica el centro de trabajo.');
      return;
    }
    const saved = storageService.saveAlturasHVEpcc(buildRecord(), {
      email: user?.email || 'sistema',
      name: user?.displayName || 'Usuario SST',
    });
    onSaved(saved);
    onClose();
  };

  const handlePreviewPdf = async () => {
    const pdf = await hvEpccPdfService.generatePdf(buildRecord());
    if (onPreviewPdf) onPreviewPdf(pdf);
  };

  const HeaderIcon = isArnes ? Shield : Link2;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-2 sm:p-4">
      <div className="flex max-h-[95vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div
          className={`flex items-center justify-between px-5 py-3.5 text-white ${
            isArnes
              ? 'bg-gradient-to-r from-[#0A2958] via-[#0e4b6d] to-[#008C56]'
              : 'bg-gradient-to-r from-[#0A2958] via-[#115E3F] to-[#15803D]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 border border-white/25">
              <HeaderIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black leading-tight truncate">
                {recordToEdit ? 'Editar' : 'Nueva'} Hoja de Vida —{' '}
                {isArnes ? 'Arnés de cuerpo entero' : 'Eslinga de posicionamiento'}
              </h2>
              <p className="text-[11px] text-white/85 truncate">
                Programa de Protección contra Caídas · Resolución 4272 de 2021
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

        {/* Form Body */}
        <form
          onSubmit={handleSave}
          className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-4 bg-slate-50"
        >
          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. Identificación del equipo */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56] border-b border-slate-100 pb-2">
              1. Identificación del equipo
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div>
                <label className={labelCls}>Empresa</label>
                <input
                  type="text"
                  value={empresa}
                  onChange={(e) => setEmpresa(e.target.value)}
                  placeholder="Nombre de la empresa"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>
                  Sede <span className="text-red-600">*</span>
                </label>
                <select
                  value={sedeId}
                  onChange={(e) => {
                    setSedeId(e.target.value);
                    if (e.target.value && !centroTrabajo.trim()) {
                      setCentroTrabajo(formatSedeShort(e.target.value));
                    }
                  }}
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
                <label className={labelCls}>Centro de trabajo</label>
                <input
                  type="text"
                  value={centroTrabajo}
                  onChange={(e) => setCentroTrabajo(e.target.value)}
                  placeholder="Ej. Planta / Sede"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>
                  Código interno del equipo <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={codigoInterno}
                  onChange={(e) => setCodigoInterno(e.target.value)}
                  placeholder={isArnes ? 'Ej. ARN-01' : 'Ej. ESL-01'}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Tipo de EPCC</label>
                <input
                  type="text"
                  value={tipoEpcc}
                  onChange={(e) => setTipoEpcc(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Marca / Fabricante</label>
                <input
                  type="text"
                  value={marcaFabricante}
                  onChange={(e) => setMarcaFabricante(e.target.value)}
                  placeholder="Ej. XP Safety Systems"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Referencia / Modelo</label>
                <input
                  type="text"
                  value={referenciaModelo}
                  onChange={(e) => setReferenciaModelo(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Descripción comercial</label>
                <input
                  type="text"
                  value={descripcionComercial}
                  onChange={(e) => setDescripcionComercial(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>
                  {isArnes ? 'Talla' : 'Longitud (Size)'}
                </label>
                <input
                  type="text"
                  value={tallaOLongitud}
                  onChange={(e) => setTallaOLongitud(e.target.value)}
                  placeholder={isArnes ? 'Ej. Universal' : 'Ej. 6 ft (1,8 m)'}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Lote (Batch)</label>
                <input
                  type="text"
                  value={lote}
                  onChange={(e) => setLote(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>No. de serie</label>
                <input
                  type="text"
                  value={noSerie}
                  onChange={(e) => setNoSerie(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Cantidad</label>
                <input
                  type="text"
                  value={cantidad}
                  onChange={(e) => setCantidad(e.target.value)}
                  placeholder="Ej. 1 (una) unidad"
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
                <label className={labelCls}>Proveedor</label>
                <input
                  type="text"
                  value={proveedor}
                  onChange={(e) => setProveedor(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Factura / Remisión No.</label>
                <input
                  type="text"
                  value={facturaRemision}
                  onChange={(e) => setFacturaRemision(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Fecha de adquisición</label>
                <input
                  type="date"
                  value={fechaAdquisicion}
                  onChange={(e) => setFechaAdquisicion(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Fecha de puesta en servicio</label>
                <input
                  type="date"
                  value={fechaPuestaServicio}
                  onChange={(e) => setFechaPuestaServicio(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Vida útil (según fabricante)</label>
                <input
                  type="text"
                  value={vidaUtil}
                  onChange={(e) => setVidaUtil(e.target.value)}
                  placeholder="Ej. 5 años desde fabricación"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Fecha estimada de retiro</label>
                <input
                  type="date"
                  value={fechaEstimadaRetiro}
                  onChange={(e) => setFechaEstimadaRetiro(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Certificado de conformidad
                  </span>
                  <div className="flex gap-1.5">
                    {(['SI', 'NO'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setCertificadoConformidad(opt)}
                        className={`rounded-md border px-2.5 py-0.5 text-[11px] font-bold cursor-pointer ${
                          certificadoConformidad === opt
                            ? opt === 'SI'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-red-600 text-white border-red-600'
                            : 'bg-white text-slate-600 border-slate-300'
                        }`}
                      >
                        {opt === 'SI' ? 'Sí' : 'No'}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  value={certificadoDetalle}
                  onChange={(e) => setCertificadoDetalle(e.target.value)}
                  placeholder="Número / entidad certificadora (opcional)"
                  className={inputCls}
                />
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Ficha técnica / manual
                  </span>
                  <div className="flex gap-1.5">
                    {(['SI', 'NO'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setFichaTecnicaManual(opt)}
                        className={`rounded-md border px-2.5 py-0.5 text-[11px] font-bold cursor-pointer ${
                          fichaTecnicaManual === opt
                            ? opt === 'SI'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-red-600 text-white border-red-600'
                            : 'bg-white text-slate-600 border-slate-300'
                        }`}
                      >
                        {opt === 'SI' ? 'Sí' : 'No'}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  value={fichaTecnicaDetalle}
                  onChange={(e) => setFichaTecnicaDetalle(e.target.value)}
                  placeholder="Código / referencia de ficha técnica (opcional)"
                  className={inputCls}
                />
              </div>
            </div>
          </section>

          {/* 2. Registro fotográfico */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56] border-b border-slate-100 pb-2">
              2. Registro fotográfico
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                {
                  key: 'equipo' as const,
                  label: isArnes
                    ? 'Vista frontal y posterior del arnés'
                    : 'Imagen de referencia de la eslinga',
                  value: fotoEquipo,
                  clear: () => setFotoEquipo(undefined),
                },
                {
                  key: 'etiqueta' as const,
                  label: 'Etiqueta de identificación del fabricante',
                  value: fotoEtiqueta,
                  clear: () => setFotoEtiqueta(undefined),
                },
              ].map((slot) => (
                <div
                  key={slot.key}
                  className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 flex flex-col items-center justify-center gap-2 min-h-[160px]"
                >
                  {slot.value ? (
                    <div className="relative w-full">
                      <img
                        src={slot.value}
                        alt={slot.label}
                        className="w-full h-36 object-contain rounded-lg bg-white border border-slate-200"
                      />
                      <button
                        type="button"
                        onClick={slot.clear}
                        className="absolute top-1.5 right-1.5 rounded-lg bg-red-600 p-1 text-white shadow cursor-pointer"
                        title="Quitar foto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center gap-1.5 text-slate-500 cursor-pointer py-4">
                      <Camera className="w-7 h-7 text-[#008C56]" />
                      <span className="text-xs font-bold text-slate-700 text-center">
                        Adjuntar foto
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handlePhotoUpload(slot.key, e)}
                        className="hidden"
                      />
                    </label>
                  )}
                  <span className="text-[11px] font-semibold text-slate-600 text-center">
                    {slot.label}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* 3. Características técnicas */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56] border-b border-slate-100 pb-2">
              3. Características técnicas (ficha técnica del fabricante)
            </h3>

            {isArnes ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className={labelCls}>Tipo de arnés</label>
                  <textarea
                    rows={2}
                    value={tipoArnes}
                    onChange={(e) => setTipoArnes(e.target.value)}
                    placeholder="Ej. Arnés multipropósito de cuerpo entero tipo X, 4 argollas en D..."
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Argolla dorsal (1)</label>
                  <input
                    type="text"
                    value={argollaDorsal}
                    onChange={(e) => setArgollaDorsal(e.target.value)}
                    placeholder="Detención y/o restricción de caídas"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Argolla esternal (1)</label>
                  <input
                    type="text"
                    value={argollaEsternal}
                    onChange={(e) => setArgollaEsternal(e.target.value)}
                    placeholder="Rescate, ascenso y descenso controlado"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Argollas de cadera (2)</label>
                  <input
                    type="text"
                    value={argollasCadera}
                    onChange={(e) => setArgollasCadera(e.target.value)}
                    placeholder="Posicionamiento y/o restricción"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Capacidad de carga</label>
                  <input
                    type="text"
                    value={capacidadCarga}
                    onChange={(e) => setCapacidadCarga(e.target.value)}
                    placeholder="Ej. 59 kg a 140 kg (130–310 lb)"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Reata</label>
                  <input
                    type="text"
                    value={reata}
                    onChange={(e) => setReata(e.target.value)}
                    placeholder="Material y resistencia"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Argollas en &quot;D&quot;</label>
                  <input
                    type="text"
                    value={argollasD}
                    onChange={(e) => setArgollasD(e.target.value)}
                    placeholder="Material y resistencia"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Hebillas de conexión y ajuste</label>
                  <input
                    type="text"
                    value={hebillasConexion}
                    onChange={(e) => setHebillasConexion(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Costuras</label>
                  <input
                    type="text"
                    value={costuras}
                    onChange={(e) => setCosturas(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Indicador de impacto</label>
                  <input
                    type="text"
                    value={indicadorImpacto}
                    onChange={(e) => setIndicadorImpacto(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Talla / ajuste</label>
                  <input
                    type="text"
                    value={tallaAjuste}
                    onChange={(e) => setTallaAjuste(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className={labelCls}>Uso previsto</label>
                  <textarea
                    rows={2}
                    value={usoPrevisto}
                    onChange={(e) => setUsoPrevisto(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className={labelCls}>Tipo de eslinga</label>
                  <textarea
                    rows={2}
                    value={tipoEslinga}
                    onChange={(e) => setTipoEslinga(e.target.value)}
                    placeholder="Ej. Eslinga sencilla regulable de posicionamiento / restricción..."
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Función</label>
                  <input
                    type="text"
                    value={funcion}
                    onChange={(e) => setFuncion(e.target.value)}
                    placeholder="Posicionamiento y restricción de caídas"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Conexión al arnés</label>
                  <input
                    type="text"
                    value={conexionArnes}
                    onChange={(e) => setConexionArnes(e.target.value)}
                    placeholder="Argollas laterales de cadera"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Longitud</label>
                  <input
                    type="text"
                    value={longitudTecnica}
                    onChange={(e) => setLongitudTecnica(e.target.value)}
                    placeholder="Ej. Regulable hasta 1,8 m (6 ft)"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Capacidad de carga</label>
                  <input
                    type="text"
                    value={capacidadCarga}
                    onChange={(e) => setCapacidadCarga(e.target.value)}
                    placeholder="Ej. 59 kg a 140 kg (130–310 lb)"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Reata</label>
                  <input
                    type="text"
                    value={reata}
                    onChange={(e) => setReata(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Ganchos (2)</label>
                  <input
                    type="text"
                    value={ganchos}
                    onChange={(e) => setGanchos(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Hebilla de ajuste</label>
                  <input
                    type="text"
                    value={hebillaAjuste}
                    onChange={(e) => setHebillaAjuste(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Costuras</label>
                  <input
                    type="text"
                    value={costuras}
                    onChange={(e) => setCosturas(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className={labelCls}>Restricción de uso</label>
                  <textarea
                    rows={2}
                    value={restriccionUso}
                    onChange={(e) => setRestriccionUso(e.target.value)}
                    placeholder="Ej. NO debe usarse como eslinga de detención de caídas..."
                    className={inputCls}
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5 pt-1">
              <label className={labelCls}>Norma de fabricación</label>
              <div className="flex flex-wrap gap-2">
                {normasDef.map((norma) => {
                  const checked = normasFabricacion.includes(norma);
                  return (
                    <label
                      key={norma}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        checked
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleNorma(norma)}
                        className="accent-[#008C56]"
                      />
                      <span>{norma}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 4. Componentes y criterios de inspección */}
          <section className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
            <div className="bg-slate-50 border-b border-slate-200 px-4 py-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56]">
                4. Componentes y criterios de inspección
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-[#0A2958] text-white text-[11px]">
                  <tr>
                    <th className="px-3 py-2 text-left w-52">Componente</th>
                    <th className="px-3 py-2 text-left">
                      Aspectos a verificar (rechazo si hay cualquier defecto)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {criteriosDef.map((c) => (
                    <tr key={c.componente}>
                      <td className="px-3 py-2 font-bold text-slate-800 bg-slate-50/70">
                        {c.componente}
                      </td>
                      <td className="px-3 py-2 text-slate-700">{c.aspecto}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="bg-amber-50 border-t border-amber-200 px-4 py-2 text-[11px] text-amber-900">
              Frecuencia: inspección pre-uso antes de cada jornada e inspección periódica por persona competente mínimo una vez al año (Res. 4272 de 2021). Todo equipo con defecto o que haya detenido una caída se retira de servicio de inmediato.
            </div>
          </section>

          {/* 5. Registro de inspecciones periódicas */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56]">
                5. Registro de inspecciones periódicas ({inspeccionesPeriodicas.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  setInspeccionesPeriodicas((prev) => [...prev, emptyInspeccion()])
                }
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-[#008C56] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar inspección
              </button>
            </div>
            {inspeccionesPeriodicas.length === 0 ? (
              <p className="text-xs text-slate-500 italic">
                Sin inspecciones periódicas registradas. Pulsa &quot;Agregar inspección&quot;.
              </p>
            ) : (
              <div className="space-y-3">
                {inspeccionesPeriodicas.map((row, idx) => (
                  <div
                    key={row.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[#0A2958]">
                        Inspección #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setInspeccionesPeriodicas((prev) =>
                            prev.filter((x) => x.id !== row.id)
                          )
                        }
                        className="text-red-600 hover:text-red-700 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <div>
                        <label className={labelCls}>Fecha</label>
                        <input
                          type="date"
                          value={row.fecha}
                          onChange={(e) =>
                            setInspeccionesPeriodicas((prev) =>
                              prev.map((x) =>
                                x.id === row.id ? { ...x, fecha: e.target.value } : x
                              )
                            )
                          }
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Tipo</label>
                        <select
                          value={row.tipo}
                          onChange={(e) =>
                            setInspeccionesPeriodicas((prev) =>
                              prev.map((x) =>
                                x.id === row.id
                                  ? { ...x, tipo: e.target.value as 'P' | 'E' | '' }
                                  : x
                              )
                            )
                          }
                          className={inputCls}
                        >
                          <option value="">—</option>
                          <option value="P">P (Periódica)</option>
                          <option value="E">E (Extraordinaria)</option>
                        </select>
                      </div>
                      <div>
                        <label className={labelCls}>Resultado (C / NC)</label>
                        <div className="flex gap-1.5">
                          {(['C', 'NC'] as const).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                setInspeccionesPeriodicas((prev) =>
                                  prev.map((x) =>
                                    x.id === row.id ? { ...x, resultado: opt } : x
                                  )
                                )
                              }
                              className={`flex-1 rounded-lg border py-1.5 text-[11px] font-bold cursor-pointer ${
                                row.resultado === opt
                                  ? opt === 'C'
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-red-600 text-white border-red-600'
                                  : 'bg-white text-slate-600 border-slate-300'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <label className={labelCls}>Inspector (nombre)</label>
                        <input
                          type="text"
                          value={row.inspector}
                          onChange={(e) =>
                            setInspeccionesPeriodicas((prev) =>
                              prev.map((x) =>
                                x.id === row.id ? { ...x, inspector: e.target.value } : x
                              )
                            )
                          }
                          className={inputCls}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>Hallazgos / acciones</label>
                      <input
                        type="text"
                        value={row.hallazgos}
                        onChange={(e) =>
                          setInspeccionesPeriodicas((prev) =>
                            prev.map((x) =>
                              x.id === row.id ? { ...x, hallazgos: e.target.value } : x
                            )
                          )
                        }
                        className={inputCls}
                      />
                    </div>
                    <SignaturePad
                      label="Firma del inspector"
                      value={row.firma}
                      onChange={(val) =>
                        setInspeccionesPeriodicas((prev) =>
                          prev.map((x) => (x.id === row.id ? { ...x, firma: val } : x))
                        )
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 6. Limpieza, mantenimiento y almacenamiento */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56]">
                6. Limpieza, mantenimiento y almacenamiento ({limpiezaMantenimiento.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  setLimpiezaMantenimiento((prev) => [...prev, emptyLimpieza()])
                }
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-[#008C56] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar registro
              </button>
            </div>
            {limpiezaMantenimiento.length === 0 ? (
              <p className="text-xs text-slate-500 italic">
                Sin registros de limpieza o mantenimiento.
              </p>
            ) : (
              <div className="space-y-3">
                {limpiezaMantenimiento.map((row, idx) => (
                  <div
                    key={row.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[#0A2958]">
                        Registro #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setLimpiezaMantenimiento((prev) =>
                            prev.filter((x) => x.id !== row.id)
                          )
                        }
                        className="text-red-600 hover:text-red-700 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className={labelCls}>Fecha</label>
                        <input
                          type="date"
                          value={row.fecha}
                          onChange={(e) =>
                            setLimpiezaMantenimiento((prev) =>
                              prev.map((x) =>
                                x.id === row.id ? { ...x, fecha: e.target.value } : x
                              )
                            )
                          }
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Actividad</label>
                        <input
                          type="text"
                          value={row.actividad}
                          onChange={(e) =>
                            setLimpiezaMantenimiento((prev) =>
                              prev.map((x) =>
                                x.id === row.id ? { ...x, actividad: e.target.value } : x
                              )
                            )
                          }
                          placeholder="Ej. Limpieza general"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Responsable</label>
                        <input
                          type="text"
                          value={row.responsable}
                          onChange={(e) =>
                            setLimpiezaMantenimiento((prev) =>
                              prev.map((x) =>
                                x.id === row.id ? { ...x, responsable: e.target.value } : x
                              )
                            )
                          }
                          className={inputCls}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>Descripción / producto utilizado</label>
                      <textarea
                        rows={2}
                        value={row.descripcion}
                        onChange={(e) =>
                          setLimpiezaMantenimiento((prev) =>
                            prev.map((x) =>
                              x.id === row.id ? { ...x, descripcion: e.target.value } : x
                            )
                          )
                        }
                        className={inputCls}
                      />
                    </div>
                    <SignaturePad
                      label="Firma del responsable"
                      value={row.firma}
                      onChange={(val) =>
                        setLimpiezaMantenimiento((prev) =>
                          prev.map((x) => (x.id === row.id ? { ...x, firma: val } : x))
                        )
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 7. Novedades, eventos y retiro de servicio */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56]">
                7. Novedades, eventos y retiro de servicio
              </h3>
              <button
                type="button"
                onClick={() => setNovedadesEventos((prev) => [...prev, emptyNovedad()])}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-[#008C56] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar novedad
              </button>
            </div>
            {novedadesEventos.length > 0 && (
              <div className="space-y-2">
                {novedadesEventos.map((row) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-end rounded-lg border border-slate-200 bg-slate-50 p-2.5"
                  >
                    <div className="lg:col-span-2">
                      <label className={labelCls}>Fecha</label>
                      <input
                        type="date"
                        value={row.fecha}
                        onChange={(e) =>
                          setNovedadesEventos((prev) =>
                            prev.map((x) =>
                              x.id === row.id ? { ...x, fecha: e.target.value } : x
                            )
                          )
                        }
                        className={inputCls}
                      />
                    </div>
                    <div className="lg:col-span-3">
                      <label className={labelCls}>Novedad / evento</label>
                      <input
                        type="text"
                        value={row.novedad}
                        onChange={(e) =>
                          setNovedadesEventos((prev) =>
                            prev.map((x) =>
                              x.id === row.id ? { ...x, novedad: e.target.value } : x
                            )
                          )
                        }
                        placeholder="Caída detenida, daño, pérdida..."
                        className={inputCls}
                      />
                    </div>
                    <div className="lg:col-span-3">
                      <label className={labelCls}>Acción tomada</label>
                      <input
                        type="text"
                        value={row.accionTomada}
                        onChange={(e) =>
                          setNovedadesEventos((prev) =>
                            prev.map((x) =>
                              x.id === row.id ? { ...x, accionTomada: e.target.value } : x
                            )
                          )
                        }
                        className={inputCls}
                      />
                    </div>
                    <div className="lg:col-span-1">
                      <label className={labelCls}>Acta baja</label>
                      <input
                        type="text"
                        value={row.actaBajaNo}
                        onChange={(e) =>
                          setNovedadesEventos((prev) =>
                            prev.map((x) =>
                              x.id === row.id ? { ...x, actaBajaNo: e.target.value } : x
                            )
                          )
                        }
                        className={inputCls}
                      />
                    </div>
                    <div className="lg:col-span-2">
                      <label className={labelCls}>Responsable</label>
                      <input
                        type="text"
                        value={row.responsable}
                        onChange={(e) =>
                          setNovedadesEventos((prev) =>
                            prev.map((x) =>
                              x.id === row.id ? { ...x, responsable: e.target.value } : x
                            )
                          )
                        }
                        className={inputCls}
                      />
                    </div>
                    <div className="lg:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          setNovedadesEventos((prev) =>
                            prev.filter((x) => x.id !== row.id)
                          )
                        }
                        className="text-red-600 hover:text-red-700 p-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start pt-1">
              <div className="md:col-span-5 space-y-1.5">
                <label className={labelCls}>Estado actual del equipo</label>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { key: 'EN_SERVICIO', label: 'En servicio', cls: 'bg-emerald-600 border-emerald-600 text-white' },
                      { key: 'EN_CUARENTENA', label: 'En cuarentena', cls: 'bg-amber-600 border-amber-600 text-white' },
                      { key: 'RETIRADO', label: 'Retirado / baja', cls: 'bg-red-600 border-red-600 text-white' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => setEstadoActual(st.key)}
                      className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold cursor-pointer ${
                        estadoActual === st.key
                          ? st.cls
                          : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="md:col-span-7">
                <label className={labelCls}>Observaciones</label>
                <textarea
                  rows={2}
                  value={observacionesRetiro}
                  onChange={(e) => setObservacionesRetiro(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          </section>

          {/* 8. Control de elaboración y aprobación */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#0A2958] border-b border-slate-100 pb-2">
              8. Control de elaboración y aprobación
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                {
                  title: 'Elaboró',
                  nombre: elaboroNombre,
                  setNombre: setElaboroNombre,
                  cargo: elaboroCargo,
                  setCargo: setElaboroCargo,
                },
                {
                  title: 'Revisó',
                  nombre: revisoNombre,
                  setNombre: setRevisoNombre,
                  cargo: revisoCargo,
                  setCargo: setRevisoCargo,
                },
                {
                  title: 'Aprobó',
                  nombre: aproboNombre,
                  setNombre: setAproboNombre,
                  cargo: aproboCargo,
                  setCargo: setAproboCargo,
                },
              ].map((blk) => (
                <div
                  key={blk.title}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-2"
                >
                  <div className="text-[11px] font-bold uppercase text-[#0A2958]">
                    {blk.title}
                  </div>
                  <input
                    type="text"
                    value={blk.nombre}
                    onChange={(e) => blk.setNombre(e.target.value)}
                    placeholder="Nombre y apellido"
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={blk.cargo}
                    onChange={(e) => blk.setCargo(e.target.value)}
                    placeholder="Cargo"
                    className={inputCls}
                  />
                </div>
              ))}
            </div>

            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-700">
                  Control de cambios (opcional)
                </span>
                <button
                  type="button"
                  onClick={() => setControlCambios((prev) => [...prev, emptyCambio()])}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Agregar cambio
                </button>
              </div>
              {controlCambios.map((chg) => (
                <div
                  key={chg.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                >
                  <input
                    type="text"
                    value={chg.version}
                    onChange={(e) =>
                      setControlCambios((prev) =>
                        prev.map((x) =>
                          x.id === chg.id ? { ...x, version: e.target.value } : x
                        )
                      )
                    }
                    placeholder="Versión"
                    className={`${inputCls} sm:col-span-2`}
                  />
                  <input
                    type="date"
                    value={chg.fecha}
                    onChange={(e) =>
                      setControlCambios((prev) =>
                        prev.map((x) =>
                          x.id === chg.id ? { ...x, fecha: e.target.value } : x
                        )
                      )
                    }
                    className={`${inputCls} sm:col-span-3`}
                  />
                  <input
                    type="text"
                    value={chg.descripcion}
                    onChange={(e) =>
                      setControlCambios((prev) =>
                        prev.map((x) =>
                          x.id === chg.id ? { ...x, descripcion: e.target.value } : x
                        )
                      )
                    }
                    placeholder="Descripción del cambio"
                    className={`${inputCls} sm:col-span-6`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setControlCambios((prev) => prev.filter((x) => x.id !== chg.id))
                    }
                    className="sm:col-span-1 text-red-600 hover:text-red-700 p-1 flex justify-end cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </form>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-5 py-3">
          <button
            type="button"
            onClick={handlePreviewPdf}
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
              Guardar hoja de vida
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
