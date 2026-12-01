import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  User as UserIcon,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA';
import type { PrimaryNav } from '../types';
import { daysBetween, formatINR } from '../utils/format';
import { QuickMasterModal, type QuickModalKind } from './QuickModals';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    userProfile,
    activeRole,
    isSuperAdmin,
    activeBusiness,
    selectBusiness,
    activeNav,
    setActiveNav,
    setEntriesTab,
    setMastersTab,
    lang,
    setLang,
    t,
    theme,
    toggleTheme,
    logout,
    businessProfile,
    notificationSettings,
    products,
    sales,
    customers,
    vendors,
    toasts,
    dismissToast,
    can,
  } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [showQuickMenu, setShowQuickMenu] = useState(false);
  const [showAlerts, setShowAlerts] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [quickModal, setQuickModal] = useState<QuickModalKind>(null);
  const [showIOSInstall, setShowIOSInstall] = useState(false);

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  // Ctrl+K Global Search shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowSearch((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setShowSearch(false);
        setShowQuickMenu(false);
        setShowAlerts(false);
        setShowProfile(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Compute real live alerts (low stock + overdue customer invoices)
  const lowStockItems = useMemo(
    () => products.filter((p) => p.active && Number(p.currentStock) <= Number(p.minStock)),
    [products]
  );

  const overdueInvoices = useMemo(
    () =>
      sales.filter(
        (s) =>
          s.status === 'active' &&
          s.remainingBalance > 0 &&
          daysBetween(s.dueDate || s.saleDate) >= (notificationSettings.overdueThresholdDays || 1)
      ),
    [sales, notificationSettings.overdueThresholdDays]
  );

  const totalAlerts =
    (notificationSettings.lowStockAlerts ? lowStockItems.length : 0) +
    (notificationSettings.overdueCustomerAlerts ? overdueInvoices.length : 0);

  const navItems: Array<{ id: PrimaryNav; label: string; sub: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: t('nav_dashboard'), sub: t('nav_dashboard_sub'), icon: <LayoutDashboard className="w-4 h-4 shrink-0" /> },
    { id: 'entries', label: t('nav_entries'), sub: t('nav_entries_sub'), icon: <FileSpreadsheet className="w-4 h-4 shrink-0" /> },
    { id: 'masters', label: t('nav_masters'), sub: t('nav_masters_sub'), icon: <Database className="w-4 h-4 shrink-0" /> },
    { id: 'reports', label: t('nav_reports'), sub: t('nav_reports_sub'), icon: <BarChart3 className="w-4 h-4 shrink-0" /> },
    { id: 'settings', label: t('nav_settings'), sub: t('nav_settings_sub'), icon: <Settings className="w-4 h-4 shrink-0" /> },
  ];

  // Global search results
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ type: string; title: string; subtitle: string; onClick: () => void }> = [];
    customers
      .filter((c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((c) =>
        results.push({
          type: t('customer'),
          title: c.name,
          subtitle: `${c.phone} · ${formatINR(c.currentOutstanding)}`,
          onClick: () => {
            setActiveNav('masters');
            setMastersTab('customers');
            setShowSearch(false);
          },
        })
      );
    vendors
      .filter((v) => v.name.toLowerCase().includes(q) || v.phone.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((v) =>
        results.push({
          type: t('vendor'),
          title: v.name,
          subtitle: `${v.phone} · ${formatINR(v.currentOutstanding)}`,
          onClick: () => {
            setActiveNav('masters');
            setMastersTab('vendors');
            setShowSearch(false);
          },
        })
      );
    products
      .filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((p) =>
        results.push({
          type: t('product'),
          title: p.name,
          subtitle: `${p.sku} · Stock: ${p.currentStock} ${p.baseUnit}`,
          onClick: () => {
            setActiveNav('masters');
            setMastersTab('products');
            setShowSearch(false);
          },
        })
      );
    sales
      .filter((s) => s.invoiceNumber.toLowerCase().includes(q) || s.customerName.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((s) =>
        results.push({
          type: 'Invoice',
          title: s.invoiceNumber,
          subtitle: `${s.customerName} · ${formatINR(s.totalAmount)}`,
          onClick: () => {
            setActiveNav('entries');
            setEntriesTab('sales');
            setShowSearch(false);
          },
        })
      );
    return results;
  }, [searchQuery, customers, vendors, products, sales, setActiveNav, setMastersTab, setEntriesTab, t]);

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-slate-950 text-[#0F172A] dark:text-slate-100">
      {/* Desktop Vertical Sidebar */}
      <aside
        className={`no-print hidden lg:flex flex-col shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[256px]'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/vyaparsetu-logo.png" alt="VyaparSetu" className="w-8 h-8 rounded object-contain shrink-0" />
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-white truncate font-display">
                  {t('appName')}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {lang === 'gu' ? 'વ્યાપારસેતુ ERP' : 'VyaparSetu ERP'}
                </div>
              </div>
            )}
          </div>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Toggle Sidebar"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left transition-colors ${
                  active
                    ? 'bg-[#EFF6FF] dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-400 font-semibold'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                {item.icon}
                {!collapsed && (
                  <div className="min-w-0">
                    <div className="text-sm leading-tight truncate">{item.label}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{item.sub}</div>
                  </div>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Sidebar: PWA Install + Business Fiscal Summary */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          {!isInstalled && (isInstallable || isIOS) && (
            <button
              onClick={() => {
                if (isInstallable) void install();
                else if (isIOS) setShowIOSInstall(true);
              }}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded bg-[#0F172A] hover:bg-slate-800 text-white transition-colors"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              {!collapsed && <span>{t('installApp')}</span>}
            </button>
          )}
          {!collapsed && (
            <div className="px-3 py-2 rounded bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                {businessProfile.businessName || activeBusiness?.businessName || 'Business Workspace'}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {businessProfile.fiscalYear || activeBusiness?.fiscalYear} · INR (₹)
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {isSuperAdmin && (
          <div className="no-print bg-[#0F172A] text-white text-xs px-4 py-2 flex flex-wrap items-center justify-between gap-2">
            <span>
              Super Admin Mode — Viewing{' '}
              <strong>{businessProfile.businessName || activeBusiness?.businessName || activeBusiness?.id}</strong>
            </span>
            <button
              type="button"
              onClick={() => selectBusiness('')}
              className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] font-semibold"
            >
              Back to Super Admin Console
            </button>
          </div>
        )}
        {/* Offline Warning Banner */}
        {!isOnline && (
          <div className="no-print bg-amber-600 text-white text-xs font-medium px-4 py-2 flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>{t('offlineBanner')}</span>
          </div>
        )}

        {/* Top Header Bar */}
        <header className="no-print sticky top-0 z-30 h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-3">
          {/* Left: Business Identity */}
          <div className="flex items-center gap-3 min-w-0">
            <img src="/vyaparsetu-logo.png" alt="VyaparSetu" className="w-7 h-7 rounded object-contain lg:hidden shrink-0" />
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 max-w-[280px]">
              <Building2 className="w-4 h-4 text-[#2563EB] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {lang === 'gu' && businessProfile.businessNameGu
                    ? businessProfile.businessNameGu
                    : businessProfile.businessName || activeBusiness?.businessName || 'Business Workspace'}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate font-mono">
                  {businessProfile.gstin || businessProfile.fiscalYear || activeBusiness?.fiscalYear}
                </div>
              </div>
            </div>
            <div className="sm:hidden min-w-0">
              <div className="text-sm font-bold text-slate-900 dark:text-white truncate font-display">
                {t('appName')}
              </div>
              <div className="text-[10px] text-slate-500 truncate">
                {businessProfile.businessName || activeBusiness?.businessName || ''}
              </div>
            </div>
          </div>

          {/* Center: Global Search Button */}
          <button
            type="button"
            onClick={() => setShowSearch(true)}
            className="hidden md:flex items-center justify-between gap-4 flex-1 max-w-sm h-9 px-3 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t('searchPlaceholder')}</span>
            </span>
            <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0">
              Ctrl+K
            </kbd>
          </button>

          {/* Right: Language Switcher, Quick Add, Alerts, Theme, User */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Bilingual Switcher */}
            <div className="inline-flex rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap ${
                  lang === 'en' ? 'bg-[#0F172A] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                ENG
              </button>
              <button
                type="button"
                onClick={() => setLang('gu')}
                className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap ${
                  lang === 'gu' ? 'bg-[#0F172A] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                ગુજરાતી
              </button>
            </div>

            {/* Quick Add Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowQuickMenu((v) => !v);
                  setShowAlerts(false);
                  setShowProfile(false);
                }}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t('quickAdd')}</span>
              </button>
              {showQuickMenu && (
                <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg py-1.5 z-40">
                  {can('sales', 'add') && (
                    <button
                      onClick={() => {
                        setActiveNav('entries');
                        setEntriesTab('sales');
                        setShowQuickMenu(false);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      + {t('createSale')}
                    </button>
                  )}
                  {can('purchases', 'add') && (
                    <button
                      onClick={() => {
                        setActiveNav('entries');
                        setEntriesTab('purchase');
                        setShowQuickMenu(false);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      + {t('addPurchase')}
                    </button>
                  )}
                  {can('customer_payments', 'add') && (
                    <button
                      onClick={() => {
                        setActiveNav('entries');
                        setEntriesTab('customer_payments');
                        setShowQuickMenu(false);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      + {t('receiveCustomerPayment')}
                    </button>
                  )}
                  {can('vendor_payments', 'add') && (
                    <button
                      onClick={() => {
                        setActiveNav('entries');
                        setEntriesTab('vendor_payments');
                        setShowQuickMenu(false);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      + {t('payVendor')}
                    </button>
                  )}
                  {can('workers', 'add') && (
                    <button
                      onClick={() => {
                        setActiveNav('entries');
                        setEntriesTab('workers');
                        setShowQuickMenu(false);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      + {t('addWorkerEntry')}
                    </button>
                  )}
                  <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                  {can('masters', 'add') && (
                    <>
                      <button
                        onClick={() => {
                          setQuickModal('customer');
                          setShowQuickMenu(false);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        + {t('addCustomer')}
                      </button>
                      <button
                        onClick={() => {
                          setQuickModal('vendor');
                          setShowQuickMenu(false);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        + {t('addVendor')}
                      </button>
                      <button
                        onClick={() => {
                          setQuickModal('product');
                          setShowQuickMenu(false);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        + {t('addProduct')}
                      </button>
                      <button
                        onClick={() => {
                          setQuickModal('worker');
                          setShowQuickMenu(false);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        + {t('addWorker')}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Alerts Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowAlerts((v) => !v);
                  setShowQuickMenu(false);
                  setShowProfile(false);
                }}
                className="relative h-9 w-9 flex items-center justify-center rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                title={t('alerts')}
              >
                <Bell className="w-4 h-4" />
                {totalAlerts > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {totalAlerts > 99 ? '99+' : totalAlerts}
                  </span>
                )}
              </button>
              {showAlerts && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl p-4 z-40 max-h-96 overflow-y-auto">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{t('alerts')}</span>
                    <button onClick={() => setShowAlerts(false)} className="text-slate-400 hover:text-slate-700">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {lowStockItems.slice(0, 5).map((p) => (
                      <div key={p.id} className="p-2.5 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 text-xs">
                        <div className="font-semibold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{p.name}</span>
                        </div>
                        <div className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5 tabular-nums">
                          {t('currentStock')}: {p.currentStock} {p.baseUnit} (Min: {p.minStock})
                        </div>
                      </div>
                    ))}
                    {overdueInvoices.slice(0, 5).map((s) => (
                      <div key={s.id} className="p-2.5 rounded bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-xs">
                        <div className="font-semibold text-red-900 dark:text-red-300 truncate">
                          {s.customerName} ({s.invoiceNumber})
                        </div>
                        <div className="text-[11px] text-red-700 dark:text-red-400 mt-0.5 tabular-nums">
                          {formatINR(s.remainingBalance)} · {daysBetween(s.dueDate || s.saleDate)} {t('days')}
                        </div>
                      </div>
                    ))}
                    {totalAlerts === 0 && (
                      <div className="py-6 text-center text-xs text-slate-500">All stock and receivables look healthy.</div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="h-9 w-9 flex items-center justify-center rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              title="Toggle Theme"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {/* User Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowProfile((v) => !v);
                  setShowQuickMenu(false);
                  setShowAlerts(false);
                }}
                className="flex items-center gap-2 h-9 px-2.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <div className="w-6 h-6 rounded bg-[#0F172A] text-white text-xs font-bold flex items-center justify-center">
                  {(userProfile?.displayName || 'U').slice(0, 1).toUpperCase()}
                </div>
                <div className="hidden xl:block text-left">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white leading-tight max-w-[120px] truncate">
                    {userProfile?.displayName}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight max-w-[120px] truncate">
                    {activeRole?.name || userProfile?.roleId}
                  </div>
                </div>
              </button>
              {showProfile && (
                <div className="absolute right-0 mt-2 w-60 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl p-3 z-40">
                  <div className="pb-2.5 border-b border-slate-100 dark:border-slate-800">
                    <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <UserIcon className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span className="truncate">{userProfile?.displayName}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">{userProfile?.email}</div>
                    <div className="text-[11px] font-medium text-[#2563EB] mt-1">
                      {lang === 'gu' && activeRole?.nameGu ? activeRole.nameGu : activeRole?.name || userProfile?.roleId}
                    </div>
                  </div>
                  <button
                    onClick={logout}
                    className="mt-2 w-full flex items-center gap-2 px-2.5 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {t('logout')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7 pb-24 lg:pb-8 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom 5-Tab Bar (Matching Stitch Mobile Design) */}
      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 grid grid-cols-5">
        {navItems.map((item) => {
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveNav(item.id)}
              className={`flex flex-col items-center justify-center gap-1 px-1 transition-colors ${
                active ? 'text-[#2563EB] dark:text-blue-400 font-semibold' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {item.icon}
              <span className="text-[10px] leading-none truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Global Search Modal */}
      {showSearch && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 bg-slate-900/50 p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl overflow-hidden">
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('searchPlaceholder')}
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
              />
              <button onClick={() => setShowSearch(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {searchResults.length > 0 ? (
                searchResults.map((r, i) => (
                  <button
                    key={i}
                    onClick={r.onClick}
                    className="w-full px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{r.title}</div>
                      <div className="text-xs text-slate-500 truncate">{r.subtitle}</div>
                    </div>
                    <span className="text-[11px] font-medium text-[#2563EB] shrink-0">{r.type}</span>
                  </button>
                ))
              ) : (
                <div className="p-6 text-center text-xs text-slate-500">
                  {searchQuery.trim() ? t('noRecords') : 'Type a customer, vendor, product, or invoice number...'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* iOS Safari Install Guide */}
      {showIOSInstall && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white font-display">Install VyaparSetu on iOS</h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              1. Tap the <strong>Share</strong> icon in Safari.<br />
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
            <button
              onClick={() => setShowIOSInstall(false)}
              className="mt-4 w-full py-2 text-xs font-semibold rounded bg-[#0F172A] text-white"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Quick Master Add Modal */}
      <QuickMasterModal kind={quickModal} onClose={() => setQuickModal(null)} />

      {/* Global Toast Stack */}
      <div className="no-print fixed bottom-20 lg:bottom-5 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)]">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`px-4 py-3 rounded-lg shadow-lg border text-xs font-medium flex items-start justify-between gap-3 ${
              toast.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                : toast.type === 'error'
                ? 'bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
            }`}
          >
            <span className="leading-relaxed">{toast.text}</span>
            <button onClick={() => dismissToast(toast.id)} className="shrink-0 opacity-70 hover:opacity-100">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
