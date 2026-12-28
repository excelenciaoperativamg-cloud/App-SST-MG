import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  ensureAnonymousFirebaseSession,
  handleFirestoreError,
  OperationType,
} from '../config/firebase';
import { Role } from '../types';
import { AppUser } from '../config/users';
import {
  AllowedPersonEntry,
  APP_PERMISSION_MODULES,
  AppModulePermissionKey,
  FormPermissionConfig,
  FormPermissionsMap,
  getUsernamePrefix,
} from '../types/permissions';

export const FORM_PERMISSIONS_COLLECTION = 'app_form_permissions';
export const SYSTEM_USERS_COLLECTION = 'app_system_users';

export interface RemoteSystemUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  siteId: string;
  cargo: string;
  activo: boolean;
  passwordHash?: string;
  updatedAt?: string;
}

const HASH_HEX_RE = /^[a-f0-9]{64}$/;

export async function hashUserPassword(
  email: string,
  password: string
): Promise<string | undefined> {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPass = String(password || '').trim();
  if (!cleanEmail || !cleanPass) return undefined;
  if (typeof crypto === 'undefined' || !crypto.subtle) return undefined;
  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(`mg-sst-v1:${cleanEmail}:${cleanPass}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return undefined;
  }
}

const VALID_ROLES = new Set<Role>(['admin', 'sst_lead', 'site_lead', 'viewer']);
const VALID_MODULE_KEYS = new Set<string>(APP_PERMISSION_MODULES.map((m) => m.key));

let inFlightSession: Promise<boolean> | null = null;

function isOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

function logFirestoreIssue(error: unknown, operation: OperationType, path: string): void {
  try {
    handleFirestoreError(error, operation, path);
  } catch {
    // Error details already logged via handleFirestoreError; keep caller non-fatal
  }
}

export function sanitizeUserDocId(emailOrId: string): string {
  const cleaned = String(emailOrId || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 128);
  return cleaned || `usr_${Date.now()}`;
}

async function ensureSession(): Promise<boolean> {
  if (!db || !auth || !isOnline()) return false;
  if (auth.currentUser) return true;
  if (inFlightSession) return inFlightSession;

  inFlightSession = (async () => {
    try {
      await ensureAnonymousFirebaseSession();
      return Boolean(auth.currentUser);
    } catch (err) {
      console.warn(
        'Sincronización de permisos en Firestore en espera (sesión no iniciada):',
        err instanceof Error ? err.message : err
      );
      return false;
    } finally {
      inFlightSession = null;
    }
  })();

  return inFlightSession;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Tiempo de espera agotado')), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function sanitizeStringArray(arr: unknown, maxItems: number, maxLen = 160): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((item) => String(item || '').trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function sanitizePersonEntry(raw: unknown): AllowedPersonEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const entry = raw as Partial<AllowedPersonEntry>;
  const id = String(entry.id || '').trim().slice(0, 160);
  const nombre = String(entry.nombre || id).trim().slice(0, 160);
  if (!id && !nombre) return null;

  const clean: AllowedPersonEntry = {
    id: id || nombre,
    nombre: nombre || id,
  };
  const cargo = entry.cargo ? String(entry.cargo).trim().slice(0, 160) : '';
  const sede = entry.sede ? String(entry.sede).trim().slice(0, 32) : '';
  if (cargo) clean.cargo = cargo;
  if (sede) clean.sede = sede;
  if (entry.source === 'maestro' || entry.source === 'usuario') {
    clean.source = entry.source;
  }
  return clean;
}

function sanitizePersonList(arr: unknown, maxItems: number): AllowedPersonEntry[] {
  if (!Array.isArray(arr)) return [];
  const result: AllowedPersonEntry[] = [];
  for (const item of arr) {
    const clean = sanitizePersonEntry(item);
    if (clean) result.push(clean);
    if (result.length >= maxItems) break;
  }
  return result;
}

function sanitizeFormPermission(config: FormPermissionConfig) {
  const payload: {
    moduleKey: AppModulePermissionKey;
    allowAll: boolean;
    allowedSedes: string[];
    cargoKeywords: string[];
    allowedCargos: string[];
    allowedPersonas: AllowedPersonEntry[];
    deniedPersonas: AllowedPersonEntry[];
    updatedAt: string;
    updatedBy?: string;
  } = {
    moduleKey: config.moduleKey,
    allowAll: Boolean(config.allowAll),
    allowedSedes: sanitizeStringArray(config.allowedSedes, 20, 32),
    cargoKeywords: sanitizeStringArray(config.cargoKeywords, 100, 160),
    allowedCargos: sanitizeStringArray(config.allowedCargos, 200, 160),
    allowedPersonas: sanitizePersonList(config.allowedPersonas, 200),
    deniedPersonas: sanitizePersonList(config.deniedPersonas, 200),
    updatedAt: String(config.updatedAt || new Date().toISOString()).slice(0, 64),
  };

  const updatedBy = String(config.updatedBy || '').trim().slice(0, 180);
  if (updatedBy) {
    payload.updatedBy = updatedBy;
  }
  return payload;
}

function parseRemoteFormPermission(
  docId: string,
  data: Record<string, unknown>
): FormPermissionConfig | null {
  const moduleKey = String(data.moduleKey || docId);
  if (!VALID_MODULE_KEYS.has(moduleKey)) return null;

  return {
    moduleKey: moduleKey as AppModulePermissionKey,
    allowAll: Boolean(data.allowAll),
    allowedSedes: sanitizeStringArray(data.allowedSedes, 20, 32),
    cargoKeywords: sanitizeStringArray(data.cargoKeywords, 100, 160),
    allowedCargos: sanitizeStringArray(data.allowedCargos, 200, 160),
    allowedPersonas: sanitizePersonList(data.allowedPersonas, 200),
    deniedPersonas: sanitizePersonList(data.deniedPersonas, 200),
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
  };
}

/**
 * Converts an AppUser into a Firestore-safe profile with NO plaintext password fields.
 */
async function sanitizeSystemUser(user: AppUser): Promise<RemoteSystemUser | null> {
  const rawEmail = String(user.email || '').trim().toLowerCase();
  if (!rawEmail || rawEmail.length <= 2) return null;
  const email = rawEmail.slice(0, 180);
  const docId = sanitizeUserDocId(email);
  const prefix = getUsernamePrefix(email);
  const name = String(user.name || prefix || email).trim().slice(0, 160);
  const role: Role = VALID_ROLES.has(user.role) ? user.role : 'viewer';
  const siteId = String(user.siteId || (role === 'admin' ? 'TODAS' : 'MG-MG'))
    .trim()
    .slice(0, 32);
  const cargo = String(user.cargo || 'Usuario SST').trim().slice(0, 160);

  const payload: RemoteSystemUser = {
    id: docId,
    email,
    name: name || email,
    role,
    siteId: siteId || 'TODAS',
    cargo,
    activo: user.activo !== false,
    updatedAt: new Date().toISOString(),
  };

  const cleanPlainPassword = String(user.password || '').trim();
  if (cleanPlainPassword) {
    const pwdHash = await hashUserPassword(email, cleanPlainPassword);
    if (pwdHash && HASH_HEX_RE.test(pwdHash)) {
      payload.passwordHash = pwdHash;
    }
  } else if (user.passwordHash && HASH_HEX_RE.test(user.passwordHash.toLowerCase())) {
    payload.passwordHash = user.passwordHash.toLowerCase();
  }

  return payload;
}

function parseRemoteSystemUser(
  docId: string,
  data: Record<string, unknown>
): RemoteSystemUser | null {
  const email = String(data.email || '').trim().toLowerCase();
  if (!email || email.length <= 2) return null;
  const roleRaw = String(data.role || 'viewer') as Role;
  const role: Role = VALID_ROLES.has(roleRaw) ? roleRaw : 'viewer';
  const rawHash = typeof data.passwordHash === 'string' ? data.passwordHash.trim().toLowerCase() : '';

  const parsed: RemoteSystemUser = {
    id: String(data.id || docId).trim() || docId,
    email,
    name: String(data.name || getUsernamePrefix(email) || email).trim(),
    role,
    siteId: String(data.siteId || (role === 'admin' ? 'TODAS' : 'MG-MG')).trim(),
    cargo: typeof data.cargo === 'string' ? data.cargo.trim() : 'Usuario SST',
    activo: data.activo !== false,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
  };
  if (HASH_HEX_RE.test(rawHash)) {
    parsed.passwordHash = rawHash;
  }
  return parsed;
}

export const permissionsFirebaseService = {
  async loadRemoteFormPermissions(
    timeoutMs = 8000
  ): Promise<Partial<FormPermissionsMap> | null> {
    const ready = await ensureSession();
    if (!ready || !db) return null;

    try {
      const q = query(collection(db, FORM_PERMISSIONS_COLLECTION), limit(50));
      const snap = await withTimeout(getDocs(q), timeoutMs);
      if (snap.empty) return null;

      const partial: Partial<FormPermissionsMap> = {};
      snap.forEach((docSnap) => {
        const parsed = parseRemoteFormPermission(
          docSnap.id,
          docSnap.data() as Record<string, unknown>
        );
        if (parsed) {
          partial[parsed.moduleKey] = parsed;
        }
      });
      return Object.keys(partial).length > 0 ? partial : null;
    } catch (err) {
      logFirestoreIssue(err, OperationType.LIST, FORM_PERMISSIONS_COLLECTION);
      return null;
    }
  },

  async saveRemoteFormPermission(config: FormPermissionConfig): Promise<boolean> {
    const ready = await ensureSession();
    if (!ready || !db) return false;
    if (!VALID_MODULE_KEYS.has(config.moduleKey)) return false;

    const path = `${FORM_PERMISSIONS_COLLECTION}/${config.moduleKey}`;
    try {
      const payload = sanitizeFormPermission(config);
      await setDoc(doc(db, FORM_PERMISSIONS_COLLECTION, config.moduleKey), payload);
      return true;
    } catch (err) {
      logFirestoreIssue(err, OperationType.WRITE, path);
      return false;
    }
  },

  async saveRemoteFormPermissionsBulk(map: FormPermissionsMap): Promise<boolean> {
    const ready = await ensureSession();
    if (!ready || !db) return false;

    try {
      const batch = writeBatch(db);
      let count = 0;
      for (const mod of APP_PERMISSION_MODULES) {
        const cfg = map[mod.key];
        if (!cfg) continue;
        const payload = sanitizeFormPermission(cfg);
        batch.set(doc(db, FORM_PERMISSIONS_COLLECTION, mod.key), payload);
        count += 1;
      }
      if (count === 0) return false;
      await batch.commit();
      return true;
    } catch (err) {
      logFirestoreIssue(err, OperationType.WRITE, FORM_PERMISSIONS_COLLECTION);
      return false;
    }
  },

  async loadRemoteSystemUsers(timeoutMs = 8000): Promise<RemoteSystemUser[] | null> {
    const ready = await ensureSession();
    if (!ready || !db) return null;

    try {
      const q = query(collection(db, SYSTEM_USERS_COLLECTION), limit(100));
      const snap = await withTimeout(getDocs(q), timeoutMs);
      if (snap.empty) return null;

      const users: RemoteSystemUser[] = [];
      snap.forEach((docSnap) => {
        const parsed = parseRemoteSystemUser(
          docSnap.id,
          docSnap.data() as Record<string, unknown>
        );
        if (parsed) users.push(parsed);
      });
      return users.length > 0 ? users : null;
    } catch (err) {
      logFirestoreIssue(err, OperationType.LIST, SYSTEM_USERS_COLLECTION);
      return null;
    }
  },

  async saveRemoteSystemUser(user: AppUser): Promise<boolean> {
    const ready = await ensureSession();
    if (!ready || !db) return false;

    const payload = await sanitizeSystemUser(user);
    if (!payload) return false;
    const path = `${SYSTEM_USERS_COLLECTION}/${payload.id}`;

    try {
      await setDoc(doc(db, SYSTEM_USERS_COLLECTION, payload.id), payload);
      return true;
    } catch (err) {
      logFirestoreIssue(err, OperationType.WRITE, path);
      return false;
    }
  },

  async deleteRemoteSystemUser(emailOrId: string): Promise<boolean> {
    const ready = await ensureSession();
    if (!ready || !db) return false;

    const docId = sanitizeUserDocId(emailOrId);
    const path = `${SYSTEM_USERS_COLLECTION}/${docId}`;
    try {
      await deleteDoc(doc(db, SYSTEM_USERS_COLLECTION, docId));
      return true;
    } catch (err) {
      logFirestoreIssue(err, OperationType.DELETE, path);
      return false;
    }
  },

  async syncSystemUsersToRemote(users: AppUser[]): Promise<boolean> {
    const ready = await ensureSession();
    if (!ready || !db || !Array.isArray(users) || users.length === 0) return false;

    try {
      const batch = writeBatch(db);
      const seen = new Set<string>();
      const payloads = await Promise.all(users.slice(0, 100).map((u) => sanitizeSystemUser(u)));
      for (const payload of payloads) {
        if (!payload || seen.has(payload.id)) continue;
        seen.add(payload.id);
        batch.set(doc(db, SYSTEM_USERS_COLLECTION, payload.id), payload);
      }
      if (seen.size === 0) return false;
      await batch.commit();
      return true;
    } catch (err) {
      logFirestoreIssue(err, OperationType.WRITE, SYSTEM_USERS_COLLECTION);
      return false;
    }
  },

  subscribeToRemoteAccess(callbacks: {
    onPermissions: (partial: Partial<FormPermissionsMap>) => void;
    onUsers: (users: RemoteSystemUser[]) => void;
  }): () => void {
    let cancelled = false;
    let unsubPermissions: (() => void) | null = null;
    let unsubUsers: (() => void) | null = null;

    void (async () => {
      const ready = await ensureSession();
      if (cancelled || !ready || !db) return;

      const permQuery = query(collection(db, FORM_PERMISSIONS_COLLECTION), limit(50));
      unsubPermissions = onSnapshot(
        permQuery,
        (snap) => {
          if (cancelled || snap.empty) return;
          const partial: Partial<FormPermissionsMap> = {};
          snap.forEach((docSnap) => {
            const parsed = parseRemoteFormPermission(
              docSnap.id,
              docSnap.data() as Record<string, unknown>
            );
            if (parsed) partial[parsed.moduleKey] = parsed;
          });
          if (Object.keys(partial).length > 0) {
            callbacks.onPermissions(partial);
          }
        },
        (err) => {
          logFirestoreIssue(err, OperationType.LIST, FORM_PERMISSIONS_COLLECTION);
        }
      );

      const usersQuery = query(collection(db, SYSTEM_USERS_COLLECTION), limit(100));
      unsubUsers = onSnapshot(
        usersQuery,
        (snap) => {
          if (cancelled || snap.empty) return;
          const users: RemoteSystemUser[] = [];
          snap.forEach((docSnap) => {
            const parsed = parseRemoteSystemUser(
              docSnap.id,
              docSnap.data() as Record<string, unknown>
            );
            if (parsed) users.push(parsed);
          });
          if (users.length > 0) {
            callbacks.onUsers(users);
          }
        },
        (err) => {
          logFirestoreIssue(err, OperationType.LIST, SYSTEM_USERS_COLLECTION);
        }
      );
    })();

    return () => {
      cancelled = true;
      if (unsubPermissions) unsubPermissions();
      if (unsubUsers) unsubUsers();
    };
  },
};
