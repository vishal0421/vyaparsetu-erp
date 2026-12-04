import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, mapFirebaseAuthError, OperationType } from '../firebase';
import { createTranslator } from '../i18n/translations';
import {
  createDefaultRolesForOrg,
  createEmptyBusinessProfile,
  DEFAULT_FIELD_CONFIG,
  DEFAULT_INVOICE_SETTINGS,
  DEFAULT_MASTERS_CONFIG,
  DEFAULT_NOTIFICATION_SETTINGS,
} from '../services/defaults';
import {
  ensureSystemBootstrap,
  roleDocId,
  setActiveOrgId,
  updateUserAccount,
} from '../services/erpService';
import type {
  ActionKey,
  AuditLog,
  BusinessDoc,
  BusinessProfileSettings,
  Customer,
  CustomerPayment,
  EmailJob,
  EntriesSubTab,
  FieldConfigMap,
  FieldRule,
  InventoryMovement,
  InvoiceSettings,
  Language,
  MastersConfigSettings,
  MastersSubTab,
  ModuleKey,
  NotificationSettings,
  PrimaryNav,
  Product,
  Purchase,
  RoleDoc,
  Sale,
  SensitiveRules,
  ThemeMode,
  UserInvite,
  UserProfile,
  Vendor,
  VendorPayment,
  Worker,
  WorkerEntry,
  WorkerPayment,
} from '../types';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

const REDIRECT_FLAG_KEY = 'vyaparsetu_google_redirect_pending';
const REDIRECT_TTL_MS = 2 * 60 * 1000;

interface AppContextValue {
  // Auth & User
  firebaseUser: FirebaseUser | null;
  authLoading: boolean;
  authError: string;
  clearAuthError: () => void;
  profileError: string;
  retryBootstrap: () => Promise<void>;
  userProfile: UserProfile | null;
  activeRole: RoleDoc | null;
  isSuperAdmin: boolean;
  isBusinessAdmin: boolean;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithGoogleRedirect: () => Promise<void>;
  signInWithEmail: (email: string, pass: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, pass: string) => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthUser: () => Promise<void>;
  logout: () => Promise<void>;
  // Multi-Business Context
  businesses: BusinessDoc[];
  invites: UserInvite[];
  activeBusinessId: string;
  activeBusiness: BusinessDoc | null;
  businessLoading: boolean;
  legacyMainDetected: boolean;
  selectBusiness: (businessId: string) => void;
  // Permissions
  can: (module: ModuleKey, action: ActionKey) => boolean;
  hideSensitive: (rule: keyof SensitiveRules) => boolean;
  getFieldRule: (key: string) => FieldRule;
  // Navigation
  activeNav: PrimaryNav;
  setActiveNav: (nav: PrimaryNav) => void;
  entriesTab: EntriesSubTab;
  setEntriesTab: (tab: EntriesSubTab) => void;
  mastersTab: MastersSubTab;
  setMastersTab: (tab: MastersSubTab) => void;
  // Locale & Theme
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: string, fallback?: string) => string;
  theme: ThemeMode;
  toggleTheme: () => void;
  // Toasts
  toasts: ToastMessage[];
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
  dismissToast: (id: string) => void;
  // Live Firestore Data
  dataLoading: boolean;
  roles: RoleDoc[];
  users: UserProfile[];
  businessProfile: BusinessProfileSettings;
  invoiceSettings: InvoiceSettings;
  notificationSettings: NotificationSettings;
  fieldConfig: FieldConfigMap;
  mastersConfig: MastersConfigSettings;
  vendors: Vendor[];
  customers: Customer[];
  products: Product[];
  workers: Worker[];
  purchases: Purchase[];
  sales: Sale[];
  customerPayments: CustomerPayment[];
  vendorPayments: VendorPayment[];
  workerEntries: WorkerEntry[];
  workerPayments: WorkerPayment[];
  inventoryMovements: InventoryMovement[];
  emailJobs: EmailJob[];
  auditLogs: AuditLog[];
  serverHealth: { ok: boolean; emailConfigured: boolean; missingEmailVars: string[] } | null;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [profileError, setProfileError] = useState('');
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  const [businesses, setBusinesses] = useState<BusinessDoc[]>([]);
  const [invites, setInvites] = useState<UserInvite[]>([]);
  const [selectedBusinessId, setSelectedBusinessId] = useState<string>('');
  const [activeBusinessDoc, setActiveBusinessDoc] = useState<BusinessDoc | null>(null);
  const [businessLoading, setBusinessLoading] = useState(false);
  const [legacyMainDetected, setLegacyMainDetected] = useState(false);

  const [activeNav, setActiveNav] = useState<PrimaryNav>('dashboard');
  const [entriesTab, setEntriesTab] = useState<EntriesSubTab>('sales');
  const [mastersTab, setMastersTab] = useState<MastersSubTab>('products');

  const [lang, setLangState] = useState<Language>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('vyaparsetu_lang') : null;
    return saved === 'gu' ? 'gu' : 'en';
  });

  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('vyaparsetu_theme') : null;
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [dataLoading, setDataLoading] = useState(false);

  // Live collections (scoped strictly to authorized business / platform)
  const [roles, setRoles] = useState<RoleDoc[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfileSettings>(createEmptyBusinessProfile);
  const [invoiceSettings, setInvoiceSettings] = useState<InvoiceSettings>(DEFAULT_INVOICE_SETTINGS);
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(DEFAULT_NOTIFICATION_SETTINGS);
  const [fieldConfig, setFieldConfig] = useState<FieldConfigMap>(DEFAULT_FIELD_CONFIG);
  const [mastersConfig, setMastersConfig] = useState<MastersConfigSettings>(DEFAULT_MASTERS_CONFIG);

  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [customerPayments, setCustomerPayments] = useState<CustomerPayment[]>([]);
  const [vendorPayments, setVendorPayments] = useState<VendorPayment[]>([]);
  const [workerEntries, setWorkerEntries] = useState<WorkerEntry[]>([]);
  const [workerPayments, setWorkerPayments] = useState<WorkerPayment[]>([]);
  const [inventoryMovements, setInventoryMovements] = useState<InventoryMovement[]>([]);
  const [emailJobs, setEmailJobs] = useState<EmailJob[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [serverHealth, setServerHealth] = useState<{ ok: boolean; emailConfigured: boolean; missingEmailVars: string[] } | null>(null);

  const notify = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 5000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearBusinessState = useCallback(() => {
    setActiveOrgId('');
    setSelectedBusinessId('');
    setActiveBusinessDoc(null);
    setBusinessLoading(false);
    setLegacyMainDetected(false);
    setRoles([]);
    setBusinessProfile(createEmptyBusinessProfile());
    setInvoiceSettings(DEFAULT_INVOICE_SETTINGS);
    setNotificationSettings(DEFAULT_NOTIFICATION_SETTINGS);
    setFieldConfig(DEFAULT_FIELD_CONFIG);
    setMastersConfig(DEFAULT_MASTERS_CONFIG);
    setVendors([]);
    setCustomers([]);
    setProducts([]);
    setWorkers([]);
    setPurchases([]);
    setSales([]);
    setCustomerPayments([]);
    setVendorPayments([]);
    setWorkerEntries([]);
    setWorkerPayments([]);
    setInventoryMovements([]);
    setEmailJobs([]);
  }, []);

  const clearAllSessionState = useCallback(() => {
    clearBusinessState();
    setBusinesses([]);
    setInvites([]);
    setUsers([]);
    setAuditLogs([]);
    setActiveNav('dashboard');
  }, [clearBusinessState]);

  // Sync HTML lang & dark theme class
  useEffect(() => {
    document.documentElement.lang = lang;
    window.localStorage.setItem('vyaparsetu_lang', lang);
  }, [lang]);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    window.localStorage.setItem('vyaparsetu_theme', theme);
  }, [theme]);

  // Check Express backend health
  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => setServerHealth(data))
      .catch(() => setServerHealth(null));
  }, []);

  const setLang = useCallback(
    (nextLang: Language) => {
      setLangState(nextLang);
      if (firebaseUser && userProfile && firebaseUser.emailVerified) {
        updateUserAccount(firebaseUser.uid, { language: nextLang }, false).catch(() => {});
      }
    },
    [firebaseUser, userProfile]
  );

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const t = useMemo(() => createTranslator(lang), [lang]);
  const clearAuthError = useCallback(() => setAuthError(''), []);

  const loadUserProfile = useCallback(
    async (user: FirebaseUser) => {
      setProfileError('');
      try {
        const profile = await ensureSystemBootstrap(
          user.uid,
          user.email || '',
          user.displayName || user.email?.split('@')[0] || 'User'
        );
        setUserProfile(profile);
        if (profile.language === 'en' || profile.language === 'gu') {
          setLangState(profile.language);
        }
      } catch (err) {
        console.error('Profile bootstrap failed:', err);
        const msg = err instanceof Error ? err.message : 'Failed to initialize user profile.';
        setProfileError(msg);
        notify('error', msg);
      }
    },
    [notify]
  );

  // Process any pending OAuth redirect result once on mount (prevents blank page / redirect loops)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const pendingRaw = typeof window !== 'undefined' ? window.sessionStorage.getItem(REDIRECT_FLAG_KEY) : null;
        const result = await getRedirectResult(auth);
        if (typeof window !== 'undefined') {
          window.sessionStorage.removeItem(REDIRECT_FLAG_KEY);
        }
        if (result?.user && typeof window !== 'undefined' && window.location.search.includes('state=')) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
        if (!result && pendingRaw && !cancelled && !auth.currentUser) {
          const ts = Number(pendingRaw || 0);
          if (Date.now() - ts < REDIRECT_TTL_MS) {
            setAuthError(
              lang === 'gu'
                ? 'Google Redirect સાઇન-ઇન પૂર્ણ થયું નથી. ખાતરી કરો કે વર્તમાન ડોમેન Firebase Authorized domains માં ઉમેરેલ છે, અથવા પોપઅપ સાઇન-ઇન અજમાવો.'
                : `Google Redirect sign-in did not complete. Ensure "${window.location.hostname}" is added in Firebase Console → Authorized domains, or try popup sign-in.`
            );
          }
        }
      } catch (err) {
        if (typeof window !== 'undefined') {
          window.sessionStorage.removeItem(REDIRECT_FLAG_KEY);
        }
        if (!cancelled) {
          const mapped = mapFirebaseAuthError(err, lang);
          setAuthError(mapped.message);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [lang]);

  // Auth listener (clears stale business state on account switch / sign-out)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      clearAllSessionState();
      setFirebaseUser(user);
      setProfileError('');

      if (!user) {
        setUserProfile(null);
        setAuthLoading(false);
        return;
      }
      if (!user.emailVerified) {
        setUserProfile(null);
        setAuthLoading(false);
        return;
      }

      setAuthLoading(true);
      await loadUserProfile(user);
      setAuthLoading(false);
    });
    return () => unsub();
  }, [clearAllSessionState, loadUserProfile]);

  const retryBootstrap = useCallback(async () => {
    if (!auth.currentUser) return;
    setAuthLoading(true);
    await loadUserProfile(auth.currentUser);
    setAuthLoading(false);
  }, [loadUserProfile]);

  // Trusted Role Resolution (never stored in editable localStorage)
  const isSuperAdmin = Boolean(
    userProfile?.active &&
      (userProfile.platformRole === 'super_admin' || userProfile.roleId === 'super_admin')
  );

  const isBusinessAdmin = Boolean(
    userProfile?.active &&
      !isSuperAdmin &&
      (userProfile.platformRole === 'business_admin' || userProfile.roleId === 'admin')
  );

  const isAdmin = isSuperAdmin || isBusinessAdmin;

  // Authorized Business Association
  const activeBusinessId = useMemo(() => {
    if (!firebaseUser || !firebaseUser.emailVerified || !userProfile?.active) return '';
    if (isSuperAdmin) return selectedBusinessId;
    return (userProfile.businessId || '').trim();
  }, [firebaseUser, userProfile, isSuperAdmin, selectedBusinessId]);

  const selectBusiness = useCallback(
    (bizId: string) => {
      clearBusinessState();
      setSelectedBusinessId(bizId.trim());
      setActiveNav('dashboard');
    },
    [clearBusinessState]
  );

  // Sync imperative service orgId with authorized activeBusinessId
  useEffect(() => {
    setActiveOrgId(activeBusinessId);
  }, [activeBusinessId]);

  // Listen to live user profile changes so approvals / business reassignments apply immediately
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    const unsub = onSnapshot(doc(db, 'users', firebaseUser.uid), (snap) => {
      if (snap.exists()) {
        const data = snap.data() as UserProfile;
        setUserProfile((prev) => ({
          ...prev,
          ...data,
          platformRole: data.platformRole || (data.roleId === 'admin' ? 'business_admin' : 'staff'),
          businessId:
            data.businessId !== undefined
              ? data.businessId
              : data.orgId && data.orgId !== 'pending' && data.orgId !== 'platform'
              ? data.orgId
              : '',
        }));
      }
    });
    return () => unsub();
  }, [firebaseUser?.uid, firebaseUser?.emailVerified]);

  // Platform & Business Directory Subscriptions
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified || !userProfile?.active) {
      setBusinesses([]);
      setInvites([]);
      setUsers([]);
      setAuditLogs([]);
      setActiveBusinessDoc(null);
      return;
    }

    const unsubs: Array<() => void> = [];

    if (isSuperAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'businesses'),
          (snap) => {
            const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BusinessDoc, 'id'>) }));
            list.sort((a, b) => a.businessName.localeCompare(b.businessName));
            setBusinesses(list);
          },
          () => {}
        )
      );

      // Check if legacy 'main' workspace records exist without a businesses/main doc
      Promise.all([
        getDoc(doc(db, 'businesses', 'main')),
        getDoc(doc(db, 'business_settings', 'profile')),
      ])
        .then(([bizMain, legacyProfile]) => {
          setLegacyMainDetected(!bizMain.exists() && legacyProfile.exists());
        })
        .catch(() => {});

      unsubs.push(
        onSnapshot(
          collection(db, 'users'),
          (snap) => setUsers(snap.docs.map((d) => d.data() as UserProfile)),
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'user_invites'),
          (snap) => {
            setInvites(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserInvite, 'id'>) })));
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'audit_logs'),
          (snap) => {
            const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }));
            list.sort((a, b) => {
              const at = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
              const bt = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
              return bt - at;
            });
            setAuditLogs(list);
          },
          () => {}
        )
      );
    } else if (activeBusinessId) {
      setBusinessLoading((prev) => (activeBusinessDoc?.id === activeBusinessId ? prev : true));
      unsubs.push(
        onSnapshot(
          doc(db, 'businesses', activeBusinessId),
          (snap) => {
            setActiveBusinessDoc(
              snap.exists() ? { id: snap.id, ...(snap.data() as Omit<BusinessDoc, 'id'>) } : null
            );
            setBusinessLoading(false);
          },
          () => setBusinessLoading(false)
        )
      );

      if (isBusinessAdmin) {
        unsubs.push(
          onSnapshot(
            query(collection(db, 'users'), where('businessId', '==', activeBusinessId)),
            (snap) => setUsers(snap.docs.map((d) => d.data() as UserProfile)),
            () => {}
          )
        );
        unsubs.push(
          onSnapshot(
            query(collection(db, 'user_invites'), where('businessId', '==', activeBusinessId)),
            (snap) => {
              setInvites(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserInvite, 'id'>) })));
            },
            () => {}
          )
        );
        unsubs.push(
          onSnapshot(
            query(collection(db, 'audit_logs'), where('orgId', '==', activeBusinessId)),
            (snap) => {
              const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }));
              list.sort((a, b) => {
                const at = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
                const bt = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
                return bt - at;
              });
              setAuditLogs(list);
            },
            () => {}
          )
        );
      }
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser?.uid, firebaseUser?.emailVerified, userProfile?.active, isSuperAdmin, isBusinessAdmin, activeBusinessId]);

  const activeBusiness = useMemo(() => {
    if (!activeBusinessId) return null;
    if (isSuperAdmin) {
      return businesses.find((b) => b.id === activeBusinessId) || activeBusinessDoc;
    }
    return activeBusinessDoc;
  }, [activeBusinessId, isSuperAdmin, businesses, activeBusinessDoc]);

  const activeRole = useMemo(() => {
    if (!userProfile) return null;
    if (isSuperAdmin || isBusinessAdmin) {
      const bizRoles = roles.length > 0 ? roles : createDefaultRolesForOrg(activeBusinessId);
      return (
        bizRoles.find((r) => r.roleKey === 'admin' || r.id === 'admin' || r.id === roleDocId(activeBusinessId, 'admin')) ||
        bizRoles[0] ||
        null
      );
    }
    const fallbackRoles = roles.length > 0 ? roles : createDefaultRolesForOrg(activeBusinessId);
    return (
      fallbackRoles.find(
        (r) =>
          r.roleKey === userProfile.roleId ||
          r.id === userProfile.roleId ||
          r.id === roleDocId(activeBusinessId, userProfile.roleId)
      ) || null
    );
  }, [roles, userProfile, isSuperAdmin, isBusinessAdmin, activeBusinessId]);

  const can = useCallback(
    (module: ModuleKey, action: ActionKey): boolean => {
      if (!userProfile?.active) return false;
      if (isAdmin) return true;
      return Boolean(activeRole?.modules?.[module]?.[action]);
    },
    [userProfile, isAdmin, activeRole]
  );

  const hideSensitive = useCallback(
    (rule: keyof SensitiveRules): boolean => {
      if (isAdmin) return false;
      return Boolean(activeRole?.sensitiveRules?.[rule]);
    },
    [isAdmin, activeRole]
  );

  const getFieldRule = useCallback(
    (key: string): FieldRule => {
      const roleOverride = activeRole?.fieldOverrides?.[key];
      if (roleOverride) return roleOverride;
      return fieldConfig[key] || { visible: true, required: false, editable: true, defaultValue: '' };
    },
    [activeRole, fieldConfig]
  );

  const activeBusinessRef = useRef(activeBusiness);
  useEffect(() => {
    activeBusinessRef.current = activeBusiness;
  }, [activeBusiness]);

  const canLoadBusinessData = Boolean(
    firebaseUser &&
      firebaseUser.emailVerified &&
      userProfile?.active &&
      activeBusinessId &&
      (isSuperAdmin || activeBusiness?.setupCompleted)
  );

  // Primitive permission booleans prevent Firestore listener teardown loops when roles refresh
  const canSubVendors = can('masters', 'view') || can('purchases', 'view') || can('vendor_payments', 'view');
  const canSubCustomers = can('masters', 'view') || can('sales', 'view') || can('customer_payments', 'view');
  const canSubWorkers = can('masters', 'view') || can('workers', 'view');
  const canSubPurchases = can('purchases', 'view');
  const canSubSales = can('sales', 'view');
  const canSubCustomerPayments = can('customer_payments', 'view');
  const canSubVendorPayments = can('vendor_payments', 'view');

  // Core Business-Scoped Firestore Listeners (roles, settings, products, movements, email queue)
  useEffect(() => {
    if (!canLoadBusinessData) {
      setRoles([]);
      setBusinessProfile(createEmptyBusinessProfile());
      setInvoiceSettings(DEFAULT_INVOICE_SETTINGS);
      setNotificationSettings(DEFAULT_NOTIFICATION_SETTINGS);
      setFieldConfig(DEFAULT_FIELD_CONFIG);
      setMastersConfig(DEFAULT_MASTERS_CONFIG);
      setProducts([]);
      setInventoryMovements([]);
      setEmailJobs([]);
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    let active = true;
    const fallbackTimer = setTimeout(() => {
      if (active) setDataLoading(false);
    }, 2500);
    const unsubs: Array<() => void> = [];

    const subscribeCore = <T extends { id: string }>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      sortField?: string
    ) => {
      const q = query(collection(db, colName), where('orgId', '==', activeBusinessId));
      const u = onSnapshot(
        q,
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
          if (sortField) {
            list.sort((a, b) => {
              const av = String((a as Record<string, unknown>)[sortField] || '');
              const bv = String((b as Record<string, unknown>)[sortField] || '');
              return bv.localeCompare(av);
            });
          }
          setter(list);
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, colName);
          } catch {
            // logged cleanly
          }
        }
      );
      unsubs.push(u);
    };

    subscribeCore<RoleDoc>('roles', setRoles);
    subscribeCore<Product>('products', setProducts, 'name');
    subscribeCore<InventoryMovement>('inventory_movements', setInventoryMovements, 'movementDate');
    subscribeCore<EmailJob>('email_jobs', setEmailJobs, 'invoiceNumber');

    const settingsUnsub = onSnapshot(
      query(collection(db, 'business_settings'), where('orgId', '==', activeBusinessId)),
      (snap) => {
        const currentBiz = activeBusinessRef.current;
        if (snap.empty && currentBiz) {
          setBusinessProfile({
            ...createEmptyBusinessProfile(),
            businessName: currentBiz.businessName || '',
            legalName: currentBiz.legalName || '',
            businessNameGu: currentBiz.businessNameGu || '',
            hasGstin: Boolean(currentBiz.hasGstin),
            gstin: currentBiz.gstin || '',
            address: currentBiz.address || '',
            phone: currentBiz.phone || '',
            email: currentBiz.email || '',
            logoUrl: currentBiz.logoUrl || '',
            fiscalYear: currentBiz.fiscalYear || createEmptyBusinessProfile().fiscalYear,
          });
        }
        snap.docs.forEach((d) => {
          const sec = d.data().section as string;
          const payload = d.data().data as Record<string, unknown>;
          if (sec === 'profile') {
            setBusinessProfile({ ...createEmptyBusinessProfile(), ...(payload as Partial<BusinessProfileSettings>) });
          }
          if (sec === 'invoice') setInvoiceSettings({ ...DEFAULT_INVOICE_SETTINGS, ...(payload as Partial<InvoiceSettings>) });
          if (sec === 'notifications') {
            setNotificationSettings({ ...DEFAULT_NOTIFICATION_SETTINGS, ...(payload as Partial<NotificationSettings>) });
          }
          if (sec === 'fields') setFieldConfig({ ...DEFAULT_FIELD_CONFIG, ...(payload as FieldConfigMap) });
          if (sec === 'masters_config') {
            setMastersConfig({ ...DEFAULT_MASTERS_CONFIG, ...(payload as Partial<MastersConfigSettings>) });
          }
        });
        clearTimeout(fallbackTimer);
        if (active) setDataLoading(false);
      },
      (err) => {
        clearTimeout(fallbackTimer);
        if (active) setDataLoading(false);
        try {
          handleFirestoreError(err, OperationType.LIST, 'business_settings');
        } catch {
          // logged
        }
      }
    );
    unsubs.push(settingsUnsub);

    return () => {
      active = false;
      clearTimeout(fallbackTimer);
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser?.uid, canLoadBusinessData, activeBusinessId]);

  // Permission-Scoped Operational Collections (keyed strictly by stable boolean flags)
  useEffect(() => {
    if (!canLoadBusinessData) {
      setVendors([]);
      setCustomers([]);
      setWorkers([]);
      setPurchases([]);
      setSales([]);
      setCustomerPayments([]);
      setVendorPayments([]);
      setWorkerEntries([]);
      setWorkerPayments([]);
      return;
    }

    const unsubs: Array<() => void> = [];
    const subscribeOrg = <T extends { id: string }>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      sortField?: string
    ) => {
      const q = query(collection(db, colName), where('orgId', '==', activeBusinessId));
      const u = onSnapshot(
        q,
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
          if (sortField) {
            list.sort((a, b) => {
              const av = String((a as Record<string, unknown>)[sortField] || '');
              const bv = String((b as Record<string, unknown>)[sortField] || '');
              return bv.localeCompare(av);
            });
          }
          setter(list);
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, colName);
          } catch {
            // logged cleanly
          }
        }
      );
      unsubs.push(u);
    };

    if (canSubVendors) subscribeOrg<Vendor>('vendors', setVendors, 'name');
    else setVendors([]);

    if (canSubCustomers) subscribeOrg<Customer>('customers', setCustomers, 'name');
    else setCustomers([]);

    if (canSubWorkers) {
      subscribeOrg<Worker>('workers', setWorkers, 'name');
      subscribeOrg<WorkerEntry>('worker_entries', setWorkerEntries, 'entryDate');
      subscribeOrg<WorkerPayment>('worker_payments', setWorkerPayments, 'paymentDate');
    } else {
      setWorkers([]);
      setWorkerEntries([]);
      setWorkerPayments([]);
    }

    if (canSubPurchases) subscribeOrg<Purchase>('purchases', setPurchases, 'purchaseDate');
    else setPurchases([]);

    if (canSubSales) subscribeOrg<Sale>('sales', setSales, 'saleDate');
    else setSales([]);

    if (canSubCustomerPayments) subscribeOrg<CustomerPayment>('customer_payments', setCustomerPayments, 'paymentDate');
    else setCustomerPayments([]);

    if (canSubVendorPayments) subscribeOrg<VendorPayment>('vendor_payments', setVendorPayments, 'paymentDate');
    else setVendorPayments([]);

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [
    firebaseUser?.uid,
    canLoadBusinessData,
    activeBusinessId,
    canSubVendors,
    canSubCustomers,
    canSubWorkers,
    canSubPurchases,
    canSubSales,
    canSubCustomerPayments,
    canSubVendorPayments,
  ]);

  // Auth methods (robust desktop popup + safe mobile/blocked redirect fallback)
  const signInWithGoogle = async () => {
    setAuthError('');
    await setPersistence(auth, browserLocalPersistence).catch(() => {});
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const mapped = mapFirebaseAuthError(err, lang);
      if (mapped.shouldFallbackToRedirect && typeof window !== 'undefined') {
        const pendingRaw = window.sessionStorage.getItem(REDIRECT_FLAG_KEY);
        const recentAttempt = pendingRaw && Date.now() - Number(pendingRaw) < REDIRECT_TTL_MS;
        if (!recentAttempt) {
          window.sessionStorage.setItem(REDIRECT_FLAG_KEY, String(Date.now()));
          await signInWithRedirect(auth, googleProvider);
          return;
        }
      }
      setAuthError(mapped.message);
      throw new Error(mapped.message);
    }
  };

  const signInWithGoogleRedirect = async () => {
    setAuthError('');
    await setPersistence(auth, browserLocalPersistence).catch(() => {});
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(REDIRECT_FLAG_KEY, String(Date.now()));
    }
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem(REDIRECT_FLAG_KEY);
      }
      const mapped = mapFirebaseAuthError(err, lang);
      setAuthError(mapped.message);
      throw new Error(mapped.message);
    }
  };

  const signInWithEmail = async (email: string, pass: string) => {
    setAuthError('');
    await setPersistence(auth, browserLocalPersistence).catch(() => {});
    try {
      await signInWithEmailAndPassword(auth, email.trim(), pass);
    } catch (err) {
      const mapped = mapFirebaseAuthError(err, lang);
      throw new Error(mapped.message);
    }
  };

  const signUpWithEmail = async (name: string, email: string, pass: string) => {
    setAuthError('');
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), pass);
      if (name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim() });
      }
      await sendEmailVerification(cred.user);
    } catch (err) {
      const mapped = mapFirebaseAuthError(err, lang);
      throw new Error(mapped.message);
    }
  };

  const sendResetEmail = async (email: string) => {
    setAuthError('');
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      const mapped = mapFirebaseAuthError(err, lang);
      throw new Error(mapped.message);
    }
  };

  const resendVerificationEmail = async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const refreshAuthUser = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    const refreshed = auth.currentUser;
    setFirebaseUser(refreshed ? ({ ...refreshed } as FirebaseUser) : null);
    if (refreshed?.emailVerified) {
      await loadUserProfile(refreshed);
    }
  };

  const logout = async () => {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(REDIRECT_FLAG_KEY);
    }
    await signOut(auth);
    setUserProfile(null);
    setProfileError('');
    setAuthError('');
    clearAllSessionState();
  };

  const value: AppContextValue = {
    firebaseUser,
    authLoading,
    authError,
    clearAuthError,
    profileError,
    retryBootstrap,
    userProfile,
    activeRole,
    isSuperAdmin,
    isBusinessAdmin,
    isAdmin,
    signInWithGoogle,
    signInWithGoogleRedirect,
    signInWithEmail,
    signUpWithEmail,
    sendResetEmail,
    resendVerificationEmail,
    refreshAuthUser,
    logout,
    businesses,
    invites,
    activeBusinessId,
    activeBusiness,
    businessLoading,
    legacyMainDetected,
    selectBusiness,
    can,
    hideSensitive,
    getFieldRule,
    activeNav,
    setActiveNav,
    entriesTab,
    setEntriesTab,
    mastersTab,
    setMastersTab,
    lang,
    setLang,
    t,
    theme,
    toggleTheme,
    toasts,
    notify,
    dismissToast,
    dataLoading,
    roles,
    users,
    businessProfile,
    invoiceSettings,
    notificationSettings,
    fieldConfig,
    mastersConfig,
    vendors,
    customers,
    products,
    workers,
    purchases,
    sales,
    customerPayments,
    vendorPayments,
    workerEntries,
    workerPayments,
    inventoryMovements,
    emailJobs,
    auditLogs,
    serverHealth,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
