import fs from 'fs';
import path from 'path';
import { cert, getApp, getApps, initializeApp, type App, type ServiceAccount } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

interface AppletFirebaseConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
}

let cachedConfig: AppletFirebaseConfig | null = null;

export function loadFirebaseConfig(): AppletFirebaseConfig {
  if (cachedConfig) return cachedConfig;
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    try {
      const raw = fs.readFileSync(configPath, 'utf-8');
      cachedConfig = JSON.parse(raw) as AppletFirebaseConfig;
      return cachedConfig;
    } catch {
      cachedConfig = {};
    }
  }
  return {
    projectId: process.env.FIREBASE_PROJECT_ID || 'mama-business-management',
  };
}

function parseServiceAccountFromEnv(): ServiceAccount | null {
  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!rawJson) return null;
  try {
    const parsed = JSON.parse(rawJson) as ServiceAccount & { private_key?: string };
    if (typeof parsed.private_key === 'string') {
      parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
    }
    return parsed;
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON.');
  }
}

let adminApp: App | null = null;

export function getAdminApp(): App {
  if (adminApp) return adminApp;
  const cfg = loadFirebaseConfig();
  const projectId = process.env.FIREBASE_PROJECT_ID || cfg.projectId || 'mama-business-management';
  if (projectId === 'remixed-project-id') {
    throw new Error('Firebase project is not provisioned yet.');
  }
  if (getApps().length > 0) {
    adminApp = getApp();
    return adminApp;
  }
  const serviceAccount = parseServiceAccountFromEnv();
  adminApp = serviceAccount
    ? initializeApp({ credential: cert(serviceAccount), projectId })
    : initializeApp({ projectId });
  return adminApp;
}

/**
 * Verifies a Firebase Auth ID token using Google's public JWKS certificates.
 * Works on every Firebase project without requiring IAM service-account permissions.
 */
export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken> {
  const app = getAdminApp();
  return getAuth(app).verifyIdToken(idToken);
}
