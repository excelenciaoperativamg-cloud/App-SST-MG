import * as XLSX from 'xlsx';
import type {
  PesvArea,
  PesvDataset,
  PesvDocument,
  PesvTicket,
  PesvVehicle,
  PesvWorker,
} from './pesvFirebaseService';

const PESV_APPS_SCRIPT_KEY = 'mg_sst_pesv_apps_script_url';
const PESV_SPREADSHEET_ID_KEY = 'mg_sst_pesv_spreadsheet_id';
const PESV_SPREADSHEET_NAME_KEY = 'mg_sst_pesv_spreadsheet_name';
const PESV_LAST_SYNC_KEY = 'mg_sst_pesv_last_sync';
const MAIN_APPS_SCRIPT_KEY = 'mg_sst_apps_script_url';
const PESV_AUTO_SYNC_TTL_MS = 120_000;

let inFlightPesvSync: Promise<{
  success: boolean;
  spreadsheetId?: string;
  spreadsheetName?: string;
  data?: PesvDataset;
  message: string;
}> | null = null;
let lastPesvSyncSuccessAt = 0;

const DEFAULT_PESV_AREAS = [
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

function cleanValue(val: unknown): string {
  return String(val || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
}

export function extractPesvSpreadsheetId(input: string): string {
  const clean = cleanValue(input);
  if (!clean) return '';
  const match = clean.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : clean;
}

function formatDateDMY(ymd?: string | null): string {
  if (!ymd) return '';
  const clean = String(ymd).slice(0, 10);
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : clean;
}

export const pesvDriveService = {
  getDedicatedAppsScriptUrl(): string {
    const stored = cleanValue(localStorage.getItem(PESV_APPS_SCRIPT_KEY));
    const envUrl = cleanValue((import.meta as any).env?.VITE_PESV_APPS_SCRIPT_URL);
    return stored || envUrl || '';
  },

  getMainAppsScriptUrl(): string {
    const stored = cleanValue(localStorage.getItem(MAIN_APPS_SCRIPT_KEY));
    const envUrl = cleanValue((import.meta as any).env?.VITE_APPS_SCRIPT_URL);
    return stored || envUrl || '';
  },

  getEffectiveAppsScriptUrl(): string {
    return this.getDedicatedAppsScriptUrl() || this.getMainAppsScriptUrl();
  },

  setPesvAppsScriptUrl(url: string): void {
    const clean = url.trim();
    if (clean) {
      localStorage.setItem(PESV_APPS_SCRIPT_KEY, clean);
    } else {
      localStorage.removeItem(PESV_APPS_SCRIPT_KEY);
    }
    window.dispatchEvent(new CustomEvent('mg-sst-pesv-drive-updated', { detail: clean }));
  },

  getPesvSpreadsheetId(): string {
    const stored = cleanValue(localStorage.getItem(PESV_SPREADSHEET_ID_KEY));
    const envId = cleanValue((import.meta as any).env?.VITE_PESV_SPREADSHEET_ID);
    return extractPesvSpreadsheetId(stored || envId || '');
  },

  setPesvSpreadsheetId(inputOrId: string): void {
    const cleanId = extractPesvSpreadsheetId(inputOrId);
    if (cleanId) {
      localStorage.setItem(PESV_SPREADSHEET_ID_KEY, cleanId);
    } else {
      localStorage.removeItem(PESV_SPREADSHEET_ID_KEY);
    }
    window.dispatchEvent(new CustomEvent('mg-sst-pesv-drive-updated', { detail: cleanId }));
  },

  getPesvSpreadsheetName(): string {
    return localStorage.getItem(PESV_SPREADSHEET_NAME_KEY) || 'PESV Movilidad Segura';
  },

  getLastSyncTime(): string | null {
    return localStorage.getItem(PESV_LAST_SYNC_KEY);
  },

  canAutoSync(): boolean {
    const url = this.getEffectiveAppsScriptUrl();
    return Boolean(url && url.startsWith('https://script.google.com/'));
  },

  isConfigured(): boolean {
    const dedicated = this.getDedicatedAppsScriptUrl();
    if (dedicated && dedicated.startsWith('https://script.google.com/')) return true;
    const main = this.getMainAppsScriptUrl();
    const sheetId = this.getPesvSpreadsheetId();
    return Boolean(main && main.startsWith('https://script.google.com/') && sheetId);
  },

  disconnect(): void {
    localStorage.removeItem(PESV_APPS_SCRIPT_KEY);
    localStorage.removeItem(PESV_SPREADSHEET_ID_KEY);
    localStorage.removeItem(PESV_SPREADSHEET_NAME_KEY);
    localStorage.removeItem(PESV_LAST_SYNC_KEY);
    window.dispatchEvent(new CustomEvent('mg-sst-pesv-drive-updated', { detail: '' }));
  },

  async setupAndSync(
    customUrl?: string,
    customSpreadsheetId?: string
  ): Promise<{
    success: boolean;
    message: string;
    spreadsheetId?: string;
    spreadsheetName?: string;
    createdSheets?: string[];
    sheets?: string[];
    data?: PesvDataset;
  }> {
    const targetUrl = (customUrl ?? this.getEffectiveAppsScriptUrl()).trim();
    const targetSheetId = extractPesvSpreadsheetId(
      customSpreadsheetId ?? this.getPesvSpreadsheetId()
    );

    if (!targetUrl || !targetUrl.startsWith('https://script.google.com/')) {
      return {
        success: false,
        message: 'Pega una URL válida de Aplicación Web de Google Apps Script (https://script.google.com/...).',
      };
    }

    try {
      const separator = targetUrl.includes('?') ? '&' : '?';
      const idParam = targetSheetId ? `&spreadsheetId=${encodeURIComponent(targetSheetId)}` : '';

      const setupRes = await fetch(`${targetUrl}${separator}action=setupPesvSheets${idParam}`, {
        method: 'GET',
        redirect: 'follow',
      });
      if (!setupRes.ok) {
        throw new Error(`HTTP ${setupRes.status}`);
      }
      const setupJson = await setupRes.json();
      if (!setupJson.success) {
        throw new Error(setupJson.message || 'No se pudo inicializar la base PESV en Drive.');
      }

      if (setupJson.spreadsheetId) {
        localStorage.setItem(PESV_SPREADSHEET_ID_KEY, String(setupJson.spreadsheetId));
      }
      if (setupJson.spreadsheetName) {
        localStorage.setItem(PESV_SPREADSHEET_NAME_KEY, String(setupJson.spreadsheetName));
      }

      const syncRes = await this.syncFromDrive(targetUrl, setupJson.spreadsheetId || targetSheetId);
      return {
        success: syncRes.success,
        spreadsheetId: setupJson.spreadsheetId || targetSheetId,
        spreadsheetName: setupJson.spreadsheetName || syncRes.spreadsheetName,
        createdSheets: Array.isArray(setupJson.createdSheets) ? setupJson.createdSheets : [],
        sheets: Array.isArray(setupJson.sheets) ? setupJson.sheets : [],
        data: syncRes.data,
        message: syncRes.success
          ? `Base PESV lista en "${setupJson.spreadsheetName || 'Google Drive'}" (${syncRes.data?.workers.length || 0} trabajadores, ${syncRes.data?.vehicles.length || 0} vehículos, ${syncRes.data?.tickets.length || 0} comparendos).`
          : syncRes.message,
      };
    } catch (err: any) {
      return {
        success: false,
        message: `Error al inicializar archivo PESV en Drive: ${err?.message || 'Verifica permisos de Apps Script'}`,
      };
    }
  },

  async syncFromDrive(
    customUrl?: string,
    customSpreadsheetId?: string,
    options?: { force?: boolean }
  ): Promise<{
    success: boolean;
    spreadsheetId?: string;
    spreadsheetName?: string;
    data?: PesvDataset;
    message: string;
  }> {
    const isDefaultTarget = !customUrl && !customSpreadsheetId;
    if (
      isDefaultTarget &&
      !options?.force &&
      Date.now() - lastPesvSyncSuccessAt < PESV_AUTO_SYNC_TTL_MS
    ) {
      return {
        success: true,
        spreadsheetId: this.getPesvSpreadsheetId(),
        spreadsheetName: this.getPesvSpreadsheetName(),
        message: 'PESV sincronizado recientemente.',
      };
    }

    if (isDefaultTarget && inFlightPesvSync) {
      return inFlightPesvSync;
    }

    const targetUrl = (customUrl ?? this.getEffectiveAppsScriptUrl()).trim();
    const targetSheetId = extractPesvSpreadsheetId(
      customSpreadsheetId ?? this.getPesvSpreadsheetId()
    );

    if (!targetUrl || !targetUrl.startsWith('https://script.google.com/')) {
      return {
        success: false,
        message: 'Configura la conexión Drive de PESV para sincronizar con tu archivo.',
      };
    }

    const runSync = async () => {
      try {
        const separator = targetUrl.includes('?') ? '&' : '?';
        const idParam = targetSheetId ? `&spreadsheetId=${encodeURIComponent(targetSheetId)}` : '';
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 25000);
        const res = await fetch(`${targetUrl}${separator}action=getPesvData${idParam}`, {
          method: 'GET',
          redirect: 'follow',
          signal: controller.signal,
        }).finally(() => clearTimeout(timeoutId));
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const json = await res.json();
        if (!json.success) {
          throw new Error(json.message || 'No se pudo leer el archivo PESV en Google Drive.');
        }

        if (!Array.isArray(json.workers) || !Array.isArray(json.vehicles)) {
          return {
            success: false,
            message:
              'El Apps Script conectado aún no incluye las hojas de PESV. Actualiza tu Script Unificado o pega la URL dedicada de PESV y agrega VITE_PESV_APPS_SCRIPT_URL y VITE_PESV_SPREADSHEET_ID en Vercel.',
          };
        }

        if (json.spreadsheetId) {
          localStorage.setItem(PESV_SPREADSHEET_ID_KEY, String(json.spreadsheetId));
        }
        if (json.spreadsheetName) {
          localStorage.setItem(PESV_SPREADSHEET_NAME_KEY, String(json.spreadsheetName));
        }
        localStorage.setItem(PESV_LAST_SYNC_KEY, new Date().toISOString());
        lastPesvSyncSuccessAt = Date.now();

        const dataset: PesvDataset = {
          workers: Array.isArray(json.workers) ? (json.workers as PesvWorker[]) : [],
          vehicles: Array.isArray(json.vehicles) ? (json.vehicles as PesvVehicle[]) : [],
          tickets: Array.isArray(json.tickets) ? (json.tickets as PesvTicket[]) : [],
          docs: Array.isArray(json.docs) ? (json.docs as PesvDocument[]) : [],
          areas: Array.isArray(json.areas) ? (json.areas as PesvArea[]) : [],
        };

        return {
          success: true,
          spreadsheetId: json.spreadsheetId,
          spreadsheetName: json.spreadsheetName || this.getPesvSpreadsheetName(),
          data: dataset,
          message: `Sincronizado con "${json.spreadsheetName || 'PESV en Drive'}": ${dataset.workers.length} trabajadores, ${dataset.vehicles.length} vehículos, ${dataset.tickets.length} comparendos.`,
        };
      } catch (err: any) {
        return {
          success: false,
          message:
            err?.name === 'AbortError'
              ? 'La sincronización de PESV superó el tiempo de espera.'
              : `Error al sincronizar PESV con Drive: ${err?.message || 'Error de red'}`,
        };
      } finally {
        if (isDefaultTarget) {
          inFlightPesvSync = null;
        }
      }
    };

    const promise = runSync();
    if (isDefaultTarget) {
      inFlightPesvSync = promise;
    }
    return promise;
  },

  /**
   * Silent automatic sync on app launch / focus / periodic refresh.
   * Auto-discovers the PESV spreadsheet in Drive folder App_SST MG.V2 via Apps Script.
   */
  async tryAutoSyncFromDrive(options?: { force?: boolean }): Promise<{
    success: boolean;
    spreadsheetId?: string;
    spreadsheetName?: string;
    data?: PesvDataset;
    message: string;
  } | null> {
    if (!this.canAutoSync()) return null;
    const prevId = this.getPesvSpreadsheetId();
    const res = await this.syncFromDrive(undefined, undefined, options).catch(() => null);
    if (res?.success && res.spreadsheetId && res.spreadsheetId !== prevId) {
      window.dispatchEvent(new CustomEvent('mg-sst-pesv-drive-updated', { detail: res.spreadsheetId }));
    }
    return res;
  },

  async syncCatalogAreaToMainDrive(
    mode: 'upsert' | 'rename' | 'delete',
    nombre: string,
    oldNombre?: string
  ): Promise<boolean> {
    const mainUrl = this.getMainAppsScriptUrl();
    if (!mainUrl || !mainUrl.startsWith('https://script.google.com/')) return false;
    try {
      const res = await fetch(mainUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        redirect: 'follow',
        body: JSON.stringify({
          action: 'syncCatalogArea',
          mode,
          nombre,
          oldNombre: oldNombre || '',
        }),
      });
      if (!res.ok) return false;
      const json = await res.json().catch(() => ({}));
      return Boolean(json?.success);
    } catch {
      return false;
    }
  },

  async pushAction(
    action:
      | 'savePesvWorker'
      | 'togglePesvWorkerState'
      | 'deletePesvWorker'
      | 'savePesvVehicle'
      | 'savePesvTicket'
      | 'savePesvDocument'
      | 'savePesvArea'
      | 'disablePesvArea',
    payload: Record<string, any>
  ): Promise<{ success: boolean; fileUrl?: string; message?: string }> {
    if (!this.canAutoSync()) {
      return { success: false };
    }
    const targetUrl = this.getEffectiveAppsScriptUrl();
    const spreadsheetId = this.getPesvSpreadsheetId();

    try {
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        redirect: 'follow',
        body: JSON.stringify({
          action,
          spreadsheetId,
          ...payload,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!json.success) {
        return { success: false, message: json.message };
      }
      localStorage.setItem(PESV_LAST_SYNC_KEY, new Date().toISOString());
      return {
        success: true,
        fileUrl: json.fileUrl,
        message: json.message,
      };
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'No se pudo escribir en Google Drive.',
      };
    }
  },

  /**
   * Generates and downloads a complete ready-to-import Excel workbook (.xlsx)
   * with the 6 database sheets for the user's blank Google Drive spreadsheet.
   */
  downloadPesvBaseExcel(dataset: PesvDataset): void {
    const wb = XLSX.utils.book_new();
    const workersMap = new Map(dataset.workers.map((w) => [w.id, w]));
    const vehiclesMap = new Map(dataset.vehicles.map((v) => [v.id, v]));

    // 1. Resumen_PESV
    const sedes = ['HA', 'SC', 'MG'];
    const resumenRows: any[][] = [
      ['MG CONSULTORES S.A.S. — BASE DE DATOS PESV (MOVILIDAD SEGURA)'],
      [
        'Sede',
        'Trabajadores Activos',
        'Carros',
        'Motocicletas',
        'Moto Eléctrica',
        'Patineta Eléctrica',
        'Bicicletas',
        'Total Vehículos',
        'Comparendos Educativos',
        'Documentos Registrados',
      ],
    ];
    sedes.forEach((s) => {
      const wCount = dataset.workers.filter((w) => w.sede === s && w.estado === 'Activo').length;
      const sv = dataset.vehicles.filter((v) => v.sede === s);
      resumenRows.push([
        s,
        wCount,
        sv.filter((v) => v.tipo === 'Carro').length,
        sv.filter((v) => v.tipo === 'Motocicleta').length,
        sv.filter((v) => v.tipo === 'Motocicleta eléctrica').length,
        sv.filter((v) => v.tipo === 'Patineta eléctrica').length,
        sv.filter((v) => v.tipo === 'Bicicleta').length,
        sv.length,
        dataset.tickets.filter((t) => t.sede === s).length,
        dataset.docs.filter((d) => d.sede === s).length,
      ]);
    });
    resumenRows.push([
      'TOTAL MG',
      dataset.workers.filter((w) => w.estado === 'Activo').length,
      dataset.vehicles.filter((v) => v.tipo === 'Carro').length,
      dataset.vehicles.filter((v) => v.tipo === 'Motocicleta').length,
      dataset.vehicles.filter((v) => v.tipo === 'Motocicleta eléctrica').length,
      dataset.vehicles.filter((v) => v.tipo === 'Patineta eléctrica').length,
      dataset.vehicles.filter((v) => v.tipo === 'Bicicleta').length,
      dataset.vehicles.length,
      dataset.tickets.length,
      dataset.docs.length,
    ]);
    const wsResumen = XLSX.utils.aoa_to_sheet(resumenRows);
    wsResumen['!cols'] = [
      { wch: 14 },
      { wch: 20 },
      { wch: 10 },
      { wch: 14 },
      { wch: 15 },
      { wch: 18 },
      { wch: 12 },
      { wch: 16 },
      { wch: 22 },
      { wch: 22 },
    ];
    XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen_PESV');

    // 2. Trabajadores
    const trabajadoresRows: any[][] = [
      ['ID', 'Cédula', 'Nombre', 'Sede', 'Área', 'Tipo_Usuario', 'Estado', 'Fecha_Registro', 'Última_Actualización'],
      ...dataset.workers.map((w) => [
        w.id,
        w.cedula,
        w.nombre,
        w.sede,
        w.area,
        w.tipo_usuario,
        w.estado,
        w.created_at || '',
        w.updated_at || '',
      ]),
    ];
    const wsTrab = XLSX.utils.aoa_to_sheet(trabajadoresRows);
    wsTrab['!cols'] = [
      { wch: 36 },
      { wch: 16 },
      { wch: 32 },
      { wch: 10 },
      { wch: 22 },
      { wch: 16 },
      { wch: 12 },
      { wch: 22 },
      { wch: 22 },
    ];
    XLSX.utils.book_append_sheet(wb, wsTrab, 'Trabajadores');

    // 3. Vehículos
    const vehiculosRows: any[][] = [
      [
        'ID',
        'Sede',
        'Tipo_Vehículo',
        'Placa',
        'Código_Interno',
        'Tarjeta_Propiedad',
        'ID_Trabajador',
        'Cédula_Responsable',
        'Nombre_Responsable',
        'Área',
        'Vencimiento_SOAT',
        'Vencimiento_Tecnomecánica',
        'Vencimiento_Licencia',
        'URL_QR',
        'Fecha_Registro',
      ],
      ...dataset.vehicles.map((v) => {
        const w = workersMap.get(v.trabajador_id);
        return [
          v.id,
          v.sede,
          v.tipo,
          v.placa || '',
          v.codigo_interno || '',
          v.tarjeta_propiedad || '',
          v.trabajador_id,
          v.cedula_responsable,
          w?.nombre || '',
          v.area,
          formatDateDMY(v.soat_vencimiento),
          formatDateDMY(v.tecnomecanica_vencimiento),
          formatDateDMY(v.licencia_vencimiento),
          `${window.location.origin}/?vehiculo=${v.id}`,
          v.created_at || '',
        ];
      }),
    ];
    const wsVeh = XLSX.utils.aoa_to_sheet(vehiculosRows);
    wsVeh['!cols'] = [
      { wch: 36 },
      { wch: 10 },
      { wch: 22 },
      { wch: 12 },
      { wch: 16 },
      { wch: 18 },
      { wch: 36 },
      { wch: 18 },
      { wch: 30 },
      { wch: 20 },
      { wch: 18 },
      { wch: 24 },
      { wch: 20 },
      { wch: 44 },
      { wch: 22 },
    ];
    XLSX.utils.book_append_sheet(wb, wsVeh, 'Vehículos');

    // 4. Comparendos_Educativos
    const comparendosRows: any[][] = [
      [
        'ID',
        'Consecutivo',
        'Fecha',
        'Hora',
        'Sede',
        'ID_Trabajador',
        'Cédula_Trabajador',
        'Nombre_Trabajador',
        'ID_Vehículo',
        'Placa_o_Código',
        'Tipo_Vehículo',
        'Lugar_Novedad',
        'Hallazgos_No_Cumple',
        'Observaciones',
        'Estado_Seguimiento',
        'Respuestas_Checklist_JSON',
        'Fecha_Registro',
      ],
      ...dataset.tickets.map((t) => {
        const w = workersMap.get(t.trabajador_id);
        const v = vehiclesMap.get(t.vehiculo_id);
        return [
          t.id,
          t.consecutivo,
          formatDateDMY(t.fecha),
          t.hora || '',
          t.sede,
          t.trabajador_id,
          w?.cedula || '',
          w?.nombre || '',
          t.vehiculo_id,
          v?.placa || v?.codigo_interno || '',
          v?.tipo || '',
          t.lugar || '',
          (t.hallazgos || []).join(' | '),
          t.observaciones || '',
          t.estado_seguimiento,
          JSON.stringify(t.respuestas || {}),
          t.created_at || '',
        ];
      }),
    ];
    const wsComp = XLSX.utils.aoa_to_sheet(comparendosRows);
    wsComp['!cols'] = [
      { wch: 36 },
      { wch: 22 },
      { wch: 14 },
      { wch: 10 },
      { wch: 10 },
      { wch: 36 },
      { wch: 16 },
      { wch: 28 },
      { wch: 36 },
      { wch: 16 },
      { wch: 20 },
      { wch: 24 },
      { wch: 44 },
      { wch: 34 },
      { wch: 18 },
      { wch: 36 },
      { wch: 22 },
    ];
    XLSX.utils.book_append_sheet(wb, wsComp, 'Comparendos_Educativos');

    // 5. Documentos_Vehículos
    const docsRows: any[][] = [
      [
        'ID',
        'Sede',
        'ID_Vehículo',
        'Placa_o_Código',
        'Cédula_Responsable',
        'Nombre_Responsable',
        'Nombre_Documento',
        'Número_Documento',
        'Fecha_Expedición',
        'Fecha_Vencimiento',
        'Estado_Vigencia',
        'Archivo_Drive_URL',
        'Fecha_Registro',
      ],
      ...dataset.docs.map((d) => {
        const v = vehiclesMap.get(d.vehiculo_id);
        const w = v ? workersMap.get(v.trabajador_id) : undefined;
        return [
          d.id,
          d.sede,
          d.vehiculo_id,
          v?.placa || v?.codigo_interno || '',
          w?.cedula || '',
          w?.nombre || '',
          d.nombre_documento,
          d.numero_documento || '',
          formatDateDMY(d.fecha_expedicion),
          formatDateDMY(d.fecha_vencimiento),
          'Registrado',
          d.archivo_path,
          d.created_at || '',
        ];
      }),
    ];
    const wsDocs = XLSX.utils.aoa_to_sheet(docsRows);
    wsDocs['!cols'] = [
      { wch: 36 },
      { wch: 10 },
      { wch: 36 },
      { wch: 16 },
      { wch: 18 },
      { wch: 28 },
      { wch: 24 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 16 },
      { wch: 44 },
      { wch: 22 },
    ];
    XLSX.utils.book_append_sheet(wb, wsDocs, 'Documentos_Vehículos');

    // 6. Áreas
    const areasToExport: Array<{ id: string; nombre: string; activo: boolean }> =
      dataset.areas.length > 0
        ? dataset.areas
        : DEFAULT_PESV_AREAS.map((nombre, idx) => ({
            id: `area-pesv-${idx + 1}`,
            nombre,
            activo: true,
          }));
    const areasRows: any[][] = [
      ['ID', 'Nombre_Área', 'Activo'],
      ...areasToExport.map((a) => [a.id, a.nombre, a.activo ? 'SI' : 'NO']),
    ];
    const wsAreas = XLSX.utils.aoa_to_sheet(areasRows);
    wsAreas['!cols'] = [{ wch: 24 }, { wch: 30 }, { wch: 10 }];
    XLSX.utils.book_append_sheet(wb, wsAreas, 'Áreas');

    XLSX.writeFile(wb, 'Base_PESV_MG_Movilidad_Segura.xlsx');
  },
};
