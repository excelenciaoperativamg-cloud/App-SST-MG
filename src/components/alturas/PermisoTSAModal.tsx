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
  Info,
} from 'lucide-react';
import {
  ATSPasoTSA,
  EMPTY_ELEMENTOS_EPP,
  EstadoElementoEPP,
  EstadoPermisoTSA,
  ElementosEPPVerificacion,
  PERMISO_TSA_ELEMENTOS_ESTADO,
  PERMISO_TSA_EPCC_ITEMS,
  PERMISO_TSA_INSTRUCCIONES,
  PERMISO_TSA_PELIGROS_ITEMS,
  PERMISO_TSA_SISTEMAS_ACCESO_ITEMS,
  PERMISO_TSA_VERIFICACIONES,
  PermisoTSARecord,
  RescateTSA,
  RespuestaTSA,
  SistemaAccesoCheckItem,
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

const buildEmptyCheckMap = (
  defs: { id: string }[]
): Record<string, { respuesta: RespuestaTSA; observaciones: string }> => {
  const map: Record<string, { respuesta: RespuestaTSA; observaciones: string }> = {};
  defs.forEach((it) => {
    map[it.id] = { respuesta: '', observaciones: '' };
  });
  return map;
};

const buildEmptySistemasAcceso = (): Record<string, SistemaAccesoCheckItem> => {
  const map: Record<string, SistemaAccesoCheckItem> = {};
  PERMISO_TSA_SISTEMAS_ACCESO_ITEMS.forEach((it) => {
    map[it.id] = { id: it.id, utilizara: '', cumple: '', observaciones: '', cual: '' };
  });
  return map;
};

const buildEmptyRescate = (): RescateTSA => ({
  elementosRescate: '',
  elementosRescateNombres: '',
  botiquinTipoB: '',
  botiquinNombres: '',
  personalRescate: '',
  personalRescateNombres: '',
});

const buildEmptyWorker = (partial?: Partial<TrabajadorAutorizadoTSA>): TrabajadorAutorizadoTSA => ({
  id: partial?.id || `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  nombre: partial?.nombre || '',
  cedula: partial?.cedula || '',
  cargo: partial?.cargo || '',
  arl: partial?.arl || '',
  saludOptima: partial?.saludOptima || '',
  aptoMedico: partial?.aptoMedico || '',
  afiliadoSS: partial?.afiliadoSS || '',
  certificadoVigente: partial?.certificadoVigente || '',
  vigenciaCursoAlturas: partial?.vigenciaCursoAlturas || '',
  elementos: { ...EMPTY_ELEMENTOS_EPP, ...(partial?.elementos || {}) },
  firma: partial?.firma || '',
});

const buildConsecutive = () => {
  const existing = storageService.getAlturasPermisosTSA();
  const nextNum = existing.length + 1;
  const year = new Date().getFullYear();
  return `TSA-${year}-${String(nextNum).padStart(4, '0')}`;
};

const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#008C56] focus:outline-none focus:ring-2 focus:ring-emerald-100 transition-colors';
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

  // 1. Encabezado y vigencia
  const [consecutivo, setConsecutivo] = useState('');
  const [versionDocumento, setVersionDocumento] = useState('Versión 1');
  const [fechaDocumento, setFechaDocumento] = useState('dic-26');
  const [sedeId, setSedeId] = useState('');
  const [area, setArea] = useState('');
  const [lugarExacto, setLugarExacto] = useState('');
  const [fechaTrabajo, setFechaTrabajo] = useState(todayISO());
  const [fechaFin, setFechaFin] = useState(todayISO());
  const [horaInicio, setHoraInicio] = useState('07:00');
  const [horaFin, setHoraFin] = useState('17:00');
  const [alturaAproximada, setAlturaAproximada] = useState('');
  const [descripcionTarea, setDescripcionTarea] = useState('');
  const [docsSeguridadSocialId, setDocsSeguridadSocialId] = useState<'SI' | 'NO' | ''>('');
  const [tipoTrabajoRutinario, setTipoTrabajoRutinario] = useState<
    'RUTINARIO' | 'NO RUTINARIO' | ''
  >('');
  const [tipoPersonal, setTipoPersonal] = useState<'PROPIO' | 'CONTRATISTA' | ''>('');
  const [adminPPPCCEmpresa, setAdminPPPCCEmpresa] = useState('');
  const [coordinadorTSA, setCoordinadorTSA] = useState('');
  const [adminPPPCCContratista, setAdminPPPCCContratista] = useState('');
  const [coordinadorTSAContratista, setCoordinadorTSAContratista] = useState('');

  // 3. Equipos de protección contra caídas (7 ítems)
  const [epccChecks, setEpccChecks] = useState(() =>
    buildEmptyCheckMap(PERMISO_TSA_EPCC_ITEMS)
  );

  // 4. Sistemas de acceso (4 filas)
  const [sistemasAccesoChecks, setSistemasAccesoChecks] = useState(
    buildEmptySistemasAcceso
  );

  // 5. Trabajadores y Ayudantes de seguridad
  const [trabajadores, setTrabajadores] = useState<TrabajadorAutorizadoTSA[]>([]);
  const [ayudantesSeguridad, setAyudantesSeguridad] = useState<TrabajadorAutorizadoTSA[]>([]);
  const [workerSearch, setWorkerSearch] = useState('');
  const [ayudanteSearch, setAyudanteSearch] = useState('');

  // 6. ATS y Herramientas
  const [atsPasos, setAtsPasos] = useState<ATSPasoTSA[]>([
    { id: 'ats-1', paso: '', peligros: '', controles: '' },
  ]);
  const [herramientasTrabajo, setHerramientasTrabajo] = useState('');

  // 7. Verificación de condiciones (16 ítems)
  const [numLineasVida, setNumLineasVida] = useState('');
  const [verificaciones, setVerificaciones] = useState(() =>
    buildEmptyCheckMap(PERMISO_TSA_VERIFICACIONES)
  );

  // 8. Riesgos asociados
  const [peligrosSeleccionados, setPeligrosSeleccionados] = useState<string[]>([]);
  const [otroRiesgoTexto, setOtroRiesgoTexto] = useState('');

  // 9. Emergencia y rescate
  const [emergenciaJefe, setEmergenciaJefe] = useState('');
  const [emergenciaJefeTel, setEmergenciaJefeTel] = useState('');
  const [emergenciaBrigadista, setEmergenciaBrigadista] = useState('');
  const [emergenciaBrigadistaTel, setEmergenciaBrigadistaTel] = useState('');
  const [emergenciaOtro, setEmergenciaOtro] = useState('');
  const [rescate, setRescate] = useState<RescateTSA>(buildEmptyRescate);

  // 10. Observaciones adicionales
  const [observacionesAdicionales, setObservacionesAdicionales] = useState('');

  // 11. Personas habilitadas (4 firmas oficiales)
  const [jefeAreaAutoriza, setJefeAreaAutoriza] = useState('');
  const [firmaJefeArea, setFirmaJefeArea] = useState('');
  const [ayudanteSeguridad, setAyudanteSeguridad] = useState('');
  const [firmaAyudanteSeguridad, setFirmaAyudanteSeguridad] = useState('');
  const [responsableEmision, setResponsableEmision] = useState('');
  const [firmaCoordinador, setFirmaCoordinador] = useState('');
  const [firmaEmision, setFirmaEmision] = useState('');
  const [firmaCoordinadorContratista, setFirmaCoordinadorContratista] = useState('');

  // 12. Cierre y suspensión
  const [estado, setEstado] = useState<EstadoPermisoTSA>('VIGENTE');
  const [nombreCierre, setNombreCierre] = useState('');
  const [firmaCierre, setFirmaCierre] = useState('');
  const [fechaSuspension, setFechaSuspension] = useState('');
  const [horaCierre, setHoraCierre] = useState('');
  const [autoridadSuspension, setAutoridadSuspension] = useState('');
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
    setAyudanteSearch('');
    setAllResponsables(storageService.getEmergencyResponsablesBySede('TODAS'));

    if (recordToEdit) {
      setConsecutivo(recordToEdit.consecutivo || '');
      setVersionDocumento(recordToEdit.versionDocumento || 'Versión 1');
      setFechaDocumento(recordToEdit.fechaDocumento || 'dic-26');
      setSedeId(recordToEdit.sedeId || '');
      setArea(recordToEdit.area || '');
      setLugarExacto(recordToEdit.lugarExacto || '');
      setFechaTrabajo(recordToEdit.fechaTrabajo || todayISO());
      setFechaFin(recordToEdit.fechaFin || recordToEdit.fechaTrabajo || todayISO());
      setHoraInicio(recordToEdit.horaInicio || '07:00');
      setHoraFin(recordToEdit.horaFin || '17:00');
      setAlturaAproximada(recordToEdit.alturaAproximada || '');
      setDescripcionTarea(recordToEdit.descripcionTarea || '');
      setDocsSeguridadSocialId(recordToEdit.docsSeguridadSocialId || '');
      setTipoTrabajoRutinario(recordToEdit.tipoTrabajoRutinario || '');
      setTipoPersonal(recordToEdit.tipoPersonal || '');
      setAdminPPPCCEmpresa(recordToEdit.adminPPPCCEmpresa || '');
      setCoordinadorTSA(recordToEdit.coordinadorTSA || '');
      setAdminPPPCCContratista(recordToEdit.adminPPPCCContratista || '');
      setCoordinadorTSAContratista(recordToEdit.coordinadorTSAContratista || '');

      const mergedEpcc = buildEmptyCheckMap(PERMISO_TSA_EPCC_ITEMS);
      Object.entries(recordToEdit.epccChecks || {}).forEach(([k, v]) => {
        if (mergedEpcc[k]) mergedEpcc[k] = { ...v };
      });
      setEpccChecks(mergedEpcc);

      const mergedSA = buildEmptySistemasAcceso();
      Object.entries(recordToEdit.sistemasAccesoChecks || {}).forEach(([k, v]) => {
        if (mergedSA[k]) mergedSA[k] = { ...mergedSA[k], ...v };
      });
      setSistemasAccesoChecks(mergedSA);

      setTrabajadores((recordToEdit.trabajadores || []).map((t) => buildEmptyWorker(t)));
      setAyudantesSeguridad(
        (recordToEdit.ayudantesSeguridad || []).map((t) => buildEmptyWorker(t))
      );

      setAtsPasos(
        recordToEdit.atsPasos && recordToEdit.atsPasos.length > 0
          ? recordToEdit.atsPasos
          : [{ id: 'ats-1', paso: '', peligros: '', controles: '' }]
      );
      setHerramientasTrabajo(recordToEdit.herramientasTrabajo || '');
      setNumLineasVida(recordToEdit.numLineasVida || '');

      const mergedVer = buildEmptyCheckMap(PERMISO_TSA_VERIFICACIONES);
      Object.entries(recordToEdit.verificaciones || {}).forEach(([k, v]) => {
        if (mergedVer[k]) mergedVer[k] = { ...v };
      });
      setVerificaciones(mergedVer);

      setPeligrosSeleccionados(recordToEdit.peligrosSeleccionados || []);
      setOtroRiesgoTexto(recordToEdit.otroRiesgoTexto || '');

      setEmergenciaJefe(recordToEdit.emergenciaJefe || '');
      setEmergenciaJefeTel(recordToEdit.emergenciaJefeTel || '');
      setEmergenciaBrigadista(recordToEdit.emergenciaBrigadista || '');
      setEmergenciaBrigadistaTel(recordToEdit.emergenciaBrigadistaTel || '');
      setEmergenciaOtro(recordToEdit.emergenciaOtro || '');
      setRescate({ ...buildEmptyRescate(), ...(recordToEdit.rescate || {}) });

      setObservacionesAdicionales(
        recordToEdit.observacionesAdicionales || recordToEdit.controlesAdicionales || ''
      );

      setJefeAreaAutoriza(recordToEdit.jefeAreaAutoriza || '');
      setFirmaJefeArea(recordToEdit.firmaJefeArea || '');
      setAyudanteSeguridad(recordToEdit.ayudanteSeguridad || '');
      setFirmaAyudanteSeguridad(recordToEdit.firmaAyudanteSeguridad || '');
      setResponsableEmision(recordToEdit.responsableEmision || recordToEdit.coordinadorTSA || '');
      setFirmaCoordinador(recordToEdit.firmaCoordinador || '');
      setFirmaEmision(recordToEdit.firmaEmision || '');
      setFirmaCoordinadorContratista(recordToEdit.firmaCoordinadorContratista || '');

      setEstado(recordToEdit.estado || 'VIGENTE');
      setNombreCierre(recordToEdit.nombreCierre || '');
      setFirmaCierre(recordToEdit.firmaCierre || '');
      setFechaSuspension(recordToEdit.fechaSuspension || '');
      setHoraCierre(recordToEdit.horaCierre || '');
      setAutoridadSuspension(recordToEdit.autoridadSuspension || '');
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
      setFechaFin(todayISO());
      setHoraInicio('07:00');
      setHoraFin('17:00');
      setAlturaAproximada('');
      setDescripcionTarea('');
      setDocsSeguridadSocialId('');
      setTipoTrabajoRutinario('');
      setTipoPersonal('');
      setAdminPPPCCEmpresa('');
      setCoordinadorTSA('');
      setAdminPPPCCContratista('');
      setCoordinadorTSAContratista('');
      setEpccChecks(buildEmptyCheckMap(PERMISO_TSA_EPCC_ITEMS));
      setSistemasAccesoChecks(buildEmptySistemasAcceso());
      setTrabajadores([]);
      setAyudantesSeguridad([]);
      setAtsPasos([{ id: `ats-${Date.now()}`, paso: '', peligros: '', controles: '' }]);
      setHerramientasTrabajo('');
      setNumLineasVida('');
      setVerificaciones(buildEmptyCheckMap(PERMISO_TSA_VERIFICACIONES));
      setPeligrosSeleccionados([]);
      setOtroRiesgoTexto('');
      setEmergenciaJefe('');
      setEmergenciaJefeTel('');
      setEmergenciaBrigadista('');
      setEmergenciaBrigadistaTel('');
      setEmergenciaOtro('');
      setRescate(buildEmptyRescate());
      setObservacionesAdicionales('');
      setJefeAreaAutoriza('');
      setFirmaJefeArea('');
      setAyudanteSeguridad('');
      setFirmaAyudanteSeguridad('');
      setResponsableEmision('');
      setFirmaCoordinador('');
      setFirmaEmision('');
      setFirmaCoordinadorContratista('');
      setEstado('VIGENTE');
      setNombreCierre('');
      setFirmaCierre('');
      setFechaSuspension('');
      setHoraCierre('');
      setAutoridadSuspension('');
      setObservacionesCierre('');
    }
  }, [isOpen, recordToEdit, defaultSedeId, user]);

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

  const matchWorkers = (queryStr: string) => {
    const q = queryStr.trim().toLowerCase();
    if (!q) return [];
    return workers
      .filter(
        (w) =>
          w.estado === 'ACTIVO' &&
          (w.nombre.toLowerCase().includes(q) || w.cedula.toLowerCase().includes(q))
      )
      .slice(0, 6);
  };

  const workerMatches = useMemo(() => matchWorkers(workerSearch), [workers, workerSearch]);
  const ayudanteMatches = useMemo(() => matchWorkers(ayudanteSearch), [workers, ayudanteSearch]);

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
            ? `Seleccionar (${storageService.resolveEmergencySedeCode(sedeId).replace('MG-', 'Sede ')})...`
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

  const renderChecklistSection = (
    defs: { id: string; grupo?: string; label: string }[],
    stateMap: Record<string, { respuesta: RespuestaTSA; observaciones: string }>,
    setStateMap: React.Dispatch<
      React.SetStateAction<Record<string, { respuesta: RespuestaTSA; observaciones: string }>>
    >
  ) => (
    <div className="divide-y divide-slate-100">
      {defs.map((it, idx) => {
        const prev = idx > 0 ? defs[idx - 1] : null;
        const showGrupo = Boolean(it.grupo && it.grupo !== prev?.grupo);
        const current = stateMap[it.id] || { respuesta: '', observaciones: '' };

        const markGroup = (g: string, val: RespuestaTSA) => {
          setStateMap((prevMap) => {
            const next = { ...prevMap };
            defs
              .filter((x) => x.grupo === g)
              .forEach((x) => {
                next[x.id] = { ...(next[x.id] || { observaciones: '' }), respuesta: val };
              });
            return next;
          });
        };

        return (
          <React.Fragment key={it.id}>
            {showGrupo && it.grupo && (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0A2958] px-4 py-1.5 text-white">
                <span className="text-[11px] font-bold tracking-wide uppercase">{it.grupo}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => markGroup(it.grupo!, 'SI')}
                    className="rounded bg-emerald-600 hover:bg-emerald-700 px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                  >
                    Todo SI
                  </button>
                  <button
                    type="button"
                    onClick={() => markGroup(it.grupo!, 'NA')}
                    className="rounded bg-white/20 hover:bg-white/30 px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                  >
                    Todo N/A
                  </button>
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 p-2.5 items-center hover:bg-slate-50/60">
              <div className="lg:col-span-6 text-xs text-slate-800 leading-snug">{it.label}</div>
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
                        setStateMap((prevMap) => ({
                          ...prevMap,
                          [it.id]: { ...current, respuesta: opt },
                        }))
                      }
                      className={`flex-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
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
                    setStateMap((prevMap) => ({
                      ...prevMap,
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
  );

  const renderPersonnelBlock = (
    title: string,
    list: TrabajadorAutorizadoTSA[],
    setList: React.Dispatch<React.SetStateAction<TrabajadorAutorizadoTSA[]>>,
    searchValue: string,
    setSearchValue: React.Dispatch<React.SetStateAction<string>>,
    matches: typeof workerMatches
  ) => {
    const updateRow = (id: string, patch: Partial<TrabajadorAutorizadoTSA>) => {
      setList((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    };
    const updateElemento = (
      id: string,
      key: keyof ElementosEPPVerificacion,
      val: EstadoElementoEPP
    ) => {
      setList((prev) =>
        prev.map((t) => {
          if (t.id !== id) return t;
          const prevEl = t.elementos || { ...EMPTY_ELEMENTOS_EPP };
          return {
            ...t,
            elementos: { ...prevEl, [key]: prevEl[key] === val ? '' : val },
          };
        })
      );
    };
    const markAllElementosBueno = (id: string) => {
      const allB: ElementosEPPVerificacion = {
        arnes: 'B',
        eslinga1: 'B',
        eslinga2: 'B',
        cascoTipoII: 'B',
        barbuquejo: 'B',
        lentesSeguridad: 'B',
        guantes: 'B',
        portaherramientas: 'B',
        botaMilitar: 'B',
      };
      updateRow(id, { elementos: allB });
    };
    const markAllSstSI = (id: string) => {
      updateRow(id, {
        saludOptima: 'SI',
        aptoMedico: 'SI',
        afiliadoSS: 'SI',
        certificadoVigente: 'SI',
      });
    };

    return (
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0A2958] text-white px-3 py-1.5 rounded-lg">
          <span className="text-[11px] font-bold uppercase tracking-wide flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            {title} ({list.length})
          </span>
          <button
            type="button"
            onClick={() => setList((prev) => [...prev, buildEmptyWorker()])}
            className="inline-flex items-center gap-1 rounded bg-white/15 hover:bg-white/25 px-2.5 py-0.5 text-[10px] font-bold text-white cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            Agregar fila
          </button>
        </div>

        <div className="relative">
          <input
            type="text"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            placeholder="Buscar trabajador activo por nombre o cédula..."
            className={inputCls}
          />
          {matches.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
              {matches.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    if (!list.some((t) => t.cedula && t.cedula === w.cedula)) {
                      setList((prev) => [
                        ...prev,
                        buildEmptyWorker({
                          nombre: w.nombre,
                          cedula: w.cedula,
                          cargo: w.cargo || w.puesto || '',
                          arl: (w as { arl?: string }).arl || '',
                        }),
                      ]);
                    }
                    setSearchValue('');
                  }}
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

        {list.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-center text-[11px] text-slate-500">
            Sin registros en esta sección. Busca un trabajador o pulsa "Agregar fila".
          </div>
        ) : (
          <div className="space-y-3">
            {list.map((t, idx) => {
              const el = t.elementos || EMPTY_ELEMENTOS_EPP;
              return (
                <div
                  key={t.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#0A2958]">
                      Registro #{idx + 1}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => markAllSstSI(t.id)}
                        className="rounded bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-[#008C56] cursor-pointer"
                      >
                        SST Todo SI
                      </button>
                      <button
                        type="button"
                        onClick={() => markAllElementosBueno(t.id)}
                        className="rounded bg-sky-50 border border-sky-200 hover:bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-700 cursor-pointer"
                      >
                        EPP Todo B
                      </button>
                      <button
                        type="button"
                        onClick={() => setList((prev) => prev.filter((x) => x.id !== t.id))}
                        className="text-red-600 hover:text-red-700 p-1 cursor-pointer"
                        title="Eliminar fila"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Identificación */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={t.cedula}
                      onChange={(e) => updateRow(t.id, { cedula: e.target.value })}
                      placeholder="Número de documento de identidad"
                      className={inputCls}
                    />
                    <input
                      type="text"
                      value={t.nombre}
                      onChange={(e) => updateRow(t.id, { nombre: e.target.value })}
                      placeholder="Nombres y apellidos"
                      className={inputCls}
                    />
                    <input
                      type="text"
                      value={t.arl || ''}
                      onChange={(e) => updateRow(t.id, { arl: e.target.value })}
                      placeholder="ARL"
                      className={inputCls}
                    />
                  </div>

                  {/* Verificación por SST */}
                  <div className="rounded-lg border border-slate-200 bg-white p-2 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase text-[#008C56]">
                      Verificación por Seguridad y Salud en el Trabajo
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      {(
                        [
                          {
                            key: 'saludOptima',
                            label: '¿Estado de salud óptimo?',
                          },
                          {
                            key: 'aptoMedico',
                            label: '¿Concepto médico apto sin restricción?',
                          },
                          {
                            key: 'afiliadoSS',
                            label: '¿Afiliado a seguridad social?',
                          },
                          {
                            key: 'certificadoVigente',
                            label: '¿Certificado vigente en alturas?',
                          },
                        ] as const
                      ).map((q) => {
                        const val = t[q.key] || '';
                        return (
                          <div key={q.key} className="space-y-1">
                            <div className="text-[10px] text-slate-600 leading-tight">{q.label}</div>
                            <div className="flex gap-1">
                              {(['SI', 'NO'] as const).map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => updateRow(t.id, { [q.key]: opt })}
                                  className={`flex-1 rounded border py-1 text-[10px] font-bold cursor-pointer ${
                                    val === opt
                                      ? opt === 'SI'
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'bg-red-600 text-white border-red-600'
                                      : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                                  }`}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Estado de Elementos (B=Bueno, M=Malo) */}
                  <div className="rounded-lg border border-slate-200 bg-white p-2 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase text-[#0A2958]">
                      Estado de elementos (B = Bueno · M = Malo)
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-1.5">
                      {PERMISO_TSA_ELEMENTOS_ESTADO.map((item) => {
                        const val = el[item.key] || '';
                        return (
                          <div
                            key={item.key}
                            className="rounded border border-slate-100 bg-slate-50 p-1.5 space-y-1"
                          >
                            <div className="text-[10px] font-semibold text-slate-700 leading-tight text-center min-h-[24px] flex items-center justify-center">
                              {item.label}
                            </div>
                            <div className="flex gap-1">
                              {(['B', 'M'] as const).map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => updateElemento(t.id, item.key, opt)}
                                  className={`flex-1 rounded border py-0.5 text-[10px] font-black cursor-pointer ${
                                    val === opt
                                      ? opt === 'B'
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'bg-red-600 text-white border-red-600'
                                      : 'bg-white text-slate-400 border-slate-200'
                                  }`}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <SignaturePad
                    label="Firma del trabajador"
                    value={t.firma}
                    onChange={(val) => updateRow(t.id, { firma: val })}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const togglePeligro = (id: string) => {
    setPeligrosSeleccionados((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedSistemasLabel = PERMISO_TSA_SISTEMAS_ACCESO_ITEMS.filter(
    (s) => sistemasAccesoChecks[s.id]?.utilizara === 'SI'
  )
    .map((s) => (s.isOther ? sistemasAccesoChecks[s.id]?.cual || 'Otro' : s.label))
    .join(', ');

  const buildRecordObject = (): PermisoTSARecord => ({
    id: recordToEdit?.id || `ptsa-${Date.now()}`,
    consecutivo: consecutivo.trim() || buildConsecutive(),
    versionDocumento: versionDocumento.trim() || 'Versión 1',
    fechaDocumento: fechaDocumento.trim() || 'dic-26',
    sedeId: sedeId.trim(),
    area: area.trim(),
    lugarExacto: lugarExacto.trim(),
    fechaTrabajo,
    fechaFin,
    horaInicio,
    horaFin,
    alturaAproximada: alturaAproximada.trim(),
    tipoActividad: tipoTrabajoRutinario || '',
    sistemaAcceso: selectedSistemasLabel,
    descripcionTarea: descripcionTarea.trim(),
    docsSeguridadSocialId,
    tipoTrabajoRutinario,
    tipoPersonal,
    adminPPPCCEmpresa: adminPPPCCEmpresa.trim(),
    adminPPPCCContratista: adminPPPCCContratista.trim(),
    coordinadorTSAContratista: coordinadorTSAContratista.trim(),
    epccChecks,
    sistemasAccesoChecks,
    trabajadores,
    ayudantesSeguridad,
    atsPasos,
    herramientasTrabajo: herramientasTrabajo.trim(),
    numLineasVida: numLineasVida.trim(),
    verificaciones,
    eppSeleccionados: [],
    peligrosSeleccionados,
    otroRiesgoTexto: otroRiesgoTexto.trim(),
    controlesAdicionales: observacionesAdicionales.trim(),
    emergenciaJefe: emergenciaJefe.trim(),
    emergenciaJefeTel: emergenciaJefeTel.trim(),
    emergenciaBrigadista: emergenciaBrigadista.trim(),
    emergenciaBrigadistaTel: emergenciaBrigadistaTel.trim(),
    emergenciaOtro: emergenciaOtro.trim(),
    rescate,
    observacionesAdicionales: observacionesAdicionales.trim(),
    jefeAreaAutoriza: jefeAreaAutoriza.trim(),
    firmaJefeArea,
    ayudanteSeguridad: ayudanteSeguridad.trim(),
    firmaAyudanteSeguridad,
    coordinadorTSA: coordinadorTSA.trim(),
    firmaCoordinador,
    responsableEmision: responsableEmision.trim() || coordinadorTSA.trim(),
    cargoEmision: '',
    firmaEmision,
    firmaCoordinadorContratista,
    estado,
    nombreCierre: nombreCierre.trim(),
    firmaCierre,
    fechaSuspension,
    horaCierre: horaCierre.trim(),
    autoridadSuspension: autoridadSuspension.trim(),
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
      setErrorMsg('Indica la fecha de inicio de la labor.');
      return;
    }
    if (!lugarExacto.trim()) {
      setErrorMsg('Indica el lugar donde se realizará el trabajo en alturas.');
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
    const pdf = await permisoTsaPdfService.generatePermisoPdf(buildRecordObject());
    if (onPreviewPdf) onPreviewPdf(pdf);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-2 sm:p-4">
      <div className="flex max-h-[95vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-emerald-700 bg-gradient-to-r from-[#008C56] via-[#059669] to-[#0A2958] px-5 py-3 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 border border-white/25">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black leading-tight truncate">
                {recordToEdit
                  ? `Editar Permiso TSA · ${recordToEdit.consecutivo}`
                  : 'Permiso de Trabajo Seguro en Alturas (TSA)'}
              </h2>
              <p className="text-[11px] text-white/85 truncate">
                # Permiso: <strong>{consecutivo}</strong> · Resolución 4272 de 2021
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

          {/* 1. Datos Generales */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56]">
                1. Información general y vigencia del permiso
              </h3>
              <span className="text-[11px] font-bold text-[#0A2958]">
                # DE PERMISO: {consecutivo}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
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
                <label className={labelCls}>
                  Fecha inicio de la labor <span className="text-red-600">*</span>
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
                <label className={labelCls}>Horario: De</label>
                <input
                  type="time"
                  value={horaInicio}
                  onChange={(e) => setHoraInicio(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Horario: A</label>
                <input
                  type="time"
                  value={horaFin}
                  onChange={(e) => setHoraFin(e.target.value)}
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
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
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
              <div className="lg:col-span-2">
                <label className={labelCls}>
                  Lugar donde se realizará el trabajo en alturas <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={lugarExacto}
                  onChange={(e) => setLugarExacto(e.target.value)}
                  placeholder="Ej. Bloque 4 - Cubierta / Postes / Bodega"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Altura aproximada (en metros)</label>
                <input
                  type="text"
                  value={alturaAproximada}
                  onChange={(e) => setAlturaAproximada(e.target.value)}
                  placeholder="Ej. 4.5 m"
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className={labelCls}>Descripción puntual de la labor</label>
              <textarea
                rows={2}
                value={descripcionTarea}
                onChange={(e) => setDescripcionTarea(e.target.value)}
                placeholder="Describe puntualmente la labor a realizar..."
                className={inputCls}
              />
            </div>

            {/* Revisiones iniciales y responsables */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 pt-1">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-700 leading-tight">
                  ¿El personal cuenta con los respectivos documentos que soporten el pago vigente de Seguridad Social y el documento de identificación?
                </div>
                <div className="flex gap-2">
                  {(['SI', 'NO'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setDocsSeguridadSocialId(opt)}
                      className={`flex-1 rounded-lg border py-1 text-xs font-bold cursor-pointer ${
                        docsSeguridadSocialId === opt
                          ? opt === 'SI'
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

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-700">TIPO DE TRABAJO</div>
                <div className="flex gap-2">
                  {(['RUTINARIO', 'NO RUTINARIO'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setTipoTrabajoRutinario(opt)}
                      className={`flex-1 rounded-lg border py-1.5 text-[11px] font-bold cursor-pointer ${
                        tipoTrabajoRutinario === opt
                          ? 'bg-[#0A2958] text-white border-[#0A2958]'
                          : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-700">
                  La labor va a ser realizada por personal propio o contratista
                </div>
                <div className="flex gap-2">
                  {(['PROPIO', 'CONTRATISTA'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setTipoPersonal(opt)}
                      className={`flex-1 rounded-lg border py-1.5 text-[11px] font-bold cursor-pointer ${
                        tipoPersonal === opt
                          ? 'bg-[#008C56] text-white border-[#008C56]'
                          : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      {opt === 'PROPIO' ? 'Propio' : 'Contratista'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div>
                <label className={labelCls}>Administrador del PPPCC - Empresa</label>
                <input
                  type="text"
                  value={adminPPPCCEmpresa}
                  onChange={(e) => setAdminPPPCCEmpresa(e.target.value)}
                  placeholder="Nombre, apellido y documento"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Coordinador TSA - Empresa</label>
                <input
                  type="text"
                  value={coordinadorTSA}
                  onChange={(e) => setCoordinadorTSA(e.target.value)}
                  placeholder="Nombre, apellido y documento"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Administrador del PPPCC Contratista (Si aplica)</label>
                <input
                  type="text"
                  value={adminPPPCCContratista}
                  onChange={(e) => setAdminPPPCCContratista(e.target.value)}
                  placeholder="Nombre, apellido y documento"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Coordinador TSA Contratista (Si aplica)</label>
                <input
                  type="text"
                  value={coordinadorTSAContratista}
                  onChange={(e) => setCoordinadorTSAContratista(e.target.value)}
                  placeholder="Nombre, apellido y documento"
                  className={inputCls}
                />
              </div>
            </div>
          </section>

          {/* 2. Instrucciones Generales */}
          <section className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2">
            <h3 className="text-[11px] font-black uppercase tracking-wider text-[#008C56] flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5" />
              Instrucciones generales de trabajo para que el permiso de trabajo se mantenga
            </h3>
            <ol className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-1 text-[11px] text-slate-700 list-decimal pl-4">
              {PERMISO_TSA_INSTRUCCIONES.map((txt, idx) => (
                <li key={idx}>{txt}</li>
              ))}
            </ol>
            <p className="text-[11px] font-bold text-red-700 border-t border-emerald-200/80 pt-1.5">
              Si alguno de los siguientes ítems a evaluar tiene como respuesta un NO, no se podrá efectuar la labor propuesta. Si las condiciones de trabajo y ambiente evaluadas inicialmente cambian, este permiso pierde su vigencia.
            </p>
          </section>

          {/* 3. Equipos de Protección Contra Caídas */}
          <section className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56]">
                2. Equipos de protección contra caídas ({PERMISO_TSA_EPCC_ITEMS.length} ítems)
              </h3>
              <button
                type="button"
                onClick={() =>
                  setEpccChecks((prev) => {
                    const next = { ...prev };
                    PERMISO_TSA_EPCC_ITEMS.forEach((it) => {
                      next[it.id] = { ...(next[it.id] || { observaciones: '' }), respuesta: 'SI' };
                    });
                    return next;
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Todo SI
              </button>
            </div>
            {renderChecklistSection(PERMISO_TSA_EPCC_ITEMS, epccChecks, setEpccChecks)}
            <div className="bg-amber-50 border-t border-amber-200 px-4 py-1.5 text-[11px] font-semibold text-amber-900">
              En caso de trabajos eléctricos se requiere el uso de arnés y eslingas dieléctricas.
            </div>
          </section>

          {/* 4. Sistemas de Acceso */}
          <section className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56]">
                3. Sistemas de acceso
              </h3>
              <p className="text-[11px] text-slate-600">
                Aplique la lista de chequeo anexa según el sistema de acceso que se utilizará durante la ejecución de la labor.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[640px] border-collapse">
                <thead className="bg-[#0A2958] text-white text-[10px] uppercase">
                  <tr>
                    <th className="px-3 py-2 text-left w-52">Sistema de acceso</th>
                    <th className="px-3 py-2 text-center w-36">¿Utilizará este medio?</th>
                    <th className="px-3 py-2 text-center w-44">Lista de chequeo</th>
                    <th className="px-3 py-2 text-left">Observaciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {PERMISO_TSA_SISTEMAS_ACCESO_ITEMS.map((sa) => {
                    const row = sistemasAccesoChecks[sa.id] || {
                      id: sa.id,
                      utilizara: '',
                      cumple: '',
                      observaciones: '',
                      cual: '',
                    };
                    const updateSA = (patch: Partial<SistemaAccesoCheckItem>) =>
                      setSistemasAccesoChecks((prev) => ({
                        ...prev,
                        [sa.id]: { ...row, ...patch },
                      }));
                    return (
                      <tr key={sa.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 font-bold text-slate-800">
                          {sa.isOther ? (
                            <div className="space-y-1">
                              <span>{sa.label}</span>
                              <input
                                type="text"
                                value={row.cual || ''}
                                onChange={(e) => updateSA({ cual: e.target.value })}
                                placeholder="Especifique..."
                                className={inputCls}
                              />
                            </div>
                          ) : (
                            sa.label
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex gap-1.5">
                            {(['SI', 'NO'] as const).map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => updateSA({ utilizara: opt })}
                                className={`flex-1 rounded border py-1 text-[11px] font-bold cursor-pointer ${
                                  row.utilizara === opt
                                    ? opt === 'SI'
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : 'bg-slate-700 text-white border-slate-700'
                                    : 'bg-white text-slate-600 border-slate-200'
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex gap-1.5">
                            {(['CUMPLE', 'NO CUMPLE'] as const).map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => updateSA({ cumple: opt })}
                                className={`flex-1 rounded border py-1 text-[10px] font-bold cursor-pointer ${
                                  row.cumple === opt
                                    ? opt === 'CUMPLE'
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : 'bg-red-600 text-white border-red-600'
                                    : 'bg-white text-slate-600 border-slate-200'
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            value={row.observaciones}
                            onChange={(e) => updateSA({ observaciones: e.target.value })}
                            placeholder="Observaciones..."
                            className={inputCls}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* 5. Verificación Trabajadores y EPP */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-4">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56] border-b border-slate-100 pb-2">
              4. Verificación trabajadores, EPP y equipos de protección contra caídas (todo el personal)
            </h3>

            {renderPersonnelBlock(
              '1. Personas autorizadas para trabajar en alturas',
              trabajadores,
              setTrabajadores,
              workerSearch,
              setWorkerSearch,
              workerMatches
            )}

            {renderPersonnelBlock(
              '2. Ayudante de seguridad',
              ayudantesSeguridad,
              setAyudantesSeguridad,
              ayudanteSearch,
              setAyudanteSearch,
              ayudanteMatches
            )}

            <p className="text-[11px] font-bold text-[#0A2958] bg-slate-100 rounded-lg px-3 py-2">
              Nota: Al firmar este documento declaro que me fue divulgado, lo entiendo y cumpliré todos los procedimientos descritos.
            </p>
          </section>

          {/* 6. ATS y Herramientas */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56]">
                5. Análisis de trabajo seguro — ATS y herramientas de trabajo
              </h3>
              <button
                type="button"
                onClick={() =>
                  setAtsPasos((prev) => [
                    ...prev,
                    { id: `ats-${Date.now()}`, paso: '', peligros: '', controles: '' },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-[#008C56] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar paso ATS
              </button>
            </div>
            <div className="space-y-2">
              {atsPasos.map((row, idx) => (
                <div
                  key={row.id}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-start bg-slate-50 rounded-lg p-2 border border-slate-200"
                >
                  <div className="lg:col-span-4">
                    <label className="text-[10px] font-bold text-slate-600">
                      #{idx + 1} Pasos de la tarea (Descripción detallada)
                    </label>
                    <input
                      type="text"
                      value={row.paso}
                      onChange={(e) =>
                        setAtsPasos((prev) =>
                          prev.map((x) => (x.id === row.id ? { ...x, paso: e.target.value } : x))
                        )
                      }
                      placeholder="Paso de la tarea..."
                      className={inputCls}
                    />
                  </div>
                  <div className="lg:col-span-4">
                    <label className="text-[10px] font-bold text-slate-600">
                      Peligros y/o riesgos potenciales
                    </label>
                    <input
                      type="text"
                      value={row.peligros}
                      onChange={(e) =>
                        setAtsPasos((prev) =>
                          prev.map((x) => (x.id === row.id ? { ...x, peligros: e.target.value } : x))
                        )
                      }
                      placeholder="Peligros / riesgos..."
                      className={inputCls}
                    />
                  </div>
                  <div className="lg:col-span-3">
                    <label className="text-[10px] font-bold text-slate-600">Controles</label>
                    <input
                      type="text"
                      value={row.controles}
                      onChange={(e) =>
                        setAtsPasos((prev) =>
                          prev.map((x) => (x.id === row.id ? { ...x, controles: e.target.value } : x))
                        )
                      }
                      placeholder="Controles..."
                      className={inputCls}
                    />
                  </div>
                  <div className="lg:col-span-1 flex items-end justify-end pt-4">
                    {atsPasos.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setAtsPasos((prev) => prev.filter((x) => x.id !== row.id))}
                        className="text-red-600 hover:text-red-700 p-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div>
              <label className={labelCls}>
                Herramientas de trabajo — Mencione las herramientas a utilizar durante la labor:
              </label>
              <textarea
                rows={2}
                value={herramientasTrabajo}
                onChange={(e) => setHerramientasTrabajo(e.target.value)}
                placeholder="Ej. Llaves, taladro inalámbrico, pinzas, escalera dieléctrica, manilas..."
                className={inputCls}
              />
            </div>
          </section>

          {/* 7. Verificación de Condiciones */}
          <section className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <div className="space-y-1">
                <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56]">
                  6. Verificación de condiciones ({PERMISO_TSA_VERIFICACIONES.length} ítems)
                </h3>
                <div className="flex items-center gap-2 text-[11px] text-slate-700">
                  <span className="font-semibold">
                    Número de líneas de vida (cuerdas) requeridas:
                  </span>
                  <input
                    type="text"
                    value={numLineasVida}
                    onChange={(e) => setNumLineasVida(e.target.value)}
                    placeholder="Ej. 2"
                    className="w-20 rounded border border-slate-300 bg-white px-2 py-0.5 text-xs"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setVerificaciones((prev) => {
                    const next = { ...prev };
                    PERMISO_TSA_VERIFICACIONES.forEach((it) => {
                      next[it.id] = { ...(next[it.id] || { observaciones: '' }), respuesta: 'SI' };
                    });
                    return next;
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Marcar todo SI
              </button>
            </div>
            {renderChecklistSection(PERMISO_TSA_VERIFICACIONES, verificaciones, setVerificaciones)}
          </section>

          {/* 8. Riesgos Asociados */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56] border-b border-slate-100 pb-2">
              7. Riesgos asociados
            </h3>
            <p className="text-[11px] text-slate-600">
              Si aplica otro peligro diferente a alturas indique y, si es el caso, adjunte el permiso correspondiente a cada uno de ellos:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {PERMISO_TSA_PELIGROS_ITEMS.map((it) => {
                const checked = peligrosSeleccionados.includes(it.id);
                return (
                  <label
                    key={it.id}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer transition-colors ${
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
            {peligrosSeleccionados.includes('ra-otro') && (
              <input
                type="text"
                value={otroRiesgoTexto}
                onChange={(e) => setOtroRiesgoTexto(e.target.value)}
                placeholder="Especifica el otro riesgo asociado..."
                className={inputCls}
              />
            )}
          </section>

          {/* 9. Medidas en Caso de Emergencia y Rescate */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56] border-b border-slate-100 pb-2">
              8. Medidas en caso de emergencia y rescate
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[11px] font-bold text-slate-700">
                  1. Comunicar a Jefe inmediato o Contratante
                </div>
                <input
                  type="text"
                  value={emergenciaJefe}
                  onChange={(e) => setEmergenciaJefe(e.target.value)}
                  placeholder="Nombre"
                  className={inputCls}
                />
                <input
                  type="text"
                  value={emergenciaJefeTel}
                  onChange={(e) => setEmergenciaJefeTel(e.target.value)}
                  placeholder="# Teléfono"
                  className={inputCls}
                />
              </div>
              <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[11px] font-bold text-slate-700">2. Brigadista encargado</div>
                <input
                  type="text"
                  value={emergenciaBrigadista}
                  onChange={(e) => setEmergenciaBrigadista(e.target.value)}
                  placeholder="Nombre"
                  className={inputCls}
                />
                <input
                  type="text"
                  value={emergenciaBrigadistaTel}
                  onChange={(e) => setEmergenciaBrigadistaTel(e.target.value)}
                  placeholder="# Teléfono"
                  className={inputCls}
                />
              </div>
              <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[11px] font-bold text-slate-700">Otro</div>
                <textarea
                  rows={2}
                  value={emergenciaOtro}
                  onChange={(e) => setEmergenciaOtro(e.target.value)}
                  placeholder="Contacto adicional / línea de emergencia..."
                  className={inputCls}
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <div className="text-[11px] font-black uppercase text-[#0A2958]">Rescate</div>
              {(
                [
                  {
                    label: 'Se cuenta con elementos para rescate por caída de altura',
                    flagKey: 'elementosRescate',
                    textKey: 'elementosRescateNombres',
                    ph: 'Nombre de los equipos...',
                  },
                  {
                    label: 'Se cuenta con botiquín tipo B para atención de emergencia',
                    flagKey: 'botiquinTipoB',
                    textKey: 'botiquinNombres',
                    ph: 'Nombre de los equipos...',
                  },
                  {
                    label: 'Existe personal designado y capacitado para el rescate en alturas',
                    flagKey: 'personalRescate',
                    textKey: 'personalRescateNombres',
                    ph: 'Nombre de las personas...',
                  },
                ] as const
              ).map((r) => (
                <div
                  key={r.flagKey}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-slate-50 rounded-lg p-2 border border-slate-200"
                >
                  <div className="md:col-span-5 text-xs font-medium text-slate-800">{r.label}</div>
                  <div className="md:col-span-2 flex gap-1">
                    {(['SI', 'NO'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setRescate((prev) => ({ ...prev, [r.flagKey]: opt }))}
                        className={`flex-1 rounded border py-1 text-[11px] font-bold cursor-pointer ${
                          rescate[r.flagKey] === opt
                            ? opt === 'SI'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-red-600 text-white border-red-600'
                            : 'bg-white text-slate-600 border-slate-300'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  <div className="md:col-span-5">
                    <input
                      type="text"
                      value={rescate[r.textKey]}
                      onChange={(e) =>
                        setRescate((prev) => ({ ...prev, [r.textKey]: e.target.value }))
                      }
                      placeholder={r.ph}
                      className={inputCls}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 10. Observaciones adicionales */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56] border-b border-slate-100 pb-2">
              9. Observaciones adicionales
            </h3>
            <textarea
              rows={2}
              value={observacionesAdicionales}
              onChange={(e) => setObservacionesAdicionales(e.target.value)}
              placeholder="Registra observaciones adicionales del permiso..."
              className={inputCls}
            />
          </section>

          {/* 11. Personas habilitadas para autorizar y validar (4 firmas oficiales) */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="border-b border-slate-100 pb-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#008C56]">
                10. Personas habilitadas para autorizar y validar el permiso de trabajo
              </h3>
              <p className="text-[11px] text-slate-600">
                La persona autorizada para validar el permiso de trabajo en alturas en el desarrollo de actividades es el Jefe Inmediato.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 p-3 space-y-2 bg-slate-50/50">
                <label className={labelCls}>Jefe de área (quien autoriza el trabajo)</label>
                <select
                  value={jefeAreaAutoriza}
                  onChange={(e) => setJefeAreaAutoriza(e.target.value)}
                  className={inputCls}
                >
                  {renderResponsableOptions(jefeAreaAutoriza)}
                </select>
                <SignaturePad
                  label="Firma de quien autoriza el trabajo"
                  value={firmaJefeArea}
                  onChange={setFirmaJefeArea}
                />
              </div>

              <div className="rounded-xl border border-slate-200 p-3 space-y-2 bg-slate-50/50">
                <label className={labelCls}>
                  Responsable de activar el plan de emergencias (Ayudante de seguridad)
                </label>
                <input
                  type="text"
                  value={ayudanteSeguridad}
                  onChange={(e) => setAyudanteSeguridad(e.target.value)}
                  placeholder="Nombre y apellido"
                  className={inputCls}
                />
                <SignaturePad
                  label="Firma del ayudante de seguridad"
                  value={firmaAyudanteSeguridad}
                  onChange={setFirmaAyudanteSeguridad}
                />
              </div>

              <div className="rounded-xl border border-slate-200 p-3 space-y-2 bg-slate-50/50">
                <label className={labelCls}>
                  Emisor del permiso (Coordinador de trabajo en alturas - Empresa)
                </label>
                <select
                  value={responsableEmision}
                  onChange={(e) => setResponsableEmision(e.target.value)}
                  className={inputCls}
                >
                  {renderResponsableOptions(responsableEmision)}
                </select>
                <SignaturePad
                  label="Firma emisor (Coordinador TSA Empresa)"
                  value={firmaEmision}
                  onChange={setFirmaEmision}
                />
                <p className="text-[10px] italic text-slate-600 leading-tight">
                  He inspeccionado y comprobado personalmente en el área de trabajo, el cumplimiento de todos los requisitos de seguridad indicados en cada uno de los ítems del permiso.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 p-3 space-y-2 bg-slate-50/50">
                <label className={labelCls}>
                  Emisor del permiso (Coordinador de trabajo en alturas CONTRATISTA / Si aplica)
                </label>
                <input
                  type="text"
                  value={coordinadorTSAContratista}
                  onChange={(e) => setCoordinadorTSAContratista(e.target.value)}
                  placeholder="Nombre y apellido (si aplica)"
                  className={inputCls}
                />
                <SignaturePad
                  label="Firma emisor (Contratista / si aplica)"
                  value={firmaCoordinadorContratista}
                  onChange={setFirmaCoordinadorContratista}
                />
                <p className="text-[10px] italic text-slate-600 leading-tight">
                  He inspeccionado y comprobado personalmente en el área de trabajo, el cumplimiento de todos los requisitos de seguridad indicados en cada uno de los ítems del permiso.
                </p>
              </div>
            </div>
          </section>

          {/* 12. Cierre y Suspensión */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#0A2958] border-b border-slate-100 pb-2">
              11. Cierre y suspensión del trabajo por condiciones y actos inseguros
            </h3>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2">
                <div className="text-[11px] font-bold uppercase text-[#0A2958]">Cierre</div>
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
                  <label className={labelCls}>
                    Nombre (persona autorizada y competente para cerrar)
                  </label>
                  <input
                    type="text"
                    value={nombreCierre}
                    onChange={(e) => setNombreCierre(e.target.value)}
                    placeholder="Coordinador TA / Administrador PPPCC / Jefe inmediato"
                    className={inputCls}
                  />
                </div>
                <SignaturePad
                  label="Firma de cierre"
                  value={firmaCierre}
                  onChange={setFirmaCierre}
                />
                <p className="text-[10px] italic text-slate-500">
                  Solamente puede cerrar este permiso el COORDINADOR TA, el administrador de PPPCC, el jefe inmediato o, en caso de suspensión, el área encargada.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2">
                <div className="text-[11px] font-bold uppercase text-red-700">
                  Suspensión del trabajo por condiciones y actos inseguros
                </div>
                <div>
                  <label className={labelCls}>Se cancela o se suspende debido a:</label>
                  <textarea
                    rows={2}
                    value={observacionesCierre}
                    onChange={(e) => setObservacionesCierre(e.target.value)}
                    placeholder="Describe el motivo de cancelación o suspensión (si aplica)..."
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className={labelCls}>Fecha</label>
                    <input
                      type="date"
                      value={fechaSuspension}
                      onChange={(e) => setFechaSuspension(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Hora</label>
                    <input
                      type="time"
                      value={horaCierre}
                      onChange={(e) => setHoraCierre(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Autoridad de área</label>
                    <input
                      type="text"
                      value={autoridadSuspension}
                      onChange={(e) => setAutoridadSuspension(e.target.value)}
                      placeholder="Nombre / cargo"
                      className={inputCls}
                    />
                  </div>
                </div>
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
