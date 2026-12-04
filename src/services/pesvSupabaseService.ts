import { createClient, Session, User } from '@supabase/supabase-js';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { pesvDriveService } from './pesvDriveService';
import { storageService } from './storageService';

export const PESV_SUPABASE_URL = 'https://rtdnsyjnyjamlmuvdmay.supabase.co';
export const PESV_SUPABASE_KEY = 'sb_publishable_ul9JfRzCrOKgIjB0DdBnlg_aT3xRicg';

// Isolated Supabase client so PESV auth never collides with SG-SST local storage
export const pesvSupabase = createClient(PESV_SUPABASE_URL, PESV_SUPABASE_KEY, {
  auth: {
    storageKey: 'mg_sst_pesv_supabase_auth',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

const LOCAL_PESV_KEY = 'mg_sst_pesv_local_store_v1';

export type PesvSede = 'HA' | 'SC' | 'MG' | string;
export type PesvRole = 'admin' | 'pesv' | 'consulta';

export interface PesvProfile {
  id: string;
  nombre: string | null;
  rol: PesvRole;
  sedes_permitidas: string[];
  activo: boolean;
  created_at?: string;
}

export interface PesvWorker {
  id: string;
  nombre: string;
  cedula: string;
  area: string;
  sede: PesvSede;
  tipo_usuario: string;
  estado: 'Activo' | 'Inactivo' | string;
  created_at?: string;
  updated_at?: string;
}

export interface PesvVehicle {
  id: string;
  tipo: string;
  placa: string | null;
  tarjeta_propiedad: string | null;
  codigo_interno: string | null;
  trabajador_id: string;
  cedula_responsable: string;
  area: string;
  sede: PesvSede;
  foto_path?: string | null;
  soat_vencimiento?: string | null;
  tecnomecanica_vencimiento?: string | null;
  licencia_vencimiento?: string | null;
  created_at?: string;
}

export interface PesvTicket {
  id: string;
  consecutivo: string;
  trabajador_id: string;
  vehiculo_id: string;
  sede: PesvSede;
  fecha: string;
  hora?: string | null;
  lugar?: string | null;
  observaciones?: string | null;
  respuestas: Record<string, string>;
  hallazgos: string[];
  estado_seguimiento: string;
  created_at?: string;
}

export interface PesvDocument {
  id: string;
  vehiculo_id: string;
  sede: PesvSede;
  nombre_documento: string;
  numero_documento?: string | null;
  fecha_expedicion?: string | null;
  fecha_vencimiento?: string | null;
  archivo_path: string;
  local_data_url?: string;
  created_at?: string;
}

export interface PesvArea {
  id: string;
  nombre: string;
  activo: boolean;
}

export interface PesvPublicVehicleData {
  id: string;
  tipo: string;
  identificacion: string;
  responsable?: string;
  area?: string;
  sede?: string;
  soat_vencimiento?: string | null;
  tecnomecanica_vencimiento?: string | null;
}

export interface PesvPublicSearchResult {
  id: string;
  tipo: string;
  identificacion: string;
}

export interface PesvDataset {
  workers: PesvWorker[];
  vehicles: PesvVehicle[];
  tickets: PesvTicket[];
  docs: PesvDocument[];
  areas: PesvArea[];
}

export const PESV_VEHICLE_TYPES = [
  'Carro',
  'Motocicleta',
  'Motocicleta eléctrica',
  'Patineta eléctrica',
  'Bicicleta',
] as const;

export const PESV_NO_PLATE_TYPES = [
  'Motocicleta eléctrica',
  'Patineta eléctrica',
  'Bicicleta',
] as const;

export const PESV_SEDES: PesvSede[] = ['HA', 'SC', 'MG'];

export const PESV_DEFAULT_AREAS = [
  'Alstroemerias',
  'Bombas MIPE',
  'Bombas MIRFE',
  'MIRFE',
  'MIPE',
  'Poscosecha',
  'Oficinas',
  'Gipsophilia',
  'Astronovas',
  'Cultivo',
  'Bloques',
  'Mantenimiento',
  'Riego',
  'Fumigación',
  'Cuartos fríos',
  'Bodega',
  'Transporte',
  'Casino',
  'SST',
];

export const PESV_CHECKS = [
  '¿Cumple las normas de seguridad vial establecidas por la empresa?',
  '¿Excede los límites de velocidad establecidos?',
  '¿Cuenta con los elementos de seguridad adecuados?',
  '¿Tiene el casco correctamente abrochado cuando corresponde?',
  '¿Utiliza el chaleco reflectivo cuando es obligatorio?',
  '¿Cuenta con luces delanteras y traseras en condiciones adecuadas?',
  '¿Respeta las señales de tránsito?',
  '¿Respeta las zonas peatonales y los senderos autorizados?',
  '¿Utiliza adecuadamente los elementos de protección?',
  '¿Realiza maniobras peligrosas o imprudentes?',
  '¿Utiliza el celular mientras conduce?',
  '¿Cumple las normas internas de movilidad de la empresa?',
];

export const PESV_DOC_TYPES = [
  'Licencia de conducción',
  'Tarjeta de propiedad',
  'SOAT',
  'Revisión técnico-mecánica',
  'Póliza de seguro',
  'Otro',
];

export function mapSgsstSiteToPesv(siteId?: string): string {
  const upper = String(siteId || '').trim().toUpperCase();
  if (!upper || upper === 'TODAS') return 'TODAS';
  if (upper === 'MG-HA' || upper === 'HA') return 'HA';
  if (upper === 'MG-SC' || upper === 'SC') return 'SC';
  if (upper === 'MG-MG' || upper === 'MG') return 'MG';
  if (upper === 'MG-JA' || upper === 'JA') return 'JA';
  if (upper === 'MG-ER' || upper === 'ER') return 'ER';
  return upper;
}

export function formatPesvDate(v?: string | null): string {
  if (!v) return '—';
  const clean = String(v).slice(0, 10);
  const parsed = new Date(`${clean}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return clean;
  return parsed.toLocaleDateString('es-CO');
}

export function daysUntilPesvDate(ymd?: string | null): number | null {
  if (!ymd) return null;
  const parts = String(ymd).slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

export function getPesvVehicleLabel(v?: Partial<PesvVehicle> | null): string {
  if (!v) return 'Sin identificación';
  return v.placa || v.codigo_interno || 'Sin identificación';
}

export function isNoPlateVehicleType(tipo?: string): boolean {
  return (PESV_NO_PLATE_TYPES as readonly string[]).includes(String(tipo || ''));
}

export function getExpectedInternalPrefix(tipo: string): string {
  if (tipo === 'Bicicleta') return 'MG-BIC-';
  if (tipo === 'Motocicleta eléctrica') return 'MG-ME-';
  return 'MG-PE-';
}

export function getPesvPublicBaseUrl(): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  return url.toString();
}

export function buildVehicleQrUrl(vehicleId: string): string {
  const url = new URL(getPesvPublicBaseUrl());
  url.searchParams.set('vehiculo', vehicleId);
  return url.toString();
}

export function buildGeneralTicketQrUrl(): string {
  const url = new URL(getPesvPublicBaseUrl());
  url.searchParams.set('comparendo', 'publico');
  return url.toString();
}

interface LocalPesvStore extends PesvDataset {
  disabledAreaNames?: string[];
}

function normalizeAreaName(name: string): string {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function mergeCatalogAreas(
  primaryAreas: PesvArea[],
  sstAreaNames: string[],
  disabledNames: string[] = []
): PesvArea[] {
  const disabledSet = new Set(disabledNames.map(normalizeAreaName).filter(Boolean));
  const seen = new Set<string>();
  const merged: PesvArea[] = [];

  primaryAreas.forEach((area) => {
    const clean = String(area?.nombre || '').trim();
    const norm = normalizeAreaName(clean);
    if (!clean || !norm || area.activo === false || disabledSet.has(norm) || seen.has(norm)) {
      return;
    }
    seen.add(norm);
    merged.push({ id: area.id, nombre: clean, activo: true });
  });

  sstAreaNames.forEach((rawName, idx) => {
    const clean = String(rawName || '').trim();
    const norm = normalizeAreaName(clean);
    if (!clean || !norm || disabledSet.has(norm) || seen.has(norm)) {
      return;
    }
    seen.add(norm);
    merged.push({
      id: `sst-area-${idx + 1}-${norm.replace(/[^a-z0-9]/g, '_')}`,
      nombre: clean,
      activo: true,
    });
  });

  return merged;
}

function getDefaultAreasList(): PesvArea[] {
  return PESV_DEFAULT_AREAS.map((nombre, idx) => ({
    id: `local-area-${idx + 1}`,
    nombre,
    activo: true,
  }));
}

function readLocalPesvStore(): LocalPesvStore {
  try {
    const raw = localStorage.getItem(LOCAL_PESV_KEY);
    if (!raw) {
      return {
        workers: [],
        vehicles: [],
        tickets: [],
        docs: [],
        areas: getDefaultAreasList(),
        disabledAreaNames: [],
      };
    }
    const parsed = JSON.parse(raw) as Partial<LocalPesvStore>;
    return {
      workers: Array.isArray(parsed.workers) ? parsed.workers : [],
      vehicles: Array.isArray(parsed.vehicles) ? parsed.vehicles : [],
      tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [],
      docs: Array.isArray(parsed.docs) ? parsed.docs : [],
      areas:
        Array.isArray(parsed.areas) && parsed.areas.length > 0
          ? parsed.areas
          : getDefaultAreasList(),
      disabledAreaNames: Array.isArray(parsed.disabledAreaNames) ? parsed.disabledAreaNames : [],
    };
  } catch {
    return {
      workers: [],
      vehicles: [],
      tickets: [],
      docs: [],
      areas: getDefaultAreasList(),
      disabledAreaNames: [],
    };
  }
}

function writeLocalPesvStore(data: LocalPesvStore): void {
  try {
    localStorage.setItem(LOCAL_PESV_KEY, JSON.stringify(data));
  } catch (e) {
    console.warn('No se pudo guardar almacenamiento local PESV:', e);
  }
}

function mergeById<T extends { id: string }>(remote: T[], local: T[]): T[] {
  const map = new Map<string, T>();
  local.forEach((item) => map.set(item.id, item));
  remote.forEach((item) => map.set(item.id, item));
  return Array.from(map.values());
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No fue posible leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

export function downloadPesvTicketPDF(
  ticket: Partial<PesvTicket> & { consecutivo: string; fecha: string; sede: string; hallazgos: string[] },
  worker?: PesvWorker | null,
  vehicle?: PesvVehicle | null,
  totalTicketsForWorker = 1
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });

  doc.setFillColor(10, 41, 88);
  doc.rect(0, 0, 216, 28, 'F');
  doc.setFillColor(230, 0, 0);
  doc.rect(0, 28, 216, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('MG CONSULTORES S.A.S.', 14, 12);
  doc.setFontSize(11);
  doc.text('COMPARENDO EDUCATIVO DE SEGURIDAD VIAL · PESV', 14, 19);
  doc.setFontSize(9);
  doc.text(`Consecutivo: ${ticket.consecutivo}`, 14, 24.5);

  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);

  autoTable(doc, {
    startY: 36,
    head: [['Campo', 'Detalle', 'Campo', 'Detalle']],
    body: [
      ['Fecha', formatPesvDate(ticket.fecha), 'Hora', ticket.hora || '—'],
      ['Sede', ticket.sede, 'Estado', ticket.estado_seguimiento || 'Pendiente'],
      ['Trabajador', worker?.nombre || 'No encontrado', 'Cédula', worker?.cedula || '—'],
      ['Área', vehicle?.area || worker?.area || '—', 'Vehículo', `${vehicle?.tipo || ''} · ${getPesvVehicleLabel(vehicle)}`],
      ['Lugar de la novedad', ticket.lugar || '—', 'Acumulado', `${totalTicketsForWorker} comparendo(s)`],
    ],
    theme: 'grid',
    headStyles: { fillColor: [10, 41, 88], textColor: 255, fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 3 },
  });

  const afterTableY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 95;
  let y = afterTableY + 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(10, 41, 88);
  doc.text('Comportamientos identificados (No cumple)', 14, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  (ticket.hallazgos || []).forEach((h, i) => {
    const lines = doc.splitTextToSize(`${i + 1}. ${h}`, 185);
    doc.text(lines, 14, y);
    y += lines.length * 5;
  });

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(10, 41, 88);
  doc.text('Observaciones', 14, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const obsLines = doc.splitTextToSize(ticket.observaciones || 'Sin observaciones adicionales.', 185);
  doc.text(obsLines, 14, y);
  y += obsLines.length * 5 + 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(totalTicketsForWorker > 3 ? 185 : 10, totalTicketsForWorker > 3 ? 28 : 41, totalTicketsForWorker > 3 ? 28 : 88);
  doc.text('Seguimiento educativo', 14, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const followText =
    totalTicketsForWorker > 3
      ? `El trabajador registra ${totalTicketsForWorker} comparendo(s) educativo(s). ALERTA DE REINCIDENCIA: requiere intervención y seguimiento por PESV y SST.`
      : `El trabajador registra ${totalTicketsForWorker} comparendo(s) educativo(s). Se recomienda reforzar el comportamiento seguro.`;
  const followLines = doc.splitTextToSize(followText, 185);
  doc.text(followLines, 14, y);
  y += followLines.length * 5 + 14;

  doc.setDrawColor(100, 116, 139);
  doc.line(14, y, 92, y);
  doc.line(118, y, 196, y);
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('Firma del trabajador', 14, y + 5);
  doc.text('Responsable PESV / SST', 118, y + 5);

  doc.save(`Comparendo_${ticket.consecutivo}.pdf`);
}

export const pesvService = {
  async getSession(): Promise<{ session: Session | null; user: User | null }> {
    const { data, error } = await pesvSupabase.auth.getSession();
    if (error) return { session: null, user: null };
    return { session: data.session, user: data.session?.user || null };
  },

  async signIn(email: string, password: string): Promise<{ session: Session; profile: PesvProfile }> {
    const { data, error } = await pesvSupabase.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      throw new Error(error?.message || 'Credenciales inválidas en Supabase PESV.');
    }
    const profile = await this.getActiveProfile(data.session.user.id);
    return { session: data.session, profile };
  },

  async signOut(): Promise<void> {
    await pesvSupabase.auth.signOut();
  },

  async getActiveProfile(userId: string): Promise<PesvProfile> {
    const { data, error } = await pesvSupabase
      .from('mg_perfiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error || !data || !data.activo) {
      await pesvSupabase.auth.signOut();
      throw new Error(
        'Tu usuario no tiene un perfil activo en MG MOVILIDAD SEGURA. Solicita al administrador que lo habilite.'
      );
    }
    return data as PesvProfile;
  },

  async loadAllData(): Promise<PesvDataset & { cloudConnected: boolean; driveConnected: boolean }> {
    const local = readLocalPesvStore();
    const disabledNames = local.disabledAreaNames || [];
    const sstAreas = storageService.getAreas();
    let driveConnected = false;
    let driveData: PesvDataset | null = null;

    if (pesvDriveService.canAutoSync()) {
      const driveRes = await pesvDriveService.tryAutoSyncFromDrive().catch(() => null);
      if (driveRes?.success && driveRes.data) {
        driveConnected = true;
        driveData = driveRes.data;
      }
    }

    const baseWorkers = driveData ? mergeById(driveData.workers, local.workers) : local.workers;
    const baseVehicles = driveData ? mergeById(driveData.vehicles, local.vehicles) : local.vehicles;
    const baseTickets = driveData ? mergeById(driveData.tickets, local.tickets) : local.tickets;
    const baseDocs = driveData ? mergeById(driveData.docs, local.docs) : local.docs;
    const baseAreas = mergeCatalogAreas(
      driveData && driveData.areas.length > 0 ? driveData.areas : local.areas,
      sstAreas,
      disabledNames
    );

    if (driveData) {
      writeLocalPesvStore({
        workers: baseWorkers,
        vehicles: baseVehicles,
        tickets: baseTickets,
        docs: baseDocs,
        areas: baseAreas,
        disabledAreaNames: disabledNames,
      });
    }

    try {
      const [w, v, t, d, a] = await Promise.all([
        pesvSupabase.from('mg_trabajadores').select('*').order('nombre'),
        pesvSupabase.from('mg_vehiculos').select('*').order('created_at', { ascending: false }),
        pesvSupabase.from('mg_comparendos').select('*').order('fecha', { ascending: false }),
        pesvSupabase.from('mg_documentos').select('*').order('fecha_vencimiento'),
        pesvSupabase.from('mg_areas').select('*').eq('activo', true).order('nombre'),
      ]);

      const hasError = [w, v, t, d, a].some((r) => Boolean(r.error));
      if (hasError) {
        return {
          workers: baseWorkers,
          vehicles: baseVehicles,
          tickets: baseTickets,
          docs: baseDocs,
          areas: baseAreas,
          cloudConnected: false,
          driveConnected,
        };
      }

      const remoteAreas = (a.data || []) as PesvArea[];
      const mergedAreas = mergeCatalogAreas(
        remoteAreas.length > 0 ? remoteAreas : baseAreas,
        sstAreas,
        disabledNames
      );

      return {
        workers: mergeById((w.data || []) as PesvWorker[], baseWorkers),
        vehicles: mergeById((v.data || []) as PesvVehicle[], baseVehicles),
        tickets: mergeById((t.data || []) as PesvTicket[], baseTickets),
        docs: mergeById((d.data || []) as PesvDocument[], baseDocs),
        areas: mergedAreas,
        cloudConnected: true,
        driveConnected,
      };
    } catch {
      return {
        workers: baseWorkers,
        vehicles: baseVehicles,
        tickets: baseTickets,
        docs: baseDocs,
        areas: baseAreas,
        cloudConnected: false,
        driveConnected,
      };
    }
  },

  async saveWorker(payload: Omit<PesvWorker, 'id'>, editingId?: string): Promise<void> {
    const store = readLocalPesvStore();
    const dup = store.workers.find(
      (w) => w.cedula.trim() === payload.cedula.trim() && w.id !== editingId
    );
    if (dup) {
      throw new Error(`Ya existe un trabajador registrado con la cédula ${payload.cedula}.`);
    }

    const now = new Date().toISOString();
    let savedWorker: PesvWorker;
    if (editingId) {
      const idx = store.workers.findIndex((w) => w.id === editingId);
      if (idx >= 0) {
        savedWorker = { ...store.workers[idx], ...payload, updated_at: now };
        store.workers[idx] = savedWorker;
      } else {
        savedWorker = { id: editingId, ...payload, created_at: now, updated_at: now };
        store.workers.unshift(savedWorker);
      }
    } else {
      savedWorker = {
        id: crypto.randomUUID(),
        ...payload,
        created_at: now,
        updated_at: now,
      };
      store.workers.unshift(savedWorker);
    }
    writeLocalPesvStore(store);

    if (pesvDriveService.canAutoSync()) {
      await pesvDriveService.pushAction('savePesvWorker', { worker: savedWorker });
    }

    try {
      if (editingId) {
        await pesvSupabase.from('mg_trabajadores').update(payload).eq('id', editingId);
      } else {
        await pesvSupabase.from('mg_trabajadores').insert({ id: savedWorker.id, ...payload });
      }
    } catch {
      // Optional Supabase sync
    }
  },

  async toggleWorkerState(worker: PesvWorker, nextState: 'Activo' | 'Inactivo'): Promise<void> {
    const store = readLocalPesvStore();
    const idx = store.workers.findIndex((w) => w.id === worker.id);
    if (idx >= 0) {
      store.workers[idx] = { ...store.workers[idx], estado: nextState, updated_at: new Date().toISOString() };
    } else {
      store.workers.unshift({ ...worker, estado: nextState, updated_at: new Date().toISOString() });
    }
    writeLocalPesvStore(store);

    if (pesvDriveService.isConfigured()) {
      await pesvDriveService.pushAction('togglePesvWorkerState', {
        workerId: worker.id,
        nextState,
      });
    }

    try {
      await pesvSupabase
        .from('mg_trabajadores')
        .update({ estado: nextState })
        .eq('id', worker.id);
    } catch {
      // Optional Supabase sync
    }
  },

  async deleteWorker(workerId: string): Promise<void> {
    const store = readLocalPesvStore();
    const hasHistory =
      store.vehicles.some((v) => v.trabajador_id === workerId) ||
      store.tickets.some((t) => t.trabajador_id === workerId);
    if (hasHistory) {
      throw new Error(
        'El trabajador tiene vehículos o comparendos asociados. Debe desactivarse para conservar el historial.'
      );
    }
    store.workers = store.workers.filter((w) => w.id !== workerId);
    writeLocalPesvStore(store);

    if (pesvDriveService.isConfigured()) {
      await pesvDriveService.pushAction('deletePesvWorker', { workerId });
    }

    try {
      await pesvSupabase.rpc('mg_eliminar_trabajador_sin_historial', {
        p_trabajador_id: workerId,
      });
    } catch {
      // Optional Supabase sync
    }
  },

  async nextInternalVehicleCode(tipo: string, currentVehicles: PesvVehicle[]): Promise<string> {
    try {
      const { data, error } = await pesvSupabase.rpc('mg_siguiente_codigo_vehiculo', {
        p_tipo: tipo,
      });
      if (!error && data) return String(data);
    } catch {
      // Fallback to local counter
    }

    const prefix = getExpectedInternalPrefix(tipo);
    const rx = new RegExp(`^${prefix}(\\d+)$`);
    let maxNum = 0;
    currentVehicles.forEach((v) => {
      const m = String(v.codigo_interno || '').match(rx);
      if (m) {
        const n = Number(m[1]);
        if (n > maxNum) maxNum = n;
      }
    });
    return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
  },

  async saveVehicle(row: Omit<PesvVehicle, 'id'>, editingId?: string): Promise<void> {
    const store = readLocalPesvStore();
    if (row.placa) {
      const dupPlaca = store.vehicles.find(
        (v) => v.placa?.toUpperCase() === row.placa?.toUpperCase() && v.id !== editingId
      );
      if (dupPlaca) throw new Error(`Ya existe un vehículo con la placa ${row.placa}.`);
    }
    if (row.codigo_interno) {
      const dupCode = store.vehicles.find(
        (v) => v.codigo_interno?.toUpperCase() === row.codigo_interno?.toUpperCase() && v.id !== editingId
      );
      if (dupCode) throw new Error(`Ya existe un vehículo con el código ${row.codigo_interno}.`);
    }

    const now = new Date().toISOString();
    let savedVehicle: PesvVehicle;
    if (editingId) {
      const idx = store.vehicles.findIndex((v) => v.id === editingId);
      if (idx >= 0) {
        savedVehicle = { ...store.vehicles[idx], ...row };
        store.vehicles[idx] = savedVehicle;
      } else {
        savedVehicle = { id: editingId, ...row, created_at: now };
        store.vehicles.unshift(savedVehicle);
      }
    } else {
      savedVehicle = {
        id: crypto.randomUUID(),
        ...row,
        created_at: now,
      };
      store.vehicles.unshift(savedVehicle);
    }
    writeLocalPesvStore(store);

    if (pesvDriveService.isConfigured()) {
      const owner = store.workers.find((w) => w.id === savedVehicle.trabajador_id);
      await pesvDriveService.pushAction('savePesvVehicle', {
        vehicle: savedVehicle,
        workerName: owner?.nombre || '',
        qrUrl: buildVehicleQrUrl(savedVehicle.id),
      });
    }

    try {
      if (editingId) {
        await pesvSupabase.from('mg_vehiculos').update(row).eq('id', editingId);
      } else {
        await pesvSupabase.from('mg_vehiculos').insert({ id: savedVehicle.id, ...row });
      }
    } catch {
      // Optional Supabase sync
    }
  },

  async saveTicket(row: Omit<PesvTicket, 'id'>): Promise<PesvTicket> {
    const store = readLocalPesvStore();
    const saved: PesvTicket = {
      id: crypto.randomUUID(),
      ...row,
      created_at: new Date().toISOString(),
    };
    store.tickets.unshift(saved);
    writeLocalPesvStore(store);

    if (pesvDriveService.isConfigured()) {
      const owner = store.workers.find((w) => w.id === saved.trabajador_id);
      const veh = store.vehicles.find((v) => v.id === saved.vehiculo_id);
      await pesvDriveService.pushAction('savePesvTicket', {
        ticket: saved,
        workerCedula: owner?.cedula || '',
        workerName: owner?.nombre || '',
        vehicleLabel: getPesvVehicleLabel(veh),
        vehicleType: veh?.tipo || '',
      });
    }

    try {
      const { data, error } = await pesvSupabase
        .from('mg_comparendos')
        .insert({ id: saved.id, ...row })
        .select()
        .single();
      if (!error && data) return data as PesvTicket;
    } catch {
      // Optional Supabase sync
    }

    return saved;
  },

  async saveDocument(
    vehicle: PesvVehicle,
    payload: {
      nombre_documento: string;
      numero_documento: string | null;
      fecha_expedicion: string | null;
      fecha_vencimiento: string;
      file: File;
    }
  ): Promise<void> {
    const docId = crypto.randomUUID();
    const path = `documentos/${vehicle.sede}/${vehicle.id}/${docId}-${payload.file.name}`;
    const dataUrl = await fileToDataUrl(payload.file);
    const store = readLocalPesvStore();

    const newDoc: PesvDocument = {
      id: docId,
      vehiculo_id: vehicle.id,
      sede: vehicle.sede,
      nombre_documento: payload.nombre_documento,
      numero_documento: payload.numero_documento,
      fecha_expedicion: payload.fecha_expedicion,
      fecha_vencimiento: payload.fecha_vencimiento,
      archivo_path: path,
      local_data_url: dataUrl,
      created_at: new Date().toISOString(),
    };

    if (pesvDriveService.isConfigured()) {
      const owner = store.workers.find((w) => w.id === vehicle.trabajador_id);
      const d = daysUntilPesvDate(payload.fecha_vencimiento);
      const statusLabel =
        d === null ? 'Registrado' : d < 0 ? 'Vencido' : d <= 30 ? 'Próximo a vencer' : 'Vigente';
      const driveRes = await pesvDriveService.pushAction('savePesvDocument', {
        doc: { ...newDoc, local_data_url: undefined },
        vehicleLabel: getPesvVehicleLabel(vehicle),
        workerCedula: owner?.cedula || vehicle.cedula_responsable || '',
        workerName: owner?.nombre || '',
        statusLabel,
        fileDataUrl: dataUrl,
        fileName: `${vehicle.sede}_${getPesvVehicleLabel(vehicle)}_${payload.nombre_documento}_${payload.file.name}`,
      });
      if (driveRes.success && driveRes.fileUrl) {
        newDoc.archivo_path = driveRes.fileUrl;
      }
    }

    store.docs.unshift(newDoc);
    writeLocalPesvStore(store);

    try {
      const up = await pesvSupabase.storage.from('mg-archivos').upload(path, payload.file);
      if (!up.error) {
        await pesvSupabase.from('mg_documentos').insert({
          id: docId,
          vehiculo_id: vehicle.id,
          sede: vehicle.sede,
          nombre_documento: payload.nombre_documento,
          numero_documento: payload.numero_documento,
          fecha_expedicion: payload.fecha_expedicion,
          fecha_vencimiento: payload.fecha_vencimiento,
          archivo_path: path,
        });
      }
    } catch {
      // Optional Supabase sync
    }
  },

  async getDocumentUrl(doc: PesvDocument): Promise<string> {
    if (doc.local_data_url) return doc.local_data_url;
    if (doc.archivo_path && /^https?:\/\//i.test(doc.archivo_path)) {
      return doc.archivo_path;
    }
    const { data, error } = await pesvSupabase.storage
      .from('mg-archivos')
      .createSignedUrl(doc.archivo_path, 120);
    if (error || !data?.signedUrl) {
      throw new Error(error?.message || 'No fue posible obtener el archivo.');
    }
    return data.signedUrl;
  },

  async saveArea(nombre: string, editingId?: string): Promise<void> {
    const cleanNombre = nombre.trim().replace(/\s+/g, ' ');
    const store = readLocalPesvStore();
    const disabledNames = store.disabledAreaNames || [];
    const currentMerged = mergeCatalogAreas(store.areas, storageService.getAreas(), disabledNames);

    const dup = currentMerged.find(
      (a) =>
        a.activo &&
        normalizeAreaName(a.nombre) === normalizeAreaName(cleanNombre) &&
        a.id !== editingId
    );
    if (dup) throw new Error('Ya existe un área con ese nombre.');

    let oldNombre: string | undefined;
    let savedArea: PesvArea;
    if (editingId) {
      const idx = store.areas.findIndex((a) => a.id === editingId);
      const mergedExisting = currentMerged.find((a) => a.id === editingId);
      oldNombre = idx >= 0 ? store.areas[idx].nombre : mergedExisting?.nombre;
      if (idx >= 0) {
        savedArea = { ...store.areas[idx], nombre: cleanNombre, activo: true };
        store.areas[idx] = savedArea;
      } else {
        savedArea = { id: editingId, nombre: cleanNombre, activo: true };
        store.areas.push(savedArea);
      }
    } else {
      savedArea = { id: crypto.randomUUID(), nombre: cleanNombre, activo: true };
      store.areas.push(savedArea);
    }

    const normNew = normalizeAreaName(cleanNombre);
    const normOld = oldNombre ? normalizeAreaName(oldNombre) : '';
    store.disabledAreaNames = disabledNames.filter(
      (d) => normalizeAreaName(d) !== normNew && (!normOld || normalizeAreaName(d) !== normOld)
    );
    writeLocalPesvStore(store);

    // Sincronizar catálogo global de Áreas en SG-SST (storageService)
    const currentSstAreas = storageService.getAreas().slice();
    const nextSstAreas: string[] = [];
    let replaced = false;
    currentSstAreas.forEach((item) => {
      const normItem = normalizeAreaName(item);
      if (normOld && normItem === normOld) {
        if (!nextSstAreas.some((x) => normalizeAreaName(x) === normNew)) {
          nextSstAreas.push(cleanNombre);
        }
        replaced = true;
      } else if (!nextSstAreas.some((x) => normalizeAreaName(x) === normItem)) {
        nextSstAreas.push(item);
      }
    });
    if (!replaced && !nextSstAreas.some((x) => normalizeAreaName(x) === normNew)) {
      nextSstAreas.push(cleanNombre);
    }
    storageService.setAreas(nextSstAreas);

    if (pesvDriveService.canAutoSync()) {
      await Promise.allSettled([
        pesvDriveService.pushAction('savePesvArea', { area: savedArea, oldNombre }),
        pesvDriveService.syncCatalogAreaToMainDrive(
          oldNombre ? 'rename' : 'upsert',
          cleanNombre,
          oldNombre
        ),
      ]);
    }

    try {
      if (editingId) {
        await pesvSupabase.from('mg_areas').update({ nombre: cleanNombre }).eq('id', editingId);
      } else {
        await pesvSupabase.from('mg_areas').insert({ id: savedArea.id, nombre: cleanNombre, activo: true });
      }
    } catch {
      // Optional Supabase sync
    }
  },

  async disableArea(areaId: string, areaName?: string): Promise<void> {
    const store = readLocalPesvStore();
    const targetArea = store.areas.find((a) => a.id === areaId);
    const targetName = (areaName || targetArea?.nombre || '').trim();
    const normTarget = normalizeAreaName(targetName);

    store.areas = store.areas.filter(
      (a) => a.id !== areaId && (!normTarget || normalizeAreaName(a.nombre) !== normTarget)
    );
    const prevDisabled = store.disabledAreaNames || [];
    if (targetName && !prevDisabled.some((d) => normalizeAreaName(d) === normTarget)) {
      store.disabledAreaNames = [...prevDisabled, targetName];
    }
    writeLocalPesvStore(store);

    if (targetName) {
      const remainingSst = storageService
        .getAreas()
        .filter((item) => normalizeAreaName(item) !== normTarget);
      if (remainingSst.length > 0) {
        storageService.setAreas(remainingSst);
      }
    }

    if (pesvDriveService.canAutoSync()) {
      await Promise.allSettled([
        pesvDriveService.pushAction('disablePesvArea', { areaId, nombre: targetName }),
        targetName
          ? pesvDriveService.syncCatalogAreaToMainDrive('delete', targetName)
          : Promise.resolve(false),
      ]);
    }

    try {
      await pesvSupabase
        .from('mg_areas')
        .update({ activo: false })
        .eq('id', areaId);
    } catch {
      // Optional Supabase sync
    }
  },

  // Public QR RPCs (no auth required, with local fallback for browser-saved vehicles)
  async getPublicVehicle(vehicleId: string): Promise<PesvPublicVehicleData | null> {
    try {
      const { data, error } = await pesvSupabase.rpc('mg_consultar_vehiculo_publico', {
        p_id: vehicleId,
      });
      if (!error && data) return data as PesvPublicVehicleData;
    } catch {
      // fall through to local lookup
    }
    const store = readLocalPesvStore();
    const v = store.vehicles.find((x) => x.id === vehicleId);
    if (!v) return null;
    const w = store.workers.find((x) => x.id === v.trabajador_id);
    return {
      id: v.id,
      tipo: v.tipo,
      identificacion: getPesvVehicleLabel(v),
      responsable: w?.nombre,
      area: v.area,
      sede: v.sede,
      soat_vencimiento: v.soat_vencimiento,
      tecnomecanica_vencimiento: v.tecnomecanica_vencimiento,
    };
  },

  async searchPublicVehicles(query: string): Promise<PesvPublicSearchResult[]> {
    let remoteResults: PesvPublicSearchResult[] = [];
    try {
      const { data, error } = await pesvSupabase.rpc('mg_buscar_vehiculo_comparendo_publico', {
        p_busqueda: query,
      });
      if (!error && Array.isArray(data)) {
        remoteResults = data as PesvPublicSearchResult[];
      }
    } catch {
      // ignore and merge local
    }

    const store = readLocalPesvStore();
    const q = query.trim().toUpperCase();
    const localResults: PesvPublicSearchResult[] = store.vehicles
      .filter(
        (v) =>
          (v.placa && v.placa.toUpperCase().includes(q)) ||
          (v.codigo_interno && v.codigo_interno.toUpperCase().includes(q))
      )
      .map((v) => ({
        id: v.id,
        tipo: v.tipo,
        identificacion: getPesvVehicleLabel(v),
      }));

    const seen = new Set<string>();
    const combined: PesvPublicSearchResult[] = [];
    [...remoteResults, ...localResults].forEach((item) => {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        combined.push(item);
      }
    });
    return combined;
  },

  async submitPublicTicket(payload: {
    p_vehiculo_id: string;
    p_fecha: string;
    p_hora: string;
    p_lugar: string;
    p_observaciones: string;
    p_respuestas: Record<string, string>;
    p_hallazgos: string[];
  }): Promise<string> {
    try {
      const { data, error } = await pesvSupabase.rpc('mg_registrar_comparendo_publico', payload);
      if (!error && data) return String(data);
    } catch {
      // fall through if local-only vehicle
    }

    const store = readLocalPesvStore();
    const v = store.vehicles.find((x) => x.id === payload.p_vehiculo_id);
    if (!v) {
      throw new Error('No se encontró el vehículo.');
    }
    const consecutivo = `MG-PUB-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}`;
    store.tickets.unshift({
      id: crypto.randomUUID(),
      consecutivo,
      trabajador_id: v.trabajador_id,
      vehiculo_id: v.id,
      sede: v.sede,
      fecha: payload.p_fecha,
      hora: payload.p_hora,
      lugar: payload.p_lugar,
      observaciones: payload.p_observaciones,
      respuestas: payload.p_respuestas,
      hallazgos: payload.p_hallazgos,
      estado_seguimiento: 'Pendiente',
      created_at: new Date().toISOString(),
    });
    writeLocalPesvStore(store);
    return consecutivo;
  },
};
