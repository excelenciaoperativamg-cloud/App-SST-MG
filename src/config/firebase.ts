import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  GoogleAuthProvider,
  signInAnonymously,
  signInWithPopup,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  Firestore,
  doc,
  getDocFromServer,
  getDoc,
  setDoc,
} from 'firebase/firestore';
import { getStorage, FirebaseStorage } from 'firebase/storage';
import defaultFirebaseConfig from '../../firebase-applet-config.json';

function cleanEnv(val: unknown): string {
  const s = String(val || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
  if (!s || s.includes('MY_')) return '';
  return s;
}

const envApiKey = cleanEnv(import.meta.env.VITE_FIREBASE_API_KEY);
const envAuthDomain = cleanEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN);
const envProjectId = cleanEnv(import.meta.env.VITE_FIREBASE_PROJECT_ID);
const envStorageBucket = cleanEnv(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET);
const envMessagingSenderId = cleanEnv(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID);
const envAppId = cleanEnv(import.meta.env.VITE_FIREBASE_APP_ID);
const envDatabaseId = cleanEnv(import.meta.env.VITE_FIREBASE_DATABASE_ID);

const defaultDbId =
  (defaultFirebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId || '';

const hasProvisionedAppletConfig = Boolean(
  defaultFirebaseConfig.apiKey && defaultFirebaseConfig.projectId && defaultDbId
);

// Always use the provisioned firebase-applet-config.json when present unless
// VITE_FIREBASE_USE_ENV=true is explicitly set for a separate custom Firebase
// project. This prevents leftover VITE_FIREBASE_* variables (e.g. from an older
// project without Auth/Firestore) from hijacking production or Vercel builds.
const forceEnvOverride =
  cleanEnv(import.meta.env.VITE_FIREBASE_USE_ENV).toLowerCase() === 'true';

const useEnvOverride = Boolean(
  !hasProvisionedAppletConfig || (forceEnvOverride && envApiKey && envProjectId)
);

export const firebaseConfig = useEnvOverride
  ? {
      apiKey: envApiKey || defaultFirebaseConfig.apiKey || '',
      authDomain: envAuthDomain || defaultFirebaseConfig.authDomain || '',
      projectId: envProjectId || defaultFirebaseConfig.projectId || '',
      storageBucket: envStorageBucket || defaultFirebaseConfig.storageBucket || '',
      messagingSenderId:
        envMessagingSenderId || defaultFirebaseConfig.messagingSenderId || '',
      appId: envAppId || defaultFirebaseConfig.appId || '',
      firestoreDatabaseId:
        envDatabaseId ||
        (defaultFirebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
        '',
    }
  : {
      apiKey: defaultFirebaseConfig.apiKey || '',
      authDomain: defaultFirebaseConfig.authDomain || '',
      projectId: defaultFirebaseConfig.projectId || '',
      storageBucket: defaultFirebaseConfig.storageBucket || '',
      messagingSenderId: defaultFirebaseConfig.messagingSenderId || '',
      appId: defaultFirebaseConfig.appId || '',
      firestoreDatabaseId:
        (defaultFirebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId || '',
    };

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.apiKey !== '' &&
    !firebaseConfig.apiKey.includes('MY_')
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let storage: FirebaseStorage | null = null;

if (isFirebaseConfigured) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    auth = getAuth(app);
    const dbId = firebaseConfig.firestoreDatabaseId || undefined;
    if (typeof window !== 'undefined') {
      try {
        db = initializeFirestore(
          app,
          {
            experimentalForceLongPolling: true,
            localCache: persistentLocalCache({
              tabManager: persistentMultipleTabManager(),
            }),
          },
          dbId
        );
      } catch {
        db = dbId ? getFirestore(app, dbId) : getFirestore(app);
      }
    } else {
      db = dbId ? getFirestore(app, dbId) : getFirestore(app);
    }
    storage = getStorage(app);
  } catch (error) {
    console.error('Error al inicializar Firebase:', error);
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (!db) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function ensureFirebaseUserDoc(
  fbUser: FirebaseUser,
  preferredRole?: 'admin' | 'sst_lead' | 'site_lead' | 'viewer',
  preferredSiteId?: string
): Promise<void> {
  if (!db || !fbUser.emailVerified) return;
  const userRef = doc(db, 'users', fbUser.uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const email = (fbUser.email || '').toLowerCase();
      const isBootstrapAdmin = email === 'excelenciaoperativamg@gmail.com';
      const role = isBootstrapAdmin ? preferredRole || 'admin' : 'viewer';
      const siteId = isBootstrapAdmin ? preferredSiteId || 'TODAS' : preferredSiteId || 'MG-HA';
      await setDoc(userRef, {
        uid: fbUser.uid,
        email: fbUser.email || '',
        displayName: (fbUser.displayName || 'Usuario MG').slice(0, 120),
        role,
        siteId,
        active: true,
        createdAt: new Date().toISOString(),
      });
    }
  } catch {
    // Do not block login if user profile creation is restricted
  }
}

export async function ensureAnonymousFirebaseSession(): Promise<FirebaseUser> {
  if (!auth) {
    throw new Error('Firebase Auth no está disponible.');
  }
  if (auth.currentUser) {
    return auth.currentUser;
  }
  try {
    const cred = await signInAnonymously(auth);
    return cred.user;
  } catch (err: any) {
    const code = err?.code || '';
    const projectId = firebaseConfig.projectId || 'tu proyecto Firebase';
    if (
      code === 'auth/admin-restricted-operation' ||
      code === 'auth/operation-not-allowed'
    ) {
      throw new Error(
        `Para conectar Firebase sin pedir correo, habilita el proveedor "Anónimo" en Firebase Console -> Authentication -> Sign-in method del proyecto "${projectId}".`
      );
    }
    if (code === 'auth/configuration-not-found') {
      throw new Error(
        `Firebase Authentication no está habilitado en "${projectId}". Activa Authentication -> Sign-in method -> Anónimo en Firebase Console.`
      );
    }
    throw err;
  }
}

export async function signInToFirebaseWithGoogle(
  preferredRole?: 'admin' | 'sst_lead' | 'site_lead' | 'viewer',
  preferredSiteId?: string
): Promise<FirebaseUser> {
  if (!auth) {
    throw new Error('Firebase Auth no está disponible.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const cred = await signInWithPopup(auth, provider);
    await ensureFirebaseUserDoc(cred.user, preferredRole, preferredSiteId);
    return cred.user;
  } catch (err: any) {
    const code = err?.code || '';
    const projectId = firebaseConfig.projectId || 'tu proyecto Firebase';
    if (code === 'auth/configuration-not-found') {
      throw new Error(
        `Firebase Authentication no está habilitado en el proyecto "${projectId}". Activa Authentication -> Sign-in method -> Google en Firebase Console (o elimina las variables VITE_FIREBASE_* antiguas en Vercel para usar la configuración ya aprovisionada).`
      );
    }
    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'este dominio';
      throw new Error(
        `El dominio "${host}" no está autorizado en Firebase Console -> Authentication -> Settings -> Authorized domains del proyecto "${projectId}".`
      );
    }
    throw err;
  }
}

export { app, auth, db, storage };
export default app;
