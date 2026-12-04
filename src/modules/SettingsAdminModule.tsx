import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  Eye,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Sliders,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { usePWAInstall } from '../hooks/usePWA';
import { ALL_MODULE_KEYS } from '../services/defaults';
import {
  deleteUserInvite,
  dispatchInvoiceEmail,
  inviteUserByEmail,
  saveRoleConfig,
  saveSettingsSection,
  seedSampleTestData,
  updateUserAccount,
} from '../services/erpService';
import type {
  ActionKey,
  BusinessProfileSettings,
  FieldConfigMap,
  InvoiceSettings,
  ModuleKey,
  NotificationSettings,
  RoleDoc,
  SensitiveRules,
} from '../types';
import { formatINR } from '../utils/format';

type SettingsTab = 'profile' | 'users' | 'permissions' | 'fields' | 'notifications' | 'audit';

const MODULE_META: Record<ModuleKey, { en: string; gu: string; desc: string }> = {
  dashboard: { en: 'Dashboard & KPI Analytics', gu: '૧. ડેશબોર્ડ અને વ્યાપાર સમીક્ષા', desc: 'Daily KPIs, charts & alerts' },
  sales: { en: 'Sales & Tax Invoice Billing', gu: '૨. વેચાણ અને ટેક્સ ઇનવોઇસ', desc: 'GST invoices, PDF & dispatch' },
  customer_payments: { en: 'Customer Collections', gu: '૩. ગ્રાહક ચુકવણી સંગ્રહ', desc: 'Party receipts & invoice allocation' },
  purchases: { en: 'Purchases & GRN Inward', gu: '૪. ખરીદી અને સપ્લાયર બિલ', desc: 'Inward stock bills & GST ITC' },
  vendor_payments: { en: 'Vendor Payouts', gu: '૫. વેપારી ચુકવણી', desc: 'Supplier vouchers & settlements' },
  workers: { en: 'Worker Attendance & Wages', gu: '૬. કારીગર મજૂરી અને ઉત્પાદન', desc: 'Piece-rate, daily wages & advances' },
  masters: { en: 'Masters & Inventory', gu: '૭. માસ્ટર્સ અને ઇન્વેન્ટરી', desc: 'Customers, vendors, products, adjustments' },
  reports: { en: 'Reports & Ledgers', gu: '૮. અહેવાલો અને નાણાકીય પત્રક', desc: '13 reports, CSV & PDF exports' },
  settings: { en: 'Settings & Governance', gu: '૯. સેટિંગ્સ અને ગવર્નન્સ', desc: 'Users, RBAC roles & audit logs' },
};

const ACTION_KEYS: Array<{ key: ActionKey; en: string; gu: string }> = [
  { key: 'view', en: 'VIEW', gu: 'જોવું' },
  { key: 'add', en: 'ADD', gu: 'ઉમેરો' },
  { key: 'edit', en: 'EDIT', gu: 'સુધારો' },
  { key: 'delete', en: 'DELETE', gu: 'ડીલીટ' },
  { key: 'export', en: 'EXPORT', gu: 'નિકાસ' },
  { key: 'approve', en: 'APPROVE', gu: 'મંજૂરી' },
];

const FIELD_LABELS: Record<string, { label: string; group: string }> = {
  'sales.customerGstin': { label: 'Customer GSTIN', group: 'Sales Invoice' },
  'sales.vehicleNo': { label: 'Vehicle / Transport No.', group: 'Sales Invoice' },
  'sales.paymentTermsDays': { label: 'Payment Terms (Days)', group: 'Sales Invoice' },
  'sales.discount': { label: 'Invoice Discount Field', group: 'Sales Invoice' },
  'sales.remarks': { label: 'Invoice Remarks', group: 'Sales Invoice' },
  'purchase.billNumber': { label: 'Vendor Bill Number', group: 'Purchase GRN' },
  'purchase.truckNo': { label: 'Truck / Vehicle No.', group: 'Purchase GRN' },
  'purchase.transporter': { label: 'Transporter / LR Details', group: 'Purchase GRN' },
  'purchase.freight': { label: 'Inward Freight / Cartage', group: 'Purchase GRN' },
  'worker.machine': { label: 'Machine / Production Line', group: 'Worker Entry' },
  'worker.shift': { label: 'Shift Selector', group: 'Worker Entry' },
};

export const SettingsAdminModule: React.FC = () => {
  const {
    isAdmin,
    isSuperAdmin,
    isBusinessAdmin,
    activeBusinessId,
    invites,
    userProfile,
    roles,
    users,
    businessProfile,
    invoiceSettings,
    notificationSettings,
    fieldConfig,
    emailJobs,
    sales,
    auditLogs,
    serverHealth,
    lang,
    setLang,
    theme,
    toggleTheme,
    t,
    notify,
  } = useApp();

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const [tab, setTab] = useState<SettingsTab>('permissions');
  const [saving, setSaving] = useState(false);

  // Business & Invoice draft state
  const [profDraft, setProfDraft] = useState<BusinessProfileSettings>(businessProfile);
  const [invDraft, setInvDraft] = useState<InvoiceSettings>(invoiceSettings);
  const [notifDraft, setNotifDraft] = useState<NotificationSettings>(notificationSettings);
  const [fieldsDraft, setFieldsDraft] = useState<FieldConfigMap>(fieldConfig);

  // Sync drafts when Firestore updates
  useEffect(() => setProfDraft(businessProfile), [businessProfile]);
  useEffect(() => setInvDraft(invoiceSettings), [invoiceSettings]);
  useEffect(() => setNotifDraft(notificationSettings), [notificationSettings]);
  useEffect(() => setFieldsDraft(fieldConfig), [fieldConfig]);

  // Role Permission Matrix draft state (matches Stitch screen_13a7fb1d.png)
  const [selectedRoleId, setSelectedRoleId] = useState<string>('sales_rep');
  const selectedRole =
    roles.find((r) => r.id === selectedRoleId || r.roleKey === selectedRoleId || r.id === `${activeBusinessId}__${selectedRoleId}`) ||
    roles[0];
  const [roleDraft, setRoleDraft] = useState<RoleDoc | null>(selectedRole || null);
  const [roleDirty, setRoleDirty] = useState(false);
  const [showNewRoleModal, setShowNewRoleModal] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleNameGu, setNewRoleNameGu] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({ sales: true });

  // Audit filter
  const [auditSearch, setAuditSearch] = useState('');
  const [auditModule, setAuditModule] = useState('all');

  // Sample test data seeding state
  const [seeding, setSeeding] = useState(false);
  const [retryingJobId, setRetryingJobId] = useState<string | null>(null);
  const [staffInviteEmail, setStaffInviteEmail] = useState('');
  const [staffInviteName, setStaffInviteName] = useState('');
  const [staffInviteRoleId, setStaffInviteRoleId] = useState('sales_rep');

  useEffect(() => {
    if (selectedRole && !roleDirty) {
      setRoleDraft(JSON.parse(JSON.stringify(selectedRole)) as RoleDoc);
    }
  }, [selectedRole, roleDirty]);

  const handleSelectRole = (id: string) => {
    const found = roles.find((r) => r.id === id);
    setSelectedRoleId(id);
    setRoleDraft(found ? (JSON.parse(JSON.stringify(found)) as RoleDoc) : null);
    setRoleDirty(false);
  };

  const toggleMatrixCell = (mod: ModuleKey, act: ActionKey) => {
    if (!roleDraft || roleDraft.id === 'admin' || roleDraft.roleKey === 'admin') return;
    const currentAllowed = Boolean(roleDraft.modules[mod]?.[act]);
    if (!currentAllowed && (act === 'delete' || act === 'approve')) {
      if (!window.confirm(t('permConfirmHighImpact'))) {
        return;
      }
    }
    setRoleDraft({
      ...roleDraft,
      modules: {
        ...roleDraft.modules,
        [mod]: {
          ...roleDraft.modules[mod],
          [act]: !currentAllowed,
        },
      },
    });
    setRoleDirty(true);
  };

  const toggleSensitiveRule = (rule: keyof SensitiveRules) => {
    if (!roleDraft || roleDraft.id === 'admin' || roleDraft.roleKey === 'admin') return;
    setRoleDraft({
      ...roleDraft,
      sensitiveRules: {
        ...roleDraft.sensitiveRules,
        [rule]: !roleDraft.sensitiveRules[rule],
      },
    });
    setRoleDirty(true);
  };

  const handleSaveRole = async () => {
    if (!roleDraft) return;
    setSaving(true);
    try {
      await saveRoleConfig(roleDraft);
      setRoleDirty(false);
      notify('success', `Saved permissions for ${roleDraft.name}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save role permissions.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim()) return;
    const id = newRoleName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .slice(0, 40);
    const blankModules = {} as RoleDoc['modules'];
    ALL_MODULE_KEYS.forEach((m) => {
      blankModules[m] = {
        view: m === 'dashboard',
        add: false,
        edit: false,
        delete: false,
        export: false,
        approve: false,
      };
    });
    const created: RoleDoc = {
      id,
      orgId: activeBusinessId,
      roleKey: id,
      name: newRoleName.trim(),
      nameGu: newRoleNameGu.trim() || newRoleName.trim(),
      description: newRoleDesc.trim() || 'Custom operational role',
      isSystem: false,
      modules: blankModules,
      sensitiveRules: {
        hidePurchasePrices: true,
        hideProfitMetrics: true,
        lockCreditLimitEdit: true,
        lockRateOverride: true,
      },
    };
    setSaving(true);
    try {
      await saveRoleConfig(created);
      setSelectedRoleId(id);
      setRoleDraft(created);
      setRoleDirty(false);
      setShowNewRoleModal(false);
      setNewRoleName('');
      setNewRoleNameGu('');
      setNewRoleDesc('');
      notify('success', `Created new role: ${created.name}`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not create role.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBusinessAndInvoice = async () => {
    setSaving(true);
    try {
      await saveSettingsSection('profile', profDraft as unknown as Record<string, unknown>);
      await saveSettingsSection('invoice', invDraft as unknown as Record<string, unknown>);
      notify('success', 'Business profile and invoice automation settings saved.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFields = async () => {
    setSaving(true);
    try {
      await saveSettingsSection('fields', fieldsDraft as unknown as Record<string, unknown>);
      notify('success', 'Field visibility and mandatory rules saved.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save field rules.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNotifications = async () => {
    setSaving(true);
    try {
      await saveSettingsSection('notifications', notifDraft as unknown as Record<string, unknown>);
      notify('success', 'Notification thresholds saved.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save notifications.');
    } finally {
      setSaving(false);
    }
  };

  const handleRetryEmail = async (saleId: string, jobId: string) => {
    const sale = sales.find((s) => s.id === saleId);
    if (!sale) {
      notify('error', 'Original sale record not found.');
      return;
    }
    setRetryingJobId(jobId);
    try {
      const res = await dispatchInvoiceEmail({
        sale,
        profile: businessProfile,
        invoiceSettings,
        forceManual: true,
      });
      notify(res.status === 'sent' ? 'success' : 'info', res.message);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Retry failed.');
    } finally {
      setRetryingJobId(null);
    }
  };

  const handleSeedSampleData = async () => {
    setSeeding(true);
    try {
      await seedSampleTestData(businessProfile, invoiceSettings);
      notify('success', 'Sample business test records created in Firestore.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to seed sample test data.');
    } finally {
      setSeeding(false);
    }
  };

  // Non-admins get clean personal preferences + access-restricted governance notice
  if (!isAdmin) {
    return (
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#0F172A] text-white flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white font-display">
                {t('nav_settings')}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Signed in as <strong>{userProfile?.displayName}</strong> ({userProfile?.email}) · Role:{' '}
                <span className="font-semibold text-[#2563EB]">{userProfile?.roleName || userProfile?.roleId}</span>
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">Language / ભાષા</div>
              <div className="flex gap-2">
                <button
                  onClick={() => setLang('en')}
                  className={`px-3 py-2 text-xs font-semibold rounded border ${
                    lang === 'en' ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  English
                </button>
                <button
                  onClick={() => setLang('gu')}
                  className={`px-3 py-2 text-xs font-semibold rounded border ${
                    lang === 'gu' ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  ગુજરાતી
                </button>
              </div>
            </div>

            <div className="p-4 rounded border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">Appearance & App Install</div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={toggleTheme}
                  className="px-3 py-2 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700"
                >
                  Theme: {theme === 'light' ? 'Light' : 'Dark'}
                </button>
                {!isInstalled && isInstallable && (
                  <button
                    onClick={() => void install()}
                    className="px-3 py-2 text-xs font-semibold rounded bg-[#2563EB] text-white inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {t('installApp')}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="mt-5 p-4 rounded bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
            <Lock className="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              Business profile, user management, granular RBAC permissions, and audit logs are restricted to Super Admin accounts.
            </span>
          </div>
        </div>
      </div>
    );
  }

  const activeUsersCount = users.filter((u) => u.active).length;
  const filteredAuditLogs = auditLogs.filter((l) => {
    if (auditModule !== 'all' && l.module !== auditModule) return false;
    const q = auditSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      l.summary.toLowerCase().includes(q) ||
      l.userEmail.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.module.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4 sm:space-y-5 pb-24 min-w-0">
      {/* Simplified Mobile-First Settings Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-[#0F172A] text-white flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white font-display">
              {t('settingsTitleSimple')}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              {t('settingsSubSimple')}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-5 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800 lg:divide-x lg:divide-slate-200 dark:lg:divide-slate-800">
          <div className="lg:pl-5 first:pl-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {lang === 'gu' ? 'સક્રિય યુઝર્સ' : 'Active Users'}
            </div>
            <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {activeUsersCount} <span className="text-xs font-normal text-slate-400">/ {users.length}</span>
            </div>
          </div>
          <div className="lg:pl-5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {lang === 'gu' ? 'ભૂમિકાઓ' : 'Roles'}
            </div>
            <div className="text-sm sm:text-base font-bold text-[#2563EB] dark:text-blue-400 tabular-nums mt-0.5">
              {roles.length}
            </div>
          </div>
          <div className="lg:pl-5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {lang === 'gu' ? 'ઓડિટ લોગ' : 'Audit Logs'}
            </div>
            <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-1 flex items-center gap-1.5 tabular-nums">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              {auditLogs.length}
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Tabs Navigation (Horizontal scroll on mobile, wrap on desktop) */}
      <div className="flex items-center lg:flex-wrap gap-1.5 overflow-x-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-1.5">
        {[
          { id: 'profile' as const, label: lang === 'gu' ? 'વ્યવસાય અને ઇનવોઇસ' : 'Business & Invoice', icon: Building2 },
          { id: 'users' as const, label: lang === 'gu' ? `વપરાશકર્તા (${users.length})` : `Users (${users.length})`, icon: Users },
          { id: 'permissions' as const, label: lang === 'gu' ? 'ભૂમિકા અને પરવાનગીઓ' : 'Permissions', icon: Shield },
          { id: 'fields' as const, label: lang === 'gu' ? 'ક્ષેત્ર રૂપરેખાંકન' : 'Field Rules', icon: Eye },
          { id: 'notifications' as const, label: lang === 'gu' ? 'સૂચનાઓ અને PWA' : 'Alerts & Data', icon: Bell },
          { id: 'audit' as const, label: lang === 'gu' ? 'ઓડિટ લોગ્સ' : 'Audit Logs', icon: Activity },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 min-h-[42px] sm:min-h-[36px] px-3.5 py-2 rounded-lg sm:rounded text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#0F172A] text-white dark:bg-[#2563EB]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: BUSINESS PROFILE & AUTOMATED INVOICE EMAIL DISPATCH */}
      {tab === 'profile' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {/* Business & Invoice Config Form */}
          <div className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                  Business Profile & Tax Numbering
                </h2>
                <p className="text-[11px] text-slate-500">Printed on Tax Invoices, GRN Slips, and Financial Reports</p>
              </div>
              <button
                onClick={handleSaveBusinessAndInvoice}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : t('save')}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Business Name (English)</label>
                <input
                  value={profDraft.businessName}
                  onChange={(e) => setProfDraft({ ...profDraft, businessName: e.target.value })}
                  className="w-full h-9 px-3 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Business Name (Gujarati)</label>
                <input
                  value={profDraft.businessNameGu}
                  onChange={(e) => setProfDraft({ ...profDraft, businessNameGu: e.target.value })}
                  className="w-full h-9 px-3 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">GSTIN</label>
                <input
                  value={profDraft.gstin}
                  onChange={(e) => setProfDraft({ ...profDraft, gstin: e.target.value.toUpperCase() })}
                  className="w-full h-9 px-3 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Fiscal Year</label>
                <input
                  value={profDraft.fiscalYear}
                  onChange={(e) => setProfDraft({ ...profDraft, fiscalYear: e.target.value })}
                  className="w-full h-9 px-3 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Phone</label>
                <input
                  value={profDraft.phone}
                  onChange={(e) => setProfDraft({ ...profDraft, phone: e.target.value })}
                  className="w-full h-9 px-3 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Business Email</label>
                <input
                  value={profDraft.email}
                  onChange={(e) => setProfDraft({ ...profDraft, email: e.target.value })}
                  className="w-full h-9 px-3 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Registered Address</label>
                <input
                  value={profDraft.address}
                  onChange={(e) => setProfDraft({ ...profDraft, address: e.target.value })}
                  className="w-full h-9 px-3 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Invoice Prefix</label>
                <input
                  value={invDraft.invoicePrefix}
                  onChange={(e) => setInvDraft({ ...invDraft, invoicePrefix: e.target.value })}
                  className="w-full h-9 px-2.5 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">GRN Prefix</label>
                <input
                  value={invDraft.grnPrefix}
                  onChange={(e) => setInvDraft({ ...invDraft, grnPrefix: e.target.value })}
                  className="w-full h-9 px-2.5 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Default GST %</label>
                <input
                  type="number"
                  value={invDraft.defaultGstRate}
                  onChange={(e) => setInvDraft({ ...invDraft, defaultGstRate: Number(e.target.value) })}
                  className="w-full h-9 px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Payment Terms (Days)</label>
                <input
                  type="number"
                  value={invDraft.defaultPaymentTermsDays}
                  onChange={(e) => setInvDraft({ ...invDraft, defaultPaymentTermsDays: Number(e.target.value) })}
                  className="w-full h-9 px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="col-span-2 sm:col-span-4">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Invoice Terms & Conditions</label>
                <textarea
                  rows={2}
                  value={invDraft.termsAndConditions}
                  onChange={(e) => setInvDraft({ ...invDraft, termsAndConditions: e.target.value })}
                  className="w-full p-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
          </div>

          {/* Right Panel: Automated Invoice PDF Email Dispatch (Matching Stitch card) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                      {lang === 'gu' ? 'ઓટોમેટેડ ઇનવોઇસ પ્રેષણ' : 'Automated Invoice Dispatch'}
                    </h3>
                    <p className="text-[11px] text-slate-500">100% Paid Trigger PDF Email</p>
                  </div>
                </div>
                <span
                  className={`w-2.5 h-2.5 rounded-full mt-1.5 ${
                    serverHealth?.emailConfigured ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Automatically email invoice PDF when fully paid
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {lang === 'gu'
                        ? 'ચુકવણી પૂર્ણ થતાં તરત જ ગ્રાહકને PDF મોકલો'
                        : 'Triggers on full payment at billing or via customer payment receipt'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setInvDraft((prev) => ({
                        ...prev,
                        autoEmailOnFullPayment: !prev.autoEmailOnFullPayment,
                      }))
                    }
                    className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                      invDraft.autoEmailOnFullPayment ? 'bg-[#2563EB]' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                        invDraft.autoEmailOnFullPayment ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-700 text-[11px] flex items-center justify-between">
                  <span className="text-slate-500">SMTP Gateway Status:</span>
                  {serverHealth?.emailConfigured ? (
                    <span className="font-semibold text-emerald-600">Configured & Ready</span>
                  ) : (
                    <span className="font-semibold text-amber-600">SMTP Env Vars Needed</span>
                  )}
                </div>
              </div>

              {/* Message Template Preview */}
              <div className="p-3.5 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 text-xs space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  <span>Email Template Preview</span>
                  <span>EN + GU</span>
                </div>
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                  નમસ્તે શ્રી [Customer Name], {profDraft.businessName} તરફથી તમારું ઇનવોઇસ{' '}
                  <strong>#{invDraft.invoicePrefix}0001</strong> પૂર્ણ ચુકવણી સાથે જમા થયેલ છે.
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Your Tax Invoice PDF is attached with GST compliance summary.
                </p>
              </div>
            </div>

            {!serverHealth?.emailConfigured && (
              <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 rounded p-2.5">
                Configure <code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_USER</code>, and{' '}
                <code>SMTP_PASS</code> in server environment variables to activate live delivery. Unsent jobs are safely logged below.
              </div>
            )}
          </div>

          {/* Email Dispatch Jobs Queue */}
          <div className="xl:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                Invoice Email Delivery Log ({emailJobs.length})
              </h3>
            </div>
            {/* Mobile Email Job Cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {emailJobs.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-slate-500">
                  No automated or manual invoice email jobs recorded yet.
                </div>
              ) : (
                emailJobs.map((job) => (
                  <div key={job.id} className="p-4 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-slate-900 dark:text-white">{job.invoiceNumber}</div>
                        <div className="font-semibold text-slate-700 dark:text-slate-200 truncate">{job.customerName}</div>
                        <div className="text-[11px] text-slate-500 truncate">{job.recipientEmail}</div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                          job.status === 'sent'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : job.status === 'not_configured'
                            ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                        }`}
                      >
                        {job.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-slate-500 truncate">{job.lastError || 'OK'}</span>
                      <button
                        type="button"
                        disabled={retryingJobId === job.id}
                        onClick={() => handleRetryEmail(job.saleId, job.id)}
                        className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold shrink-0"
                      >
                        <RefreshCw className={`w-3 h-3 ${retryingJobId === job.id ? 'animate-spin' : ''}`} />
                        Retry
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Invoice #</th>
                    <th className="px-4 py-2.5">Customer</th>
                    <th className="px-4 py-2.5">Recipient</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Attempts</th>
                    <th className="px-4 py-2.5">Details</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {emailJobs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                        No automated or manual invoice email jobs recorded yet.
                      </td>
                    </tr>
                  ) : (
                    emailJobs.map((job) => (
                      <tr key={job.id}>
                        <td className="px-4 py-2.5 font-mono font-semibold">{job.invoiceNumber}</td>
                        <td className="px-4 py-2.5">{job.customerName}</td>
                        <td className="px-4 py-2.5">{job.recipientEmail}</td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              job.status === 'sent'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : job.status === 'not_configured'
                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                            }`}
                          >
                            {job.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 tabular-nums">{job.attempts}</td>
                        <td className="px-4 py-2.5 text-slate-500 max-w-xs truncate">{job.lastError || 'OK'}</td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            disabled={retryingJobId === job.id}
                            onClick={() => handleRetryEmail(job.saleId, job.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold"
                          >
                            <RefreshCw className={`w-3 h-3 ${retryingJobId === job.id ? 'animate-spin' : ''}`} />
                            Retry
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: USER MANAGEMENT */}
      {tab === 'users' && (
        <div className="space-y-4">
          {/* Invite Staff to This Business */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              try {
                const roleObj = roles.find((r) => (r.roleKey || r.id) === staffInviteRoleId);
                await inviteUserByEmail({
                  email: staffInviteEmail,
                  displayName: staffInviteName,
                  platformRole: 'staff',
                  roleId: staffInviteRoleId,
                  roleName: roleObj?.name || staffInviteRoleId,
                  businessId: activeBusinessId,
                  callerPlatformRole: isSuperAdmin ? 'super_admin' : 'business_admin',
                  callerBusinessId: activeBusinessId,
                });
                notify('success', `Staff invite saved for ${staffInviteEmail.trim().toLowerCase()}.`);
                setStaffInviteEmail('');
                setStaffInviteName('');
              } catch (err) {
                notify('error', err instanceof Error ? err.message : 'Failed to invite staff.');
              } finally {
                setSaving(false);
              }
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3"
          >
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              Invite Staff User to This Business
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                type="email"
                required
                value={staffInviteEmail}
                onChange={(e) => setStaffInviteEmail(e.target.value)}
                placeholder="Staff email (Google or Email login)"
                className="h-11 sm:h-9 px-3 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={staffInviteName}
                onChange={(e) => setStaffInviteName(e.target.value)}
                placeholder="Staff Name"
                className="h-11 sm:h-9 px-3 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <select
                value={staffInviteRoleId}
                onChange={(e) => setStaffInviteRoleId(e.target.value)}
                className="h-11 sm:h-9 px-2.5 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {roles
                  .filter((r) => (r.roleKey || r.id) !== 'admin' && (r.roleKey || r.id) !== 'super_admin')
                  .map((r) => {
                    const key = r.roleKey || r.id.replace(`${activeBusinessId}__`, '');
                    return (
                      <option key={r.id} value={key}>
                        {r.name}
                      </option>
                    );
                  })}
              </select>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] sm:min-h-0 h-11 sm:h-9 px-4 text-xs font-semibold rounded-lg sm:rounded bg-[#2563EB] hover:bg-blue-700 text-white disabled:opacity-60"
              >
                Send Staff Invite
              </button>
            </div>
            {invites.filter((i) => i.businessId === activeBusinessId).length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                {invites
                  .filter((i) => i.businessId === activeBusinessId)
                  .map((inv) => (
                    <div
                      key={inv.id}
                      className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px]"
                    >
                      <span>
                        {inv.email} ({inv.roleId}) — <strong>{inv.status}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteUserInvite(inv.id)}
                        className="text-red-500 hover:text-red-700"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </form>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                  Staff & User Accounts ({users.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage users authorized for this business. Business Admins can assign staff roles only (never Super Admin).
                </p>
              </div>
            </div>

            {/* Mobile User Cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => {
                const isSelf = u.uid === userProfile?.uid;
                const targetIsProtectedAdmin =
                  isBusinessAdmin && (u.platformRole === 'super_admin' || u.platformRole === 'business_admin' || u.roleId === 'admin' || u.roleId === 'super_admin');
                const assignableRoles = roles.filter((r) => {
                  const key = r.roleKey || r.id.replace(`${activeBusinessId}__`, '');
                  if (key === 'super_admin') return false;
                  if (isBusinessAdmin && key === 'admin') return false;
                  return true;
                });
                return (
                  <div key={u.uid} className="p-4 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {u.displayName} {isSelf && <span className="text-[11px] text-[#2563EB] ml-1">(You)</span>}
                        </div>
                        <div className="text-xs text-slate-500 truncate">{u.email}</div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                          u.active
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {u.active ? 'Active' : 'Pending'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      <select
                        disabled={isSelf || targetIsProtectedAdmin}
                        value={u.roleId}
                        onChange={async (e) => {
                          const nextRoleId = e.target.value;
                          const roleObj = roles.find(
                            (r) => (r.roleKey || r.id.replace(`${activeBusinessId}__`, '')) === nextRoleId || r.id === nextRoleId
                          );
                          try {
                            await updateUserAccount(
                              u.uid,
                              { roleId: nextRoleId, roleName: roleObj?.name || nextRoleId },
                              true,
                              {
                                callerPlatformRole: isSuperAdmin ? 'super_admin' : 'business_admin',
                                callerBusinessId: activeBusinessId,
                              }
                            );
                            notify('success', `Updated role for ${u.displayName} to ${roleObj?.name || nextRoleId}.`);
                          } catch (err) {
                            notify('error', err instanceof Error ? err.message : 'Role update failed.');
                          }
                        }}
                        className="w-full h-11 px-3 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
                      >
                        <option value="pending">Pending Approval</option>
                        {assignableRoles.map((r) => {
                          const key = r.roleKey || r.id.replace(`${activeBusinessId}__`, '');
                          return (
                            <option key={r.id} value={key}>
                              {r.name}
                            </option>
                          );
                        })}
                      </select>
                      <button
                        type="button"
                        disabled={isSelf || targetIsProtectedAdmin}
                        onClick={async () => {
                          const nextActive = !u.active;
                          const nextRoleId = nextActive && u.roleId === 'pending' ? 'sales_rep' : u.roleId;
                          const nextRoleName =
                            roles.find((r) => (r.roleKey || r.id) === nextRoleId)?.name || u.roleName || nextRoleId;
                          try {
                            await updateUserAccount(
                              u.uid,
                              { active: nextActive, roleId: nextRoleId, roleName: nextRoleName },
                              true,
                              {
                                callerPlatformRole: isSuperAdmin ? 'super_admin' : 'business_admin',
                                callerBusinessId: activeBusinessId,
                              }
                            );
                            notify('success', `${u.displayName} is now ${nextActive ? 'Active' : 'Disabled'}.`);
                          } catch (err) {
                            notify('error', err instanceof Error ? err.message : 'Status update failed.');
                          }
                        }}
                        className={`w-full min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold disabled:opacity-40 ${
                          u.active
                            ? 'border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:hover:bg-red-950/40'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        {u.active ? 'Deactivate' : 'Approve & Activate'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Assigned Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Account Access</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users.map((u) => {
                    const isSelf = u.uid === userProfile?.uid;
                    const targetIsProtectedAdmin =
                      isBusinessAdmin && (u.platformRole === 'super_admin' || u.platformRole === 'business_admin' || u.roleId === 'admin' || u.roleId === 'super_admin');
                    const assignableRoles = roles.filter((r) => {
                      const key = r.roleKey || r.id.replace(`${activeBusinessId}__`, '');
                      if (key === 'super_admin') return false;
                      if (isBusinessAdmin && key === 'admin') return false;
                      return true;
                    });
                    return (
                      <tr key={u.uid} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                          {u.displayName} {isSelf && <span className="text-[10px] text-[#2563EB] ml-1">(You)</span>}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{u.email}</td>
                        <td className="px-4 py-3">
                          <select
                            disabled={isSelf || targetIsProtectedAdmin}
                            value={u.roleId}
                            onChange={async (e) => {
                              const nextRoleId = e.target.value;
                              const roleObj = roles.find(
                                (r) => (r.roleKey || r.id.replace(`${activeBusinessId}__`, '')) === nextRoleId || r.id === nextRoleId
                              );
                              try {
                                await updateUserAccount(
                                  u.uid,
                                  { roleId: nextRoleId, roleName: roleObj?.name || nextRoleId },
                                  true,
                                  {
                                    callerPlatformRole: isSuperAdmin ? 'super_admin' : 'business_admin',
                                    callerBusinessId: activeBusinessId,
                                  }
                                );
                                notify('success', `Updated role for ${u.displayName} to ${roleObj?.name || nextRoleId}.`);
                              } catch (err) {
                                notify('error', err instanceof Error ? err.message : 'Role update failed.');
                              }
                            }}
                            className="h-8 px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
                          >
                            <option value="pending">Pending Approval</option>
                            {assignableRoles.map((r) => {
                              const key = r.roleKey || r.id.replace(`${activeBusinessId}__`, '');
                              return (
                                <option key={r.id} value={key}>
                                  {r.name}
                                </option>
                              );
                            })}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              u.active
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                            }`}
                          >
                            {u.active ? 'Active' : 'Pending / Disabled'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            disabled={isSelf || targetIsProtectedAdmin}
                            onClick={async () => {
                              const nextActive = !u.active;
                              const nextRoleId = nextActive && u.roleId === 'pending' ? 'sales_rep' : u.roleId;
                              const nextRoleName =
                                roles.find((r) => (r.roleKey || r.id) === nextRoleId)?.name || u.roleName || nextRoleId;
                              try {
                                await updateUserAccount(
                                  u.uid,
                                  { active: nextActive, roleId: nextRoleId, roleName: nextRoleName },
                                  true,
                                  {
                                    callerPlatformRole: isSuperAdmin ? 'super_admin' : 'business_admin',
                                    callerBusinessId: activeBusinessId,
                                  }
                                );
                                notify('success', `${u.displayName} is now ${nextActive ? 'Active' : 'Disabled'}.`);
                              } catch (err) {
                                notify('error', err instanceof Error ? err.message : 'Status update failed.');
                              }
                            }}
                            className={`px-3 py-1.5 rounded text-xs font-semibold disabled:opacity-40 ${
                              u.active
                                ? 'border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:hover:bg-red-950/40'
                                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            }`}
                          >
                            {u.active ? 'Deactivate' : 'Approve & Activate'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: GRANULAR PERMISSION MATRIX (Mobile Accordion Cards + Desktop Matrix) */}
      {tab === 'permissions' && roleDraft && (
        <div className="space-y-4">
          {/* Role Selector Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="sm:hidden space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  {t('selectRoleLabel')}
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={selectedRoleId}
                    onChange={(e) => handleSelectRole(e.target.value)}
                    className="flex-1 min-w-0 h-11 px-3 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {lang === 'gu' && r.nameGu ? `${r.nameGu} (${r.name})` : r.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowNewRoleModal(true)}
                    className="h-11 px-3 inline-flex items-center gap-1 rounded-lg text-xs font-semibold text-[#2563EB] bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{lang === 'gu' ? 'નવી' : 'New'}</span>
                  </button>
                </div>
              </div>

              <div className="hidden sm:flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-500 mr-1">
                  {t('selectRoleLabel')}:
                </span>
                {roles.map((r) => {
                  const selected = r.id === selectedRoleId;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => handleSelectRole(r.id)}
                      className={`px-3 py-1.5 rounded text-xs font-semibold border transition-colors ${
                        selected
                          ? 'bg-[#2563EB] text-white border-[#2563EB]'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {lang === 'gu' && r.nameGu ? `${r.nameGu} (${r.name})` : r.name}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setShowNewRoleModal(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded text-xs font-semibold text-[#2563EB] bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 hover:bg-blue-100"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t('createRoleBtn')}
                </button>
              </div>
            </div>

            <div className="text-xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2.5 leading-relaxed">
              <strong>{lang === 'gu' && roleDraft.nameGu ? `${roleDraft.nameGu} (${roleDraft.name})` : roleDraft.name}:</strong>{' '}
              {roleDraft.description}
              {(roleDraft.id === 'admin' || roleDraft.roleKey === 'admin') && (
                <div className="mt-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  {t('protectedRoleNote')}
                </div>
              )}
            </div>
          </div>

          {/* Module Permissions Section */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                  <Sliders className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                    {lang === 'gu' ? 'મોડ્યુલ મુજબ પરવાનગીઓ' : 'Module Permissions'}
                  </h2>
                  <p className="text-[11px] text-slate-500 truncate">
                    {lang === 'gu' ? 'દરેક વિભાગ ખોલીને સરળ સ્વિચ ચાલુ/બંધ કરો' : 'Tap any module to toggle access switches'}
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900 shrink-0">
                Protected
              </span>
            </div>

            {/* Mobile & Tablet Expandable Accordions (< lg) */}
            <div className="lg:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {ALL_MODULE_KEYS.map((mod) => {
                const meta = MODULE_META[mod];
                const perms = roleDraft.modules[mod];
                const isExpanded = Boolean(expandedModules[mod]);
                const enabledCount = ACTION_KEYS.filter((a) => Boolean(perms?.[a.key])).length;
                const isAdminLocked = roleDraft.id === 'admin' || roleDraft.roleKey === 'admin';
                const localizedActions: Array<{ key: ActionKey; label: string }> = [
                  { key: 'view', label: t('permView') },
                  { key: 'add', label: t('permAdd') },
                  { key: 'edit', label: t('permEdit') },
                  { key: 'delete', label: t('permDelete') },
                  { key: 'export', label: t('permExport') },
                  { key: 'approve', label: t('permApprove') },
                ];
                return (
                  <div key={mod}>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedModules((prev) => ({ ...prev, [mod]: !prev[mod] }))
                      }
                      className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {lang === 'gu' ? meta.gu : meta.en}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{meta.desc}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-400 tabular-nums">
                          {enabledCount}/{ACTION_KEYS.length}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="px-4 pb-4 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-2 bg-slate-50/60 dark:bg-slate-800/30">
                        {localizedActions.map((act) => {
                          const allowed = Boolean(perms?.[act.key]);
                          return (
                            <button
                              key={act.key}
                              type="button"
                              disabled={isAdminLocked}
                              onClick={() => toggleMatrixCell(mod, act.key)}
                              className={`min-h-[46px] px-3.5 py-2 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors disabled:opacity-60 ${
                                allowed
                                  ? 'bg-white dark:bg-slate-900 border-blue-200 dark:border-blue-900/70'
                                  : 'bg-slate-100/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800'
                              }`}
                            >
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                {act.label}
                              </span>
                              <span
                                className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                                  allowed ? 'bg-[#2563EB] justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
                                }`}
                              >
                                <span className="w-5 h-5 rounded-full bg-white shadow" />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Permission Matrix Table (>= lg) */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500">
                    <th className="px-4 py-3 min-w-[240px]">Module & Submodule</th>
                    {ACTION_KEYS.map((a) => (
                      <th key={a.key} className="px-3 py-3 text-center">
                        <div>{a.en}</div>
                        <div className="text-[10px] font-normal text-slate-400">{a.gu}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {ALL_MODULE_KEYS.map((mod) => {
                    const meta = MODULE_META[mod];
                    const perms = roleDraft.modules[mod];
                    return (
                      <tr key={mod} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {lang === 'gu' ? meta.gu : meta.en}
                          </div>
                          <div className="text-[11px] text-slate-500">{meta.desc}</div>
                        </td>
                        {ACTION_KEYS.map((act) => {
                          const allowed = Boolean(perms?.[act.key]);
                          return (
                            <td key={act.key} className="px-3 py-3 text-center">
                              <button
                                type="button"
                                disabled={roleDraft.id === 'admin' || roleDraft.roleKey === 'admin'}
                                onClick={() => toggleMatrixCell(mod, act.key)}
                                className={`w-7 h-7 rounded-full inline-flex items-center justify-center border transition-colors disabled:opacity-60 ${
                                  allowed
                                    ? 'bg-blue-50 dark:bg-blue-950/60 border-[#2563EB] text-[#2563EB]'
                                    : 'bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400'
                                }`}
                                title={`${mod}.${act.key}: ${allowed ? 'Allowed' : 'Denied'}`}
                              >
                                {allowed ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Sensitive Data Rules Strip */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-3">
                {lang === 'gu' ? 'સંવેદનશીલ ડેટા સુરક્ષા નિયમો' : 'Sensitive Data Rules'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { key: 'hidePurchasePrices' as const, label: lang === 'gu' ? 'ખરીદી પડતર ભાવ છુપાવો' : 'Hide Purchase Cost Prices' },
                  { key: 'hideProfitMetrics' as const, label: lang === 'gu' ? 'નફો અને માર્જિન છુપાવો' : 'Hide Net Profit & Margin' },
                  { key: 'lockCreditLimitEdit' as const, label: lang === 'gu' ? 'ઉધાર મર્યાદા ફેરફાર લૉક કરો' : 'Lock Credit Limit Edit' },
                  { key: 'lockRateOverride' as const, label: lang === 'gu' ? 'વેચાણ દર ફેરફાર લૉક કરો' : 'Lock Selling Rate Override' },
                ].map((rule) => {
                  const active = Boolean(roleDraft.sensitiveRules[rule.key]);
                  return (
                    <button
                      key={rule.key}
                      type="button"
                      disabled={roleDraft.id === 'admin' || roleDraft.roleKey === 'admin'}
                      onClick={() => toggleSensitiveRule(rule.key)}
                      className={`min-h-[48px] p-3 rounded-xl sm:rounded border text-left text-xs font-medium flex items-center justify-between gap-2 disabled:opacity-60 ${
                        active
                          ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span>{rule.label}</span>
                      <span className="text-[10px] font-bold uppercase shrink-0">{active ? 'LOCKED' : 'OPEN'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Sticky Unsaved Changes Bar (Above mobile bottom nav + safe-area) */}
          {roleDirty && (
            <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:bottom-4 left-3 right-3 lg:left-[280px] z-40 bg-[#0F172A] text-white rounded-xl sm:rounded-lg shadow-2xl px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-slate-700">
              <div>
                <div className="text-sm font-bold flex flex-wrap items-center gap-2">
                  <span>{t('unsavedChanges')}</span>
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-[#2563EB]">{roleDraft.name}</span>
                </div>
                <div className="text-[11px] text-slate-300">
                  {lang === 'gu' ? 'સેવ કરતાં જ પરવાનગીઓ લાગુ થશે.' : 'Saving updates UI gates and Firestore Rules immediately.'}
                </div>
              </div>
              <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (selectedRole) setRoleDraft(JSON.parse(JSON.stringify(selectedRole)) as RoleDoc);
                    setRoleDirty(false);
                  }}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg sm:rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t('discardChanges')}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveRole}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg sm:rounded bg-[#2563EB] hover:bg-blue-600 text-xs font-bold"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? t('saving') : t('saveChanges')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: FIELD VISIBILITY & MANDATES */}
      {tab === 'fields' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                {lang === 'gu' ? 'ક્ષેત્ર રૂપરેખાંકન' : 'Field Visibility & Mandates'}
              </h2>
              <p className="text-[11px] text-slate-500">
                Control whether optional fields are shown, mandatory, editable, or pre-filled on entry forms
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveFields}
              className="w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg sm:rounded bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? t('saving') : t('saveConfig')}
            </button>
          </div>

          {/* Mobile Field Rule Cards */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {Object.entries(FIELD_LABELS).map(([key, meta]) => {
              const rule = fieldsDraft[key] || { visible: true, required: false, editable: true, defaultValue: '' };
              const patch = (next: Partial<typeof rule>) =>
                setFieldsDraft((prev) => ({ ...prev, [key]: { ...rule, ...next } }));
              return (
                <div key={key} className="p-4 space-y-2.5 text-xs">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500">{meta.group}</div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{meta.label}</div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-1.5">
                      <span>Visible</span>
                      <input
                        type="checkbox"
                        checked={rule.visible}
                        onChange={(e) => patch({ visible: e.target.checked })}
                        className="w-4 h-4 accent-[#2563EB]"
                      />
                    </label>
                    <label className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-1.5">
                      <span>Mandatory</span>
                      <input
                        type="checkbox"
                        checked={rule.required}
                        onChange={(e) => patch({ required: e.target.checked })}
                        className="w-4 h-4 accent-[#2563EB]"
                      />
                    </label>
                    <label className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-1.5">
                      <span>Editable</span>
                      <input
                        type="checkbox"
                        checked={rule.editable}
                        onChange={(e) => patch({ editable: e.target.checked })}
                        className="w-4 h-4 accent-[#2563EB]"
                      />
                    </label>
                  </div>
                  <input
                    value={rule.defaultValue}
                    onChange={(e) => patch({ defaultValue: e.target.value })}
                    placeholder="Default value (optional)"
                    className="w-full h-10 px-3 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Form</th>
                  <th className="px-4 py-3">Field Name</th>
                  <th className="px-4 py-3 text-center">Visible</th>
                  <th className="px-4 py-3 text-center">Mandatory</th>
                  <th className="px-4 py-3 text-center">Editable</th>
                  <th className="px-4 py-3">Default Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {Object.entries(FIELD_LABELS).map(([key, meta]) => {
                  const rule = fieldsDraft[key] || { visible: true, required: false, editable: true, defaultValue: '' };
                  const patch = (next: Partial<typeof rule>) =>
                    setFieldsDraft((prev) => ({ ...prev, [key]: { ...rule, ...next } }));
                  return (
                    <tr key={key}>
                      <td className="px-4 py-2.5 text-slate-500">{meta.group}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">{meta.label}</td>
                      <td className="px-4 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={rule.visible}
                          onChange={(e) => patch({ visible: e.target.checked })}
                          className="w-4 h-4 accent-[#2563EB]"
                        />
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={rule.required}
                          onChange={(e) => patch({ required: e.target.checked })}
                          className="w-4 h-4 accent-[#2563EB]"
                        />
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={rule.editable}
                          onChange={(e) => patch({ editable: e.target.checked })}
                          className="w-4 h-4 accent-[#2563EB]"
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          value={rule.defaultValue}
                          onChange={(e) => patch({ defaultValue: e.target.value })}
                          placeholder="Optional default..."
                          className="h-8 px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 w-44"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: NOTIFICATIONS, APPEARANCE, PWA & OPTIONAL TEST DATA SEEDER */}
      {tab === 'notifications' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                Alert & Notification Rules
              </h2>
              <button
                disabled={saving}
                onClick={handleSaveNotifications}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#2563EB] text-white text-xs font-semibold"
              >
                <Save className="w-3.5 h-3.5" />
                Save
              </button>
            </div>

            {[
              { key: 'lowStockAlerts' as const, label: 'Low-Stock Threshold Alerts' },
              { key: 'overdueCustomerAlerts' as const, label: 'Overdue Customer Payment Alerts' },
              { key: 'vendorDueAlerts' as const, label: 'Vendor Payment Due Reminders' },
              { key: 'workerWagesDueAlerts' as const, label: 'Pending Worker Wage Alerts' },
              { key: 'dailySummaryEnabled' as const, label: 'Daily Summary Banner' },
            ].map((item) => (
              <label key={item.key} className="flex items-center justify-between py-1.5 text-xs cursor-pointer">
                <span className="font-medium text-slate-700 dark:text-slate-200">{item.label}</span>
                <input
                  type="checkbox"
                  checked={notifDraft[item.key]}
                  onChange={(e) => setNotifDraft({ ...notifDraft, [item.key]: e.target.checked })}
                  className="w-4 h-4 accent-[#2563EB]"
                />
              </label>
            ))}

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-200">Overdue Alert Threshold (Days)</span>
              <input
                type="number"
                min={1}
                max={365}
                value={notifDraft.overdueThresholdDays}
                onChange={(e) =>
                  setNotifDraft({ ...notifDraft, overdueThresholdDays: Math.max(1, Number(e.target.value)) })
                }
                className="w-20 h-8 px-2 text-xs text-right rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="space-y-5">
            {/* Appearance & PWA Card */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                Language, Theme & Progressive Web App
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setLang('en')}
                  className={`px-3 py-2 text-xs font-semibold rounded border ${
                    lang === 'en' ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  English (EN)
                </button>
                <button
                  onClick={() => setLang('gu')}
                  className={`px-3 py-2 text-xs font-semibold rounded border ${
                    lang === 'gu' ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  ગુજરાતી (GU)
                </button>
                <button
                  onClick={toggleTheme}
                  className="px-3 py-2 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700"
                >
                  Mode: {theme === 'light' ? 'Light' : 'Dark'}
                </button>
              </div>

              <div className="p-3 rounded bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                <div className="text-xs">
                  <div className="font-semibold text-slate-900 dark:text-white">Installable Desktop & Mobile App</div>
                  <div className="text-[11px] text-slate-500">
                    {isInstalled
                      ? 'VyaparSetu is installed on this device.'
                      : isIOS
                      ? 'Use Safari Share → Add to Home Screen.'
                      : 'Install as a standalone app for fast floor entry.'}
                  </div>
                </div>
                {!isInstalled && isInstallable && (
                  <button
                    onClick={() => void install()}
                    className="px-3 py-2 rounded bg-[#0F172A] text-white text-xs font-semibold shrink-0 inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Install
                  </button>
                )}
              </div>
            </div>

            {/* Optional Admin-Only Sample Test Data Seeder */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white font-display">
                <Database className="w-4 h-4 text-[#2563EB]" />
                Optional Test Data Seeder (Empty Workspace Only)
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Production starts completely clean with zero demo records. If you want to test reports, invoices, stock movements, and worker slips right away, click below to insert a realistic sample dataset into Firestore.
              </p>
              <button
                disabled={seeding}
                onClick={handleSeedSampleData}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {seeding ? 'Seeding Firestore...' : 'Populate Sample Business Data'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: IMMUTABLE AUDIT LOGS */}
      {tab === 'audit' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                {lang === 'gu' ? `ઓડિટ લોગ્સ (${filteredAuditLogs.length})` : `Security & Transaction Audit Trail (${filteredAuditLogs.length})`}
              </h2>
              <p className="text-[11px] text-slate-500">
                Firestore rules enforce append-only audit logs — records cannot be altered or deleted.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:flex items-center gap-2">
              <select
                value={auditModule}
                onChange={(e) => setAuditModule(e.target.value)}
                className="h-10 sm:h-8 px-2.5 text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="all">All Modules</option>
                <option value="sales">Sales</option>
                <option value="purchases">Purchases</option>
                <option value="payments">Payments</option>
                <option value="workers">Workers</option>
                <option value="masters">Masters</option>
                <option value="inventory">Inventory</option>
                <option value="settings">Settings</option>
                <option value="users">Users</option>
              </select>
              <input
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Search logs..."
                className="h-10 sm:h-8 px-3 text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 w-full sm:w-44"
              />
            </div>
          </div>

          {/* Mobile Audit Cards */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
            {filteredAuditLogs.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500">
                No audit logs match the current filter.
              </div>
            ) : (
              filteredAuditLogs.slice(0, 150).map((log) => {
                const sec = (log.createdAt as { seconds?: number } | undefined)?.seconds;
                const ts = sec ? new Date(sec * 1000).toLocaleString('en-IN') : 'Just now';
                return (
                  <div key={log.id} className="p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="uppercase text-[11px] font-bold text-[#2563EB]">{log.module}</span>
                      <span className="font-mono text-[11px] text-slate-500">{ts}</span>
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-white">{log.summary}</div>
                    <div className="text-[11px] text-slate-500">
                      {log.userName} ({log.action})
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden md:block overflow-x-auto max-h-[540px]">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase text-slate-500 sticky top-0">
                <tr>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Module</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAuditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No audit logs match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredAuditLogs.slice(0, 150).map((log) => {
                    const sec = (log.createdAt as { seconds?: number } | undefined)?.seconds;
                    const ts = sec ? new Date(sec * 1000).toLocaleString('en-IN') : 'Just now';
                    return (
                      <tr key={log.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">{ts}</td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-900 dark:text-white">{log.userName}</div>
                          <div className="text-[10px] text-slate-500">{log.userEmail}</div>
                        </td>
                        <td className="px-4 py-2.5 uppercase text-[11px] font-semibold text-[#2563EB]">{log.module}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px]">{log.action}</td>
                        <td className="px-4 py-2.5 text-slate-700 dark:text-slate-200">{log.summary}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create New Custom Role Modal */}
      {showNewRoleModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4">
          <form
            onSubmit={handleCreateRole}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-lg p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">{t('createRoleBtn')}</h3>
              <button type="button" onClick={() => setShowNewRoleModal(false)} className="h-9 w-9 flex items-center justify-center rounded-lg text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Role Name (English) *</label>
              <input
                required
                value={newRoleName}
                onChange={(e) => setNewRoleName(e.target.value)}
                placeholder="e.g. Dispatch Manager"
                className="w-full h-11 sm:h-9 px-3 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Role Name (Gujarati)</label>
              <input
                value={newRoleNameGu}
                onChange={(e) => setNewRoleNameGu(e.target.value)}
                placeholder="e.g. ડિસ્પેચ મેનેજર"
                className="w-full h-11 sm:h-9 px-3 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Description</label>
              <input
                value={newRoleDesc}
                onChange={(e) => setNewRoleDesc(e.target.value)}
                placeholder="Scope of permissions for this role"
                className="w-full h-11 sm:h-9 px-3 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewRoleModal(false)}
                className="flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-3 py-2 text-xs font-semibold rounded-lg sm:rounded border border-slate-300 dark:border-slate-700"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold rounded-lg sm:rounded bg-[#2563EB] text-white"
              >
                {t('createRoleBtn')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
