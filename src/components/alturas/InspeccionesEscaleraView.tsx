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
  ClipboardCheck,
} from 'lucide-react';
import {
  EscaleraInspeccionFormato,
  INSPECCION_ESCALERA_ITEMS,
} from '../../types/alturas';
import { useAuth } from '../../context/AuthContext';
import { useSST } from '../../context/SSTContext';
import { storageService } from '../../services/storageService';
import { inspeccionEscaleraPdfService } from '../../services/inspeccionEscaleraPdfService';
import { GeneratedPdfResult } from '../../services/brigadaPdfService';
import { BrigadaPdfPreviewModal } from '../emergency/brigada/BrigadaPdfPreviewModal';
import { InspeccionEscaleraModal } from './InspeccionEscaleraModal';

const formatDateShort = (iso?: string): string => {
  const s = String(iso || '').trim();
  const match = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return s || '—';
};

export const InspeccionesEscaleraView: React.FC = () => {
  const { user, canEdit, canAdmin, activeSiteId } = useAuth();
  const { sedes } = useSST();

  const isAdmin = user?.role === 'admin';
  const lockedSede =
    !isAdmin && user?.siteId && user.siteId !== 'TODAS' ? user.siteId : '';

  const [items, setItems] = useState<EscaleraInspeccionFormato[]>(() =>
    storageService.getAlturasInspeccionesEscalera()
  );
  const [search, setSearch] = useState('');
  const [sedeFilter, setSedeFilter] = useState<string>(
    lockedSede || activeSiteId || 'TODAS'
  );
  const [resultadoFilter, setResultadoFilter] = useState<'TODOS' | 'SI' | 'NO'>(
    'TODOS'
  );

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [recordToEdit, setRecordToEdit] =
    useState<EscaleraInspeccionFormato | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<EscaleraInspeccionFormato | null>(null);
  const [pdfPreview, setPdfPreview] = useState<GeneratedPdfResult | null>(null);
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    const refresh = () => {
      setItems(storageService.getAlturasInspeccionesEscalera());
    };
    refresh();
    window.addEventListener('mg-sst-data-change', refresh);
    return () => window.removeEventListener('mg-sst-data-change', refresh);
  }, []);

  useEffect(() => {
    if (lockedSede) setSedeFilter(lockedSede);
    else if (activeSiteId) setSedeFilter(activeSiteId);
  }, [lockedSede, activeSiteId]);

  const scopedItems = useMemo(() => {
    const effectiveSede = lockedSede || sedeFilter;
    if (!effectiveSede || effectiveSede === 'TODAS') return items;
    const target = effectiveSede.trim().toUpperCase();
    return items.filter(
      (i) => String(i.sedeId || '').trim().toUpperCase() === target
    );
  }, [items, lockedSede, sedeFilter]);

  const stats = useMemo(() => {
    let aptas = 0;
    let noAptas = 0;
    let conHallazgos = 0;
    scopedItems.forEach((rec) => {
      if (rec.enOptimasCondiciones === 'SI') aptas += 1;
      else if (rec.enOptimasCondiciones === 'NO') noAptas += 1;
      const hasNo = INSPECCION_ESCALERA_ITEMS.some(
        (it) => rec.items?.[it.id]?.respuesta === 'NO'
      );
      if (hasNo) conHallazgos += 1;
    });
    return { total: scopedItems.length, aptas, noAptas, conHallazgos };
  }, [scopedItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedItems.filter((rec) => {
      if (
        resultadoFilter !== 'TODOS' &&
        rec.enOptimasCondiciones !== resultadoFilter
      ) {
        return false;
      }
      if (!q) return true;
      return [
        rec.escaleraIdentificador,
        rec.marca,
        rec.serial,
        rec.area,
        rec.responsableNombre,
        rec.cargo,
        rec.sedeId,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [scopedItems, search, resultadoFilter]);

  const handleOpenNew = () => {
    setRecordToEdit(null);
    setIsModalOpen(true);
  };

  const handleEdit = (rec: EscaleraInspeccionFormato) => {
    setRecordToEdit(rec);
    setIsModalOpen(true);
  };

  const handlePreviewPdf = async (rec: EscaleraInspeccionFormato) => {
    const pdf = await inspeccionEscaleraPdfService.generatePdf(rec);
    setPdfPreview(pdf);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    storageService.deleteAlturasInspeccionEscalera(deleteTarget.id, {
      email: user?.email || 'desconocido',
      name: user?.displayName || 'Usuario SST',
    });
    setBanner({
      type: 'success',
      message: `Se eliminó la inspección del ${formatDateShort(
        deleteTarget.fechaInspeccion
      )}.`,
    });
    setDeleteTarget(null);
  };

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
            label: 'Total inspecciones',
            value: stats.total,
            tone: 'text-[#0A2958] bg-white border-slate-200',
            icon: ClipboardCheck,
            iconCls: 'text-sky-600 bg-sky-50',
          },
          {
            label: 'Aptas para uso (SI)',
            value: stats.aptas,
            tone: 'text-emerald-800 bg-white border-emerald-200/80',
            icon: CheckCircle2,
            iconCls: 'text-emerald-600 bg-emerald-50',
          },
          {
            label: 'No aptas (NO)',
            value: stats.noAptas,
            tone: 'text-red-800 bg-white border-red-200/80',
            icon: XCircle,
            iconCls: 'text-red-600 bg-red-50',
          },
          {
            label: 'Con hallazgos',
            value: stats.conHallazgos,
            tone: 'text-amber-800 bg-white border-amber-200/80',
            icon: AlertTriangle,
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
              Inspección de escalera de extensión dieléctrica
            </h2>
            <p className="text-xs text-slate-500">
              Evaluación de los 13 aspectos de seguridad (SI / NO / N/A), observaciones, firma y exportación PDF oficial.
            </p>
          </div>
          {canEdit() && (
            <button
              type="button"
              onClick={handleOpenNew}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#008C56] hover:bg-[#007346] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva inspección</span>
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
              placeholder="Buscar por escalera, marca, serial, área o responsable..."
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
              value={resultadoFilter}
              onChange={(e) =>
                setResultadoFilter(e.target.value as 'TODOS' | 'SI' | 'NO')
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:bg-white focus:border-[#008C56] focus:outline-none"
            >
              <option value="TODOS">Todos los resultados</option>
              <option value="SI">Óptimas condiciones (SI)</option>
              <option value="NO">No aptas (NO)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Table / Empty state */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {filteredItems.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-[#008C56] flex items-center justify-center mx-auto">
              <ClipboardCheck className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#0A2958]">
                {items.length === 0
                  ? 'Aún no hay inspecciones de escaleras registradas'
                  : 'No se encontraron inspecciones con los filtros actuales'}
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                {items.length === 0
                  ? 'Diligencia el formato oficial de inspección de escalera de extensión dieléctrica con los 13 criterios de verificación.'
                  : 'Prueba ajustando el texto de búsqueda o los filtros.'}
              </p>
            </div>
            {items.length === 0 && canEdit() && (
              <button
                type="button"
                onClick={handleOpenNew}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#008C56] hover:bg-[#007346] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar primera inspección</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#0A2958] text-white text-[11px] font-bold">
                  <th className="px-4 py-3 whitespace-nowrap">Fecha</th>
                  <th className="px-4 py-3 whitespace-nowrap">Escalera / Serial</th>
                  <th className="px-4 py-3 whitespace-nowrap">Área / Sede</th>
                  <th className="px-4 py-3 whitespace-nowrap">Responsable</th>
                  <th className="px-4 py-3 whitespace-nowrap">Resumen ítems</th>
                  <th className="px-4 py-3 whitespace-nowrap">Apta para uso</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredItems.map((rec) => {
                  const siCount = INSPECCION_ESCALERA_ITEMS.filter(
                    (it) => rec.items?.[it.id]?.respuesta === 'SI'
                  ).length;
                  const noCount = INSPECCION_ESCALERA_ITEMS.filter(
                    (it) => rec.items?.[it.id]?.respuesta === 'NO'
                  ).length;
                  const naCount = INSPECCION_ESCALERA_ITEMS.filter(
                    (it) => rec.items?.[it.id]?.respuesta === 'NA'
                  ).length;

                  return (
                    <tr
                      key={rec.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">
                        {formatDateShort(rec.fechaInspeccion)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-black text-[#0A2958]">
                          {rec.escaleraIdentificador || rec.marca || 'Escalera'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {[
                            rec.marca && rec.escaleraIdentificador
                              ? rec.marca
                              : '',
                            rec.serial ? `Serial: ${rec.serial}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ') || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-700">
                          {rec.area || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {rec.sedeId || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-700">
                          {rec.responsableNombre || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {rec.cargo || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold">
                          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-emerald-700">
                            SI: {siCount}
                          </span>
                          <span className="rounded-full bg-red-50 border border-red-200 px-2 py-0.5 text-red-700">
                            NO: {noCount}
                          </span>
                          {naCount > 0 && (
                            <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-slate-600">
                              N/A: {naCount}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {rec.enOptimasCondiciones === 'SI' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            SI (Apta)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-[11px] font-bold text-red-700">
                            <XCircle className="w-3.5 h-3.5" />
                            NO (No apta)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handlePreviewPdf(rec)}
                            title="Ver y descargar PDF"
                            className="p-1.5 rounded-lg text-[#008C56] hover:bg-emerald-50 transition-colors cursor-pointer"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          {canEdit() && (
                            <button
                              type="button"
                              onClick={() => handleEdit(rec)}
                              title="Editar inspección"
                              className="p-1.5 rounded-lg text-[#0A2958] hover:bg-blue-50 transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {(canAdmin() || canEdit()) && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(rec)}
                              title="Eliminar inspección"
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
      <InspeccionEscaleraModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        recordToEdit={recordToEdit}
        defaultSedeId={lockedSede || sedeFilter}
        onSaved={(saved) =>
          setBanner({
            type: 'success',
            message: recordToEdit
              ? `Inspección del ${formatDateShort(saved.fechaInspeccion)} actualizada correctamente.`
              : `Inspección del ${formatDateShort(saved.fechaInspeccion)} guardada correctamente.`,
          })
        }
        onPreviewPdf={(pdf) => setPdfPreview(pdf)}
      />

      {/* PDF Preview Modal */}
      <BrigadaPdfPreviewModal
        pdfResult={pdfPreview}
        onClose={() => setPdfPreview(null)}
        subtitle="Formato oficial: Inspección de Escalera de Extensión Dieléctrica"
      />

      {/* Delete Confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  ¿Eliminar inspección?
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Se eliminará el registro de inspección del{' '}
                  <strong>{formatDateShort(deleteTarget.fechaInspeccion)}</strong>
                  {deleteTarget.escaleraIdentificador
                    ? ` de la escalera ${deleteTarget.escaleraIdentificador}`
                    : ''}
                  .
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
