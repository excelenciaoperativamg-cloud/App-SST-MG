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
  Clock,
  AlertTriangle,
  HardHat,
  Image as ImageIcon,
  BookOpen,
  FileSpreadsheet,
  ClipboardCheck,
} from 'lucide-react';
import {
  EscaleraHojaVida,
  getUltimaInspeccionEscalera,
} from '../../types/alturas';
import { useAuth } from '../../context/AuthContext';
import { useSST } from '../../context/SSTContext';
import { storageService } from '../../services/storageService';
import { hvEscalerasPdfService } from '../../services/hvEscalerasPdfService';
import { GeneratedPdfResult } from '../../services/brigadaPdfService';
import { BrigadaPdfPreviewModal } from '../emergency/brigada/BrigadaPdfPreviewModal';
import { HVEscaleraModal } from './HVEscaleraModal';
import { EspecificacionesTecnicasEscalera } from './EspecificacionesTecnicasEscalera';
import { InspeccionesEscaleraView } from './InspeccionesEscaleraView';

const formatDateShort = (iso?: string): string => {
  const s = String(iso || '').trim();
  const match = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return s || '—';
};

export const HVEscalerasView: React.FC = () => {
  const { user, canEdit, canAdmin, activeSiteId } = useAuth();
  const { sedes } = useSST();

  const isAdmin = user?.role === 'admin';
  const lockedSede =
    !isAdmin && user?.siteId && user.siteId !== 'TODAS' ? user.siteId : '';

  const [activeSubTab, setActiveSubTab] = useState<
    'hojas_vida' | 'especificaciones' | 'inspeccion'
  >('hojas_vida');
  const [items, setItems] = useState<EscaleraHojaVida[]>(() =>
    storageService.getAlturasHVEscaleras()
  );
  const [inspeccionesCount, setInspeccionesCount] = useState<number>(
    () => storageService.getAlturasInspeccionesEscalera().length
  );
  const [search, setSearch] = useState('');
  const [sedeFilter, setSedeFilter] = useState<string>(
    lockedSede || activeSiteId || 'TODAS'
  );
  const [estadoFilter, setEstadoFilter] = useState<
    'TODOS' | 'APTO' | 'NO_APTO' | 'SIN_INSPECCION'
  >('TODOS');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [recordToEdit, setRecordToEdit] = useState<EscaleraHojaVida | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = useState<EscaleraHojaVida | null>(
    null
  );
  const [pdfPreview, setPdfPreview] = useState<GeneratedPdfResult | null>(null);
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    const refresh = () => {
      setItems(storageService.getAlturasHVEscaleras());
      setInspeccionesCount(
        storageService.getAlturasInspeccionesEscalera().length
      );
    };
    refresh();
    window.addEventListener('mg-sst-data-change', refresh);
    return () => window.removeEventListener('mg-sst-data-change', refresh);
  }, []);

  useEffect(() => {
    if (lockedSede) {
      setSedeFilter(lockedSede);
    } else if (activeSiteId) {
      setSedeFilter(activeSiteId);
    }
  }, [lockedSede, activeSiteId]);

  const scopedItems = useMemo(() => {
    const effectiveSede = lockedSede || sedeFilter;
    return items.filter((item) => {
      if (effectiveSede && effectiveSede !== 'TODAS') {
        const target = effectiveSede.trim().toUpperCase();
        const matchesSede =
          String(item.sedeId || '').trim().toUpperCase() === target ||
          String(item.centroTrabajo || '').trim().toUpperCase().includes(target);
        if (!matchesSede) return false;
      }
      return true;
    });
  }, [items, lockedSede, sedeFilter]);

  const stats = useMemo(() => {
    let aptas = 0;
    let noAptas = 0;
    let sinInspeccion = 0;
    scopedItems.forEach((hv) => {
      const last = getUltimaInspeccionEscalera(hv);
      if (last?.estado === 'APTO') aptas += 1;
      else if (last?.estado === 'NO_APTO') noAptas += 1;
      else sinInspeccion += 1;
    });
    return {
      total: scopedItems.length,
      aptas,
      noAptas,
      sinInspeccion,
    };
  }, [scopedItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedItems.filter((hv) => {
      const last = getUltimaInspeccionEscalera(hv);
      if (estadoFilter === 'APTO' && last?.estado !== 'APTO') return false;
      if (estadoFilter === 'NO_APTO' && last?.estado !== 'NO_APTO') return false;
      if (
        estadoFilter === 'SIN_INSPECCION' &&
        (last?.estado === 'APTO' || last?.estado === 'NO_APTO')
      ) {
        return false;
      }

      if (!q) return true;
      return [
        hv.identificador,
        hv.marca,
        hv.modeloReferencia,
        hv.serie,
        hv.ubicacionFisica,
        hv.centroTrabajo,
        hv.responsableElemento,
        hv.area,
        hv.tipo,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [scopedItems, search, estadoFilter]);

  const handleOpenNew = () => {
    setRecordToEdit(null);
    setIsModalOpen(true);
  };

  const handleEdit = (hv: EscaleraHojaVida) => {
    setRecordToEdit(hv);
    setIsModalOpen(true);
  };

  const handlePreviewPdf = (hv: EscaleraHojaVida) => {
    setPdfPreview(hvEscalerasPdfService.generatePdf(hv));
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    storageService.deleteAlturasHVEscalera(deleteTarget.id, {
      email: user?.email || 'desconocido',
      name: user?.displayName || 'Usuario SST',
    });
    setBanner({
      type: 'success',
      message: `Se eliminó la hoja de vida ${deleteTarget.identificador}.`,
    });
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Sub-tabs inside HV Escaleras */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 no-print">
        <button
          type="button"
          onClick={() => setActiveSubTab('hojas_vida')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
            activeSubTab === 'hojas_vida'
              ? 'bg-white text-[#0A2958] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileSpreadsheet className="w-3.5 h-3.5 text-[#008C56]" />
          <span>Hojas de vida</span>
          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-black text-slate-700">
            {scopedItems.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('especificaciones')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
            activeSubTab === 'especificaciones'
              ? 'bg-white text-[#0A2958] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 text-[#008C56]" />
          <span>Especificaciones técnicas</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('inspeccion')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
            activeSubTab === 'inspeccion'
              ? 'bg-white text-[#0A2958] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ClipboardCheck className="w-3.5 h-3.5 text-[#008C56]" />
          <span>Inspección de escalera</span>
          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-black text-slate-700">
            {inspeccionesCount}
          </span>
        </button>
      </div>

      {activeSubTab === 'especificaciones' ? (
        <EspecificacionesTecnicasEscalera />
      ) : activeSubTab === 'inspeccion' ? (
        <InspeccionesEscaleraView />
      ) : (
        <>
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

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'Total escaleras',
            value: stats.total,
            tone: 'text-[#0A2958] bg-white border-slate-200',
            icon: HardHat,
            iconCls: 'text-sky-600 bg-sky-50',
          },
          {
            label: 'Aptas',
            value: stats.aptas,
            tone: 'text-emerald-800 bg-white border-emerald-200/80',
            icon: CheckCircle2,
            iconCls: 'text-emerald-600 bg-emerald-50',
          },
          {
            label: 'No aptas',
            value: stats.noAptas,
            tone: 'text-red-800 bg-white border-red-200/80',
            icon: XCircle,
            iconCls: 'text-red-600 bg-red-50',
          },
          {
            label: 'Sin inspección',
            value: stats.sinInspeccion,
            tone: 'text-amber-800 bg-white border-amber-200/80',
            icon: Clock,
            iconCls: 'text-amber-600 bg-amber-50',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className={`rounded-xl border p-4 shadow-2xs flex items-center justify-between gap-3 ${kpi.tone}`}
            >
              <div>
                <p className="text-[11px] font-semibold text-slate-500">
                  {kpi.label}
                </p>
                <p className="text-2xl font-black mt-0.5 tabular-nums">
                  {kpi.value}
                </p>
              </div>
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${kpi.iconCls}`}
              >
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Toolbar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-[#0A2958]">
              HV Escaleras — Hoja de vida de escaleras de extensión
            </h2>
            <p className="text-xs text-slate-500">
              Registro fotográfico, ubicación, datos técnicos, responsable y control de última inspección con exportación PDF oficial.
            </p>
          </div>
          {canEdit() && (
            <button
              type="button"
              onClick={handleOpenNew}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#008C56] hover:bg-[#007346] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva hoja de vida</span>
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
              placeholder="Buscar por identificador, marca, serie, ubicación o responsable..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-[#008C56] focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={lockedSede || sedeFilter}
              disabled={Boolean(lockedSede)}
              onChange={(e) => setSedeFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:bg-white focus:border-[#008C56] focus:outline-none disabled:opacity-70"
            >
              {!lockedSede && <option value="TODAS">Todas las sedes</option>}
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
                  e.target.value as 'TODOS' | 'APTO' | 'NO_APTO' | 'SIN_INSPECCION'
                )
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:bg-white focus:border-[#008C56] focus:outline-none"
            >
              <option value="TODOS">Todos los estados</option>
              <option value="APTO">Apto</option>
              <option value="NO_APTO">No apto</option>
              <option value="SIN_INSPECCION">Sin inspección</option>
            </select>
          </div>
        </div>
      </div>

      {/* Table / Empty state */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {filteredItems.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-sky-50 border border-sky-200 text-sky-600 flex items-center justify-center mx-auto">
              <HardHat className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#0A2958]">
                {items.length === 0
                  ? 'Aún no hay hojas de vida de escaleras registradas'
                  : 'No se encontraron escaleras con los filtros actuales'}
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                {items.length === 0
                  ? 'Registra la primera hoja de vida con su registro fotográfico, especificaciones técnicas, responsable y última inspección.'
                  : 'Prueba cambiando el término de búsqueda o los filtros de sede y estado.'}
              </p>
            </div>
            {items.length === 0 && canEdit() && (
              <button
                type="button"
                onClick={handleOpenNew}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#008C56] hover:bg-[#007346] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar primera escalera</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#0A2958] text-white text-[11px] font-bold">
                  <th className="px-4 py-3 whitespace-nowrap">Identificador</th>
                  <th className="px-4 py-3 whitespace-nowrap">Foto</th>
                  <th className="px-4 py-3 whitespace-nowrap">Equipo / Marca</th>
                  <th className="px-4 py-3 whitespace-nowrap">Ubicación</th>
                  <th className="px-4 py-3 whitespace-nowrap">Responsable</th>
                  <th className="px-4 py-3 whitespace-nowrap">Última inspección</th>
                  <th className="px-4 py-3 whitespace-nowrap">Estado</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredItems.map((hv) => {
                  const last = getUltimaInspeccionEscalera(hv);
                  const photoCount = [hv.foto1, hv.foto2, hv.foto3].filter(
                    Boolean
                  ).length;
                  const thumb = hv.foto1 || hv.foto2 || hv.foto3;

                  return (
                    <tr
                      key={hv.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="px-4 py-3 font-black text-[#0A2958] whitespace-nowrap">
                        <div>{hv.identificador}</div>
                        {hv.serie && (
                          <div className="text-[10px] font-medium text-slate-400">
                            Serie: {hv.serie}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {thumb ? (
                          <div className="flex items-center gap-1.5">
                            <img
                              src={thumb}
                              alt={`Escalera ${hv.identificador}`}
                              className="w-10 h-10 rounded-lg object-cover border border-slate-200 bg-white"
                            />
                            <span className="text-[10px] font-semibold text-slate-500">
                              {photoCount}/3
                            </span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                            <ImageIcon className="w-3.5 h-3.5" />
                            Sin foto
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">
                          {hv.marca || hv.tipo || '—'}
                          {hv.modeloReferencia ? ` · ${hv.modeloReferencia}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {[hv.tipo, hv.tamanoEscalera, hv.capacidadCarga]
                            .filter(Boolean)
                            .join(' · ') || 'Sin especificaciones'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-700">
                          {hv.centroTrabajo || hv.sedeId || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {hv.ubicacionFisica || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-700">
                          {hv.responsableElemento || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {[hv.cargoPersona, hv.area]
                            .filter(Boolean)
                            .join(' · ') || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-700">
                          {formatDateShort(last?.fecha)}
                        </div>
                        {last?.personaCompetente && (
                          <div className="text-[11px] text-slate-500 max-w-[160px] truncate">
                            {last.personaCompetente}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {last?.estado === 'APTO' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Apto
                          </span>
                        ) : last?.estado === 'NO_APTO' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-[11px] font-bold text-red-700">
                            <XCircle className="w-3.5 h-3.5" />
                            No apto
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
                            <Clock className="w-3.5 h-3.5" />
                            Pendiente
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handlePreviewPdf(hv)}
                            title="Ver y descargar PDF"
                            className="p-1.5 rounded-lg text-[#008C56] hover:bg-emerald-50 transition-colors cursor-pointer"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          {canEdit() && (
                            <button
                              type="button"
                              onClick={() => handleEdit(hv)}
                              title="Editar hoja de vida"
                              className="p-1.5 rounded-lg text-[#0A2958] hover:bg-blue-50 transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {(canAdmin() || canEdit()) && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(hv)}
                              title="Eliminar hoja de vida"
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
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

      {/* Create / Edit Modal */}
      <HVEscaleraModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        recordToEdit={recordToEdit}
        defaultSedeId={lockedSede || sedeFilter}
        onSaved={(saved) =>
          setBanner({
            type: 'success',
            message: recordToEdit
              ? `Hoja de vida ${saved.identificador} actualizada correctamente.`
              : `Hoja de vida ${saved.identificador} creada correctamente.`,
          })
        }
        onPreviewPdf={(pdf) => setPdfPreview(pdf)}
      />

      {/* PDF Preview Modal */}
      <BrigadaPdfPreviewModal
        pdfResult={pdfPreview}
        onClose={() => setPdfPreview(null)}
        subtitle="Formato oficial: Hoja de Vida de Escaleras de Extensión"
      />

      {/* Inline Delete Confirmation Modal */}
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
                  Se eliminará permanentemente la hoja de vida de la escalera{' '}
                  <strong>{deleteTarget.identificador}</strong> y su historial de
                  inspecciones.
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
        </>
      )}
    </div>
  );
};
