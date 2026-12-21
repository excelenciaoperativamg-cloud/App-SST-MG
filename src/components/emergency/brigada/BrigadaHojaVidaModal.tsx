import React, { useState, useEffect, useMemo, useRef } from 'react';
import { formatSedeShort } from '../../../config/constants';
import {
  X,
  Search,
  UserCheck,
  Camera,
  Trash2,
  Plus,
  FileText,
  AlertCircle,
  Save,
  Stethoscope,
} from 'lucide-react';
import {
  BrigadaHojaVida,
  BrigadaExperienciaPrevia,
  BrigadaCapacitacion,
  BrigadaRol,
  BRIGADA_ROLES,
  GRUPOS_SANGUINEOS,
  ESTADOS_CIVILES,
} from '../../../types/brigada';
import { PersonnelWorker } from '../../../types';
import { useAuth } from '../../../context/AuthContext';
import { useSST } from '../../../context/SSTContext';
import { storageService } from '../../../services/storageService';
import { SignaturePad } from '../../common/SignaturePad';

interface BrigadaHojaVidaModalProps {
  isOpen: boolean;
  onClose: () => void;
  recordToEdit?: BrigadaHojaVida | null;
  prefillCedula?: string;
  onSaved: (saved: BrigadaHojaVida, showPdfAfterSave: boolean) => void;
}

const compressPhotoFile = (file: File, maxSide = 480, quality = 0.78): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la foto'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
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

const calcMonthsSince = (fechaIngreso?: string): string => {
  if (!fechaIngreso || !/^\d{4}-\d{2}-\d{2}/.test(fechaIngreso)) return '';
  const [y, m, d] = fechaIngreso.split('-').map(Number);
  const start = new Date(y, m - 1, d);
  const now = new Date();
  const months =
    (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
  return months >= 0 ? String(months) : '';
};

export const BrigadaHojaVidaModal: React.FC<BrigadaHojaVidaModalProps> = ({
  isOpen,
  onClose,
  recordToEdit,
  prefillCedula,
  onSaved,
}) => {
  const { user, activeSiteId } = useAuth();
  const { workers, sedes, supervisores } = useSST();
  const formRef = useRef<HTMLFormElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const isAdmin = user?.role === 'admin';
  const userSiteId = user?.siteId || '';
  const scopedSiteId =
    !isAdmin && userSiteId && userSiteId !== 'TODAS'
      ? userSiteId.trim()
      : activeSiteId && activeSiteId !== 'TODAS'
      ? activeSiteId.trim()
      : '';

  const availableWorkers = useMemo(() => {
    if (!scopedSiteId) return workers;
    return workers.filter(
      (w) => String(w.sedeId || '').trim().toUpperCase() === scopedSiteId.toUpperCase()
    );
  }, [workers, scopedSiteId]);

  const availableSedes = useMemo(() => {
    if (!scopedSiteId) return sedes;
    const filtered = sedes.filter((s) => s.id.toUpperCase() === scopedSiteId.toUpperCase());
    return filtered.length > 0 ? filtered : sedes;
  }, [sedes, scopedSiteId]);

  const [workerSearch, setWorkerSearch] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [sedeId, setSedeId] = useState(scopedSiteId || availableSedes[0]?.id || 'MG-MG');
  const [rolBrigada, setRolBrigada] = useState<BrigadaRol>('Brigadista Integral');
  const [fechaSolicitud, setFechaSolicitud] = useState(
    new Date().toISOString().split('T')[0]
  );

  // 1. Datos laborales + Foto
  const [apellidosNombres, setApellidosNombres] = useState('');
  const [areaTrabajo, setAreaTrabajo] = useState('');
  const [cargoDesempenado, setCargoDesempenado] = useState('');
  const [antiguedadMeses, setAntiguedadMeses] = useState('');
  const [nombreJefeInmediato, setNombreJefeInmediato] = useState('');
  const [celularLaboral, setCelularLaboral] = useState('');
  const [fotoBrigadista, setFotoBrigadista] = useState('');

  // 2. Datos Personales
  const [cedula, setCedula] = useState('');
  const [edad, setEdad] = useState('');
  const [celularPersonal, setCelularPersonal] = useState('');
  const [grupoSanguineoRH, setGrupoSanguineoRH] = useState('O+');
  const [estaturaMts, setEstaturaMts] = useState('');
  const [pesoKg, setPesoKg] = useState('');
  const [estadoCivil, setEstadoCivil] = useState('Soltero(a)');
  const [fechaNacimiento, setFechaNacimiento] = useState('');
  const [lugarNacimiento, setLugarNacimiento] = useState('');
  const [direccionDomicilio, setDireccionDomicilio] = useState('');
  const [telefonos, setTelefonos] = useState('');
  const [contactoEmergenciaNombre, setContactoEmergenciaNombre] = useState('');
  const [contactoEmergenciaParentesco, setContactoEmergenciaParentesco] = useState('');
  const [contactoEmergenciaTelefonosFijos, setContactoEmergenciaTelefonosFijos] = useState('');
  const [contactoEmergenciaCelular, setContactoEmergenciaCelular] = useState('');

  // 3. Experiencia previa
  const [experienciasPrevias, setExperienciasPrevias] = useState<BrigadaExperienciaPrevia[]>([
    { nombreGrupo: '', empresa: '', cargoGrupo: '', tiempoMeses: '' },
  ]);

  // 4. Capacitaciones recibidas
  const [capacitaciones, setCapacitaciones] = useState<BrigadaCapacitacion[]>([
    { nombreCurso: '', duracionHoras: '', institucion: '' },
  ]);

  // 6. Estado de Salud
  const [tieneLimitacionesMedicas, setTieneLimitacionesMedicas] = useState<'NO' | 'SI'>('NO');
  const [razonesMedicasDetalle, setRazonesMedicasDetalle] = useState('');
  const [firmaCandidato, setFirmaCandidato] = useState('');

  // 7. Concepto del Médico
  const [aceptaCandidato, setAceptaCandidato] = useState<'SI' | 'NO' | 'PENDIENTE'>('PENDIENTE');
  const [justificacionConcepto, setJustificacionConcepto] = useState('');
  const [fechaConcepto, setFechaConcepto] = useState('');
  const [nombreMedico, setNombreMedico] = useState('');
  const [registroMedico, setRegistroMedico] = useState('');
  const [firmaMedico, setFirmaMedico] = useState('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const supervisorSuggestions = useMemo(() => {
    const names = new Set<string>();
    availableWorkers.forEach((w) => {
      if (w.estado !== 'INACTIVO' && (w.cargo || w.puesto || '').toUpperCase().includes('SUPERVISOR')) {
        names.add(w.nombre);
      }
    });
    supervisores.forEach((s) => names.add(s.supervisor));
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [availableWorkers, supervisores]);

  const applyFromCedulaAndMaster = (ced: string, master?: PersonnelWorker) => {
    const ins = storageService
      .getBrigadaInscripciones()
      .find((i) => String(i.cedula).trim() === String(ced).trim());

    setCedula(ced);
    setApellidosNombres(ins?.nombreApellidos || master?.nombre || '');
    if (!scopedSiteId) setSedeId(ins?.sedeId || master?.sedeId || sedeId);
    if (ins?.rolBrigada) setRolBrigada(ins.rolBrigada);

    if (master) {
      if (master.area) setAreaTrabajo(master.area);
      if (master.cargo || master.puesto) setCargoDesempenado(master.cargo || master.puesto);
      if (master.fechaIngreso) setAntiguedadMeses(calcMonthsSince(master.fechaIngreso));
      if (master.supervisor) setNombreJefeInmediato(master.supervisor);
      if (master.fechaNacimiento) setFechaNacimiento(master.fechaNacimiento);
      if (master.edad && master.edad > 0) setEdad(String(master.edad));
    }

    if (ins) {
      if (ins.edad) setEdad(ins.edad);
      if (ins.celular) {
        setCelularPersonal(ins.celular);
        setCelularLaboral(ins.celular);
      }
      if (ins.grupoSanguineoRH) setGrupoSanguineoRH(ins.grupoSanguineoRH);
      if (ins.estatura) setEstaturaMts(ins.estatura);
      if (ins.peso) setPesoKg(ins.peso);
      if (ins.estadoCivil) setEstadoCivil(ins.estadoCivil);
      if (ins.fechaNacimiento) setFechaNacimiento(ins.fechaNacimiento);
      if (ins.lugarNacimiento) setLugarNacimiento(ins.lugarNacimiento);
      if (ins.direccionResidencia) setDireccionDomicilio(ins.direccionResidencia);
      if (ins.telefono) setTelefonos(ins.telefono);
      setTieneLimitacionesMedicas(ins.limitacionesFisicas);
      if (ins.limitacionesCual) setRazonesMedicasDetalle(ins.limitacionesCual);
      if (ins.firmaSolicitante) setFirmaCandidato(ins.firmaSolicitante);
    }

    setWorkerSearch(`${ced} — ${ins?.nombreApellidos || master?.nombre || ''}`);
    setShowSuggestions(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (recordToEdit) {
      setSedeId(recordToEdit.sedeId);
      setRolBrigada(recordToEdit.rolBrigada || 'Brigadista Integral');
      setFechaSolicitud(recordToEdit.fechaSolicitud);
      setApellidosNombres(recordToEdit.apellidosNombres);
      setAreaTrabajo(recordToEdit.areaTrabajo);
      setCargoDesempenado(recordToEdit.cargoDesempenado);
      setAntiguedadMeses(recordToEdit.antiguedadMeses);
      setNombreJefeInmediato(recordToEdit.nombreJefeInmediato);
      setCelularLaboral(recordToEdit.celularLaboral);
      setFotoBrigadista(recordToEdit.fotoBrigadista || '');
      setCedula(recordToEdit.cedula);
      setEdad(recordToEdit.edad);
      setCelularPersonal(recordToEdit.celularPersonal);
      setGrupoSanguineoRH(recordToEdit.grupoSanguineoRH);
      setEstaturaMts(recordToEdit.estaturaMts);
      setPesoKg(recordToEdit.pesoKg);
      setEstadoCivil(recordToEdit.estadoCivil);
      setFechaNacimiento(recordToEdit.fechaNacimiento);
      setLugarNacimiento(recordToEdit.lugarNacimiento);
      setDireccionDomicilio(recordToEdit.direccionDomicilio);
      setTelefonos(recordToEdit.telefonos);
      setContactoEmergenciaNombre(recordToEdit.contactoEmergenciaNombre);
      setContactoEmergenciaParentesco(recordToEdit.contactoEmergenciaParentesco);
      setContactoEmergenciaTelefonosFijos(recordToEdit.contactoEmergenciaTelefonosFijos);
      setContactoEmergenciaCelular(recordToEdit.contactoEmergenciaCelular);
      setExperienciasPrevias(
        recordToEdit.experienciasPrevias?.length > 0
          ? recordToEdit.experienciasPrevias
          : [{ nombreGrupo: '', empresa: '', cargoGrupo: '', tiempoMeses: '' }]
      );
      setCapacitaciones(
        recordToEdit.capacitaciones?.length > 0
          ? recordToEdit.capacitaciones
          : [{ nombreCurso: '', duracionHoras: '', institucion: '' }]
      );
      setTieneLimitacionesMedicas(recordToEdit.tieneLimitacionesMedicas);
      setRazonesMedicasDetalle(recordToEdit.razonesMedicasDetalle);
      setFirmaCandidato(recordToEdit.firmaCandidato);
      setAceptaCandidato(recordToEdit.aceptaCandidato);
      setJustificacionConcepto(recordToEdit.justificacionConcepto);
      setFechaConcepto(recordToEdit.fechaConcepto);
      setNombreMedico(recordToEdit.nombreMedico);
      setRegistroMedico(recordToEdit.registroMedico || '');
      setFirmaMedico(recordToEdit.firmaMedico);
      setWorkerSearch(`${recordToEdit.cedula} — ${recordToEdit.apellidosNombres}`);
    } else {
      const today = new Date().toISOString().split('T')[0];
      setSedeId(scopedSiteId || availableSedes[0]?.id || 'MG-MG');
      setRolBrigada('Brigadista Integral');
      setFechaSolicitud(today);
      setApellidosNombres('');
      setAreaTrabajo('');
      setCargoDesempenado('');
      setAntiguedadMeses('');
      setNombreJefeInmediato('');
      setCelularLaboral('');
      setFotoBrigadista('');
      setCedula('');
      setEdad('');
      setCelularPersonal('');
      setGrupoSanguineoRH('O+');
      setEstaturaMts('');
      setPesoKg('');
      setEstadoCivil('Soltero(a)');
      setFechaNacimiento('');
      setLugarNacimiento('');
      setDireccionDomicilio('');
      setTelefonos('');
      setContactoEmergenciaNombre('');
      setContactoEmergenciaParentesco('');
      setContactoEmergenciaTelefonosFijos('');
      setContactoEmergenciaCelular('');
      setExperienciasPrevias([{ nombreGrupo: '', empresa: '', cargoGrupo: '', tiempoMeses: '' }]);
      setCapacitaciones([{ nombreCurso: '', duracionHoras: '', institucion: '' }]);
      setTieneLimitacionesMedicas('NO');
      setRazonesMedicasDetalle('');
      setFirmaCandidato('');
      setAceptaCandidato('PENDIENTE');
      setJustificacionConcepto('');
      setFechaConcepto('');
      setNombreMedico('');
      setRegistroMedico('');
      setFirmaMedico('');
      setWorkerSearch('');

      if (prefillCedula) {
        const master = workers.find((w) => String(w.cedula).trim() === prefillCedula.trim());
        applyFromCedulaAndMaster(prefillCedula, master);
      }
    }
  }, [isOpen, recordToEdit, prefillCedula, scopedSiteId]);

  const filteredWorkers = useMemo(() => {
    const q = workerSearch.trim().toLowerCase();
    if (!q) return availableWorkers.slice(0, 12);
    return availableWorkers
      .filter(
        (w) => w.nombre.toLowerCase().includes(q) || String(w.cedula).toLowerCase().includes(q)
      )
      .slice(0, 15);
  }, [availableWorkers, workerSearch]);

  if (!isOpen) return null;

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressPhotoFile(file);
      setFotoBrigadista(compressed);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al cargar la foto.');
    }
  };

  const handleSave = (showPdfAfterSave: boolean) => {
    if (!apellidosNombres.trim() || !cedula.trim()) {
      setErrorMsg('Debe ingresar los Apellidos y Nombres y el N° de Cédula del brigadista.');
      formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const existing = storageService.getBrigadaHojasVida();
    const codigoDocumento =
      recordToEdit?.codigoDocumento ||
      `BRG-HV-${new Date().getFullYear()}-${String(existing.length + 1).padStart(3, '0')}`;

    const cleanExperiencias = experienciasPrevias.filter(
      (x) =>
        x.nombreGrupo.trim() || x.empresa.trim() || x.cargoGrupo.trim() || x.tiempoMeses.trim()
    );
    const cleanCaps = capacitaciones.filter(
      (c) => c.nombreCurso.trim() || c.duracionHoras.trim() || c.institucion.trim()
    );

    const payload: BrigadaHojaVida = {
      id: recordToEdit?.id || `brg-hv-${Date.now()}`,
      codigoDocumento,
      sedeId,
      rolBrigada,
      fechaSolicitud,
      apellidosNombres: apellidosNombres.trim().toUpperCase(),
      areaTrabajo: areaTrabajo.trim(),
      cargoDesempenado: cargoDesempenado.trim(),
      antiguedadMeses: antiguedadMeses.trim(),
      nombreJefeInmediato: nombreJefeInmediato.trim(),
      celularLaboral: celularLaboral.trim(),
      fotoBrigadista: fotoBrigadista || undefined,
      cedula: cedula.trim(),
      edad: edad.trim(),
      celularPersonal: (celularPersonal || celularLaboral).trim(),
      grupoSanguineoRH,
      estaturaMts: estaturaMts.trim(),
      pesoKg: pesoKg.trim(),
      estadoCivil,
      fechaNacimiento,
      lugarNacimiento: lugarNacimiento.trim(),
      direccionDomicilio: direccionDomicilio.trim(),
      telefonos: telefonos.trim(),
      contactoEmergenciaNombre: contactoEmergenciaNombre.trim(),
      contactoEmergenciaParentesco: contactoEmergenciaParentesco.trim(),
      contactoEmergenciaTelefonosFijos: contactoEmergenciaTelefonosFijos.trim(),
      contactoEmergenciaCelular: contactoEmergenciaCelular.trim(),
      experienciasPrevias: cleanExperiencias,
      capacitaciones: cleanCaps,
      tieneLimitacionesMedicas,
      razonesMedicasDetalle:
        tieneLimitacionesMedicas === 'SI' ? razonesMedicasDetalle.trim() : '',
      firmaCandidato,
      aceptaCandidato,
      justificacionConcepto: justificacionConcepto.trim(),
      fechaConcepto,
      nombreMedico: nombreMedico.trim(),
      registroMedico: registroMedico.trim(),
      firmaMedico,
      createdAt: recordToEdit?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: recordToEdit?.createdBy || user?.email || 'sst@mgconsultores.com',
    };

    const saved = storageService.saveBrigadaHojaVida(payload, {
      email: user?.email || 'sst@mgconsultores.com',
      name: user?.displayName || 'Analista SST',
    });
    onSaved(saved, showPdfAfterSave);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="w-full max-w-5xl max-h-[94vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-[#0A2958] text-white px-5 py-3.5 flex items-center justify-between gap-3 border-b-4 border-[#E60000]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5 text-orange-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black truncate">
                HOJA DE VIDA DEL BRIGADISTA Y/O LÍDER DE EVACUACIÓN
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                Seguridad y Salud en el Trabajo — MG Consultores S.A.S.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          ref={formRef}
          onSubmit={(e) => {
            e.preventDefault();
            handleSave(true);
          }}
          className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-slate-50/40"
        >
          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 flex items-center gap-2 text-xs font-semibold text-red-800">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Autocompletar + Encabezado Fecha/Sede */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5 relative">
                <label className="text-[11px] font-bold text-[#0A2958] flex items-center gap-1.5 mb-1">
                  <UserCheck className="w-3.5 h-3.5 text-[#EA580C]" />
                  <span>Buscar Trabajador (Maestro / Inscripción)</span>
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={workerSearch}
                    onFocus={() => setShowSuggestions(true)}
                    onChange={(e) => {
                      setWorkerSearch(e.target.value);
                      setShowSuggestions(true);
                    }}
                    placeholder="Cédula o nombre..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:border-[#0A2958] outline-none"
                  />
                  {showSuggestions && filteredWorkers.length > 0 && (
                    <div className="absolute z-30 mt-1 w-full max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl divide-y divide-slate-100">
                      {filteredWorkers.map((w) => (
                        <button
                          key={w.cedula}
                          type="button"
                          onClick={() => applyFromCedulaAndMaster(w.cedula, w)}
                          className="w-full px-3.5 py-2 text-left hover:bg-blue-50 flex items-center justify-between text-xs cursor-pointer"
                        >
                          <div>
                            <div className="font-bold text-[#0A2958]">{w.nombre}</div>
                            <div className="text-[11px] text-slate-500">
                              C.C. {w.cedula} · {w.puesto}
                            </div>
                          </div>
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold">
                            {w.sedeId}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Fecha de Solicitud de ingreso
                </label>
                <input
                  type="date"
                  value={fechaSolicitud}
                  onChange={(e) => setFechaSolicitud(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Sede</label>
                <select
                  value={sedeId}
                  disabled={!isAdmin && Boolean(scopedSiteId)}
                  onChange={(e) => setSedeId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-bold text-[#0A2958] bg-slate-50"
                >
                  {availableSedes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {formatSedeShort(s.codigo)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Rol</label>
                <select
                  value={rolBrigada}
                  onChange={(e) => setRolBrigada(e.target.value as BrigadaRol)}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  {BRIGADA_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 1. Datos laborales + Foto */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <h4 className="text-xs font-black uppercase text-[#0A2958] border-b border-slate-200 pb-2">
              1. Datos laborales del Candidato a Brigadista
            </h4>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-9 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Apellidos y Nombres <span className="text-[#E60000]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={apellidosNombres}
                    onChange={(e) => setApellidosNombres(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#0A2958]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Área de Trabajo
                  </label>
                  <input
                    type="text"
                    value={areaTrabajo}
                    onChange={(e) => setAreaTrabajo(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Cargo desempeñado
                  </label>
                  <input
                    type="text"
                    value={cargoDesempenado}
                    onChange={(e) => setCargoDesempenado(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Antigüedad en la compañía (meses)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={antiguedadMeses}
                    onChange={(e) => setAntiguedadMeses(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Nombre del Jefe Inmediato
                  </label>
                  <input
                    type="text"
                    list="hv-supervisores-list"
                    value={nombreJefeInmediato}
                    onChange={(e) => setNombreJefeInmediato(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                  />
                  <datalist id="hv-supervisores-list">
                    {supervisorSuggestions.map((sup) => (
                      <option key={sup} value={sup} />
                    ))}
                  </datalist>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Celular (Contacto laboral)
                  </label>
                  <input
                    type="tel"
                    value={celularLaboral}
                    onChange={(e) => setCelularLaboral(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                  />
                </div>
              </div>

              {/* Foto del Brigadista */}
              <div className="lg:col-span-3 flex flex-col items-center">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
                <div className="w-full max-w-[180px] aspect-[3/4] rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center overflow-hidden relative">
                  {fotoBrigadista ? (
                    <>
                      <img
                        src={fotoBrigadista}
                        alt="Foto del brigadista"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setFotoBrigadista('')}
                        title="Quitar foto"
                        className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-red-600 text-white shadow cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="p-4 text-center space-y-1.5 text-slate-500 hover:text-[#0A2958] cursor-pointer"
                    >
                      <Camera className="w-7 h-7 mx-auto text-slate-400" />
                      <span className="block text-[10px] font-bold uppercase leading-tight">
                        ESPACIO PARA LA FOTO DEL BRIGADISTA
                      </span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="mt-2 text-[11px] font-bold text-[#0A2958] hover:underline cursor-pointer"
                >
                  {fotoBrigadista ? 'Cambiar fotografía' : 'Subir fotografía'}
                </button>
              </div>
            </div>
          </div>

          {/* 2. Datos Personales */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <h4 className="text-xs font-black uppercase text-[#0A2958] border-b border-slate-200 pb-2">
              2. Datos Personales del Brigadista
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  No. De Cedula <span className="text-[#E60000]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={cedula}
                  onChange={(e) => setCedula(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Edad</label>
                <input
                  type="number"
                  value={edad}
                  onChange={(e) => setEdad(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">No. Celular</label>
                <input
                  type="tel"
                  value={celularPersonal}
                  onChange={(e) => setCelularPersonal(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">GR. Sang y RH</label>
                <select
                  value={grupoSanguineoRH}
                  onChange={(e) => setGrupoSanguineoRH(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                >
                  {GRUPOS_SANGUINEOS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Estatura (mts)
                </label>
                <input
                  type="text"
                  value={estaturaMts}
                  onChange={(e) => setEstaturaMts(e.target.value)}
                  placeholder="Ej. 1.72"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Peso (Kg)</label>
                <input
                  type="text"
                  value={pesoKg}
                  onChange={(e) => setPesoKg(e.target.value)}
                  placeholder="Ej. 70"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Estado Civil</label>
                <select
                  value={estadoCivil}
                  onChange={(e) => setEstadoCivil(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                >
                  {ESTADOS_CIVILES.map((ec) => (
                    <option key={ec} value={ec}>
                      {ec}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-5">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Fecha de Nacimiento
                </label>
                <input
                  type="date"
                  value={fechaNacimiento}
                  onChange={(e) => setFechaNacimiento(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              </div>
              <div className="sm:col-span-7">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Lugar de Nacimiento
                </label>
                <input
                  type="text"
                  value={lugarNacimiento}
                  onChange={(e) => setLugarNacimiento(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              </div>

              <div className="sm:col-span-8">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Dirección de domicilio brigadista
                </label>
                <input
                  type="text"
                  value={direccionDomicilio}
                  onChange={(e) => setDireccionDomicilio(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Teléfonos</label>
                <input
                  type="text"
                  value={telefonos}
                  onChange={(e) => setTelefonos(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  En caso de emergencia avisar a
                </label>
                <input
                  type="text"
                  value={contactoEmergenciaNombre}
                  onChange={(e) => setContactoEmergenciaNombre(e.target.value)}
                  placeholder="Nombre del acudiente"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              </div>
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Parentesco</label>
                <input
                  type="text"
                  value={contactoEmergenciaParentesco}
                  onChange={(e) => setContactoEmergenciaParentesco(e.target.value)}
                  placeholder="Ej. Esposa, Madre, Hermano..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Teléfonos fijos del acudiente
                </label>
                <input
                  type="text"
                  value={contactoEmergenciaTelefonosFijos}
                  onChange={(e) => setContactoEmergenciaTelefonosFijos(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              </div>
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Celular acud</label>
                <input
                  type="tel"
                  value={contactoEmergenciaCelular}
                  onChange={(e) => setContactoEmergenciaCelular(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              </div>
            </div>
          </div>

          {/* 3. Experiencia previa */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h4 className="text-xs font-black uppercase text-[#0A2958]">
                3. Experiencia previa en Brigadas o Grupos de Socorro
              </h4>
              <button
                type="button"
                onClick={() =>
                  setExperienciasPrevias((prev) => [
                    ...prev,
                    { nombreGrupo: '', empresa: '', cargoGrupo: '', tiempoMeses: '' },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 py-1 text-[11px] font-bold text-[#0A2958] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar fila</span>
              </button>
            </div>
            <div className="space-y-2">
              {experienciasPrevias.map((exp, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    placeholder="Nombre del grupo o Brigada"
                    value={exp.nombreGrupo}
                    onChange={(e) =>
                      setExperienciasPrevias((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, nombreGrupo: e.target.value } : row
                        )
                      )
                    }
                    className="sm:col-span-4 rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Empresa"
                    value={exp.empresa}
                    onChange={(e) =>
                      setExperienciasPrevias((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, empresa: e.target.value } : row))
                      )
                    }
                    className="sm:col-span-3 rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Cargo en el Grupo"
                    value={exp.cargoGrupo}
                    onChange={(e) =>
                      setExperienciasPrevias((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, cargoGrupo: e.target.value } : row
                        )
                      )
                    }
                    className="sm:col-span-3 rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs outline-none"
                  />
                  <div className="sm:col-span-2 flex items-center gap-1">
                    <input
                      type="text"
                      placeholder="Meses"
                      value={exp.tiempoMeses}
                      onChange={(e) =>
                        setExperienciasPrevias((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, tiempoMeses: e.target.value } : row
                          )
                        )
                      }
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs outline-none"
                    />
                    {experienciasPrevias.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExperienciasPrevias((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 4. Capacitaciones recibidas */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h4 className="text-xs font-black uppercase text-[#0A2958]">
                4. Capacitaciones recibidas en brigadas o temas relacionados
              </h4>
              <button
                type="button"
                onClick={() =>
                  setCapacitaciones((prev) => [
                    ...prev,
                    { nombreCurso: '', duracionHoras: '', institucion: '' },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 py-1 text-[11px] font-bold text-[#0A2958] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar curso</span>
              </button>
            </div>
            <div className="space-y-2">
              {capacitaciones.map((cap, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    placeholder="Nombre del Curso"
                    value={cap.nombreCurso}
                    onChange={(e) =>
                      setCapacitaciones((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, nombreCurso: e.target.value } : row
                        )
                      )
                    }
                    className="sm:col-span-6 rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Duración (horas)"
                    value={cap.duracionHoras}
                    onChange={(e) =>
                      setCapacitaciones((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, duracionHoras: e.target.value } : row
                        )
                      )
                    }
                    className="sm:col-span-2 rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs outline-none"
                  />
                  <div className="sm:col-span-4 flex items-center gap-1">
                    <input
                      type="text"
                      placeholder="Institución"
                      value={cap.institucion}
                      onChange={(e) =>
                        setCapacitaciones((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, institucion: e.target.value } : row
                          )
                        )
                      }
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs outline-none"
                    />
                    {capacitaciones.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setCapacitaciones((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 6. Estado de Salud */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <h4 className="text-xs font-black uppercase text-[#0A2958] border-b border-slate-200 pb-2">
              6. Estado de Salud
            </h4>
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700">
                  ¿Hay razones médicas que limiten su desempeño en la brigada?
                </span>
                <div className="flex gap-2">
                  {(['NO', 'SI'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setTieneLimitacionesMedicas(opt)}
                      className={`px-4 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                        tieneLimitacionesMedicas === opt
                          ? 'bg-[#0A2958] text-white border-[#0A2958]'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
              {tieneLimitacionesMedicas === 'SI' && (
                <textarea
                  rows={2}
                  value={razonesMedicasDetalle}
                  onChange={(e) => setRazonesMedicasDetalle(e.target.value)}
                  placeholder="Especifique cuáles razones médicas..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              )}
              <SignaturePad
                label="Firma del Candidato a Brigadista"
                value={firmaCandidato}
                onChange={setFirmaCandidato}
              />
            </div>
          </div>

          {/* 7. Concepto del Médico */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/30 p-4 shadow-2xs space-y-3">
            <h4 className="text-xs font-black uppercase text-[#0A2958] border-b border-emerald-200 pb-2 flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-emerald-700" />
              <span>Espacio para uso exclusivo del Médico — 7. Concepto del Médico</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                { id: 'SI' as const, label: 'Sí — Aceptado (Apto)', cls: 'bg-emerald-600 text-white border-emerald-600' },
                { id: 'NO' as const, label: 'No — No Aceptado', cls: 'bg-red-600 text-white border-red-600' },
                { id: 'PENDIENTE' as const, label: 'Pendiente de Valoración', cls: 'bg-amber-500 text-white border-amber-500' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAceptaCandidato(opt.id)}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                    aceptaCandidato === opt.id
                      ? opt.cls
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Justificación del concepto
              </label>
              <textarea
                rows={2}
                value={justificacionConcepto}
                onChange={(e) => setJustificacionConcepto(e.target.value)}
                placeholder="Justificación médica ocupacional..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Fecha del Concepto
                </label>
                <input
                  type="date"
                  value={fechaConcepto}
                  onChange={(e) => setFechaConcepto(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Nombre del Médico
                </label>
                <input
                  type="text"
                  value={nombreMedico}
                  onChange={(e) => setNombreMedico(e.target.value)}
                  placeholder="Dr(a)..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Registro Médico
                </label>
                <input
                  type="text"
                  value={registroMedico}
                  onChange={(e) => setRegistroMedico(e.target.value)}
                  placeholder="N° Registro"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white outline-none"
                />
              </div>
            </div>

            <SignaturePad
              label="Firma del Médico"
              value={firmaMedico}
              onChange={setFirmaMedico}
            />
          </div>
        </form>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => handleSave(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#0A2958] text-[#0A2958] hover:bg-blue-50 text-xs font-bold cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Guardar</span>
          </button>
          <button
            type="button"
            onClick={() => handleSave(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E60000] hover:bg-red-700 text-white text-xs font-bold shadow-sm cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>Guardar y Ver PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
};
