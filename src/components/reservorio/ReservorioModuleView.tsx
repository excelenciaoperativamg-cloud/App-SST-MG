import React, { useEffect, useMemo, useState } from 'react';
import {
  Waves,
  Plus,
  Search,
  FileText,
  Edit3,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  Ban,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import {
  RESERVORIO_CHECKLIST_ITEMS,
  ReservorioEstado,
  ReservorioPermisoRecord,
} from '../../types/reservorio';
import { useAuth } from '../../context/AuthContext';
import { useSST } from '../../context/SSTContext';
import { formatSedeShort } from '../../config/constants';
import { storageService } from '../../services/storageService';
import { reservorioPdfService } from '../../services/reservorioPdfService';
import { GeneratedPdfResult } from '../../services/brigadaPdfService';
import { BrigadaPdfPreviewModal } from '../emergency/brigada/BrigadaPdfPreviewModal';
import { ReservorioPermisoModal } from './ReservorioPermisoModal';

const formatDateShort = (iso?: string): string => {
  const s = String(iso || '').trim();
  const match = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return s || '—';
};

const ESTADO_META: Record<
  ReservorioEstado,
  { label: string; className: string; icon: React.ComponentType<{ className?: string }> }
> = {
  AUTORIZADO: {
    label: 'Autorizado',
    className: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    icon: CheckCircle2,
  },
  FINALIZADO: {
    label: 'Finalizado',
    className: 'bg-sky-50 text-sky-700 border border-sky-200',
    icon: ShieldCheck,
  },
  NO_AUTORIZADO: {
    label: 'No autorizado',
    className: 'bg-amber-50 text-amber-700 border border-amber-200',
    icon: XCircle,
  },
  CANCELADO: {
    label: 'Cancelado',
    className: 'bg-red-50 text-red-700 border border-red-200',
    icon: Ban,
  },
  PENDIENTE: {
    label: 'Pendiente',
    className: 'bg-slate-100 text-slate-700 border border-slate-200',
    icon: Clock,
  },
};

export const ReservorioModuleView: React.FC = () => {
  const { user, canEdit, canAdmin, activeSiteId } = useAuth();
  const { sedes } = useSST();

  const [items, setItems] = useState<ReservorioPermisoRecord[]>(() =>
    storageService.getReservorioPermisos()
  );
  const [search, setSearch] = useState('');
  const [sedeFilter, setSedeFilter] = useState<string>(activeSiteId || 'TODAS');
  const [estadoFilter, setEstadoFilter] = useState<'TODOS' | ReservorioEstado>('TODOS');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [recordToEdit, setRecordToEdit] = useState<ReservorioPermisoRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ReservorioPermisoRecord | null>(null);
  const [pdfPreview, setPdfPreview] = useState<GeneratedPdfResult | null>(null);
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    const refresh = () => {
      setItems(storageService.getReservorioPermisos());
    };
    refresh();
    window.addEventListener('mg-sst-data-change', refresh);
    return () => window.removeEventListener('mg-sst-data-change', refresh);
  }, []);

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
          String(item.ubicacion || '').trim().toUpperCase().includes(target);
        if (!matches) return false;
      }
      return true;
    });
  }, [items, sedeFilter]);

  const stats = useMemo(() => {
    let autorizados = 0;
    let finalizados = 0;
    let cancelados = 0;
    scopedItems.forEach((p) => {
      if (p.estado === 'AUTORIZADO') autorizados += 1;
      else if (p.estado === 'FINALIZADO') finalizados += 1;
      else if (p.estado === 'CANCELADO') cancelados += 1;
    });
    return {
      total: scopedItems.length,
      autorizados,
      finalizados,
      cancelados,
    };
  }, [scopedItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedItems.filter((p) => {
      if (estadoFilter !== 'TODOS' && p.estado !== estadoFilter) return false;
      if (!q) return true;
      return [
        p.consecutivo,
        p.sedeId,
        p.ubicacion,
        p.descripcionTrabajo,
        p.autorizadoJefeSst?.nombre,
        p.autorizadoMirfe?.nombre,
        p.autorizadoMantenimiento?.nombre,
        ...(p.socializacion || []).map((s) => `${s.nombre} ${s.cedula}`),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [scopedItems, search, estadoFilter]);

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return;
    storageService.deleteReservorioPermiso(deleteTarget.id, {
      email: user?.email || 'sistema',
      name: user?.displayName || 'Usuario SST',
    });
    setBanner({
      type: 'success',
      message: `Se eliminó el permiso ${deleteTarget.consecutivo}.`,
    });
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0A2958] via-[#0c4a6e] to-[#0284C7] p-6 sm:p-7 text-white shadow-md">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-xs border border-white/20">
              <Waves className="h-6 w-6 text-cyan-200" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                Módulo SG-SST
              </p>
              <h1 className="text-2xl font-black tracking-tight leading-tight">
                Reservorio
              </h1>
              <p className="text-xs sm:text-sm text-white/85 mt-0.5">
                Permiso para Trabajo Seguro en Reservorio · Lista de chequeo, socialización y cierre
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-3 py-1 text-[11px] font-bold text-white">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Activo
            </span>
            {canEdit() && (
              <button
                type="button"
                onClick={() => {
                  setRecordToEdit(null);
                  setIsModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#008C56] hover:bg-[#007346] px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Nuevo Permiso</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{banner.message}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs underline cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">
            Total permisos
          </div>
          <div className="mt-1 text-2xl font-black text-[#0A2958]">
            {stats.total}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-2xs">
          <div className="text-[11px] font-bold text-emerald-700 uppercase">
            Autorizados
          </div>
          <div className="mt-1 text-2xl font-black text-emerald-700">
            {stats.autorizados}
          </div>
        </div>
        <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4 shadow-2xs">
          <div className="text-[11px] font-bold text-sky-700 uppercase">
            Finalizados
          </div>
          <div className="mt-1 text-2xl font-black text-sky-700">
            {stats.finalizados}
          </div>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50/50 p-4 shadow-2xs">
          <div className="text-[11px] font-bold text-red-700 uppercase">
            Cancelados
          </div>
          <div className="mt-1 text-2xl font-black text-red-700">
            {stats.cancelados}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por consecutivo, ubicación, descripción o trabajador..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/15"
          />
        </div>
        <select
          value={sedeFilter}
          onChange={(e) => setSedeFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-[#0A2958] focus:outline-none"
        >
          <option value="TODAS">Todas las sedes</option>
          {sedes.map((s) => (
            <option key={s.id} value={formatSedeShort(s.codigo)}>
              {formatSedeShort(s.codigo)} — {s.nombre}
            </option>
          ))}
        </select>
        <select
          value={estadoFilter}
          onChange={(e) =>
            setEstadoFilter(e.target.value as 'TODOS' | ReservorioEstado)
          }
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-[#0A2958] focus:outline-none"
        >
          <option value="TODOS">Todos los estados</option>
          <option value="PENDIENTE">Pendiente</option>
          <option value="AUTORIZADO">Autorizado</option>
          <option value="NO_AUTORIZADO">No autorizado</option>
          <option value="FINALIZADO">Finalizado</option>
          <option value="CANCELADO">Cancelado</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        {filteredItems.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 border border-sky-200 text-sky-700">
              <Waves className="h-7 w-7" />
            </div>
            <h3 className="text-sm font-black text-[#0A2958]">
              {items.length === 0
                ? 'Aún no hay permisos de trabajo en reservorio'
                : 'No se encontraron permisos con los filtros aplicados'}
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Registra el permiso de trabajo seguro en reservorio con su lista de chequeo (Instalaciones, Proceso y Personas), socialización, autorizaciones e inspección final.
            </p>
            {canEdit() && items.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  setRecordToEdit(null);
                  setIsModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#008C56] hover:bg-[#007346] px-4 py-2 text-xs font-bold text-white shadow-sm cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Crear primer permiso</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Consecutivo</th>
                  <th className="px-4 py-3 whitespace-nowrap">Fechas / Horario</th>
                  <th className="px-4 py-3">Sede / Ubicación</th>
                  <th className="px-4 py-3">Descripción del trabajo</th>
                  <th className="px-4 py-3 whitespace-nowrap">Chequeo</th>
                  <th className="px-4 py-3 whitespace-nowrap">Estado</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((p) => {
                  const meta = ESTADO_META[p.estado] || ESTADO_META.PENDIENTE;
                  const EstadoIcon = meta.icon;
                  const siCount = RESERVORIO_CHECKLIST_ITEMS.filter(
                    (i) => p.respuestas?.[i.id]?.respuesta === 'SI'
                  ).length;
                  const noCount = RESERVORIO_CHECKLIST_ITEMS.filter(
                    (i) => p.respuestas?.[i.id]?.respuesta === 'NO'
                  ).length;

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 font-black text-[#0A2958] whitespace-nowrap">
                        {p.consecutivo}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">
                          {formatDateShort(p.fechaInicio)}
                          {p.fechaFin && p.fechaFin !== p.fechaInicio
                            ? ` → ${formatDateShort(p.fechaFin)}`
                            : ''}
                        </div>
                        {(p.horaInicio || p.horaFinalizacion) && (
                          <div className="text-[11px] text-slate-500">
                            {p.horaInicio || '—'} – {p.horaFinalizacion || '—'}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-800">
                          {p.sedeId || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {p.ubicacion || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <p className="text-slate-700 line-clamp-2">
                          {p.descripcionTrabajo || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2 text-[11px] font-bold">
                          <span className="text-emerald-700">{siCount} SI</span>
                          <span
                            className={
                              noCount > 0 ? 'text-red-600' : 'text-slate-400'
                            }
                          >
                            {noCount} NO
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${meta.className}`}
                        >
                          <EstadoIcon className="h-3 w-3" />
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () =>
                              setPdfPreview(await reservorioPdfService.generatePdf(p))
                            }
                            title="Ver y descargar PDF"
                            className="p-1.5 rounded-lg text-[#008C56] hover:bg-emerald-50 cursor-pointer"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          {canEdit() && (
                            <button
                              type="button"
                              onClick={() => {
                                setRecordToEdit(p);
                                setIsModalOpen(true);
                              }}
                              title="Editar permiso"
                              className="p-1.5 rounded-lg text-[#0A2958] hover:bg-blue-50 cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {canAdmin() && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(p)}
                              title="Eliminar permiso"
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

      {/* Form Modal */}
      <ReservorioPermisoModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        recordToEdit={recordToEdit}
        defaultSedeId={sedeFilter}
        onSaved={(saved) =>
          setBanner({
            type: 'success',
            message: `Permiso ${saved.consecutivo} guardado correctamente.`,
          })
        }
        onPreviewPdf={(pdf) => setPdfPreview(pdf)}
      />

      {/* PDF Preview Modal */}
      <BrigadaPdfPreviewModal
        pdfResult={pdfPreview}
        onClose={() => setPdfPreview(null)}
        subtitle="Permiso para Trabajo Seguro en Reservorio"
      />

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Eliminar permiso {deleteTarget.consecutivo}
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Esta acción eliminará permanentemente el permiso de trabajo seguro en reservorio y sus firmas asociadas.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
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
