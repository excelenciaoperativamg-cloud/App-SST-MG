import {
  signInWithPopup,
  GoogleAuthProvider,
  User as FirebaseUser,
  onAuthStateChanged,
} from 'firebase/auth';
import * as XLSX from 'xlsx';
import { auth } from '../config/firebase';
import { AppUser, INITIAL_APP_USERS } from '../config/users';
import { Role, SSTRecord, SSTRecordStatus } from '../types';
import { EntregaEPPMGRecord } from '../types/epp';
import { EmergencySheetData, EmergencySheetRow } from '../types/emergency';
import {
  CondicionInseguraRecord,
  CONDICIONES_INSEGURAS_HEADERS,
  condicionToSheetRowValues,
  getIsoWeekNumber,
  getMonthNameEs,
  getYearFromIso,
  normalizeSheetDateToIso,
  normalizeTextKey,
} from '../types/condicionesInseguras';
import { formatSedeShort } from '../config/constants';
import { auditService } from './auditService';
import { storageService } from './storageService';
import { pesvDriveService } from './pesvDriveService';
import { mipeDriveService } from './mipeDriveService';
import { permissionsFirebaseService } from './permissionsFirebaseService';

const APPS_SCRIPT_STORAGE_KEY = 'mg_sst_apps_script_url';
const EMERGENCY_APPS_SCRIPT_STORAGE_KEY = 'mg_sst_emergency_apps_script_url';
const EMERGENCY_SPREADSHEET_ID_KEY = 'mg_sst_emergency_spreadsheet_id';
const EMERGENCY_SPREADSHEET_NAME_KEY = 'mg_sst_emergency_spreadsheet_name';
const EMERGENCY_LAST_SYNC_KEY = 'mg_sst_emergency_last_sync';
const OTRAS_INSPECCIONES_SPREADSHEET_ID_KEY = 'mg_sst_otras_inspecciones_spreadsheet_id';
const OTRAS_INSPECCIONES_SPREADSHEET_NAME_KEY = 'mg_sst_otras_inspecciones_spreadsheet_name';
const CONDICIONES_INSEGURAS_LAST_SYNC_KEY = 'mg_sst_condiciones_inseguras_last_sync';
const CONDICIONES_NOTIFY_EMAILS_KEY = 'mg_sst_condiciones_notify_emails';
const CONDICIONES_INSEGURAS_SHEET_NAME = 'Condiciones Inseguras';

function cleanEnvValue(val: unknown): string {
  return String(val || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
}

function extractSpreadsheetId(input: string): string {
  const clean = cleanEnvValue(input);
  if (!clean) return '';
  const match = clean.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : clean;
}

// Firebase Auth is initialized centrally in src/config/firebase.ts

// Provider with Drive and Sheets scopes
const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/drive.readonly');
provider.addScope('https://www.googleapis.com/auth/spreadsheets');
provider.setCustomParameters({
  prompt: 'select_account',
});

// Target folder configuration requested by user
export const TARGET_DRIVE_FOLDER = {
  id: '1LrtkMgzlxsTz9j_jX-bIATPK5CmF0DV7',
  name: 'App_SST MG.V2',
  url: 'https://drive.google.com/drive/folders/1LrtkMgzlxsTz9j_jX-bIATPK5CmF0DV7',
  targetFileName: 'App_SST MG',
};

// Target Spreadsheet for Entrega Epp´s MG requested by user
export const TARGET_ENTREGA_EPP_SPREADSHEET = {
  id: '1LWD6Bg6wHavMIPBa_AlwOfxDPS2FZMs2J4Dbcbbx9k',
  name: 'Entrega Epp´s MG',
  sheetName: 'Entrega Epp´s',
  url: 'https://docs.google.com/spreadsheets/d/1LWD6Bg6wHavMIPBa_AlwOfxDPS2FZMs2J4Dbcbbx9k/edit?gid=1735670822#gid=1735670822',
};

// In-memory token cache (do NOT store in localStorage)
let cachedAccessToken: string | null = null;
let cachedGoogleUser: FirebaseUser | null = null;
let isSigningIn = false;

const AUTO_SYNC_TTL_MS = 120_000;
let inFlightMainSync: Promise<{
  success: boolean;
  records: EntregaEPPMGRecord[];
  message: string;
  hasSSTRecords?: boolean;
}> | null = null;
let lastMainSyncSuccessAt = 0;

let inFlightEmergencySync: Promise<{
  success: boolean;
  spreadsheetId?: string;
  spreadsheetName?: string;
  sheets: EmergencySheetData[];
  message: string;
  needsConfig?: boolean;
}> | null = null;
let lastEmergencySyncSuccessAt = 0;

let inFlightSstSync: Promise<{
  success: boolean;
  records: SSTRecord[];
  message: string;
  needsConfig?: boolean;
}> | null = null;
let lastSstSyncSuccessAt = 0;

let inFlightCondicionesSync: Promise<{
  success: boolean;
  spreadsheetId?: string;
  spreadsheetName?: string;
  records: CondicionInseguraRecord[];
  message: string;
  needsConfig?: boolean;
}> | null = null;
let lastCondicionesSyncSuccessAt = 0;

let inFlightAllSync: Promise<{ success: boolean; message: string }> | null = null;
let lastAllSyncSuccessAt = 0;

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 25000
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

export interface DriveFileInfo {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SyncUsersResult {
  success: boolean;
  message: string;
  folderName?: string;
  fileName?: string;
  sheetName?: string;
  usersFound: number;
  users: AppUser[];
  error?: string;
}

export const googleDriveService = {
  /**
   * Check if user is currently signed in with Google and token is cached
   */
  isAuthenticated(): boolean {
    return !!cachedAccessToken;
  },

  /**
   * Apps Script Web App URL management (Automatic unified connection across ALL forms)
   */
  getAppsScriptUrl(): string {
    const stored = cleanEnvValue(localStorage.getItem(APPS_SCRIPT_STORAGE_KEY));
    const envUrl = cleanEnvValue((import.meta as any).env?.VITE_APPS_SCRIPT_URL);
    const emergencyStored = cleanEnvValue(localStorage.getItem(EMERGENCY_APPS_SCRIPT_STORAGE_KEY));
    const emergencyEnv = cleanEnvValue((import.meta as any).env?.VITE_EMERGENCY_APPS_SCRIPT_URL);
    return stored || envUrl || emergencyStored || emergencyEnv || '';
  },

  setAppsScriptUrl(url: string): void {
    const clean = url.trim();
    if (clean) {
      localStorage.setItem(APPS_SCRIPT_STORAGE_KEY, clean);
    } else {
      localStorage.removeItem(APPS_SCRIPT_STORAGE_KEY);
    }
    window.dispatchEvent(new CustomEvent('mg-sst-apps-script-updated', { detail: clean }));
    window.dispatchEvent(new CustomEvent('mg-sst-emergency-script-updated', { detail: clean }));
  },

  isAppsScriptConfigured(): boolean {
    const url = this.getAppsScriptUrl();
    return Boolean(url && url.startsWith('https://script.google.com/'));
  },

  isConnectedAutomatically(): boolean {
    return this.isAppsScriptConfigured() || this.isAuthenticated();
  },

  getGoogleUser(): FirebaseUser | null {
    return cachedGoogleUser;
  },

  getAccessToken(): string | null {
    return cachedAccessToken;
  },

  /**
   * Listen to Firebase auth state
   */
  initAuthListener(
    onSuccess?: (user: FirebaseUser, token: string) => void,
    onFailure?: () => void
  ) {
    if (!auth) return () => {};
    return onAuthStateChanged(auth, async (user) => {
      if (user && cachedAccessToken) {
        cachedGoogleUser = user;
        if (onSuccess) onSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        cachedGoogleUser = null;
        if (onFailure) onFailure();
      }
    });
  },

  /**
   * Interactive Sign In with Google popup to obtain OAuth token
   */
  async signInWithGoogle(): Promise<{ user: FirebaseUser; accessToken: string }> {
    if (!auth) {
      throw new Error('Firebase Auth no está configurado en este entorno.');
    }
    try {
      isSigningIn = true;
      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);

      if (!credential?.accessToken) {
        throw new Error('No se pudo obtener el token de acceso de Google.');
      }

      cachedAccessToken = credential.accessToken;
      cachedGoogleUser = result.user;
      return { user: result.user, accessToken: cachedAccessToken };
    } catch (err: any) {
      if (err.code === 'auth/popup-closed-by-user') {
        const error = new Error('La ventana de Google fue cerrada antes de completar la autorización.');
        (error as any).code = 'auth/popup-closed-by-user';
        throw error;
      }
      if (err.code === 'auth/popup-blocked') {
        const error = new Error('El navegador bloqueó la ventana emergente de Google. Por favor permite los pop-ups para esta página.');
        (error as any).code = 'auth/popup-blocked';
        throw error;
      }
      if (err.code === 'auth/cancelled-popup-request') {
        const error = new Error('Operación cancelada.');
        (error as any).code = 'auth/cancelled-popup-request';
        throw error;
      }
      if (err.code === 'auth/configuration-not-found') {
        const error = new Error(
          'Firebase Authentication (Google Sign-In) no está habilitado en el proyecto Firebase configurado. Actívalo en Firebase Console -> Authentication -> Sign-in method -> Google o quita las variables VITE_FIREBASE_* antiguas en Vercel.'
        );
        (error as any).code = 'auth/configuration-not-found';
        throw error;
      }
      if (err.code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'este dominio';
        const error = new Error(
          `El dominio "${host}" no está autorizado en Firebase Console -> Authentication -> Settings -> Authorized domains.`
        );
        (error as any).code = 'auth/unauthorized-domain';
        throw error;
      }
      console.warn('Google Auth notice:', err?.message || err);
      throw err;
    } finally {
      isSigningIn = false;
    }
  },

  /**
   * One-click automatic connection:
   * Authenticates with Google and immediately synchronizes
   * users from folder App_SST MG.V2 (file App_SST MG -> hoja Usuario)
   */
  async autoConnectAndSync(): Promise<{
    user: FirebaseUser;
    accessToken: string;
    syncResult: SyncUsersResult;
  }> {
    const authData = await this.signInWithGoogle();
    const syncResult = await this.syncUsersFromDrive(TARGET_DRIVE_FOLDER.id);
    return {
      user: authData.user,
      accessToken: authData.accessToken,
      syncResult,
    };
  },

  /**
   * Sign out from Google Auth
   */
  async signOut(): Promise<void> {
    if (auth) {
      await auth.signOut();
    }
    cachedAccessToken = null;
    cachedGoogleUser = null;
  },

  /**
   * List files in a Google Drive folder
   */
  async listFilesInFolder(folderId: string = TARGET_DRIVE_FOLDER.id): Promise<DriveFileInfo[]> {
    if (!cachedAccessToken) {
      await this.signInWithGoogle();
    }

    const query = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
    const fields = encodeURIComponent('files(id, name, mimeType, size, modifiedTime, webViewLink)');
    const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=${fields}&pageSize=50`;

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${cachedAccessToken}`,
      },
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error?.message || `Error al consultar Google Drive (${response.status})`);
    }

    const data = await response.json();
    return data.files || [];
  },

  /**
   * Search for App_SST MG file across Drive if not found directly in folder
   */
  async findAppSSTFile(folderId: string = TARGET_DRIVE_FOLDER.id): Promise<DriveFileInfo | null> {
    // 1. First check directly inside the target folder
    const folderFiles = await this.listFilesInFolder(folderId);
    const inFolder = folderFiles.find(
      (f) =>
        f.name.toLowerCase().includes('app_sst mg') ||
        f.name.toLowerCase().includes('app_sst') ||
        f.name.toLowerCase().includes('sst mg')
    );
    if (inFolder) return inFolder;

    // 2. If not found in folder or folder is restricted, search general Drive for the file
    const query = encodeURIComponent(`name contains 'App_SST MG' and trashed = false`);
    const fields = encodeURIComponent('files(id, name, mimeType, size, modifiedTime, webViewLink)');
    const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=${fields}&pageSize=10`;

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${cachedAccessToken}`,
      },
    });

    if (response.ok) {
      const data = await response.json();
      if (data.files && data.files.length > 0) {
        return data.files[0];
      }
    }

    return null;
  },

  /**
   * Read users from the "Usuario" or "Usuarios" sheet of the App_SST MG file
   */
  async syncUsersFromDrive(folderId: string = TARGET_DRIVE_FOLDER.id): Promise<SyncUsersResult> {
    try {
      // 1. Ensure authenticated
      if (!cachedAccessToken) {
        await this.signInWithGoogle();
      }

      // 2. Find the file
      let targetFile = await this.findAppSSTFile(folderId);

      // If still not found, check any spreadsheet file in the folder
      if (!targetFile) {
        const folderFiles = await this.listFilesInFolder(folderId).catch(() => []);
        targetFile =
          folderFiles.find(
            (f) =>
              f.mimeType === 'application/vnd.google-apps.spreadsheet' ||
              f.name.endsWith('.xlsx') ||
              f.name.endsWith('.xls')
          ) || null;
      }

      if (!targetFile) {
        return {
          success: false,
          message: `No se encontró el archivo "App_SST MG" en la carpeta "${TARGET_DRIVE_FOLDER.name}". Verifique los permisos de acceso a la carpeta.`,
          usersFound: 0,
          users: [],
        };
      }

      let parsedUsers: AppUser[] = [];
      let detectedSheetName = 'Usuario';

      // 3. Handle Google Sheets vs Excel File
      if (targetFile.mimeType === 'application/vnd.google-apps.spreadsheet') {
        // Read via Google Sheets API v4
        const metaRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${targetFile.id}?fields=sheets.properties`,
          {
            headers: { Authorization: `Bearer ${cachedAccessToken}` },
          }
        );

        if (!metaRes.ok) {
          throw new Error('No se pudo leer la estructura del archivo de Google Sheets.');
        }

        const metaData = await metaRes.json();
        const sheetsList: string[] = (metaData.sheets || []).map((s: any) => s.properties.title);

        // Find "Usuario" or "Usuarios"
        const matchedSheet =
          sheetsList.find((s) => s.toLowerCase().trim() === 'usuario') ||
          sheetsList.find((s) => s.toLowerCase().trim() === 'usuarios') ||
          sheetsList.find((s) => s.toLowerCase().includes('usuario')) ||
          sheetsList[0];

        detectedSheetName = matchedSheet || 'Usuario';

        // Read sheet data
        const valuesRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${targetFile.id}/values/${encodeURIComponent(detectedSheetName)}`,
          {
            headers: { Authorization: `Bearer ${cachedAccessToken}` },
          }
        );

        if (!valuesRes.ok) {
          throw new Error(`Error al leer los valores de la hoja "${detectedSheetName}".`);
        }

        const valuesData = await valuesRes.json();
        parsedUsers = this.parseUsersRows(valuesData.values || []);
      } else {
        // Download Excel binary and parse with XLSX
        const downloadRes = await fetch(
          `https://www.googleapis.com/drive/v3/files/${targetFile.id}?alt=media`,
          {
            headers: { Authorization: `Bearer ${cachedAccessToken}` },
          }
        );

        if (!downloadRes.ok) {
          throw new Error('Error al descargar el archivo Excel de Google Drive.');
        }

        const arrayBuffer = await downloadRes.arrayBuffer();
        const workbook = XLSX.read(arrayBuffer, { type: 'array' });

        const matchedSheet =
          workbook.SheetNames.find((s) => s.toLowerCase().trim() === 'usuario') ||
          workbook.SheetNames.find((s) => s.toLowerCase().trim() === 'usuarios') ||
          workbook.SheetNames.find((s) => s.toLowerCase().includes('usuario')) ||
          workbook.SheetNames[0];

        detectedSheetName = matchedSheet || 'Usuario';
        const worksheet = workbook.Sheets[detectedSheetName];
        const rows: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        parsedUsers = this.parseUsersRows(rows);
      }

      if (parsedUsers.length === 0) {
        return {
          success: false,
          message: `El archivo "${targetFile.name}" en la hoja "${detectedSheetName}" no contiene registros válidos de usuarios.`,
          folderName: TARGET_DRIVE_FOLDER.name,
          fileName: targetFile.name,
          sheetName: detectedSheetName,
          usersFound: 0,
          users: [],
        };
      }

      // 4. Save and persist users to application state
      this.persistUsers(parsedUsers);

      // Audit log
      auditService.log(
        cachedGoogleUser?.email || 'admin@mgconsultores.com',
        cachedGoogleUser?.displayName || 'Google Drive Sync',
        'ACTUALIZAR_MAESTRO',
        'Usuarios Google Drive',
        targetFile.id,
        `Sincronización exitosa de ${parsedUsers.length} usuarios desde la hoja "${detectedSheetName}" del archivo "${targetFile.name}" en Google Drive`
      );

      return {
        success: true,
        message: `Sincronización exitosa: ${parsedUsers.length} usuarios importados desde la hoja "${detectedSheetName}" del archivo "${targetFile.name}".`,
        folderName: TARGET_DRIVE_FOLDER.name,
        fileName: targetFile.name,
        sheetName: detectedSheetName,
        usersFound: parsedUsers.length,
        users: parsedUsers,
      };
    } catch (err: any) {
      const isPopupClosed = err.code === 'auth/popup-closed-by-user' || String(err?.message || '').includes('auth/popup-closed-by-user');
      const isPopupBlocked = err.code === 'auth/popup-blocked' || String(err?.message || '').includes('popup-blocked');

      let userMsg = `Error al conectar con Google Drive: ${err.message || 'Error desconocido'}`;
      if (isPopupClosed) {
        userMsg = 'La ventana de autorización de Google fue cerrada. Puedes intentar de nuevo asegurándote de no cerrar la ventana emergente, o cargar el archivo Excel directamente.';
      } else if (isPopupBlocked) {
        userMsg = 'El navegador bloqueó la ventana emergente de Google. Por favor permite los pop-ups en la barra de direcciones o carga el archivo Excel directamente.';
      }

      return {
        success: false,
        message: userMsg,
        usersFound: 0,
        users: [],
        error: err.code || err.message,
      };
    }
  },

  /**
   * Parse users directly from an uploaded App_SST MG Excel file (.xlsx / .xls)
   */
  async syncUsersFromExcelFile(file: File): Promise<SyncUsersResult> {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });

      const matchedSheet =
        workbook.SheetNames.find((s) => s.toLowerCase().trim() === 'usuario') ||
        workbook.SheetNames.find((s) => s.toLowerCase().trim() === 'usuarios') ||
        workbook.SheetNames.find((s) => s.toLowerCase().includes('usuario')) ||
        workbook.SheetNames[0];

      const detectedSheetName = matchedSheet || 'Usuario';
      const worksheet = workbook.Sheets[detectedSheetName];
      const rows: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
      const parsedUsers = this.parseUsersRows(rows);

      if (parsedUsers.length === 0) {
        return {
          success: false,
          message: `El archivo "${file.name}" en la hoja "${detectedSheetName}" no contiene registros válidos de usuarios.`,
          fileName: file.name,
          sheetName: detectedSheetName,
          usersFound: 0,
          users: [],
        };
      }

      this.persistUsers(parsedUsers);

      auditService.log(
        'admin@mgconsultores.com',
        'Carga Local Excel',
        'ACTUALIZAR_MAESTRO',
        'Usuarios Excel',
        file.name,
        `Carga exitosa de ${parsedUsers.length} usuarios desde la hoja "${detectedSheetName}" del archivo "${file.name}"`
      );

      return {
        success: true,
        message: `Sincronización exitosa: ${parsedUsers.length} usuarios importados de la hoja "${detectedSheetName}" del archivo "${file.name}".`,
        fileName: file.name,
        sheetName: detectedSheetName,
        usersFound: parsedUsers.length,
        users: parsedUsers,
      };
    } catch (err: any) {
      return {
        success: false,
        message: `Error al leer el archivo Excel: ${err.message}`,
        usersFound: 0,
        users: [],
        error: err.message,
      };
    }
  },

  /**
   * Helper to parse rows of spreadsheet into AppUser objects
   */
  parseUsersRows(rows: any[][]): AppUser[] {
    if (!rows || rows.length < 2) return [];

    const normalizeHeader = (val: any) =>
      String(val || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ');

    const headers = rows[0].map(normalizeHeader);

    // Locate column indices reliably (works with or without accents/ñ)
    const emailIdx = headers.findIndex(
      (h) =>
        (h.includes('email') ||
          h.includes('correo') ||
          h.includes('usuario') ||
          h.includes('login') ||
          h === 'user') &&
        !h.includes('tipo_usuario') &&
        !h.includes('tipo usuario')
    );
    const passIdx = headers.findIndex(
      (h) =>
        h.includes('contrasena') ||
        h.includes('contrase') ||
        h.includes('clave') ||
        h.includes('password') ||
        h.includes('pass') ||
        h === 'pin'
    );
    const nameIdx = headers.findIndex(
      (h) => h.includes('nombre') || h.includes('name') || h.includes('responsable')
    );
    const roleIdx = headers.findIndex(
      (h) => h.includes('rol') || h.includes('role') || h.includes('perfil') || h.includes('tipo')
    );
    const siteIdx = headers.findIndex(
      (h) => h.includes('sede') || h.includes('site') || h.includes('sucursal')
    );
    const cargoIdx = headers.findIndex(
      (h) => h.includes('cargo') || h.includes('puesto') || h.includes('ocupacion')
    );
    const activeIdx = headers.findIndex(
      (h) => h.includes('activo') || h.includes('estado') || h.includes('status')
    );

    const result: AppUser[] = [];

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length === 0) continue;

      const rawEmail = String(row[emailIdx !== -1 ? emailIdx : 0] || '').trim();
      if (!rawEmail) continue;

      const rawPass = passIdx !== -1 ? String(row[passIdx] || '').trim() : '';
      const rawName = nameIdx !== -1 ? String(row[nameIdx] || '').trim() : '';
      const rawRole = roleIdx !== -1 ? normalizeHeader(row[roleIdx]) : '';
      const rawSite = siteIdx !== -1 ? String(row[siteIdx] || '').trim().toUpperCase() : '';
      const rawCargo = cargoIdx !== -1 ? String(row[cargoIdx] || '').trim() : '';
      const rawActive = activeIdx !== -1 ? normalizeHeader(row[activeIdx]) : '';

      const activo =
        !rawActive ||
        (rawActive !== 'no' &&
          rawActive !== 'false' &&
          rawActive !== '0' &&
          !rawActive.includes('inactiv'));

      // Normalize email (if only username provided like 'paula.hernandez' or 'admin', keep domain)
      const email = rawEmail.includes('@') ? rawEmail : `${rawEmail}@mgconsultores.com`;
      const emailLower = email.toLowerCase();
      const emailPrefix = emailLower.split('@')[0];
      const id = `usr-drive-${i}-${rawEmail.replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase()}`;

      // Detect role without wrongly elevating non-admin users who have sede TODAS
      const isExplicitNonAdmin =
        rawRole.includes('consulta') ||
        rawRole.includes('viewer') ||
        rawRole.includes('lector') ||
        rawRole.includes('usuario') ||
        rawRole.includes('operativo') ||
        rawRole.includes('sst') ||
        rawRole.includes('coordinador') ||
        rawRole.includes('lider') ||
        rawRole.includes('site') ||
        rawRole.includes('supervisor');

      const isAdminMatch =
        rawRole.includes('admin') ||
        (!isExplicitNonAdmin &&
          (emailPrefix === 'admin' ||
            emailLower === 'excelenciaoperativamg@gmail.com' ||
            emailPrefix.includes('excelencia')));

      let role: Role = 'site_lead';
      let siteId = rawSite || 'MG-MG';

      if (isAdminMatch) {
        role = 'admin';
        siteId = 'TODAS';
      } else if (
        rawRole.includes('consulta') ||
        rawRole.includes('viewer') ||
        rawRole.includes('lector')
      ) {
        role = 'viewer';
      } else if (rawRole.includes('sst') || rawRole.includes('coordinador')) {
        role = 'sst_lead';
      }

      // Clean site ID format (keep TODAS for users allowed across all sites)
      if (role !== 'admin') {
        if (siteId === 'TODAS' || siteId === 'ALL' || !siteId) {
          siteId = siteId === 'ALL' ? 'TODAS' : siteId || 'TODAS';
        } else {
          if (siteId.includes('MG') && !siteId.startsWith('MG-')) {
            siteId = siteId.replace('MG', 'MG-');
          }
          if (!siteId.startsWith('MG-')) {
            siteId = `MG-${siteId}`;
          }
        }
      }

      result.push({
        id,
        email,
        password: rawPass || emailPrefix, // Exact password from Drive sheet (fallback to username if empty)
        hasCustomPassword: Boolean(rawPass),
        alternatePasswords: [],
        name: rawName || `Usuario ${emailPrefix.toUpperCase()}`,
        role,
        siteId,
        cargo: rawCargo || (role === 'admin' ? 'Administrador SST' : `Usuario SST ${siteId}`),
        activo,
      });
    }

    return result;
  },

  /**
   * Persist users list into local storage and trigger system update
   */
  persistUsers(users: AppUser[]) {
    if (!users || users.length === 0) return;

    // Merge with default admin to guarantee emergency login
    const adminExists = users.some((u) => u.role === 'admin');
    const finalUsers = adminExists ? users : [INITIAL_APP_USERS[0], ...users];

    localStorage.setItem('mg_sst_system_users', JSON.stringify(finalUsers));
    localStorage.setItem('mg_sst_drive_last_sync', new Date().toISOString());

    // Dispatch global event so AuthContext and other components refresh instantly
    window.dispatchEvent(new CustomEvent('mg-sst-users-updated', { detail: finalUsers }));

    // Publish passwordless user profiles to Firestore so mobile receives updates
    void permissionsFirebaseService.syncSystemUsersToRemote(finalUsers);
  },

  /**
   * Test live connection against the deployed Google Apps Script Web App
   */
  async testAppsScriptConnection(customUrl?: string): Promise<{
    success: boolean;
    message: string;
    spreadsheetName?: string;
    sheets?: string[];
  }> {
    const targetUrl = (customUrl ?? this.getAppsScriptUrl()).trim();
    if (!targetUrl || !targetUrl.startsWith('https://script.google.com/')) {
      return {
        success: false,
        message: 'Ingresa una URL válida de implementación Web App (debe iniciar con https://script.google.com/...).',
      };
    }

    try {
      const separator = targetUrl.includes('?') ? '&' : '?';
      const res = await fetch(`${targetUrl}${separator}action=ping`, {
        method: 'GET',
        redirect: 'follow',
      });

      if (!res.ok) {
        throw new Error(`El servidor respondió con estado HTTP ${res.status}`);
      }

      const data = await res.json();
      if (!data.success) {
        throw new Error(data.message || 'El script no respondió correctamente.');
      }

      return {
        success: true,
        message: `Conexión automática verificada con "${data.spreadsheetName || 'Entrega Epp´s MG'}".`,
        spreadsheetName: data.spreadsheetName,
        sheets: data.sheets,
      };
    } catch (err: any) {
      return {
        success: false,
        message: `No se pudo conectar con el Apps Script: ${err.message || 'Verifica que el acceso esté configurado como "Cualquier usuario"'}.`,
      };
    }
  },

  /**
   * Full automatic synchronization via Google Apps Script Web App (no OAuth popup required)
   */
  async syncFromAppsScript(
    customUrl?: string,
    options?: { force?: boolean }
  ): Promise<{
    success: boolean;
    records: EntregaEPPMGRecord[];
    message: string;
    hasSSTRecords?: boolean;
  }> {
    const isDefaultTarget = !customUrl;
    if (
      isDefaultTarget &&
      !options?.force &&
      Date.now() - lastMainSyncSuccessAt < AUTO_SYNC_TTL_MS
    ) {
      return {
        success: true,
        records: storageService.getEntregaEPPRecords(),
        message: 'Datos de Entrega Epp´s MG actualizados.',
        hasSSTRecords: true,
      };
    }

    if (isDefaultTarget && inFlightMainSync) {
      return inFlightMainSync;
    }

    const targetUrl = (customUrl ?? this.getAppsScriptUrl()).trim();
    if (!targetUrl) {
      return {
        success: false,
        records: [],
        message: 'No hay URL de Apps Script configurada.',
      };
    }

    const runSync = async () => {
      try {
        const separator = targetUrl.includes('?') ? '&' : '?';
        const res = await fetchWithTimeout(`${targetUrl}${separator}action=getAll`, {
          method: 'GET',
          redirect: 'follow',
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data = await res.json();
        if (!data.success) {
          throw new Error(data.message || 'Error ejecutando doGet en Apps Script.');
        }

        const records: EntregaEPPMGRecord[] = Array.isArray(data.deliveries) ? data.deliveries : [];
        const hasSSTRecords = Array.isArray(data.sstRecords);

        storageService.batchUpdate(() => {
          if (Array.isArray(data.deliveries)) {
            storageService.syncDeliveriesFromRemote(records);
          }
          if (Array.isArray(data.epps) && data.epps.length > 0) {
            storageService.setEPPCatalog(data.epps);
          }
          if (Array.isArray(data.labores) && data.labores.length > 0) {
            storageService.setLabores(data.labores);
          }
          if (Array.isArray(data.areas) && data.areas.length > 0) {
            storageService.setAreas(data.areas);
          }
          if (Array.isArray(data.tiposEntrega) && data.tiposEntrega.length > 0) {
            storageService.setTiposEntrega(data.tiposEntrega);
          }
          if (Array.isArray(data.maestro) && data.maestro.length > 0) {
            storageService.replaceWorkersFromRemote(data.maestro);
          }
          if (Array.isArray(data.sstRecords)) {
            storageService.syncSSTRecordsFromRemote(data.sstRecords);
          }
          if (Array.isArray(data.emergencySheets) && data.emergencySheets.length > 0) {
            storageService.setEmergencySheets(data.emergencySheets);
          }
          if (data.responsablesSST) {
            this.processResponsablesSSTPayload(data.responsablesSST);
          }
          if (Array.isArray(data.usuarios) && data.usuarios.length > 0) {
            const headers = Object.keys(data.usuarios[0]);
            const rows = [
              headers,
              ...data.usuarios.map((u: Record<string, any>) => headers.map((h) => u[h] ?? '')),
            ];
            const parsed = this.parseUsersRows(rows);
            if (parsed.length > 0) {
              this.persistUsers(parsed);
            }
          }
        });

        localStorage.setItem('mg_sst_drive_last_sync', new Date().toISOString());
        lastMainSyncSuccessAt = Date.now();
        if (hasSSTRecords) {
          lastSstSyncSuccessAt = Date.now();
        }

        return {
          success: true,
          records,
          hasSSTRecords,
          message: `Sincronización automática exitosa con "${data.spreadsheetName || 'Entrega Epp´s MG'}" (${records.length} registros).`,
        };
      } catch (err: any) {
        return {
          success: false,
          records: [],
          message:
            err?.name === 'AbortError'
              ? 'La sincronización superó el tiempo de espera. Intenta nuevamente.'
              : `Error al sincronizar vía Apps Script: ${err.message || 'Error de red'}`,
        };
      } finally {
        if (isDefaultTarget) {
          inFlightMainSync = null;
        }
      }
    };

    const promise = runSync();
    if (isDefaultTarget) {
      inFlightMainSync = promise;
    }
    return promise;
  },

  /**
   * Lightweight read-only fetch of users from the deployed Apps Script Web App.
   * Works in Incognito on Vercel even before Firebase Auth is established.
   * Does not write back to Firestore.
   */
  async fetchUsersFromAppsScript(
    timeoutMs = 12000
  ): Promise<{ success: boolean; users: AppUser[]; message?: string }> {
    const targetUrl = this.getAppsScriptUrl().trim();
    if (!targetUrl || !targetUrl.startsWith('https://script.google.com/')) {
      return { success: false, users: [], message: 'Apps Script no configurado.' };
    }

    try {
      const separator = targetUrl.includes('?') ? '&' : '?';
      const res = await fetchWithTimeout(
        `${targetUrl}${separator}action=getAll`,
        { method: 'GET', redirect: 'follow' },
        timeoutMs
      );
      if (!res.ok) {
        return { success: false, users: [], message: `HTTP ${res.status}` };
      }
      const data = await res.json();
      if (!data?.success || !Array.isArray(data.usuarios) || data.usuarios.length === 0) {
        return { success: false, users: [], message: 'No se encontraron usuarios en la hoja.' };
      }
      const headers = Object.keys(data.usuarios[0]);
      const rows = [
        headers,
        ...data.usuarios.map((u: Record<string, any>) => headers.map((h) => u[h] ?? '')),
      ];
      const parsed = this.parseUsersRows(rows);
      return { success: parsed.length > 0, users: parsed };
    } catch (err: any) {
      return {
        success: false,
        users: [],
        message: err?.name === 'AbortError' ? 'Tiempo de espera agotado.' : err?.message,
      };
    }
  },

  /**
   * Append a new delivery record to Google Sheets in Drive: "Entrega Epp´s MG" -> "Entrega Epp´s"
   * Automatically uses Google Apps Script Web App if configured (works on mobile & incognito),
   * or falls back to Google Sheets API v4 if signed in via OAuth.
   */
  async appendEntregaEPPRecord(record: EntregaEPPMGRecord): Promise<{
    success: boolean;
    message: string;
    sheetName?: string;
    updatedRange?: string;
    needsConfig?: boolean;
  }> {
    const webAppUrl = this.getAppsScriptUrl();

    // 1. Automatic connection via Google Apps Script Web App (preferred, zero-popup)
    if (webAppUrl && webAppUrl.startsWith('https://script.google.com/')) {
      try {
        const cleanCodigoEpp = (record.Código_Epp || '').split(' - ')[0].trim();
        const cleanEpp = (record.Epp || '').trim();

        const res = await fetchWithTimeout(
          webAppUrl,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'text/plain;charset=utf-8',
            },
            redirect: 'follow',
            body: JSON.stringify({
              action: 'appendEntregaEPP',
              record: {
                ...record,
                Código_Epp: cleanCodigoEpp,
                Epp: cleanEpp,
              },
            }),
          },
          35000
        );

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data = await res.json();
        if (!data.success) {
          throw new Error(data.message || 'No se pudo guardar en Google Sheets.');
        }

        auditService.log(
          record.createdBy || 'sst@mgconsultores.com',
          record.Responsable_SST || 'Apps Script Sync',
          'CREAR',
          'Entrega Epp´s MG (Apps Script Drive)',
          record.Id_Epp,
          `Registro ${record.Id_Epp} (${record.Nombre} - ${cleanEpp}) guardado automáticamente en "${data.sheetName || 'Entrega Epp´s'}"`
        );

        return {
          success: true,
          message: data.message || `Registro guardado automáticamente en Entrega Epp´s MG (Hoja "${data.sheetName || 'Entrega Epp´s'}").`,
          sheetName: data.sheetName || 'Entrega Epp´s',
          updatedRange: data.row ? `Fila ${data.row}` : undefined,
        };
      } catch (err: any) {
        console.warn('Apps Script POST warning:', err);
        return {
          success: false,
          message: `Guardado localmente. Error al enviar a Apps Script: ${err.message || 'Verifica la URL del script'}`,
        };
      }
    }

    // 2. Fallback: Direct OAuth token if user signed in via Google Popup
    if (!cachedAccessToken) {
      return {
        success: false,
        needsConfig: true,
        message: 'Guardado localmente. Configura el Script de Conexión Drive para guardar automáticamente en Entrega Epp´s MG.',
      };
    }

    try {
      // Format row matching the exact 19 columns of sheet "Entrega Epp´s"
      // Col A: Id_Epp
      // Col B: Fecha (DD/MM/YYYY format)
      // Col C: Año (e.g. 2026)
      // Col D: Mes (numeric 1..12)
      // Col E: Sede (e.g. MG-HA)
      // Col F: Cédula (e.g. 161008)
      // Col G: Nombre
      // Col H: Labor
      // Col I: Area
      // Col J: Supervisor
      // Col K: Código Epp
      // Col L: Epp
      // Col M: Tipo_Entrega
      // Col N: Costo (numeric/currency)
      // Col O: Estado
      // Col P: Foto_Entrega (filename or reference)
      // Col Q: Firma_Trabajador
      // Col R: Responsable SST
      // Col S: Firma SST
      let formattedFecha = record.Fecha;
      if (record.Fecha && record.Fecha.includes('-')) {
        const [y, m, d] = record.Fecha.split('-');
        formattedFecha = `${d}/${m}/${y}`;
      }

      // Generate photo reference or file label
      let fotoRef = record.Foto_Entrega || '';
      if (record.Foto_Entrega && record.Foto_Entrega.startsWith('data:')) {
        fotoRef = `Entrega Epps_Images/${record.Fecha}-${record.Cédula}-${record.Nombre.replace(/\s+/g, '_').slice(0, 20)}.FOTO_ENTREGA.jpg`;
      }

      // Extract strictly the code for Col K (e.g. 7PRGUA47) without any attached description
      const cleanCodigoEpp = (record.Código_Epp || '').split(' - ')[0].trim();
      const cleanEpp = (record.Epp || '').trim();

      const rowValues = [
        record.Id_Epp || `EPP-${Date.now()}`,
        formattedFecha,
        record.Año || 2026,
        record.Mes || 1,
        record.Sede,
        record.Cédula,
        record.Nombre,
        record.Labor,
        record.Area,
        record.Supervisor,
        cleanCodigoEpp,
        cleanEpp,
        record.Tipo_Entrega,
        record.Costo,
        record.Estado || 'Entregado y Firmado',
        fotoRef,
        record.Firma_Trabajador ? `[Firma Digital C.C. ${record.Cédula}]` : 'Pendiente',
        record.Responsable_SST || 'Supervisor SST MG Consultores',
        record.Firma_SST ? `[Firma Digital SST]` : 'Pendiente',
      ];

      // Try sheet name 'Entrega Epp´s' first, then 'Entrega Epp´s MG'
      const sheetCandidates = ['Entrega Epp´s', 'Entrega Epp´s MG', 'Hoja 1'];
      let appendSuccess = false;
      let lastError = '';
      let rangeUpdated = '';
      let successfulSheet = 'Entrega Epp´s';

      for (const sheetName of sheetCandidates) {
        const url = `https://sheets.googleapis.com/v4/spreadsheets/${TARGET_ENTREGA_EPP_SPREADSHEET.id}/values/${encodeURIComponent(sheetName)}!A:S:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cachedAccessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            range: `${sheetName}!A:S`,
            majorDimension: 'ROWS',
            values: [rowValues],
          }),
        });

        if (res.ok) {
          const data = await res.json();
          appendSuccess = true;
          successfulSheet = sheetName;
          rangeUpdated = data.updates?.updatedRange || `${sheetName}!A:S`;
          break;
        } else {
          const errData = await res.json().catch(() => ({}));
          lastError = errData.error?.message || `HTTP ${res.status}`;
        }
      }

      if (!appendSuccess) {
        throw new Error(lastError || 'No se pudo guardar la fila en la hoja de Google Drive.');
      }

      // Log in audit service
      auditService.log(
        cachedGoogleUser?.email || 'sst@mgconsultores.com',
        cachedGoogleUser?.displayName || 'Google Drive Sync',
        'CREAR',
        'Entrega Epp´s MG (Google Drive)',
        record.Id_Epp,
        `Registro ${record.Id_Epp} (${record.Nombre} - ${record.Epp}) sincronizado en Google Drive en hoja "${successfulSheet}"`
      );

      return {
        success: true,
        message: `Registro guardado exitosamente en el archivo de Google Drive (Hoja "${successfulSheet}").`,
        sheetName: successfulSheet,
        updatedRange: rangeUpdated,
      };
    } catch (err: any) {
      console.warn('Error appending row to Google Sheets:', err);
      return {
        success: false,
        message: `Guardado localmente. Error al escribir en Google Drive: ${err.message || 'Error de permisos o conexión'}`,
      };
    }
  },

  /**
   * Delete a delivery record from Google Sheets via Apps Script Web App
   */
  async deleteEntregaEPPRecordFromDrive(idEpp: string): Promise<{
    success: boolean;
    message: string;
  }> {
    const webAppUrl = this.getAppsScriptUrl();
    if (!webAppUrl || !webAppUrl.startsWith('https://script.google.com/')) {
      return {
        success: false,
        message: 'Eliminado localmente (sin URL de Apps Script configurada).',
      };
    }

    try {
      const res = await fetch(webAppUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        redirect: 'follow',
        body: JSON.stringify({
          action: 'deleteEntregaEPP',
          idEpp,
        }),
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();
      if (!data.success) {
        throw new Error(data.message || 'No se pudo eliminar en Google Sheets.');
      }

      return {
        success: true,
        message: data.message || `Registro ${idEpp} eliminado de Entrega Epp´s MG.`,
      };
    } catch (err: any) {
      return {
        success: false,
        message: `Eliminado localmente. No se pudo eliminar de Drive: ${err.message || 'Actualiza el script en Apps Script'}`,
      };
    }
  },

  /**
   * Sync deliveries from Google Sheets "Entrega Epp´s MG"
   * Uses Apps Script Web App automatically if configured, else falls back to OAuth Sheets API.
   */
  async fetchDeliveriesFromDrive(options?: { force?: boolean }): Promise<{ success: boolean; records: EntregaEPPMGRecord[]; message: string; needsConfig?: boolean }> {
    if (this.isAppsScriptConfigured()) {
      return await this.syncFromAppsScript(undefined, options);
    }

    if (!cachedAccessToken) {
      return {
        success: false,
        records: [],
        needsConfig: true,
        message: 'Configura la URL del Google Apps Script en "Script Conexión Drive" para sincronizar automáticamente sin iniciar sesión con Google.',
      };
    }

    try {
      const sheetCandidates = ['Entrega Epp´s', 'Entrega Epp´s MG'];
      let values: any[][] = [];
      let foundSheet = '';

      for (const sheetName of sheetCandidates) {
        const url = `https://sheets.googleapis.com/v4/spreadsheets/${TARGET_ENTREGA_EPP_SPREADSHEET.id}/values/${encodeURIComponent(sheetName)}!A2:S1000`;
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${cachedAccessToken}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (data.values && data.values.length > 0) {
            values = data.values;
            foundSheet = sheetName;
            break;
          }
        }
      }

      if (values.length === 0) {
        return {
          success: false,
          records: [],
          message: 'No se encontraron filas de registros en la hoja de Google Drive.',
        };
      }

      const records: EntregaEPPMGRecord[] = values.map((row, idx) => {
        const costStr = String(row[13] || '0').replace(/[^0-9]/g, '');
        return {
          id: `drive-epp-${row[0] || idx}`,
          Id_Epp: String(row[0] || `EPP-${idx}`),
          Fecha: String(row[1] || new Date().toISOString().split('T')[0]),
          Año: parseInt(String(row[2] || '2026'), 10),
          Mes: row[3] || 1,
          Sede: String(row[4] || 'MG-HA'),
          Cédula: String(row[5] || ''),
          Nombre: String(row[6] || ''),
          Labor: String(row[7] || ''),
          Area: String(row[8] || ''),
          Supervisor: String(row[9] || ''),
          Código_Epp: String(row[10] || ''),
          Epp: String(row[11] || ''),
          Tipo_Entrega: String(row[12] || 'REPOSICIÓN'),
          Costo: parseInt(costStr, 10) || 0,
          Estado: String(row[14] || 'Entregado y Firmado'),
          Foto_Entrega: row[15] ? String(row[15]) : undefined,
          Firma_Trabajador: row[16] ? String(row[16]) : undefined,
          Responsable_SST: String(row[17] || 'Supervisor SST'),
          Firma_SST: row[18] ? String(row[18]) : undefined,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          createdBy: 'Google Drive',
        };
      });

      return {
        success: true,
        records,
        message: `${records.length} registros obtenidos de la hoja "${foundSheet}" de Google Drive.`,
      };
    } catch (err: any) {
      return {
        success: false,
        records: [],
        message: err.message || 'Error al sincronizar con Google Drive',
      };
    }
  },

  /**
   * Get last sync timestamp
   */
  getLastSyncTime(): string | null {
    return localStorage.getItem('mg_sst_drive_last_sync');
  },

  // ============================================================================
  // INSPECCIÓN EMERGENCIAS - CONEXIÓN DRIVE MULTI-HOJA
  // ============================================================================

  getEmergencyAppsScriptUrl(): string {
    const stored = cleanEnvValue(localStorage.getItem(EMERGENCY_APPS_SCRIPT_STORAGE_KEY));
    const envUrl = cleanEnvValue((import.meta as any).env?.VITE_EMERGENCY_APPS_SCRIPT_URL);
    return stored || envUrl || '';
  },

  setEmergencyAppsScriptUrl(url: string): void {
    const clean = url.trim();
    if (clean) {
      localStorage.setItem(EMERGENCY_APPS_SCRIPT_STORAGE_KEY, clean);
      if (!localStorage.getItem(APPS_SCRIPT_STORAGE_KEY)) {
        localStorage.setItem(APPS_SCRIPT_STORAGE_KEY, clean);
      }
    } else {
      localStorage.removeItem(EMERGENCY_APPS_SCRIPT_STORAGE_KEY);
    }
    window.dispatchEvent(new CustomEvent('mg-sst-emergency-script-updated', { detail: clean }));
    window.dispatchEvent(new CustomEvent('mg-sst-apps-script-updated', { detail: clean }));
  },

  getEmergencySpreadsheetId(): string {
    const stored = cleanEnvValue(localStorage.getItem(EMERGENCY_SPREADSHEET_ID_KEY));
    const envId = cleanEnvValue((import.meta as any).env?.VITE_EMERGENCY_SPREADSHEET_ID);
    return extractSpreadsheetId(stored || envId || '');
  },

  setEmergencySpreadsheetId(inputOrId: string): void {
    const cleanId = extractSpreadsheetId(inputOrId);
    if (cleanId) {
      localStorage.setItem(EMERGENCY_SPREADSHEET_ID_KEY, cleanId);
    } else {
      localStorage.removeItem(EMERGENCY_SPREADSHEET_ID_KEY);
    }
  },

  getEmergencySpreadsheetName(): string {
    return localStorage.getItem(EMERGENCY_SPREADSHEET_NAME_KEY) || 'Inspección Emergencias';
  },

  getEffectiveEmergencyAppsScriptUrl(): string {
    return this.getEmergencyAppsScriptUrl() || this.getAppsScriptUrl();
  },

  isEmergencyDriveConfigured(): boolean {
    return Boolean(this.getEffectiveEmergencyAppsScriptUrl()?.startsWith('https://script.google.com/')) || this.isAuthenticated();
  },

  getEmergencyLastSyncTime(): string | null {
    return localStorage.getItem(EMERGENCY_LAST_SYNC_KEY);
  },

  async findEmergencyFileOAuth(): Promise<DriveFileInfo | null> {
    if (!cachedAccessToken) return null;
    const savedId = this.getEmergencySpreadsheetId();
    if (savedId) {
      return {
        id: savedId,
        name: this.getEmergencySpreadsheetName(),
        mimeType: 'application/vnd.google-apps.spreadsheet',
      };
    }
    const folderFiles = await this.listFilesInFolder(TARGET_DRIVE_FOLDER.id).catch(() => []);
    const matchInFolder = folderFiles.find((f) => {
      const n = f.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return n.includes('emergencia') && f.mimeType === 'application/vnd.google-apps.spreadsheet';
    });
    if (matchInFolder) return matchInFolder;

    const query = encodeURIComponent(`name contains 'Emergencia' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`);
    const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,mimeType)&pageSize=10`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${cachedAccessToken}` } });
    if (res.ok) {
      const data = await res.json();
      if (data.files && data.files.length > 0) return data.files[0];
    }
    return null;
  },

  async syncEmergencySheetsFromDrive(
    customUrl?: string,
    customSpreadsheetId?: string,
    options?: { force?: boolean }
  ): Promise<{
    success: boolean;
    spreadsheetId?: string;
    spreadsheetName?: string;
    sheets: EmergencySheetData[];
    message: string;
    needsConfig?: boolean;
  }> {
    const isDefaultTarget = !customUrl && !customSpreadsheetId;
    if (
      isDefaultTarget &&
      !options?.force &&
      Date.now() - lastEmergencySyncSuccessAt < AUTO_SYNC_TTL_MS
    ) {
      return {
        success: true,
        spreadsheetId: this.getEmergencySpreadsheetId(),
        spreadsheetName: this.getEmergencySpreadsheetName(),
        sheets: storageService.getEmergencySheets(),
        message: 'Hojas de Plan Emergencias actualizadas.',
      };
    }

    if (isDefaultTarget && inFlightEmergencySync) {
      return inFlightEmergencySync;
    }

    const targetUrl = (customUrl ?? this.getEffectiveEmergencyAppsScriptUrl()).trim();
    const targetSpreadsheetId = extractSpreadsheetId(
      customSpreadsheetId ?? this.getEmergencySpreadsheetId()
    );

    if (targetUrl && targetUrl.startsWith('https://script.google.com/')) {
      const runAppsScriptSync = async () => {
        try {
          const separator = targetUrl.includes('?') ? '&' : '?';
          const idParam = targetSpreadsheetId
            ? `&spreadsheetId=${encodeURIComponent(targetSpreadsheetId)}`
            : '';
          const res = await fetchWithTimeout(
            `${targetUrl}${separator}action=getEmergencySheets${idParam}`,
            {
              method: 'GET',
              redirect: 'follow',
            }
          );

          if (!res.ok) {
            throw new Error(`El servidor respondió HTTP ${res.status}`);
          }

          const data = await res.json();
          if (!data.success) {
            throw new Error(data.message || 'No se pudo leer el archivo Plan Emergencias.');
          }

          if (!Array.isArray(data.sheets)) {
            return {
              success: false,
              sheets: [],
              needsConfig: true,
              message:
                'El Apps Script conectado en VITE_APPS_SCRIPT_URL es de una versión anterior (solo lee Entrega Epp´s MG). Actualiza el script en Apps Script con "Nueva versión" para habilitar Plan Emergencias usando esa misma variable.',
            };
          }

          const rawSheets: EmergencySheetData[] = data.sheets;
          if (rawSheets.length > 0 && typeof rawSheets[0] === 'string') {
            throw new Error(
              'El Apps Script conectado devolvió solo nombres de hojas. Actualiza el script con la versión más reciente.'
            );
          }

          const sheets = rawSheets.filter(
            (s) => s && !storageService.isExcludedEmergencySheet(s.sheetName)
          );

          storageService.batchUpdate(() => {
            storageService.setEmergencySheets(rawSheets);
            if (data.responsablesSST) {
              this.processResponsablesSSTPayload(data.responsablesSST);
            }
          });

          if (
            !data.responsablesSST &&
            !rawSheets.some((s) => s && storageService.isResponsablesSSTSheetName(s.sheetName)) &&
            cachedAccessToken
          ) {
            await this.fetchResponsablesSSTViaOAuth(
              data.spreadsheetId ? String(data.spreadsheetId) : undefined
            ).catch(() => null);
          }

          if (data.spreadsheetId) {
            localStorage.setItem(EMERGENCY_SPREADSHEET_ID_KEY, String(data.spreadsheetId));
          }
          if (data.spreadsheetName) {
            localStorage.setItem(EMERGENCY_SPREADSHEET_NAME_KEY, String(data.spreadsheetName));
          }
          localStorage.setItem(EMERGENCY_LAST_SYNC_KEY, new Date().toISOString());
          lastEmergencySyncSuccessAt = Date.now();

          return {
            success: true,
            spreadsheetId: data.spreadsheetId,
            spreadsheetName: data.spreadsheetName || 'Plan Emergencias',
            sheets,
            message: `Sincronizadas ${sheets.length} hojas de "${data.spreadsheetName || 'Plan Emergencias'}".`,
          };
        } catch (err: any) {
          return {
            success: false,
            sheets: [],
            message:
              err?.name === 'AbortError'
                ? 'La sincronización de Plan Emergencias superó el tiempo de espera.'
                : `Error al sincronizar Plan Emergencias: ${err?.message || 'Error de red'}`,
          };
        } finally {
          if (isDefaultTarget) {
            inFlightEmergencySync = null;
          }
        }
      };

      const promise = runAppsScriptSync();
      if (isDefaultTarget) {
        inFlightEmergencySync = promise;
      }
      return promise;
    }

    // OAuth fallback when user is signed in with Google
    if (cachedAccessToken) {
      try {
        const file = await this.findEmergencyFileOAuth();
        if (!file) {
          return {
            success: false,
            sheets: [],
            message: 'No se encontró el archivo "Inspección Emergencias" en Google Drive.',
          };
        }

        const metaRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${file.id}?fields=properties.title,sheets.properties.title`,
          { headers: { Authorization: `Bearer ${cachedAccessToken}` } }
        );
        if (!metaRes.ok) throw new Error(`HTTP ${metaRes.status}`);
        const meta = await metaRes.json();
        const allTitles: string[] = (meta.sheets || []).map((s: any) => s.properties.title);
        const sheetTitles: string[] = allTitles.filter(
          (title: string) => !storageService.isExcludedEmergencySheet(title)
        );
        const responsablesTitle = allTitles.find((title: string) =>
          storageService.isResponsablesSSTSheetName(title)
        );

        const parseOAuthSheet = (title: string, allRows: any[][]): EmergencySheetData | null => {
          if (allRows.length === 0) return null;
          const headers = allRows[0].map((h) => String(h || '').trim()).filter(Boolean);
          if (headers.length === 0) return null;

          const suggestionsMap: Record<string, Set<string>> = {};
          headers.forEach((h) => { suggestionsMap[h] = new Set(); });
          const parsedRows: EmergencySheetRow[] = [];

          for (let r = 1; r < allRows.length; r++) {
            const raw = allRows[r] || [];
            const valuesObj: Record<string, string> = {};
            let hasAny = false;
            headers.forEach((h, cIdx) => {
              const v = raw[cIdx] !== undefined && raw[cIdx] !== null ? String(raw[cIdx]).trim() : '';
              if (v) hasAny = true;
              valuesObj[h] = v;
              if (v && !v.startsWith('data:image') && v.length <= 60) {
                suggestionsMap[h].add(v);
              }
            });
            if (!hasAny) continue;
            parsedRows.push({
              rowNumber: r + 1,
              rowId: String(valuesObj[headers[0]] || `ROW-${r + 1}`),
              values: valuesObj,
            });
          }

          const suggestions: Record<string, string[]> = {};
          headers.forEach((h) => {
            const arr = Array.from(suggestionsMap[h]);
            if (arr.length > 0 && arr.length <= 40) suggestions[h] = arr.sort();
          });

          return {
            sheetName: title,
            headers,
            rows: parsedRows.reverse(),
            suggestions,
          };
        };

        const sheets: EmergencySheetData[] = [];

        for (const title of sheetTitles) {
          const valRes = await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${file.id}/values/${encodeURIComponent(title)}`,
            { headers: { Authorization: `Bearer ${cachedAccessToken}` } }
          );
          if (!valRes.ok) continue;
          const valData = await valRes.json();
          const parsedSheet = parseOAuthSheet(title, valData.values || []);
          if (parsedSheet) sheets.push(parsedSheet);
        }

        if (responsablesTitle) {
          const respRes = await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${file.id}/values/${encodeURIComponent(responsablesTitle)}`,
            { headers: { Authorization: `Bearer ${cachedAccessToken}` } }
          );
          if (respRes.ok) {
            const respData = await respRes.json();
            const parsedRespSheet = parseOAuthSheet(responsablesTitle, respData.values || []);
            if (parsedRespSheet) {
              storageService.setEmergencyResponsables(
                storageService.parseResponsablesSSTFromSheet(parsedRespSheet)
              );
            }
          }
        }

        storageService.setEmergencySheets(sheets);
        localStorage.setItem(EMERGENCY_SPREADSHEET_ID_KEY, file.id);
        localStorage.setItem(EMERGENCY_SPREADSHEET_NAME_KEY, meta.properties?.title || file.name);
        localStorage.setItem(EMERGENCY_LAST_SYNC_KEY, new Date().toISOString());

        return {
          success: true,
          spreadsheetId: file.id,
          spreadsheetName: meta.properties?.title || file.name,
          sheets,
          message: `Sincronizadas ${sheets.length} hojas de "${meta.properties?.title || file.name}".`,
        };
      } catch (err: any) {
        return {
          success: false,
          sheets: [],
          message: `Error al sincronizar Inspección Emergencias con Drive: ${err?.message || 'Error de red'}`,
        };
      }
    }

    return {
      success: false,
      sheets: [],
      needsConfig: true,
      message: 'Configura la conexión Drive para sincronizar automáticamente los formularios.',
    };
  },

  processResponsablesSSTPayload(payload: any): void {
    if (!payload) return;
    if (Array.isArray(payload)) {
      const normalized = payload
        .map((item: any) => ({
          nombre: String(item?.nombre || item?.responsable || item?.Nombre || '').trim(),
          sedeId: storageService.resolveEmergencySedeCode(
            String(item?.sedeId || item?.sede || item?.Sede || '')
          ),
          sedeRaw: String(item?.sedeRaw || item?.sede || item?.Sede || '').trim() || undefined,
          cedula: item?.cedula ? String(item.cedula).trim() : undefined,
          cargo: item?.cargo ? String(item.cargo).trim() : undefined,
        }))
        .filter((x) => x.nombre);
      storageService.setEmergencyResponsables(normalized);
      return;
    }
    if (payload.headers && payload.rows) {
      storageService.setEmergencyResponsables(
        storageService.parseResponsablesSSTFromSheet(payload as EmergencySheetData)
      );
    }
  },

  async fetchResponsablesSSTViaOAuth(explicitFileId?: string): Promise<void> {
    if (!cachedAccessToken) return;
    const fileId = explicitFileId || (await this.findEmergencyFileOAuth())?.id;
    if (!fileId) return;

    const metaRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${fileId}?fields=sheets.properties.title`,
      { headers: { Authorization: `Bearer ${cachedAccessToken}` } }
    );
    if (!metaRes.ok) return;
    const meta = await metaRes.json();
    const titles: string[] = (meta.sheets || []).map((s: any) => s.properties.title);
    const respTitle = titles.find((t) => storageService.isResponsablesSSTSheetName(t));
    if (!respTitle) return;

    const valRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${fileId}/values/${encodeURIComponent(respTitle)}`,
      { headers: { Authorization: `Bearer ${cachedAccessToken}` } }
    );
    if (!valRes.ok) return;
    const valData = await valRes.json();
    const allRows: any[][] = valData.values || [];
    if (allRows.length < 2) return;
    const headers = allRows[0].map((h) => String(h || '').trim()).filter(Boolean);
    const rows: EmergencySheetRow[] = [];
    for (let r = 1; r < allRows.length; r++) {
      const raw = allRows[r] || [];
      const valuesObj: Record<string, string> = {};
      let hasAny = false;
      headers.forEach((h, cIdx) => {
        const v = raw[cIdx] !== undefined && raw[cIdx] !== null ? String(raw[cIdx]).trim() : '';
        if (v) hasAny = true;
        valuesObj[h] = v;
      });
      if (hasAny) {
        rows.push({
          rowNumber: r + 1,
          rowId: String(valuesObj[headers[0]] || `ROW-${r + 1}`),
          values: valuesObj,
        });
      }
    }
    storageService.setEmergencyResponsables(
      storageService.parseResponsablesSSTFromSheet({
        sheetName: respTitle,
        headers,
        rows,
      })
    );
  },

  async saveEmergencyRowToDrive(
    sheetName: string,
    row: EmergencySheetRow
  ): Promise<{
    success: boolean;
    row?: number;
    rowId?: string;
    sheetName?: string;
    message: string;
    needsConfig?: boolean;
  }> {
    const targetUrl = this.getEffectiveEmergencyAppsScriptUrl();
    if (targetUrl && targetUrl.startsWith('https://script.google.com/')) {
      try {
        const spreadsheetId = this.getEmergencySpreadsheetId();
        const res = await fetchWithTimeout(
          targetUrl,
          {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            redirect: 'follow',
            body: JSON.stringify({
              action: 'appendEmergencyRow',
              spreadsheetId,
              sheetName,
              rowId: row.rowId,
              rowNumber: row.rowNumber,
              values: row.values,
            }),
          },
          35000
        );

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data = await res.json();
        if (!data.success) {
          throw new Error(data.message || 'No se pudo guardar la fila en Google Sheets.');
        }

        return {
          success: true,
          row: data.row,
          rowId: data.rowId || row.rowId,
          sheetName: data.sheetName || sheetName,
          message: data.message || `Registro guardado en la hoja "${sheetName}" de Drive.`,
        };
      } catch (err: any) {
        return {
          success: false,
          message: `Guardado localmente. Error al enviar a Drive: ${err?.message || 'Verifica el script'}`,
        };
      }
    }

    // OAuth fallback
    if (cachedAccessToken) {
      try {
        const file = await this.findEmergencyFileOAuth();
        if (!file) throw new Error('Archivo Inspección Emergencias no encontrado en Drive.');
        const sheet = storageService.getEmergencySheets().find((s) => s.sheetName === sheetName);
        const headers = sheet?.headers || Object.keys(row.values);
        const rowValues = headers.map((h) => row.values[h] ?? '');

        if (row.rowNumber && row.rowNumber >= 2) {
          const updateUrl = `https://sheets.googleapis.com/v4/spreadsheets/${file.id}/values/${encodeURIComponent(sheetName)}!A${row.rowNumber}?valueInputOption=USER_ENTERED`;
          const uRes = await fetch(updateUrl, {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${cachedAccessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ values: [rowValues] }),
          });
          if (!uRes.ok) throw new Error(`HTTP ${uRes.status}`);
        } else {
          const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${file.id}/values/${encodeURIComponent(sheetName)}!A1:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;
          const aRes = await fetch(appendUrl, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${cachedAccessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ values: [rowValues] }),
          });
          if (!aRes.ok) throw new Error(`HTTP ${aRes.status}`);
        }

        return {
          success: true,
          rowId: row.rowId,
          sheetName,
          message: `Registro guardado en la hoja "${sheetName}" de Drive.`,
        };
      } catch (err: any) {
        return {
          success: false,
          message: `Guardado localmente. Error en Drive: ${err?.message || 'Error de permisos'}`,
        };
      }
    }

    return {
      success: false,
      needsConfig: true,
      message: 'Guardado localmente. Configura la conexión Drive para sincronizar automáticamente.',
    };
  },

  async deleteEmergencyRowFromDrive(
    sheetName: string,
    rowId: string,
    rowNumber?: number
  ): Promise<{ success: boolean; message: string }> {
    const targetUrl = this.getEffectiveEmergencyAppsScriptUrl();
    if (!targetUrl || !targetUrl.startsWith('https://script.google.com/')) {
      return {
        success: false,
        message: 'Eliminado localmente (sin conexión Drive configurada).',
      };
    }

    try {
      const spreadsheetId = this.getEmergencySpreadsheetId();
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        redirect: 'follow',
        body: JSON.stringify({
          action: 'deleteEmergencyRow',
          spreadsheetId,
          sheetName,
          rowId,
          rowNumber,
        }),
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();
      if (!data.success) {
        throw new Error(data.message || 'No se pudo eliminar en Google Sheets.');
      }

      return {
        success: true,
        message: data.message || `Registro eliminado de la hoja "${sheetName}" en Drive.`,
      };
    } catch (err: any) {
      return {
        success: false,
        message: `Eliminado localmente. Error al eliminar en Drive: ${err?.message || 'Verifica el script'}`,
      };
    }
  },

  // ============================================================================
  // TODOS LOS FORMULARIOS SST (Registros_SST en App_SST MG / Drive)
  // ============================================================================

  async syncSSTRecordsFromDrive(options?: { force?: boolean }): Promise<{
    success: boolean;
    records: SSTRecord[];
    message: string;
    needsConfig?: boolean;
  }> {
    if (!options?.force && Date.now() - lastSstSyncSuccessAt < AUTO_SYNC_TTL_MS) {
      return {
        success: true,
        records: storageService.getRecords(),
        message: 'Registros SST actualizados.',
      };
    }

    if (inFlightSstSync) {
      return inFlightSstSync;
    }

    const targetUrl = this.getAppsScriptUrl();

    if (targetUrl && targetUrl.startsWith('https://script.google.com/')) {
      const runSstSync = async () => {
        try {
          const separator = targetUrl.includes('?') ? '&' : '?';
          const res = await fetchWithTimeout(`${targetUrl}${separator}action=getSSTRecords`, {
            method: 'GET',
            redirect: 'follow',
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          if (!data.success) {
            throw new Error(data.message || 'No se pudieron obtener los registros SST de Drive.');
          }
          const remoteRecords: SSTRecord[] = Array.isArray(data.records) ? data.records : [];
          if (remoteRecords.length > 0) {
            storageService.syncSSTRecordsFromRemote(remoteRecords);
          }
          lastSstSyncSuccessAt = Date.now();
          return {
            success: true,
            records: remoteRecords,
            message: `Sincronizados ${remoteRecords.length} registros SST desde "${data.spreadsheetName || 'App_SST MG'}".`,
          };
        } catch (err: any) {
          return {
            success: false,
            records: [],
            message: `Error al sincronizar formularios SST: ${err?.message || 'Error de red'}`,
          };
        } finally {
          inFlightSstSync = null;
        }
      };

      inFlightSstSync = runSstSync();
      return inFlightSstSync;
    }

    if (cachedAccessToken) {
      try {
        const appFile = await this.findAppSSTFile(TARGET_DRIVE_FOLDER.id);
        if (!appFile || appFile.mimeType !== 'application/vnd.google-apps.spreadsheet') {
          return {
            success: false,
            records: [],
            message: 'No se encontró el Google Sheet "App_SST MG" en Drive.',
          };
        }

        const valRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${appFile.id}/values/${encodeURIComponent('Registros_SST')}!A2:W2000`,
          { headers: { Authorization: `Bearer ${cachedAccessToken}` } }
        );
        if (!valRes.ok) {
          return {
            success: true,
            records: [],
            message: 'Hoja Registros_SST aún sin registros en Drive.',
          };
        }
        const valData = await valRes.json();
        const rows: any[][] = valData.values || [];
        const remoteRecords: SSTRecord[] = rows
          .filter((r) => r && (r[0] || r[2]))
          .map((r, idx) => {
            let evidencias: any[] = [];
            try {
              if (r[19]) evidencias = JSON.parse(String(r[19]));
            } catch {
              evidencias = [];
            }
            return {
              id: String(r[0] || `rec-drive-${idx + 2}`),
              numeroRegistro: String(r[1] || `SST-${idx + 2}`),
              menuId: String(r[2] || ''),
              subMenuId: String(r[3] || ''),
              moduloNombre: String(r[4] || ''),
              subModuloNombre: String(r[5] || ''),
              fecha: String(r[6] || ''),
              sedeId: String(r[7] || 'MG-MG'),
              area: String(r[8] || ''),
              supervisor: r[9] ? String(r[9]) : undefined,
              cedulaTrabajador: r[10] ? String(r[10]) : undefined,
              nombreTrabajador: r[11] ? String(r[11]) : undefined,
              puestoTrabajador: r[12] ? String(r[12]) : undefined,
              responsableRegistro: String(r[13] || 'Responsable SST'),
              responsableEmail: String(r[14] || 'sst@mgconsultores.com'),
              estado: (String(r[15] || 'EN_PROCESO') as SSTRecordStatus),
              observaciones: String(r[16] || ''),
              hallazgos: r[17] ? String(r[17]) : undefined,
              accionesPropuestas: r[18] ? String(r[18]) : undefined,
              evidencias: Array.isArray(evidencias) ? evidencias : [],
              createdAt: String(r[20] || new Date().toISOString()),
              updatedAt: String(r[21] || new Date().toISOString()),
              createdBy: String(r[22] || 'Google Drive'),
            };
          })
          .reverse();

        if (remoteRecords.length > 0) {
          storageService.syncSSTRecordsFromRemote(remoteRecords);
        }
        return {
          success: true,
          records: remoteRecords,
          message: `Sincronizados ${remoteRecords.length} registros SST desde Google Drive.`,
        };
      } catch (err: any) {
        return {
          success: false,
          records: [],
          message: `Error al leer registros SST de Drive: ${err?.message || 'Error de red'}`,
        };
      }
    }

    return {
      success: false,
      records: [],
      needsConfig: true,
      message: 'Sin conexión Drive configurada.',
    };
  },

  async saveSSTRecordToDrive(record: SSTRecord): Promise<{
    success: boolean;
    message: string;
    needsConfig?: boolean;
  }> {
    const targetUrl = this.getAppsScriptUrl();

    if (targetUrl && targetUrl.startsWith('https://script.google.com/')) {
      try {
        const res = await fetchWithTimeout(
          targetUrl,
          {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            redirect: 'follow',
            body: JSON.stringify({
              action: 'appendSSTRecord',
              record,
            }),
          },
          35000
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!data.success) {
          throw new Error(data.message || 'No se pudo guardar el registro SST en Drive.');
        }
        return {
          success: true,
          message: data.message || `Registro guardado automáticamente en Google Drive (${record.subModuloNombre}).`,
        };
      } catch (err: any) {
        return {
          success: false,
          message: `Guardado localmente. Error al sincronizar con Drive: ${err?.message || 'Verifica el script'}`,
        };
      }
    }

    if (cachedAccessToken) {
      try {
        const appFile = await this.findAppSSTFile(TARGET_DRIVE_FOLDER.id);
        if (!appFile || appFile.mimeType !== 'application/vnd.google-apps.spreadsheet') {
          throw new Error('Archivo App_SST MG no encontrado en Drive.');
        }

        const rowValues = [
          record.id,
          record.numeroRegistro,
          record.menuId,
          record.subMenuId,
          record.moduloNombre,
          record.subModuloNombre,
          record.fecha,
          record.sedeId,
          record.area,
          record.supervisor || '',
          record.cedulaTrabajador || '',
          record.nombreTrabajador || '',
          record.puestoTrabajador || '',
          record.responsableRegistro,
          record.responsableEmail,
          record.estado,
          record.observaciones,
          record.hallazgos || '',
          record.accionesPropuestas || '',
          record.evidencias && record.evidencias.length > 0 ? JSON.stringify(record.evidencias) : '',
          record.createdAt,
          record.updatedAt,
          record.createdBy,
        ];

        const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${appFile.id}/values/${encodeURIComponent('Registros_SST')}!A:W:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;
        const aRes = await fetch(appendUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cachedAccessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ values: [rowValues] }),
        });
        if (!aRes.ok) throw new Error(`HTTP ${aRes.status}`);

        return {
          success: true,
          message: `Registro guardado automáticamente en Google Drive (${record.subModuloNombre}).`,
        };
      } catch (err: any) {
        return {
          success: false,
          message: `Guardado localmente. Error al escribir en Drive: ${err?.message || 'Error de permisos'}`,
        };
      }
    }

    return {
      success: false,
      needsConfig: true,
      message: 'Guardado localmente. Configura la conexión Drive para sincronizar automáticamente.',
    };
  },

  async deleteSSTRecordFromDrive(
    record: Pick<SSTRecord, 'id' | 'numeroRegistro'>
  ): Promise<{ success: boolean; message: string }> {
    const targetUrl = this.getAppsScriptUrl();
    if (!targetUrl || !targetUrl.startsWith('https://script.google.com/')) {
      return {
        success: false,
        message: 'Eliminado localmente (sin conexión Drive configurada).',
      };
    }

    try {
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        redirect: 'follow',
        body: JSON.stringify({
          action: 'deleteSSTRecord',
          id: record.id,
          numeroRegistro: record.numeroRegistro,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.message || 'No se pudo eliminar de Drive.');
      }
      return {
        success: true,
        message: data.message || 'Registro eliminado de Google Drive.',
      };
    } catch (err: any) {
      return {
        success: false,
        message: `Eliminado localmente. Error al eliminar en Drive: ${err?.message || 'Verifica el script'}`,
      };
    }
  },

  // ============================================================================
  // PERSONAL - CONDICIONES INSEGURAS ("Otras inspecciones" / "Condiciones Inseguras")
  // ============================================================================

  getOtrasInspeccionesSpreadsheetId(): string {
    const stored = cleanEnvValue(localStorage.getItem(OTRAS_INSPECCIONES_SPREADSHEET_ID_KEY));
    const envId = cleanEnvValue((import.meta as any).env?.VITE_OTRAS_INSPECCIONES_SPREADSHEET_ID);
    return extractSpreadsheetId(stored || envId || '');
  },

  setOtrasInspeccionesSpreadsheetId(inputOrId: string): void {
    const cleanId = extractSpreadsheetId(inputOrId);
    if (cleanId) {
      localStorage.setItem(OTRAS_INSPECCIONES_SPREADSHEET_ID_KEY, cleanId);
    } else {
      localStorage.removeItem(OTRAS_INSPECCIONES_SPREADSHEET_ID_KEY);
    }
  },

  getOtrasInspeccionesSpreadsheetName(): string {
    return (
      localStorage.getItem(OTRAS_INSPECCIONES_SPREADSHEET_NAME_KEY) ||
      'Otras Inspecciones'
    );
  },

  getEffectiveCondicionesAppsScriptUrl(): string {
    // Prioriza el Script Unificado principal (Entrega Epp´s MG) para evitar caer en el script exclusivo de Emergencias
    return this.getAppsScriptUrl() || this.getEmergencyAppsScriptUrl();
  },

  getCondicionesInsegurasLastSyncTime(): string | null {
    return localStorage.getItem(CONDICIONES_INSEGURAS_LAST_SYNC_KEY);
  },

  isCondicionesDriveConfigured(): boolean {
    return (
      Boolean(this.getEffectiveCondicionesAppsScriptUrl()?.startsWith('https://script.google.com/')) ||
      this.isAuthenticated()
    );
  },

  async findOtrasInspeccionesFileOAuth(): Promise<DriveFileInfo | null> {
    if (!cachedAccessToken) return null;
    const savedId = this.getOtrasInspeccionesSpreadsheetId();
    if (savedId) {
      return {
        id: savedId,
        name: this.getOtrasInspeccionesSpreadsheetName(),
        mimeType: 'application/vnd.google-apps.spreadsheet',
      };
    }

    const folderFiles = await this.listFilesInFolder(TARGET_DRIVE_FOLDER.id).catch(() => []);
    const matchInFolder = folderFiles.find((f) => {
      const n = normalizeTextKey(f.name);
      return (
        f.mimeType === 'application/vnd.google-apps.spreadsheet' &&
        (n.includes('otras inspecciones') || (n.includes('otras') && n.includes('inspeccion')))
      );
    });
    if (matchInFolder) return matchInFolder;

    const query = encodeURIComponent(
      `name contains 'Otras' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`
    );
    const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,mimeType)&pageSize=15`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${cachedAccessToken}` } });
    if (res.ok) {
      const data = await res.json();
      const files: DriveFileInfo[] = data.files || [];
      const exact = files.find((f) => normalizeTextKey(f.name).includes('otras inspecciones'));
      if (exact) return exact;
      const partial = files.find((f) => normalizeTextKey(f.name).includes('inspeccion'));
      if (partial) return partial;
    }

    return null;
  },

  parseCondicionesSheetRows(allRows: any[][]): CondicionInseguraRecord[] {
    if (!Array.isArray(allRows) || allRows.length < 2) return [];
    const headers = allRows[0].map((h) => String(h || '').trim());
    const findIdx = (candidates: string[]): number => {
      const normCandidates = candidates.map(normalizeTextKey);
      return headers.findIndex((h) => normCandidates.includes(normalizeTextKey(h)));
    };

    const idxId = findIdx(['Id_Reporte', 'Id Reporte', 'ID']);
    const idxFecha = findIdx(['Fecha']);
    const idxAnio = findIdx(['Año', 'Anio', 'Ano']);
    const idxMes = findIdx(['Mes']);
    const idxSemana = findIdx(['Semana']);
    const idxHora = findIdx(['Hora']);
    const idxCargo = findIdx(['Cargo']);
    const idxSede = findIdx(['Sede']);
    const idxArea = findIdx(['Área', 'Area']);
    const idxNombre = findIdx(['Nombre']);
    const idxObservoEn = findIdx(['¿Lo observo en?', 'Lo observo en?', 'Lo observo en', 'Observado en']);
    const idxDescripcion = findIdx(['Descripción', 'Descripcion']);
    const idxLugar = findIdx(['Lugar']);
    const idxFoto = findIdx(['Foto', 'Fotografía', 'Fotografia']);
    const idxFirma = findIdx(['Firma']);
    const idxEstado = findIdx(['Estado']);
    const idxFechaCierre = findIdx(['Fecha cierre', 'Fecha de cierre', 'Fecha_Cierre']);
    const idxFotoCierre = findIdx(['Foto Cierre', 'Foto cierre', 'Foto_Cierre', 'Fotografía Cierre', 'Fotografia Cierre']);
    const idxNotificado = findIdx(['Notificado', 'Notificada']);

    const parsed: CondicionInseguraRecord[] = [];
    for (let r = 1; r < allRows.length; r++) {
      const raw = allRows[r] || [];
      const hasAny = raw.some((cell) => String(cell ?? '').trim() !== '');
      if (!hasAny) continue;

      const getVal = (idx: number) => (idx >= 0 ? String(raw[idx] ?? '').trim() : '');
      const fechaIso = normalizeSheetDateToIso(getVal(idxFecha));
      const anioRaw = parseInt(getVal(idxAnio), 10);
      const semanaRaw = parseInt(getVal(idxSemana), 10);
      const idReporte = getVal(idxId) || `CI-ROW-${r + 1}`;
      const nowIso = new Date().toISOString();

      parsed.push({
        idReporte,
        fecha: fechaIso,
        anio: !Number.isNaN(anioRaw) ? anioRaw : getYearFromIso(fechaIso),
        mes: getVal(idxMes) || getMonthNameEs(fechaIso),
        semana: !Number.isNaN(semanaRaw) ? semanaRaw : getIsoWeekNumber(fechaIso),
        hora: getVal(idxHora),
        cargo: getVal(idxCargo),
        sede: formatSedeShort(getVal(idxSede)),
        area: getVal(idxArea),
        nombre: getVal(idxNombre),
        loObservoEn: getVal(idxObservoEn),
        descripcion: getVal(idxDescripcion),
        lugar: getVal(idxLugar),
        foto: getVal(idxFoto),
        firma: getVal(idxFirma),
        estado: getVal(idxEstado) || 'Abierto',
        fechaCierre: normalizeSheetDateToIso(getVal(idxFechaCierre)),
        fotoCierre: getVal(idxFotoCierre),
        notificado: getVal(idxNotificado) || 'No',
        rowNumber: r + 1,
        syncedToDrive: true,
        createdAt: nowIso,
        updatedAt: nowIso,
        createdBy: 'Google Drive',
      });
    }
    return parsed.reverse();
  },

  async syncCondicionesInsegurasFromDrive(options?: { force?: boolean }): Promise<{
    success: boolean;
    spreadsheetId?: string;
    spreadsheetName?: string;
    records: CondicionInseguraRecord[];
    message: string;
    needsConfig?: boolean;
  }> {
    if (
      !options?.force &&
      Date.now() - lastCondicionesSyncSuccessAt < AUTO_SYNC_TTL_MS
    ) {
      return {
        success: true,
        spreadsheetId: this.getOtrasInspeccionesSpreadsheetId(),
        spreadsheetName: this.getOtrasInspeccionesSpreadsheetName(),
        records: storageService.getCondicionesInseguras(),
        message: 'Condiciones Inseguras actualizadas.',
      };
    }

    if (inFlightCondicionesSync) {
      return inFlightCondicionesSync;
    }

    const runSync = async () => {
      try {
        const targetUrl = this.getEffectiveCondicionesAppsScriptUrl();
        const savedId = this.getOtrasInspeccionesSpreadsheetId();

        // 1. Intentar vía Apps Script Web App si está configurada
        if (targetUrl && targetUrl.startsWith('https://script.google.com/')) {
          try {
            const separator = targetUrl.includes('?') ? '&' : '?';
            const idParam = savedId ? `&spreadsheetId=${encodeURIComponent(savedId)}` : '';
            const res = await fetchWithTimeout(
              `${targetUrl}${separator}action=getCondicionesInseguras${idParam}`,
              { method: 'GET', redirect: 'follow' }
            );
            if (res.ok) {
              const data = await res.json();
              if (data.success && Array.isArray(data.records)) {
                const records: CondicionInseguraRecord[] = data.records.map((item: any) => {
                  const fechaIso = normalizeSheetDateToIso(String(item?.fecha || item?.Fecha || ''));
                  return {
                    idReporte: String(item?.idReporte || item?.Id_Reporte || '').trim(),
                    fecha: fechaIso,
                    anio: Number(item?.anio || item?.Año) || getYearFromIso(fechaIso),
                    mes: String(item?.mes || item?.Mes || getMonthNameEs(fechaIso)).trim(),
                    semana: Number(item?.semana || item?.Semana) || getIsoWeekNumber(fechaIso),
                    hora: String(item?.hora || item?.Hora || '').trim(),
                    cargo: String(item?.cargo || item?.Cargo || '').trim(),
                    sede: formatSedeShort(String(item?.sede || item?.Sede || '')),
                    area: String(item?.area || item?.Área || item?.Area || '').trim(),
                    nombre: String(item?.nombre || item?.Nombre || '').trim(),
                    loObservoEn: String(item?.loObservoEn || item?.['¿Lo observo en?'] || '').trim(),
                    descripcion: String(item?.descripcion || item?.Descripción || '').trim(),
                    lugar: String(item?.lugar || item?.Lugar || '').trim(),
                    foto: String(item?.foto || item?.Foto || '').trim(),
                    firma: String(item?.firma || item?.Firma || '').trim(),
                    estado: String(item?.estado || item?.Estado || 'Abierto').trim(),
                    fechaCierre: normalizeSheetDateToIso(
                      String(item?.fechaCierre || item?.['Fecha cierre'] || '')
                    ),
                    fotoCierre: String(item?.fotoCierre || item?.['Foto Cierre'] || '').trim(),
                    notificado: String(item?.notificado || item?.Notificado || 'No').trim(),
                    rowNumber: item?.rowNumber ? Number(item.rowNumber) : undefined,
                    syncedToDrive: true,
                    createdAt: item?.createdAt || new Date().toISOString(),
                    updatedAt: item?.updatedAt || new Date().toISOString(),
                    createdBy: 'Google Drive',
                  };
                });
                const merged = storageService.replaceCondicionesInsegurasFromRemote(records);
                if (data.spreadsheetId) {
                  localStorage.setItem(OTRAS_INSPECCIONES_SPREADSHEET_ID_KEY, String(data.spreadsheetId));
                }
                if (data.spreadsheetName) {
                  localStorage.setItem(
                    OTRAS_INSPECCIONES_SPREADSHEET_NAME_KEY,
                    String(data.spreadsheetName)
                  );
                }
                localStorage.setItem(CONDICIONES_INSEGURAS_LAST_SYNC_KEY, new Date().toISOString());
                lastCondicionesSyncSuccessAt = Date.now();
                return {
                  success: true,
                  spreadsheetId: data.spreadsheetId,
                  spreadsheetName: data.spreadsheetName || 'Otras inspecciones',
                  records: merged,
                  message: `Sincronizados ${records.length} reportes desde "${data.spreadsheetName || 'Otras inspecciones'}" (Condiciones Inseguras).`,
                };
              }
            }
          } catch {
            // Si el Apps Script aún no tiene la acción, intentar fallback OAuth
          }
        }

        // 2. Fallback OAuth Drive v3 + Sheets v4
        if (cachedAccessToken) {
          const file = await this.findOtrasInspeccionesFileOAuth();
          if (!file) {
            return {
              success: false,
              records: storageService.getCondicionesInseguras(),
              message: 'No se encontró el archivo "Otras inspecciones" en Google Drive.',
            };
          }

          const metaRes = await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${file.id}?fields=properties.title,sheets.properties.title`,
            { headers: { Authorization: `Bearer ${cachedAccessToken}` } }
          );
          if (!metaRes.ok) throw new Error(`HTTP ${metaRes.status}`);
          const meta = await metaRes.json();
          const titles: string[] = (meta.sheets || []).map((s: any) => s.properties.title);
          const sheetTitle =
            titles.find((t) => normalizeTextKey(t) === normalizeTextKey(CONDICIONES_INSEGURAS_SHEET_NAME)) ||
            titles.find((t) => normalizeTextKey(t).includes('condiciones inseguras')) ||
            titles.find((t) => normalizeTextKey(t).includes('condicion') && normalizeTextKey(t).includes('insegura'));

          if (!sheetTitle) {
            return {
              success: false,
              records: storageService.getCondicionesInseguras(),
              message: `El archivo "${file.name}" no contiene la hoja "Condiciones Inseguras".`,
            };
          }

          const valRes = await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${file.id}/values/${encodeURIComponent(sheetTitle)}`,
            { headers: { Authorization: `Bearer ${cachedAccessToken}` } }
          );
          if (!valRes.ok) throw new Error(`HTTP ${valRes.status}`);
          const valData = await valRes.json();
          const records = this.parseCondicionesSheetRows(valData.values || []);
          const merged = storageService.replaceCondicionesInsegurasFromRemote(records);

          localStorage.setItem(OTRAS_INSPECCIONES_SPREADSHEET_ID_KEY, file.id);
          localStorage.setItem(
            OTRAS_INSPECCIONES_SPREADSHEET_NAME_KEY,
            meta.properties?.title || file.name
          );
          localStorage.setItem(CONDICIONES_INSEGURAS_LAST_SYNC_KEY, new Date().toISOString());
          lastCondicionesSyncSuccessAt = Date.now();

          return {
            success: true,
            spreadsheetId: file.id,
            spreadsheetName: meta.properties?.title || file.name,
            records: merged,
            message: `Sincronizados ${records.length} reportes desde "${meta.properties?.title || file.name}" (${sheetTitle}).`,
          };
        }

        return {
          success: false,
          records: storageService.getCondicionesInseguras(),
          needsConfig: true,
          message:
            'Guardado localmente. Actualiza el script de Apps Script o inicia sesión con Google para conectar automáticamente con "Otras inspecciones".',
        };
      } catch (err: any) {
        return {
          success: false,
          records: storageService.getCondicionesInseguras(),
          message: `Error al sincronizar Condiciones Inseguras: ${err?.message || 'Error de red'}`,
        };
      } finally {
        inFlightCondicionesSync = null;
      }
    };

    inFlightCondicionesSync = runSync();
    return inFlightCondicionesSync;
  },

  async saveCondicionInseguraToDrive(
    record: CondicionInseguraRecord
  ): Promise<{
    success: boolean;
    rowNumber?: number;
    message: string;
    needsConfig?: boolean;
  }> {
    const targetUrl = this.getEffectiveCondicionesAppsScriptUrl();
    const rowValuesObj = condicionToSheetRowValues(record);

    // 1. Vía Apps Script Web App
    if (targetUrl && targetUrl.startsWith('https://script.google.com/')) {
      try {
        const res = await fetchWithTimeout(
          targetUrl,
          {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            redirect: 'follow',
            body: JSON.stringify({
              action: 'appendCondicionInsegura',
              spreadsheetId: this.getOtrasInspeccionesSpreadsheetId(),
              sheetName: CONDICIONES_INSEGURAS_SHEET_NAME,
              idReporte: record.idReporte,
              rowNumber: record.rowNumber,
              values: rowValuesObj,
            }),
          },
          35000
        );
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.sheetName) {
            return {
              success: true,
              rowNumber: data.row ? Number(data.row) : record.rowNumber,
              message: data.message || 'Reporte guardado en "Otras inspecciones" → Condiciones Inseguras.',
            };
          }
          if (data.success === false && !cachedAccessToken) {
            throw new Error(data.message || 'No se pudo guardar en Google Sheets.');
          }
        }
      } catch (err: any) {
        if (!cachedAccessToken) {
          return {
            success: false,
            message: `Guardado localmente. Pendiente sincronizar con Drive (${err?.message || 'actualiza el script'}).`,
          };
        }
      }
    }

    // 2. Fallback OAuth Sheets v4
    if (cachedAccessToken) {
      try {
        const file = await this.findOtrasInspeccionesFileOAuth();
        if (!file) {
          return {
            success: false,
            message: 'Guardado localmente. No se encontró el archivo "Otras inspecciones" en Drive.',
          };
        }

        const metaRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${file.id}?fields=sheets.properties.title`,
          { headers: { Authorization: `Bearer ${cachedAccessToken}` } }
        );
        if (!metaRes.ok) throw new Error(`HTTP ${metaRes.status}`);
        const meta = await metaRes.json();
        const titles: string[] = (meta.sheets || []).map((s: any) => s.properties.title);
        const sheetTitle =
          titles.find((t) => normalizeTextKey(t) === normalizeTextKey(CONDICIONES_INSEGURAS_SHEET_NAME)) ||
          titles.find((t) => normalizeTextKey(t).includes('condiciones inseguras')) ||
          CONDICIONES_INSEGURAS_SHEET_NAME;

        const headerRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${file.id}/values/${encodeURIComponent(sheetTitle)}!1:1`,
          { headers: { Authorization: `Bearer ${cachedAccessToken}` } }
        );
        const headerData = headerRes.ok ? await headerRes.json() : {};
        const sheetHeaders: string[] =
          headerData.values?.[0]?.map((h: any) => String(h || '').trim()).filter(Boolean) ||
          CONDICIONES_INSEGURAS_HEADERS;

        const rowValues = sheetHeaders.map((h) => {
          const matchKey = Object.keys(rowValuesObj).find(
            (k) => normalizeTextKey(k) === normalizeTextKey(h)
          );
          return matchKey ? rowValuesObj[matchKey] : '';
        });

        // Buscar si ya existe el Id_Reporte para actualizar la fila en vez de duplicar
        let targetRowNumber = record.rowNumber && record.rowNumber >= 2 ? record.rowNumber : -1;
        if (targetRowNumber === -1) {
          const idsRes = await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${file.id}/values/${encodeURIComponent(sheetTitle)}!A2:A`,
            { headers: { Authorization: `Bearer ${cachedAccessToken}` } }
          );
          if (idsRes.ok) {
            const idsData = await idsRes.json();
            const colA: any[][] = idsData.values || [];
            const foundIdx = colA.findIndex(
              (r) => String(r?.[0] || '').trim() === record.idReporte
            );
            if (foundIdx >= 0) targetRowNumber = foundIdx + 2;
          }
        }

        if (targetRowNumber >= 2) {
          const updateUrl = `https://sheets.googleapis.com/v4/spreadsheets/${file.id}/values/${encodeURIComponent(sheetTitle)}!A${targetRowNumber}?valueInputOption=USER_ENTERED`;
          const uRes = await fetch(updateUrl, {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${cachedAccessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ values: [rowValues] }),
          });
          if (!uRes.ok) throw new Error(`HTTP ${uRes.status}`);
          return {
            success: true,
            rowNumber: targetRowNumber,
            message: `Reporte actualizado en "${file.name}" (${sheetTitle}).`,
          };
        }

        const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${file.id}/values/${encodeURIComponent(sheetTitle)}!A1:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;
        const aRes = await fetch(appendUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cachedAccessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ values: [rowValues] }),
        });
        if (!aRes.ok) throw new Error(`HTTP ${aRes.status}`);
        return {
          success: true,
          message: `Reporte guardado en "${file.name}" (${sheetTitle}).`,
        };
      } catch (err: any) {
        return {
          success: false,
          message: `Guardado localmente. Error al enviar a Drive: ${err?.message || 'Error de permisos'}`,
        };
      }
    }

    return {
      success: false,
      needsConfig: true,
      message: 'Guardado localmente. Conecta Google Drive para sincronizar automáticamente.',
    };
  },

  async deleteCondicionInseguraFromDrive(
    idReporte: string,
    rowNumber?: number
  ): Promise<{ success: boolean; message: string }> {
    const targetUrl = this.getEffectiveCondicionesAppsScriptUrl();
    if (!targetUrl || !targetUrl.startsWith('https://script.google.com/')) {
      return {
        success: false,
        message: 'Eliminado localmente (sin conexión Apps Script para eliminar en Drive).',
      };
    }

    try {
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        redirect: 'follow',
        body: JSON.stringify({
          action: 'deleteCondicionInsegura',
          spreadsheetId: this.getOtrasInspeccionesSpreadsheetId(),
          sheetName: CONDICIONES_INSEGURAS_SHEET_NAME,
          idReporte,
          rowNumber,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.message || 'No se pudo eliminar en Drive.');
      }
      return {
        success: true,
        message: data.message || 'Reporte eliminado de "Otras inspecciones" → Condiciones Inseguras.',
      };
    } catch (err: any) {
      return {
        success: false,
        message: `Eliminado localmente. Pendiente eliminar en Drive: ${err?.message || 'Verifica el script'}`,
      };
    }
  },

  getCondicionesNotifyEmails(): string {
    return cleanEnvValue(localStorage.getItem(CONDICIONES_NOTIFY_EMAILS_KEY));
  },

  setCondicionesNotifyEmails(emails: string): void {
    const clean = String(emails || '').trim();
    if (clean) {
      localStorage.setItem(CONDICIONES_NOTIFY_EMAILS_KEY, clean);
    } else {
      localStorage.removeItem(CONDICIONES_NOTIFY_EMAILS_KEY);
    }
  },

  async sendCondicionInseguraNotification(
    record: CondicionInseguraRecord,
    recipientEmails: string
  ): Promise<{ success: boolean; message: string; notificado?: string }> {
    const cleanTo = String(recipientEmails || '').trim();
    if (!cleanTo) {
      return {
        success: false,
        message: 'Ingresa al menos un correo destinatario para enviar la notificación.',
      };
    }

    const targetUrl = this.getEffectiveCondicionesAppsScriptUrl();
    if (!targetUrl || !targetUrl.startsWith('https://script.google.com/')) {
      return {
        success: false,
        message:
          'Configura la URL del Apps Script en Integración Drive para enviar correos automáticos.',
      };
    }

    try {
      const res = await fetchWithTimeout(
        targetUrl,
        {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          redirect: 'follow',
          body: JSON.stringify({
            action: 'sendCondicionInseguraNotification',
            spreadsheetId: this.getOtrasInspeccionesSpreadsheetId(),
            sheetName: CONDICIONES_INSEGURAS_SHEET_NAME,
            idReporte: record.idReporte,
            rowNumber: record.rowNumber,
            to: cleanTo,
            record: {
              idReporte: record.idReporte,
              fecha: record.fecha,
              loObservoEn: record.loObservoEn,
              descripcion: record.descripcion,
              lugar: record.lugar,
              foto: record.foto || '',
              sede: record.sede,
              nombre: record.nombre,
            },
          }),
        },
        35000
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data.success) {
        throw new Error(
          data.message ||
            'El Apps Script aún no tiene la acción sendCondicionInseguraNotification. Actualiza la implementación con Nueva versión.'
        );
      }
      this.setCondicionesNotifyEmails(cleanTo);
      return {
        success: true,
        notificado: data.notificado || 'Si',
        message: data.message || `Notificación enviada a ${cleanTo}.`,
      };
    } catch (err: any) {
      return {
        success: false,
        message: `No se pudo enviar el correo: ${err?.message || 'Verifica y actualiza la nueva versión del Apps Script.'}`,
      };
    }
  },

  /**
   * Sincronización automática unificada para TODOS los formularios y módulos de Drive
   */
  async syncAllFormsFromDrive(options?: { force?: boolean }): Promise<{ success: boolean; message: string }> {
    const canPesvSync = pesvDriveService.canAutoSync();
    if (!this.isConnectedAutomatically() && !canPesvSync) {
      return {
        success: false,
        message: 'No hay conexión Drive configurada aún.',
      };
    }

    if (!options?.force && Date.now() - lastAllSyncSuccessAt < AUTO_SYNC_TTL_MS) {
      return {
        success: true,
        message: 'Formularios sincronizados recientemente.',
      };
    }

    if (inFlightAllSync) {
      return inFlightAllSync;
    }

    const runAll = async () => {
      try {
        const tasks: Promise<any>[] = [];
        let mainSyncPromise: Promise<{
          success: boolean;
          records: EntregaEPPMGRecord[];
          message: string;
          hasSSTRecords?: boolean;
        }> | null = null;

        if (this.isAppsScriptConfigured()) {
          mainSyncPromise = this.syncFromAppsScript(undefined, options).catch((err) => ({
            success: false,
            records: [],
            message: err?.message || 'Error',
          }));
          tasks.push(mainSyncPromise);
        } else if (this.isAuthenticated()) {
          tasks.push(this.syncUsersFromDrive(TARGET_DRIVE_FOLDER.id).catch(() => null));
          tasks.push(this.fetchDeliveriesFromDrive(options).catch(() => null));
        }

        if (this.isEmergencyDriveConfigured()) {
          tasks.push(
            this.syncEmergencySheetsFromDrive(undefined, undefined, options).catch(() => null)
          );
        }

        if (this.isCondicionesDriveConfigured()) {
          tasks.push(
            this.syncCondicionesInsegurasFromDrive(options).catch(() => null)
          );
        }

        if (canPesvSync) {
          tasks.push(pesvDriveService.tryAutoSyncFromDrive(options).catch(() => null));
        }

        if (mipeDriveService.isConfigured()) {
          tasks.push(mipeDriveService.tryAutoSyncFromDrive(options).catch(() => null));
        }

        // Wait for primary tasks first; only call syncSSTRecordsFromDrive separately if getAll didn't already include sstRecords
        await Promise.allSettled(tasks);
        const mainRes = mainSyncPromise ? await mainSyncPromise : null;
        if (!mainRes?.success || !mainRes.hasSSTRecords) {
          await this.syncSSTRecordsFromDrive(options).catch(() => null);
        }

        lastAllSyncSuccessAt = Date.now();
        return {
          success: true,
          message: 'Todos los formularios sincronizados automáticamente con Google Drive.',
        };
      } finally {
        inFlightAllSync = null;
      }
    };

    inFlightAllSync = runAll();
    return inFlightAllSync;
  },
};
