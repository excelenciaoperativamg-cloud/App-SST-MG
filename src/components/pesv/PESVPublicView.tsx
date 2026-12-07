import React, { useEffect, useState } from 'react';
import { Car, CheckCircle2, Search, AlertTriangle, ArrowLeft, ShieldCheck } from 'lucide-react';
import { MGLogo } from '../common/MGLogo';
import {
  PESV_CHECKS,
  PesvPublicSearchResult,
  PesvPublicVehicleData,
  decodeVehicleQrPayload,
  formatPesvDate,
  isNoPlateVehicleType,
  pesvService,
} from '../../services/pesvSupabaseService';

interface PESVPublicViewProps {
  mode: 'vehicle' | 'ticket';
  initialVehicleId?: string;
}

export const PESVPublicView: React.FC<PESVPublicViewProps> = ({
  mode: initialMode,
  initialVehicleId,
}) => {
  const [mode, setMode] = useState<'vehicle' | 'ticket'>(initialMode);
  const [vehicleId, setVehicleId] = useState<string | undefined>(initialVehicleId);

  // Public vehicle state
  const [vehicle, setVehicle] = useState<PesvPublicVehicleData | null>(null);
  const [loadingVehicle, setLoadingVehicle] = useState(false);
  const [vehicleError, setVehicleError] = useState<string | null>(null);

  // Public vehicle search state (when ?comparendo=publico without vehiculo)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PesvPublicSearchResult[]>([]);
  const [searchStatus, setSearchStatus] = useState('');
  const [searching, setSearching] = useState(false);

  // Public ticket form state
  const [fecha, setFecha] = useState(() => new Date().toISOString().slice(0, 10));
  const [hora, setHora] = useState(() => new Date().toTimeString().slice(0, 5));
  const [lugar, setLugar] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [checksState, setChecksState] = useState<Record<number, string>>(() =>
    Object.fromEntries(PESV_CHECKS.map((_, i) => [i, 'No aplica']))
  );
  const [submitting, setSubmitting] = useState(false);
  const [ticketStatus, setTicketStatus] = useState<string | null>(null);
  const [submittedConsecutivo, setSubmittedConsecutivo] = useState<string | null>(null);

  const fetchVehicle = React.useCallback(
    async (targetId: string) => {
      setLoadingVehicle(true);
      setVehicleError(null);
      const params = new URLSearchParams(window.location.search);
      const fallback = decodeVehicleQrPayload(params.get('d'), targetId);
      try {
        const data = await pesvService.getPublicVehicle(targetId, fallback);
        if (!data) {
          setVehicleError(
            'No fue posible consultar este vehículo. Verifica el QR o comunícate con MG.'
          );
        } else {
          setVehicle(data);
        }
      } catch {
        if (fallback) {
          setVehicle(fallback);
        } else {
          setVehicleError(
            'No fue posible consultar este vehículo. Verifica el QR o comunícate con MG.'
          );
        }
      } finally {
        setLoadingVehicle(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!vehicleId) {
      setVehicle(null);
      return;
    }
    fetchVehicle(vehicleId);
  }, [vehicleId, fetchVehicle]);

  const handlePublicSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 3) {
      setSearchStatus('Escribe al menos 3 caracteres.');
      return;
    }
    setSearching(true);
    setSearchStatus('Buscando...');
    try {
      const results = await pesvService.searchPublicVehicles(q);
      setSearchResults(results);
      setSearchStatus(
        results.length
          ? 'Selecciona el vehículo correcto:'
          : 'No encontramos vehículos con esa placa o código.'
      );
    } catch (err: any) {
      setSearchStatus(`No fue posible realizar la búsqueda. ${err.message || ''}`);
    } finally {
      setSearching(false);
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicleId) return;
    const responses = Object.fromEntries(
      PESV_CHECKS.map((q, i) => [q, checksState[i] || 'No aplica'])
    );
    const findings = PESV_CHECKS.filter((_, i) => checksState[i] === 'No cumple');
    if (findings.length === 0) {
      setTicketStatus('Marca al menos un incumplimiento para registrar el comparendo.');
      return;
    }

    setSubmitting(true);
    setTicketStatus(null);
    try {
      const consecutivo = await pesvService.submitPublicTicket(
        {
          p_vehiculo_id: vehicleId,
          p_fecha: fecha,
          p_hora: hora,
          p_lugar: lugar.trim(),
          p_observaciones: observaciones.trim(),
          p_respuestas: responses,
          p_hallazgos: findings,
        },
        vehicle
      );
      setSubmittedConsecutivo(consecutivo);
    } catch (err: any) {
      setTicketStatus(`No fue posible registrar: ${err.message || 'Error inesperado'}`);
    } finally {
      setSubmitting(false);
    }
  };

  const isInternal = vehicle ? isNoPlateVehicleType(vehicle.tipo) : false;

  return (
    <div className="min-h-screen bg-slate-100 py-8 px-4 flex flex-col items-center justify-center">
      <div
        className={`w-full ${
          mode === 'ticket' && vehicle ? 'max-w-3xl' : 'max-w-md'
        } bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden`}
      >
        <div className="bg-[#0A2958] px-6 py-4 flex items-center justify-between border-b-4 border-[#E60000]">
          <MGLogo size="sm" variant="dark" showSubtitle={false} />
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
            MG MOVILIDAD SEGURA
          </span>
        </div>

        <div className="p-6 space-y-5">
          {mode === 'vehicle' && (
            <>
              <div>
                <h1 className="text-xl font-black text-[#0A2958] flex items-center gap-2">
                  <Car className="w-5 h-5 text-[#E60000]" />
                  <span>Consulta de vehículo</span>
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Plan Estratégico de Seguridad Vial · MG CONSULTORES S.A.S.
                </p>
              </div>

              {loadingVehicle ? (
                <div className="py-8 text-center text-xs text-slate-600">
                  Consultando información actual del vehículo...
                </div>
              ) : vehicleError || !vehicle ? (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{vehicleError || 'Vehículo no encontrado.'}</span>
                  </div>
                  {vehicleId && (
                    <button
                      type="button"
                      onClick={() => fetchVehicle(vehicleId)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-red-200 text-red-700 font-bold hover:bg-red-100 cursor-pointer"
                    >
                      Reintentar consulta
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl bg-[#0A2958] text-white px-4 py-3 text-center">
                    <div className="text-[10px] uppercase tracking-wider text-slate-300 font-bold">
                      Identificación Vehicular
                    </div>
                    <div className="text-2xl font-black tracking-wide font-mono mt-0.5">
                      {vehicle.identificacion}
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100 text-xs border border-slate-200 rounded-xl px-4">
                    <div className="py-2.5 flex justify-between gap-2">
                      <span className="text-slate-500 font-medium">Tipo</span>
                      <span className="font-bold text-slate-900">{vehicle.tipo}</span>
                    </div>
                    <div className="py-2.5 flex justify-between gap-2">
                      <span className="text-slate-500 font-medium">Responsable</span>
                      <span className="font-bold text-slate-900 text-right">
                        {vehicle.responsable || 'No registrado'}
                      </span>
                    </div>
                    <div className="py-2.5 flex justify-between gap-2">
                      <span className="text-slate-500 font-medium">Área</span>
                      <span className="font-semibold text-slate-800">{vehicle.area || '—'}</span>
                    </div>
                    <div className="py-2.5 flex justify-between gap-2">
                      <span className="text-slate-500 font-medium">Sede</span>
                      <span className="font-bold text-[#0A2958]">{vehicle.sede || '—'}</span>
                    </div>
                    {isInternal ? (
                      <div className="py-2.5 text-slate-600 text-[11px]">
                        Este vehículo no requiere registro de SOAT ni tecnomecánica.
                      </div>
                    ) : (
                      <>
                        <div className="py-2.5 flex justify-between gap-2">
                          <span className="text-slate-500 font-medium">SOAT</span>
                          <span className="font-semibold text-slate-800 tabular-nums">
                            {formatPesvDate(vehicle.soat_vencimiento)}
                          </span>
                        </div>
                        <div className="py-2.5 flex justify-between gap-2">
                          <span className="text-slate-500 font-medium">Tecnomecánica</span>
                          <span className="font-semibold text-slate-800 tabular-nums">
                            {formatPesvDate(vehicle.tecnomecanica_vencimiento)}
                          </span>
                        </div>
                      </>
                    )}
                  </div>

                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Información consultada en línea. Los datos se actualizan cuando MG modifica el registro; no es necesario reimprimir el QR.
                  </p>

                  <button
                    type="button"
                    onClick={() => {
                      setMode('ticket');
                      setSubmittedConsecutivo(null);
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#E60000] hover:bg-red-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
                  >
                    Registrar comparendo educativo
                  </button>
                </div>
              )}
            </>
          )}

          {mode === 'ticket' && !vehicleId && (
            <>
              <div>
                <h1 className="text-xl font-black text-[#0A2958] flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#E60000]" />
                  <span>Comparendo educativo</span>
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Busca el vehículo por placa o código interno MG para continuar.
                </p>
              </div>

              <form onSubmit={handlePublicSearch} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Placa o código MG
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="search"
                      minLength={3}
                      required
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Ej. ABC123 o MG-BIC-001"
                      className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={searching}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#0A2958] hover:bg-[#123e80] text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {searching ? 'Buscando...' : 'Buscar vehículo'}
                </button>

                {searchStatus && (
                  <p className="text-xs text-slate-600 font-medium">{searchStatus}</p>
                )}
              </form>

              {searchResults.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  {searchResults.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => {
                        setVehicleId(res.id);
                        setSubmittedConsecutivo(null);
                      }}
                      className="w-full text-left p-3 rounded-xl border border-slate-200 hover:border-[#0A2958] hover:bg-blue-50/40 transition-colors cursor-pointer"
                    >
                      <div className="text-sm font-black text-[#0A2958] font-mono">
                        {res.identificacion}
                      </div>
                      <div className="text-[11px] text-slate-500">{res.tipo}</div>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {mode === 'ticket' && vehicleId && (
            <>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h1 className="text-xl font-black text-[#0A2958]">Comparendo educativo</h1>
                  {vehicle && (
                    <p className="text-xs text-slate-600 mt-0.5">
                      Vehículo: <strong className="text-slate-900">{vehicle.identificacion}</strong> · {vehicle.tipo} ·{' '}
                      <strong>{vehicle.responsable}</strong> · Sede {vehicle.sede}
                    </p>
                  )}
                </div>
                {!initialVehicleId && (
                  <button
                    type="button"
                    onClick={() => {
                      setVehicleId(undefined);
                      setVehicle(null);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#0A2958] hover:underline cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Cambiar</span>
                  </button>
                )}
              </div>

              {loadingVehicle ? (
                <div className="py-8 text-center text-xs text-slate-600">
                  Consultando vehículo...
                </div>
              ) : vehicleError || !vehicle ? (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                  {vehicleError || 'Vehículo no encontrado. Regresa e intenta buscar por placa o código MG.'}
                </div>
              ) : submittedConsecutivo ? (
                <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                  <h2 className="text-lg font-black text-emerald-900">Comparendo registrado</h2>
                  <p className="text-xs text-emerald-800">
                    Consecutivo: <strong className="font-mono text-sm">{submittedConsecutivo}</strong>
                  </p>
                  <p className="text-xs text-emerald-700">
                    El registro quedó enviado a MG MOVILIDAD SEGURA.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmitTicket} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Fecha *
                      </label>
                      <input
                        type="date"
                        required
                        value={fecha}
                        onChange={(e) => setFecha(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Hora *
                      </label>
                      <input
                        type="time"
                        required
                        value={hora}
                        onChange={(e) => setHora(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Lugar de la novedad *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={250}
                        value={lugar}
                        onChange={(e) => setLugar(e.target.value)}
                        placeholder="Ej. Portería principal"
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Observaciones
                    </label>
                    <textarea
                      rows={2}
                      maxLength={3000}
                      value={observaciones}
                      onChange={(e) => setObservaciones(e.target.value)}
                      placeholder="Describe brevemente la novedad observada..."
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                    />
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-[#0A2958]">
                      Lista de verificación
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[38vh] overflow-y-auto pr-1">
                      {PESV_CHECKS.map((q, idx) => (
                        <div
                          key={q}
                          className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5"
                        >
                          <label className="block text-[11px] font-semibold text-slate-800 leading-snug">
                            {q}
                          </label>
                          <select
                            value={checksState[idx] || 'No aplica'}
                            onChange={(e) =>
                              setChecksState((prev) => ({ ...prev, [idx]: e.target.value }))
                            }
                            className={`w-full px-2.5 py-1.5 text-xs font-bold rounded-lg border focus:outline-none focus:ring-2 focus:ring-[#0A2958] ${
                              checksState[idx] === 'No cumple'
                                ? 'bg-red-50 border-red-300 text-red-800'
                                : checksState[idx] === 'Cumple'
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                : 'bg-white border-slate-300 text-slate-700'
                            }`}
                          >
                            <option value="No aplica">No aplica</option>
                            <option value="Cumple">Cumple</option>
                            <option value="No cumple">No cumple</option>
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>

                  {ticketStatus && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
                      {ticketStatus}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#E60000] hover:bg-red-700 text-white text-xs font-bold shadow-md transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? 'Registrando...' : 'Registrar comparendo'}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
