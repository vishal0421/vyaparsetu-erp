import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { createTranslator } from '../i18n/translations';
import {
  DEFAULT_BUSINESS_PROFILE,
  DEFAULT_FIELD_CONFIG,
  DEFAULT_INVOICE_SETTINGS,
  DEFAULT_MASTERS_CONFIG,
  DEFAULT_NOTIFICATION_SETTINGS,
  DEFAULT_ROLES,
} from '../services/defaults';
import { ensureSystemBootstrap, ORG_ID, updateUserAccount } from '../services/erpService';
import type {
  ActionKey,
  AuditLog,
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

interface AppContextValue {
  // Auth & User
  firebaseUser: FirebaseUser | null;
  authLoading: boolean;
  userProfile: UserProfile | null;
  activeRole: RoleDoc | null;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, pass: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, pass: string) => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthUser: () => Promise<void>;
  logout: () => Promise<void>;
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
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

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

  // Live collections
  const [roles, setRoles] = useState<RoleDoc[]>(DEFAULT_ROLES);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfileSettings>(DEFAULT_BUSINESS_PROFILE);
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

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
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
        notify('error', err instanceof Error ? err.message : 'Failed to initialize user profile.');
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, [notify]);

  const activeRole = useMemo(() => {
    if (!userProfile) return null;
    return roles.find((r) => r.id === userProfile.roleId) || DEFAULT_ROLES.find((r) => r.id === userProfile.roleId) || null;
  }, [roles, userProfile]);

  const isAdmin = Boolean(userProfile?.active && userProfile?.roleId === 'admin');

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

  // Real-time Firestore listeners (strictly gated on verified active user + module permissions)
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified || !userProfile?.active) {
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
      setAuditLogs([]);
      setUsers([]);
      return;
    }

    setDataLoading(true);
    const unsubs: Array<() => void> = [];

    const subscribeOrg = <T extends { id: string }>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      sortField?: string
    ) => {
      const q = query(collection(db, colName), where('orgId', '==', ORG_ID));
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
          // Do not crash app on restricted collections; log structured error
          try {
            handleFirestoreError(err, OperationType.LIST, colName);
          } catch {
            // logged cleanly
          }
        }
      );
      unsubs.push(u);
    };

    // Always accessible to active verified users
    subscribeOrg<RoleDoc>('roles', setRoles);
    subscribeOrg<Product>('products', setProducts, 'name');
    subscribeOrg<InventoryMovement>('inventory_movements', setInventoryMovements, 'movementDate');
    subscribeOrg<EmailJob>('email_jobs', setEmailJobs, 'invoiceNumber');

    // Business settings listener
    const settingsUnsub = onSnapshot(
      query(collection(db, 'business_settings'), where('orgId', '==', ORG_ID)),
      (snap) => {
        snap.docs.forEach((d) => {
          const sec = d.data().section as string;
          const payload = d.data().data as Record<string, unknown>;
          if (sec === 'profile') setBusinessProfile({ ...DEFAULT_BUSINESS_PROFILE, ...(payload as Partial<BusinessProfileSettings>) });
          if (sec === 'invoice') setInvoiceSettings({ ...DEFAULT_INVOICE_SETTINGS, ...(payload as Partial<InvoiceSettings>) });
          if (sec === 'notifications') setNotificationSettings({ ...DEFAULT_NOTIFICATION_SETTINGS, ...(payload as Partial<NotificationSettings>) });
          if (sec === 'fields') setFieldConfig({ ...DEFAULT_FIELD_CONFIG, ...(payload as FieldConfigMap) });
          if (sec === 'masters_config') setMastersConfig({ ...DEFAULT_MASTERS_CONFIG, ...(payload as Partial<MastersConfigSettings>) });
        });
        setDataLoading(false);
      },
      (err) => {
        setDataLoading(false);
        try {
          handleFirestoreError(err, OperationType.LIST, 'business_settings');
        } catch {
          // logged
        }
      }
    );
    unsubs.push(settingsUnsub);

    // Module-gated subscriptions (strictly mirrors Firestore Security Rules)
    if (can('masters', 'view') || can('purchases', 'view') || can('vendor_payments', 'view')) {
      subscribeOrg<Vendor>('vendors', setVendors, 'name');
    }
    if (can('masters', 'view') || can('sales', 'view') || can('customer_payments', 'view')) {
      subscribeOrg<Customer>('customers', setCustomers, 'name');
    }
    if (can('masters', 'view') || can('workers', 'view')) {
      subscribeOrg<Worker>('workers', setWorkers, 'name');
    }
    if (can('purchases', 'view')) {
      subscribeOrg<Purchase>('purchases', setPurchases, 'purchaseDate');
    }
    if (can('sales', 'view')) {
      subscribeOrg<Sale>('sales', setSales, 'saleDate');
    }
    if (can('customer_payments', 'view')) {
      subscribeOrg<CustomerPayment>('customer_payments', setCustomerPayments, 'paymentDate');
    }
    if (can('vendor_payments', 'view')) {
      subscribeOrg<VendorPayment>('vendor_payments', setVendorPayments, 'paymentDate');
    }
    if (can('workers', 'view')) {
      subscribeOrg<WorkerEntry>('worker_entries', setWorkerEntries, 'entryDate');
      subscribeOrg<WorkerPayment>('worker_payments', setWorkerPayments, 'paymentDate');
    }
    if (isAdmin) {
      const uUnsub = onSnapshot(
        collection(db, 'users'),
        (snap) => {
          setUsers(snap.docs.map((d) => d.data() as UserProfile));
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'users');
          } catch {
            // logged
          }
        }
      );
      unsubs.push(uUnsub);

      const aUnsub = onSnapshot(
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
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'audit_logs');
          } catch {
            // logged
          }
        }
      );
      unsubs.push(aUnsub);
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser, userProfile?.active, userProfile?.roleId, isAdmin, can]);

  // Auth methods
  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const signInWithEmail = async (email: string, pass: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), pass);
  };

  const signUpWithEmail = async (name: string, email: string, pass: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), pass);
    if (name.trim()) {
      await updateProfile(cred.user, { displayName: name.trim() });
    }
    await sendEmailVerification(cred.user);
  };

  const sendResetEmail = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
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
      const profile = await ensureSystemBootstrap(
        refreshed.uid,
        refreshed.email || '',
        refreshed.displayName || refreshed.email?.split('@')[0] || 'User'
      );
      setUserProfile(profile);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setUserProfile(null);
  };

  const value: AppContextValue = {
    firebaseUser,
    authLoading,
    userProfile,
    activeRole,
    isAdmin,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendResetEmail,
    resendVerificationEmail,
    refreshAuthUser,
    logout,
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
