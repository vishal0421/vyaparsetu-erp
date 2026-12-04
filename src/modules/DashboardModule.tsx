import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  CreditCard,
  IndianRupee,
  Package,
  Plus,
  ShoppingBag,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AccessDeniedBanner } from '../components/AuthScreen';
import { QuickMasterModal, type QuickModalKind } from '../components/QuickModals';
import { useApp } from '../context/AppContext';
import { addDaysISO, daysBetween, formatINR, formatNumber, todayISO } from '../utils/format';

export const DashboardModule: React.FC = () => {
  const {
    t,
    can,
    hideSensitive,
    setActiveNav,
    setEntriesTab,
    setMastersTab,
    sales,
    purchases,
    customers,
    vendors,
    products,
    workers,
    customerPayments,
    vendorPayments,
    workerEntries,
    workerPayments,
    dataLoading,
  } = useApp();

  const [trendMode, setTrendMode] = useState<'weekly' | 'monthly'>('weekly');
  const [quickModal, setQuickModal] = useState<QuickModalKind>(null);

  const today = todayISO();

  const metrics = useMemo(() => {
    const activeSales = sales.filter((s) => s.status === 'active');
    const activePurchases = purchases.filter((p) => p.status === 'active');
    const activeWorkerEntries = workerEntries.filter((w) => w.status === 'active');

    const todaysSales = activeSales
      .filter((s) => s.saleDate === today)
      .reduce((acc, s) => acc + Number(s.totalAmount || 0), 0);

    const todaysPurchases = activePurchases
      .filter((p) => p.purchaseDate === today)
      .reduce((acc, p) => acc + Number(p.totalAmount || 0), 0);

    const customerOutstanding = customers.reduce((acc, c) => acc + Math.max(0, Number(c.currentOutstanding || 0)), 0);
    const vendorOutstanding = vendors.reduce((acc, v) => acc + Math.max(0, Number(v.currentOutstanding || 0)), 0);

    const stockValue = products
      .filter((p) => p.active)
      .reduce((acc, p) => {
        const unitCost = Number(p.purchasePrice || 0);
        return acc + Number(p.currentStock || 0) * unitCost;
      }, 0);

    const pendingWorkerWages = workers.reduce((acc, w) => acc + Math.max(0, Number(w.pendingWages || 0)), 0);

    const receiptsToday =
      customerPayments.filter((p) => p.paymentDate === today).reduce((a, p) => a + Number(p.amount || 0), 0) +
      activeSales.filter((s) => s.saleDate === today).reduce((a, s) => a + Number(s.amountReceived || 0), 0);

    const paymentsMadeToday =
      vendorPayments.filter((p) => p.paymentDate === today).reduce((a, p) => a + Number(p.amount || 0), 0) +
      workerPayments.filter((p) => p.paymentDate === today).reduce((a, p) => a + Number(p.amount || 0), 0) +
      activePurchases.filter((p) => p.purchaseDate === today).reduce((a, p) => a + Number(p.amountPaid || 0), 0);

    const totalRevenueExclGst = activeSales.reduce((a, s) => a + (Number(s.subtotal || 0) - Number(s.discount || 0)), 0);
    const totalCogs = activeSales.reduce((a, s) => a + Number(s.estimatedCost || 0), 0);
    const totalWages = activeWorkerEntries.reduce((a, w) => a + Number(w.grossAmount || 0), 0);
    const estimatedProfit = Number((totalRevenueExclGst - totalCogs - totalWages).toFixed(2));

    return {
      todaysSales,
      todaysPurchases,
      customerOutstanding,
      vendorOutstanding,
      stockValue,
      totalActiveSkus: products.filter((p) => p.active).length,
      pendingWorkerWages,
      receiptsToday,
      paymentsMadeToday,
      estimatedProfit,
    };
  }, [sales, purchases, customers, vendors, products, workers, customerPayments, vendorPayments, workerEntries, workerPayments, today]);

  // Weekly (last 7 days) or Monthly (last 6 months) chart data
  const chartData = useMemo(() => {
    const activeSales = sales.filter((s) => s.status === 'active');
    const activePurchases = purchases.filter((p) => p.status === 'active');

    if (trendMode === 'weekly') {
      const days: Array<{ label: string; sales: number; purchases: number }> = [];
      for (let i = 6; i >= 0; i--) {
        const d = addDaysISO(today, -i);
        const daySales = activeSales.filter((s) => s.saleDate === d).reduce((a, s) => a + Number(s.totalAmount || 0), 0);
        const dayPurchases = activePurchases.filter((p) => p.purchaseDate === d).reduce((a, p) => a + Number(p.totalAmount || 0), 0);
        days.push({ label: d.slice(5), sales: Number(daySales.toFixed(2)), purchases: Number(dayPurchases.toFixed(2)) });
      }
      return days;
    }

    const monthsMap = new Map<string, { label: string; sales: number; purchases: number }>();
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      monthsMap.set(key, { label: key, sales: 0, purchases: 0 });
    }
    activeSales.forEach((s) => {
      const key = s.saleDate.slice(0, 7);
      if (monthsMap.has(key)) monthsMap.get(key)!.sales += Number(s.totalAmount || 0);
    });
    activePurchases.forEach((p) => {
      const key = p.purchaseDate.slice(0, 7);
      if (monthsMap.has(key)) monthsMap.get(key)!.purchases += Number(p.totalAmount || 0);
    });
    return Array.from(monthsMap.values());
  }, [sales, purchases, trendMode, today]);

  // Top-selling products
  const topProducts = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; unit: string; revenue: number }>();
    sales
      .filter((s) => s.status === 'active')
      .forEach((s) => {
        s.items.forEach((item) => {
          const prev = map.get(item.productId) || { name: item.productName, qty: 0, unit: item.baseUnit, revenue: 0 };
          prev.qty += Number(item.baseQuantity || item.quantity || 0);
          prev.revenue += Number(item.lineTotal || 0);
          map.set(item.productId, prev);
        });
      });
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [sales]);

  // Low stock alerts
  const lowStockProducts = useMemo(
    () => products.filter((p) => p.active && Number(p.currentStock) <= Number(p.minStock)).slice(0, 6),
    [products]
  );

  // Overdue customer balances with overdue days
  const overdueCustomers = useMemo(() => {
    const byCust = new Map<string, { customerName: string; phone: string; balance: number; oldestDate: string; count: number }>();
    sales
      .filter((s) => s.status === 'active' && Number(s.remainingBalance) > 0)
      .forEach((s) => {
        const refDate = s.dueDate || s.saleDate;
        const days = daysBetween(refDate, today);
        if (days > 0 || Number(s.remainingBalance) > 0) {
          const prev = byCust.get(s.customerId) || {
            customerName: s.customerName,
            phone: s.customerPhone || '',
            balance: 0,
            oldestDate: refDate,
            count: 0,
          };
          prev.balance += Number(s.remainingBalance);
          prev.count += 1;
          if (refDate < prev.oldestDate) prev.oldestDate = refDate;
          byCust.set(s.customerId, prev);
        }
      });
    return Array.from(byCust.values())
      .map((item) => ({ ...item, overdueDays: daysBetween(item.oldestDate, today) }))
      .sort((a, b) => b.overdueDays - a.overdueDays || b.balance - a.balance)
      .slice(0, 6);
  }, [sales, today]);

  if (!can('dashboard', 'view')) {
    return <AccessDeniedBanner />;
  }

  const hideProfit = hideSensitive('hideProfitMetrics');
  const hidePurchase = hideSensitive('hidePurchasePrices') || !can('purchases', 'view');

  const quickActions = [
    { label: t('addPurchase'), show: can('purchases', 'add'), onClick: () => { setActiveNav('entries'); setEntriesTab('purchase'); } },
    { label: t('createSale'), show: can('sales', 'add'), onClick: () => { setActiveNav('entries'); setEntriesTab('sales'); } },
    { label: t('addWorkerEntry'), show: can('workers', 'add'), onClick: () => { setActiveNav('entries'); setEntriesTab('workers'); } },
    { label: t('receiveCustomerPayment'), show: can('customer_payments', 'add'), onClick: () => { setActiveNav('entries'); setEntriesTab('customer_payments'); } },
    { label: t('payVendor'), show: can('vendor_payments', 'add'), onClick: () => { setActiveNav('entries'); setEntriesTab('vendor_payments'); } },
    { label: t('payWorker'), show: can('workers', 'add'), onClick: () => { setActiveNav('entries'); setEntriesTab('workers'); } },
    { label: t('addCustomer'), show: can('masters', 'add'), onClick: () => setQuickModal('customer') },
    { label: t('addProduct'), show: can('masters', 'add'), onClick: () => setQuickModal('product') },
  ].filter((a) => a.show);

  const showInitialSkeleton =
    dataLoading && sales.length === 0 && purchases.length === 0 && customers.length === 0 && products.length === 0;

  return (
    <div className="space-y-4 sm:space-y-6 min-w-0">
      {/* Header & Desktop Top Shortcuts */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white font-display">{t('nav_dashboard')}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t('nav_dashboard_sub')} · {today}
          </p>
        </div>
        <div className="hidden sm:flex flex-wrap items-center gap-2">
          {quickActions.slice(0, 4).map((act) => (
            <button
              key={act.label}
              type="button"
              onClick={act.onClick}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[#2563EB]" />
              {act.label}
            </button>
          ))}
        </div>
      </div>

      {/* Primary KPI Grid First (2 columns on phone so metrics appear immediately without scrolling) */}
      {showInitialSkeleton ? (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-24 sm:h-28 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-3.5 flex flex-col justify-between animate-pulse"
            >
              <div className="h-3 w-20 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="h-6 w-24 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="h-2.5 w-16 bg-slate-100 dark:bg-slate-800/70 rounded" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-3.5 sm:p-4 min-w-0">
            <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold text-slate-500">
              <span className="truncate">{t('todaysSales')}</span>
              <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center shrink-0">
                <TrendingUp className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="mt-2 text-lg sm:text-2xl font-bold text-slate-900 dark:text-white font-display tabular-nums truncate">
              {formatINR(metrics.todaysSales)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 truncate">
              {sales.filter((s) => s.status === 'active' && s.saleDate === today).length} bills today
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-3.5 sm:p-4 min-w-0">
            <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold text-slate-500">
              <span className="truncate">{t('todaysPurchases')}</span>
              <span className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] flex items-center justify-center shrink-0">
                <ShoppingBag className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="mt-2 text-lg sm:text-2xl font-bold text-slate-900 dark:text-white font-display tabular-nums truncate">
              {hidePurchase ? '••••••' : formatINR(metrics.todaysPurchases)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 truncate">
              {hidePurchase ? t('restrictedField') : `${purchases.filter((p) => p.status === 'active' && p.purchaseDate === today).length} GRNs today`}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-3.5 sm:p-4 min-w-0">
            <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold text-slate-500">
              <span className="truncate">{t('customerOutstanding')}</span>
              <span className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center shrink-0">
                <ArrowDownLeft className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="mt-2 text-lg sm:text-2xl font-bold text-amber-700 dark:text-amber-400 font-display tabular-nums truncate">
              {formatINR(metrics.customerOutstanding)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 truncate">
              {overdueCustomers.length} parties due
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-3.5 sm:p-4 min-w-0">
            <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold text-slate-500">
              <span className="truncate">{t('vendorOutstanding')}</span>
              <span className="w-7 h-7 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="mt-2 text-lg sm:text-2xl font-bold text-red-700 dark:text-red-400 font-display tabular-nums truncate">
              {hidePurchase ? '••••••' : formatINR(metrics.vendorOutstanding)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 truncate">
              {hidePurchase ? t('restrictedField') : `${vendors.filter((v) => Number(v.currentOutstanding) > 0).length} payable`}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-3.5 sm:p-4 min-w-0">
            <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold text-slate-500">
              <span className="truncate">{t('currentStockValue')}</span>
              <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                <Package className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="mt-2 text-lg sm:text-2xl font-bold text-slate-900 dark:text-white font-display tabular-nums truncate">
              {hidePurchase ? `${metrics.totalActiveSkus} SKUs` : formatINR(metrics.stockValue)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 truncate">
              {metrics.totalActiveSkus} SKUs · {lowStockProducts.length} low
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-3.5 sm:p-4 min-w-0">
            <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold text-slate-500">
              <span className="truncate">{t('pendingWorkerWages')}</span>
              <span className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] flex items-center justify-center shrink-0">
                <Users className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="mt-2 text-lg sm:text-2xl font-bold text-slate-900 dark:text-white font-display tabular-nums truncate">
              {formatINR(metrics.pendingWorkerWages)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 truncate">
              {workers.filter((w) => w.active).length} active
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-3.5 sm:p-4 min-w-0">
            <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold text-slate-500">
              <span className="truncate">{t('paymentsReceivedToday')}</span>
              <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center shrink-0">
                <Wallet className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="mt-2 text-lg sm:text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-display tabular-nums truncate">
              {formatINR(metrics.receiptsToday)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 truncate">
              Out: {formatINR(metrics.paymentsMadeToday)}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-3.5 sm:p-4 min-w-0">
            <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold text-slate-500">
              <span className="truncate">{t('estimatedProfit')}</span>
              <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center shrink-0">
                <IndianRupee className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="mt-2 text-lg sm:text-2xl font-bold text-slate-900 dark:text-white font-display tabular-nums truncate">
              {hideProfit ? '••••••' : formatINR(metrics.estimatedProfit)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 truncate">
              {hideProfit ? t('restrictedField') : 'Rev − COGS − Wages'}
            </div>
          </div>
        </div>
      )}

      {/* Quick Actions Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-3.5">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-2.5">{t('quickActions')}</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {quickActions.map((act) => (
            <button
              key={act.label}
              type="button"
              onClick={act.onClick}
              className="min-h-[44px] sm:min-h-0 px-2.5 py-2 text-xs font-semibold rounded-lg sm:rounded bg-slate-50 dark:bg-slate-800/70 hover:bg-[#EFF6FF] dark:hover:bg-blue-950/50 hover:text-[#2563EB] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-center transition-colors leading-tight"
            >
              <span className="line-clamp-2">{act.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
        <div className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-4 sm:p-5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white font-display">{t('salesVsPurchase')}</h2>
              <p className="text-xs text-slate-500">Live aggregated totals from Firestore transactions</p>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTrendMode('weekly')}
                className={`min-h-[36px] sm:min-h-0 px-3 py-1 rounded font-medium ${
                  trendMode === 'weekly' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
                }`}
              >
                7 Days
              </button>
              <button
                type="button"
                onClick={() => setTrendMode('monthly')}
                className={`min-h-[36px] sm:min-h-0 px-3 py-1 rounded font-medium ${
                  trendMode === 'monthly' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
                }`}
              >
                6 Months
              </button>
            </div>
          </div>
          <div className="h-56 sm:h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
              {trendMode === 'weekly' ? (
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => formatINR(Number(val ?? 0))} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="sales" name={t('tab_sales')} fill="#2563EB" radius={[4, 4, 0, 0]} />
                  {!hidePurchase && <Bar dataKey="purchases" name={t('tab_purchase')} fill="#0F172A" radius={[4, 4, 0, 0]} />}
                </BarChart>
              ) : (
                <AreaChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => formatINR(Number(val ?? 0))} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Area type="monotone" dataKey="sales" name={t('tab_sales')} stroke="#2563EB" fill="#DBEAFE" />
                  {!hidePurchase && <Area type="monotone" dataKey="purchases" name={t('tab_purchase')} stroke="#0F172A" fill="#E2E8F0" />}
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top-Selling Products */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white font-display mb-4">{t('topSellingProducts')}</h2>
          {topProducts.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">{t('noRecords')}</div>
          ) : (
            <div className="space-y-3">
              {topProducts.map((p, idx) => (
                <div key={p.name} className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {idx + 1}. {p.name}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {formatNumber(p.qty)} {p.unit}
                    </div>
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                    {formatINR(p.revenue)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Operational Alerts & Recent Activity Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Overdue Customers */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white font-display flex items-center gap-2">
              <Clock className="w-4 h-4 text-red-600" />
              {t('overdueCustomers')}
            </h2>
            {can('customer_payments', 'add') && (
              <button
                onClick={() => {
                  setActiveNav('entries');
                  setEntriesTab('customer_payments');
                }}
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                {t('receiveCustomerPayment')} →
              </button>
            )}
          </div>
          {overdueCustomers.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">{t('noRecords')}</div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                {overdueCustomers.map((c) => (
                  <div key={c.customerName} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">{c.customerName}</div>
                      <div className="text-[11px] text-slate-500">
                        {c.phone} · {c.count} bills ·{' '}
                        <span className={c.overdueDays > 0 ? 'text-red-600 font-semibold' : 'text-amber-600'}>
                          {c.overdueDays} {t('days')}
                        </span>
                      </div>
                    </div>
                    <div className="font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                      {formatINR(c.balance)}
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-left">{t('customer')}</th>
                      <th className="px-3 py-2 text-right">{t('overdueDays')}</th>
                      <th className="px-3 py-2 text-right">{t('remainingBalance')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {overdueCustomers.map((c) => (
                      <tr key={c.customerName}>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-900 dark:text-white">{c.customerName}</div>
                          <div className="text-[11px] text-slate-500">{c.phone} · {c.count} bills</div>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          <span className={`font-semibold ${c.overdueDays > 0 ? 'text-red-600 dark:text-red-400' : 'text-amber-600'}`}>
                            {c.overdueDays} {t('days')}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-slate-900 dark:text-white tabular-nums">
                          {formatINR(c.balance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Low Stock Alerts */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white font-display flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              {t('lowStockAlerts')}
            </h2>
            <button
              onClick={() => {
                setActiveNav('masters');
                setMastersTab('products');
              }}
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              {t('productsMaster')} →
            </button>
          </div>
          {lowStockProducts.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">All products are above minimum stock levels.</div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                {lowStockProducts.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">{p.name}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{p.sku} · Min: {formatNumber(p.minStock)} {p.baseUnit}</div>
                    </div>
                    <div className="font-bold text-red-600 dark:text-red-400 tabular-nums shrink-0">
                      {formatNumber(p.currentStock)} {p.baseUnit}
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-left">{t('product')}</th>
                      <th className="px-3 py-2 text-right">{t('currentStock')}</th>
                      <th className="px-3 py-2 text-right">{t('minStock')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {lowStockProducts.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-900 dark:text-white">{p.name}</div>
                          <div className="text-[11px] text-slate-500 font-mono">{p.sku}</div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-red-600 dark:text-red-400 tabular-nums">
                          {formatNumber(p.currentStock)} {p.baseUnit}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-400 tabular-nums">
                          {formatNumber(p.minStock)} {p.baseUnit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Recent Sales & Purchases */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white font-display mb-3">{t('recentTransactions')}</h2>
          <div className="space-y-2">
            {[
              ...sales.slice(0, 4).map((s) => ({
                id: s.id,
                kind: 'Sale',
                ref: s.invoiceNumber,
                party: s.customerName,
                date: s.saleDate,
                amount: s.totalAmount,
                status: s.status === 'reversed' ? 'reversed' : s.paymentStatus,
              })),
              ...(!hidePurchase
                ? purchases.slice(0, 4).map((p) => ({
                    id: p.id,
                    kind: 'Purchase',
                    ref: p.grnNumber,
                    party: p.vendorName,
                    date: p.purchaseDate,
                    amount: p.totalAmount,
                    status: p.status === 'reversed' ? 'reversed' : p.paymentStatus,
                  }))
                : []),
            ]
              .sort((a, b) => b.date.localeCompare(a.date))
              .slice(0, 6)
              .map((tx) => (
                <div key={tx.id} className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-800 last:border-0 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      {tx.ref} · {tx.party}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {tx.kind} · {tx.date} · {t(tx.status)}
                    </div>
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                    {formatINR(tx.amount)}
                  </div>
                </div>
              ))}
            {sales.length === 0 && purchases.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-500">{t('noRecords')}</div>
            )}
          </div>
        </div>

        {/* Recent Worker Entries & Payouts */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white font-display flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#2563EB]" />
              {t('recentWorkerActivity')}
            </h2>
            {can('workers', 'view') && (
              <button
                onClick={() => {
                  setActiveNav('entries');
                  setEntriesTab('workers');
                }}
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                {t('tab_workers')} →
              </button>
            )}
          </div>
          <div className="space-y-2">
            {workerEntries.slice(0, 4).map((we) => (
              <div key={we.id} className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-800 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-white truncate">
                    {we.workerCode} · {we.workerName}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {we.entryDate} · {we.workDescription} ({we.quantity} {we.unit})
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-slate-900 dark:text-white tabular-nums">{formatINR(we.grossAmount)}</div>
                  {we.advancePaid > 0 && (
                    <div className="text-[10px] text-red-600 tabular-nums">Adv: -{formatINR(we.advancePaid)}</div>
                  )}
                </div>
              </div>
            ))}
            {workerPayments.slice(0, 2).map((wp) => (
              <div key={wp.id} className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-800 last:border-0 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                    {wp.slipNumber} · {wp.workerName}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {wp.paymentDate} · {wp.purpose || wp.paymentType}
                  </div>
                </div>
                <div className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                  {formatINR(wp.amount)}
                </div>
              </div>
            ))}
            {workerEntries.length === 0 && workerPayments.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-500">{t('noRecords')}</div>
            )}
          </div>
        </div>
      </div>

      <QuickMasterModal kind={quickModal} onClose={() => setQuickModal(null)} />
    </div>
  );
};
