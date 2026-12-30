import React, { useEffect, useMemo, useState } from 'react';
import { formatSedeShort } from '../../config/constants';
import {
  Plus,
  Search,
  FileText,
  Edit3,
  Trash2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Shield,
  Link2,
  Image as ImageIcon,
  Clock,
} from 'lucide-react';
import {
  EpccHojaVidaRecord,
  TipoEPCCAlturas,
  getUltimaInspeccionEPCC,
} from '../../types/alturas';
import { useAuth } from '../../context/AuthContext';
import { useSST } from '../../context/SSTContext';
import { storageService } from '../../services/storageService';
import { hvEpccPdfService } from '../../services/hvEpccPdfService';
import { GeneratedPdfResult } from '../../services/brigadaPdfService';
import { BrigadaPdfPreviewModal } from '../emergency/brigada/BrigadaPdfPreviewModal';
import { HVEPCCModal } from './HVEPCCModal';

interface HVEPCCViewProps {
  tipoEquipo: TipoEPCCAlturas;
}

const formatDateShort = (iso?: string): string => {
  const s = String(iso || '').trim();
  const match = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return s || '—';
};

export const HVEPCCView: React.FC<HVEPCCViewProps> = ({ tipoEquipo }) => {
  const { user, canEdit, canAdmin, activeSiteId } = useAuth();
  const { sedes } = useSST();
  const isArnes = tipoEquipo === 'arnes';
  const Icon = isArnes ? Shield : Link2;

  const [items, setItems] = useState<EpccHojaVidaRecord[]>(() =>
    storageService.getAlturasHVEpcc(tipoEquipo)
  );
  const [search, setSearch] = useState('');
  const [sedeFilter, setSedeFilter] = useState<string>(activeSiteId || 'TODAS');
  const [estadoFilter, setEstadoFilter] = useState<
    'TODOS' | 'EN_SERVICIO' | 'EN_CUARENTENA' | 'RETIRADO'
  >('TODOS');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [recordToEdit, setRecordToEdit] = useState<EpccHojaVidaRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EpccHojaVidaRecord | null>(null);
  const [pdfPreview, setPdfPreview] = useState<GeneratedPdfResult | null>(null);
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    const refresh = () => {
      setItems(storageService.getAlturasHVEpcc(tipoEquipo));
    };
    refresh();
    window.addEventListener('mg-sst-data-change', refresh);
    return () => window.removeEventListener('mg-sst-data-change', refresh);
  }, [tipoEquipo]);

  useEffect(() => {
    if (user?.role === 'admin' && activeSiteId) {
      setSedeFilter(activeSiteId);
    }
  }, [user?.role, activeSiteId]);

  const scopedItems = useMemo(() => {
    return items.filter((item) => {
      if (sedeFilter && sedeFilter !== 'TODAS') {
        const target = sedeFilter.trim().toUpperCase();
        const matches =
          String(item.sedeId || '').trim().toUpperCase() === target ||
          String(item.centroTrabajo || '').trim().toUpperCase().includes(target);
        if (!matches) return false;
      }
      return true;
    });
  }, [items, sedeFilter]);

  const stats = useMemo(() => {
    let enServicio = 0;
    let cuarentena = 0;
    let retirados = 0;
    scopedItems.forEach((hv) => {
      if (hv.estadoActual === 'EN_SERVICIO') enServicio += 1;
      else if (hv.estadoActual === 'EN_CUARENTENA') cuarentena += 1;
      else if (hv.estadoActual === 'RETIRADO') retirados += 1;
    });
    return { total: scopedItems.length, enServicio, cuarentena, retirados };
  }, [scopedItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedItems.filter((hv) => {
      if (estadoFilter !== 'TODOS' && hv.estadoActual !== estadoFilter) return false;
      if (!q) return true;
      return [
        hv.codigoInterno,
        hv.marcaFabricante,
        hv.referenciaModelo,
        hv.noSerie,
        hv.lote,
        hv.centroTrabajo,
        hv.sedeId,
        hv.proveedor,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [scopedItems, search, estadoFilter]);

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    storageService.deleteAlturasHVEpcc(deleteTarget.id, {
      email: user?.email || 'sistema',
      name: user?.displayName || 'Usuario SST',
    });
    setBanner({
      type: 'success',
      message: `Se eliminó la hoja de vida ${deleteTarget.codigoInterno || deleteTarget.id}.`,
    });
    setDeleteTarget(null);
  };

  const titleText = isArnes
    ? 'HV Arnés — Hoja de vida de arnés de cuerpo entero'
    : 'HV Eslinga — Hoja de vida de eslinga de posicionamiento';

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {banner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <span>{banner.message}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-[11px] underline cursor-pointer shrink-0"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: isArnes ? 'Total arneses' : 'Total eslingas',
            value: stats.total,
            tone: 'text-[#0A2958] bg-white border-slate-200',
            icon: Icon,
            iconCls: 'text-sky-600 bg-sky-50',
          },
          {
            label: 'En servicio',
            value: stats.enServicio,
            tone: 'text-emerald-800 bg-white border-emerald-200/80',
            icon: CheckCircle2,
            iconCls: 'text-emerald-600 bg-emerald-50',
          },
          {
            label: 'En cuarentena',
            value: stats.cuarentena,
            tone: 'text-amber-800 bg-white border-amber-200/80',
            icon: Clock,
            iconCls: 'text-amber-600 bg-amber-50',
          },
          {
            label: 'Retirados / baja',
            value: stats.retirados,
            tone: 'text-red-800 bg-white border-red-200/80',
            icon: XCircle,
            iconCls: 'text-red-600 bg-red-50',
          },
        ].map((kpi) => {
          const KpiIcon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className={`rounded-xl border p-4 shadow-2xs flex items-center justify-between gap-3 ${kpi.tone}`}
            >
              <div>
                <p className="text-[11px] font-semibold text-slate-500">{kpi.label}</p>
                <p className="text-2xl font-black mt-0.5 tabular-nums">{kpi.value}</p>
              </div>
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${kpi.iconCls}`}
              >
                <KpiIcon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Toolbar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-[#0A2958]">{titleText}</h2>
            <p className="text-xs text-slate-500">
              Identificación, fotos, ficha técnica, criterios de inspección, historial de inspecciones periódicas, limpieza, novedades y exportación PDF.
            </p>
          </div>
          {canEdit() && (
            <button
              type="button"
              onClick={() => {
                setRecordToEdit(null);
                setIsModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#008C56] hover:bg-[#007346] px-4 py-2.5 text-xs font-bold text-white shadow-sm cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{isArnes ? 'Nuevo arnés' : 'Nueva eslinga'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-1">
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por código interno, marca, referencia, lote o serie..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-[#008C56] focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={sedeFilter}
              onChange={(e) => setSedeFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:bg-white focus:border-[#008C56] focus:outline-none"
            >
              <option value="TODAS">Todas las sedes</option>
              {sedes.map((s) => (
                <option key={s.id} value={s.codigo}>
                  {formatSedeShort(s.codigo)}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={estadoFilter}
              onChange={(e) =>
                setEstadoFilter(
                  e.target.value as
                    | 'TODOS'
                    | 'EN_SERVICIO'
                    | 'EN_CUARENTENA'
                    | 'RETIRADO'
                )
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:bg-white focus:border-[#008C56] focus:outline-none"
            >
              <option value="TODOS">Todos los estados</option>
              <option value="EN_SERVICIO">En servicio</option>
              <option value="EN_CUARENTENA">En cuarentena</option>
              <option value="RETIRADO">Retirado / dado de baja</option>
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {filteredItems.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-sky-50 border border-sky-200 text-sky-600 flex items-center justify-center mx-auto">
              <Icon className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#0A2958]">
                {items.length === 0
                  ? `Aún no hay hojas de vida de ${isArnes ? 'arnés' : 'eslinga'} registradas`
                  : 'No se encontraron registros con los filtros actuales'}
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                {items.length === 0
                  ? 'Crea la primera hoja de vida con su identificación, fotografías, ficha técnica y seguimiento de inspecciones.'
                  : 'Prueba ajustando el término de búsqueda o los filtros de sede y estado.'}
              </p>
            </div>
            {items.length === 0 && canEdit() && (
              <button
                type="button"
                onClick={() => {
                  setRecordToEdit(null);
                  setIsModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#008C56] hover:bg-[#007346] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isArnes ? 'Registrar primer arnés' : 'Registrar primera eslinga'}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#0A2958] text-white text-[11px] font-bold">
                  <th className="px-4 py-3 whitespace-nowrap">Código</th>
                  <th className="px-4 py-3 whitespace-nowrap">Foto</th>
                  <th className="px-4 py-3 whitespace-nowrap">Marca / Modelo</th>
                  <th className="px-4 py-3 whitespace-nowrap">Sede / Centro</th>
                  <th className="px-4 py-3 whitespace-nowrap">Lote / Serie</th>
                  <th className="px-4 py-3 whitespace-nowrap">Última inspección</th>
                  <th className="px-4 py-3 whitespace-nowrap">Estado</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredItems.map((hv) => {
                  const last = getUltimaInspeccionEPCC(hv);
                  const thumb = hv.fotoEquipo || hv.fotoEtiqueta;
                  return (
                    <tr key={hv.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 font-black text-[#0A2958] whitespace-nowrap">
                        {hv.codigoInterno || '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={hv.codigoInterno}
                            className="w-10 h-10 rounded-lg object-cover border border-slate-200 bg-white"
                          />
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                            <ImageIcon className="w-3.5 h-3.5" />
                            Sin foto
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">
                          {hv.marcaFabricante || '—'}
                          {hv.referenciaModelo ? ` · ${hv.referenciaModelo}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {hv.descripcionComercial || hv.tallaOLongitud || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-700">
                          {hv.sedeId || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {hv.centroTrabajo || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-slate-700">{hv.lote || '—'}</div>
                        {hv.noSerie && (
                          <div className="text-[11px] text-slate-500">
                            Serie: {hv.noSerie}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-700">
                          {formatDateShort(last?.fecha)}
                        </div>
                        {last?.resultado && (
                          <div
                            className={`text-[10px] font-bold ${
                              last.resultado === 'C'
                                ? 'text-emerald-700'
                                : 'text-red-700'
                            }`}
                          >
                            {last.resultado === 'C' ? 'Cumple' : 'No cumple'}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {hv.estadoActual === 'EN_SERVICIO' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            En servicio
                          </span>
                        ) : hv.estadoActual === 'EN_CUARENTENA' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
                            <Clock className="w-3.5 h-3.5" />
                            Cuarentena
                          </span>
                        ) : hv.estadoActual === 'RETIRADO' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-[11px] font-bold text-red-700">
                            <XCircle className="w-3.5 h-3.5" />
                            Retirado
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => setPdfPreview(await hvEpccPdfService.generatePdf(hv))}
                            title="Ver y descargar PDF"
                            className="p-1.5 rounded-lg text-[#008C56] hover:bg-emerald-50 cursor-pointer"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          {canEdit() && (
                            <button
                              type="button"
                              onClick={() => {
                                setRecordToEdit(hv);
                                setIsModalOpen(true);
                              }}
                              title="Editar hoja de vida"
                              className="p-1.5 rounded-lg text-[#0A2958] hover:bg-blue-50 cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {(canAdmin() || canEdit()) && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(hv)}
                              title="Eliminar hoja de vida"
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      <HVEPCCModal
        isOpen={isModalOpen}
        tipoEquipo={tipoEquipo}
        onClose={() => setIsModalOpen(false)}
        recordToEdit={recordToEdit}
        defaultSedeId={sedeFilter}
        onSaved={(saved) =>
          setBanner({
            type: 'success',
            message: recordToEdit
              ? `Hoja de vida ${saved.codigoInterno} actualizada correctamente.`
              : `Hoja de vida ${saved.codigoInterno} creada correctamente.`,
          })
        }
        onPreviewPdf={(pdf) => setPdfPreview(pdf)}
      />

      {/* PDF Preview */}
      <BrigadaPdfPreviewModal
        pdfResult={pdfPreview}
        onClose={() => setPdfPreview(null)}
        subtitle={`Hoja de Vida de ${isArnes ? 'Arnés de cuerpo entero' : 'Eslinga de posicionamiento'}`}
      />

      {/* Delete confirm */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  ¿Eliminar hoja de vida?
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Se eliminará permanentemente la hoja de vida{' '}
                  <strong>{deleteTarget.codigoInterno || deleteTarget.id}</strong> y su historial.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-xl bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
