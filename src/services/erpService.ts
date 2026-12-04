import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, handleFirestoreError, OperationType, storage } from '../firebase';
import type {
  BusinessDoc,
  BusinessProfileSettings,
  Customer,
  FieldConfigMap,
  InvoiceSettings,
  MastersConfigSettings,
  NotificationSettings,
  PaymentAllocation,
  PlatformRole,
  Product,
  Purchase,
  PurchaseLineItem,
  RoleDoc,
  Sale,
  SaleLineItem,
  UserInvite,
  UserProfile,
  Vendor,
  Worker,
  WorkerEntry,
} from '../types';
import { convertQuantityToBaseUnit, todayISO } from '../utils/format';
import {
  createDefaultRolesForOrg,
  createEmptyBusinessProfile,
  DEFAULT_FIELD_CONFIG,
  DEFAULT_INVOICE_SETTINGS,
  DEFAULT_MASTERS_CONFIG,
  DEFAULT_NOTIFICATION_SETTINGS,
  getCurrentFiscalYearLabel,
} from './defaults';

export const BOOTSTRAP_ADMIN_EMAIL = 'kanzariyavishal403@gmail.com';

let currentActiveOrgId = '';

export function setActiveOrgId(orgId: string) {
  currentActiveOrgId = (orgId || '').trim();
}

export function getActiveOrgId(): string {
  return currentActiveOrgId;
}

export function requireActiveOrgId(): string {
  if (!currentActiveOrgId) {
    throw new Error('No active business workspace is selected for this account.');
  }
  return currentActiveOrgId;
}

export function settingsDocId(orgId: string, section: string): string {
  return orgId === 'main' ? section : `${orgId}__${section}`;
}

export function roleDocId(orgId: string, roleKey: string): string {
  return orgId === 'main' ? roleKey : `${orgId}__${roleKey}`;
}

export function counterDocId(orgId: string, counterKey: string): string {
  return orgId === 'main' ? counterKey : `${orgId}__${counterKey}`;
}

export function inviteDocId(email: string): string {
  return email.trim().toLowerCase().slice(0, 128);
}

function genId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function getCurrentActor() {
  const user = auth.currentUser;
  if (!user) throw new Error('User must be signed in.');
  return {
    uid: user.uid,
    email: user.email || 'unknown@local',
    name: user.displayName || user.email || 'User',
  };
}

export async function recordAuditLog(params: {
  action: string;
  module: string;
  recordId: string;
  summary: string;
  previousValue?: Record<string, unknown>;
  updatedValue?: Record<string, unknown>;
}) {
  const actor = getCurrentActor();
  const logId = genId('aud');
  try {
    const payload: Record<string, unknown> = {
      orgId: getActiveOrgId() || 'platform',
      userId: actor.uid,
      userEmail: actor.email,
      userName: actor.name,
      action: params.action.slice(0, 48),
      module: params.module.slice(0, 64),
      recordId: params.recordId.slice(0, 128),
      summary: params.summary.slice(0, 500),
      createdAt: serverTimestamp(),
    };
    if (params.previousValue) payload.previousValue = params.previousValue;
    if (params.updatedValue) payload.updatedValue = params.updatedValue;
    await setDoc(doc(db, 'audit_logs', logId), payload);
  } catch (err) {
    console.warn('Audit log write warning:', err);
  }
}

// =========================================================================
// Initial Bootstrap & Multi-Tenant Account Resolution (Idempotent)
// =========================================================================
export async function ensureSystemBootstrap(uid: string, email: string, displayName: string): Promise<UserProfile> {
  const userRef = doc(db, 'users', uid);
  const adminRef = doc(db, 'admins', uid);
  const normalizedEmail = email.trim().toLowerCase();

  let isBootstrapAdmin = normalizedEmail === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
  if (!isBootstrapAdmin) {
    try {
      const adminSnap = await getDoc(adminRef);
      if (adminSnap.exists()) isBootstrapAdmin = true;
    } catch {
      // Non-admins do not have /admins/{uid}
    }
  }

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  // Check if an Admin/Super Admin has pre-invited this verified email
  let pendingInvite: UserInvite | null = null;
  if (!isBootstrapAdmin && normalizedEmail) {
    try {
      const invRef = doc(db, 'user_invites', inviteDocId(normalizedEmail));
      const invSnap = await getDoc(invRef);
      if (invSnap.exists()) {
        const invData = invSnap.data() as Omit<UserInvite, 'id'>;
        if (invData.status === 'pending' && invData.email?.toLowerCase() === normalizedEmail) {
          pendingInvite = { id: invSnap.id, ...invData };
        }
      }
    } catch {
      // No invite or inaccessible
    }
  }

  let profile: UserProfile;
  if (!userSnap.exists()) {
    if (isBootstrapAdmin) {
      const newDoc: UserProfile = {
        uid,
        orgId: 'platform',
        businessId: '',
        platformRole: 'super_admin',
        displayName: (displayName || email.split('@')[0] || 'Super Admin').slice(0, 120),
        email: email.slice(0, 160),
        phone: '',
        roleId: 'super_admin',
        roleName: 'Super Admin',
        active: true,
        language: 'en',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(userRef, newDoc);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
      }
      profile = { ...newDoc };
    } else if (pendingInvite) {
      const assignedBiz = pendingInvite.businessId || '';
      const newDoc: UserProfile = {
        uid,
        orgId: assignedBiz || 'pending',
        businessId: assignedBiz,
        platformRole: pendingInvite.platformRole,
        displayName: (displayName || pendingInvite.displayName || email.split('@')[0] || 'User').slice(0, 120),
        email: email.slice(0, 160),
        phone: '',
        roleId: pendingInvite.roleId,
        roleName: pendingInvite.roleName || pendingInvite.roleId,
        active: true,
        language: 'en',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(userRef, newDoc);
        await updateDoc(doc(db, 'user_invites', pendingInvite.id), {
          status: 'claimed',
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
      }
      profile = { ...newDoc };
    } else {
      const newDoc: UserProfile = {
        uid,
        orgId: 'pending',
        businessId: '',
        platformRole: 'staff',
        displayName: (displayName || email.split('@')[0] || 'User').slice(0, 120),
        email: email.slice(0, 160),
        phone: '',
        roleId: 'pending',
        roleName: 'Pending Approval',
        active: false,
        language: 'en',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(userRef, newDoc);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
      }
      profile = { ...newDoc };
    }
  } else {
    profile = userSnap.data() as UserProfile;
    if (isBootstrapAdmin) {
      // Preserve existing Super Admin authority without overwriting explicit business association
      const needsUpgrade =
        profile.platformRole !== 'super_admin' ||
        profile.roleId !== 'super_admin' ||
        !profile.active;
      if (needsUpgrade) {
        try {
          await updateDoc(userRef, {
            platformRole: 'super_admin',
            roleId: 'super_admin',
            roleName: 'Super Admin',
            active: true,
            updatedAt: serverTimestamp(),
          });
          profile = {
            ...profile,
            platformRole: 'super_admin',
            roleId: 'super_admin',
            roleName: 'Super Admin',
            active: true,
          };
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
        }
      }
    } else if (!profile.active && profile.roleId === 'pending' && pendingInvite) {
      // Claim pending invite if user had signed up earlier before being invited
      const assignedBiz = pendingInvite.businessId || '';
      try {
        await updateDoc(userRef, {
          platformRole: pendingInvite.platformRole,
          roleId: pendingInvite.roleId,
          roleName: pendingInvite.roleName || pendingInvite.roleId,
          businessId: assignedBiz,
          orgId: assignedBiz || 'pending',
          active: true,
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'user_invites', pendingInvite.id), {
          status: 'claimed',
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        profile = {
          ...profile,
          platformRole: pendingInvite.platformRole,
          roleId: pendingInvite.roleId,
          roleName: pendingInvite.roleName || pendingInvite.roleId,
          businessId: assignedBiz,
          orgId: assignedBiz || 'pending',
          active: true,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    } else {
      // Normalize legacy user fields in memory
      const inferredPlatformRole: PlatformRole =
        profile.platformRole || (profile.roleId === 'admin' ? 'business_admin' : 'staff');
      const inferredBizId =
        profile.businessId !== undefined
          ? profile.businessId
          : profile.orgId && profile.orgId !== 'pending' && profile.orgId !== 'platform'
          ? profile.orgId
          : '';
      profile = {
        ...profile,
        platformRole: inferredPlatformRole,
        businessId: inferredBizId,
      };
    }
  }

  // Ensure /admins/{uid} marker exists for Super Admin (never seed fake business profile!)
  if (isBootstrapAdmin) {
    try {
      const aSnap = await getDoc(adminRef);
      if (!aSnap.exists()) {
        await setDoc(adminRef, {
          email: email.slice(0, 160),
          grantedBy: uid,
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.warn('Super Admin registry check warning:', err);
    }
  }

  return profile;
}

// =========================================================================
// Business Provisioning, Setup Wizard & Invites (Multi-Tenant Isolation)
// =========================================================================
export async function seedBusinessDefaults(
  businessId: string,
  profileData: BusinessProfileSettings,
  invoiceData: InvoiceSettings,
  actorUid: string
) {
  const sections: Array<[string, Record<string, unknown>]> = [
    ['profile', profileData as unknown as Record<string, unknown>],
    ['invoice', invoiceData as unknown as Record<string, unknown>],
    ['notifications', DEFAULT_NOTIFICATION_SETTINGS as unknown as Record<string, unknown>],
    ['fields', DEFAULT_FIELD_CONFIG as unknown as Record<string, unknown>],
    ['masters_config', DEFAULT_MASTERS_CONFIG as unknown as Record<string, unknown>],
  ];

  for (const [sec, data] of sections) {
    const refDoc = doc(db, 'business_settings', settingsDocId(businessId, sec));
    await setDoc(refDoc, {
      orgId: businessId,
      section: sec,
      data,
      updatedBy: actorUid,
      updatedAt: serverTimestamp(),
    });
  }

  const defaultRoles = createDefaultRolesForOrg(businessId);
  for (const r of defaultRoles) {
    const rRef = doc(db, 'roles', roleDocId(businessId, r.id));
    const rSnap = await getDoc(rRef);
    if (!rSnap.exists()) {
      await setDoc(rRef, {
        ...r,
        id: roleDocId(businessId, r.id),
        roleKey: r.id,
        updatedAt: serverTimestamp(),
      });
    }
  }
}

export async function createBusinessRecord(input: {
  id?: string;
  businessName: string;
  legalName?: string;
  businessNameGu?: string;
  hasGstin: boolean;
  gstin?: string;
  address?: string;
  phone?: string;
  email?: string;
  fiscalYear?: string;
  setupCompleted?: boolean;
  ownerUid?: string;
}): Promise<string> {
  const actor = getCurrentActor();
  const businessName = input.businessName.trim().slice(0, 160);
  if (!businessName) throw new Error('Business name is required.');

  const cleanGstin = input.hasGstin ? (input.gstin || '').trim().toUpperCase().slice(0, 32) : '';
  if (input.hasGstin && !cleanGstin) {
    throw new Error('GSTIN is required when GST registration is enabled.');
  }

  const bizId = (input.id || genId('biz')).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  const fiscalYear = (input.fiscalYear || getCurrentFiscalYearLabel()).trim().slice(0, 24);
  const setupCompleted = Boolean(input.setupCompleted);

  const docPayload: Omit<BusinessDoc, 'id'> = {
    businessName,
    legalName: (input.legalName || '').trim().slice(0, 180),
    businessNameGu: (input.businessNameGu || '').trim().slice(0, 180),
    hasGstin: Boolean(input.hasGstin),
    gstin: cleanGstin,
    address: (input.address || '').trim().slice(0, 400),
    phone: (input.phone || '').trim().slice(0, 32),
    email: (input.email || '').trim().slice(0, 160),
    fiscalYear,
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    logoUrl: '',
    setupCompleted,
    status: 'active',
    ownerUid: (input.ownerUid || '').trim().slice(0, 128),
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'businesses', bizId), docPayload);
    const profileSettings: BusinessProfileSettings = {
      ...createEmptyBusinessProfile(),
      businessName,
      legalName: docPayload.legalName,
      businessNameGu: docPayload.businessNameGu || '',
      hasGstin: docPayload.hasGstin,
      gstin: cleanGstin,
      address: docPayload.address || '',
      phone: docPayload.phone || '',
      email: docPayload.email || '',
      fiscalYear,
    };
    await seedBusinessDefaults(
      bizId,
      profileSettings,
      { ...DEFAULT_INVOICE_SETTINGS, senderEmailLabel: docPayload.email || '' },
      actor.uid
    );
    await recordAuditLog({
      action: 'create',
      module: 'businesses',
      recordId: bizId,
      summary: `Created business ${businessName} (${bizId})`,
    });
    return bizId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `businesses/${bizId}`);
  }
}

export async function updateBusinessStatus(
  businessId: string,
  updates: Partial<Pick<BusinessDoc, 'businessName' | 'legalName' | 'businessNameGu' | 'hasGstin' | 'gstin' | 'address' | 'phone' | 'email' | 'fiscalYear' | 'status' | 'setupCompleted' | 'ownerUid'>>
) {
  try {
    await updateDoc(doc(db, 'businesses', businessId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: 'update',
      module: 'businesses',
      recordId: businessId,
      summary: `Updated business ${businessId}`,
      updatedValue: updates as Record<string, unknown>,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `businesses/${businessId}`);
  }
}

export async function completeBusinessSetup(input: {
  existingBusinessId?: string;
  businessName: string;
  legalName?: string;
  businessNameGu?: string;
  hasGstin: boolean;
  gstin?: string;
  address?: string;
  phone?: string;
  email?: string;
  fiscalYear: string;
  invoicePrefix: string;
  grnPrefix: string;
  receiptPrefix: string;
  voucherPrefix: string;
  defaultGstRate: number;
  defaultPaymentTermsDays: number;
  termsAndConditions: string;
}): Promise<string> {
  const actor = getCurrentActor();
  const businessName = input.businessName.trim().slice(0, 160);
  if (!businessName) throw new Error('Business name is required.');

  const cleanGstin = input.hasGstin ? (input.gstin || '').trim().toUpperCase().slice(0, 32) : '';
  if (input.hasGstin && !cleanGstin) {
    throw new Error('Please enter GSTIN or turn off GST registration.');
  }

  const bizId = (input.existingBusinessId || genId('biz')).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  const bizRef = doc(db, 'businesses', bizId);
  const existingBiz = await getDoc(bizRef);

  const profileSettings: BusinessProfileSettings = {
    ...createEmptyBusinessProfile(),
    businessName,
    legalName: (input.legalName || '').trim().slice(0, 180),
    businessNameGu: (input.businessNameGu || '').trim().slice(0, 180),
    hasGstin: Boolean(input.hasGstin),
    gstin: cleanGstin,
    address: (input.address || '').trim().slice(0, 400),
    phone: (input.phone || '').trim().slice(0, 32),
    email: (input.email || '').trim().slice(0, 160),
    fiscalYear: (input.fiscalYear || getCurrentFiscalYearLabel()).trim().slice(0, 24),
  };

  const invoiceSettings: InvoiceSettings = {
    ...DEFAULT_INVOICE_SETTINGS,
    invoicePrefix: (input.invoicePrefix || 'INV-2026-').trim().slice(0, 24),
    grnPrefix: (input.grnPrefix || 'GRN-2026-').trim().slice(0, 24),
    receiptPrefix: (input.receiptPrefix || 'RCP-2026-').trim().slice(0, 24),
    voucherPrefix: (input.voucherPrefix || 'VCH-2026-').trim().slice(0, 24),
    defaultGstRate: Math.max(0, Math.min(28, Number(input.defaultGstRate || 0))),
    defaultPaymentTermsDays: Math.max(0, Number(input.defaultPaymentTermsDays || 0)),
    termsAndConditions: (input.termsAndConditions || '').trim().slice(0, 500),
    senderEmailLabel: profileSettings.email,
  };

  try {
    if (existingBiz.exists()) {
      await updateDoc(bizRef, {
        businessName: profileSettings.businessName,
        legalName: profileSettings.legalName,
        businessNameGu: profileSettings.businessNameGu,
        hasGstin: profileSettings.hasGstin,
        gstin: profileSettings.gstin,
        address: profileSettings.address,
        phone: profileSettings.phone,
        email: profileSettings.email,
        fiscalYear: profileSettings.fiscalYear,
        setupCompleted: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(bizRef, {
        businessName: profileSettings.businessName,
        legalName: profileSettings.legalName,
        businessNameGu: profileSettings.businessNameGu,
        hasGstin: profileSettings.hasGstin,
        gstin: profileSettings.gstin,
        address: profileSettings.address,
        phone: profileSettings.phone,
        email: profileSettings.email,
        fiscalYear: profileSettings.fiscalYear,
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        logoUrl: '',
        setupCompleted: true,
        status: 'active',
        ownerUid: actor.uid,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await seedBusinessDefaults(bizId, profileSettings, invoiceSettings, actor.uid);

    if (!input.existingBusinessId) {
      await updateDoc(doc(db, 'users', actor.uid), {
        businessId: bizId,
        orgId: bizId,
        updatedAt: serverTimestamp(),
      });
    }

    await recordAuditLog({
      action: 'setup',
      module: 'businesses',
      recordId: bizId,
      summary: `Completed business setup for ${profileSettings.businessName}`,
    });

    return bizId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}`);
  }
}

export async function inviteUserByEmail(input: {
  email: string;
  displayName?: string;
  platformRole: 'business_admin' | 'staff';
  roleId: string;
  roleName?: string;
  businessId: string;
  callerPlatformRole: PlatformRole;
  callerBusinessId: string;
}): Promise<string> {
  const actor = getCurrentActor();
  const normalizedEmail = input.email.trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
    throw new Error('Please enter a valid email address.');
  }

  // Enforce strict Super Admin / Business Admin hierarchy
  if (input.callerPlatformRole !== 'super_admin') {
    if (input.callerPlatformRole !== 'business_admin' || !input.callerBusinessId) {
      throw new Error('Only Super Admin or Business Admin can invite users.');
    }
    if (input.platformRole !== 'staff') {
      throw new Error('Business Admins can only invite Staff users (never Admin or Super Admin).');
    }
    if (input.roleId === 'super_admin' || input.roleId === 'admin') {
      throw new Error('Business Admins cannot assign Super Admin or Business Admin roles.');
    }
    if (input.businessId !== input.callerBusinessId) {
      throw new Error('Business Admins can only invite users to their own assigned business.');
    }
  }

  if (input.platformRole === 'staff' && !input.businessId) {
    throw new Error('A business assignment is required for Staff users.');
  }

  const docId = inviteDocId(normalizedEmail);
  const payload: Omit<UserInvite, 'id'> = {
    email: normalizedEmail.slice(0, 160),
    displayName: (input.displayName || '').trim().slice(0, 120),
    platformRole: input.platformRole,
    roleId: input.roleId.slice(0, 64),
    roleName: (input.roleName || input.roleId).slice(0, 80),
    businessId: (input.businessId || '').slice(0, 64),
    status: 'pending',
    invitedBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'user_invites', docId), payload);
    await recordAuditLog({
      action: 'invite',
      module: 'users',
      recordId: docId,
      summary: `Invited ${normalizedEmail} as ${input.platformRole} (${input.roleId})`,
    });
    return docId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `user_invites/${docId}`);
  }
}

export async function deleteUserInvite(inviteId: string) {
  try {
    await deleteDoc(doc(db, 'user_invites', inviteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `user_invites/${inviteId}`);
  }
}

// =========================================================================
// Settings & RBAC Operations
// =========================================================================
export async function saveSettingsSection(section: string, data: Record<string, unknown>) {
  const actor = getCurrentActor();
  const orgId = requireActiveOrgId();
  const docId = settingsDocId(orgId, section);
  try {
    await setDoc(doc(db, 'business_settings', docId), {
      orgId,
      section,
      data,
      updatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    if (section === 'profile') {
      const p = data as Partial<BusinessProfileSettings>;
      const bizSnap = await getDoc(doc(db, 'businesses', orgId));
      if (bizSnap.exists()) {
        await updateDoc(doc(db, 'businesses', orgId), {
          businessName: String(p.businessName || '').trim().slice(0, 160),
          legalName: String(p.legalName || '').trim().slice(0, 180),
          businessNameGu: String(p.businessNameGu || '').trim().slice(0, 180),
          hasGstin: Boolean(p.hasGstin ?? Boolean(p.gstin)),
          gstin: String(p.gstin || '').trim().toUpperCase().slice(0, 32),
          address: String(p.address || '').trim().slice(0, 400),
          phone: String(p.phone || '').trim().slice(0, 32),
          email: String(p.email || '').trim().slice(0, 160),
          fiscalYear: String(p.fiscalYear || getCurrentFiscalYearLabel()).trim().slice(0, 24),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    }
    await recordAuditLog({
      action: 'settings_update',
      module: 'settings',
      recordId: docId,
      summary: `Updated business settings section: ${section}`,
      updatedValue: data,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `business_settings/${docId}`);
  }
}

export async function saveRoleConfig(role: RoleDoc) {
  const orgId = requireActiveOrgId();
  const rawKey = (role.roleKey || role.id)
    .replace(`${orgId}__`, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 40);
  if (rawKey === 'super_admin') {
    throw new Error('Super Admin role cannot be modified inside a business workspace.');
  }
  const docId = roleDocId(orgId, rawKey);
  try {
    const payload = {
      id: docId,
      orgId,
      roleKey: rawKey,
      name: role.name.slice(0, 80),
      nameGu: (role.nameGu || '').slice(0, 120),
      description: (role.description || '').slice(0, 300),
      isSystem: Boolean(role.isSystem),
      modules: role.modules,
      sensitiveRules: role.sensitiveRules,
      fieldOverrides: role.fieldOverrides || {},
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'roles', docId), payload);
    await recordAuditLog({
      action: 'update',
      module: 'settings',
      recordId: docId,
      summary: `Saved role permission matrix for ${role.name}`,
      updatedValue: { roleId: docId, sensitiveRules: role.sensitiveRules },
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `roles/${docId}`);
  }
}

export async function updateUserAccount(
  targetUid: string,
  updates: {
    displayName?: string;
    phone?: string;
    roleId?: string;
    roleName?: string;
    platformRole?: PlatformRole;
    businessId?: string;
    orgId?: string;
    active?: boolean;
    language?: 'en' | 'gu';
  },
  isAdminAction: boolean,
  callerContext?: { callerPlatformRole?: PlatformRole; callerBusinessId?: string }
) {
  const actor = getCurrentActor();
  if (isAdminAction && targetUid === actor.uid) {
    if (updates.active === false || updates.roleId !== undefined || updates.platformRole !== undefined) {
      throw new Error('You cannot demote or deactivate your own administrator account.');
    }
  }

  if (isAdminAction && callerContext?.callerPlatformRole === 'business_admin') {
    if (updates.platformRole === 'super_admin' || updates.platformRole === 'business_admin') {
      throw new Error('Business Admins cannot assign Super Admin or Business Admin roles.');
    }
    if (updates.roleId === 'super_admin' || updates.roleId === 'admin') {
      throw new Error('Business Admins cannot promote users to Admin or Super Admin.');
    }
    if (updates.businessId !== undefined && updates.businessId !== callerContext.callerBusinessId) {
      throw new Error('Business Admins can only manage users within their own assigned business.');
    }
  }

  try {
    const userRef = doc(db, 'users', targetUid);
    const payload: Record<string, unknown> = {
      ...updates,
      updatedAt: serverTimestamp(),
    };
    if (updates.businessId !== undefined && updates.orgId === undefined) {
      payload.orgId = updates.businessId || 'pending';
    }
    await updateDoc(userRef, payload);

    // /admins/{uid} is strictly for Platform Super Admins only
    if (isAdminAction && callerContext?.callerPlatformRole === 'super_admin' && updates.platformRole !== undefined) {
      const adminRef = doc(db, 'admins', targetUid);
      if (updates.platformRole === 'super_admin' && updates.active !== false) {
        const snap = await getDoc(userRef);
        const email = (snap.data()?.email as string) || '';
        await setDoc(adminRef, {
          email,
          grantedBy: actor.uid,
          createdAt: serverTimestamp(),
        });
      } else if (targetUid !== actor.uid) {
        await deleteDoc(adminRef).catch(() => {});
      }
    }

    await recordAuditLog({
      action: 'update',
      module: 'users',
      recordId: targetUid,
      summary: `Updated user account ${targetUid} (${updates.roleId || updates.platformRole || 'profile'})`,
      updatedValue: updates as Record<string, unknown>,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }
}

// =========================================================================
// Masters CRUD (Vendors, Customers, Products, Workers)
// =========================================================================
export async function createVendor(input: {
  name: string;
  phone: string;
  email?: string;
  address?: string;
  gstin?: string;
  openingBalance: number;
  notes?: string;
}): Promise<string> {
  const actor = getCurrentActor();
  const id = genId('vnd');
  const opening = Number(input.openingBalance || 0);
  const payload = {
    orgId: requireActiveOrgId(),
    name: input.name.trim().slice(0, 150),
    phone: input.phone.trim().slice(0, 32),
    email: (input.email || '').trim().slice(0, 160),
    address: (input.address || '').trim().slice(0, 400),
    gstin: (input.gstin || '').trim().toUpperCase().slice(0, 32),
    openingBalance: opening,
    currentOutstanding: opening,
    notes: (input.notes || '').trim().slice(0, 500),
    active: true,
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'vendors', id), payload);
    await recordAuditLog({ action: 'create', module: 'masters', recordId: id, summary: `Added vendor ${payload.name}` });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `vendors/${id}`);
  }
}

export async function updateVendor(id: string, updates: Partial<Vendor>) {
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name !== undefined) clean.name = updates.name.trim().slice(0, 150);
    if (updates.phone !== undefined) clean.phone = updates.phone.trim().slice(0, 32);
    if (updates.email !== undefined) clean.email = updates.email.trim().slice(0, 160);
    if (updates.address !== undefined) clean.address = updates.address.trim().slice(0, 400);
    if (updates.gstin !== undefined) clean.gstin = updates.gstin.trim().toUpperCase().slice(0, 32);
    if (updates.notes !== undefined) clean.notes = updates.notes.trim().slice(0, 500);
    if (updates.active !== undefined) clean.active = Boolean(updates.active);
    await updateDoc(doc(db, 'vendors', id), clean);
    await recordAuditLog({ action: 'update', module: 'masters', recordId: id, summary: `Updated vendor ${id}` });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `vendors/${id}`);
  }
}

export async function deleteMasterDoc(colName: 'vendors' | 'customers' | 'products' | 'workers', id: string, label: string) {
  try {
    await deleteDoc(doc(db, colName, id));
    await recordAuditLog({ action: 'delete', module: 'masters', recordId: id, summary: `Deleted ${colName} record: ${label}` });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${colName}/${id}`);
  }
}

export async function createCustomer(input: {
  name: string;
  phone: string;
  email?: string;
  address?: string;
  gstin?: string;
  openingBalance: number;
  creditLimit?: number;
  notes?: string;
}): Promise<string> {
  const actor = getCurrentActor();
  const id = genId('cus');
  const opening = Number(input.openingBalance || 0);
  const payload = {
    orgId: requireActiveOrgId(),
    name: input.name.trim().slice(0, 150),
    phone: input.phone.trim().slice(0, 32),
    email: (input.email || '').trim().slice(0, 160),
    address: (input.address || '').trim().slice(0, 400),
    gstin: (input.gstin || '').trim().toUpperCase().slice(0, 32),
    openingBalance: opening,
    currentOutstanding: opening,
    creditLimit: Math.max(0, Number(input.creditLimit || 0)),
    notes: (input.notes || '').trim().slice(0, 500),
    active: true,
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'customers', id), payload);
    await recordAuditLog({ action: 'create', module: 'masters', recordId: id, summary: `Added customer ${payload.name}` });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `customers/${id}`);
  }
}

export async function updateCustomer(id: string, updates: Partial<Customer>) {
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name !== undefined) clean.name = updates.name.trim().slice(0, 150);
    if (updates.phone !== undefined) clean.phone = updates.phone.trim().slice(0, 32);
    if (updates.email !== undefined) clean.email = updates.email.trim().slice(0, 160);
    if (updates.address !== undefined) clean.address = updates.address.trim().slice(0, 400);
    if (updates.gstin !== undefined) clean.gstin = updates.gstin.trim().toUpperCase().slice(0, 32);
    if (updates.creditLimit !== undefined) clean.creditLimit = Math.max(0, Number(updates.creditLimit));
    if (updates.notes !== undefined) clean.notes = updates.notes.trim().slice(0, 500);
    if (updates.active !== undefined) clean.active = Boolean(updates.active);
    await updateDoc(doc(db, 'customers', id), clean);
    await recordAuditLog({ action: 'update', module: 'masters', recordId: id, summary: `Updated customer ${id}` });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `customers/${id}`);
  }
}

export async function createProduct(input: {
  name: string;
  sku: string;
  hsn?: string;
  category: string;
  unit: string;
  purchasePrice: number;
  sellingPrice: number;
  gstRate?: number;
  openingStock: number;
  minStock: number;
}): Promise<string> {
  const actor = getCurrentActor();
  const id = genId('prd');
  // Normalize weight units to KG as canonical baseUnit so Ton/KG/Gram aggregate cleanly
  const unitLower = input.unit.trim().toLowerCase();
  const baseUnit = ['ton', 'mt', 'kg', 'gram', 'g', 'gm'].includes(unitLower) ? 'KG' : input.unit.trim();
  const openingInBase = convertQuantityToBaseUnit(Math.max(0, Number(input.openingStock || 0)), input.unit, baseUnit);
  const minInBase = convertQuantityToBaseUnit(Math.max(0, Number(input.minStock || 0)), input.unit, baseUnit);

  try {
    const batch = writeBatch(db);
    const prodPayload = {
      orgId: requireActiveOrgId(),
      name: input.name.trim().slice(0, 180),
      sku: input.sku.trim().toUpperCase().slice(0, 64),
      hsn: (input.hsn || '').trim().slice(0, 32),
      category: input.category.trim().slice(0, 80),
      unit: input.unit.trim().slice(0, 32),
      baseUnit: baseUnit.slice(0, 32),
      purchasePrice: Math.max(0, Number(input.purchasePrice || 0)),
      sellingPrice: Math.max(0, Number(input.sellingPrice || 0)),
      gstRate: Math.min(100, Math.max(0, Number(input.gstRate ?? 18))),
      openingStock: openingInBase,
      minStock: minInBase,
      currentStock: openingInBase,
      active: true,
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, 'products', id), prodPayload);

    if (openingInBase > 0) {
      const movId = genId('mov');
      batch.set(doc(db, 'inventory_movements', movId), {
        orgId: requireActiveOrgId(),
        productId: id,
        productName: prodPayload.name,
        movementType: 'opening',
        referenceId: id,
        referenceNumber: 'OPENING',
        quantityDelta: openingInBase,
        baseUnit,
        displayQty: Number(input.openingStock),
        displayUnit: input.unit.trim(),
        unitCost: prodPayload.purchasePrice,
        stockBefore: 0,
        stockAfter: openingInBase,
        reason: 'Opening stock recorded on product creation',
        movementDate: todayISO(),
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await recordAuditLog({ action: 'create', module: 'masters', recordId: id, summary: `Created product ${prodPayload.name} (${prodPayload.sku})` });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `products/${id}`);
  }
}

export async function updateProduct(id: string, updates: Partial<Product>) {
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name !== undefined) clean.name = updates.name.trim().slice(0, 180);
    if (updates.sku !== undefined) clean.sku = updates.sku.trim().toUpperCase().slice(0, 64);
    if (updates.hsn !== undefined) clean.hsn = updates.hsn.trim().slice(0, 32);
    if (updates.category !== undefined) clean.category = updates.category.trim().slice(0, 80);
    if (updates.purchasePrice !== undefined) clean.purchasePrice = Math.max(0, Number(updates.purchasePrice));
    if (updates.sellingPrice !== undefined) clean.sellingPrice = Math.max(0, Number(updates.sellingPrice));
    if (updates.gstRate !== undefined) clean.gstRate = Math.min(100, Math.max(0, Number(updates.gstRate)));
    if (updates.minStock !== undefined) clean.minStock = Math.max(0, Number(updates.minStock));
    if (updates.active !== undefined) clean.active = Boolean(updates.active);
    await updateDoc(doc(db, 'products', id), clean);
    await recordAuditLog({ action: 'update', module: 'masters', recordId: id, summary: `Updated product ${id}` });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${id}`);
  }
}

export async function createWorker(input: {
  code: string;
  name: string;
  phone?: string;
  address?: string;
  joiningDate?: string;
  wageType: 'piece' | 'daily' | 'hourly';
  defaultRate: number;
  skillLevel?: string;
  notes?: string;
}): Promise<string> {
  const actor = getCurrentActor();
  const id = genId('wrk');
  const payload = {
    orgId: requireActiveOrgId(),
    code: input.code.trim().toUpperCase().slice(0, 32),
    name: input.name.trim().slice(0, 140),
    phone: (input.phone || '').trim().slice(0, 32),
    address: (input.address || '').trim().slice(0, 400),
    joiningDate: (input.joiningDate || todayISO()).slice(0, 20),
    wageType: input.wageType,
    defaultRate: Math.max(0, Number(input.defaultRate || 0)),
    skillLevel: (input.skillLevel || 'Skilled').trim().slice(0, 64),
    pendingWages: 0,
    totalAdvances: 0,
    notes: (input.notes || '').trim().slice(0, 500),
    active: true,
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'workers', id), payload);
    await recordAuditLog({ action: 'create', module: 'masters', recordId: id, summary: `Added worker ${payload.code} - ${payload.name}` });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `workers/${id}`);
  }
}

export async function updateWorker(id: string, updates: Partial<Worker>) {
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name !== undefined) clean.name = updates.name.trim().slice(0, 140);
    if (updates.phone !== undefined) clean.phone = updates.phone.trim().slice(0, 32);
    if (updates.address !== undefined) clean.address = updates.address.trim().slice(0, 400);
    if (updates.joiningDate !== undefined) clean.joiningDate = updates.joiningDate.slice(0, 20);
    if (updates.wageType !== undefined) clean.wageType = updates.wageType;
    if (updates.defaultRate !== undefined) clean.defaultRate = Math.max(0, Number(updates.defaultRate));
    if (updates.skillLevel !== undefined) clean.skillLevel = updates.skillLevel.trim().slice(0, 64);
    if (updates.notes !== undefined) clean.notes = updates.notes.trim().slice(0, 500);
    if (updates.active !== undefined) clean.active = Boolean(updates.active);
    await updateDoc(doc(db, 'workers', id), clean);
    await recordAuditLog({ action: 'update', module: 'masters', recordId: id, summary: `Updated worker ${id}` });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workers/${id}`);
  }
}

// =========================================================================
// Authorized Stock Adjustment (Atomic)
// =========================================================================
export async function recordStockAdjustment(input: {
  productId: string;
  quantityDelta: number;
  unit: string;
  reason: string;
  adjustmentDate: string;
}) {
  const actor = getCurrentActor();
  if (!input.reason.trim()) throw new Error('Adjustment reason is required.');
  if (Number(input.quantityDelta) === 0) throw new Error('Adjustment quantity cannot be zero.');

  const adjId = genId('adj');
  const movId = genId('mov');

  try {
    await runTransaction(db, async (tx) => {
      const prodRef = doc(db, 'products', input.productId);
      const prodSnap = await tx.get(prodRef);
      if (!prodSnap.exists()) throw new Error('Product not found.');
      const prod = prodSnap.data() as Product;
      const deltaBase = convertQuantityToBaseUnit(Number(input.quantityDelta), input.unit, prod.baseUnit);
      const stockBefore = Number(prod.currentStock || 0);
      const stockAfter = Number((stockBefore + deltaBase).toFixed(6));
      if (stockAfter < 0) {
        throw new Error(`Adjustment would cause negative stock (${stockAfter} ${prod.baseUnit}).`);
      }

      tx.update(prodRef, { currentStock: stockAfter, updatedAt: serverTimestamp() });
      tx.set(doc(db, 'stock_adjustments', adjId), {
        orgId: requireActiveOrgId(),
        productId: input.productId,
        productName: prod.name,
        adjustmentDate: input.adjustmentDate,
        quantityDelta: deltaBase,
        unit: prod.baseUnit,
        reason: input.reason.trim().slice(0, 300),
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
      });
      tx.set(doc(db, 'inventory_movements', movId), {
        orgId: requireActiveOrgId(),
        productId: input.productId,
        productName: prod.name,
        movementType: 'adjustment',
        referenceId: adjId,
        referenceNumber: adjId.toUpperCase(),
        quantityDelta: deltaBase,
        baseUnit: prod.baseUnit,
        displayQty: Number(input.quantityDelta),
        displayUnit: input.unit,
        unitCost: Number(prod.purchasePrice || 0),
        stockBefore,
        stockAfter,
        reason: input.reason.trim().slice(0, 300),
        movementDate: input.adjustmentDate,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
      });
    });

    await recordAuditLog({
      action: 'approve',
      module: 'inventory',
      recordId: adjId,
      summary: `Adjusted stock for product ${input.productId} by ${input.quantityDelta} ${input.unit} (${input.reason})`,
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('negative stock') || err.message.includes('Incompatible units'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `stock_adjustments/${adjId}`);
  }
}

// =========================================================================
// Purchase Bill File Upload (Firebase Storage)
// =========================================================================
const ALLOWED_BILL_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

export async function uploadPurchaseBillFile(file: File): Promise<{ url: string; name: string }> {
  if (!ALLOWED_BILL_TYPES.includes(file.type)) {
    throw new Error('Only PDF, JPEG, PNG, or WEBP files are allowed.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Attachment must be 5 MB or smaller.');
  }
  const orgId = requireActiveOrgId();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageRef = ref(storage, `orgs/${orgId}/purchase_bills/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file, { contentType: file.type });
  const url = await getDownloadURL(storageRef);
  return { url, name: file.name };
}

// =========================================================================
// Atomic Purchase Creation & Reversal
// =========================================================================
export async function createPurchaseTransaction(input: {
  purchaseDate: string;
  vendorId: string;
  billNumber?: string;
  truckNo?: string;
  lrNumber?: string;
  transporter?: string;
  freight: number;
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  amountPaid: number;
  paymentMethod: string;
  attachmentUrl?: string;
  attachmentName?: string;
  remarks?: string;
  grnPrefix: string;
  fiscalYear: string;
  items: Array<{ productId: string; quantity: number; unit: string; rate: number; gstRate: number; batchNo?: string }>;
}): Promise<{ id: string; grnNumber: string }> {
  const actor = getCurrentActor();
  if (!input.vendorId) throw new Error('Vendor is required.');
  if (input.items.length === 0) throw new Error('At least one product line item is required.');

  const purchaseId = genId('pur');
  let generatedGrn = '';

  try {
    await runTransaction(db, async (tx) => {
      const vendorRef = doc(db, 'vendors', input.vendorId);
      const vendorSnap = await tx.get(vendorRef);
      if (!vendorSnap.exists()) throw new Error('Selected vendor does not exist.');
      const vendor = vendorSnap.data() as Vendor;

      const counterRef = doc(db, 'invoice_counters', counterDocId(requireActiveOrgId(), 'purchases'));
      const counterSnap = await tx.get(counterRef);
      const nextNum = counterSnap.exists() ? Number(counterSnap.data().lastNumber || 0) + 1 : 1;
      generatedGrn = `${input.grnPrefix || 'GRN-2026-'}${String(nextNum).padStart(4, '0')}`;

      // Read all products first (Firestore transactions require all reads before writes)
      const uniqueProdIds = Array.from(new Set(input.items.map((i) => i.productId)));
      const prodMap = new Map<string, Product>();
      for (const pid of uniqueProdIds) {
        const pSnap = await tx.get(doc(db, 'products', pid));
        if (!pSnap.exists()) throw new Error(`Product ${pid} not found.`);
        prodMap.set(pid, { id: pSnap.id, ...(pSnap.data() as Omit<Product, 'id'>) });
      }

      let subtotal = 0;
      let gstAmount = 0;
      const normalizedItems: PurchaseLineItem[] = [];
      const runningStock = new Map<string, number>();
      prodMap.forEach((p, id) => runningStock.set(id, Number(p.currentStock || 0)));

      for (const line of input.items) {
        const prod = prodMap.get(line.productId)!;
        const qty = Number(line.quantity);
        const rate = Number(line.rate);
        if (qty <= 0 || rate < 0) throw new Error(`Invalid quantity or rate for ${prod.name}.`);
        const baseQty = convertQuantityToBaseUnit(qty, line.unit, prod.baseUnit);
        const lineBase = Number((qty * rate).toFixed(2));
        const lineGst = Number(((lineBase * Number(line.gstRate || 0)) / 100).toFixed(2));
        subtotal += lineBase;
        gstAmount += lineGst;

        normalizedItems.push({
          productId: prod.id,
          productName: prod.name,
          hsn: prod.hsn || '',
          batchNo: line.batchNo || '',
          quantity: qty,
          unit: line.unit,
          baseQuantity: baseQty,
          baseUnit: prod.baseUnit,
          rate,
          gstRate: Number(line.gstRate || 0),
          lineTotal: Number((lineBase + lineGst).toFixed(2)),
        });
      }

      const freight = Math.max(0, Number(input.freight || 0));
      const totalAmount = Number((subtotal + freight + gstAmount).toFixed(2));
      const paid =
        input.paymentStatus === 'paid'
          ? totalAmount
          : input.paymentStatus === 'unpaid'
          ? 0
          : Math.min(totalAmount, Math.max(0, Number(input.amountPaid || 0)));
      const remaining = Number(Math.max(0, totalAmount - paid).toFixed(2));
      const finalPaymentStatus: 'paid' | 'partial' | 'unpaid' =
        remaining <= 0.009 ? 'paid' : paid > 0 ? 'partial' : 'unpaid';

      // Writes
      tx.set(counterRef, {
        orgId: requireActiveOrgId(),
        prefix: (input.grnPrefix || 'GRN-2026-').trim().slice(0, 24) || 'GRN-2026-',
        lastNumber: nextNum,
        fiscalYear: (input.fiscalYear || 'FY 2026-27').trim().slice(0, 20) || 'FY 2026-27',
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'purchases', purchaseId), {
        orgId: requireActiveOrgId(),
        grnNumber: generatedGrn,
        billNumber: (input.billNumber || '').trim().slice(0, 64),
        purchaseDate: input.purchaseDate,
        vendorId: input.vendorId,
        vendorName: vendor.name,
        truckNo: (input.truckNo || '').trim().toUpperCase().slice(0, 40),
        lrNumber: (input.lrNumber || '').trim().slice(0, 64),
        transporter: (input.transporter || '').trim().slice(0, 120),
        subtotal: Number(subtotal.toFixed(2)),
        freight,
        gstAmount: Number(gstAmount.toFixed(2)),
        totalAmount,
        amountPaid: paid,
        remainingBalance: remaining,
        paymentStatus: finalPaymentStatus,
        paymentMethod: input.paymentMethod || 'Bank Transfer (NEFT/RTGS)',
        status: 'active',
        attachmentUrl: (input.attachmentUrl || '').slice(0, 1000),
        attachmentName: (input.attachmentName || '').slice(0, 200),
        remarks: (input.remarks || '').trim().slice(0, 500),
        items: normalizedItems,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Increase product stock & write immutable inventory movements
      for (const item of normalizedItems) {
        const before = runningStock.get(item.productId)!;
        const after = Number((before + item.baseQuantity).toFixed(6));
        runningStock.set(item.productId, after);

        const movId = genId('mov');
        tx.set(doc(db, 'inventory_movements', movId), {
          orgId: requireActiveOrgId(),
          productId: item.productId,
          productName: item.productName,
          movementType: 'purchase',
          referenceId: purchaseId,
          referenceNumber: generatedGrn,
          quantityDelta: item.baseQuantity,
          baseUnit: item.baseUnit,
          displayQty: item.quantity,
          displayUnit: item.unit,
          unitCost: item.rate,
          stockBefore: before,
          stockAfter: after,
          reason: `Purchase GRN ${generatedGrn} from ${vendor.name}`,
          movementDate: input.purchaseDate,
          createdBy: actor.uid,
          createdAt: serverTimestamp(),
        });
      }

      for (const [pid, newStock] of runningStock.entries()) {
        tx.update(doc(db, 'products', pid), {
          currentStock: newStock,
          updatedAt: serverTimestamp(),
        });
      }

      // Update vendor outstanding
      const newVendorBal = Number((Number(vendor.currentOutstanding || 0) + remaining).toFixed(2));
      tx.update(vendorRef, {
        currentOutstanding: newVendorBal,
        updatedAt: serverTimestamp(),
      });
    });

    await recordAuditLog({
      action: 'create',
      module: 'purchases',
      recordId: purchaseId,
      summary: `Created Purchase ${generatedGrn}`,
    });
    return { id: purchaseId, grnNumber: generatedGrn };
  } catch (err) {
    if (err instanceof Error && (err.message.includes('Incompatible') || err.message.includes('Invalid') || err.message.includes('required'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `purchases/${purchaseId}`);
  }
}

export async function reversePurchaseTransaction(purchaseId: string, reason: string) {
  const actor = getCurrentActor();
  try {
    await runTransaction(db, async (tx) => {
      const purRef = doc(db, 'purchases', purchaseId);
      const purSnap = await tx.get(purRef);
      if (!purSnap.exists()) throw new Error('Purchase not found.');
      const purchase = purSnap.data() as Purchase;
      if (purchase.status === 'reversed') throw new Error('Purchase is already reversed.');

      const vendorRef = doc(db, 'vendors', purchase.vendorId);
      const vendorSnap = await tx.get(vendorRef);

      const prodMap = new Map<string, Product>();
      for (const item of purchase.items) {
        if (!prodMap.has(item.productId)) {
          const pSnap = await tx.get(doc(db, 'products', item.productId));
          if (pSnap.exists()) prodMap.set(item.productId, { id: pSnap.id, ...(pSnap.data() as Omit<Product, 'id'>) });
        }
      }

      const runningStock = new Map<string, number>();
      prodMap.forEach((p, id) => runningStock.set(id, Number(p.currentStock || 0)));

      for (const item of purchase.items) {
        if (!runningStock.has(item.productId)) continue;
        const before = runningStock.get(item.productId)!;
        const after = Number((before - Number(item.baseQuantity)).toFixed(6));
        if (after < 0) {
          throw new Error(`Cannot reverse purchase: ${item.productName} stock would become negative (${after} ${item.baseUnit}).`);
        }
        runningStock.set(item.productId, after);
        const movId = genId('mov');
        tx.set(doc(db, 'inventory_movements', movId), {
          orgId: requireActiveOrgId(),
          productId: item.productId,
          productName: item.productName,
          movementType: 'purchase_reversal',
          referenceId: purchaseId,
          referenceNumber: purchase.grnNumber,
          quantityDelta: -Number(item.baseQuantity),
          baseUnit: item.baseUnit,
          displayQty: -Number(item.quantity),
          displayUnit: item.unit,
          unitCost: item.rate,
          stockBefore: before,
          stockAfter: after,
          reason: `Reversed Purchase ${purchase.grnNumber}: ${reason || 'Authorized reversal'}`,
          movementDate: todayISO(),
          createdBy: actor.uid,
          createdAt: serverTimestamp(),
        });
      }

      for (const [pid, newStock] of runningStock.entries()) {
        tx.update(doc(db, 'products', pid), { currentStock: newStock, updatedAt: serverTimestamp() });
      }

      if (vendorSnap.exists()) {
        const curOut = Number(vendorSnap.data().currentOutstanding || 0);
        tx.update(vendorRef, {
          currentOutstanding: Number((curOut - Number(purchase.remainingBalance || 0)).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(purRef, {
        status: 'reversed',
        remarks: `${purchase.remarks ? purchase.remarks + ' | ' : ''}REVERSED: ${reason || 'Authorized'}`.slice(0, 500),
        updatedAt: serverTimestamp(),
      });
    });

    await recordAuditLog({
      action: 'reverse',
      module: 'purchases',
      recordId: purchaseId,
      summary: `Reversed purchase ${purchaseId}: ${reason}`,
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('negative') || err.message.includes('already reversed'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `purchases/${purchaseId}`);
  }
}

export async function updatePurchaseMetadata(
  purchaseId: string,
  updates: { billNumber?: string; truckNo?: string; lrNumber?: string; transporter?: string; remarks?: string }
) {
  try {
    await updateDoc(doc(db, 'purchases', purchaseId), {
      ...(updates.billNumber !== undefined ? { billNumber: updates.billNumber.slice(0, 64) } : {}),
      ...(updates.truckNo !== undefined ? { truckNo: updates.truckNo.slice(0, 40) } : {}),
      ...(updates.lrNumber !== undefined ? { lrNumber: updates.lrNumber.slice(0, 64) } : {}),
      ...(updates.transporter !== undefined ? { transporter: updates.transporter.slice(0, 120) } : {}),
      ...(updates.remarks !== undefined ? { remarks: updates.remarks.slice(0, 500) } : {}),
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({ action: 'update', module: 'purchases', recordId: purchaseId, summary: `Updated purchase metadata ${purchaseId}` });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `purchases/${purchaseId}`);
  }
}

// =========================================================================
// Automated Invoice Email Trigger (Backend Express + Firestore Job Log)
// =========================================================================
export async function dispatchInvoiceEmail(params: {
  sale: Sale;
  profile: BusinessProfileSettings;
  invoiceSettings: InvoiceSettings;
  forceManual?: boolean;
}): Promise<{ status: 'sent' | 'not_configured' | 'failed' | 'skipped'; message: string }> {
  const { sale, profile, invoiceSettings, forceManual } = params;
  const recipient = (sale.customerEmail || '').trim();
  if (!recipient) {
    return { status: 'skipped', message: 'Customer email address is missing.' };
  }
  if (!forceManual && sale.paymentStatus !== 'paid') {
    return { status: 'skipped', message: 'Invoice is not fully paid yet.' };
  }
  // Prevent duplicate automated emails if already sent
  if (!forceManual && sale.emailStatus === 'sent') {
    return { status: 'skipped', message: 'Invoice email already delivered.' };
  }

  const user = auth.currentUser;
  if (!user) return { status: 'failed', message: 'Not authenticated.' };
  const token = await user.getIdToken();

  const jobId = `email_${sale.id}`;
  const jobRef = doc(db, 'email_jobs', jobId);

  try {
    const response = await fetch('/api/invoices/send-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        recipientEmail: recipient,
        forceManual: Boolean(forceManual),
        business: {
          name: profile.businessName,
          address: profile.address,
          phone: profile.phone,
          email: profile.email,
          gstin: profile.gstin,
          terms: invoiceSettings.termsAndConditions,
        },
        invoice: {
          invoiceNumber: sale.invoiceNumber,
          saleDate: sale.saleDate,
          dueDate: sale.dueDate,
          customerName: sale.customerName,
          customerPhone: sale.customerPhone,
          customerEmail: sale.customerEmail,
          customerGstin: sale.customerGstin,
          vehicleNo: sale.vehicleNo,
          subtotal: sale.subtotal,
          discount: sale.discount,
          gstAmount: sale.gstAmount,
          totalAmount: sale.totalAmount,
          amountReceived: sale.amountReceived,
          remainingBalance: sale.remainingBalance,
          paymentStatus: sale.paymentStatus,
          paymentMethod: sale.paymentMethod,
          remarks: sale.remarks,
          items: sale.items,
        },
      }),
    });

    const data = (await response.json()) as { status?: string; error?: string };
    const finalStatus: 'sent' | 'not_configured' | 'failed' =
      data.status === 'sent' ? 'sent' : data.status === 'not_configured' ? 'not_configured' : 'failed';

    const existingJob = await getDoc(jobRef);
    const attempts = existingJob.exists() ? Number(existingJob.data().attempts || 0) + 1 : 1;

    if (existingJob.exists()) {
      await updateDoc(jobRef, {
        status: finalStatus,
        attempts,
        lastError: (data.error || '').slice(0, 500),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(jobRef, {
        orgId: requireActiveOrgId(),
        saleId: sale.id,
        invoiceNumber: sale.invoiceNumber,
        recipientEmail: recipient.slice(0, 160),
        customerName: sale.customerName.slice(0, 150),
        status: finalStatus,
        attempts,
        lastError: (data.error || '').slice(0, 500),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await updateDoc(doc(db, 'sales', sale.id), {
      emailStatus: finalStatus,
      updatedAt: serverTimestamp(),
    });

    return {
      status: finalStatus,
      message:
        finalStatus === 'sent'
          ? `Invoice PDF emailed to ${recipient}.`
          : data.error || 'Email service not configured on server.',
    };
  } catch (err) {
    return {
      status: 'failed',
      message: err instanceof Error ? err.message : 'Email dispatch error.',
    };
  }
}

// =========================================================================
// Atomic Sale Creation, Safe Metadata Edit, and Reversal
// =========================================================================
export async function createSaleTransaction(input: {
  saleDate: string;
  dueDate?: string;
  customerId: string;
  vehicleNo?: string;
  paymentTermsDays?: number;
  discount: number;
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  amountReceived: number;
  paymentMethod: string;
  remarks?: string;
  invoiceSettings: InvoiceSettings;
  profile: BusinessProfileSettings;
  items: Array<{ productId: string; quantity: number; unit: string; rate: number; gstRate: number }>;
}): Promise<{ sale: Sale; emailResult?: { status: string; message: string } }> {
  const actor = getCurrentActor();
  if (!input.customerId) throw new Error('Customer is required.');
  if (input.items.length === 0) throw new Error('At least one product row is required.');

  const saleId = genId('sal');
  let createdSale: Sale | null = null;

  try {
    await runTransaction(db, async (tx) => {
      const custRef = doc(db, 'customers', input.customerId);
      const custSnap = await tx.get(custRef);
      if (!custSnap.exists()) throw new Error('Selected customer does not exist.');
      const customer = custSnap.data() as Customer;

      const counterRef = doc(db, 'invoice_counters', counterDocId(requireActiveOrgId(), 'sales'));
      const counterSnap = await tx.get(counterRef);
      const nextNum = counterSnap.exists() ? Number(counterSnap.data().lastNumber || 0) + 1 : 1;
      const invoiceNumber = `${input.invoiceSettings.invoicePrefix || 'INV-2026-'}${String(nextNum).padStart(4, '0')}`;

      const uniqueProdIds = Array.from(new Set(input.items.map((i) => i.productId)));
      const prodMap = new Map<string, Product>();
      for (const pid of uniqueProdIds) {
        const pSnap = await tx.get(doc(db, 'products', pid));
        if (!pSnap.exists()) throw new Error(`Product ${pid} not found.`);
        prodMap.set(pid, { id: pSnap.id, ...(pSnap.data() as Omit<Product, 'id'>) });
      }

      const runningStock = new Map<string, number>();
      prodMap.forEach((p, id) => runningStock.set(id, Number(p.currentStock || 0)));

      let subtotal = 0;
      let gstAmount = 0;
      let estimatedCost = 0;
      const normalizedItems: SaleLineItem[] = [];

      for (const line of input.items) {
        const prod = prodMap.get(line.productId)!;
        const qty = Number(line.quantity);
        const rate = Number(line.rate);
        if (qty <= 0 || rate < 0) throw new Error(`Invalid quantity or rate for ${prod.name}.`);
        const baseQty = convertQuantityToBaseUnit(qty, line.unit, prod.baseUnit);
        const available = runningStock.get(prod.id)!;
        if (available < baseQty) {
          throw new Error(
            `Insufficient stock for ${prod.name}: available ${available} ${prod.baseUnit}, requested ${baseQty} ${prod.baseUnit}.`
          );
        }
        runningStock.set(prod.id, Number((available - baseQty).toFixed(6)));

        const lineBase = Number((qty * rate).toFixed(2));
        const lineGst = Number(((lineBase * Number(line.gstRate || 0)) / 100).toFixed(2));
        subtotal += lineBase;
        gstAmount += lineGst;
        // Convert product unit purchasePrice into cost for baseQty (normalized)
        const baseRatio = convertQuantityToBaseUnit(1, prod.unit, prod.baseUnit) || 1;
        const costPerBaseUnit = Number(prod.purchasePrice || 0) / baseRatio;
        estimatedCost += baseQty * costPerBaseUnit;

        normalizedItems.push({
          productId: prod.id,
          productName: prod.name,
          hsn: prod.hsn || '',
          quantity: qty,
          unit: line.unit,
          baseQuantity: baseQty,
          baseUnit: prod.baseUnit,
          rate,
          unitCost: Number(costPerBaseUnit.toFixed(4)),
          gstRate: Number(line.gstRate || 0),
          lineTotal: Number((lineBase + lineGst).toFixed(2)),
        });
      }

      const discount = Math.min(subtotal, Math.max(0, Number(input.discount || 0)));
      const totalAmount = Number(Math.max(0, subtotal - discount + gstAmount).toFixed(2));
      const received =
        input.paymentStatus === 'paid'
          ? totalAmount
          : input.paymentStatus === 'unpaid'
          ? 0
          : Math.min(totalAmount, Math.max(0, Number(input.amountReceived || 0)));
      const remaining = Number(Math.max(0, totalAmount - received).toFixed(2));
      const finalPaymentStatus: 'paid' | 'partial' | 'unpaid' =
        remaining <= 0.009 ? 'paid' : received > 0 ? 'partial' : 'unpaid';

      tx.set(counterRef, {
        orgId: requireActiveOrgId(),
        prefix: (input.invoiceSettings.invoicePrefix || 'INV-2026-').trim().slice(0, 24) || 'INV-2026-',
        lastNumber: nextNum,
        fiscalYear: (input.profile.fiscalYear || 'FY 2026-27').trim().slice(0, 20) || 'FY 2026-27',
        updatedAt: serverTimestamp(),
      });

      const saleDocData = {
        orgId: requireActiveOrgId(),
        invoiceNumber,
        saleDate: input.saleDate,
        dueDate: input.dueDate || input.saleDate,
        customerId: input.customerId,
        customerName: customer.name,
        customerPhone: customer.phone || '',
        customerEmail: customer.email || '',
        customerGstin: customer.gstin || '',
        vehicleNo: (input.vehicleNo || '').trim().toUpperCase().slice(0, 40),
        paymentTermsDays: Number(input.paymentTermsDays ?? input.invoiceSettings.defaultPaymentTermsDays ?? 15),
        subtotal: Number(subtotal.toFixed(2)),
        discount: Number(discount.toFixed(2)),
        gstAmount: Number(gstAmount.toFixed(2)),
        totalAmount,
        estimatedCost: Number(estimatedCost.toFixed(2)),
        amountReceived: received,
        remainingBalance: remaining,
        paymentStatus: finalPaymentStatus,
        paymentMethod: input.paymentMethod || 'UPI',
        status: 'active' as const,
        emailStatus: 'none' as const,
        remarks: (input.remarks || '').trim().slice(0, 500),
        items: normalizedItems,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.set(doc(db, 'sales', saleId), saleDocData);
      createdSale = { id: saleId, ...saleDocData };

      // Write stock movements and update products ONCE
      const stockTrace = new Map<string, number>();
      prodMap.forEach((p, id) => stockTrace.set(id, Number(p.currentStock || 0)));
      for (const item of normalizedItems) {
        const before = stockTrace.get(item.productId)!;
        const after = Number((before - item.baseQuantity).toFixed(6));
        stockTrace.set(item.productId, after);

        const movId = genId('mov');
        tx.set(doc(db, 'inventory_movements', movId), {
          orgId: requireActiveOrgId(),
          productId: item.productId,
          productName: item.productName,
          movementType: 'sale',
          referenceId: saleId,
          referenceNumber: invoiceNumber,
          quantityDelta: -item.baseQuantity,
          baseUnit: item.baseUnit,
          displayQty: -item.quantity,
          displayUnit: item.unit,
          unitCost: item.unitCost,
          stockBefore: before,
          stockAfter: after,
          reason: `Sales Invoice ${invoiceNumber} to ${customer.name}`,
          movementDate: input.saleDate,
          createdBy: actor.uid,
          createdAt: serverTimestamp(),
        });
      }

      for (const [pid, finalStock] of runningStock.entries()) {
        tx.update(doc(db, 'products', pid), {
          currentStock: finalStock,
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(custRef, {
        currentOutstanding: Number((Number(customer.currentOutstanding || 0) + remaining).toFixed(2)),
        updatedAt: serverTimestamp(),
      });
    });

    const finalSale = createdSale as Sale | null;
    if (!finalSale) {
      throw new Error('Sale transaction did not return a valid sale record.');
    }

    await recordAuditLog({
      action: 'create',
      module: 'sales',
      recordId: saleId,
      summary: `Created Sales Invoice ${finalSale.invoiceNumber} (${finalSale.paymentStatus})`,
    });

    let emailResult: { status: string; message: string } | undefined;
    if (
      finalSale.paymentStatus === 'paid' &&
      input.invoiceSettings.autoEmailOnFullPayment &&
      finalSale.customerEmail
    ) {
      emailResult = await dispatchInvoiceEmail({
        sale: finalSale,
        profile: input.profile,
        invoiceSettings: input.invoiceSettings,
      });
    }

    return { sale: finalSale, emailResult };
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Insufficient stock') ||
        err.message.includes('Incompatible') ||
        err.message.includes('Invalid') ||
        err.message.includes('required'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `sales/${saleId}`);
  }
}

export async function updateSaleMetadata(saleId: string, updates: { vehicleNo?: string; remarks?: string }) {
  try {
    // Only updates non-stock metadata so editing a sale NEVER reduces stock twice!
    await updateDoc(doc(db, 'sales', saleId), {
      ...(updates.vehicleNo !== undefined ? { vehicleNo: updates.vehicleNo.trim().toUpperCase().slice(0, 40) } : {}),
      ...(updates.remarks !== undefined ? { remarks: updates.remarks.trim().slice(0, 500) } : {}),
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({ action: 'update', module: 'sales', recordId: saleId, summary: `Updated invoice metadata ${saleId}` });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `sales/${saleId}`);
  }
}

export async function reverseSaleTransaction(saleId: string, reason: string) {
  const actor = getCurrentActor();
  try {
    await runTransaction(db, async (tx) => {
      const saleRef = doc(db, 'sales', saleId);
      const saleSnap = await tx.get(saleRef);
      if (!saleSnap.exists()) throw new Error('Invoice not found.');
      const sale = saleSnap.data() as Sale;
      if (sale.status === 'reversed') throw new Error('Invoice is already reversed.');

      const custRef = doc(db, 'customers', sale.customerId);
      const custSnap = await tx.get(custRef);

      const prodMap = new Map<string, Product>();
      for (const item of sale.items) {
        if (!prodMap.has(item.productId)) {
          const pSnap = await tx.get(doc(db, 'products', item.productId));
          if (pSnap.exists()) prodMap.set(item.productId, { id: pSnap.id, ...(pSnap.data() as Omit<Product, 'id'>) });
        }
      }

      const runningStock = new Map<string, number>();
      prodMap.forEach((p, id) => runningStock.set(id, Number(p.currentStock || 0)));

      for (const item of sale.items) {
        if (!runningStock.has(item.productId)) continue;
        const before = runningStock.get(item.productId)!;
        const after = Number((before + Number(item.baseQuantity)).toFixed(6));
        runningStock.set(item.productId, after);
        const movId = genId('mov');
        tx.set(doc(db, 'inventory_movements', movId), {
          orgId: requireActiveOrgId(),
          productId: item.productId,
          productName: item.productName,
          movementType: 'sale_reversal',
          referenceId: saleId,
          referenceNumber: sale.invoiceNumber,
          quantityDelta: Number(item.baseQuantity),
          baseUnit: item.baseUnit,
          displayQty: Number(item.quantity),
          displayUnit: item.unit,
          unitCost: item.unitCost,
          stockBefore: before,
          stockAfter: after,
          reason: `Reversed Sales Invoice ${sale.invoiceNumber}: ${reason || 'Authorized reversal'}`,
          movementDate: todayISO(),
          createdBy: actor.uid,
          createdAt: serverTimestamp(),
        });
      }

      for (const [pid, newStock] of runningStock.entries()) {
        tx.update(doc(db, 'products', pid), { currentStock: newStock, updatedAt: serverTimestamp() });
      }

      if (custSnap.exists()) {
        const curOut = Number(custSnap.data().currentOutstanding || 0);
        tx.update(custRef, {
          currentOutstanding: Number((curOut - Number(sale.remainingBalance || 0)).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(saleRef, {
        status: 'reversed',
        remarks: `${sale.remarks ? sale.remarks + ' | ' : ''}REVERSED: ${reason || 'Authorized'}`.slice(0, 500),
        updatedAt: serverTimestamp(),
      });
    });

    await recordAuditLog({ action: 'reverse', module: 'sales', recordId: saleId, summary: `Reversed invoice ${saleId}: ${reason}` });
  } catch (err) {
    if (err instanceof Error && err.message.includes('already reversed')) throw err;
    handleFirestoreError(err, OperationType.UPDATE, `sales/${saleId}`);
  }
}

// =========================================================================
// Atomic Customer Payment Collection (Duplicate & Overpayment Protected)
// =========================================================================
export async function recordCustomerPayment(input: {
  customerId: string;
  paymentDate: string;
  paymentMethod: string;
  referenceNo?: string;
  remarks?: string;
  allocations: Array<{ saleId: string; amount: number }>;
  idempotencyKey: string;
  invoiceSettings: InvoiceSettings;
  profile: BusinessProfileSettings;
}): Promise<{ receiptNumber: string; newlyPaidSales: Sale[] }> {
  const actor = getCurrentActor();
  const validAllocs = input.allocations.filter((a) => Number(a.amount) > 0);
  if (validAllocs.length === 0) throw new Error('Enter a positive payment amount against at least one invoice.');

  // Use deterministic payment doc ID from idempotencyKey to prevent duplicate submissions
  const safeIdem = input.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96);
  const paymentDocId = `cpay_${safeIdem}`;
  let receiptNumber = '';
  const newlyPaidSales: Sale[] = [];

  try {
    await runTransaction(db, async (tx) => {
      const payRef = doc(db, 'customer_payments', paymentDocId);
      const dupSnap = await tx.get(payRef);
      if (dupSnap.exists()) {
        throw new Error('Duplicate payment detected — this receipt has already been recorded.');
      }

      const custRef = doc(db, 'customers', input.customerId);
      const custSnap = await tx.get(custRef);
      if (!custSnap.exists()) throw new Error('Customer not found.');
      const customer = custSnap.data() as Customer;

      const counterRef = doc(db, 'invoice_counters', counterDocId(requireActiveOrgId(), 'receipts'));
      const counterSnap = await tx.get(counterRef);
      const nextNum = counterSnap.exists() ? Number(counterSnap.data().lastNumber || 0) + 1 : 1;
      receiptNumber = `${input.invoiceSettings.receiptPrefix || 'RCP-2026-'}${String(nextNum).padStart(4, '0')}`;

      const saleSnapshots = new Map<string, Sale>();
      for (const alloc of validAllocs) {
        const sSnap = await tx.get(doc(db, 'sales', alloc.saleId));
        if (!sSnap.exists()) throw new Error(`Invoice ${alloc.saleId} not found.`);
        const saleData = { id: sSnap.id, ...(sSnap.data() as Omit<Sale, 'id'>) };
        if (saleData.status !== 'active') throw new Error(`Invoice ${saleData.invoiceNumber} is not active.`);
        if (Number(alloc.amount) > Number(saleData.remainingBalance) + 0.01) {
          throw new Error(
            `Overpayment blocked on ${saleData.invoiceNumber}: entered ₹${alloc.amount}, remaining ₹${saleData.remainingBalance}.`
          );
        }
        saleSnapshots.set(alloc.saleId, saleData);
      }

      let totalAllocated = 0;
      const storedAllocations: PaymentAllocation[] = [];

      for (const alloc of validAllocs) {
        const sale = saleSnapshots.get(alloc.saleId)!;
        const payAmt = Number(Number(alloc.amount).toFixed(2));
        totalAllocated += payAmt;
        const newReceived = Number((Number(sale.amountReceived) + payAmt).toFixed(2));
        const newRemaining = Number(Math.max(0, Number(sale.totalAmount) - newReceived).toFixed(2));
        const newStatus: 'paid' | 'partial' | 'unpaid' =
          newRemaining <= 0.009 ? 'paid' : newReceived > 0 ? 'partial' : 'unpaid';

        tx.update(doc(db, 'sales', sale.id), {
          amountReceived: newReceived,
          remainingBalance: newRemaining,
          paymentStatus: newStatus,
          updatedAt: serverTimestamp(),
        });

        storedAllocations.push({
          docId: sale.id,
          docNumber: sale.invoiceNumber,
          allocatedAmount: payAmt,
        });

        if (newStatus === 'paid' && sale.paymentStatus !== 'paid') {
          newlyPaidSales.push({
            ...sale,
            amountReceived: newReceived,
            remainingBalance: 0,
            paymentStatus: 'paid',
          });
        }
      }

      tx.set(counterRef, {
        orgId: requireActiveOrgId(),
        prefix: (input.invoiceSettings.receiptPrefix || 'RCP-2026-').trim().slice(0, 24) || 'RCP-2026-',
        lastNumber: nextNum,
        fiscalYear: (input.profile.fiscalYear || 'FY 2026-27').trim().slice(0, 20) || 'FY 2026-27',
        updatedAt: serverTimestamp(),
      });

      tx.set(payRef, {
        orgId: requireActiveOrgId(),
        receiptNumber,
        customerId: input.customerId,
        customerName: customer.name,
        paymentDate: input.paymentDate,
        amount: Number(totalAllocated.toFixed(2)),
        paymentMethod: input.paymentMethod,
        referenceNo: (input.referenceNo || '').trim().slice(0, 100),
        remarks: (input.remarks || '').trim().slice(0, 500),
        allocations: storedAllocations,
        idempotencyKey: safeIdem,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
      });

      const updatedOutstanding = Number((Number(customer.currentOutstanding || 0) - totalAllocated).toFixed(2));
      tx.update(custRef, {
        currentOutstanding: updatedOutstanding,
        updatedAt: serverTimestamp(),
      });
    });

    await recordAuditLog({
      action: 'create',
      module: 'customer_payments',
      recordId: paymentDocId,
      summary: `Recorded customer receipt ${receiptNumber}`,
    });

    // Auto-email any newly fully paid invoices if enabled
    if (input.invoiceSettings.autoEmailOnFullPayment) {
      for (const paidSale of newlyPaidSales) {
        if (paidSale.customerEmail) {
          await dispatchInvoiceEmail({
            sale: paidSale,
            profile: input.profile,
            invoiceSettings: input.invoiceSettings,
          });
        }
      }
    }

    return { receiptNumber, newlyPaidSales };
  } catch (err) {
    if (err instanceof Error && (err.message.includes('Duplicate') || err.message.includes('Overpayment') || err.message.includes('positive'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `customer_payments/${paymentDocId}`);
  }
}

// =========================================================================
// Atomic Vendor Payment Disbursement
// =========================================================================
export async function recordVendorPayment(input: {
  vendorId: string;
  paymentDate: string;
  paymentMethod: string;
  referenceNo?: string;
  remarks?: string;
  allocations: Array<{ purchaseId: string; amount: number }>;
  idempotencyKey: string;
  voucherPrefix: string;
  fiscalYear: string;
}): Promise<{ voucherNumber: string }> {
  const actor = getCurrentActor();
  const validAllocs = input.allocations.filter((a) => Number(a.amount) > 0);
  if (validAllocs.length === 0) throw new Error('Enter a positive payment amount against at least one purchase bill.');

  const safeIdem = input.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96);
  const paymentDocId = `vpay_${safeIdem}`;
  let voucherNumber = '';

  try {
    await runTransaction(db, async (tx) => {
      const payRef = doc(db, 'vendor_payments', paymentDocId);
      if ((await tx.get(payRef)).exists()) {
        throw new Error('Duplicate vendor payment detected.');
      }

      const vendorRef = doc(db, 'vendors', input.vendorId);
      const vendorSnap = await tx.get(vendorRef);
      if (!vendorSnap.exists()) throw new Error('Vendor not found.');
      const vendor = vendorSnap.data() as Vendor;

      const counterRef = doc(db, 'invoice_counters', counterDocId(requireActiveOrgId(), 'vouchers'));
      const counterSnap = await tx.get(counterRef);
      const nextNum = counterSnap.exists() ? Number(counterSnap.data().lastNumber || 0) + 1 : 1;
      voucherNumber = `${input.voucherPrefix || 'VCH-2026-'}${String(nextNum).padStart(4, '0')}`;

      const purMap = new Map<string, Purchase>();
      for (const alloc of validAllocs) {
        const pSnap = await tx.get(doc(db, 'purchases', alloc.purchaseId));
        if (!pSnap.exists()) throw new Error(`Purchase ${alloc.purchaseId} not found.`);
        const pData = { id: pSnap.id, ...(pSnap.data() as Omit<Purchase, 'id'>) };
        if (pData.status !== 'active') throw new Error(`Purchase ${pData.grnNumber} is not active.`);
        if (Number(alloc.amount) > Number(pData.remainingBalance) + 0.01) {
          throw new Error(
            `Overpayment blocked on ${pData.grnNumber}: entered ₹${alloc.amount}, payable ₹${pData.remainingBalance}.`
          );
        }
        purMap.set(alloc.purchaseId, pData);
      }

      let totalAllocated = 0;
      const storedAllocations: PaymentAllocation[] = [];

      for (const alloc of validAllocs) {
        const pur = purMap.get(alloc.purchaseId)!;
        const payAmt = Number(Number(alloc.amount).toFixed(2));
        totalAllocated += payAmt;
        const newPaid = Number((Number(pur.amountPaid) + payAmt).toFixed(2));
        const newRem = Number(Math.max(0, Number(pur.totalAmount) - newPaid).toFixed(2));
        const newStatus: 'paid' | 'partial' | 'unpaid' =
          newRem <= 0.009 ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid';

        tx.update(doc(db, 'purchases', pur.id), {
          amountPaid: newPaid,
          remainingBalance: newRem,
          paymentStatus: newStatus,
          updatedAt: serverTimestamp(),
        });

        storedAllocations.push({
          docId: pur.id,
          docNumber: pur.billNumber || pur.grnNumber,
          allocatedAmount: payAmt,
        });
      }

      tx.set(counterRef, {
        orgId: requireActiveOrgId(),
        prefix: (input.voucherPrefix || 'VCH-2026-').trim().slice(0, 24) || 'VCH-2026-',
        lastNumber: nextNum,
        fiscalYear: (input.fiscalYear || 'FY 2026-27').trim().slice(0, 20) || 'FY 2026-27',
        updatedAt: serverTimestamp(),
      });

      tx.set(payRef, {
        orgId: requireActiveOrgId(),
        voucherNumber,
        vendorId: input.vendorId,
        vendorName: vendor.name,
        paymentDate: input.paymentDate,
        amount: Number(totalAllocated.toFixed(2)),
        paymentMethod: input.paymentMethod,
        referenceNo: (input.referenceNo || '').trim().slice(0, 100),
        remarks: (input.remarks || '').trim().slice(0, 500),
        allocations: storedAllocations,
        idempotencyKey: safeIdem,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
      });

      tx.update(vendorRef, {
        currentOutstanding: Number((Number(vendor.currentOutstanding || 0) - totalAllocated).toFixed(2)),
        updatedAt: serverTimestamp(),
      });
    });

    await recordAuditLog({
      action: 'create',
      module: 'vendor_payments',
      recordId: paymentDocId,
      summary: `Recorded vendor payment voucher ${voucherNumber}`,
    });
    return { voucherNumber };
  } catch (err) {
    if (err instanceof Error && (err.message.includes('Duplicate') || err.message.includes('Overpayment') || err.message.includes('positive'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `vendor_payments/${paymentDocId}`);
  }
}

// =========================================================================
// Atomic Worker Entry & Worker Advance / Wage Settlement (No Double-Count!)
// =========================================================================
export async function createWorkerEntry(input: {
  entryDate: string;
  shift?: string;
  workerId: string;
  wageType: 'piece' | 'daily' | 'hourly';
  workDescription: string;
  machine?: string;
  quantity: number;
  unit: string;
  rate: number;
  advancePaid: number;
  amountPaid: number;
  attendance: 'P' | 'A' | 'HD' | 'OT';
  remarks?: string;
}): Promise<string> {
  const actor = getCurrentActor();
  const entryId = genId('wke');

  const qty = Math.max(0, Number(input.quantity || 0));
  const rate = Math.max(0, Number(input.rate || 0));
  const grossAmount = Number((qty * rate).toFixed(2));
  const advancePaid = Math.max(0, Number(input.advancePaid || 0));
  const amountPaid = Math.max(0, Number(input.amountPaid || 0));
  // Net remaining wages = gross - advancePaid - amountPaid (advance deducted ONCE, never twice!)
  const remainingWages = Number((grossAmount - advancePaid - amountPaid).toFixed(2));
  const paymentStatus: 'paid' | 'partial' | 'unpaid' =
    remainingWages <= 0.009 ? 'paid' : advancePaid + amountPaid > 0 ? 'partial' : 'unpaid';

  try {
    await runTransaction(db, async (tx) => {
      const wrkRef = doc(db, 'workers', input.workerId);
      const wrkSnap = await tx.get(wrkRef);
      if (!wrkSnap.exists()) throw new Error('Worker not found.');
      const worker = wrkSnap.data() as Worker;

      tx.set(doc(db, 'worker_entries', entryId), {
        orgId: requireActiveOrgId(),
        entryDate: input.entryDate,
        shift: (input.shift || 'Shift A (Day)').slice(0, 40),
        workerId: input.workerId,
        workerName: worker.name,
        workerCode: worker.code,
        wageType: input.wageType,
        workDescription: input.workDescription.trim().slice(0, 240),
        machine: (input.machine || '').trim().slice(0, 80),
        quantity: qty,
        unit: input.unit.trim().slice(0, 32),
        rate,
        grossAmount,
        advancePaid,
        amountPaid,
        remainingWages,
        paymentStatus,
        attendance: input.attendance,
        status: 'active',
        remarks: (input.remarks || '').trim().slice(0, 500),
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Update worker pendingWages by remainingWages only (advancePaid already offset against grossAmount!)
      tx.update(wrkRef, {
        pendingWages: Number((Number(worker.pendingWages || 0) + remainingWages).toFixed(2)),
        totalAdvances: Number((Number(worker.totalAdvances || 0) + advancePaid).toFixed(2)),
        updatedAt: serverTimestamp(),
      });
    });

    await recordAuditLog({
      action: 'create',
      module: 'workers',
      recordId: entryId,
      summary: `Logged worker entry for ${input.workerId} (Gross ₹${grossAmount}, Advance ₹${advancePaid}, Net ₹${remainingWages})`,
    });
    return entryId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `worker_entries/${entryId}`);
  }
}

export async function reverseWorkerEntry(entryId: string, reason: string) {
  try {
    await runTransaction(db, async (tx) => {
      const eRef = doc(db, 'worker_entries', entryId);
      const eSnap = await tx.get(eRef);
      if (!eSnap.exists()) throw new Error('Worker entry not found.');
      const entry = eSnap.data() as WorkerEntry;
      if (entry.status === 'reversed') throw new Error('Entry is already reversed.');

      const wRef = doc(db, 'workers', entry.workerId);
      const wSnap = await tx.get(wRef);
      if (wSnap.exists()) {
        const w = wSnap.data() as Worker;
        tx.update(wRef, {
          pendingWages: Number((Number(w.pendingWages || 0) - Number(entry.remainingWages || 0)).toFixed(2)),
          totalAdvances: Math.max(0, Number((Number(w.totalAdvances || 0) - Number(entry.advancePaid || 0)).toFixed(2))),
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(eRef, {
        status: 'reversed',
        remarks: `${entry.remarks ? entry.remarks + ' | ' : ''}REVERSED: ${reason || 'Authorized'}`.slice(0, 500),
        updatedAt: serverTimestamp(),
      });
    });

    await recordAuditLog({ action: 'reverse', module: 'workers', recordId: entryId, summary: `Reversed worker entry ${entryId}` });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `worker_entries/${entryId}`);
  }
}

export async function recordWorkerPayment(input: {
  workerId: string;
  paymentDate: string;
  amount: number;
  paymentType: 'wage_settlement' | 'advance';
  paymentMethod: string;
  purpose?: string;
  referenceNo?: string;
  remarks?: string;
  idempotencyKey: string;
}): Promise<{ slipNumber: string }> {
  const actor = getCurrentActor();
  const amt = Number(Number(input.amount || 0).toFixed(2));
  if (amt <= 0) throw new Error('Payment amount must be greater than zero.');

  const safeIdem = input.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96);
  const payId = `wpay_${safeIdem}`;
  let slipNumber = '';

  try {
    await runTransaction(db, async (tx) => {
      const payRef = doc(db, 'worker_payments', payId);
      if ((await tx.get(payRef)).exists()) {
        throw new Error('Duplicate worker slip detected.');
      }

      const wrkRef = doc(db, 'workers', input.workerId);
      const wrkSnap = await tx.get(wrkRef);
      if (!wrkSnap.exists()) throw new Error('Worker not found.');
      const worker = wrkSnap.data() as Worker;

      const counterRef = doc(db, 'invoice_counters', counterDocId(requireActiveOrgId(), 'worker_slips'));
      const counterSnap = await tx.get(counterRef);
      const nextNum = counterSnap.exists() ? Number(counterSnap.data().lastNumber || 0) + 1 : 1;
      const prefix = input.paymentType === 'advance' ? 'ADV-' : 'WAG-';
      slipNumber = `${prefix}${String(nextNum).padStart(4, '0')}`;

      tx.set(counterRef, {
        orgId: requireActiveOrgId(),
        prefix: 'SLP-',
        lastNumber: nextNum,
        fiscalYear: 'FY 2026-27',
        updatedAt: serverTimestamp(),
      });

      tx.set(payRef, {
        orgId: requireActiveOrgId(),
        slipNumber,
        workerId: input.workerId,
        workerName: worker.name,
        paymentDate: input.paymentDate,
        amount: amt,
        paymentType: input.paymentType,
        paymentMethod: input.paymentMethod || 'Cash',
        purpose: (input.purpose || (input.paymentType === 'advance' ? 'Khoraki / Advance' : 'Wage Settlement')).slice(0, 160),
        referenceNo: (input.referenceNo || '').trim().slice(0, 100),
        remarks: (input.remarks || '').trim().slice(0, 500),
        idempotencyKey: safeIdem,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
      });

      // Deduct from pendingWages cleanly; if advance, also increment totalAdvances for clear visibility
      const newPending = Number((Number(worker.pendingWages || 0) - amt).toFixed(2));
      const newAdvances =
        input.paymentType === 'advance'
          ? Number((Number(worker.totalAdvances || 0) + amt).toFixed(2))
          : Number(worker.totalAdvances || 0);

      tx.update(wrkRef, {
        pendingWages: newPending,
        totalAdvances: newAdvances,
        updatedAt: serverTimestamp(),
      });
    });

    await recordAuditLog({
      action: 'create',
      module: 'workers',
      recordId: payId,
      summary: `Issued worker ${input.paymentType} slip ${slipNumber} (₹${amt})`,
    });
    return { slipNumber };
  } catch (err) {
    if (err instanceof Error && err.message.includes('Duplicate')) throw err;
    handleFirestoreError(err, OperationType.CREATE, `worker_payments/${payId}`);
  }
}

// =========================================================================
// Optional Admin-Only Sample Test Data Seeder (Never runs automatically)
// =========================================================================
export async function seedSampleTestData(profile: BusinessProfileSettings, invoiceSettings: InvoiceSettings) {
  const existingProducts = await getDocs(query(collection(db, 'products'), where('orgId', '==', requireActiveOrgId())));
  if (existingProducts.size > 0) {
    throw new Error('Workspace already has live records. Test data seeder only runs on an empty catalog.');
  }

  const v1 = await createVendor({
    name: 'Gujarat Kraft Paper Mills Ltd. (Vapi)',
    phone: '+91 98251 44110',
    email: 'dispatch@gujaratkraft.in',
    address: 'GIDC Phase III, Vapi, Gujarat',
    gstin: '24AAACG8819Q1ZP',
    openingBalance: 0,
    notes: 'Primary kraft reel supplier',
  });
  const v2 = await createVendor({
    name: 'Saurashtra Polymer & Starch Corp.',
    phone: '+91 98980 77234',
    email: 'sales@saurashtrapolymer.in',
    address: 'Metoda GIDC, Rajkot, Gujarat',
    gstin: '24AABCS9122K1Z4',
    openingBalance: 0,
    notes: 'Resin and corrugation gum supplier',
  });

  const c1 = await createCustomer({
    name: 'Shreeji Agro Exports Pvt. Ltd.',
    phone: '+91 98252 66100',
    email: 'accounts@shreejiagro.in',
    address: 'Naroda GIDC, Ahmedabad, Gujarat',
    gstin: '24AABCS3312M1Z8',
    openingBalance: 0,
    creditLimit: 500000,
    notes: '15-day credit terms',
  });
  const c2 = await createCustomer({
    name: 'Banas Dairy Packaging Hub',
    phone: '+91 99099 55123',
    email: 'procurement@banaspackaging.in',
    address: 'Palanpur Highway, Banaskantha, Gujarat',
    gstin: '24AAACB7781E1Z2',
    openingBalance: 0,
    creditLimit: 800000,
  });

  const p1 = await createProduct({
    name: 'Kraft Paper Reel 180 GSM (BF 22)',
    sku: 'KPR-180-22',
    hsn: '48041100',
    category: 'Kraft Paper Reels',
    unit: 'KG',
    purchasePrice: 38,
    sellingPrice: 46,
    gstRate: 12,
    openingStock: 2500,
    minStock: 1000,
  });
  const p2 = await createProduct({
    name: '5-Ply Master Export Carton Box',
    sku: 'BOX-5PLY-EXP',
    hsn: '48191010',
    category: 'Finished Packaging',
    unit: 'Pieces',
    purchasePrice: 42,
    sellingPrice: 58,
    gstRate: 18,
    openingStock: 4200,
    minStock: 1500,
  });
  const p3 = await createProduct({
    name: 'Industrial Starch Corn Powder',
    sku: 'STR-CORN-B',
    hsn: '11081200',
    category: 'Adhesives & Starch',
    unit: 'KG',
    purchasePrice: 28,
    sellingPrice: 36,
    gstRate: 5,
    openingStock: 420,
    minStock: 500,
  });

  const w1 = await createWorker({
    code: 'WRK-104',
    name: 'Dilipbhai Rathod',
    phone: '+91 97250 11044',
    wageType: 'piece',
    defaultRate: 0.85,
    skillLevel: 'Skilled Operator',
  });
  const w2 = await createWorker({
    code: 'WRK-088',
    name: 'Manilal Vaghela',
    phone: '+91 97250 11088',
    wageType: 'piece',
    defaultRate: 1.2,
    skillLevel: 'Master Technician',
  });

  const today = todayISO();
  await createPurchaseTransaction({
    purchaseDate: today,
    vendorId: v1,
    billNumber: 'GKPM/26-27/1104',
    truckNo: 'GJ-12-BV-7821',
    transporter: 'Shrinath Roadlines',
    lrNumber: 'SRL-99214',
    freight: 4500,
    paymentStatus: 'partial',
    amountPaid: 150000,
    paymentMethod: 'Bank Transfer (NEFT/RTGS)',
    remarks: 'Inward test consignment',
    grnPrefix: invoiceSettings.grnPrefix,
    fiscalYear: profile.fiscalYear,
    items: [
      { productId: p1, quantity: 6, unit: 'Ton', rate: 38000, gstRate: 12, batchNo: 'KP-26-01' },
    ],
  });

  await createPurchaseTransaction({
    purchaseDate: today,
    vendorId: v2,
    billNumber: 'SPSC/26-27/0419',
    freight: 1200,
    paymentStatus: 'unpaid',
    amountPaid: 0,
    paymentMethod: 'Bank Transfer (NEFT/RTGS)',
    grnPrefix: invoiceSettings.grnPrefix,
    fiscalYear: profile.fiscalYear,
    items: [
      { productId: p3, quantity: 800, unit: 'KG', rate: 28, gstRate: 5, batchNo: 'ST-204' },
    ],
  });

  await createSaleTransaction({
    saleDate: today,
    dueDate: today,
    customerId: c1,
    vehicleNo: 'GJ-01-HT-4410',
    paymentTermsDays: 15,
    discount: 1000,
    paymentStatus: 'partial',
    amountReceived: 50000,
    paymentMethod: 'UPI',
    remarks: 'Test dispatch batch 01',
    invoiceSettings,
    profile,
    items: [
      { productId: p2, quantity: 1500, unit: 'Pieces', rate: 58, gstRate: 18 },
      { productId: p1, quantity: 500, unit: 'KG', rate: 46, gstRate: 12 },
    ],
  });

  await createSaleTransaction({
    saleDate: today,
    dueDate: today,
    customerId: c2,
    paymentTermsDays: 15,
    discount: 0,
    paymentStatus: 'paid',
    amountReceived: 68440,
    paymentMethod: 'Bank Transfer (NEFT/RTGS)',
    invoiceSettings,
    profile,
    items: [
      { productId: p2, quantity: 1000, unit: 'Pieces', rate: 58, gstRate: 18 },
    ],
  });

  await createWorkerEntry({
    entryDate: today,
    shift: 'Shift A (Day)',
    workerId: w1,
    wageType: 'piece',
    workDescription: '5-Ply Master Carton Pasting & Stitching',
    machine: 'Corrugation Line 02',
    quantity: 1400,
    unit: 'Pieces',
    rate: 0.85,
    advancePaid: 200,
    amountPaid: 0,
    attendance: 'P',
  });

  await createWorkerEntry({
    entryDate: today,
    shift: 'Shift A (Day)',
    workerId: w2,
    wageType: 'piece',
    workDescription: 'Kraft Slitting & Roll Cutting',
    machine: 'Slitter-Rewinder M01',
    quantity: 2200,
    unit: 'KG',
    rate: 1.2,
    advancePaid: 0,
    amountPaid: 0,
    attendance: 'P',
  });
}
