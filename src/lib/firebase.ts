import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  Firestore,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

const RUNTIME_CONFIG_KEY = 'sgh_firebase_runtime_config';

export function getEnvFirebaseConfig(): FirebaseWebConfig | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim();
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim();
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim();
  const storageBucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || '';
  const messagingSenderId = import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '';
  const appId = import.meta.env.VITE_FIREBASE_APP_ID?.trim();

  if (!apiKey || !authDomain || !projectId || !appId) {
    return null;
  }
  return { apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId };
}

export function getSavedRuntimeFirebaseConfig(): FirebaseWebConfig | null {
  try {
    const raw = localStorage.getItem(RUNTIME_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FirebaseWebConfig>;
    if (!parsed.apiKey || !parsed.authDomain || !parsed.projectId || !parsed.appId) {
      return null;
    }
    return {
      apiKey: parsed.apiKey,
      authDomain: parsed.authDomain,
      projectId: parsed.projectId,
      storageBucket: parsed.storageBucket || '',
      messagingSenderId: parsed.messagingSenderId || '',
      appId: parsed.appId,
    };
  } catch {
    return null;
  }
}

export function saveRuntimeFirebaseConfig(config: FirebaseWebConfig | null): void {
  if (!config) {
    localStorage.removeItem(RUNTIME_CONFIG_KEY);
  } else {
    localStorage.setItem(RUNTIME_CONFIG_KEY, JSON.stringify(config));
  }
}

export function getActiveFirebaseConfig(): {
  config: FirebaseWebConfig | null;
  source: 'env' | 'runtime' | 'none';
} {
  const envCfg = getEnvFirebaseConfig();
  if (envCfg) return { config: envCfg, source: 'env' };
  const runtimeCfg = getSavedRuntimeFirebaseConfig();
  if (runtimeCfg) return { config: runtimeCfg, source: 'runtime' };
  return { config: null, source: 'none' };
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

function ensureInitialized(): { app: FirebaseApp; auth: Auth; db: Firestore } | null {
  if (cachedApp && cachedAuth && cachedDb) {
    return { app: cachedApp, auth: cachedAuth, db: cachedDb };
  }

  const { config } = getActiveFirebaseConfig();
  if (!config) return null;

  const existing = getApps();
  const app = existing.length > 0 ? existing[0] : initializeApp(config);
  const auth = getAuth(app);

  let db: Firestore;
  try {
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    // Already initialized (e.g. during Vite HMR)
    db = getFirestore(app);
  }

  cachedApp = app;
  cachedAuth = auth;
  cachedDb = db;
  return { app, auth, db };
}

export function isFirebaseReady(): boolean {
  return getActiveFirebaseConfig().config !== null;
}

export function getFirebaseInstances(): { app: FirebaseApp; auth: Auth; db: Firestore } | null {
  return ensureInitialized();
}

export function subscribeAuthState(callback: (user: User | null) => void): () => void {
  const instances = ensureInitialized();
  if (!instances) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(instances.auth, callback);
}

export async function resolveRedirectSignIn(): Promise<User | null> {
  const instances = ensureInitialized();
  if (!instances) return null;
  const result = await getRedirectResult(instances.auth);
  return result?.user ?? null;
}

export async function signInWithGoogle(): Promise<User | null> {
  const instances = ensureInitialized();
  if (!instances) {
    throw new Error('Firebase is not configured yet.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const result = await signInWithPopup(instances.auth, provider);
    return result.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(instances.auth, provider);
      return null;
    }
    throw err;
  }
}

export async function signOutFirebase(): Promise<void> {
  const instances = ensureInitialized();
  if (!instances) return;
  await signOut(instances.auth);
}
