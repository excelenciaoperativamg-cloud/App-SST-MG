/**
 * Tipos y utilidades para el módulo Personal → Condiciones Inseguras
 * Conectado al archivo "Otras inspecciones", hoja "Condiciones Inseguras"
 */

export type ObservadoEnOption = 'Equipos' | 'Lugar' | 'Otro';
export type EstadoCondicionInsegura = 'Abierto' | 'Cerrado';

export const OBSERVADO_EN_OPTIONS: ObservadoEnOption[] = [
  'Equipos',
  'Lugar',
  'Otro',
];

export const ESTADOS_CONDICION_INSEGURA: EstadoCondicionInsegura[] = [
  'Abierto',
  'Cerrado',
];

export const CONDICIONES_INSEGURAS_HEADERS: string[] = [
  'Id_Reporte',
  'Fecha',
  'Año',
  'Mes',
  'Semana',
  'Hora',
  'Cargo',
  'Sede',
  'Nombre',
  '¿Lo observo en?',
  'Descripción',
  'Lugar',
  'Foto',
  'Firma',
  'Estado',
  'Fecha cierre',
];

export interface CondicionInseguraRecord {
  idReporte: string;
  fecha: string; // YYYY-MM-DD (fija al momento de crear)
  anio: number; // auto desde fecha (oculto en el formulario)
  mes: string; // auto desde fecha (oculto en el formulario)
  semana: number; // auto ISO week desde fecha
  hora: string; // HH:mm (fija al momento de crear)
  cargo: string; // auto según maestro
  sede: string; // auto según maestro (formato corto: MG, HA, SC, JA, ER)
  nombre: string; // de hoja maestro (solo cargo diferente a operario)
  loObservoEn: ObservadoEnOption | string;
  descripcion: string;
  lugar: string;
  foto?: string; // Data URL o URL de Drive
  firma?: string; // Data URL o URL de Drive
  estado: EstadoCondicionInsegura | string;
  fechaCierre?: string; // YYYY-MM-DD
  rowNumber?: number; // Fila en Google Sheets si aplica
  syncedToDrive?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

const MESES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export function normalizeTextKey(value?: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Fecha local YYYY-MM-DD
 */
export function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Hora local HH:mm
 */
export function getLocalNowTime(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function parseIsoDateLocal(isoDate?: string): Date {
  if (isoDate && /^\d{4}-\d{2}-\d{2}/.test(isoDate)) {
    const [y, m, d] = isoDate.slice(0, 10).split('-').map((n) => parseInt(n, 10));
    if (!Number.isNaN(y) && !Number.isNaN(m) && !Number.isNaN(d)) {
      return new Date(y, m - 1, d);
    }
  }
  const fallback = isoDate ? new Date(isoDate) : new Date();
  return Number.isNaN(fallback.getTime()) ? new Date() : fallback;
}

export function getYearFromIso(isoDate?: string): number {
  return parseIsoDateLocal(isoDate).getFullYear();
}

export function getMonthNameEs(isoDate?: string): string {
  const idx = parseIsoDateLocal(isoDate).getMonth();
  return MESES_ES[idx] || 'Enero';
}

/**
 * Número de semana ISO 8601 (1..53) calculado desde YYYY-MM-DD
 */
export function getIsoWeekNumber(isoDate?: string): number {
  const date = parseIsoDateLocal(isoDate);
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/**
 * Determina si un trabajador de Maestro tiene un cargo diferente a "operario"
 */
export function isWorkerNonOperario(worker: {
  cargo?: string;
  puesto?: string;
  estado?: string;
}): boolean {
  if (worker.estado && worker.estado !== 'ACTIVO') return false;
  const rawCargo = String(worker.cargo || worker.puesto || '').trim();
  if (!rawCargo) return false;
  const norm = normalizeTextKey(rawCargo);
  return !norm.includes('operario');
}

/**
 * Convierte una fecha de Sheets (YYYY-MM-DD o DD/MM/YYYY) a YYYY-MM-DD
 */
export function normalizeSheetDateToIso(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return s;
}

/**
 * Convierte un registro a un objeto plano indexado por los encabezados exactos de la hoja
 */
export function condicionToSheetRowValues(
  record: CondicionInseguraRecord
): Record<string, string> {
  return {
    Id_Reporte: record.idReporte,
    Fecha: record.fecha,
    Año: String(record.anio || getYearFromIso(record.fecha)),
    Mes: record.mes || getMonthNameEs(record.fecha),
    Semana: String(record.semana || getIsoWeekNumber(record.fecha)),
    Hora: record.hora,
    Cargo: record.cargo,
    Sede: record.sede,
    Nombre: record.nombre,
    '¿Lo observo en?': record.loObservoEn,
    Descripción: record.descripcion,
    Lugar: record.lugar,
    Foto: record.foto || '',
    Firma: record.firma || '',
    Estado: record.estado || 'Abierto',
    'Fecha cierre': record.fechaCierre || '',
  };
}

/**
 * Genera el siguiente Id_Reporte secuencial (ej. CI-2026-0001)
 */
export function generateNextCondicionId(
  existing: CondicionInseguraRecord[],
  fechaIso?: string
): string {
  const year = getYearFromIso(fechaIso || getLocalTodayIso());
  const prefix = `CI-${year}-`;
  let maxSeq = 0;
  for (const r of existing) {
    const id = String(r.idReporte || '').trim();
    const match = id.match(new RegExp(`^CI-${year}-(\\d+)$`, 'i'));
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxSeq) maxSeq = n;
    } else {
      const tail = id.match(/(\d+)$/);
      if (tail && id.startsWith('CI')) {
        const n = parseInt(tail[1], 10);
        if (n > maxSeq) maxSeq = n;
      }
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}
