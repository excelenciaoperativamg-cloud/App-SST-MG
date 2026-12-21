import React, { useState, useEffect, useMemo, useRef } from 'react';
import { formatSedeShort } from '../../../config/constants';
import {
  X,
  Search,
  UserCheck,
  ShieldAlert,
  FileText,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import {
  BrigadaInscripcion,
  BrigadaRol,
  BRIGADA_ROLES,
  GRUPOS_SANGUINEOS,
  ESTADOS_CIVILES,
  NIVELES_ESTUDIO,
} from '../../../types/brigada';
import { PersonnelWorker } from '../../../types';
import { useAuth } from '../../../context/AuthContext';
import { useSST } from '../../../context/SSTContext';
import { storageService } from '../../../services/storageService';
import { SignaturePad } from '../../common/SignaturePad';

interface BrigadaInscripcionModalProps {
  isOpen: boolean;
  onClose: () => void;
  recordToEdit?: BrigadaInscripcion | null;
  prefillWorker?: PersonnelWorker | null;
  onSaved: (saved: BrigadaInscripcion, showPdfAfterSave: boolean) => void;
}

const COMPROMISOS_BRIGADA = [
  'MI PARTICIPACION en la Brigada de Emergencias es VOLUNTARIA.',
  'Esta participación no constituye un trabajo adicional, o suplementario al que me ha asignado la empresa.',
  'La empresa no está obligada al pago de remuneración alguna por mi participación en la Brigada.',
  'Me comprometo a cumplir con las normas que regulan el funcionamiento de la Brigada.',
  'Cuando termine mi participación en la brigada de emergencia, me comprometo a devolver los elementos entregados como parte del equipo de un brigadista.',
];

export const BrigadaInscripcionModal: React.FC<BrigadaInscripcionModalProps> = ({
  isOpen,
  onClose,
  recordToEdit,
  prefillWorker,
  onSaved,
}) => {
  const { user, activeSiteId } = useAuth();
  const { workers, sedes, epsList, arlList } = useSST();
  const formRef = useRef<HTMLFormElement>(null);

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

  const defaultSede =
    recordToEdit?.sedeId || scopedSiteId || availableSedes[0]?.id || 'MG-MG';

  const [workerSearch, setWorkerSearch] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [sedeId, setSedeId] = useState(defaultSede);
  const [rolBrigada, setRolBrigada] = useState<BrigadaRol>('Brigadista Integral');
  const [nombreApellidos, setNombreApellidos] = useState('');
  const [sexo, setSexo] = useState<'F' | 'M'>('M');
  const [lugarNacimiento, setLugarNacimiento] = useState('');
  const [fechaNacimiento, setFechaNacimiento] = useState('');
  const [edad, setEdad] = useState('');
  const [cedula, setCedula] = useState('');
  const [cedulaDe, setCedulaDe] = useState('');
  const [grupoSanguineoRH, setGrupoSanguineoRH] = useState('O+');
  const [estatura, setEstatura] = useState('');
  const [peso, setPeso] = useState('');
  const [eps, setEps] = useState('');
  const [arl, setArl] = useState('ARL SURA');
  const [limitacionesFisicas, setLimitacionesFisicas] = useState<'NO' | 'SI'>('NO');
  const [limitacionesCual, setLimitacionesCual] = useState('');
  const [estadoCivil, setEstadoCivil] = useState('Soltero(a)');
  const [numeroHijos, setNumeroHijos] = useState('0');
  const [usaAnteojos, setUsaAnteojos] = useState<'NO' | 'SI'>('NO');
  const [direccionResidencia, setDireccionResidencia] = useState('');
  const [barrio, setBarrio] = useState('');
  const [telefono, setTelefono] = useState('');
  const [celular, setCelular] = useState('');
  const [email, setEmail] = useState('');
  const [nivelEstudios, setNivelEstudios] = useState('Bachiller');
  const [fechaIngresoBrigada, setFechaIngresoBrigada] = useState(
    new Date().toISOString().split('T')[0]
  );

  const [aceptaCompromiso, setAceptaCompromiso] = useState(true);
  const [firmaSolicitante, setFirmaSolicitante] = useState('');
  const [numeroCelularFirma, setNumeroCelularFirma] = useState('');
  const [voboAnalistaSSTNombre, setVoboAnalistaSSTNombre] = useState(
    user?.displayName || ''
  );
  const [voboAnalistaSSTFirma, setVoboAnalistaSSTFirma] = useState('');
  const [estado, setEstado] = useState<'ACTIVO' | 'RETIRADO'>('ACTIVO');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const applyWorkerData = (w: PersonnelWorker) => {
    setCedula(w.cedula);
    setNombreApellidos(w.nombre);
    setSexo(w.genero === 'F' ? 'F' : 'M');
    if (w.fechaNacimiento) setFechaNacimiento(w.fechaNacimiento);
    if (w.edad && w.edad > 0) setEdad(String(w.edad));
    if (w.sedeId && !scopedSiteId) setSedeId(w.sedeId);
    if (w.eps) setEps(w.eps);
    if (w.arl) setArl(w.arl);
    setWorkerSearch(`${w.cedula} — ${w.nombre}`);
    setShowSuggestions(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (recordToEdit) {
      setSedeId(recordToEdit.sedeId);
      setRolBrigada(recordToEdit.rolBrigada || 'Brigadista Integral');
      setNombreApellidos(recordToEdit.nombreApellidos);
      setSexo(recordToEdit.sexo);
      setLugarNacimiento(recordToEdit.lugarNacimiento);
      setFechaNacimiento(recordToEdit.fechaNacimiento);
      setEdad(recordToEdit.edad);
      setCedula(recordToEdit.cedula);
      setCedulaDe(recordToEdit.cedulaDe);
      setGrupoSanguineoRH(recordToEdit.grupoSanguineoRH);
      setEstatura(recordToEdit.estatura);
      setPeso(recordToEdit.peso);
      setEps(recordToEdit.eps);
      setArl(recordToEdit.arl);
      setLimitacionesFisicas(recordToEdit.limitacionesFisicas);
      setLimitacionesCual(recordToEdit.limitacionesCual);
      setEstadoCivil(recordToEdit.estadoCivil);
      setNumeroHijos(recordToEdit.numeroHijos);
      setUsaAnteojos(recordToEdit.usaAnteojos);
      setDireccionResidencia(recordToEdit.direccionResidencia);
      setBarrio(recordToEdit.barrio);
      setTelefono(recordToEdit.telefono);
      setCelular(recordToEdit.celular);
      setEmail(recordToEdit.email);
      setNivelEstudios(recordToEdit.nivelEstudios);
      setFechaIngresoBrigada(recordToEdit.fechaIngresoBrigada);
      setAceptaCompromiso(recordToEdit.aceptaCompromisoVoluntario);
      setFirmaSolicitante(recordToEdit.firmaSolicitante);
      setNumeroCelularFirma(recordToEdit.numeroCelularFirma);
      setVoboAnalistaSSTNombre(recordToEdit.voboAnalistaSSTNombre);
      setVoboAnalistaSSTFirma(recordToEdit.voboAnalistaSSTFirma);
      setEstado(recordToEdit.estado);
      setWorkerSearch(`${recordToEdit.cedula} — ${recordToEdit.nombreApellidos}`);
    } else {
      const today = new Date().toISOString().split('T')[0];
      setSedeId(scopedSiteId || availableSedes[0]?.id || 'MG-MG');
      setRolBrigada('Brigadista Integral');
      setNombreApellidos('');
      setSexo('M');
      setLugarNacimiento('');
      setFechaNacimiento('');
      setEdad('');
      setCedula('');
      setCedulaDe('');
      setGrupoSanguineoRH('O+');
      setEstatura('');
      setPeso('');
      setEps(epsList[0]?.nombre || 'SURA EPS');
      setArl(arlList[0]?.nombre || 'ARL SURA');
      setLimitacionesFisicas('NO');
      setLimitacionesCual('');
      setEstadoCivil('Soltero(a)');
      setNumeroHijos('0');
      setUsaAnteojos('NO');
      setDireccionResidencia('');
      setBarrio('');
      setTelefono('');
      setCelular('');
      setEmail('');
      setNivelEstudios('Bachiller');
      setFechaIngresoBrigada(today);
      setAceptaCompromiso(true);
      setFirmaSolicitante('');
      setNumeroCelularFirma('');
      setVoboAnalistaSSTNombre(user?.displayName || '');
      setVoboAnalistaSSTFirma('');
      setEstado('ACTIVO');
      setWorkerSearch('');
      if (prefillWorker) {
        applyWorkerData(prefillWorker);
      }
    }
  }, [isOpen, recordToEdit, prefillWorker, scopedSiteId]);

  // Calcular edad automática cuando cambia fecha de nacimiento
  useEffect(() => {
    if (!fechaNacimiento || !/^\d{4}-\d{2}-\d{2}$/.test(fechaNacimiento)) return;
    const [y, m, d] = fechaNacimiento.split('-').map(Number);
    const today = new Date();
    let calc = today.getFullYear() - y;
    if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) {
      calc--;
    }
    if (calc > 14 && calc < 100) {
      setEdad(String(calc));
    }
  }, [fechaNacimiento]);

  const filteredWorkers = useMemo(() => {
    const q = workerSearch.trim().toLowerCase();
    if (!q) return availableWorkers.slice(0, 12);
    return availableWorkers
      .filter(
        (w) =>
          w.nombre.toLowerCase().includes(q) || String(w.cedula).toLowerCase().includes(q)
      )
      .slice(0, 15);
  }, [availableWorkers, workerSearch]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombreApellidos.trim() || !cedula.trim()) {
      setErrorMsg('Debe ingresar el nombre completo y número de cédula del brigadista.');
      formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!aceptaCompromiso) {
      setErrorMsg('El solicitante debe aceptar la constancia de participación voluntaria.');
      formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (limitacionesFisicas === 'SI' && !limitacionesCual.trim()) {
      setErrorMsg('Por favor especifique cuál es la limitación física del solicitante.');
      formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const existingList = storageService.getBrigadaInscripciones();
    const nextNum = existingList.length + 1;
    const year = new Date().getFullYear();
    const numeroActa =
      recordToEdit?.numeroActa || `BRG-INS-${year}-${String(nextNum).padStart(3, '0')}`;

    const item: BrigadaInscripcion = {
      id: recordToEdit?.id || `brg-ins-${Date.now()}`,
      numeroActa,
      sedeId,
      rolBrigada,
      nombreApellidos: nombreApellidos.trim().toUpperCase(),
      sexo,
      lugarNacimiento: lugarNacimiento.trim(),
      fechaNacimiento,
      edad: edad.trim(),
      cedula: cedula.trim(),
      cedulaDe: cedulaDe.trim(),
      grupoSanguineoRH,
      estatura: estatura.trim(),
      peso: peso.trim(),
      eps: eps.trim(),
      arl: arl.trim(),
      limitacionesFisicas,
      limitacionesCual: limitacionesFisicas === 'SI' ? limitacionesCual.trim() : '',
      estadoCivil,
      numeroHijos: numeroHijos.trim() || '0',
      usaAnteojos,
      direccionResidencia: direccionResidencia.trim(),
      barrio: barrio.trim(),
      telefono: telefono.trim(),
      celular: celular.trim(),
      email: email.trim(),
      nivelEstudios,
      fechaIngresoBrigada,
      aceptaCompromisoVoluntario: aceptaCompromiso,
      firmaSolicitante,
      numeroCelularFirma: (numeroCelularFirma || celular).trim(),
      voboAnalistaSSTNombre: voboAnalistaSSTNombre.trim(),
      voboAnalistaSSTFirma,
      estado,
      createdAt: recordToEdit?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: recordToEdit?.createdBy || user?.email || 'sst@mgconsultores.com',
    };

    const saved = storageService.saveBrigadaInscripcion(item, {
      email: user?.email || 'sst@mgconsultores.com',
      name: user?.displayName || 'Analista SST',
    });
    onSaved(saved, true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="w-full max-w-4xl max-h-[94vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-[#0A2958] text-white px-5 py-3.5 flex items-center justify-between gap-3 border-b-4 border-[#E60000]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5 text-orange-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black tracking-tight truncate">
                FORMATO DE INSCRIPCIÓN BRIGADAS DE EMERGENCIA
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                Datos Personales del Brigadista — Al guardar se mostrará el PDF oficial
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-slate-50/40"
        >
          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 flex items-center gap-2.5 text-xs font-semibold text-red-800">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Intro banner */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-slate-700 leading-relaxed">
            <strong className="text-[#0A2958]">Brigada de Emergencias:</strong> grupo de
            personas voluntarias, motivadas debidamente organizadas, capacitadas, entrenadas y
            dotadas para: prevenir, controlar y reaccionar en situaciones peligrosas con el
            objetivo de reducir pérdidas humanas y/o materiales.
          </div>

          {/* Buscador rápido en Maestro de Personal */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="text-xs font-bold text-[#0A2958] flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-[#EA580C]" />
                <span>Autocompletar desde Maestro de Personal</span>
              </label>
              <span className="text-[11px] text-slate-500">
                Busque por cédula o nombre para traer datos laborales, EPS y ARL
              </span>
            </div>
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
                placeholder="Escriba cédula o nombre del trabajador..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:border-[#0A2958] focus:ring-2 focus:ring-blue-100 outline-none"
              />
              {showSuggestions && filteredWorkers.length > 0 && (
                <div className="absolute z-30 mt-1 w-full max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl divide-y divide-slate-100">
                  {filteredWorkers.map((w) => (
                    <button
                      key={w.cedula}
                      type="button"
                      onClick={() => applyWorkerData(w)}
                      className="w-full px-3.5 py-2 text-left hover:bg-blue-50 flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <div>
                        <div className="font-bold text-[#0A2958]">{w.nombre}</div>
                        <div className="text-[11px] text-slate-500">
                          C.C. {w.cedula} · {w.puesto}
                        </div>
                      </div>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                        {w.sedeId}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Datos Personales Brigadista */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-4">
            <div className="border-b border-slate-200 pb-2 flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-black uppercase tracking-wide text-[#0A2958]">
                DATOS PERSONALES BRIGADISTA
              </h4>
              <div className="flex items-center gap-2">
                <select
                  value={sedeId}
                  disabled={!isAdmin && Boolean(scopedSiteId)}
                  onChange={(e) => setSedeId(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold text-[#0A2958] bg-slate-50"
                >
                  {availableSedes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {formatSedeShort(s.codigo)}
                    </option>
                  ))}
                </select>
                <select
                  value={rolBrigada}
                  onChange={(e) => setRolBrigada(e.target.value as BrigadaRol)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white"
                >
                  {BRIGADA_ROLES.map((rol) => (
                    <option key={rol} value={rol}>
                      {rol}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
              <div className="sm:col-span-8">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  NOMBRE Y APELLIDOS <span className="text-[#E60000]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={nombreApellidos}
                  onChange={(e) => setNombreApellidos(e.target.value)}
                  placeholder="Nombre completo del solicitante"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  SEXO
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['F', 'M'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setSexo(g)}
                      className={`py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        sexo === g
                          ? 'bg-[#0A2958] text-white border-[#0A2958]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {g === 'F' ? 'F (Femenino)' : 'M (Masculino)'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-5">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  LUGAR DE NACIMIENTO
                </label>
                <input
                  type="text"
                  value={lugarNacimiento}
                  onChange={(e) => setLugarNacimiento(e.target.value)}
                  placeholder="Municipio / Departamento"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  FECHA DE NACIMIENTO
                </label>
                <input
                  type="date"
                  value={fechaNacimiento}
                  onChange={(e) => setFechaNacimiento(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  EDAD
                </label>
                <input
                  type="number"
                  min={18}
                  max={85}
                  value={edad}
                  onChange={(e) => setEdad(e.target.value)}
                  placeholder="Años"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  CEDULA N° <span className="text-[#E60000]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={cedula}
                  onChange={(e) => setCedula(e.target.value)}
                  placeholder="Número de documento"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
                />
              </div>

              <div className="sm:col-span-5">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  DE (Lugar de expedición)
                </label>
                <input
                  type="text"
                  value={cedulaDe}
                  onChange={(e) => setCedulaDe(e.target.value)}
                  placeholder="Ciudad de expedición"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  GRUPO SANGUÍNEO Y RH
                </label>
                <select
                  value={grupoSanguineoRH}
                  onChange={(e) => setGrupoSanguineoRH(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white focus:border-[#0A2958] outline-none"
                >
                  {GRUPOS_SANGUINEOS.map((gs) => (
                    <option key={gs} value={gs}>
                      {gs}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  ESTATURA (mts)
                </label>
                <input
                  type="text"
                  value={estatura}
                  onChange={(e) => setEstatura(e.target.value)}
                  placeholder="Ej. 1.72 m"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  PESO (Kg)
                </label>
                <input
                  type="text"
                  value={peso}
                  onChange={(e) => setPeso(e.target.value)}
                  placeholder="Ej. 70 kg"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  EMPRESA PROMOTORA DE SALUD (EPS)
                </label>
                <input
                  type="text"
                  list="brigada-eps-list"
                  value={eps}
                  onChange={(e) => setEps(e.target.value)}
                  placeholder="Seleccione o escriba EPS"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
                />
                <datalist id="brigada-eps-list">
                  {epsList.map((item) => (
                    <option key={item.id} value={item.nombre} />
                  ))}
                </datalist>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  ARL
                </label>
                <input
                  type="text"
                  list="brigada-arl-list"
                  value={arl}
                  onChange={(e) => setArl(e.target.value)}
                  placeholder="Seleccione o escriba ARL"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
                />
                <datalist id="brigada-arl-list">
                  {arlList.map((item) => (
                    <option key={item.id} value={item.nombre} />
                  ))}
                </datalist>
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  LIMITACIONES FISICAS
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['NO', 'SI'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setLimitacionesFisicas(opt)}
                      className={`py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        limitacionesFisicas === opt
                          ? 'bg-[#0A2958] text-white border-[#0A2958]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-8">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  CÚAL? {limitacionesFisicas === 'SI' && <span className="text-[#E60000]">*</span>}
                </label>
                <input
                  type="text"
                  disabled={limitacionesFisicas === 'NO'}
                  value={limitacionesFisicas === 'SI' ? limitacionesCual : ''}
                  onChange={(e) => setLimitacionesCual(e.target.value)}
                  placeholder={
                    limitacionesFisicas === 'SI'
                      ? 'Especifique la limitación física'
                      : 'Ninguna (seleccionó NO)'
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-100 focus:border-[#0A2958] outline-none"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  ESTADO CIVIL
                </label>
                <select
                  value={estadoCivil}
                  onChange={(e) => setEstadoCivil(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white focus:border-[#0A2958] outline-none"
                >
                  {ESTADOS_CIVILES.map((ec) => (
                    <option key={ec} value={ec}>
                      {ec}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  N° DE HIJOS
                </label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={numeroHijos}
                  onChange={(e) => setNumeroHijos(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  USA ANTEOJOS?
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['NO', 'SI'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setUsaAnteojos(opt)}
                      className={`py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        usaAnteojos === opt
                          ? 'bg-[#0A2958] text-white border-[#0A2958]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-6">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  DIRECCIÓN DE LA RESIDENCIA
                </label>
                <input
                  type="text"
                  value={direccionResidencia}
                  onChange={(e) => setDireccionResidencia(e.target.value)}
                  placeholder="Dirección completa"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  BARRIO
                </label>
                <input
                  type="text"
                  value={barrio}
                  onChange={(e) => setBarrio(e.target.value)}
                  placeholder="Barrio / Vereda"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  TELÉFONO
                </label>
                <input
                  type="text"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  placeholder="Fijo o alterno"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  N° CELULAR
                </label>
                <input
                  type="tel"
                  value={celular}
                  onChange={(e) => {
                    setCelular(e.target.value);
                    if (!numeroCelularFirma) setNumeroCelularFirma(e.target.value);
                  }}
                  placeholder="300 000 0000"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  E-MAIL
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="correo@ejemplo.com"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  NIVEL DE ESTUDIOS
                </label>
                <select
                  value={nivelEstudios}
                  onChange={(e) => setNivelEstudios(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white focus:border-[#0A2958] outline-none"
                >
                  {NIVELES_ESTUDIO.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  INGRESO BRIGADA
                </label>
                <input
                  type="date"
                  value={fechaIngresoBrigada}
                  onChange={(e) => setFechaIngresoBrigada(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs focus:border-[#0A2958] outline-none"
                />
              </div>
            </div>
          </div>

          {/* Compromiso Voluntario */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-2.5">
            <h4 className="text-xs font-black text-[#0A2958]">
              En caso de ser aceptado en la BRIGADA DE EMERGENCIA el suscrito hace constar:
            </h4>
            <ul className="space-y-1 text-xs text-slate-700 list-disc pl-5">
              {COMPROMISOS_BRIGADA.map((text, idx) => (
                <li key={idx}>{text}</li>
              ))}
            </ul>
            <label className="flex items-center gap-2 pt-2 text-xs font-bold text-[#0A2958] cursor-pointer">
              <input
                type="checkbox"
                checked={aceptaCompromiso}
                onChange={(e) => setAceptaCompromiso(e.target.checked)}
                className="w-4 h-4 rounded accent-[#0A2958]"
              />
              <span>Confirmo aceptación voluntaria de los términos de inscripción.</span>
            </label>
          </div>

          {/* Firmas */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-3">
                <SignaturePad
                  label="FIRMA DEL SOLICITANTE"
                  value={firmaSolicitante}
                  onChange={setFirmaSolicitante}
                />
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    NUMERO CELULAR (Confirmación)
                  </label>
                  <input
                    type="tel"
                    value={numeroCelularFirma}
                    onChange={(e) => setNumeroCelularFirma(e.target.value)}
                    placeholder={celular || 'Número celular del solicitante'}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <SignaturePad
                  label="VoBo ANALISTA SST"
                  value={voboAnalistaSSTFirma}
                  onChange={setVoboAnalistaSSTFirma}
                />
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Nombre Analista SST (VoBo)
                  </label>
                  <input
                    type="text"
                    value={voboAnalistaSSTNombre}
                    onChange={(e) => setVoboAnalistaSSTNombre(e.target.value)}
                    placeholder="Nombre completo del Analista SST"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
                  />
                </div>
              </div>
            </div>
          </div>
        </form>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Al guardar se generará automáticamente el PDF oficial del formato.</span>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => formRef.current?.requestSubmit()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E60000] hover:bg-red-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>{recordToEdit ? 'Actualizar y Ver PDF' : 'Guardar y Ver PDF'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
