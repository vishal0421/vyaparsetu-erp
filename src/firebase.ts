import { initializeApp } from 'firebase/app';
import { browserLocalPersistence, getAuth, GoogleAuthProvider, setPersistence } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';

const resolvedAuthDomain =
  (import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN as string | undefined)?.trim() || firebaseConfig.authDomain;

export const app = initializeApp({
  ...firebaseConfig,
  authDomain: resolvedAuthDomain,
});
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Persist auth state cleanly across reloads and redirects
void setPersistence(auth, browserLocalPersistence).catch(() => {});

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;
export const FIREBASE_AUTH_DOMAIN = resolvedAuthDomain;

export interface MappedAuthError {
  code: string;
  message: string;
  isUnauthorizedDomain?: boolean;
  shouldFallbackToRedirect?: boolean;
}

export function mapFirebaseAuthError(error: unknown, lang: 'en' | 'gu'): MappedAuthError {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const rawMessage = error instanceof Error ? error.message : String(error || 'Authentication failed.');
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  switch (code) {
    case 'auth/unauthorized-domain':
      return {
        code,
        isUnauthorizedDomain: true,
        message:
          lang === 'gu'
            ? `ડોમેન "${host}" Firebase Console માં Authorized domains તરીકે ઉમેરેલ નથી. Firebase Console → Authentication → Settings → Authorized domains માં "${host}" ઉમેરો.`
            : `Domain "${host}" is not authorized in Firebase Authentication. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`,
      };
    case 'auth/popup-blocked':
      return {
        code,
        shouldFallbackToRedirect: true,
        message:
          lang === 'gu'
            ? 'બ્રાઉઝરે Google સાઇન-ઇન પોપઅપ બ્લોક કર્યું છે. કૃપા કરીને પોપઅપ મંજૂર કરો અથવા Redirect સાઇન-ઇન વાપરો.'
            : 'Your browser blocked the Google sign-in popup. Please allow popups or use Redirect sign-in.',
      };
    case 'auth/operation-not-supported-in-this-browser':
      return {
        code,
        shouldFallbackToRedirect: true,
        message:
          lang === 'gu'
            ? 'આ બ્રાઉઝર મોડમાં પોપઅપ સાઇન-ઇન સપોર્ટેડ નથી. Redirect સાઇન-ઇન અજમાવો.'
            : 'Popup sign-in is not supported in this browser context. Try Redirect sign-in.',
      };
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return {
        code,
        message:
          lang === 'gu'
            ? 'Google સાઇન-ઇન વિન્ડો પૂર્ણ થાય તે પહેલાં બંધ થઈ ગઈ. ફરી પ્રયાસ કરો.'
            : 'The Google sign-in window was closed before completing authentication. Please try again.',
      };
    case 'auth/network-request-failed':
      return {
        code,
        message:
          lang === 'gu'
            ? 'નેટવર્ક કનેક્શન નિષ્ફળ ગયું. ઇન્ટરનેટ ચકાસીને ફરી પ્રયાસ કરો.'
            : 'Network connection failed while contacting Firebase Auth. Check your internet and try again.',
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          lang === 'gu'
            ? 'Firebase Console માં આ સાઇન-ઇન પદ્ધતિ ચાલુ નથી.'
            : 'This sign-in provider is not enabled in Firebase Console → Authentication → Sign-in method.',
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        code,
        message:
          lang === 'gu'
            ? 'ઈમેલ અથવા પાસવર્ડ ખોટો છે.'
            : 'Invalid email address or password.',
      };
    case 'auth/too-many-requests':
      return {
        code,
        message:
          lang === 'gu'
            ? 'ઘણા બધા પ્રયાસો થયા છે. થોડી વાર પછી ફરી પ્રયાસ કરો.'
            : 'Too many failed attempts. Please wait a moment and try again.',
      };
    case 'auth/user-disabled':
      return {
        code,
        message:
          lang === 'gu'
            ? 'તમારું ખાતું નિષ્ક્રિય કરવામાં આવ્યું છે. એડમિનનો સંપર્ક કરો.'
            : 'This user account has been disabled. Contact your administrator.',
      };
    default:
      return { code, message: rawMessage };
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
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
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

export async function testFirestoreConnection(): Promise<{ connected: boolean; offline?: boolean }> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { connected: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline')) {
      return { connected: false, offline: true };
    }
    return { connected: true };
  }
}
