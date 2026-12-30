import * as XLSX from 'xlsx';
import {
  MipeDataset,
  MipeExamenRecord,
  MipeSheetMeta,
  MipeTabKey,
  parseMipeSheetRows,
  resolveMipeTabFromSheetName,
} from '../types/mipe';

const MIPE_DATA_KEY = 'mg_sst_mipe_dataset_v1';
const MIPE_APPS_SCRIPT_URL_KEY = 'mg_sst_mipe_apps_script_url';
const MIPE_SPREADSHEET_ID_KEY = 'mg_sst_mipe_spreadsheet_id';
const MAIN_APPS_SCRIPT_KEY = 'mg_sst_apps_script_url';
const MIPE_AUTO_SYNC_TTL_MS = 120_000;

export const ATTACHED_MIPE_SAMPLE_URL = '/assets/aistudio/MIPE_86427042';

let inFlightMipeSync: Promise<{
  success: boolean;
  message: string;
  dataset?: MipeDataset;
}> | null = null;
let lastMipeSyncSuccessAt = 0;

function cleanValue(val: unknown): string {
  return String(val ?? '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
}

export function extractMipeSpreadsheetId(input: string): string {
  const clean = cleanValue(input);
  if (!clean) return '';
  const match = clean.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : clean;
}

function buildDatasetFromSheets(
  rawSheets: Array<{ sheetName: string; rows: unknown[][] }>,
  meta: {
    source: MipeDataset['source'];
    spreadsheetName: string;
    spreadsheetId?: string;
    fallbackTab?: MipeTabKey;
  }
): MipeDataset {
  const allRecords: MipeExamenRecord[] = [];
  const sheetsMeta: MipeSheetMeta[] = [];

  for (const sh of rawSheets) {
    const tab = resolveMipeTabFromSheetName(sh.sheetName, meta.fallbackTab);
    if (!tab) continue;
    const { records, meta: sheetMeta } = parseMipeSheetRows(
      sh.rows,
      sh.sheetName,
      tab
    );
    if (records.length === 0) continue;
    allRecords.push(...records);
    sheetsMeta.push(sheetMeta);
  }

  return {
    source: meta.source,
    spreadsheetId: meta.spreadsheetId,
    spreadsheetName: meta.spreadsheetName,
    syncedAt: new Date().toISOString(),
    sheets: sheetsMeta,
    records: allRecords,
  };
}

export const mipeDriveService = {
  getDedicatedAppsScriptUrl(): string {
    const stored = cleanValue(localStorage.getItem(MIPE_APPS_SCRIPT_URL_KEY));
    const envUrl = cleanValue(
      (import.meta as any).env?.VITE_MIPE_APPS_SCRIPT_URL
    );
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

  setAppsScriptUrl(url: string): void {
    const clean = url.trim();
    if (clean) localStorage.setItem(MIPE_APPS_SCRIPT_URL_KEY, clean);
    else localStorage.removeItem(MIPE_APPS_SCRIPT_URL_KEY);
    window.dispatchEvent(new CustomEvent('mg-sst-mipe-updated'));
  },

  getSpreadsheetId(): string {
    const stored = cleanValue(localStorage.getItem(MIPE_SPREADSHEET_ID_KEY));
    const envId = cleanValue(
      (import.meta as any).env?.VITE_MIPE_SPREADSHEET_ID
    );
    return extractMipeSpreadsheetId(stored || envId || '');
  },

  setSpreadsheetId(input: string): void {
    const id = extractMipeSpreadsheetId(input);
    if (id) localStorage.setItem(MIPE_SPREADSHEET_ID_KEY, id);
    else localStorage.removeItem(MIPE_SPREADSHEET_ID_KEY);
    window.dispatchEvent(new CustomEvent('mg-sst-mipe-updated'));
  },

  isConfigured(): boolean {
    const url = this.getEffectiveAppsScriptUrl();
    return Boolean(url && url.startsWith('https://script.google.com/'));
  },

  disconnect(): void {
    localStorage.removeItem(MIPE_APPS_SCRIPT_URL_KEY);
    localStorage.removeItem(MIPE_SPREADSHEET_ID_KEY);
    window.dispatchEvent(new CustomEvent('mg-sst-mipe-updated'));
  },

  getDataset(): MipeDataset | null {
    try {
      const raw = localStorage.getItem(MIPE_DATA_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as MipeDataset;
      if (!parsed || !Array.isArray(parsed.records)) return null;
      return parsed;
    } catch {
      return null;
    }
  },

  saveDataset(dataset: MipeDataset): void {
    try {
      localStorage.setItem(MIPE_DATA_KEY, JSON.stringify(dataset));
    } catch {
      // Ignore quota errors while still updating listeners
    }
    window.dispatchEvent(new CustomEvent('mg-sst-mipe-updated'));
  },

  clearDataset(): void {
    localStorage.removeItem(MIPE_DATA_KEY);
    window.dispatchEvent(new CustomEvent('mg-sst-mipe-updated'));
  },

  async syncFromDrive(
    customUrl?: string,
    customSpreadsheetId?: string
  ): Promise<{
    success: boolean;
    message: string;
    dataset?: MipeDataset;
  }> {
    const targetUrl = (customUrl ?? this.getEffectiveAppsScriptUrl()).trim();
    const targetId = extractMipeSpreadsheetId(
      customSpreadsheetId ?? this.getSpreadsheetId()
    );

    if (!targetUrl || !targetUrl.startsWith('https://script.google.com/')) {
      return {
        success: false,
        message:
          'Pega una URL válida de Aplicación Web de Google Apps Script (https://script.google.com/...).',
      };
    }

    try {
      const sep = targetUrl.includes('?') ? '&' : '?';
      const idParam = targetId
        ? `&spreadsheetId=${encodeURIComponent(targetId)}`
        : '';
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000);

      const res = await fetch(`${targetUrl}${sep}action=getMipe${idParam}`, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
      }).finally(() => clearTimeout(timeoutId));

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!json.success) {
        throw new Error(
          json.message || 'No se pudo leer el archivo "MIPE" en Google Drive.'
        );
      }

      if (!Array.isArray(json.sheets)) {
        return {
          success: false,
          message:
            'El Apps Script conectado aún no incluye la lectura del archivo "MIPE". Actualiza el script con la plantilla de MIPE o pega su URL dedicada.',
        };
      }

      const dataset = buildDatasetFromSheets(json.sheets, {
        source: 'drive',
        spreadsheetId: json.spreadsheetId || targetId,
        spreadsheetName: json.spreadsheetName || 'MIPE',
      });

      if (json.spreadsheetId) {
        localStorage.setItem(
          MIPE_SPREADSHEET_ID_KEY,
          String(json.spreadsheetId)
        );
      }
      this.saveDataset(dataset);
      lastMipeSyncSuccessAt = Date.now();

      return {
        success: true,
        dataset,
        message: `Sincronizado "${dataset.spreadsheetName}" (${dataset.sheets.length} ${
          dataset.sheets.length === 1 ? 'hoja' : 'hojas'
        }, ${dataset.records.length} registros).`,
      };
    } catch (err: any) {
      return {
        success: false,
        message:
          err?.name === 'AbortError'
            ? 'La sincronización con Google Drive superó el tiempo de espera.'
            : `Error al sincronizar "MIPE": ${err?.message || 'Error de red'}`,
      };
    }
  },

  async tryAutoSyncFromDrive(options?: { force?: boolean }): Promise<{
    success: boolean;
    message: string;
    dataset?: MipeDataset;
  }> {
    if (!this.isConfigured()) {
      return { success: false, message: 'Drive MIPE no configurado.' };
    }
    if (
      !options?.force &&
      Date.now() - lastMipeSyncSuccessAt < MIPE_AUTO_SYNC_TTL_MS
    ) {
      return { success: true, message: 'MIPE sincronizado recientemente.' };
    }
    if (inFlightMipeSync) return inFlightMipeSync;

    inFlightMipeSync = this.syncFromDrive().finally(() => {
      inFlightMipeSync = null;
    });
    return inFlightMipeSync;
  },

  async importFromFile(
    file: File,
    activeTabFallback: MipeTabKey = 'asperjadores'
  ): Promise<{
    success: boolean;
    message: string;
    dataset?: MipeDataset;
  }> {
    try {
      const lower = file.name.toLowerCase();
      let workbook: XLSX.WorkBook;
      let isSingleCsv = false;

      if (lower.endsWith('.csv') || !lower.includes('.xls')) {
        isSingleCsv = true;
        const text = await file.text();
        workbook = XLSX.read(text, { type: 'string', raw: true });
      } else {
        const buffer = await file.arrayBuffer();
        workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
      }

      const rawSheets = workbook.SheetNames.map((sheetName) => {
        const ws = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
          header: 1,
          defval: '',
        });
        return {
          sheetName:
            isSingleCsv && sheetName === 'Sheet1' ? file.name : sheetName,
          rows,
        };
      });

      const incoming = buildDatasetFromSheets(rawSheets, {
        source: 'upload',
        spreadsheetName: file.name,
        fallbackTab: isSingleCsv ? activeTabFallback : undefined,
      });

      if (incoming.records.length === 0) {
        return {
          success: false,
          message:
            'El archivo no contiene hojas con encabezados válidos para Seguimiento Exámenes MIPE.',
        };
      }

      // If uploading a single CSV, merge into the existing dataset so other tabs remain intact
      let finalDataset = incoming;
      if (isSingleCsv) {
        const existing = this.getDataset();
        if (existing) {
          const replacedTabs = new Set(incoming.sheets.map((s) => s.tab));
          const keptRecords = existing.records.filter(
            (r) => !replacedTabs.has(r.tab)
          );
          const keptSheets = existing.sheets.filter(
            (s) => !replacedTabs.has(s.tab)
          );
          finalDataset = {
            ...existing,
            source: 'upload',
            spreadsheetName: file.name,
            syncedAt: new Date().toISOString(),
            sheets: [...keptSheets, ...incoming.sheets],
            records: [...keptRecords, ...incoming.records],
          };
        }
      }

      this.saveDataset(finalDataset);
      return {
        success: true,
        dataset: finalDataset,
        message: `Archivo "${file.name}" cargado (${incoming.sheets.length} ${
          incoming.sheets.length === 1 ? 'hoja' : 'hojas'
        }, ${incoming.records.length} registros).`,
      };
    } catch (err: any) {
      return {
        success: false,
        message: `No se pudo leer el archivo: ${
          err?.message || 'Formato no compatible'
        }`,
      };
    }
  },

  async loadAttachedSample(): Promise<MipeDataset | null> {
    try {
      const res = await fetch(ATTACHED_MIPE_SAMPLE_URL);
      if (!res.ok) return null;
      const text = await res.text();
      const wb = XLSX.read(text, { type: 'string', raw: true });
      const rawSheets = wb.SheetNames.map((sheetName) => {
        const ws = wb.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
          header: 1,
          defval: '',
        });
        return {
          sheetName: sheetName === 'Sheet1' ? 'Asperjadores' : sheetName,
          rows,
        };
      });

      const dataset = buildDatasetFromSheets(rawSheets, {
        source: 'attached',
        spreadsheetName: 'MIPE (Asperjadores)',
        fallbackTab: 'asperjadores',
      });
      if (dataset.records.length === 0) return null;
      this.saveDataset(dataset);
      return dataset;
    } catch {
      return null;
    }
  },
};
