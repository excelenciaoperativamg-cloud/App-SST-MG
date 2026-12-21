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
  ShieldCheck,
  Wrench,
  Sprout,
} from 'lucide-react';
import {
  InspeccionTSAChecklistRecord,
  PermisoTSARecord,
  TipoChecklistTSA,
} from '../../types/alturas';
import { useAuth } from '../../context/AuthContext';
import { useSST } from '../../context/SSTContext';
import { storageService } from '../../services/storageService';
import { permisoTsaPdfService } from '../../services/permisoTsaPdfService';
import { GeneratedPdfResult } from '../../services/brigadaPdfService';
import { BrigadaPdfPreviewModal } from '../emergency/brigada/BrigadaPdfPreviewModal';
import { PermisoTSAModal } from './PermisoTSAModal';
import { ChecklistTSAModal } from './ChecklistTSAModal';

type PermisoTSATab = 'permiso' | 'sistemas_acceso' | 'invernaderos';

const formatDateShort = (iso?: string): string => {
  const s = String(iso || '').trim();
  const match = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return s || '—';
};

export const PermisoTSAView: React.FC = () => {
  const { user, canEdit, canAdmin, activeSiteId } = useAuth();
  const { sedes } = useSST();

  const isAdmin = user?.role === 'admin';
  const lockedSede =
    !isAdmin && user?.siteId && user.siteId !== 'TODAS' ? user.siteId : '';

  const [activeTab, setActiveTab] = useState<PermisoTSATab>('permiso');
  const [permisos, setPermisos] = useState<PermisoTSARecord[]>(() =>
    storageService.getAlturasPermisosTSA()
  );
  const [checklists, setChecklists] = useState<InspeccionTSAChecklistRecord[]>(
    () => storageService.getAlturasChecklistsTSA()
  );

  const [search, setSearch] = useState('');
  const [sedeFilter, setSedeFilter] = useState<string>(
    lockedSede || activeSiteId || 'TODAS'
  );

  const [isPermisoModalOpen, setIsPermisoModalOpen] = useState(false);
  const [permisoToEdit, setPermisoToEdit] = useState<PermisoTSARecord | null>(null);

  const [isChecklistModalOpen, setIsChecklistModalOpen] = useState(false);
  const [checklistTipoModal, setChecklistTipoModal] =
    useState<TipoChecklistTSA>('sistemas_acceso');
  const [checklistToEdit, setChecklistToEdit] =
    useState<InspeccionTSAChecklistRecord | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'permiso'; item: PermisoTSARecord }
    | { kind: 'checklist'; item: InspeccionTSAChecklistRecord }
    | null
  >(null);

  const [pdfPreview, setPdfPreview] = useState<GeneratedPdfResult | null>(null);
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    const refresh = () => {
      setPermisos(storageService.getAlturasPermisosTSA());
      setChecklists(storageService.getAlturasChecklistsTSA());
    };
    refresh();
    window.addEventListener('mg-sst-data-change', refresh);
    return () => window.removeEventListener('mg-sst-data-change', refresh);
  }, []);

  useEffect(() => {
    if (lockedSede) setSedeFilter(lockedSede);
    else if (activeSiteId) setSedeFilter(activeSiteId);
  }, [lockedSede, activeSiteId]);

  const effectiveSede = lockedSede || sedeFilter;

  const filteredPermisos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return permisos.filter((p) => {
      if (effectiveSede && effectiveSede !== 'TODAS') {
        if (String(p.sedeId || '').trim().toUpperCase() !== effectiveSede.trim().toUpperCase()) {
          return false;
        }
      }
      if (!q) return true;
      return (
        p.consecutivo.toLowerCase().includes(q) ||
        p.lugarExacto.toLowerCase().includes(q) ||
        p.area.toLowerCase().includes(q) ||
        p.tipoActividad.toLowerCase().includes(q) ||
        p.responsableEmision.toLowerCase().includes(q) ||
        p.sedeId.toLowerCase().includes(q)
      );
    });
  }, [permisos, effectiveSede, search]);

  const checklistsByTipo = useMemo(() => {
    const sistemas = checklists.filter((c) => c.tipoLista === 'sistemas_acceso');
    const invernaderos = checklists.filter((c) => c.tipoLista === 'invernaderos');
    return { sistemas, invernaderos };
  }, [checklists]);

  const filteredChecklists = useMemo(() => {
    const tipo: TipoChecklistTSA =
      activeTab === 'invernaderos' ? 'invernaderos' : 'sistemas_acceso';
    const q = search.trim().toLowerCase();
    return checklists.filter((c) => {
      if (c.tipoLista !== tipo) return false;
      if (effectiveSede && effectiveSede !== 'TODAS') {
        if (String(c.sedeId || '').trim().toUpperCase() !== effectiveSede.trim().toUpperCase()) {
          return false;
        }
      }
      if (!q) return true;
      return (
        String(c.area || '').toLowerCase().includes(q) ||
        String(c.responsableNombre || '').toLowerCase().includes(q) ||
        String(c.identificadorEquipo || '').toLowerCase().includes(q) ||
        String(c.tipoSistemaAcceso || '').toLowerCase().includes(q) ||
        String(c.serial || '').toLowerCase().includes(q) ||
        String(c.bloqueInvernadero || '').toLowerCase().includes(q) ||
        String(c.laborARealizar || '').toLowerCase().includes(q) ||
        String(c.sedeId || '').toLowerCase().includes(q)
      );
    });
  }, [checklists, activeTab, effectiveSede, search]);

  const permisoStats = useMemo(() => {
    let vigentes = 0;
    let cerrados = 0;
    let suspendidos = 0;
    filteredPermisos.forEach((p) => {
      if (p.estado === 'VIGENTE') vigentes += 1;
      else if (p.estado === 'CERRADO') cerrados += 1;
      else if (p.estado === 'SUSPENDIDO') suspendidos += 1;
    });
    return { total: filteredPermisos.length, vigentes, cerrados, suspendidos };
  }, [filteredPermisos]);

  const checklistStats = useMemo(() => {
    let aptos = 0;
    let noAptos = 0;
    let pendientes = 0;
    filteredChecklists.forEach((c) => {
      if (c.enOptimasCondiciones === 'SI') aptos += 1;
      else if (c.enOptimasCondiciones === 'NO') noAptos += 1;
      else pendientes += 1;
    });
    return { total: filteredChecklists.length, aptos, noAptos, pendientes };
  }, [filteredChecklists]);

  const handleOpenNew = () => {
    if (activeTab === 'permiso') {
      setPermisoToEdit(null);
      setIsPermisoModalOpen(true);
    } else {
      setChecklistTipoModal(activeTab);
      setChecklistToEdit(null);
      setIsChecklistModalOpen(true);
    }
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const auditUser = {
      email: user?.email || 'sistema',
      name: user?.displayName || 'Usuario SST',
    };
    if (deleteTarget.kind === 'permiso') {
      storageService.deleteAlturasPermisoTSA(deleteTarget.item.id, auditUser);
      setBanner({
        type: 'success',
        message: `Permiso TSA ${deleteTarget.item.consecutivo} eliminado correctamente.`,
      });
    } else {
      storageService.deleteAlturasChecklistTSA(deleteTarget.item.id, auditUser);
      setBanner({
        type: 'success',
        message: 'Lista de verificación eliminada correctamente.',
      });
    }
    setDeleteTarget(null);
  };

  const handlePreviewPermisoPdf = async (item: PermisoTSARecord) => {
    const pdf = await permisoTsaPdfService.generatePermisoPdf(item);
    setPdfPreview(pdf);
  };

  const handlePreviewChecklistPdf = async (item: InspeccionTSAChecklistRecord) => {
    const pdf = await permisoTsaPdfService.generateChecklistPdf(item);
    setPdfPreview(pdf);
  };

  const newButtonLabel =
    activeTab === 'permiso'
      ? 'Nuevo Permiso TSA'
      : activeTab === 'sistemas_acceso'
      ? 'Nueva lista Sistemas de Acceso'
      : 'Nueva lista Invernaderos';

  return (
    <div className="space-y-4">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('permiso')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'permiso'
                ? 'bg-[#0A2958] text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Permiso TSA</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                activeTab === 'permiso'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {permisos.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('sistemas_acceso')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'sistemas_acceso'
                ? 'bg-[#0284C7] text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Wrench className="w-4 h-4" />
            <span>Sistemas de acceso</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                activeTab === 'sistemas_acceso'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {checklistsByTipo.sistemas.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('invernaderos')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'invernaderos'
                ? 'bg-[#008C56] text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Sprout className="w-4 h-4" />
            <span>Invernaderos</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                activeTab === 'invernaderos'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {checklistsByTipo.invernaderos.length}
            </span>
          </button>
        </div>

        {canEdit() && (
          <button
            type="button"
            onClick={handleOpenNew}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#008C56] hover:bg-[#007346] px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{newButtonLabel}</span>
          </button>
        )}
      </div>

      {/* Banner */}
      {banner && (
        <div
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <span>{banner.message}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* KPIs */}
      {activeTab === 'permiso' ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="text-[11px] font-semibold text-slate-500">Total permisos</div>
            <div className="text-2xl font-black text-[#0A2958] mt-0.5">{permisoStats.total}</div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 shadow-2xs">
            <div className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> Vigentes
            </div>
            <div className="text-2xl font-black text-emerald-800 mt-0.5">{permisoStats.vigentes}</div>
          </div>
          <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3.5 shadow-2xs">
            <div className="text-[11px] font-semibold text-sky-700 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Cerrados
            </div>
            <div className="text-2xl font-black text-sky-800 mt-0.5">{permisoStats.cerrados}</div>
          </div>
          <div className="rounded-xl border border-red-200 bg-red-50/50 p-3.5 shadow-2xs">
            <div className="text-[11px] font-semibold text-red-700 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" /> Suspendidos
            </div>
            <div className="text-2xl font-black text-red-800 mt-0.5">{permisoStats.suspendidos}</div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="text-[11px] font-semibold text-slate-500">Total verificaciones</div>
            <div className="text-2xl font-black text-[#0A2958] mt-0.5">{checklistStats.total}</div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 shadow-2xs">
            <div className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Aptos
            </div>
            <div className="text-2xl font-black text-emerald-800 mt-0.5">{checklistStats.aptos}</div>
          </div>
          <div className="rounded-xl border border-red-200 bg-red-50/50 p-3.5 shadow-2xs">
            <div className="text-[11px] font-semibold text-red-700 flex items-center gap-1">
              <XCircle className="w-3.5 h-3.5" /> No aptos
            </div>
            <div className="text-2xl font-black text-red-800 mt-0.5">{checklistStats.noAptos}</div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 shadow-2xs">
            <div className="text-[11px] font-semibold text-amber-700 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> Pendientes
            </div>
            <div className="text-2xl font-black text-amber-800 mt-0.5">{checklistStats.pendientes}</div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-2.5 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              activeTab === 'permiso'
                ? 'Buscar por consecutivo, lugar, actividad o responsable...'
                : activeTab === 'sistemas_acceso'
                ? 'Buscar por código, tipo, serial, marca o responsable...'
                : 'Buscar por bloque/invernadero, labor o responsable...'
            }
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-800 focus:border-[#008C56] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-100"
          />
        </div>
        {!lockedSede && (
          <select
            value={sedeFilter}
            onChange={(e) => setSedeFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-[#008C56] focus:outline-none"
          >
            <option value="TODAS">Todas las sedes</option>
            {sedes.map((s) => (
              <option key={s.id} value={s.codigo}>
                {formatSedeShort(s.codigo)}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Tables */}
      {activeTab === 'permiso' ? (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          {filteredPermisos.length === 0 ? (
            <div className="p-10 text-center space-y-2.5">
              <ShieldCheck className="w-10 h-10 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-700">
                No hay permisos TSA registrados
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Crea el primer permiso de trabajo seguro en alturas con lista de verificación, personal autorizado, EPP, firmas y PDF oficial.
              </p>
              {canEdit() && (
                <button
                  type="button"
                  onClick={handleOpenNew}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[#008C56] hover:bg-[#007346] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Nuevo Permiso TSA
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Consecutivo</th>
                    <th className="px-4 py-3">Fecha / Horario</th>
                    <th className="px-4 py-3">Sede / Lugar</th>
                    <th className="px-4 py-3">Actividad</th>
                    <th className="px-4 py-3">Responsable</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPermisos.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-bold text-[#0A2958] whitespace-nowrap">
                        {p.consecutivo}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">
                          {formatDateShort(p.fechaTrabajo)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {p.horaInicio || '—'} - {p.horaFin || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">{p.sedeId}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                          {p.lugarExacto || p.area || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800 truncate max-w-[200px]">
                          {p.tipoActividad || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                          {p.sistemaAcceso || ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div className="font-medium">{p.responsableEmision || '—'}</div>
                        <div className="text-[11px] text-slate-500">
                          {p.trabajadores.length} trabajador(es)
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            p.estado === 'VIGENTE'
                              ? 'bg-emerald-100 text-emerald-800'
                              : p.estado === 'CERRADO'
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {p.estado}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handlePreviewPermisoPdf(p)}
                            title="Exportar PDF"
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0A2958] cursor-pointer"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          {canEdit() && (
                            <button
                              type="button"
                              onClick={() => {
                                setPermisoToEdit(p);
                                setIsPermisoModalOpen(true);
                              }}
                              title="Editar permiso"
                              className="rounded-lg p-1.5 text-slate-600 hover:bg-emerald-50 hover:text-[#008C56] cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {canAdmin() && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ kind: 'permiso', item: p })}
                              title="Eliminar permiso"
                              className="rounded-lg p-1.5 text-slate-600 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          {filteredChecklists.length === 0 ? (
            <div className="p-10 text-center space-y-2.5">
              {activeTab === 'invernaderos' ? (
                <Sprout className="w-10 h-10 text-slate-300 mx-auto" />
              ) : (
                <Wrench className="w-10 h-10 text-slate-300 mx-auto" />
              )}
              <div className="text-sm font-bold text-slate-700">
                No hay listas de verificación de{' '}
                {activeTab === 'invernaderos' ? 'Invernaderos' : 'Sistemas de acceso'} registradas
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Registra una inspección para validar las condiciones de seguridad antes de iniciar labores en alturas y generar el soporte en PDF.
              </p>
              {canEdit() && (
                <button
                  type="button"
                  onClick={handleOpenNew}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[#008C56] hover:bg-[#007346] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {newButtonLabel}
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Sede</th>
                    <th className="px-4 py-3">
                      {activeTab === 'invernaderos'
                        ? 'Bloque / Invernadero'
                        : 'Sistema / Código'}
                    </th>
                    <th className="px-4 py-3">
                      {activeTab === 'invernaderos' ? 'Labor / Clima' : 'Marca / Serial'}
                    </th>
                    <th className="px-4 py-3">Responsable</th>
                    <th className="px-4 py-3">Concepto</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredChecklists.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-800 whitespace-nowrap">
                        {formatDateShort(c.fechaInspeccion)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">
                        {c.sedeId}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#0A2958]">
                          {activeTab === 'invernaderos'
                            ? c.bloqueInvernadero || '—'
                            : c.identificadorEquipo || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {activeTab === 'invernaderos'
                            ? c.naveSector || c.area || '—'
                            : c.tipoSistemaAcceso || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-800 truncate max-w-[180px]">
                          {activeTab === 'invernaderos'
                            ? c.laborARealizar || '—'
                            : `${c.marca || '—'}${c.serial ? ` · ${c.serial}` : ''}`}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {activeTab === 'invernaderos'
                            ? c.condicionClimatica || ''
                            : c.ubicacionEspecifica || ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div className="font-medium">{c.responsableNombre || '—'}</div>
                        <div className="text-[11px] text-slate-500">{c.cargo || ''}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {c.enOptimasCondiciones === 'SI' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                            <CheckCircle2 className="w-3 h-3" /> Apto
                          </span>
                        ) : c.enOptimasCondiciones === 'NO' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[10px] font-bold text-red-800">
                            <XCircle className="w-3 h-3" /> No apto
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                            <Clock className="w-3 h-3" /> Pendiente
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handlePreviewChecklistPdf(c)}
                            title="Exportar PDF"
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0A2958] cursor-pointer"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          {canEdit() && (
                            <button
                              type="button"
                              onClick={() => {
                                setChecklistTipoModal(c.tipoLista);
                                setChecklistToEdit(c);
                                setIsChecklistModalOpen(true);
                              }}
                              title="Editar verificación"
                              className="rounded-lg p-1.5 text-slate-600 hover:bg-emerald-50 hover:text-[#008C56] cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {canAdmin() && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ kind: 'checklist', item: c })}
                              title="Eliminar verificación"
                              className="rounded-lg p-1.5 text-slate-600 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      <PermisoTSAModal
        isOpen={isPermisoModalOpen}
        onClose={() => setIsPermisoModalOpen(false)}
        recordToEdit={permisoToEdit}
        defaultSedeId={effectiveSede}
        onSaved={(saved) =>
          setBanner({
            type: 'success',
            message: `Permiso TSA ${saved.consecutivo} guardado correctamente.`,
          })
        }
        onPreviewPdf={(pdf) => setPdfPreview(pdf)}
      />

      <ChecklistTSAModal
        isOpen={isChecklistModalOpen}
        tipoLista={checklistTipoModal}
        onClose={() => setIsChecklistModalOpen(false)}
        recordToEdit={checklistToEdit}
        defaultSedeId={effectiveSede}
        onSaved={() =>
          setBanner({
            type: 'success',
            message: `Lista de verificación de ${
              checklistTipoModal === 'invernaderos'
                ? 'Invernaderos'
                : 'Sistemas de acceso'
            } guardada correctamente.`,
          })
        }
        onPreviewPdf={(pdf) => setPdfPreview(pdf)}
      />

      {/* Delete confirm modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  ¿Eliminar registro?
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Esta acción eliminará permanentemente{' '}
                  {deleteTarget.kind === 'permiso'
                    ? `el permiso ${deleteTarget.item.consecutivo}`
                    : 'esta lista de verificación'}.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700 cursor-pointer"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PDF preview */}
      <BrigadaPdfPreviewModal
        pdfResult={pdfPreview}
        onClose={() => setPdfPreview(null)}
        subtitle="Alturas · Permiso TSA"
      />
    </div>
  );
};
