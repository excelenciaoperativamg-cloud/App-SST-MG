import * as XLSX from 'xlsx';
import {
  AccidentalidadDataset,
  AccidentalidadRecord,
  AccidentalidadSheetMeta,
  normalizeSedeCode,
  parseAccidentalidadRows,
} from '../types/accidentalidad';

const ACC_DATA_KEY = 'mg_sst_accidentalidad_dataset_v1';
const ACC_APPS_SCRIPT_URL_KEY = 'mg_sst_accidentalidad_apps_script_url';
const ACC_SPREADSHEET_ID_KEY = 'mg_sst_accidentalidad_spreadsheet_id';
const ACC_HEADCOUNT_KEY = 'mg_sst_accidentalidad_headcount_v1';
const MAIN_APPS_SCRIPT_KEY = 'mg_sst_apps_script_url';

export const ATTACHED_SAMPLE_CSV_URL = '/assets/aistudio/Accidentalidad_64099ad8';

export type HeadcountMap = Record<string, number>;

const DEFAULT_HEADCOUNT_MAP: HeadcountMap = {
  'MG-MG': 822,
};

function cleanValue(val: unknown): string {
  return String(val ?? '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
}

export function extractAccidentalidadSpreadsheetId(input: string): string {
  const clean = cleanValue(input);
  if (!clean) return '';
  const match = clean.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : clean;
}

function buildDatasetFromSheets(
  rawSheets: Array<{ sheetName: string; rows: unknown[][] }>,
  meta: {
    source: AccidentalidadDataset['source'];
    spreadsheetName: string;
    spreadsheetId?: string;
  }
): AccidentalidadDataset {
  const allRecords: AccidentalidadRecord[] = [];
  const sheetsMeta: AccidentalidadSheetMeta[] = [];

  for (const sh of rawSheets) {
    const parsed = parseAccidentalidadRows(sh.rows, sh.sheetName);
    if (parsed.length === 0) continue;
    allRecords.push(...parsed);

    // Pick most common sede code for the sheet metadata
    const counts = new Map<string, number>();
    parsed.forEach((rec) => {
      counts.set(rec.sede, (counts.get(rec.sede) || 0) + 1);
    });
    const topSede =
      Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
      normalizeSedeCode('', sh.sheetName);

    sheetsMeta.push({
      sheetName: sh.sheetName,
      sedeCode: topSede,
      recordCount: parsed.length,
    });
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

export const accidentalidadDriveService = {
  getDedicatedAppsScriptUrl(): string {
    const stored = cleanValue(localStorage.getItem(ACC_APPS_SCRIPT_URL_KEY));
    const envUrl = cleanValue((import.meta as any).env?.VITE_ACCIDENTALIDAD_APPS_SCRIPT_URL);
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
    if (clean) localStorage.setItem(ACC_APPS_SCRIPT_URL_KEY, clean);
    else localStorage.removeItem(ACC_APPS_SCRIPT_URL_KEY);
    window.dispatchEvent(new CustomEvent('mg-sst-accidentalidad-updated'));
  },

  getSpreadsheetId(): string {
    const stored = cleanValue(localStorage.getItem(ACC_SPREADSHEET_ID_KEY));
    const envId = cleanValue((import.meta as any).env?.VITE_ACCIDENTALIDAD_SPREADSHEET_ID);
    return extractAccidentalidadSpreadsheetId(stored || envId || '');
  },

  setSpreadsheetId(input: string): void {
    const id = extractAccidentalidadSpreadsheetId(input);
    if (id) localStorage.setItem(ACC_SPREADSHEET_ID_KEY, id);
    else localStorage.removeItem(ACC_SPREADSHEET_ID_KEY);
    window.dispatchEvent(new CustomEvent('mg-sst-accidentalidad-updated'));
  },

  isConfigured(): boolean {
    const url = this.getEffectiveAppsScriptUrl();
    return Boolean(url && url.startsWith('https://script.google.com/'));
  },

  disconnect(): void {
    localStorage.removeItem(ACC_APPS_SCRIPT_URL_KEY);
    localStorage.removeItem(ACC_SPREADSHEET_ID_KEY);
    window.dispatchEvent(new CustomEvent('mg-sst-accidentalidad-updated'));
  },

  getDataset(): AccidentalidadDataset | null {
    try {
      const raw = localStorage.getItem(ACC_DATA_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AccidentalidadDataset;
      if (!parsed || !Array.isArray(parsed.records)) return null;
      return parsed;
    } catch {
      return null;
    }
  },

  saveDataset(dataset: AccidentalidadDataset): void {
    try {
      localStorage.setItem(ACC_DATA_KEY, JSON.stringify(dataset));
    } catch {
      // Ignore quota errors while still returning dataset to caller
    }
    window.dispatchEvent(new CustomEvent('mg-sst-accidentalidad-updated'));
  },

  clearDataset(): void {
    localStorage.removeItem(ACC_DATA_KEY);
    window.dispatchEvent(new CustomEvent('mg-sst-accidentalidad-updated'));
  },

  getHeadcountMap(): HeadcountMap {
    try {
      const raw = localStorage.getItem(ACC_HEADCOUNT_KEY);
      if (!raw) return { ...DEFAULT_HEADCOUNT_MAP };
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return { ...DEFAULT_HEADCOUNT_MAP, ...parsed };
      }
      return { ...DEFAULT_HEADCOUNT_MAP };
    } catch {
      return { ...DEFAULT_HEADCOUNT_MAP };
    }
  },

  saveHeadcountMap(map: HeadcountMap): void {
    try {
      localStorage.setItem(ACC_HEADCOUNT_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
    window.dispatchEvent(new CustomEvent('mg-sst-accidentalidad-updated'));
  },

  resolveHeadcount(
    selectedSede: string,
    availableSedes: string[],
    headcountMap: HeadcountMap,
    fallbackWorkerCounts: Record<string, number>
  ): number {
    if (selectedSede && selectedSede !== 'TODAS') {
      const custom = Number(headcountMap[selectedSede]);
      if (Number.isFinite(custom) && custom > 0) return custom;
      const fallback = Number(fallbackWorkerCounts[selectedSede]);
      return Number.isFinite(fallback) && fallback > 0 ? fallback : 0;
    }

    const totalOverride = Number(headcountMap['TODAS']);
    if (Number.isFinite(totalOverride) && totalOverride > 0) return totalOverride;

    const sedesToSum = availableSedes.length > 0 ? availableSedes : Object.keys(headcountMap);
    const summed = sedesToSum.reduce((acc, s) => {
      const custom = Number(headcountMap[s]);
      if (Number.isFinite(custom) && custom > 0) return acc + custom;
      const fallback = Number(fallbackWorkerCounts[s]);
      return acc + (Number.isFinite(fallback) && fallback > 0 ? fallback : 0);
    }, 0);
    return summed;
  },

  async syncFromDrive(
    customUrl?: string,
    customSpreadsheetId?: string
  ): Promise<{
    success: boolean;
    message: string;
    dataset?: AccidentalidadDataset;
  }> {
    const targetUrl = (customUrl ?? this.getEffectiveAppsScriptUrl()).trim();
    const targetId = extractAccidentalidadSpreadsheetId(
      customSpreadsheetId ?? this.getSpreadsheetId()
    );

    if (!targetUrl || !targetUrl.startsWith('https://script.google.com/')) {
      return {
        success: false,
        message: 'Pega una URL válida de Aplicación Web de Google Apps Script (https://script.google.com/...).',
      };
    }

    try {
      const sep = targetUrl.includes('?') ? '&' : '?';
      const idParam = targetId ? `&spreadsheetId=${encodeURIComponent(targetId)}` : '';
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000);

      const res = await fetch(`${targetUrl}${sep}action=getAccidentalidad${idParam}`, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
      }).finally(() => clearTimeout(timeoutId));

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json = await res.json();
      if (!json.success) {
        throw new Error(json.message || 'No se pudo leer el archivo "Accidentalidad" en Drive.');
      }

      if (!Array.isArray(json.sheets)) {
        return {
          success: false,
          message:
            'El Apps Script conectado aún no incluye la lectura de Accidentalidad. Actualiza el script con la plantilla de Accidentalidad o pega su URL dedicada.',
        };
      }

      const dataset = buildDatasetFromSheets(json.sheets, {
        source: 'drive',
        spreadsheetId: json.spreadsheetId || targetId,
        spreadsheetName: json.spreadsheetName || 'Accidentalidad',
      });

      if (json.spreadsheetId) {
        localStorage.setItem(ACC_SPREADSHEET_ID_KEY, String(json.spreadsheetId));
      }
      this.saveDataset(dataset);

      return {
        success: true,
        dataset,
        message: `Sincronizado "${dataset.spreadsheetName}" (${dataset.sheets.length} ${dataset.sheets.length === 1 ? 'hoja' : 'hojas'}, ${dataset.records.length} registros).`,
      };
    } catch (err: any) {
      return {
        success: false,
        message:
          err?.name === 'AbortError'
            ? 'La sincronización con Google Drive superó el tiempo de espera.'
            : `Error al sincronizar "Accidentalidad": ${err?.message || 'Error de red'}`,
      };
    }
  },

  async importFromFile(file: File): Promise<{
    success: boolean;
    message: string;
    dataset?: AccidentalidadDataset;
  }> {
    try {
      const lower = file.name.toLowerCase();
      let workbook: XLSX.WorkBook;

      if (lower.endsWith('.csv') || !lower.includes('.xls')) {
        // Read CSV strictly as UTF-8 text to prevent accented character mojibake
        const text = await file.text();
        workbook = XLSX.read(text, { type: 'string', raw: true });
      } else {
        const buffer = await file.arrayBuffer();
        workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
      }

      const rawSheets = workbook.SheetNames.map((sheetName) => {
        const ws = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
        return { sheetName, rows };
      });

      const dataset = buildDatasetFromSheets(rawSheets, {
        source: 'upload',
        spreadsheetName: file.name,
      });

      if (dataset.records.length === 0) {
        return {
          success: false,
          message: 'El archivo no contiene hojas con encabezados válidos de accidentalidad.',
        };
      }

      this.saveDataset(dataset);
      return {
        success: true,
        dataset,
        message: `Archivo "${file.name}" cargado (${dataset.sheets.length} ${dataset.sheets.length === 1 ? 'hoja' : 'hojas'}, ${dataset.records.length} registros).`,
      };
    } catch (err: any) {
      return {
        success: false,
        message: `No se pudo leer el archivo: ${err?.message || 'Formato no compatible'}`,
      };
    }
  },

  async loadAttachedSample(): Promise<AccidentalidadDataset | null> {
    try {
      const res = await fetch(ATTACHED_SAMPLE_CSV_URL);
      if (!res.ok) return null;
      const text = await res.text();
      const wb = XLSX.read(text, { type: 'string', raw: true });
      const rawSheets = wb.SheetNames.map((sheetName) => {
        const ws = wb.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
        return { sheetName: sheetName === 'Sheet1' ? 'MG-MG' : sheetName, rows };
      });

      const dataset = buildDatasetFromSheets(rawSheets, {
        source: 'attached',
        spreadsheetName: 'Accidentalidad (MG-MG)',
      });
      if (dataset.records.length === 0) return null;
      this.saveDataset(dataset);
      return dataset;
    } catch {
      return null;
    }
  },
};
