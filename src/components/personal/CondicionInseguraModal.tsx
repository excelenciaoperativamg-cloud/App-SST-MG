import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  X,
  Save,
  Camera,
  Trash2,
  Search,
  AlertTriangle,
  Calendar,
  Clock,
  MapPin,
  UserCheck,
  CheckCircle2,
  Loader2,
  ChevronDown,
  Mail,
  Send,
  ShieldCheck,
  Plus,
} from 'lucide-react';
import { useSST } from '../../context/SSTContext';
import { useAuth } from '../../context/AuthContext';
import { formatSedeShort } from '../../config/constants';
import {
  CondicionInseguraRecord,
  ESTADOS_CONDICION_INSEGURA,
  OBSERVADO_EN_OPTIONS,
  generateNextCondicionId,
  getIsoWeekNumber,
  getLocalNowTime,
  getLocalTodayIso,
  getMonthNameEs,
  getYearFromIso,
  isCondicionNotificada,
  isEligibleCondicionReportante,
  normalizeTextKey,
} from '../../types/condicionesInseguras';
import { SignaturePad } from '../common/SignaturePad';
import { storageService } from '../../services/storageService';
import { googleDriveService } from '../../services/googleDriveService';

interface CondicionInseguraModalProps {
  isOpen: boolean;
  onClose: () => void;
  recordToEdit?: CondicionInseguraRecord | null;
  existingRecords: CondicionInseguraRecord[];
  onSaved: (message: string, syncedToDrive: boolean) => void;
}

function compressImageToDataUrl(file: File, maxSize = 1024, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Archivo de imagen inválido.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width >= height) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const CondicionInseguraModal: React.FC<CondicionInseguraModalProps> = ({
  isOpen,
  onClose,
  recordToEdit,
  existingRecords,
  onSaved,
}) => {
  const { workers } = useSST();
  const { user, canAdmin } = useAuth();
  const isAdmin = canAdmin();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const closeFileInputRef = useRef<HTMLInputElement | null>(null);
  const workerDropdownRef = useRef<HTMLDivElement | null>(null);

  const isEditing = Boolean(recordToEdit);

  // Solo nombres de la hoja Maestro con cargo SEGURIDAD Y SALUD EN EL TRABAJO o AUXILIAR ACONDICIONAMIENTO FÍSICO
  const eligibleWorkers = useMemo(() => {
    const filtered = workers
      .filter((w) => isEligibleCondicionReportante(w))
      .map((w) => ({
        id: w.id,
        nombre: String(w.nombre || '').trim(),
        cargo: String(w.cargo || w.puesto || '').trim(),
        sede: formatSedeShort(w.sedeId),
      }))
      .filter((w) => w.nombre.length > 0);

    // Deduplicar por nombre normalizado y ordenar alfabéticamente
    const seen = new Set<string>();
    return filtered
      .filter((w) => {
        const key = normalizeTextKey(w.nombre);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [workers]);

  const [idReporte, setIdReporte] = useState('');
  const [fecha, setFecha] = useState('');
  const [hora, setHora] = useState('');
  const [semana, setSemana] = useState(1);
  const [nombre, setNombre] = useState('');
  const [cargo, setCargo] = useState('');
  const [sede, setSede] = useState('');
  const [area, setArea] = useState('');
  const [areaOptions, setAreaOptions] = useState<string[]>(() =>
    storageService.getCondicionesAreas()
  );
  const [addingArea, setAddingArea] = useState(false);
  const [newAreaName, setNewAreaName] = useState('');
  const [loObservoEn, setLoObservoEn] = useState('Equipos');
  const [descripcion, setDescripcion] = useState('');
  const [lugar, setLugar] = useState('');
  const [foto, setFoto] = useState('');
  const [firma, setFirma] = useState('');
  const [estado, setEstado] = useState('Abierto');
  const [fechaCierre, setFechaCierre] = useState('');
  const [fotoCierre, setFotoCierre] = useState('');
  const [notificado, setNotificado] = useState<'Si' | 'No'>('No');
  const [notifyEmails, setNotifyEmails] = useState('');
  const [sendingNotif, setSendingNotif] = useState(false);
  const [showSendConfirm, setShowSendConfirm] = useState(false);
  const [notifFeedback, setNotifFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [workerSearch, setWorkerSearch] = useState('');
  const [workerMenuOpen, setWorkerMenuOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [compressingClosePhoto, setCompressingClosePhoto] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (recordToEdit) {
      const f = recordToEdit.fecha || getLocalTodayIso();
      setIdReporte(recordToEdit.idReporte);
      setFecha(f);
      setHora(recordToEdit.hora || getLocalNowTime());
      setSemana(recordToEdit.semana || getIsoWeekNumber(f));
      setNombre(recordToEdit.nombre || '');
      setCargo(recordToEdit.cargo || '');
      setSede(formatSedeShort(recordToEdit.sede));
      setArea(recordToEdit.area || '');
      setLoObservoEn(recordToEdit.loObservoEn || 'Equipos');
      setDescripcion(recordToEdit.descripcion || '');
      setLugar(recordToEdit.lugar || '');
      setFoto(recordToEdit.foto || '');
      setFirma(recordToEdit.firma || '');
      const nextEstado = recordToEdit.estado || 'Abierto';
      setEstado(nextEstado);
      setFechaCierre(nextEstado === 'Cerrado' ? recordToEdit.fechaCierre || '' : '');
      setFotoCierre(nextEstado === 'Cerrado' ? recordToEdit.fotoCierre || '' : '');
      setNotificado(isCondicionNotificada(recordToEdit.notificado) ? 'Si' : 'No');
      setWorkerSearch(recordToEdit.nombre || '');
    } else {
      const today = getLocalTodayIso();
      const nowTime = getLocalNowTime();
      setIdReporte(generateNextCondicionId(existingRecords, today));
      setFecha(today);
      setHora(nowTime);
      setSemana(getIsoWeekNumber(today));
      setNombre('');
      setCargo('');
      setSede('');
      setArea('');
      setLoObservoEn('Equipos');
      setDescripcion('');
      setLugar('');
      setFoto('');
      setFirma('');
      setEstado('Abierto');
      setFechaCierre('');
      setFotoCierre('');
      setNotificado('No');
      setWorkerSearch('');
    }
    setAreaOptions(storageService.getCondicionesAreas());
    setAddingArea(false);
    setNewAreaName('');
    setNotifyEmails(googleDriveService.getCondicionesNotifyEmails());
    setShowSendConfirm(false);
    setNotifFeedback(null);
    setWorkerMenuOpen(false);
    setErrorMsg('');
  }, [isOpen, recordToEdit, existingRecords]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        workerDropdownRef.current &&
        !workerDropdownRef.current.contains(e.target as Node)
      ) {
        setWorkerMenuOpen(false);
      }
    };
    if (workerMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [workerMenuOpen]);

  const filteredWorkers = useMemo(() => {
    const q = normalizeTextKey(workerSearch);
    if (!q) return eligibleWorkers;
    return eligibleWorkers.filter(
      (w) =>
        normalizeTextKey(w.nombre).includes(q) ||
        normalizeTextKey(w.cargo).includes(q) ||
        normalizeTextKey(w.sede).includes(q)
    );
  }, [eligibleWorkers, workerSearch]);

  if (!isOpen) return null;

  const handleSelectWorker = (w: { nombre: string; cargo: string; sede: string }) => {
    setNombre(w.nombre);
    setCargo(w.cargo);
    setSede(formatSedeShort(w.sede));
    setWorkerSearch(w.nombre);
    setWorkerMenuOpen(false);
    setErrorMsg('');
  };

  const handleEstadoChange = (nextEstado: string) => {
    setEstado(nextEstado);
    if (nextEstado !== 'Cerrado') {
      setFechaCierre('');
      setFotoCierre('');
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Selecciona un archivo de imagen válido.');
      return;
    }
    setCompressingPhoto(true);
    setErrorMsg('');
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setFoto(dataUrl);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al procesar la fotografía.');
    } finally {
      setCompressingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleClosePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Selecciona un archivo de imagen válido para la foto de cierre.');
      return;
    }
    setCompressingClosePhoto(true);
    setErrorMsg('');
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setFotoCierre(dataUrl);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al procesar la foto de cierre.');
    } finally {
      setCompressingClosePhoto(false);
      if (closeFileInputRef.current) closeFileInputRef.current.value = '';
    }
  };

  const buildDraftRecord = (overrideNotificado?: 'Si' | 'No'): CondicionInseguraRecord => ({
    idReporte,
    fecha,
    anio: getYearFromIso(fecha),
    mes: getMonthNameEs(fecha),
    semana: getIsoWeekNumber(fecha),
    hora,
    cargo: cargo.trim(),
    sede: formatSedeShort(sede),
    area: area.trim(),
    nombre: nombre.trim(),
    loObservoEn,
    descripcion: descripcion.trim(),
    lugar: lugar.trim(),
    foto,
    firma,
    estado,
    fechaCierre: estado === 'Cerrado' ? fechaCierre : '',
    fotoCierre: estado === 'Cerrado' ? fotoCierre : '',
    notificado: isAdmin ? (overrideNotificado ?? notificado) : (recordToEdit?.notificado || 'No'),
    rowNumber: recordToEdit?.rowNumber,
    syncedToDrive: false,
    createdAt: recordToEdit?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    createdBy: user?.email || user?.displayName || 'Sistema SST',
  });

  const handleConfirmSendNotification = async () => {
    setNotifFeedback(null);
    const cleanEmails = notifyEmails.trim();
    if (!cleanEmails) {
      setNotifFeedback({ type: 'error', text: 'Ingresa al menos un correo destinatario.' });
      return;
    }
    setSendingNotif(true);
    try {
      const draft = buildDraftRecord('Si');
      const res = await googleDriveService.sendCondicionInseguraNotification(draft, cleanEmails);
      if (res.success) {
        setNotificado('Si');
        storageService.saveCondicionInsegura({
          ...draft,
          notificado: 'Si',
          syncedToDrive: recordToEdit?.syncedToDrive ?? false,
        });
        setShowSendConfirm(false);
        setNotifFeedback({ type: 'success', text: res.message });
      } else {
        setNotifFeedback({ type: 'error', text: res.message });
      }
    } finally {
      setSendingNotif(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!nombre.trim()) {
      setErrorMsg(
        'Selecciona un nombre con cargo SEGURIDAD Y SALUD EN EL TRABAJO o AUXILIAR ACONDICIONAMIENTO FÍSICO.'
      );
      return;
    }
    if (!loObservoEn.trim()) {
      setErrorMsg('Selecciona dónde se observó la condición insegura.');
      return;
    }
    if (!descripcion.trim()) {
      setErrorMsg('Ingresa la descripción de la condición insegura.');
      return;
    }
    if (!lugar.trim()) {
      setErrorMsg('Ingresa el lugar exacto donde se observó.');
      return;
    }
    if (estado === 'Cerrado' && !fechaCierre) {
      setErrorMsg('Indica la fecha de cierre para marcar el reporte como Cerrado.');
      return;
    }
    if (estado === 'Cerrado' && !fotoCierre) {
      setErrorMsg('Adjunta la foto de cierre para marcar el reporte como Cerrado.');
      return;
    }

    const wasNotified = isCondicionNotificada(recordToEdit?.notificado);
    const shouldAutoNotify = isAdmin && notificado === 'Si' && !wasNotified;
    if (shouldAutoNotify && !notifyEmails.trim()) {
      setErrorMsg('Ingresa el correo destinatario para enviar la notificación automática al marcar Notificado = Sí.');
      return;
    }

    setSaving(true);
    try {
      // Año y Mes se calculan automáticamente desde Fecha (no se muestran en el formulario)
      const record = buildDraftRecord();

      const savedLocal = storageService.saveCondicionInsegura(record, {
        email: user?.email || 'sst@mgconsultores.com',
        name: user?.displayName || 'Usuario SST',
      });

      const driveRes = await googleDriveService.saveCondicionInseguraToDrive(savedLocal);
      let finalMessage = driveRes.message;
      let finalRecord = savedLocal;
      if (driveRes.success) {
        finalRecord = storageService.saveCondicionInsegura({
          ...savedLocal,
          rowNumber: driveRes.rowNumber ?? savedLocal.rowNumber,
          syncedToDrive: true,
        });
      }

      if (shouldAutoNotify) {
        const mailRes = await googleDriveService.sendCondicionInseguraNotification(
          finalRecord,
          notifyEmails.trim()
        );
        finalMessage = mailRes.success
          ? `${finalMessage} ${mailRes.message}`
          : `${finalMessage} (${mailRes.message})`;
      }

      onSaved(finalMessage, driveRes.success);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al guardar el reporte.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-3 sm:p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-[#0A2958] px-5 py-4 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 border border-amber-400/30">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-black tracking-tight truncate">
                {isEditing ? 'Editar Condición Insegura' : 'Nueva Condición Insegura'}
              </h2>
              <p className="text-xs text-slate-200/90 truncate">
                Archivo: Otras inspecciones · Hoja: Condiciones Inseguras
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Cerrar formulario"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Metadatos automáticos (Id_Reporte, Año y Mes ocultos en el formulario) */}
          <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
            <div>
              <label className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                <Calendar className="h-3 w-3 text-slate-400" />
                Fecha
              </label>
              <input
                type="date"
                value={fecha}
                readOnly
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                Semana
              </label>
              <input
                type="text"
                value={String(semana)}
                readOnly
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 cursor-not-allowed"
              />
            </div>

            <div>
              <label className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                <Clock className="h-3 w-3 text-slate-400" />
                Hora
              </label>
              <input
                type="text"
                value={hora}
                readOnly
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 cursor-not-allowed"
              />
            </div>
          </div>

          {/* Datos del Reportante */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#0A2958]">
                <UserCheck className="h-4 w-4 text-emerald-600" />
                Datos del Reportante
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              {/* Nombre searchable selector */}
              <div className="sm:col-span-6 relative" ref={workerDropdownRef}>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={workerSearch}
                    onFocus={() => setWorkerMenuOpen(true)}
                    onChange={(e) => {
                      setWorkerSearch(e.target.value);
                      setWorkerMenuOpen(true);
                      if (!e.target.value.trim()) {
                        setNombre('');
                        setCargo('');
                        setSede('');
                      }
                    }}
                    placeholder="Buscar nombre..."
                    className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-8 py-2.5 text-xs font-medium text-slate-800 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setWorkerMenuOpen((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                    aria-label="Desplegar lista de nombres"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>

                {workerMenuOpen && (
                  <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl py-1">
                    {filteredWorkers.length === 0 ? (
                      <div className="px-3 py-3 text-center text-xs text-slate-500">
                        {eligibleWorkers.length === 0
                          ? 'No hay registros activos con cargo SEGURIDAD Y SALUD EN EL TRABAJO o AUXILIAR ACONDICIONAMIENTO FÍSICO en Maestro.'
                          : 'No se encontraron coincidencias.'}
                      </div>
                    ) : (
                      filteredWorkers.map((w) => {
                        const selected = normalizeTextKey(w.nombre) === normalizeTextKey(nombre);
                        return (
                          <button
                            key={w.id || w.nombre}
                            type="button"
                            onClick={() => handleSelectWorker(w)}
                            className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                              selected
                                ? 'bg-[#0A2958]/10 text-[#0A2958] font-bold'
                                : 'hover:bg-slate-50 text-slate-800'
                            }`}
                          >
                            <div className="min-w-0 pr-2">
                              <div className="truncate font-semibold">{w.nombre}</div>
                              <div className="truncate text-[11px] text-slate-500">
                                {w.cargo}
                              </div>
                            </div>
                            <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 border border-slate-200">
                              {formatSedeShort(w.sede) || '—'}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Cargo auto */}
              <div className="sm:col-span-4">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cargo
                </label>
                <input
                  type="text"
                  value={cargo}
                  readOnly
                  placeholder="Automático al elegir nombre"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 cursor-not-allowed"
                />
              </div>

              {/* Sede auto */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Sede
                </label>
                <input
                  type="text"
                  value={formatSedeShort(sede)}
                  readOnly
                  placeholder="—"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-center text-[#0A2958] cursor-not-allowed"
                />
              </div>

              {/* Área (después de Sede, permite agregar más opciones) */}
              <div className="sm:col-span-12">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Área
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingArea((prev) => !prev);
                      setNewAreaName('');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0A2958] hover:underline cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{addingArea ? 'Cancelar' : 'Agregar otra área'}</span>
                  </button>
                </div>

                {addingArea ? (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newAreaName}
                      onChange={(e) => setNewAreaName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const trimmed = newAreaName.trim();
                          if (!trimmed) return;
                          const updated = storageService.addCondicionArea(trimmed);
                          setAreaOptions(updated);
                          const matched = updated.find(
                            (a) => normalizeTextKey(a) === normalizeTextKey(trimmed)
                          );
                          setArea(matched || trimmed);
                          setNewAreaName('');
                          setAddingArea(false);
                        }
                      }}
                      placeholder="Escribe el nombre de la nueva área..."
                      className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs text-slate-800 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/20"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = newAreaName.trim();
                        if (!trimmed) return;
                        const updated = storageService.addCondicionArea(trimmed);
                        setAreaOptions(updated);
                        const matched = updated.find(
                          (a) => normalizeTextKey(a) === normalizeTextKey(trimmed)
                        );
                        setArea(matched || trimmed);
                        setNewAreaName('');
                        setAddingArea(false);
                      }}
                      className="rounded-xl bg-[#0A2958] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#123e80] cursor-pointer"
                    >
                      Agregar
                    </button>
                  </div>
                ) : (
                  <select
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-medium text-slate-800 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/20"
                  >
                    <option value="">Seleccionar área...</option>
                    {areaOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>

          {/* Detalle de la Condición Insegura */}
          <div className="space-y-4 border-t border-slate-100 pt-4">
            <h3 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#0A2958]">
              <MapPin className="h-4 w-4 text-red-600" />
              Detalle de la Observación
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  ¿Lo observo en? <span className="text-red-600">*</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {OBSERVADO_EN_OPTIONS.map((opt) => {
                    const active = loObservoEn === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setLoObservoEn(opt)}
                        className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? 'border-[#0A2958] bg-[#0A2958] text-white shadow-sm'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Lugar <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={lugar}
                  onChange={(e) => setLugar(e.target.value)}
                  placeholder="Ej. Poscosecha, Bloque 3, Bodega..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs text-slate-800 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/20"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Descripción <span className="text-red-600">*</span>
              </label>
              <textarea
                rows={3}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Describe detalladamente la condición insegura observada y el riesgo potencial..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs text-slate-800 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/20 resize-y"
                required
              />
            </div>
          </div>

          {/* Evidencia fotográfica y Firma */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-100 pt-4">
            {/* Foto */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                Foto
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoSelect}
                className="hidden"
              />
              {foto ? (
                <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  <img
                    src={foto}
                    alt="Evidencia de condición insegura"
                    className="h-44 w-full object-cover"
                  />
                  <div className="flex items-center justify-between border-t border-slate-200 bg-white px-3 py-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs font-bold text-[#0A2958] hover:underline cursor-pointer"
                    >
                      Cambiar foto
                    </button>
                    <button
                      type="button"
                      onClick={() => setFoto('')}
                      className="flex items-center gap-1 text-xs font-bold text-red-600 hover:underline cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Quitar
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={compressingPhoto}
                  className="flex h-44 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 text-slate-600 transition-colors hover:border-[#0A2958] hover:bg-slate-100/70 cursor-pointer"
                >
                  {compressingPhoto ? (
                    <>
                      <Loader2 className="h-6 w-6 animate-spin text-[#0A2958]" />
                      <span className="text-xs font-semibold">Procesando imagen...</span>
                    </>
                  ) : (
                    <>
                      <Camera className="h-7 w-7 text-slate-400" />
                      <span className="text-xs font-bold">Tomar o adjuntar fotografía</span>
                      <span className="text-[11px] text-slate-400">JPG, PNG o WebP</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Firma */}
            <div>
              <SignaturePad
                label="Firma"
                sublabel="Firma de quien reporta la condición insegura"
                value={firma}
                onChange={setFirma}
              />
            </div>
          </div>

          {/* Estado y Fecha cierre */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-slate-100 pt-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Estado <span className="text-red-600">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                {ESTADOS_CONDICION_INSEGURA.map((st) => {
                  const active = estado === st;
                  const isClosed = st === 'Cerrado';
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleEstadoChange(st)}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition-all cursor-pointer ${
                        active
                          ? isClosed
                            ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                            : 'border-amber-600 bg-amber-500 text-white shadow-sm'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {isClosed ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      )}
                      {st}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Fecha cierre {estado === 'Cerrado' && <span className="text-red-600">*</span>}
              </label>
              <input
                type="date"
                value={estado === 'Cerrado' ? fechaCierre : ''}
                onChange={(e) => setFechaCierre(e.target.value)}
                disabled={estado !== 'Cerrado'}
                required={estado === 'Cerrado'}
                className={`w-full rounded-xl border px-3 py-2.5 text-xs focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/20 ${
                  estado === 'Cerrado'
                    ? 'border-slate-300 bg-white text-slate-800'
                    : 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                }`}
              />
            </div>
          </div>

          {/* Foto Cierre (obligatoria si Estado === Cerrado) */}
          {estado === 'Cerrado' && (
            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
              <label className="block text-xs font-bold text-emerald-900">
                Foto Cierre <span className="text-red-600">*</span>
              </label>
              <p className="text-[11px] text-emerald-800/80">
                Adjunta la evidencia fotográfica que demuestre el cierre de la condición insegura.
              </p>
              <input
                ref={closeFileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleClosePhotoSelect}
                className="hidden"
              />
              {fotoCierre ? (
                <div className="relative overflow-hidden rounded-xl border border-emerald-200 bg-white">
                  {fotoCierre.startsWith('data:image') || fotoCierre.startsWith('http') ? (
                    <img
                      src={fotoCierre}
                      alt="Evidencia de cierre"
                      className="h-44 w-full object-cover"
                    />
                  ) : (
                    <div className="p-4 text-xs text-slate-700 break-all">
                      Archivo registrado en Drive: <strong>{fotoCierre}</strong>
                    </div>
                  )}
                  <div className="flex items-center justify-between border-t border-emerald-100 bg-white px-3 py-2">
                    <button
                      type="button"
                      onClick={() => closeFileInputRef.current?.click()}
                      className="text-xs font-bold text-[#0A2958] hover:underline cursor-pointer"
                    >
                      Cambiar foto de cierre
                    </button>
                    <button
                      type="button"
                      onClick={() => setFotoCierre('')}
                      className="flex items-center gap-1 text-xs font-bold text-red-600 hover:underline cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Quitar
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => closeFileInputRef.current?.click()}
                  disabled={compressingClosePhoto}
                  className="flex h-36 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-emerald-300 bg-white text-emerald-800 transition-colors hover:border-emerald-500 hover:bg-emerald-50/60 cursor-pointer"
                >
                  {compressingClosePhoto ? (
                    <>
                      <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
                      <span className="text-xs font-semibold">Procesando foto de cierre...</span>
                    </>
                  ) : (
                    <>
                      <Camera className="h-6 w-6 text-emerald-600" />
                      <span className="text-xs font-bold">Tomar o adjuntar foto de cierre</span>
                      <span className="text-[11px] text-emerald-700/70">Requerida para estado Cerrado</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {/* Notificado (solo visible y editable para administrador) */}
          {isAdmin && (
            <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-indigo-700" />
                  <h3 className="text-xs font-black uppercase tracking-wider text-indigo-900">
                    Notificado (solo administrador)
                  </h3>
                </div>
                <div className="inline-flex rounded-xl border border-indigo-200 bg-white p-0.5">
                  {(['No', 'Si'] as const).map((opt) => {
                    const active = notificado === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setNotificado(opt)}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? opt === 'Si'
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : 'bg-slate-600 text-white shadow-xs'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {opt === 'Si' ? 'Sí' : 'No'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-8">
                  <label className="block text-[11px] font-bold text-indigo-900 mb-1">
                    Correo(s) destinatario(s) (separados por coma)
                  </label>
                  <input
                    type="text"
                    value={notifyEmails}
                    onChange={(e) => setNotifyEmails(e.target.value)}
                    placeholder="ejemplo@empresa.com, responsable@empresa.com"
                    className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/20"
                  />
                </div>
                <div className="sm:col-span-4">
                  <button
                    type="button"
                    onClick={() => {
                      setNotifFeedback(null);
                      setShowSendConfirm(true);
                    }}
                    disabled={sendingNotif}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Enviar notificación</span>
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-indigo-900/75">
                Al notificar se enviará un correo automático con: <strong>Fecha</strong>, <strong>¿Lo observo en?</strong>, <strong>Descripción</strong>, <strong>Lugar</strong> y <strong>Foto</strong>.
              </p>

              {notifFeedback && (
                <div
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                    notifFeedback.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-red-200 bg-red-50 text-red-700'
                  }`}
                >
                  {notifFeedback.text}
                </div>
              )}

              {showSendConfirm && (
                <div className="rounded-xl border border-indigo-300 bg-white p-3.5 space-y-2.5 shadow-sm">
                  <div className="text-xs font-black text-[#0A2958]">
                    ¿Confirmar envío de correo de notificación?
                  </div>
                  <div className="text-[11px] text-slate-600 space-y-0.5">
                    <div><strong>Para:</strong> {notifyEmails.trim() || '(Sin correo definido)'}</div>
                    <div><strong>Fecha:</strong> {fecha || '—'}</div>
                    <div><strong>¿Lo observo en?:</strong> {loObservoEn || '—'}</div>
                    <div><strong>Lugar:</strong> {lugar || '—'}</div>
                    <div><strong>Descripción:</strong> {descripcion || '—'}</div>
                    <div><strong>Foto:</strong> {foto ? 'Adjunta' : 'Sin fotografía'}</div>
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowSendConfirm(false)}
                      disabled={sendingNotif}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmSendNotification}
                      disabled={sendingNotif}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer disabled:opacity-60"
                    >
                      {sendingNotif ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Send className="h-3 w-3" />
                      )}
                      <span>Confirmar y enviar</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center justify-center gap-2 rounded-xl bg-[#0A2958] px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-[#123e80] disabled:opacity-60 transition-all cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Guardando y sincronizando...</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>{isEditing ? 'Guardar cambios' : 'Registrar condición'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
