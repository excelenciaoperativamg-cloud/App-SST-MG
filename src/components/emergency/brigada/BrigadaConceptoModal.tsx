import React, { useState, useEffect, useMemo, useRef } from 'react';
import { formatSedeShort } from '../../../config/constants';
import {
  X,
  Stethoscope,
  Search,
  AlertCircle,
  Upload,
  CheckCircle2,
  Trash2,
  Save,
} from 'lucide-react';
import {
  BrigadaConceptoAptitud,
  BrigadaRol,
  BRIGADA_ROLES,
} from '../../../types/brigada';
import { useAuth } from '../../../context/AuthContext';
import { useSST } from '../../../context/SSTContext';
import { storageService } from '../../../services/storageService';
import { SignaturePad } from '../../common/SignaturePad';

interface BrigadaConceptoModalProps {
  isOpen: boolean;
  onClose: () => void;
  recordToEdit?: BrigadaConceptoAptitud | null;
  prefillCedula?: string;
  onSaved: (saved: BrigadaConceptoAptitud) => void;
}

export const BrigadaConceptoModal: React.FC<BrigadaConceptoModalProps> = ({
  isOpen,
  onClose,
  recordToEdit,
  prefillCedula,
  onSaved,
}) => {
  const { user, activeSiteId } = useAuth();
  const { workers, sedes } = useSST();
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isAdmin = user?.role === 'admin';
  const userSiteId = user?.siteId || '';
  const scopedSiteId =
    !isAdmin && userSiteId && userSiteId !== 'TODAS'
      ? userSiteId.trim()
      : activeSiteId && activeSiteId !== 'TODAS'
      ? activeSiteId.trim()
      : '';

  const availableSedes = useMemo(() => {
    if (!scopedSiteId) return sedes;
    const filtered = sedes.filter((s) => s.id.toUpperCase() === scopedSiteId.toUpperCase());
    return filtered.length > 0 ? filtered : sedes;
  }, [sedes, scopedSiteId]);

  const candidatesList = useMemo(() => {
    const consolidado = storageService.getBrigadaConsolidado(scopedSiteId || undefined);
    const seen = new Set<string>();
    const items: Array<{ cedula: string; nombre: string; sedeId: string; area: string; cargo: string; rolBrigada: BrigadaRol }> = [];
    consolidado.forEach((b) => {
      if (b.cedula && !seen.has(b.cedula)) {
        seen.add(b.cedula);
        items.push({
          cedula: b.cedula,
          nombre: b.nombre,
          sedeId: b.sedeId,
          area: b.area,
          cargo: b.cargo,
          rolBrigada: b.rolBrigada,
        });
      }
    });
    workers.forEach((w) => {
      if (scopedSiteId && String(w.sedeId).toUpperCase() !== scopedSiteId.toUpperCase()) return;
      if (!seen.has(w.cedula)) {
        seen.add(w.cedula);
        items.push({
          cedula: w.cedula,
          nombre: w.nombre,
          sedeId: w.sedeId,
          area: w.area || '',
          cargo: w.cargo || w.puesto || '',
          rolBrigada: 'Brigadista Integral',
        });
      }
    });
    return items;
  }, [workers, scopedSiteId, isOpen]);

  const [searchQuery, setSearchQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [sedeId, setSedeId] = useState(scopedSiteId || availableSedes[0]?.id || 'MG-MG');
  const [cedula, setCedula] = useState('');
  const [nombreBrigadista, setNombreBrigadista] = useState('');
  const [cargo, setCargo] = useState('');
  const [area, setArea] = useState('');
  const [rolBrigada, setRolBrigada] = useState<BrigadaRol>('Brigadista Integral');
  const [aceptaCandidato, setAceptaCandidato] = useState<'SI' | 'NO' | 'PENDIENTE'>('SI');
  const [justificacionConcepto, setJustificacionConcepto] = useState('');
  const [restriccionesRecomendaciones, setRestriccionesRecomendaciones] = useState('');
  const [fechaConcepto, setFechaConcepto] = useState(new Date().toISOString().split('T')[0]);
  const [fechaVigenciaHasta, setFechaVigenciaHasta] = useState('');
  const [ipsEntidad, setIpsEntidad] = useState('');
  const [nombreMedico, setNombreMedico] = useState('');
  const [registroMedico, setRegistroMedico] = useState('');
  const [firmaMedico, setFirmaMedico] = useState('');
  const [soporteArchivo, setSoporteArchivo] = useState<string>('');
  const [soporteNombre, setSoporteNombre] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (recordToEdit) {
      setSedeId(recordToEdit.sedeId);
      setCedula(recordToEdit.cedula);
      setNombreBrigadista(recordToEdit.nombreBrigadista);
      setCargo(recordToEdit.cargo || '');
      setArea(recordToEdit.area || '');
      setRolBrigada(recordToEdit.rolBrigada || 'Brigadista Integral');
      setAceptaCandidato(recordToEdit.aceptaCandidato);
      setJustificacionConcepto(recordToEdit.justificacionConcepto);
      setRestriccionesRecomendaciones(recordToEdit.restriccionesRecomendaciones || '');
      setFechaConcepto(recordToEdit.fechaConcepto || new Date().toISOString().split('T')[0]);
      setFechaVigenciaHasta(recordToEdit.fechaVigenciaHasta || '');
      setIpsEntidad(recordToEdit.ipsEntidad || '');
      setNombreMedico(recordToEdit.nombreMedico);
      setRegistroMedico(recordToEdit.registroMedico || '');
      setFirmaMedico(recordToEdit.firmaMedico);
      setSoporteArchivo(recordToEdit.soporteArchivo || '');
      setSoporteNombre(recordToEdit.soporteNombre || '');
      setSearchQuery(`${recordToEdit.cedula} — ${recordToEdit.nombreBrigadista}`);
    } else {
      const today = new Date().toISOString().split('T')[0];
      const nextYear = new Date();
      nextYear.setFullYear(nextYear.getFullYear() + 1);
      setSedeId(scopedSiteId || availableSedes[0]?.id || 'MG-MG');
      setCedula('');
      setNombreBrigadista('');
      setCargo('');
      setArea('');
      setRolBrigada('Brigadista Integral');
      setAceptaCandidato('SI');
      setJustificacionConcepto('');
      setRestriccionesRecomendaciones('');
      setFechaConcepto(today);
      setFechaVigenciaHasta(nextYear.toISOString().split('T')[0]);
      setIpsEntidad('');
      setNombreMedico('');
      setRegistroMedico('');
      setFirmaMedico('');
      setSoporteArchivo('');
      setSoporteNombre('');
      setSearchQuery('');

      if (prefillCedula) {
        const match = candidatesList.find((c) => c.cedula === prefillCedula);
        if (match) {
          setCedula(match.cedula);
          setNombreBrigadista(match.nombre);
          if (!scopedSiteId) setSedeId(match.sedeId);
          setArea(match.area);
          setCargo(match.cargo);
          setRolBrigada(match.rolBrigada);
          setSearchQuery(`${match.cedula} — ${match.nombre}`);
        }
      }
    }
  }, [isOpen, recordToEdit, prefillCedula, scopedSiteId]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return candidatesList.slice(0, 12);
    return candidatesList
      .filter(
        (c) => c.nombre.toLowerCase().includes(q) || c.cedula.toLowerCase().includes(q)
      )
      .slice(0, 15);
  }, [candidatesList, searchQuery]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      setErrorMsg('El archivo adjunto no debe superar 1.5 MB para almacenamiento local.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setSoporteArchivo(String(reader.result || ''));
      setSoporteNombre(file.name);
      setErrorMsg(null);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cedula.trim() || !nombreBrigadista.trim()) {
      setErrorMsg('Seleccione o ingrese la cédula y nombre del brigadista.');
      formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!justificacionConcepto.trim()) {
      setErrorMsg('Ingrese la justificación médica del concepto de aptitud.');
      formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const hojas = storageService.getBrigadaHojasVida();
    const linkedHv = hojas.find(
      (h) => String(h.cedula).trim() === String(cedula).trim()
    );
    const inscripciones = storageService.getBrigadaInscripciones();
    const linkedIns = inscripciones.find(
      (i) => String(i.cedula).trim() === String(cedula).trim()
    );

    const payload: BrigadaConceptoAptitud = {
      id: recordToEdit?.id || `brg-con-${Date.now()}`,
      sedeId,
      cedula: cedula.trim(),
      nombreBrigadista: nombreBrigadista.trim().toUpperCase(),
      cargo: cargo.trim(),
      area: area.trim(),
      rolBrigada,
      estadoAptitud:
        aceptaCandidato === 'SI'
          ? 'APTO'
          : aceptaCandidato === 'NO'
          ? 'NO_APTO'
          : 'PENDIENTE',
      aceptaCandidato,
      justificacionConcepto: justificacionConcepto.trim(),
      restriccionesRecomendaciones: restriccionesRecomendaciones.trim(),
      fechaConcepto,
      fechaVigenciaHasta,
      nombreMedico: nombreMedico.trim(),
      registroMedico: registroMedico.trim(),
      ipsEntidad: ipsEntidad.trim(),
      firmaMedico,
      soporteArchivo: soporteArchivo || undefined,
      soporteNombre: soporteNombre || undefined,
      hojaVidaId: recordToEdit?.hojaVidaId || linkedHv?.id,
      inscripcionId: recordToEdit?.inscripcionId || linkedIns?.id,
      createdAt: recordToEdit?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: recordToEdit?.createdBy || user?.email || 'sst@mgconsultores.com',
    };

    const saved = storageService.saveBrigadaConcepto(payload, {
      email: user?.email || 'sst@mgconsultores.com',
      name: user?.displayName || 'Analista SST',
    });
    onSaved(saved);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="w-full max-w-3xl max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="bg-[#0A2958] text-white px-5 py-3.5 flex items-center justify-between gap-3 border-b-4 border-[#E60000]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Stethoscope className="w-5 h-5 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black truncate">
                CONCEPTO DE APTITUD MÉDICA — BRIGADISTA
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                Uso exclusivo del Médico / Salud Ocupacional — Sincronizado con Hoja de Vida (Sección 7)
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
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-slate-50/40"
        >
          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 flex items-center gap-2 text-xs font-semibold text-red-800">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Buscar Brigadista */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
            <label className="text-xs font-bold text-[#0A2958]">
              Seleccionar Brigadista / Candidato
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder="Buscar por cédula o nombre..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:border-[#0A2958] outline-none"
              />
              {showSuggestions && filteredCandidates.length > 0 && (
                <div className="absolute z-30 mt-1 w-full max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl divide-y divide-slate-100">
                  {filteredCandidates.map((c) => (
                    <button
                      key={c.cedula}
                      type="button"
                      onClick={() => {
                        setCedula(c.cedula);
                        setNombreBrigadista(c.nombre);
                        if (!scopedSiteId) setSedeId(c.sedeId);
                        setArea(c.area);
                        setCargo(c.cargo);
                        setRolBrigada(c.rolBrigada);
                        setSearchQuery(`${c.cedula} — ${c.nombre}`);
                        setShowSuggestions(false);
                      }}
                      className="w-full px-3.5 py-2 text-left hover:bg-blue-50 flex items-center justify-between text-xs cursor-pointer"
                    >
                      <div>
                        <div className="font-bold text-[#0A2958]">{c.nombre}</div>
                        <div className="text-[11px] text-slate-500">
                          C.C. {c.cedula} {c.cargo ? `· ${c.cargo}` : ''}
                        </div>
                      </div>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold">
                        {c.sedeId}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Cédula <span className="text-[#E60000]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={cedula}
                  onChange={(e) => setCedula(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#0A2958]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Nombre Completo <span className="text-[#E60000]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={nombreBrigadista}
                  onChange={(e) => setNombreBrigadista(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#0A2958]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Sede</label>
                <select
                  value={sedeId}
                  disabled={!isAdmin && Boolean(scopedSiteId)}
                  onChange={(e) => setSedeId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                >
                  {availableSedes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {formatSedeShort(s.codigo)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Área / Cargo</label>
                <input
                  type="text"
                  value={cargo}
                  onChange={(e) => setCargo(e.target.value)}
                  placeholder="Cargo del trabajador"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Rol Brigada</label>
                <select
                  value={rolBrigada}
                  onChange={(e) => setRolBrigada(e.target.value as BrigadaRol)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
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

          {/* Concepto Médico */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3.5">
            <div>
              <label className="block text-xs font-black text-[#0A2958] mb-2">
                ¿Se acepta al candidato en la Brigada?
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'SI' as const, label: 'Sí — APTO', activeClass: 'bg-emerald-600 text-white border-emerald-600' },
                  { id: 'NO' as const, label: 'No — NO APTO', activeClass: 'bg-red-600 text-white border-red-600' },
                  { id: 'PENDIENTE' as const, label: 'Pendiente', activeClass: 'bg-amber-500 text-white border-amber-500' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAceptaCandidato(opt.id)}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      aceptaCandidato === opt.id
                        ? opt.activeClass
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Justificación del concepto <span className="text-[#E60000]">*</span>
              </label>
              <textarea
                rows={3}
                required
                value={justificacionConcepto}
                onChange={(e) => setJustificacionConcepto(e.target.value)}
                placeholder="Detalle médico del examen ocupacional y aptitud para actividades de emergencia..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Restricciones o Recomendaciones Médicas
              </label>
              <input
                type="text"
                value={restriccionesRecomendaciones}
                onChange={(e) => setRestriccionesRecomendaciones(e.target.value)}
                placeholder="Ej. Sin restricciones / Uso obligatorio de corrección visual..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0A2958] outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Fecha del Concepto
                </label>
                <input
                  type="date"
                  value={fechaConcepto}
                  onChange={(e) => setFechaConcepto(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Vigencia Hasta
                </label>
                <input
                  type="date"
                  value={fechaVigenciaHasta}
                  onChange={(e) => setFechaVigenciaHasta(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs outline-none"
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
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Registro Médico / IPS
                </label>
                <input
                  type="text"
                  value={registroMedico}
                  onChange={(e) => setRegistroMedico(e.target.value)}
                  placeholder="RM / Licencia SST"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              </div>
            </div>

            {/* Soporte adjunto opcional */}
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-600">
                <span className="font-bold text-[#0A2958]">Soporte Certificado Médico (opcional):</span>{' '}
                {soporteNombre ? (
                  <span className="text-emerald-700 font-semibold inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {soporteNombre}
                  </span>
                ) : (
                  <span>Adjuntar PDF o imagen (máx. 1.5 MB)</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#0A2958] hover:bg-slate-100 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{soporteArchivo ? 'Cambiar archivo' : 'Adjuntar archivo'}</span>
                </button>
                {soporteArchivo && (
                  <button
                    type="button"
                    onClick={() => {
                      setSoporteArchivo('');
                      setSoporteNombre('');
                    }}
                    className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <SignaturePad
              label="Firma del Médico"
              value={firmaMedico}
              onChange={setFirmaMedico}
            />
          </div>
        </form>

        <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => formRef.current?.requestSubmit()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A2958] hover:bg-[#123970] text-white text-xs font-bold shadow-sm cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Guardar Concepto</span>
          </button>
        </div>
      </div>
    </div>
  );
};
