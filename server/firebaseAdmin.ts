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

export interface VerifiedUserAuthorization {
  active: boolean;
  platformRole: string;
  businessId: string;
  roleId: string;
}

const BOOTSTRAP_ADMIN_EMAIL = 'kanzariyavishal403@gmail.com';

/**
 * Verifies caller's active status and business authorization from Firestore using
 * their own verified Firebase ID token (zero service-account key required).
 */
export async function fetchVerifiedUserAuthorization(
  idToken: string,
  decoded: DecodedIdToken
): Promise<VerifiedUserAuthorization> {
  if ((decoded.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) {
    return { active: true, platformRole: 'super_admin', businessId: '', roleId: 'super_admin' };
  }

  const cfg = loadFirebaseConfig();
  const projectId = process.env.FIREBASE_PROJECT_ID || cfg.projectId || 'mama-business-management';
  const databaseId = cfg.firestoreDatabaseId || '(default)';
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents`;

  // Check /admins/{uid} first
  try {
    const adminRes = await fetch(`${baseUrl}/admins/${encodeURIComponent(decoded.uid)}`, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (adminRes.ok) {
      return { active: true, platformRole: 'super_admin', businessId: '', roleId: 'super_admin' };
    }
  } catch {
    // Continue to user doc check
  }

  const userRes = await fetch(`${baseUrl}/users/${encodeURIComponent(decoded.uid)}`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!userRes.ok) {
    return { active: false, platformRole: 'staff', businessId: '', roleId: 'pending' };
  }

  const data = (await userRes.json()) as {
    fields?: {
      active?: { booleanValue?: boolean };
      platformRole?: { stringValue?: string };
      businessId?: { stringValue?: string };
      orgId?: { stringValue?: string };
      roleId?: { stringValue?: string };
    };
  };

  const f = data.fields || {};
  const active = Boolean(f.active?.booleanValue);
  const roleId = f.roleId?.stringValue || 'pending';
  const platformRole = f.platformRole?.stringValue || (roleId === 'admin' ? 'business_admin' : 'staff');
  const businessId = f.businessId?.stringValue || (f.orgId?.stringValue !== 'pending' ? f.orgId?.stringValue || '' : '');

  return { active, platformRole, businessId, roleId };
}
