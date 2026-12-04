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
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  Shield,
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
  const [showMoreSheet, setShowMoreSheet] = useState(false);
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
        setShowMoreSheet(false);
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

  const mobileNavItems: Array<{
    id: Exclude<PrimaryNav, 'settings'> | 'more';
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'dashboard', label: t('nav_dashboard'), icon: <LayoutDashboard className="w-5 h-5 shrink-0" /> },
    { id: 'entries', label: t('nav_entries'), icon: <FileSpreadsheet className="w-5 h-5 shrink-0" /> },
    { id: 'masters', label: t('nav_masters'), icon: <Database className="w-5 h-5 shrink-0" /> },
    { id: 'reports', label: t('nav_reports'), icon: <BarChart3 className="w-5 h-5 shrink-0" /> },
    { id: 'more', label: t('nav_more'), icon: <MoreHorizontal className="w-5 h-5 shrink-0" /> },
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
        <header className="no-print sticky top-0 z-30 min-h-[56px] sm:h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Business Identity */}
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <img src="/vyaparsetu-logo.png" alt="VyaparSetu" className="w-8 h-8 rounded object-contain lg:hidden shrink-0" />
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 max-w-[260px] md:max-w-[280px] min-w-0">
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
            <div className="sm:hidden flex-1 min-w-0">
              <div className="text-sm font-bold text-slate-900 dark:text-white leading-tight truncate font-display">
                {t('appName')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                {lang === 'gu' && businessProfile.businessNameGu
                  ? businessProfile.businessNameGu
                  : businessProfile.businessName || activeBusiness?.businessName || ''}
              </div>
            </div>
          </div>

          {/* Center: Global Search Button */}
          <button
            type="button"
            onClick={() => setShowSearch(true)}
            className="hidden md:flex items-center justify-between gap-4 flex-1 max-w-sm h-9 px-3 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 transition-colors min-w-0"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t('searchPlaceholder')}</span>
            </span>
            <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0">
              Ctrl+K
            </kbd>
          </button>

          {/* Right: Mobile Search + Quick Add + Alerts + Desktop Language/Theme/User */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Mobile Search Button */}
            <button
              type="button"
              onClick={() => {
                setShowSearch(true);
                setShowQuickMenu(false);
                setShowAlerts(false);
              }}
              aria-label={t('search')}
              className="md:hidden h-10 w-10 flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            >
              <Search className="w-4 h-4" />
            </button>

            {/* Bilingual Switcher (Desktop/Tablet header; mobile lives cleanly inside More sheet) */}
            <div className="hidden sm:inline-flex rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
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
                aria-label={t('quickAdd')}
                className="inline-flex items-center justify-center gap-1.5 h-10 w-10 sm:h-9 sm:w-auto sm:px-3 rounded-md sm:rounded bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">{t('quickAdd')}</span>
              </button>
              {showQuickMenu && (
                <div className="absolute right-0 mt-2 w-60 max-w-[calc(100vw-1rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl py-1.5 z-40">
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
                className="relative h-10 w-10 sm:h-9 sm:w-9 flex items-center justify-center rounded-md sm:rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                title={t('alerts')}
                aria-label={t('alerts')}
              >
                <Bell className="w-4 h-4" />
                {totalAlerts > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {totalAlerts > 99 ? '99+' : totalAlerts}
                  </span>
                )}
              </button>
              {showAlerts && (
                <div className="absolute right-0 mt-2 w-[min(20rem,calc(100vw-1rem))] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl p-4 z-40 max-h-96 overflow-y-auto">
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

            {/* Theme Toggle (Desktop/Tablet header; mobile lives in More sheet) */}
            <button
              type="button"
              onClick={toggleTheme}
              className="hidden sm:flex h-9 w-9 items-center justify-center rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              title="Toggle Theme"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {/* User Profile (Desktop/Tablet header; mobile lives in More sheet) */}
            <div className="relative hidden sm:block">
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
        <main className="flex-1 p-3 sm:p-6 lg:p-7 pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-8 max-w-[1600px] w-full min-w-0 mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom 5-Tab Bar (Concise labels + safe-area support + More Sheet) */}
      <nav
        aria-label="Primary Navigation"
        className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 pb-[env(safe-area-inset-bottom)]"
      >
        {mobileNavItems.map((item) => {
          const active =
            item.id === 'more'
              ? showMoreSheet || activeNav === 'settings'
              : activeNav === item.id && !showMoreSheet;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'more') {
                  setShowMoreSheet((prev) => !prev);
                } else {
                  setShowMoreSheet(false);
                  setActiveNav(item.id);
                }
              }}
              className={`min-h-[56px] flex flex-col items-center justify-center gap-1 px-1 py-1.5 transition-colors ${
                active ? 'text-[#2563EB] dark:text-blue-400 font-semibold' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {item.icon}
              <span className="text-[11px] leading-tight text-center truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile More Options Bottom Sheet */}
      {showMoreSheet && (
        <div className="no-print lg:hidden fixed inset-0 z-40">
          <button
            type="button"
            aria-label={t('close')}
            onClick={() => setShowMoreSheet(false)}
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-[1px]"
          />
          <div className="absolute inset-x-0 bottom-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 rounded-t-2xl shadow-2xl max-h-[85vh] overflow-y-auto p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4">
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto" />
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white font-display">
                {t('nav_more_title')}
              </h3>
              <button
                type="button"
                onClick={() => setShowMoreSheet(false)}
                className="h-10 w-10 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* User & Business Summary */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#0F172A] text-white text-sm font-bold flex items-center justify-center shrink-0">
                  {(userProfile?.displayName || 'U').slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {userProfile?.displayName}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {userProfile?.email}
                  </div>
                </div>
              </div>
              <div className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#2563EB] dark:text-blue-400">
                  {lang === 'gu' && activeRole?.nameGu ? activeRole.nameGu : activeRole?.name || userProfile?.roleId}
                </span>
                <span className="text-slate-500 dark:text-slate-400 truncate max-w-[190px]">
                  {businessProfile.businessName || activeBusiness?.businessName}
                </span>
              </div>
            </div>

            {/* Settings & Super Admin Switch */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setActiveNav('settings');
                  setShowMoreSheet(false);
                }}
                className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Settings className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {t('moreOpenSettings')}
                    </div>
                    <div className="text-xs text-slate-500 truncate">{t('nav_settings_sub')}</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    selectBusiness('');
                    setShowMoreSheet(false);
                  }}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 flex items-center justify-center shrink-0">
                      <Shield className="w-4 h-4" />
                    </div>
                    <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {t('switchBusinessConsole')}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              )}
            </div>

            {/* Language & Theme Controls */}
            <div className="grid grid-cols-2 gap-2">
              <div className="col-span-2 grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`min-h-[44px] rounded-lg text-xs font-bold transition-colors ${
                    lang === 'en' ? 'bg-[#0F172A] text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  English (ENG)
                </button>
                <button
                  type="button"
                  onClick={() => setLang('gu')}
                  className={`min-h-[44px] rounded-lg text-xs font-bold transition-colors ${
                    lang === 'gu' ? 'bg-[#0F172A] text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  ગુજરાતી (GU)
                </button>
              </div>

              <button
                type="button"
                onClick={toggleTheme}
                className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                <span>{theme === 'light' ? 'Dark Mode' : 'Light Mode'}</span>
              </button>

              {!isInstalled && (isInstallable || isIOS) ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreSheet(false);
                    if (isInstallable) void install();
                    else if (isIOS) setShowIOSInstall(true);
                  }}
                  className="min-h-[44px] px-3 rounded-xl bg-[#0F172A] text-white flex items-center justify-center gap-2 text-xs font-semibold"
                >
                  <Download className="w-4 h-4" />
                  <span>{t('installApp')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreSheet(false);
                    setShowSearch(true);
                  }}
                  className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Search className="w-4 h-4" />
                  <span>{t('search')}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowMoreSheet(false);
                logout();
              }}
              className="w-full min-h-[48px] px-4 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 text-red-600 dark:text-red-400 text-sm font-bold flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              <span>{t('logout')}</span>
            </button>
          </div>
        </div>
      )}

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
      <div className="no-print fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-5 right-3 sm:right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100%-1.5rem)] sm:w-[calc(100%-2rem)]">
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
            <span className="leading-relaxed min-w-0 break-words flex-1">{toast.text}</span>
            <button onClick={() => dismissToast(toast.id)} className="shrink-0 opacity-70 hover:opacity-100">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
