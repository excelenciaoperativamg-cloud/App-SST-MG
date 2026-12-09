import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  Unsubscribe,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  OperationType,
  auth,
  db,
  ensureFirebaseUserDoc,
  handleFirestoreError,
  storage,
} from '../config/firebase';
import { pesvDriveService } from './pesvDriveService';
import { storageService } from './storageService';
import { PersonnelWorker } from '../types';

const LOCAL_PESV_KEY = 'mg_sst_pesv_local_store_v1';

export type PesvSede = 'HA' | 'SC' | 'MG' | string;
export type PesvRole = 'admin' | 'pesv' | 'consulta';

export interface PesvWorker {
  id: string;
  ownerUid?: string;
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
  ownerUid?: string;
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
  updated_at?: string;
}

export interface PesvTicket {
  id: string;
  ownerUid?: string;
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
  updated_at?: string;
}

export interface PesvDocument {
  id: string;
  ownerUid?: string;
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
  ownerUid?: string;
  nombre: string;
  activo: boolean;
  created_at?: string;
  updated_at?: string;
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

const PESV_PUBLIC_BASE_URL_KEY = 'mg_sst_pesv_public_base_url';

function normalizePublicBaseUrl(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    parsed.search = '';
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export function isAiStudioDevHost(): boolean {
  if (typeof window === 'undefined') return false;
  return /^ais-dev-/i.test(window.location.hostname);
}

export function getStoredPesvPublicBaseUrl(): string {
  try {
    const saved = localStorage.getItem(PESV_PUBLIC_BASE_URL_KEY) || '';
    const normalizedSaved = normalizePublicBaseUrl(saved);
    if (normalizedSaved) return normalizedSaved;
  } catch {
    // ignore storage access issues
  }
  const envUrl =
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_PUBLIC_APP_URL || '';
  return normalizePublicBaseUrl(envUrl);
}

export function setStoredPesvPublicBaseUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    try {
      localStorage.removeItem(PESV_PUBLIC_BASE_URL_KEY);
    } catch {
      // ignore
    }
    return '';
  }
  const normalized = normalizePublicBaseUrl(trimmed);
  if (!normalized) {
    throw new Error('Ingresa una URL válida (por ejemplo: https://tu-app.vercel.app).');
  }
  try {
    localStorage.setItem(PESV_PUBLIC_BASE_URL_KEY, normalized);
  } catch {
    // ignore
  }
  return normalized;
}

export function getPesvPublicBaseUrl(): string {
  const stored = getStoredPesvPublicBaseUrl();
  if (stored) return stored;

  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  if (/^ais-dev-/i.test(url.hostname)) {
    url.hostname = url.hostname.replace(/^ais-dev-/i, 'ais-pre-');
  }
  return url.toString();
}

export function rebuildQrUrlWithBase(currentQrUrl: string, newBaseUrl: string): string {
  const source = new URL(currentQrUrl);
  const target = new URL(newBaseUrl);
  target.search = '';
  target.hash = '';
  source.searchParams.forEach((value, key) => {
    target.searchParams.set(key, value);
  });
  return target.toString();
}

function encodeQrData(obj: Record<string, string>): string {
  try {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    bytes.forEach((b) => {
      bin += String.fromCharCode(b);
    });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  } catch {
    return '';
  }
}

export function decodeVehicleQrPayload(
  encoded: string | null | undefined,
  vehicleId: string
): PesvPublicVehicleData | null {
  if (!encoded) return null;
  try {
    let b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as {
      t?: string;
      i?: string;
      r?: string;
      a?: string;
      s?: string;
      so?: string;
      te?: string;
    };
    if (!parsed || (!parsed.i && !parsed.t)) return null;
    return {
      id: vehicleId,
      tipo: parsed.t || 'Vehículo',
      identificacion: parsed.i || vehicleId,
      responsable: parsed.r || undefined,
      area: parsed.a || undefined,
      sede: parsed.s || undefined,
      soat_vencimiento: parsed.so || null,
      tecnomecanica_vencimiento: parsed.te || null,
    };
  } catch {
    return null;
  }
}

export function buildVehicleQrUrl(
  vehicleOrId: string | PesvVehicle,
  workerName?: string
): string {
  const url = new URL(getPesvPublicBaseUrl());
  const vehicleId = typeof vehicleOrId === 'string' ? vehicleOrId : vehicleOrId.id;
  url.searchParams.set('vehiculo', vehicleId);

  if (typeof vehicleOrId !== 'string') {
    const packed = encodeQrData({
      t: vehicleOrId.tipo || '',
      i: getPesvVehicleLabel(vehicleOrId),
      r: workerName || '',
      a: vehicleOrId.area || '',
      s: vehicleOrId.sede || '',
      so: vehicleOrId.soat_vencimiento ? String(vehicleOrId.soat_vencimiento).slice(0, 10) : '',
      te: vehicleOrId.tecnomecanica_vencimiento
        ? String(vehicleOrId.tecnomecanica_vencimiento).slice(0, 10)
        : '',
    });
    if (packed) {
      url.searchParams.set('d', packed);
    }
  }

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
    merged.push({ id: area.id, ownerUid: area.ownerUid, nombre: clean, activo: true });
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

function mapMaestroSedeToPesv(sedeId?: string): string {
  const mapped = mapSgsstSiteToPesv(sedeId);
  if (!mapped || mapped === 'TODAS') return 'MG';
  return mapped;
}

export function isMaestroVirtualWorker(worker?: Partial<PesvWorker> | null): boolean {
  return Boolean(worker?.id && worker.id.startsWith('maestro-'));
}

function mapMaestroToPesvWorker(
  m: PersonnelWorker,
  existing?: PesvWorker
): PesvWorker | null {
  const cedula = clampStr(m.cedula, 32);
  const nombre = clampStr(m.nombre, 160);
  if (!cedula || !nombre) return null;

  const sede = mapMaestroSedeToPesv(m.sedeId);
  const maestroEstado =
    String(m.estado || '').toUpperCase() === 'INACTIVO' ? 'Inactivo' : 'Activo';
  const fallbackArea = clampStr(m.area || m.puesto, 120) || 'Por definir';

  if (existing) {
    return {
      ...existing,
      nombre,
      cedula,
      sede,
      area: existing.area && existing.area !== 'Por definir' ? existing.area : fallbackArea,
      estado: maestroEstado === 'Inactivo' ? 'Inactivo' : existing.estado || 'Activo',
    };
  }

  return {
    id: `maestro-${sanitizeDocId(cedula)}`,
    nombre,
    cedula,
    area: fallbackArea,
    sede,
    tipo_usuario: 'Trabajador',
    estado: maestroEstado,
    created_at: m.createdAt || new Date().toISOString(),
    updated_at: m.updatedAt || new Date().toISOString(),
  };
}

function mergeWorkersWithMaestro(
  pesvWorkers: PesvWorker[],
  maestroWorkers: PersonnelWorker[],
  scopedSede?: string | null
): PesvWorker[] {
  const pesvByCedula = new Map<string, PesvWorker>();
  pesvWorkers.forEach((w) => {
    const ced = clampStr(w.cedula, 32);
    if (ced) pesvByCedula.set(ced, w);
  });

  const usedPesvIds = new Set<string>();
  const result: PesvWorker[] = [];

  maestroWorkers.forEach((m) => {
    const ced = clampStr(m.cedula, 32);
    if (!ced) return;
    const existing = pesvByCedula.get(ced);
    const merged = mapMaestroToPesvWorker(m, existing);
    if (!merged) return;
    if (scopedSede && scopedSede !== 'TODAS' && mapSgsstSiteToPesv(merged.sede) !== scopedSede) {
      return;
    }
    if (existing) usedPesvIds.add(existing.id);
    result.push(merged);
  });

  pesvWorkers.forEach((w) => {
    if (usedPesvIds.has(w.id)) return;
    if (scopedSede && scopedSede !== 'TODAS' && mapSgsstSiteToPesv(w.sede) !== scopedSede) {
      return;
    }
    result.push(w);
  });

  result.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || 'es'));
  return result;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No fue posible leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

function sanitizeDocId(raw: string): string {
  const clean = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  return clean.slice(0, 128) || crypto.randomUUID();
}

function clampStr(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function clampOptStr(val: unknown, maxLen: number): string | null {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  return s ? s.slice(0, maxLen) : null;
}

function getAuthenticatedUid(): string | null {
  const u = auth?.currentUser;
  if (!u || !u.emailVerified) return null;
  return u.uid;
}

function toFirestoreWorkerDoc(w: PesvWorker, uid: string) {
  const now = new Date().toISOString();
  return {
    id: sanitizeDocId(w.id),
    ownerUid: w.ownerUid || uid,
    nombre: clampStr(w.nombre, 160) || 'Sin nombre',
    cedula: clampStr(w.cedula, 32) || '0',
    area: clampStr(w.area, 120) || 'General',
    sede: clampStr(w.sede, 16) || 'MG',
    tipo_usuario: clampStr(w.tipo_usuario, 40) || 'Trabajador',
    estado: w.estado === 'Inactivo' ? 'Inactivo' : 'Activo',
    created_at: clampStr(w.created_at || now, 64),
    updated_at: clampStr(w.updated_at || now, 64),
  };
}

function toFirestoreVehicleDoc(v: PesvVehicle, uid: string) {
  const now = new Date().toISOString();
  return {
    id: sanitizeDocId(v.id),
    ownerUid: v.ownerUid || uid,
    tipo: clampStr(v.tipo, 64) || 'Vehículo',
    placa: clampOptStr(v.placa, 24),
    tarjeta_propiedad: clampOptStr(v.tarjeta_propiedad, 64),
    codigo_interno: clampOptStr(v.codigo_interno, 32),
    trabajador_id: clampStr(v.trabajador_id, 128) || 'sin-asignar',
    cedula_responsable: clampStr(v.cedula_responsable, 32) || '0',
    area: clampStr(v.area, 120) || 'General',
    sede: clampStr(v.sede, 16) || 'MG',
    foto_path: clampOptStr(v.foto_path, 500),
    soat_vencimiento: clampOptStr(v.soat_vencimiento, 32),
    tecnomecanica_vencimiento: clampOptStr(v.tecnomecanica_vencimiento, 32),
    licencia_vencimiento: clampOptStr(v.licencia_vencimiento, 32),
    created_at: clampStr(v.created_at || now, 64),
    updated_at: clampStr(v.updated_at || now, 64),
  };
}

function toFirestorePublicVehicleDoc(v: PesvVehicle, workerName: string | undefined, uid: string) {
  return {
    id: sanitizeDocId(v.id),
    ownerUid: v.ownerUid || uid,
    tipo: clampStr(v.tipo, 64) || 'Vehículo',
    identificacion: clampStr(getPesvVehicleLabel(v), 64) || 'Sin identificación',
    responsable: clampOptStr(workerName, 160),
    area: clampStr(v.area, 120) || 'General',
    sede: clampStr(v.sede, 16) || 'MG',
    soat_vencimiento: clampOptStr(v.soat_vencimiento, 32),
    tecnomecanica_vencimiento: clampOptStr(v.tecnomecanica_vencimiento, 32),
    updated_at: new Date().toISOString(),
  };
}

function toFirestoreTicketDoc(t: PesvTicket, uid: string) {
  const now = new Date().toISOString();
  const safeStatus =
    t.estado_seguimiento === 'En seguimiento' || t.estado_seguimiento === 'Cerrado'
      ? t.estado_seguimiento
      : 'Pendiente';
  const safeResponses: Record<string, string> = {};
  Object.entries(t.respuestas || {})
    .slice(0, 30)
    .forEach(([k, val]) => {
      safeResponses[clampStr(k, 160)] = clampStr(val, 40);
    });
  return {
    id: sanitizeDocId(t.id),
    ownerUid: t.ownerUid || uid,
    consecutivo: clampStr(t.consecutivo, 64) || `MG-${Date.now()}`,
    trabajador_id: clampStr(t.trabajador_id, 128),
    vehiculo_id: clampStr(t.vehiculo_id, 128) || 'sin-vehiculo',
    sede: clampStr(t.sede, 16) || 'MG',
    fecha: clampStr(t.fecha, 32) || now.slice(0, 10),
    hora: clampOptStr(t.hora, 16),
    lugar: clampOptStr(t.lugar, 250),
    observaciones: clampOptStr(t.observaciones, 3000),
    respuestas: safeResponses,
    hallazgos: (Array.isArray(t.hallazgos) ? t.hallazgos : [])
      .slice(0, 20)
      .map((h) => clampStr(h, 250)),
    estado_seguimiento: safeStatus,
    created_at: clampStr(t.created_at || now, 64),
    updated_at: clampStr(t.updated_at || now, 64),
  };
}

function toFirestoreDocumentDoc(d: PesvDocument, uid: string) {
  return {
    id: sanitizeDocId(d.id),
    ownerUid: d.ownerUid || uid,
    vehiculo_id: clampStr(d.vehiculo_id, 128) || 'sin-vehiculo',
    sede: clampStr(d.sede, 16) || 'MG',
    nombre_documento: clampStr(d.nombre_documento, 120) || 'Documento',
    numero_documento: clampOptStr(d.numero_documento, 80),
    fecha_expedicion: clampOptStr(d.fecha_expedicion, 32),
    fecha_vencimiento: clampOptStr(d.fecha_vencimiento, 32),
    archivo_path: clampStr(d.archivo_path, 500) || 'local',
    created_at: clampStr(d.created_at || new Date().toISOString(), 64),
  };
}

function toFirestoreAreaDoc(a: PesvArea, uid: string) {
  const now = new Date().toISOString();
  return {
    id: sanitizeDocId(a.id),
    ownerUid: a.ownerUid || uid,
    nombre: clampStr(a.nombre, 120) || 'Área',
    activo: a.activo !== false,
    created_at: clampStr(a.created_at || now, 64),
    updated_at: clampStr(a.updated_at || now, 64),
  };
}

export function downloadPesvTicketPDF(
  ticket: Partial<PesvTicket> & { consecutivo: string; fecha: string; sede: string; hallazgos: string[] },
  worker?: PesvWorker | null,
  vehicle?: PesvVehicle | null,
  totalTicketsForWorker = 1
): void {
  const docPdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });

  docPdf.setFillColor(10, 41, 88);
  docPdf.rect(0, 0, 216, 28, 'F');
  docPdf.setFillColor(230, 0, 0);
  docPdf.rect(0, 28, 216, 2, 'F');

  docPdf.setTextColor(255, 255, 255);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(15);
  docPdf.text('MG CONSULTORES S.A.S.', 14, 12);
  docPdf.setFontSize(11);
  docPdf.text('COMPARENDO EDUCATIVO DE SEGURIDAD VIAL · PESV', 14, 19);
  docPdf.setFontSize(9);
  docPdf.text(`Consecutivo: ${ticket.consecutivo}`, 14, 24.5);

  docPdf.setTextColor(30, 41, 59);
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(10);

  autoTable(docPdf, {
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

  const afterTableY = (docPdf as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 95;
  let y = afterTableY + 10;

  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(11);
  docPdf.setTextColor(10, 41, 88);
  docPdf.text('Comportamientos identificados (No cumple)', 14, y);
  y += 6;

  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(9.5);
  docPdf.setTextColor(30, 41, 59);
  (ticket.hallazgos || []).forEach((h, i) => {
    const lines = docPdf.splitTextToSize(`${i + 1}. ${h}`, 185);
    docPdf.text(lines, 14, y);
    y += lines.length * 5;
  });

  y += 4;
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(11);
  docPdf.setTextColor(10, 41, 88);
  docPdf.text('Observaciones', 14, y);
  y += 6;

  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(9.5);
  docPdf.setTextColor(51, 65, 85);
  const obsLines = docPdf.splitTextToSize(ticket.observaciones || 'Sin observaciones adicionales.', 185);
  docPdf.text(obsLines, 14, y);
  y += obsLines.length * 5 + 6;

  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(11);
  docPdf.setTextColor(totalTicketsForWorker > 3 ? 185 : 10, totalTicketsForWorker > 3 ? 28 : 41, totalTicketsForWorker > 3 ? 28 : 88);
  docPdf.text('Seguimiento educativo', 14, y);
  y += 6;

  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(9.5);
  const followText =
    totalTicketsForWorker > 3
      ? `El trabajador registra ${totalTicketsForWorker} comparendo(s) educativo(s). ALERTA DE REINCIDENCIA: requiere intervención y seguimiento por PESV y SST.`
      : `El trabajador registra ${totalTicketsForWorker} comparendo(s) educativo(s). Se recomienda reforzar el comportamiento seguro.`;
  const followLines = docPdf.splitTextToSize(followText, 185);
  docPdf.text(followLines, 14, y);
  y += followLines.length * 5 + 14;

  docPdf.setDrawColor(100, 116, 139);
  docPdf.line(14, y, 92, y);
  docPdf.line(118, y, 196, y);
  docPdf.setFontSize(9);
  docPdf.setTextColor(71, 85, 105);
  docPdf.text('Firma del trabajador', 14, y + 5);
  docPdf.text('Responsable PESV / SST', 118, y + 5);

  docPdf.save(`Comparendo_${ticket.consecutivo}.pdf`);
}

export const pesvService = {
  isFirebaseAuthenticated(): boolean {
    return Boolean(db && getAuthenticatedUid());
  },

  async syncPendingDriveOrLocalToFirestore(
    dataset: PesvDataset,
    existingIds: {
      workers: Set<string>;
      vehicles: Set<string>;
      tickets: Set<string>;
      docs: Set<string>;
    }
  ): Promise<void> {
    const uid = getAuthenticatedUid();
    if (!db || !uid) return;

    const batch = writeBatch(db);
    let ops = 0;
    const workersById = new Map(dataset.workers.map((w) => [w.id, w]));

    dataset.workers.forEach((w) => {
      if (ops >= 400 || w.id.startsWith('maestro-')) return;
      const docId = sanitizeDocId(w.id);
      if (!existingIds.workers.has(docId)) {
        batch.set(doc(db!, 'pesv_trabajadores', docId), toFirestoreWorkerDoc(w, uid));
        ops++;
      }
    });

    dataset.vehicles.forEach((v) => {
      if (ops >= 400) return;
      const docId = sanitizeDocId(v.id);
      if (!existingIds.vehicles.has(docId)) {
        batch.set(doc(db!, 'pesv_vehiculos', docId), toFirestoreVehicleDoc(v, uid));
        const owner = workersById.get(v.trabajador_id);
        batch.set(
          doc(db!, 'pesv_public_vehicles', docId),
          toFirestorePublicVehicleDoc(v, owner?.nombre, uid)
        );
        ops += 2;
      }
    });

    dataset.tickets.forEach((t) => {
      if (ops >= 400) return;
      const docId = sanitizeDocId(t.id);
      if (!existingIds.tickets.has(docId)) {
        batch.set(doc(db!, 'pesv_comparendos', docId), toFirestoreTicketDoc(t, uid));
        ops++;
      }
    });

    dataset.docs.forEach((d) => {
      if (ops >= 400) return;
      const docId = sanitizeDocId(d.id);
      if (!existingIds.docs.has(docId)) {
        batch.set(doc(db!, 'pesv_documentos', docId), toFirestoreDocumentDoc(d, uid));
        ops++;
      }
    });

    if (ops > 0) {
      await batch.commit();
    }
  },

  subscribeToUpdates(scopedSede: string | null, onUpdate: () => void): Unsubscribe {
    const uid = getAuthenticatedUid();
    if (!db || !uid) return () => {};

    const buildScopedQuery = (colName: string) => {
      const colRef = collection(db!, colName);
      if (scopedSede && scopedSede !== 'TODAS') {
        return query(colRef, where('sede', '==', scopedSede), limit(500));
      }
      return query(colRef, limit(500));
    };

    const unsubs: Unsubscribe[] = [
      onSnapshot(
        buildScopedQuery('pesv_trabajadores'),
        () => onUpdate(),
        (error) => {
          try {
            handleFirestoreError(error, OperationType.LIST, 'pesv_trabajadores');
          } catch {
            // surfaced via structured console error
          }
        }
      ),
      onSnapshot(
        buildScopedQuery('pesv_vehiculos'),
        () => onUpdate(),
        (error) => {
          try {
            handleFirestoreError(error, OperationType.LIST, 'pesv_vehiculos');
          } catch {
            // surfaced via structured console error
          }
        }
      ),
      onSnapshot(
        buildScopedQuery('pesv_comparendos'),
        () => onUpdate(),
        (error) => {
          try {
            handleFirestoreError(error, OperationType.LIST, 'pesv_comparendos');
          } catch {
            // surfaced via structured console error
          }
        }
      ),
      onSnapshot(
        buildScopedQuery('pesv_documentos'),
        () => onUpdate(),
        (error) => {
          try {
            handleFirestoreError(error, OperationType.LIST, 'pesv_documentos');
          } catch {
            // surfaced via structured console error
          }
        }
      ),
      onSnapshot(
        query(collection(db, 'pesv_areas'), where('activo', '==', true), limit(250)),
        () => onUpdate(),
        (error) => {
          try {
            handleFirestoreError(error, OperationType.LIST, 'pesv_areas');
          } catch {
            // surfaced via structured console error
          }
        }
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  },

  async loadAllData(
    scopedSede?: string | null
  ): Promise<PesvDataset & { cloudConnected: boolean; driveConnected: boolean; driveError?: string }> {
    const local = readLocalPesvStore();
    const disabledNames = local.disabledAreaNames || [];
    const sstAreas = storageService.getAreas();
    let driveConnected = false;
    let driveError: string | undefined;
    let driveData: PesvDataset | null = null;

    if (pesvDriveService.canAutoSync()) {
      const driveRes = await pesvDriveService.tryAutoSyncFromDrive().catch(() => null);
      if (driveRes?.success && driveRes.data) {
        driveConnected = true;
        driveData = driveRes.data;
      } else if (driveRes && !driveRes.success) {
        driveError = driveRes.message;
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

    const maestroWorkers = storageService.getWorkers();
    const uid = getAuthenticatedUid();
    if (!db || !uid) {
      return {
        workers: mergeWorkersWithMaestro(baseWorkers, maestroWorkers, scopedSede),
        vehicles: baseVehicles,
        tickets: baseTickets,
        docs: baseDocs,
        areas: baseAreas,
        cloudConnected: false,
        driveConnected,
        driveError,
      };
    }

    try {
      if (auth?.currentUser) {
        await ensureFirebaseUserDoc(auth.currentUser).catch(() => {});
      }

      const buildScopedQuery = (colName: string) => {
        const colRef = collection(db!, colName);
        if (scopedSede && scopedSede !== 'TODAS') {
          return query(colRef, where('sede', '==', scopedSede), limit(500));
        }
        return query(colRef, limit(500));
      };

      const [wSnap, vSnap, tSnap, dSnap, aSnap] = await Promise.all([
        getDocs(buildScopedQuery('pesv_trabajadores')),
        getDocs(buildScopedQuery('pesv_vehiculos')),
        getDocs(buildScopedQuery('pesv_comparendos')),
        getDocs(buildScopedQuery('pesv_documentos')),
        getDocs(query(collection(db, 'pesv_areas'), where('activo', '==', true), limit(250))),
      ]);

      const remoteWorkers = wSnap.docs.map((docItem) => docItem.data() as PesvWorker);
      const remoteVehicles = vSnap.docs.map((docItem) => docItem.data() as PesvVehicle);
      const remoteTickets = tSnap.docs.map((docItem) => docItem.data() as PesvTicket);
      const remoteDocs = dSnap.docs.map((docItem) => docItem.data() as PesvDocument);
      const remoteAreas = aSnap.docs.map((docItem) => docItem.data() as PesvArea);

      remoteWorkers.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || 'es'));
      remoteVehicles.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
      remoteTickets.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));

      const mergedAreas = mergeCatalogAreas(
        remoteAreas.length > 0 ? remoteAreas : baseAreas,
        sstAreas,
        disabledNames
      );
      const mergedPersistedWorkers = mergeById(remoteWorkers, baseWorkers);
      const mergedVehicles = mergeById(remoteVehicles, baseVehicles);
      const mergedTickets = mergeById(remoteTickets, baseTickets);
      const mergedDocs = mergeById(remoteDocs, baseDocs);

      // Push any Drive/local items not yet in Firestore
      await this.syncPendingDriveOrLocalToFirestore(
        {
          workers: mergedPersistedWorkers,
          vehicles: mergedVehicles,
          tickets: mergedTickets,
          docs: mergedDocs,
          areas: mergedAreas,
        },
        {
          workers: new Set(remoteWorkers.map((x) => sanitizeDocId(x.id))),
          vehicles: new Set(remoteVehicles.map((x) => sanitizeDocId(x.id))),
          tickets: new Set(remoteTickets.map((x) => sanitizeDocId(x.id))),
          docs: new Set(remoteDocs.map((x) => sanitizeDocId(x.id))),
        }
      ).catch(() => {});

      writeLocalPesvStore({
        workers: mergedPersistedWorkers,
        vehicles: mergedVehicles,
        tickets: mergedTickets,
        docs: mergedDocs,
        areas: mergedAreas,
        disabledAreaNames: disabledNames,
      });

      return {
        workers: mergeWorkersWithMaestro(mergedPersistedWorkers, maestroWorkers, scopedSede),
        vehicles: mergedVehicles,
        tickets: mergedTickets,
        docs: mergedDocs,
        areas: mergedAreas,
        cloudConnected: true,
        driveConnected,
        driveError,
      };
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.LIST, 'pesv_trabajadores');
      } catch {
        // Fallback smoothly to Drive/local if permissions differ
      }
      return {
        workers: mergeWorkersWithMaestro(baseWorkers, maestroWorkers, scopedSede),
        vehicles: baseVehicles,
        tickets: baseTickets,
        docs: baseDocs,
        areas: baseAreas,
        cloudConnected: false,
        driveConnected,
        driveError,
      };
    }
  },

  async ensureMaestroWorkerPersisted(workerId: string): Promise<PesvWorker | undefined> {
    const store = readLocalPesvStore();
    const existing = store.workers.find((w) => w.id === workerId);
    if (existing) return existing;
    if (!workerId.startsWith('maestro-')) return undefined;

    const maestroMatch = storageService
      .getWorkers()
      .find((m) => `maestro-${sanitizeDocId(clampStr(m.cedula, 32))}` === workerId);
    if (!maestroMatch) return undefined;

    const mapped = mapMaestroToPesvWorker(maestroMatch);
    if (!mapped) return undefined;

    const uid = getAuthenticatedUid();
    const persisted: PesvWorker = {
      ...mapped,
      ownerUid: uid || undefined,
    };
    store.workers.unshift(persisted);
    writeLocalPesvStore(store);

    if (pesvDriveService.canAutoSync()) {
      await pesvDriveService.pushAction('savePesvWorker', { worker: persisted }).catch(() => {});
    }
    if (db && uid) {
      const docId = sanitizeDocId(persisted.id);
      await setDoc(doc(db, 'pesv_trabajadores', docId), toFirestoreWorkerDoc(persisted, uid), {
        merge: true,
      }).catch(() => {});
    }
    return persisted;
  },

  async saveWorker(payload: Omit<PesvWorker, 'id'>, editingId?: string): Promise<void> {
    const store = readLocalPesvStore();
    const cleanCedula = payload.cedula.trim();
    const dup = store.workers.find(
      (w) => w.cedula.trim() === cleanCedula && w.id !== editingId
    );
    if (dup && editingId) {
      throw new Error(`Ya existe un trabajador registrado con la cédula ${payload.cedula}.`);
    }

    const now = new Date().toISOString();
    const uid = getAuthenticatedUid();
    let savedWorker: PesvWorker;
    const maestroWorker = storageService.getWorkerByCedula(cleanCedula);
    const targetId =
      editingId ||
      dup?.id ||
      (maestroWorker ? `maestro-${sanitizeDocId(cleanCedula)}` : crypto.randomUUID());

    const idx = store.workers.findIndex(
      (w) => w.id === targetId || w.cedula.trim() === cleanCedula
    );
    if (idx >= 0) {
      savedWorker = { ...store.workers[idx], ...payload, cedula: cleanCedula, updated_at: now };
      store.workers[idx] = savedWorker;
    } else {
      savedWorker = {
        id: targetId,
        ownerUid: uid || undefined,
        ...payload,
        cedula: cleanCedula,
        created_at: now,
        updated_at: now,
      };
      store.workers.unshift(savedWorker);
    }
    writeLocalPesvStore(store);

    if (pesvDriveService.canAutoSync()) {
      await pesvDriveService.pushAction('savePesvWorker', { worker: savedWorker });
    }

    if (db && uid) {
      const docId = sanitizeDocId(savedWorker.id);
      const docRef = doc(db, 'pesv_trabajadores', docId);
      try {
        await setDoc(docRef, toFirestoreWorkerDoc(savedWorker, uid), { merge: true });
      } catch (error) {
        handleFirestoreError(
          error,
          editingId ? OperationType.UPDATE : OperationType.CREATE,
          `pesv_trabajadores/${docId}`
        );
      }
    }
  },

  async toggleWorkerState(worker: PesvWorker, nextState: 'Activo' | 'Inactivo'): Promise<void> {
    const now = new Date().toISOString();
    const store = readLocalPesvStore();
    const idx = store.workers.findIndex((w) => w.id === worker.id);
    const updatedWorker: PesvWorker =
      idx >= 0
        ? { ...store.workers[idx], estado: nextState, updated_at: now }
        : { ...worker, estado: nextState, updated_at: now };

    if (idx >= 0) {
      store.workers[idx] = updatedWorker;
    } else {
      store.workers.unshift(updatedWorker);
    }
    writeLocalPesvStore(store);

    if (pesvDriveService.canAutoSync()) {
      await pesvDriveService.pushAction('togglePesvWorkerState', {
        workerId: worker.id,
        nextState,
      });
    }

    const uid = getAuthenticatedUid();
    if (db && uid) {
      const docId = sanitizeDocId(worker.id);
      const docRef = doc(db, 'pesv_trabajadores', docId);
      try {
        await setDoc(docRef, toFirestoreWorkerDoc(updatedWorker, uid), { merge: true });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `pesv_trabajadores/${docId}`);
      }
    }
  },

  async deleteWorker(workerId: string): Promise<void> {
    const store = readLocalPesvStore();
    if (workerId.startsWith('maestro-') && !store.workers.some((w) => w.id === workerId)) {
      throw new Error(
        'Este trabajador proviene de la hoja Maestro de App_SST MG. Si no aplica en PESV, usa "Desactivar".'
      );
    }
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

    if (pesvDriveService.canAutoSync()) {
      await pesvDriveService.pushAction('deletePesvWorker', { workerId });
    }

    const uid = getAuthenticatedUid();
    if (db && uid) {
      const docId = sanitizeDocId(workerId);
      try {
        await deleteDoc(doc(db, 'pesv_trabajadores', docId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `pesv_trabajadores/${docId}`);
      }
    }
  },

  async nextInternalVehicleCode(tipo: string, currentVehicles: PesvVehicle[]): Promise<string> {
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
    const uid = getAuthenticatedUid();
    let savedVehicle: PesvVehicle;
    if (editingId) {
      const idx = store.vehicles.findIndex((v) => v.id === editingId);
      if (idx >= 0) {
        savedVehicle = { ...store.vehicles[idx], ...row, updated_at: now };
        store.vehicles[idx] = savedVehicle;
      } else {
        savedVehicle = {
          id: editingId,
          ownerUid: uid || undefined,
          ...row,
          created_at: now,
          updated_at: now,
        };
        store.vehicles.unshift(savedVehicle);
      }
    } else {
      savedVehicle = {
        id: crypto.randomUUID(),
        ownerUid: uid || undefined,
        ...row,
        created_at: now,
        updated_at: now,
      };
      store.vehicles.unshift(savedVehicle);
    }
    writeLocalPesvStore(store);

    const owner =
      store.workers.find((w) => w.id === savedVehicle.trabajador_id) ||
      (await this.ensureMaestroWorkerPersisted(savedVehicle.trabajador_id));
    if (pesvDriveService.canAutoSync()) {
      await pesvDriveService.pushAction('savePesvVehicle', {
        vehicle: savedVehicle,
        workerName: owner?.nombre || '',
        qrUrl: buildVehicleQrUrl(savedVehicle, owner?.nombre),
      });
    }

    if (db && uid) {
      const docId = sanitizeDocId(savedVehicle.id);
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'pesv_vehiculos', docId), toFirestoreVehicleDoc(savedVehicle, uid), {
          merge: true,
        });
        batch.set(
          doc(db, 'pesv_public_vehicles', docId),
          toFirestorePublicVehicleDoc(savedVehicle, owner?.nombre, uid),
          { merge: true }
        );
        await batch.commit();
      } catch (error) {
        handleFirestoreError(
          error,
          editingId ? OperationType.UPDATE : OperationType.CREATE,
          `pesv_vehiculos/${docId}`
        );
      }
    }
  },

  async saveTicket(row: Omit<PesvTicket, 'id'>): Promise<PesvTicket> {
    const store = readLocalPesvStore();
    const now = new Date().toISOString();
    const uid = getAuthenticatedUid();
    const saved: PesvTicket = {
      id: crypto.randomUUID(),
      ownerUid: uid || undefined,
      ...row,
      created_at: now,
      updated_at: now,
    };
    store.tickets.unshift(saved);
    writeLocalPesvStore(store);

    const owner =
      store.workers.find((w) => w.id === saved.trabajador_id) ||
      (await this.ensureMaestroWorkerPersisted(saved.trabajador_id));
    if (pesvDriveService.canAutoSync()) {
      const veh = store.vehicles.find((v) => v.id === saved.vehiculo_id);
      await pesvDriveService.pushAction('savePesvTicket', {
        ticket: saved,
        workerCedula: owner?.cedula || '',
        workerName: owner?.nombre || '',
        vehicleLabel: getPesvVehicleLabel(veh),
        vehicleType: veh?.tipo || '',
      });
    }

    if (db && uid) {
      const docId = sanitizeDocId(saved.id);
      try {
        await setDoc(doc(db, 'pesv_comparendos', docId), toFirestoreTicketDoc(saved, uid));
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `pesv_comparendos/${docId}`);
      }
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
    const uid = getAuthenticatedUid();
    const path = `documentos/${vehicle.sede}/${vehicle.id}/${docId}-${payload.file.name}`;
    const dataUrl = await fileToDataUrl(payload.file);
    const store = readLocalPesvStore();

    const newDoc: PesvDocument = {
      id: docId,
      ownerUid: uid || undefined,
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

    if (pesvDriveService.canAutoSync()) {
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

    // Upload to Firebase Storage as fallback if Drive did not generate a URL
    if (storage && uid && !/^https?:\/\//i.test(newDoc.archivo_path)) {
      try {
        const sRef = storageRef(storage, path);
        await uploadBytes(sRef, payload.file);
        newDoc.archivo_path = await getDownloadURL(sRef);
      } catch {
        // Keep local path fallback
      }
    }

    store.docs.unshift(newDoc);
    writeLocalPesvStore(store);

    if (db && uid) {
      const safeDocId = sanitizeDocId(docId);
      try {
        await setDoc(doc(db, 'pesv_documentos', safeDocId), toFirestoreDocumentDoc(newDoc, uid));
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `pesv_documentos/${safeDocId}`);
      }
    }
  },

  async getDocumentUrl(docItem: PesvDocument): Promise<string> {
    if (docItem.local_data_url) return docItem.local_data_url;
    if (docItem.archivo_path && /^https?:\/\//i.test(docItem.archivo_path)) {
      return docItem.archivo_path;
    }
    if (storage && docItem.archivo_path) {
      try {
        return await getDownloadURL(storageRef(storage, docItem.archivo_path));
      } catch {
        // fall through
      }
    }
    throw new Error('No fue posible obtener la URL del documento.');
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

    const now = new Date().toISOString();
    const uid = getAuthenticatedUid();
    let oldNombre: string | undefined;
    let savedArea: PesvArea;
    if (editingId) {
      const idx = store.areas.findIndex((a) => a.id === editingId);
      const mergedExisting = currentMerged.find((a) => a.id === editingId);
      oldNombre = idx >= 0 ? store.areas[idx].nombre : mergedExisting?.nombre;
      if (idx >= 0) {
        savedArea = { ...store.areas[idx], nombre: cleanNombre, activo: true, updated_at: now };
        store.areas[idx] = savedArea;
      } else {
        savedArea = {
          id: editingId,
          ownerUid: uid || undefined,
          nombre: cleanNombre,
          activo: true,
          created_at: now,
          updated_at: now,
        };
        store.areas.push(savedArea);
      }
    } else {
      savedArea = {
        id: crypto.randomUUID(),
        ownerUid: uid || undefined,
        nombre: cleanNombre,
        activo: true,
        created_at: now,
        updated_at: now,
      };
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

    if (db && uid) {
      const docId = sanitizeDocId(savedArea.id);
      try {
        await setDoc(doc(db, 'pesv_areas', docId), toFirestoreAreaDoc(savedArea, uid), {
          merge: true,
        });
      } catch (error) {
        handleFirestoreError(
          error,
          editingId ? OperationType.UPDATE : OperationType.CREATE,
          `pesv_areas/${docId}`
        );
      }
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

    const uid = getAuthenticatedUid();
    if (db && uid && targetArea) {
      const docId = sanitizeDocId(areaId);
      try {
        await setDoc(
          doc(db, 'pesv_areas', docId),
          toFirestoreAreaDoc({ ...targetArea, activo: false, updated_at: new Date().toISOString() }, uid),
          { merge: true }
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `pesv_areas/${docId}`);
      }
    }
  },

  // Public QR lookups (Firebase Firestore non-PII badge + Google Drive + Local cache + QR fallback)
  async getPublicVehicle(
    vehicleId: string,
    fallbackData?: PesvPublicVehicleData | null
  ): Promise<PesvPublicVehicleData | null> {
    const cleanId = String(vehicleId || '').trim();
    const upperId = cleanId.toUpperCase();
    const findVehicleIn = (vehicles: PesvVehicle[]) =>
      vehicles.find(
        (x) =>
          x.id === cleanId ||
          (x.placa && x.placa.trim().toUpperCase() === upperId) ||
          (x.codigo_interno && x.codigo_interno.trim().toUpperCase() === upperId)
      );

    // 1. Live Firebase Firestore single-doc public badge lookup (zero PII)
    if (db && cleanId) {
      const safeId = sanitizeDocId(cleanId);
      try {
        const snap = await getDoc(doc(db, 'pesv_public_vehicles', safeId));
        if (snap.exists()) {
          const data = snap.data() as PesvPublicVehicleData;
          if (data?.identificacion) {
            return {
              id: data.id || safeId,
              tipo: data.tipo || 'Vehículo',
              identificacion: data.identificacion,
              responsable: data.responsable || fallbackData?.responsable,
              area: data.area,
              sede: data.sede,
              soat_vencimiento: data.soat_vencimiento || null,
              tecnomecanica_vencimiento: data.tecnomecanica_vencimiento || null,
            };
          }
        }
      } catch {
        // Fall through to Google Drive / local / QR fallback
      }
    }

    // 2. Live Google Drive lookup
    if (pesvDriveService.canAutoSync()) {
      const driveRes = await pesvDriveService.tryAutoSyncFromDrive().catch(() => null);
      if (driveRes?.success && driveRes.data) {
        const local = readLocalPesvStore();
        const mergedWorkers = mergeById(driveRes.data.workers, local.workers);
        const mergedVehicles = mergeById(driveRes.data.vehicles, local.vehicles);
        writeLocalPesvStore({
          ...local,
          workers: mergedWorkers,
          vehicles: mergedVehicles,
          tickets: mergeById(driveRes.data.tickets, local.tickets),
          docs: mergeById(driveRes.data.docs, local.docs),
        });
        const dv = findVehicleIn(mergedVehicles);
        if (dv) {
          const dw = mergedWorkers.find(
            (w) => w.id === dv.trabajador_id || (dv.cedula_responsable && w.cedula === dv.cedula_responsable)
          );
          return {
            id: dv.id,
            tipo: dv.tipo,
            identificacion: getPesvVehicleLabel(dv),
            responsable: dw?.nombre || fallbackData?.responsable,
            area: dv.area,
            sede: dv.sede,
            soat_vencimiento: dv.soat_vencimiento,
            tecnomecanica_vencimiento: dv.tecnomecanica_vencimiento,
          };
        }
      }
    }

    // 3. Browser local store lookup
    const store = readLocalPesvStore();
    const v = findVehicleIn(store.vehicles);
    if (v) {
      const w = store.workers.find(
        (x) => x.id === v.trabajador_id || (v.cedula_responsable && x.cedula === v.cedula_responsable)
      );
      return {
        id: v.id,
        tipo: v.tipo,
        identificacion: getPesvVehicleLabel(v),
        responsable: w?.nombre || fallbackData?.responsable,
        area: v.area,
        sede: v.sede,
        soat_vencimiento: v.soat_vencimiento,
        tecnomecanica_vencimiento: v.tecnomecanica_vencimiento,
      };
    }

    // 4. Compact QR payload fallback
    if (fallbackData) {
      return fallbackData;
    }

    return null;
  },

  async searchPublicVehicles(queryText: string): Promise<PesvPublicSearchResult[]> {
    const qUpper = queryText.trim().toUpperCase();
    const remoteResults: PesvPublicSearchResult[] = [];

    const uid = getAuthenticatedUid();
    if (db && uid) {
      try {
        const snap = await getDocs(query(collection(db, 'pesv_public_vehicles'), limit(300)));
        snap.docs.forEach((d) => {
          const data = d.data() as PesvPublicVehicleData;
          if (data.identificacion && data.identificacion.toUpperCase().includes(qUpper)) {
            remoteResults.push({
              id: data.id || d.id,
              tipo: data.tipo || 'Vehículo',
              identificacion: data.identificacion,
            });
          }
        });
      } catch {
        // ignore if permissions disallow list
      }
    }

    if (pesvDriveService.canAutoSync()) {
      const driveRes = await pesvDriveService.tryAutoSyncFromDrive().catch(() => null);
      if (driveRes?.success && driveRes.data) {
        const local = readLocalPesvStore();
        writeLocalPesvStore({
          ...local,
          workers: mergeById(driveRes.data.workers, local.workers),
          vehicles: mergeById(driveRes.data.vehicles, local.vehicles),
          tickets: mergeById(driveRes.data.tickets, local.tickets),
          docs: mergeById(driveRes.data.docs, local.docs),
        });
      }
    }

    const store = readLocalPesvStore();
    const localResults: PesvPublicSearchResult[] = store.vehicles
      .filter(
        (v) =>
          (v.placa && v.placa.toUpperCase().includes(qUpper)) ||
          (v.codigo_interno && v.codigo_interno.toUpperCase().includes(qUpper))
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

  async submitPublicTicket(
    payload: {
      p_vehiculo_id: string;
      p_fecha: string;
      p_hora: string;
      p_lugar: string;
      p_observaciones: string;
      p_respuestas: Record<string, string>;
      p_hallazgos: string[];
    },
    fallbackVehicle?: PesvPublicVehicleData | null
  ): Promise<string> {
    if (pesvDriveService.canAutoSync()) {
      const driveRes = await pesvDriveService.tryAutoSyncFromDrive().catch(() => null);
      if (driveRes?.success && driveRes.data) {
        const local = readLocalPesvStore();
        writeLocalPesvStore({
          ...local,
          workers: mergeById(driveRes.data.workers, local.workers),
          vehicles: mergeById(driveRes.data.vehicles, local.vehicles),
          tickets: mergeById(driveRes.data.tickets, local.tickets),
          docs: mergeById(driveRes.data.docs, local.docs),
        });
      }
    }

    const store = readLocalPesvStore();
    const v = store.vehicles.find((x) => x.id === payload.p_vehiculo_id);
    if (!v && !fallbackVehicle) {
      throw new Error('No se encontró el vehículo.');
    }

    const uid = getAuthenticatedUid();
    const now = new Date().toISOString();
    const consecutivo = `MG-PUB-${now.replace(/\D/g, '').slice(0, 14)}`;
    const newTicket: PesvTicket = {
      id: crypto.randomUUID(),
      ownerUid: uid || undefined,
      consecutivo,
      trabajador_id: v?.trabajador_id || '',
      vehiculo_id: v?.id || payload.p_vehiculo_id,
      sede: v?.sede || fallbackVehicle?.sede || 'MG',
      fecha: payload.p_fecha,
      hora: payload.p_hora,
      lugar: payload.p_lugar,
      observaciones: payload.p_observaciones,
      respuestas: payload.p_respuestas,
      hallazgos: payload.p_hallazgos,
      estado_seguimiento: 'Pendiente',
      created_at: now,
      updated_at: now,
    };
    store.tickets.unshift(newTicket);
    writeLocalPesvStore(store);

    if (pesvDriveService.canAutoSync()) {
      const owner = v ? store.workers.find((w) => w.id === v.trabajador_id) : undefined;
      await pesvDriveService.pushAction('savePesvTicket', {
        ticket: newTicket,
        workerCedula: owner?.cedula || v?.cedula_responsable || '',
        workerName: owner?.nombre || fallbackVehicle?.responsable || '',
        vehicleLabel: v ? getPesvVehicleLabel(v) : fallbackVehicle?.identificacion || '',
        vehicleType: v?.tipo || fallbackVehicle?.tipo || '',
      });
    }

    if (db && uid) {
      const docId = sanitizeDocId(newTicket.id);
      try {
        await setDoc(doc(db, 'pesv_comparendos', docId), toFirestoreTicketDoc(newTicket, uid));
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `pesv_comparendos/${docId}`);
      }
    }

    return consecutivo;
  },
};
