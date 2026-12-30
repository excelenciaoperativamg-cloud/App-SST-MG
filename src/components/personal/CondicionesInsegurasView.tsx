import React, { useState, useEffect, useMemo, useCallback } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Plus,
  RefreshCw,
  Download,
  Search,
  CheckCircle2,
  Clock,
  Pencil,
  Trash2,
  X,
  Image as ImageIcon,
  Cloud,
  CloudOff,
  Calendar,
  Mail,
  Send,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSST } from '../../context/SSTContext';
import { formatSedeShort } from '../../config/constants';
import {
  CondicionInseguraRecord,
  CONDICIONES_INSEGURAS_HEADERS,
  ESTADOS_CONDICION_INSEGURA,
  condicionToSheetRowValues,
  getIsoWeekNumber,
  getLocalTodayIso,
  isCondicionNotificada,
  normalizeTextKey,
} from '../../types/condicionesInseguras';
import { storageService } from '../../services/storageService';
import { googleDriveService } from '../../services/googleDriveService';
import { CondicionInseguraModal } from './CondicionInseguraModal';

export const CondicionesInsegurasView: React.FC = () => {
  const { user, canEdit, canAdmin } = useAuth();
  const { sedes } = useSST();

  const [records, setRecords] = useState<CondicionInseguraRecord[]>(() =>
    storageService.getCondicionesInseguras()
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSede, setSelectedSede] = useState('ALL');
  const [selectedEstado, setSelectedEstado] = useState('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [recordToEdit, setRecordToEdit] = useState<CondicionInseguraRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CondicionInseguraRecord | null>(null);
  const [notifyTarget, setNotifyTarget] = useState<CondicionInseguraRecord | null>(null);
  const [notifyEmails, setNotifyEmails] = useState('');
  const [sendingNotif, setSendingNotif] = useState(false);
  const [notifyError, setNotifyError] = useState('');
  const [zoomImage, setZoomImage] = useState<{ src: string; title: string } | null>(null);

  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(
    null
  );
  const [lastSyncIso, setLastSyncIso] = useState<string | null>(() =>
    googleDriveService.getCondicionesInsegurasLastSyncTime()
  );

  const loadLocal = useCallback(() => {
    setRecords(storageService.getCondicionesInseguras());
    setLastSyncIso(googleDriveService.getCondicionesInsegurasLastSyncTime());
  }, []);

  useEffect(() => {
    window.addEventListener('mg-sst-data-change', loadLocal);
    return () => window.removeEventListener('mg-sst-data-change', loadLocal);
  }, [loadLocal]);

  const handleSyncDrive = useCallback(async (force = true, silent = false) => {
    setSyncing(true);
    if (!silent) setFeedback(null);
    try {
      const res = await googleDriveService.syncCondicionesInsegurasFromDrive({ force });
      loadLocal();
      if (!silent) {
        setFeedback({
          type: res.success ? 'success' : res.needsConfig ? 'info' : 'error',
          text: res.message,
        });
      }
    } finally {
      setSyncing(false);
    }
  }, [loadLocal]);

  // Auto-sync silencioso al abrir la sección si Drive está configurado
  useEffect(() => {
    if (googleDriveService.isCondicionesDriveConfigured()) {
      handleSyncDrive(false, true).catch(() => {});
    }
  }, [handleSyncDrive]);

  const currentWeek = useMemo(() => getIsoWeekNumber(getLocalTodayIso()), []);

  const sedeOptions = useMemo(() => {
    const map = new Map<string, string>();
    sedes.forEach((s) => {
      const short = formatSedeShort(s.codigo || s.id);
      if (short) map.set(short, short);
    });
    records.forEach((r) => {
      const short = formatSedeShort(r.sede);
      if (short) map.set(short, short);
    });
    return Array.from(map.keys()).sort();
  }, [sedes, records]);

  const filteredRecords = useMemo(() => {
    const q = normalizeTextKey(searchTerm);
    return records.filter((r) => {
      if (selectedSede !== 'ALL' && formatSedeShort(r.sede) !== selectedSede) {
        return false;
      }
      if (
        selectedEstado !== 'ALL' &&
        normalizeTextKey(r.estado) !== normalizeTextKey(selectedEstado)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        normalizeTextKey(r.idReporte).includes(q) ||
        normalizeTextKey(r.nombre).includes(q) ||
        normalizeTextKey(r.cargo).includes(q) ||
        normalizeTextKey(r.area).includes(q) ||
        normalizeTextKey(r.lugar).includes(q) ||
        normalizeTextKey(r.descripcion).includes(q) ||
        normalizeTextKey(r.loObservoEn).includes(q)
      );
    });
  }, [records, searchTerm, selectedSede, selectedEstado]);

  const stats = useMemo(() => {
    const total = records.length;
    const abiertos = records.filter(
      (r) => normalizeTextKey(r.estado) !== 'cerrado'
    ).length;
    const cerrados = total - abiertos;
    const estaSemana = records.filter(
      (r) =>
        Number(r.semana) === currentWeek &&
        Number(r.anio) === new Date().getFullYear()
    ).length;
    return { total, abiertos, cerrados, estaSemana };
  }, [records, currentWeek]);

  const handleOpenNew = () => {
    setRecordToEdit(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (rec: CondicionInseguraRecord) => {
    setRecordToEdit(rec);
    setIsModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    storageService.deleteCondicionInsegura(target.idReporte, {
      email: user?.email || 'sst@mgconsultores.com',
      name: user?.displayName || 'Usuario SST',
    });
    const driveRes = await googleDriveService.deleteCondicionInseguraFromDrive(
      target.idReporte,
      target.rowNumber
    );
    setFeedback({
      type: driveRes.success ? 'success' : 'info',
      text: driveRes.message,
    });
  };

  const handleOpenNotify = (rec: CondicionInseguraRecord) => {
    setNotifyEmails(googleDriveService.getCondicionesNotifyEmails());
    setNotifyError('');
    setNotifyTarget(rec);
  };

  const handleConfirmNotify = async () => {
    if (!notifyTarget) return;
    if (!notifyEmails.trim()) {
      setNotifyError('Ingresa al menos un correo destinatario.');
      return;
    }
    setSendingNotif(true);
    setNotifyError('');
    try {
      const res = await googleDriveService.sendCondicionInseguraNotification(
        notifyTarget,
        notifyEmails.trim()
      );
      if (res.success) {
        storageService.saveCondicionInsegura({
          ...notifyTarget,
          notificado: 'Si',
        });
        loadLocal();
        setNotifyTarget(null);
        setFeedback({ type: 'success', text: res.message });
      } else {
        setNotifyError(res.message);
      }
    } finally {
      setSendingNotif(false);
    }
  };

  const handleExportExcel = () => {
    const rows = filteredRecords.map((rec) => {
      const vals = condicionToSheetRowValues(rec);
      // En Excel no incrustar Data URLs gigantes de imágenes
      const cleanVals: Record<string, string> = {};
      CONDICIONES_INSEGURAS_HEADERS.forEach((h) => {
        const v = vals[h] || '';
        if (
          (h === 'Foto' || h === 'Firma' || h === 'Foto Cierre') &&
          v.startsWith('data:image')
        ) {
          cleanVals[h] = 'Adjunto en plataforma';
        } else {
          cleanVals[h] = v;
        }
      });
      return cleanVals;
    });

    const worksheet = XLSX.utils.json_to_sheet(rows, {
      header: CONDICIONES_INSEGURAS_HEADERS,
    });
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Condiciones Inseguras');
    XLSX.writeFile(
      workbook,
      `Condiciones_Inseguras_${getLocalTodayIso()}.xlsx`
    );
  };

  const formattedLastSync = useMemo(() => {
    if (!lastSyncIso) return null;
    try {
      return new Date(lastSyncIso).toLocaleString('es-CO', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return null;
    }
  }, [lastSyncIso]);

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0A2958] via-[#103875] to-[#0A2958] p-5 sm:p-6 text-white shadow-lg border border-white/10">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500/20 border border-amber-400/30 text-amber-300">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                  Condiciones Inseguras
                </h1>
                <span className="rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-bold text-slate-100 border border-white/15">
                  Personal
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-200/90 mt-1">
                Conectado con <strong>Otras inspecciones</strong> · hoja{' '}
                <strong>Condiciones Inseguras</strong>
                {formattedLastSync && (
                  <span className="ml-2 text-emerald-300">
                    · Últ. sync: {formattedLastSync}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSyncDrive(true, false)}
              disabled={syncing}
              className="flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-3.5 py-2 text-xs font-bold text-white transition-all cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Sincronizando...' : 'Sincronizar Drive'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filteredRecords.length === 0}
              className="flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-all cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar Excel</span>
            </button>

            {canEdit() && (
              <button
                type="button"
                onClick={handleOpenNew}
                className="flex items-center gap-2 rounded-xl bg-[#E60000] hover:bg-red-700 px-4 py-2 text-xs font-bold text-white shadow-md transition-all cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Nuevo reporte</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-sky-200 bg-sky-50 text-sky-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-0.5 hover:opacity-70 cursor-pointer"
            aria-label="Cerrar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Total reportes
            </span>
            <AlertTriangle className="h-4 w-4 text-[#0A2958]" />
          </div>
          <p className="mt-2 text-2xl font-black text-[#0A2958]">{stats.total}</p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-amber-700">
              Abiertos
            </span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-amber-700">{stats.abiertos}</p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">
              Cerrados
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-emerald-700">{stats.cerrados}</p>
        </div>

        <div className="rounded-2xl border border-sky-200 bg-sky-50/40 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-sky-700">
              Semana {currentWeek}
            </span>
            <Calendar className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-sky-700">{stats.estaSemana}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por ID, nombre, cargo, lugar o descripción..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50/50 pl-9 pr-3 py-2 text-xs text-slate-800 focus:border-[#0A2958] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0A2958]/20"
          />
        </div>

        <select
          value={selectedSede}
          onChange={(e) => setSelectedSede(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/20"
        >
          <option value="ALL">Todas las sedes</option>
          {sedeOptions.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          value={selectedEstado}
          onChange={(e) => setSelectedEstado(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/20"
        >
          <option value="ALL">Todos los estados</option>
          {ESTADOS_CONDICION_INSEGURA.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {filteredRecords.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 mb-3">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-800">
              {records.length === 0
                ? 'Aún no hay condiciones inseguras registradas'
                : 'No hay resultados para los filtros aplicados'}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {records.length === 0
                ? 'Crea un nuevo reporte o sincroniza con el archivo Otras inspecciones en Drive.'
                : 'Prueba limpiando la búsqueda o cambiando la sede/estado.'}
            </p>
            {records.length === 0 && canEdit() && (
              <button
                type="button"
                onClick={handleOpenNew}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0A2958] px-4 py-2 text-xs font-bold text-white hover:bg-[#123e80] transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Registrar primera condición</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1280px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-black uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="px-3.5 py-3">Fecha</th>
                  <th className="px-3 py-3 text-center">Semana</th>
                  <th className="px-3.5 py-3">Nombre</th>
                  <th className="px-3 py-3">Sede</th>
                  <th className="px-3.5 py-3">Área</th>
                  <th className="px-3.5 py-3">¿Lo observo en?</th>
                  <th className="px-3.5 py-3">Descripción</th>
                  <th className="px-3.5 py-3">Lugar</th>
                  <th className="px-3 py-3 text-center">Foto</th>
                  <th className="px-3 py-3 text-center">Estado</th>
                  <th className="px-3.5 py-3">Fecha cierre</th>
                  <th className="px-3 py-3 text-center">Foto Cierre</th>
                  {canAdmin() && (
                    <th className="px-3 py-3 text-center">Notificado</th>
                  )}
                  <th className="px-3.5 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.map((rec) => {
                  const isClosed = normalizeTextKey(rec.estado) === 'cerrado';
                  return (
                    <tr key={rec.idReporte} className="hover:bg-slate-50/70 transition-colors">
                      {/* 1. Fecha */}
                      <td className="px-3.5 py-3 align-top whitespace-nowrap">
                        <div className="font-bold text-slate-800">{rec.fecha || '—'}</div>
                        <div className="mt-0.5 flex items-center gap-1 text-[10px]">
                          {rec.syncedToDrive ? (
                            <span className="inline-flex items-center gap-0.5 text-emerald-600 font-semibold">
                              <Cloud className="h-3 w-3" /> Drive
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-amber-600 font-semibold">
                              <CloudOff className="h-3 w-3" /> Local
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 2. Semana */}
                      <td className="px-3 py-3 align-top text-center whitespace-nowrap">
                        <span className="font-bold text-slate-700">
                          {rec.semana || '—'}
                        </span>
                      </td>

                      {/* 3. Nombre */}
                      <td className="px-3.5 py-3 align-top max-w-[190px]">
                        <div className="font-bold text-slate-800 break-words">
                          {rec.nombre || '—'}
                        </div>
                      </td>

                      {/* 4. Sede */}
                      <td className="px-3 py-3 align-top whitespace-nowrap">
                        <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-black text-[#0A2958] border border-slate-200">
                          {formatSedeShort(rec.sede) || '—'}
                        </span>
                      </td>

                      {/* 5. Área */}
                      <td className="px-3.5 py-3 align-top max-w-[150px]">
                        <span className="text-slate-700 font-medium break-words">
                          {rec.area || '—'}
                        </span>
                      </td>

                      {/* 6. ¿Lo observo en? */}
                      <td className="px-3.5 py-3 align-top whitespace-nowrap">
                        <span className="inline-block rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800 border border-sky-200">
                          {rec.loObservoEn || '—'}
                        </span>
                      </td>

                      {/* 7. Descripción */}
                      <td className="px-3.5 py-3 align-top max-w-[240px]">
                        <p className="text-slate-700 line-clamp-3 break-words">
                          {rec.descripcion || '—'}
                        </p>
                      </td>

                      {/* 8. Lugar */}
                      <td className="px-3.5 py-3 align-top max-w-[160px]">
                        <div className="text-slate-700 font-medium break-words">
                          {rec.lugar || '—'}
                        </div>
                      </td>

                      {/* 9. Foto */}
                      <td className="px-3 py-3 align-top text-center whitespace-nowrap">
                        {rec.foto ? (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomImage({
                                src: rec.foto!,
                                title: `Foto · ${rec.fecha || rec.nombre}`,
                              })
                            }
                            className="inline-flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 hover:ring-2 hover:ring-[#0A2958] cursor-pointer"
                            title="Ver fotografía"
                          >
                            {rec.foto.startsWith('data:image') ||
                            rec.foto.startsWith('http') ? (
                              <img
                                src={rec.foto}
                                alt="Evidencia"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <ImageIcon className="h-4 w-4 text-slate-600" />
                            )}
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-300">—</span>
                        )}
                      </td>

                      {/* 10. Estado */}
                      <td className="px-3 py-3 align-top text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold border ${
                            isClosed
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {isClosed ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <AlertTriangle className="h-3 w-3" />
                          )}
                          {rec.estado || 'Abierto'}
                        </span>
                      </td>

                      {/* 11. Fecha cierre */}
                      <td className="px-3.5 py-3 align-top whitespace-nowrap text-slate-700 font-medium">
                        {rec.fechaCierre || '—'}
                      </td>

                      {/* 12. Foto Cierre */}
                      <td className="px-3 py-3 align-top text-center whitespace-nowrap">
                        {rec.fotoCierre ? (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomImage({
                                src: rec.fotoCierre!,
                                title: `Foto cierre · ${rec.fechaCierre || rec.nombre}`,
                              })
                            }
                            className="inline-flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg border-2 border-emerald-400 bg-emerald-50 hover:ring-2 hover:ring-emerald-600 cursor-pointer"
                            title="Ver foto de cierre"
                          >
                            {rec.fotoCierre.startsWith('data:image') ||
                            rec.fotoCierre.startsWith('http') ? (
                              <img
                                src={rec.fotoCierre}
                                alt="Foto cierre"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                            )}
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-300">—</span>
                        )}
                      </td>

                      {/* 13. Notificado (solo administrador) */}
                      {canAdmin() && (
                        <td className="px-3 py-3 align-top text-center whitespace-nowrap">
                          {isCondicionNotificada(rec.notificado) ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                              <Mail className="h-3 w-3" /> Sí
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                              No
                            </span>
                          )}
                        </td>
                      )}

                      <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canAdmin() && (
                            <button
                              type="button"
                              onClick={() => handleOpenNotify(rec)}
                              className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50 hover:text-indigo-800 cursor-pointer"
                              title="Enviar notificación por correo"
                            >
                              <Mail className="h-4 w-4" />
                            </button>
                          )}
                          {canEdit() && (
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(rec)}
                              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0A2958] cursor-pointer"
                              title="Editar reporte"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          {canAdmin() && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(rec)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                              title="Eliminar reporte"
                            >
                              <Trash2 className="h-4 w-4" />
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
      <CondicionInseguraModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        recordToEdit={recordToEdit}
        existingRecords={records}
        onSaved={(message, synced) => {
          loadLocal();
          setFeedback({
            type: synced ? 'success' : 'info',
            text: message,
          });
        }}
      />

      {/* Image / Signature Zoom Modal */}
      {zoomImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-4 backdrop-blur-xs"
          onClick={() => setZoomImage(null)}
        >
          <div
            className="max-w-2xl w-full overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h3 className="text-sm font-black text-[#0A2958]">{zoomImage.title}</h3>
              <button
                type="button"
                onClick={() => setZoomImage(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex items-center justify-center bg-slate-50 p-4">
              {zoomImage.src.startsWith('data:image') || zoomImage.src.startsWith('http') ? (
                <img
                  src={zoomImage.src}
                  alt={zoomImage.title}
                  className="max-h-[70vh] w-auto rounded-lg object-contain"
                />
              ) : (
                <p className="text-xs text-slate-600 break-all p-4">{zoomImage.src}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Notify Confirmation Modal (Admin only) */}
      {notifyTarget && canAdmin() && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                <Mail className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-black text-slate-900">
                  Enviar notificación por correo
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Se enviará la información de esta condición insegura y se marcará <strong>Notificado = Sí</strong>.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 space-y-1">
              <div><strong>Fecha:</strong> {notifyTarget.fecha || '—'}</div>
              <div><strong>¿Lo observo en?:</strong> {notifyTarget.loObservoEn || '—'}</div>
              <div><strong>Lugar:</strong> {notifyTarget.lugar || '—'}</div>
              <div><strong>Descripción:</strong> {notifyTarget.descripcion || '—'}</div>
              <div className="flex items-center gap-2 pt-1">
                <strong>Foto:</strong>
                {notifyTarget.foto ? (
                  notifyTarget.foto.startsWith('data:image') || notifyTarget.foto.startsWith('http') ? (
                    <img
                      src={notifyTarget.foto}
                      alt="Foto reporte"
                      className="h-12 w-12 rounded-md object-cover border border-slate-200"
                    />
                  ) : (
                    <span className="text-emerald-700 font-semibold">Adjunta en Drive</span>
                  )
                ) : (
                  <span className="text-slate-400">Sin fotografía</span>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Correo(s) destinatario(s) <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                value={notifyEmails}
                onChange={(e) => setNotifyEmails(e.target.value)}
                placeholder="ejemplo@empresa.com, jefe@empresa.com"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/20"
              />
            </div>

            {notifyError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                {notifyError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setNotifyTarget(null)}
                disabled={sendingNotif}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmNotify}
                disabled={sendingNotif}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
              >
                {sendingNotif ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>{sendingNotif ? 'Enviando...' : 'Enviar correo'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Eliminar reporte
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  ¿Confirmas eliminar la condición insegura registrada por{' '}
                  <strong>{deleteTarget.nombre}</strong>? Esta acción también intentará
                  eliminarla de Google Drive si el script está actualizado.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 cursor-pointer"
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
