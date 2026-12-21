import React, { useEffect, useMemo, useState } from 'react';
import { formatSedeShort } from '../../../config/constants';
import {
  X,
  Search,
  PackageCheck,
  UserCheck,
  AlertCircle,
  Save,
} from 'lucide-react';
import { BrigadaBotiquinIncentivo } from '../../../types/brigada';
import { CATALOGO_AREAS } from '../../../types/epp';
import { useAuth } from '../../../context/AuthContext';
import { useSST } from '../../../context/SSTContext';
import { storageService } from '../../../services/storageService';

interface BrigadaBotiquinIncentivoModalProps {
  isOpen: boolean;
  onClose: () => void;
  recordToEdit?: BrigadaBotiquinIncentivo | null;
  nextNumeroItem?: number;
  onSaved: (saved: BrigadaBotiquinIncentivo) => void;
}

const ESTADO_BOTIQUIN_OPTIONS = [
  'Completo',
  'Bueno',
  'Regular',
  'Incompleto',
  'Requiere Reposición',
  'Nuevo',
  'No Aplica',
];

const KIT_ITEM_SUGGESTIONS = [
  'SI',
  'NO',
  'Entregado',
  'Pendiente',
  'Bueno',
  'Requiere cambio',
  'No Aplica',
];

export const BrigadaBotiquinIncentivoModal: React.FC<BrigadaBotiquinIncentivoModalProps> = ({
  isOpen,
  onClose,
  recordToEdit,
  nextNumeroItem = 1,
  onSaved,
}) => {
  const { user, activeSiteId } = useAuth();
  const { workers, sedes } = useSST();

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

  const brigadistasPool = useMemo(() => {
    return storageService.getBrigadaConsolidado(scopedSiteId || undefined);
  }, [scopedSiteId, isOpen]);

  const scopedWorkers = useMemo(() => {
    if (!scopedSiteId) return workers;
    return workers.filter(
      (w) => String(w.sedeId || '').trim().toUpperCase() === scopedSiteId.toUpperCase()
    );
  }, [workers, scopedSiteId]);

  const [lookupQuery, setLookupQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [numeroItem, setNumeroItem] = useState<string>(String(nextNumeroItem));
  const [sedeId, setSedeId] = useState<string>(scopedSiteId || availableSedes[0]?.id || 'MG-MG');
  const [fechaEntrega, setFechaEntrega] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [cedula, setCedula] = useState<string>('');
  const [nombresApellidos, setNombresApellidos] = useState<string>('');
  const [area, setArea] = useState<string>('');
  const [estadoBotiquin, setEstadoBotiquin] = useState<string>('Completo');
  const [tapabocas, setTapabocas] = useState<string>('SI');
  const [monogafas, setMonogafas] = useState<string>('SI');
  const [guantesVaqueta, setGuantesVaqueta] = useState<string>('SI');
  const [guanteQuirurgico, setGuanteQuirurgico] = useState<string>('SI');
  const [silbato, setSilbato] = useState<string>('SI');
  const [libreta, setLibreta] = useState<string>('SI');
  const [observaciones, setObservaciones] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setLookupQuery('');
    setShowSuggestions(false);

    if (recordToEdit) {
      setNumeroItem(String(recordToEdit.numeroItem || 1));
      setSedeId(recordToEdit.sedeId || scopedSiteId || availableSedes[0]?.id || 'MG-MG');
      setFechaEntrega(recordToEdit.fechaEntrega || new Date().toISOString().split('T')[0]);
      setCedula(recordToEdit.cedula || '');
      setNombresApellidos(recordToEdit.nombresApellidos || '');
      setArea(recordToEdit.area || '');
      setEstadoBotiquin(recordToEdit.estadoBotiquin || 'Completo');
      setTapabocas(recordToEdit.tapabocas || '');
      setMonogafas(recordToEdit.monogafas || '');
      setGuantesVaqueta(recordToEdit.guantesVaqueta || '');
      setGuanteQuirurgico(recordToEdit.guanteQuirurgico || '');
      setSilbato(recordToEdit.silbato || '');
      setLibreta(recordToEdit.libreta || '');
      setObservaciones(recordToEdit.observaciones || '');
    } else {
      setNumeroItem(String(nextNumeroItem));
      setSedeId(scopedSiteId || availableSedes[0]?.id || 'MG-MG');
      setFechaEntrega(new Date().toISOString().split('T')[0]);
      setCedula('');
      setNombresApellidos('');
      setArea('');
      setEstadoBotiquin('Completo');
      setTapabocas('SI');
      setMonogafas('SI');
      setGuantesVaqueta('SI');
      setGuanteQuirurgico('SI');
      setSilbato('SI');
      setLibreta('SI');
      setObservaciones('');
    }
  }, [isOpen, recordToEdit, nextNumeroItem, scopedSiteId, availableSedes]);

  const personSuggestions = useMemo(() => {
    const q = lookupQuery.trim().toLowerCase();
    const merged = new Map<
      string,
      { key: string; nombre: string; cedula: string; area: string; sedeId: string; isBrigadista: boolean }
    >();

    brigadistasPool.forEach((b) => {
      const k = (b.cedula && b.cedula !== 'S/N' ? b.cedula : b.nombre).toUpperCase();
      merged.set(k, {
        key: k,
        nombre: b.nombre,
        cedula: b.cedula !== 'S/N' ? b.cedula : '',
        area: b.area === 'Sin área' ? '' : b.area,
        sedeId: b.sedeId,
        isBrigadista: true,
      });
    });

    scopedWorkers.forEach((w) => {
      const k = String(w.cedula || w.nombre).toUpperCase();
      if (!merged.has(k)) {
        merged.set(k, {
          key: k,
          nombre: w.nombre,
          cedula: w.cedula,
          area: w.area || '',
          sedeId: w.sedeId,
          isBrigadista: false,
        });
      }
    });

    const list = Array.from(merged.values());
    if (!q) return list.slice(0, 10);
    return list
      .filter(
        (p) =>
          p.nombre.toLowerCase().includes(q) ||
          p.cedula.toLowerCase().includes(q) ||
          p.area.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [lookupQuery, brigadistasPool, scopedWorkers]);

  const applyAllKitValue = (val: string) => {
    setTapabocas(val);
    setMonogafas(val);
    setGuantesVaqueta(val);
    setGuanteQuirurgico(val);
    setSilbato(val);
    setLibreta(val);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!nombresApellidos.trim()) {
      setErrorMsg('Por favor ingresa los Nombres y Apellidos.');
      return;
    }
    if (!area.trim()) {
      setErrorMsg('Por favor indica el Área.');
      return;
    }
    if (!estadoBotiquin.trim()) {
      setErrorMsg('Por favor indica el Estado del Botiquín.');
      return;
    }

    const parsedNum = Math.max(1, parseInt(numeroItem, 10) || nextNumeroItem);
    const saved = storageService.saveBrigadaBotiquinIncentivo(
      {
        id: recordToEdit?.id || `bot-inc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        numeroItem: parsedNum,
        sedeId: scopedSiteId || sedeId,
        cedula: cedula.trim() || undefined,
        nombresApellidos: nombresApellidos.trim(),
        area: area.trim(),
        estadoBotiquin: estadoBotiquin.trim(),
        tapabocas: tapabocas.trim() || 'NO',
        monogafas: monogafas.trim() || 'NO',
        guantesVaqueta: guantesVaqueta.trim() || 'NO',
        guanteQuirurgico: guanteQuirurgico.trim() || 'NO',
        silbato: silbato.trim() || 'NO',
        libreta: libreta.trim() || 'NO',
        fechaEntrega,
        observaciones: observaciones.trim() || undefined,
        createdAt: recordToEdit?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: recordToEdit?.createdBy || user?.email || 'sst@mgconsultores.com',
      },
      {
        email: user?.email || 'sst@mgconsultores.com',
        name: user?.displayName || 'Responsable SST',
      }
    );

    onSaved(saved);
  };

  if (!isOpen) return null;

  const areaSuggestions = Array.from(
    new Set([...storageService.getAreas(), ...CATALOGO_AREAS])
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-200">
        {/* Header con estilo corporativo y título del formato */}
        <div className="bg-gradient-to-r from-[#0A2958] via-[#0070C0] to-[#0A2958] text-white p-5 flex items-start justify-between border-b-2 border-[#E60000]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center border border-white/25 shrink-0">
              <PackageCheck className="w-6 h-6 text-white" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider bg-white text-[#0A2958] px-2.5 py-0.5 rounded-full">
                Brigada de Emergencias
              </span>
              <h2 className="text-base sm:text-lg font-black text-white mt-1 uppercase tracking-wide">
                {recordToEdit
                  ? 'Editar Entrega de Botiquín e Incentivo'
                  : 'Entrega de Botiquín e Incentivo'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto text-xs">
          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Buscador rápido de brigadista o trabajador */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 space-y-2 relative">
            <label className="font-bold text-[#0A2958] flex items-center gap-1.5">
              <Search className="w-4 h-4 text-[#0070C0]" />
              <span>Buscar Brigadista o Trabajador (Opcional — autocompleta datos)</span>
            </label>
            <input
              type="text"
              value={lookupQuery}
              onFocus={() => setShowSuggestions(true)}
              onChange={(e) => {
                setLookupQuery(e.target.value);
                setShowSuggestions(true);
              }}
              placeholder="Escribe nombre, cédula o área para cargar automáticamente..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
            />

            {showSuggestions && personSuggestions.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white shadow-lg max-h-44 overflow-y-auto divide-y divide-slate-100">
                {personSuggestions.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => {
                      setNombresApellidos(p.nombre);
                      setCedula(p.cedula);
                      if (p.area) setArea(p.area);
                      if (p.sedeId && !scopedSiteId) setSedeId(p.sedeId);
                      setLookupQuery('');
                      setShowSuggestions(false);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-blue-50 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <UserCheck className="w-3.5 h-3.5 text-[#0A2958] shrink-0" />
                      <span className="font-bold text-slate-800 truncate">{p.nombre}</span>
                      {p.cedula && (
                        <span className="text-[11px] text-slate-500 shrink-0">
                          C.C. {p.cedula}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {p.isBrigadista && (
                        <span className="rounded bg-orange-50 border border-orange-200 px-1.5 py-0.5 text-[10px] font-bold text-[#EA580C]">
                          Brigadista
                        </span>
                      )}
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-[#0A2958]">
                        {p.sedeId}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Datos principales del formato */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="bot-num" className="block font-bold text-[#0A2958] mb-1">
                N° <span className="text-[#E60000]">*</span>
              </label>
              <input
                id="bot-num"
                type="number"
                min={1}
                value={numeroItem}
                onChange={(e) => setNumeroItem(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold text-center text-[#0A2958] focus:ring-2 focus:ring-[#0A2958]"
                required
              />
            </div>

            <div className="sm:col-span-5">
              <label htmlFor="bot-nombres" className="block font-bold text-[#0A2958] mb-1">
                NOMBRES Y APELLIDOS <span className="text-[#E60000]">*</span>
              </label>
              <input
                id="bot-nombres"
                type="text"
                value={nombresApellidos}
                onChange={(e) => setNombresApellidos(e.target.value)}
                placeholder="Nombres y apellidos completos"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 focus:ring-2 focus:ring-[#0A2958]"
                required
              />
            </div>

            <div className="sm:col-span-5">
              <label htmlFor="bot-area" className="block font-bold text-[#0A2958] mb-1">
                AREA <span className="text-[#E60000]">*</span>
              </label>
              <input
                id="bot-area"
                type="text"
                list="botiquin-areas-list"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="Ej. Poscosecha, MIPE, Administración..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 focus:ring-2 focus:ring-[#0A2958]"
                required
              />
              <datalist id="botiquin-areas-list">
                {areaSuggestions.map((a) => (
                  <option key={a} value={a} />
                ))}
              </datalist>
            </div>

            <div className="sm:col-span-4">
              <label htmlFor="bot-estado" className="block font-bold text-[#0A2958] mb-1">
                ESTADO DEL BOTIQUIN <span className="text-[#E60000]">*</span>
              </label>
              <input
                id="bot-estado"
                type="text"
                list="botiquin-estados-list"
                value={estadoBotiquin}
                onChange={(e) => setEstadoBotiquin(e.target.value)}
                placeholder="Ej. Completo, Bueno, Incompleto..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-800 focus:ring-2 focus:ring-[#0A2958]"
                required
              />
              <datalist id="botiquin-estados-list">
                {ESTADO_BOTIQUIN_OPTIONS.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </div>

            <div className="sm:col-span-4">
              <label htmlFor="bot-sede" className="block font-bold text-[#0A2958] mb-1">
                Sede
              </label>
              <select
                id="bot-sede"
                value={scopedSiteId || sedeId}
                disabled={Boolean(scopedSiteId)}
                onChange={(e) => setSedeId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-800 disabled:bg-slate-100"
              >
                {availableSedes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {formatSedeShort(s.codigo)}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4">
              <label htmlFor="bot-fecha" className="block font-bold text-[#0A2958] mb-1">
                Fecha de Entrega
              </label>
              <input
                id="bot-fecha"
                type="date"
                value={fechaEntrega}
                onChange={(e) => setFechaEntrega(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 focus:ring-2 focus:ring-[#0A2958]"
              />
            </div>
          </div>

          {/* Dotación del Botiquín e Incentivo */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <span className="font-black text-[#0A2958] uppercase tracking-wide">
                Elementos Entregados (Botiquín e Incentivo)
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyAllKitValue('SI')}
                  className="rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800 cursor-pointer"
                >
                  Marcar todos: SI
                </button>
                <button
                  type="button"
                  onClick={() => applyAllKitValue('Entregado')}
                  className="rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 text-[11px] font-bold text-[#0A2958] cursor-pointer"
                >
                  Marcar todos: Entregado
                </button>
              </div>
            </div>

            <datalist id="kit-entrega-opciones">
              {KIT_ITEM_SUGGESTIONS.map((opt) => (
                <option key={opt} value={opt} />
              ))}
            </datalist>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { id: 'kit-tapabocas', label: 'TAPABOCAS', value: tapabocas, setter: setTapabocas },
                { id: 'kit-monogafas', label: 'MONOGAFAS', value: monogafas, setter: setMonogafas },
                {
                  id: 'kit-vaqueta',
                  label: 'GUANTES DE VAQUETA',
                  value: guantesVaqueta,
                  setter: setGuantesVaqueta,
                },
                {
                  id: 'kit-quirurgico',
                  label: 'GUANTE QUIRURGICO',
                  value: guanteQuirurgico,
                  setter: setGuanteQuirurgico,
                },
                { id: 'kit-silbato', label: 'SILBATO', value: silbato, setter: setSilbato },
                { id: 'kit-libreta', label: 'LIBRETA', value: libreta, setter: setLibreta },
              ].map((field) => (
                <div key={field.id} className="bg-white rounded-lg border border-slate-200 p-2.5">
                  <label htmlFor={field.id} className="block font-bold text-[#0A2958] mb-1">
                    {field.label}
                  </label>
                  <input
                    id={field.id}
                    type="text"
                    list="kit-entrega-opciones"
                    value={field.value}
                    onChange={(e) => field.setter(e.target.value)}
                    placeholder="SI / NO / Entregado / Cantidad..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Observaciones */}
          <div>
            <label htmlFor="bot-obs" className="block font-bold text-[#0A2958] mb-1">
              Observaciones (Opcional):
            </label>
            <textarea
              id="bot-obs"
              rows={2}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Notas adicionales sobre la entrega, reposiciones o incentivos..."
              className="w-full rounded-lg border border-slate-200 p-2.5 text-slate-800 focus:ring-2 focus:ring-[#0A2958]"
            />
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-[#0070C0] hover:bg-[#0A2958] px-5 py-2 text-xs font-bold text-white shadow-md cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{recordToEdit ? 'Actualizar Entrega' : 'Guardar Entrega'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
