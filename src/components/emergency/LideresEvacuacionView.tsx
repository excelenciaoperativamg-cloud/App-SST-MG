import React, { useEffect, useMemo, useState } from 'react';
import {
  Navigation,
  Users,
  ShieldAlert,
  ArrowLeft,
  CheckCircle2,
  MapPin,
  ClipboardCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { storageService } from '../../services/storageService';
import { BrigadistaConsolidado } from '../../types/brigada';

interface LideresEvacuacionViewProps {
  selectedSede: string;
  inspectionsCount: number;
  onGoToBrigada: () => void;
  onGoToInspecciones: () => void;
}

export const LideresEvacuacionView: React.FC<LideresEvacuacionViewProps> = ({
  selectedSede,
  inspectionsCount,
  onGoToBrigada,
  onGoToInspecciones,
}) => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const effectiveSede =
    !isAdmin && user?.siteId && user.siteId !== 'TODAS' ? user.siteId : selectedSede;

  const [lideres, setLideres] = useState<BrigadistaConsolidado[]>(() =>
    storageService
      .getBrigadaConsolidado(effectiveSede !== 'TODAS' ? effectiveSede : undefined)
      .filter((b) => b.rolBrigada === 'Líder de Evacuación')
  );

  useEffect(() => {
    const refresh = () => {
      setLideres(
        storageService
          .getBrigadaConsolidado(effectiveSede !== 'TODAS' ? effectiveSede : undefined)
          .filter((b) => b.rolBrigada === 'Líder de Evacuación')
      );
    };
    refresh();
    window.addEventListener('mg-sst-data-change', refresh);
    return () => window.removeEventListener('mg-sst-data-change', refresh);
  }, [effectiveSede]);

  const sedeResumen = useMemo(() => {
    const map = new Map<string, number>();
    lideres.forEach((l) => {
      map.set(l.sedeId, (map.get(l.sedeId) || 0) + 1);
    });
    return Array.from(map.entries());
  }, [lideres]);

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 text-[#0A2958] flex items-center justify-center shrink-0">
              <Navigation className="w-6 h-6 text-[#E60000]" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-black text-[#0A2958]">
                  Líderes de Evacuación
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Sección Activa
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1 max-w-2xl">
                Coordinación de evacuación por sede y área: verificación de salidas, barrido de zonas, conducción hacia puntos de encuentro y conteo de personal.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoToBrigada}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#E60000] hover:bg-red-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>Gestionar en Brigada</span>
            </button>
            <button
              type="button"
              onClick={onGoToInspecciones}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A2958] hover:bg-[#123970] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Inspecciones ({inspectionsCount})</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#0A2958]">
              <Navigation className="w-4 h-4 text-[#E60000]" />
              <span>Rutas y Salidas</span>
            </div>
            <p className="text-[11px] text-slate-600 leading-snug">
              Verificación de rutas despejadas, señalización visible y activación oportuna de alarma.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#0A2958]">
              <ClipboardCheck className="w-4 h-4 text-[#0A2958]" />
              <span>Barrido y Conteo</span>
            </div>
            <p className="text-[11px] text-slate-600 leading-snug">
              Inspección final de módulos, baños y oficinas antes de reportar área evacuada al COE.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#0A2958]">
              <MapPin className="w-4 h-4 text-emerald-600" />
              <span>Puntos de Encuentro</span>
            </div>
            <p className="text-[11px] text-slate-600 leading-snug">
              Control de asistencia por área y reporte inmediato de novedades o personas faltantes.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 overflow-hidden">
          <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0A2958]" />
              <span className="text-xs font-black text-[#0A2958]">
                Líderes de Evacuación Registrados ({lideres.length})
              </span>
            </div>
            {sedeResumen.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {sedeResumen.map(([sede, count]) => (
                  <span
                    key={sede}
                    className="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-[#0A2958]"
                  >
                    {sede}: {count}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Líder de Evacuación</th>
                  <th className="px-4 py-2.5">Sede</th>
                  <th className="px-4 py-2.5">Área / Cargo</th>
                  <th className="px-4 py-2.5">Celular</th>
                  <th className="px-4 py-2.5">Aptitud</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lideres.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500">
                      <Navigation className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                      <p className="font-bold text-slate-700">
                        No hay Líderes de Evacuación registrados en esta vista
                      </p>
                      <p className="text-[11px] mt-1">
                        Registra integrantes desde <strong>Brigada</strong> seleccionando el rol{' '}
                        <strong>"Líder de Evacuación"</strong> en su inscripción u hoja de vida.
                      </p>
                    </td>
                  </tr>
                ) : (
                  lideres.map((item) => (
                    <tr key={item.cedula} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <div className="font-bold text-[#0A2958]">{item.nombre}</div>
                        <div className="text-[11px] text-slate-500">C.C. {item.cedula}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-bold text-[#0A2958]">
                          {item.sedeId}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">
                        {item.area || 'N/A'} · {item.cargo || 'N/A'}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{item.celular || 'N/A'}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                            item.estadoAptitud === 'APTO'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : item.estadoAptitud === 'NO_APTO'
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>
                            {item.estadoAptitud === 'APTO'
                              ? 'Apto'
                              : item.estadoAptitud === 'NO_APTO'
                              ? 'No Apto'
                              : 'Pendiente'}
                          </span>
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
