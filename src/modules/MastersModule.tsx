import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Edit3,
  History,
  Package,
  Plus,
  Search,
  Sliders,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { AccessDeniedBanner } from '../components/AuthScreen';
import { QuickMasterModal, type QuickModalKind } from '../components/QuickModals';
import { useApp } from '../context/AppContext';
import {
  deleteMasterDoc,
  recordStockAdjustment,
  saveSettingsSection,
  updateCustomer,
  updateProduct,
  updateVendor,
  updateWorker,
} from '../services/erpService';
import type { Customer, MastersSubTab, Product, Vendor, Worker } from '../types';
import { formatINR, formatNumber, getCompatibleUnits, todayISO } from '../utils/format';

export const MastersModule: React.FC = () => {
  const {
    t,
    can,
    hideSensitive,
    isAdmin,
    mastersTab,
    setMastersTab,
    customers,
    vendors,
    products,
    workers,
    sales,
    purchases,
    customerPayments,
    vendorPayments,
    inventoryMovements,
    mastersConfig,
    notify,
  } = useApp();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [quickModal, setQuickModal] = useState<QuickModalKind>(null);

  // Edit modals
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editingWorker, setEditingWorker] = useState<Worker | null>(null);

  // Ledger / Stock Adjustment modals
  const [ledgerParty, setLedgerParty] = useState<{ kind: 'customer' | 'vendor'; id: string; name: string } | null>(null);
  const [adjustProduct, setAdjustProduct] = useState<Product | null>(null);
  const [adjQty, setAdjQty] = useState('0');
  const [adjUnit, setAdjUnit] = useState('KG');
  const [adjReason, setAdjReason] = useState('');
  const [adjDate, setAdjDate] = useState(todayISO());
  const [showStockLedger, setShowStockLedger] = useState(false);

  // Configurable masters inputs
  const [newUnit, setNewUnit] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newMethod, setNewMethod] = useState('');
  const [newMachine, setNewMachine] = useState('');

  const [busy, setBusy] = useState(false);

  if (!can('masters', 'view')) {
    return <AccessDeniedBanner />;
  }

  const hidePurchase = hideSensitive('hidePurchasePrices');
  const lockCreditLimit = hideSensitive('lockCreditLimitEdit');

  const tabs: Array<{ id: MastersSubTab; label: string; icon: React.ReactNode }> = [
    { id: 'customers', label: t('customersMaster'), icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'vendors', label: t('vendorsMaster'), icon: <UserCheck className="w-3.5 h-3.5" /> },
    { id: 'products', label: t('productsMaster'), icon: <Package className="w-3.5 h-3.5" /> },
    { id: 'workers', label: t('workersMaster'), icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'config', label: t('configMaster'), icon: <Sliders className="w-3.5 h-3.5" /> },
  ];

  const q = search.trim().toLowerCase();
  const matchStatus = (active: boolean) => statusFilter === 'all' || (statusFilter === 'active' ? active : !active);

  const filteredCustomers = useMemo(
    () =>
      customers.filter(
        (c) =>
          matchStatus(c.active) &&
          (!q || c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q) || (c.gstin || '').toLowerCase().includes(q))
      ),
    [customers, q, statusFilter]
  );

  const filteredVendors = useMemo(
    () =>
      vendors.filter(
        (v) =>
          matchStatus(v.active) &&
          (!q || v.name.toLowerCase().includes(q) || v.phone.toLowerCase().includes(q) || (v.gstin || '').toLowerCase().includes(q))
      ),
    [vendors, q, statusFilter]
  );

  const filteredProducts = useMemo(
    () =>
      products.filter(
        (p) =>
          matchStatus(p.active) &&
          (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
      ),
    [products, q, statusFilter]
  );

  const filteredWorkers = useMemo(
    () =>
      workers.filter(
        (w) =>
          matchStatus(w.active) &&
          (!q || w.name.toLowerCase().includes(q) || w.code.toLowerCase().includes(q) || (w.phone || '').toLowerCase().includes(q))
      ),
    [workers, q, statusFilter]
  );

  const handleSaveMasterConfig = async (next: typeof mastersConfig) => {
    setBusy(true);
    try {
      await saveSettingsSection('masters_config', next as unknown as Record<string, unknown>);
      notify('success', t('savedSuccess'));
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update configuration.');
    } finally {
      setBusy(false);
    }
  };

  const handleStockAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustProduct) return;
    setBusy(true);
    try {
      await recordStockAdjustment({
        productId: adjustProduct.id,
        quantityDelta: Number(adjQty),
        unit: adjUnit,
        reason: adjReason,
        adjustmentDate: adjDate,
      });
      notify('success', 'Stock adjustment saved and recorded in movement ledger.');
      setAdjustProduct(null);
      setAdjQty('0');
      setAdjReason('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Adjustment failed.');
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    'w-full h-11 sm:h-9 px-3 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-600/15';

  return (
    <div className="space-y-4 sm:space-y-5 min-w-0">
      {/* Header & Sub-Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white font-display">{t('nav_masters')}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t('nav_masters_sub')}</p>
        </div>
        {mastersTab !== 'config' && can('masters', 'add') && (
          <button
            type="button"
            onClick={() => {
              const map: Record<Exclude<MastersSubTab, 'config'>, QuickModalKind> = {
                customers: 'customer',
                vendors: 'vendor',
                products: 'product',
                workers: 'worker',
              };
              setQuickModal(map[mastersTab]);
            }}
            className="w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg sm:rounded bg-[#0F172A] hover:bg-slate-800 text-white whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {mastersTab === 'customers'
              ? t('addCustomer')
              : mastersTab === 'vendors'
              ? t('addVendor')
              : mastersTab === 'products'
              ? t('addProduct')
              : t('addWorker')}
          </button>
        )}
      </div>

      {/* Sub-navigation bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
        {tabs.map((tb) => {
          const active = mastersTab === tb.id;
          return (
            <button
              key={tb.id}
              type="button"
              onClick={() => {
                setMastersTab(tb.id);
                setSearch('');
                setShowStockLedger(false);
              }}
              className={`inline-flex items-center gap-2 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-semibold rounded-lg sm:rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {tb.icon}
              {tb.label}
            </button>
          );
        })}
      </div>

      {/* Filter Bar for Entity Tables */}
      {mastersTab !== 'config' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-3">
          <div className="relative flex-1 min-w-0 sm:max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 sm:top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`${t('search')}...`}
              className="w-full h-11 sm:h-9 pl-9 pr-3 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {mastersTab === 'products' && (
              <button
                type="button"
                onClick={() => setShowStockLedger((v) => !v)}
                className={`min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg sm:rounded border ${
                  showStockLedger
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                {t('stockLedger')}
              </button>
            )}
            <div className="inline-flex rounded-lg sm:rounded bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
              {(['all', 'active', 'inactive'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[36px] sm:min-h-0 px-2.5 py-1 rounded font-medium ${
                    statusFilter === st ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
                  }`}
                >
                  {t(st)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CUSTOMERS LIST */}
      {mastersTab === 'customers' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg overflow-hidden">
          {/* Mobile Customer Cards */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {filteredCustomers.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-500">{t('noRecords')}</div>
            ) : (
              filteredCustomers.map((c) => (
                <div key={c.id} className="p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{c.name}</div>
                      <div className="text-slate-500">{c.phone} {c.email ? `· ${c.email}` : ''}</div>
                      {c.gstin && <div className="text-[11px] font-mono text-slate-500">GSTIN: {c.gstin}</div>}
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${c.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                      {c.active ? t('active') : t('inactive')}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                    <div>
                      <div className="text-[10px] text-slate-500">{t('creditLimit')}</div>
                      <div className="font-semibold tabular-nums">{formatINR(c.creditLimit || 0)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-500">{t('remainingBalance')}</div>
                      <div className="font-bold tabular-nums text-amber-700 dark:text-amber-400">{formatINR(c.currentOutstanding)}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLedgerParty({ kind: 'customer', id: c.id, name: c.name })}
                      className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold"
                    >
                      Ledger
                    </button>
                    {can('masters', 'edit') && (
                      <button
                        type="button"
                        onClick={() => setEditingCustomer(c)}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600"
                        title={t('edit')}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    )}
                    {can('masters', 'delete') && (
                      <button
                        type="button"
                        onClick={() => deleteMasterDoc('customers', c.id, c.name).then(() => notify('success', 'Deleted'))}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-red-200 text-red-600"
                        title={t('delete')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3 text-left">{t('customer')}</th>
                  <th className="px-4 py-3 text-left">{t('phone')} / {t('email')}</th>
                  <th className="px-4 py-3 text-left">{t('gstin')}</th>
                  <th className="px-4 py-3 text-right">{t('creditLimit')}</th>
                  <th className="px-4 py-3 text-right">{t('remainingBalance')}</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredCustomers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{c.name}</div>
                      {c.address && <div className="text-[11px] text-slate-500 truncate max-w-xs">{c.address}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800 dark:text-slate-200">{c.phone}</div>
                      <div className="text-[11px] text-slate-500">{c.email || '—'}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-400">{c.gstin || '—'}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                      {formatINR(c.creditLimit || 0)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-amber-700 dark:text-amber-400">
                      {formatINR(c.currentOutstanding)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={`font-semibold ${c.active ? 'text-emerald-600' : 'text-slate-400'}`}>
                        {c.active ? t('active') : t('inactive')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => setLedgerParty({ kind: 'customer', id: c.id, name: c.name })}
                          className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium"
                        >
                          Ledger
                        </button>
                        {can('masters', 'edit') && (
                          <button
                            onClick={() => setEditingCustomer(c)}
                            className="p-1.5 rounded text-slate-500 hover:text-[#2563EB]"
                            title={t('edit')}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {can('masters', 'delete') && (
                          <button
                            onClick={() => deleteMasterDoc('customers', c.id, c.name).then(() => notify('success', 'Deleted'))}
                            className="p-1.5 rounded text-slate-500 hover:text-red-600"
                            title={t('delete')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredCustomers.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">{t('noRecords')}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VENDORS LIST */}
      {mastersTab === 'vendors' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg overflow-hidden">
          {/* Mobile Vendor Cards */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {filteredVendors.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-500">{t('noRecords')}</div>
            ) : (
              filteredVendors.map((v) => (
                <div key={v.id} className="p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{v.name}</div>
                      <div className="text-slate-500">{v.phone} {v.email ? `· ${v.email}` : ''}</div>
                      {v.gstin && <div className="text-[11px] font-mono text-slate-500">GSTIN: {v.gstin}</div>}
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${v.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                      {v.active ? t('active') : t('inactive')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                    <span className="text-slate-500">{t('remainingBalance')}</span>
                    <span className="font-bold tabular-nums text-red-700 dark:text-red-400">
                      {hidePurchase ? '••••••' : formatINR(v.currentOutstanding)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLedgerParty({ kind: 'vendor', id: v.id, name: v.name })}
                      className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold"
                    >
                      Ledger
                    </button>
                    {can('masters', 'edit') && (
                      <button
                        type="button"
                        onClick={() => setEditingVendor(v)}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    )}
                    {can('masters', 'delete') && (
                      <button
                        type="button"
                        onClick={() => deleteMasterDoc('vendors', v.id, v.name).then(() => notify('success', 'Deleted'))}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-red-200 text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3 text-left">{t('vendor')}</th>
                  <th className="px-4 py-3 text-left">{t('phone')} / {t('email')}</th>
                  <th className="px-4 py-3 text-left">{t('gstin')}</th>
                  <th className="px-4 py-3 text-right">{t('remainingBalance')}</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredVendors.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{v.name}</div>
                      {v.address && <div className="text-[11px] text-slate-500 truncate max-w-xs">{v.address}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800 dark:text-slate-200">{v.phone}</div>
                      <div className="text-[11px] text-slate-500">{v.email || '—'}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-400">{v.gstin || '—'}</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-red-700 dark:text-red-400">
                      {hidePurchase ? '••••••' : formatINR(v.currentOutstanding)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={`font-semibold ${v.active ? 'text-emerald-600' : 'text-slate-400'}`}>
                        {v.active ? t('active') : t('inactive')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => setLedgerParty({ kind: 'vendor', id: v.id, name: v.name })}
                          className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium"
                        >
                          Ledger
                        </button>
                        {can('masters', 'edit') && (
                          <button
                            onClick={() => setEditingVendor(v)}
                            className="p-1.5 rounded text-slate-500 hover:text-[#2563EB]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {can('masters', 'delete') && (
                          <button
                            onClick={() => deleteMasterDoc('vendors', v.id, v.name).then(() => notify('success', 'Deleted'))}
                            className="p-1.5 rounded text-slate-500 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredVendors.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">{t('noRecords')}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PRODUCTS & STOCK */}
      {mastersTab === 'products' && !showStockLedger && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg overflow-hidden">
          {/* Mobile Product Cards */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {filteredProducts.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-500">{t('noRecords')}</div>
            ) : (
              filteredProducts.map((p) => {
                const isLow = Number(p.currentStock) <= Number(p.minStock);
                return (
                  <div key={p.id} className="p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{p.name}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {p.sku} · {p.category} · GST {p.gstRate ?? 0}%
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className={`font-bold tabular-nums ${isLow ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-400'}`}>
                          {formatNumber(p.currentStock)} {p.baseUnit}
                        </div>
                        {isLow && <div className="text-[10px] text-red-600 font-semibold">{t('lowStock')}</div>}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                      <div>
                        <div className="text-[10px] text-slate-500">{t('purchasePrice')}</div>
                        <div className="font-semibold tabular-nums">{hidePurchase ? 'Restricted' : formatINR(p.purchasePrice)}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] text-slate-500">{t('sellingPrice')}</div>
                        <div className="font-bold tabular-nums">{formatINR(p.sellingPrice)}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {(isAdmin || can('masters', 'approve')) && (
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustProduct(p);
                            setAdjUnit(p.baseUnit);
                            setAdjQty('0');
                            setAdjReason('');
                          }}
                          className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold"
                        >
                          <ArrowDownUp className="w-3.5 h-3.5" />
                          {t('adjustStock')}
                        </button>
                      )}
                      {can('masters', 'edit') && (
                        <button
                          type="button"
                          onClick={() => setEditingProduct(p)}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}
                      {can('masters', 'delete') && (
                        <button
                          type="button"
                          onClick={() => deleteMasterDoc('products', p.id, p.name).then(() => notify('success', 'Deleted'))}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-red-200 text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3 text-left">{t('product')}</th>
                  <th className="px-4 py-3 text-left">{t('category')} / HSN</th>
                  <th className="px-4 py-3 text-right">{t('purchasePrice')}</th>
                  <th className="px-4 py-3 text-right">{t('sellingPrice')}</th>
                  <th className="px-4 py-3 text-right">{t('currentStock')}</th>
                  <th className="px-4 py-3 text-right">{t('minStock')}</th>
                  <th className="px-4 py-3 text-right">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredProducts.map((p) => {
                  const isLow = Number(p.currentStock) <= Number(p.minStock);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{p.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {p.sku} · Base: {p.baseUnit}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        <div>{p.category}</div>
                        <div className="text-[11px] text-slate-400 font-mono">HSN: {p.hsn || '—'} · GST {p.gstRate ?? 0}%</div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {hidePurchase ? <span className="text-slate-400">Restricted</span> : formatINR(p.purchasePrice)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatINR(p.sellingPrice)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <span className={`font-bold ${isLow ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                          {formatNumber(p.currentStock)} {p.baseUnit}
                        </span>
                        {isLow && <div className="text-[10px] text-red-600 font-semibold">{t('lowStock')}</div>}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-500">
                        {formatNumber(p.minStock)} {p.baseUnit}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {(isAdmin || can('masters', 'approve')) && (
                            <button
                              onClick={() => {
                                setAdjustProduct(p);
                                setAdjUnit(p.baseUnit);
                                setAdjQty('0');
                                setAdjReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium"
                              title={t('adjustStock')}
                            >
                              <ArrowDownUp className="w-3 h-3" />
                              Adjust
                            </button>
                          )}
                          {can('masters', 'edit') && (
                            <button onClick={() => setEditingProduct(p)} className="p-1.5 text-slate-500 hover:text-[#2563EB]">
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {can('masters', 'delete') && (
                            <button
                              onClick={() => deleteMasterDoc('products', p.id, p.name).then(() => notify('success', 'Deleted'))}
                              className="p-1.5 text-slate-500 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredProducts.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">{t('noRecords')}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {mastersTab === 'products' && showStockLedger && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">{t('stockLedger')}</h3>
            <span className="text-xs text-slate-500">{inventoryMovements.length} movements</span>
          </div>
          {/* Mobile Stock Movement Cards */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {inventoryMovements.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-500">{t('noRecords')}</div>
            ) : (
              inventoryMovements
                .filter((m) => !q || m.productName.toLowerCase().includes(q) || (m.referenceNumber || '').toLowerCase().includes(q))
                .slice(0, 100)
                .map((m) => (
                  <div key={m.id} className="p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white truncate">{m.productName}</div>
                        <div className="text-[11px] text-slate-500">
                          {m.movementDate} · <span className="uppercase font-semibold">{m.movementType}</span>{' '}
                          {m.referenceNumber ? `(${m.referenceNumber})` : ''}
                        </div>
                      </div>
                      <div className={`font-bold tabular-nums shrink-0 ${m.quantityDelta >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {m.quantityDelta >= 0 ? '+' : ''}
                        {formatNumber(m.quantityDelta)} {m.baseUnit}
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-500 flex justify-between gap-2">
                      <span>{m.reason || '—'}</span>
                      <span className="tabular-nums shrink-0">
                        {formatNumber(m.stockBefore)} → {formatNumber(m.stockAfter)} {m.baseUnit}
                      </span>
                    </div>
                  </div>
                ))
            )}
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5 text-left">{t('date')}</th>
                  <th className="px-4 py-2.5 text-left">{t('product')}</th>
                  <th className="px-4 py-2.5 text-left">Type / Ref</th>
                  <th className="px-4 py-2.5 text-right">Delta (Base)</th>
                  <th className="px-4 py-2.5 text-right">Before → After</th>
                  <th className="px-4 py-2.5 text-left">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {inventoryMovements
                  .filter((m) => !q || m.productName.toLowerCase().includes(q) || (m.referenceNumber || '').toLowerCase().includes(q))
                  .slice(0, 100)
                  .map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-2.5 tabular-nums">{m.movementDate}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">{m.productName}</td>
                      <td className="px-4 py-2.5">
                        <span className="uppercase font-semibold text-[11px]">{m.movementType}</span>
                        {m.referenceNumber && <span className="text-slate-400 font-mono ml-1.5">{m.referenceNumber}</span>}
                      </td>
                      <td className={`px-4 py-2.5 text-right font-bold tabular-nums ${m.quantityDelta >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {m.quantityDelta >= 0 ? '+' : ''}
                        {formatNumber(m.quantityDelta)} {m.baseUnit}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600 dark:text-slate-400">
                        {formatNumber(m.stockBefore)} → {formatNumber(m.stockAfter)} {m.baseUnit}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500 max-w-xs truncate">{m.reason || '—'}</td>
                    </tr>
                  ))}
                {inventoryMovements.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">{t('noRecords')}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* WORKERS LIST */}
      {mastersTab === 'workers' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg overflow-hidden">
          {/* Mobile Worker Cards */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {filteredWorkers.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-500">{t('noRecords')}</div>
            ) : (
              filteredWorkers.map((w) => (
                <div key={w.id} className="p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{w.code} · {w.name}</div>
                      <div className="text-[11px] text-slate-500 capitalize">
                        {w.wageType} · {w.phone || '—'}
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${w.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                      {w.active ? t('active') : t('inactive')}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                    <div>
                      <div className="text-[10px] text-slate-500">{t('defaultRate')}</div>
                      <div className="font-semibold tabular-nums">{formatINR(w.defaultRate)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Advances</div>
                      <div className="font-semibold tabular-nums text-amber-700">{formatINR(w.totalAdvances)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-500">{t('pendingWorkerWages')}</div>
                      <div className="font-bold tabular-nums">{formatINR(w.pendingWages)}</div>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    {can('masters', 'edit') && (
                      <button
                        type="button"
                        onClick={() => setEditingWorker(w)}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> {t('edit')}
                      </button>
                    )}
                    {can('masters', 'delete') && (
                      <button
                        type="button"
                        onClick={() => deleteMasterDoc('workers', w.id, w.name).then(() => notify('success', 'Deleted'))}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-red-200 text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3 text-left">{t('worker')}</th>
                  <th className="px-4 py-3 text-left">{t('wageType')}</th>
                  <th className="px-4 py-3 text-right">{t('defaultRate')}</th>
                  <th className="px-4 py-3 text-right">Total Advances</th>
                  <th className="px-4 py-3 text-right">{t('pendingWorkerWages')}</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredWorkers.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {w.code} · {w.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {w.skillLevel || 'Staff'} · {w.phone || '—'} · Joined {w.joiningDate || '—'}
                      </div>
                    </td>
                    <td className="px-4 py-3 capitalize">{w.wageType}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium">{formatINR(w.defaultRate)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-amber-700 dark:text-amber-400">
                      {formatINR(w.totalAdvances)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatINR(w.pendingWages)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={`font-semibold ${w.active ? 'text-emerald-600' : 'text-slate-400'}`}>
                        {w.active ? t('active') : t('inactive')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {can('masters', 'edit') && (
                          <button onClick={() => setEditingWorker(w)} className="p-1.5 text-slate-500 hover:text-[#2563EB]">
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {can('masters', 'delete') && (
                          <button
                            onClick={() => deleteMasterDoc('workers', w.id, w.name).then(() => notify('success', 'Deleted'))}
                            className="p-1.5 text-slate-500 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredWorkers.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">{t('noRecords')}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CONFIGURABLE MASTERS (Units, Categories, Payment Methods, Machines) */}
      {mastersTab === 'config' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[
            { title: 'Measurement Units (Weight family: Ton = 1,000 KG = 1,000,000 Gram)', key: 'units' as const, val: newUnit, setVal: setNewUnit },
            { title: 'Product Categories', key: 'categories' as const, val: newCategory, setVal: setNewCategory },
            { title: 'Payment Methods', key: 'paymentMethods' as const, val: newMethod, setVal: setNewMethod },
            { title: 'Factory Machines / Work Lines', key: 'machines' as const, val: newMachine, setVal: setNewMachine },
          ].map((sec) => (
            <div key={sec.key} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display mb-3">{sec.title}</h3>
              <div className="flex flex-wrap gap-2 mb-4">
                {mastersConfig[sec.key].map((item) => (
                  <div
                    key={item}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    <span>{item}</span>
                    {isAdmin && (
                      <button
                        onClick={() => {
                          const nextList = mastersConfig[sec.key].filter((x) => x !== item);
                          void handleSaveMasterConfig({ ...mastersConfig, [sec.key]: nextList });
                        }}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {isAdmin && (
                <div className="flex items-center gap-2">
                  <input
                    value={sec.val}
                    onChange={(e) => sec.setVal(e.target.value)}
                    placeholder="Add option..."
                    className={inputCls}
                  />
                  <button
                    disabled={busy || !sec.val.trim()}
                    onClick={() => {
                      const trimmed = sec.val.trim();
                      if (!trimmed || mastersConfig[sec.key].includes(trimmed)) return;
                      void handleSaveMasterConfig({ ...mastersConfig, [sec.key]: [...mastersConfig[sec.key], trimmed] });
                      sec.setVal('');
                    }}
                    className="h-9 px-3.5 text-xs font-semibold rounded bg-[#0F172A] text-white hover:bg-slate-800 disabled:opacity-50 shrink-0"
                  >
                    + Add
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Party Ledger Modal */}
      {ledgerParty && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-lg shadow-xl overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold font-display truncate pr-2">
                {ledgerParty.kind === 'customer' ? t('customerLedger') : t('vendorLedger')} — {ledgerParty.name}
              </h3>
              <button onClick={() => setLedgerParty(null)} className="h-9 w-9 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-5 max-h-[72vh] overflow-y-auto overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left">{t('date')}</th>
                    <th className="px-3 py-2 text-left">Ref</th>
                    <th className="px-3 py-2 text-left">Type</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                    <th className="px-3 py-2 text-right">Balance / Method</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(ledgerParty.kind === 'customer'
                    ? [
                        ...sales
                          .filter((s) => s.customerId === ledgerParty.id && s.status === 'active')
                          .map((s) => ({
                            id: s.id,
                            date: s.saleDate,
                            ref: s.invoiceNumber,
                            type: 'Sales Invoice',
                            amount: s.totalAmount,
                            meta: `Due: ${formatINR(s.remainingBalance)}`,
                          })),
                        ...customerPayments
                          .filter((p) => p.customerId === ledgerParty.id)
                          .map((p) => ({
                            id: p.id,
                            date: p.paymentDate,
                            ref: p.receiptNumber,
                            type: 'Payment Received',
                            amount: -p.amount,
                            meta: p.paymentMethod,
                          })),
                      ]
                    : [
                        ...purchases
                          .filter((p) => p.vendorId === ledgerParty.id && p.status === 'active')
                          .map((p) => ({
                            id: p.id,
                            date: p.purchaseDate,
                            ref: p.grnNumber,
                            type: 'Purchase Bill',
                            amount: p.totalAmount,
                            meta: `Payable: ${formatINR(p.remainingBalance)}`,
                          })),
                        ...vendorPayments
                          .filter((p) => p.vendorId === ledgerParty.id)
                          .map((p) => ({
                            id: p.id,
                            date: p.paymentDate,
                            ref: p.voucherNumber,
                            type: 'Payment Made',
                            amount: -p.amount,
                            meta: p.paymentMethod,
                          })),
                      ]
                  )
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((row) => (
                      <tr key={row.id}>
                        <td className="px-3 py-2 tabular-nums">{row.date}</td>
                        <td className="px-3 py-2 font-mono">{row.ref}</td>
                        <td className="px-3 py-2">{row.type}</td>
                        <td className={`px-3 py-2 text-right font-bold tabular-nums ${row.amount < 0 ? 'text-emerald-600' : 'text-slate-900 dark:text-white'}`}>
                          {formatINR(Math.abs(row.amount))}
                        </td>
                        <td className="px-3 py-2 text-right text-slate-500">{row.meta}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjustProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xl p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold font-display">{t('adjustStock')} — {adjustProduct.name}</h3>
              <button onClick={() => setAdjustProduct(null)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleStockAdjustment} className="mt-4 space-y-3">
              <div className="text-xs text-slate-600 dark:text-slate-400">
                {t('currentStock')}: <strong>{adjustProduct.currentStock} {adjustProduct.baseUnit}</strong>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Delta (+/- Qty) *</label>
                  <input type="number" step="0.01" required value={adjQty} onChange={(e) => setAdjQty(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('unit')}</label>
                  <select value={adjUnit} onChange={(e) => setAdjUnit(e.target.value)} className={inputCls}>
                    {getCompatibleUnits(adjustProduct.baseUnit, mastersConfig.units).map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t('date')}</label>
                <input type="date" value={adjDate} onChange={(e) => setAdjDate(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Authorization Reason *</label>
                <input required value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="Physical audit variance / moisture loss..." className={inputCls} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAdjustProduct(null)} className="px-3 py-1.5 text-xs border rounded">{t('cancel')}</button>
                <button type="submit" disabled={busy} className="px-4 py-1.5 text-xs font-semibold rounded bg-[#0F172A] text-white">
                  {busy ? t('saving') : t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modals for Customer / Vendor / Product / Worker */}
      {editingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await updateCustomer(editingCustomer.id, editingCustomer);
                notify('success', t('savedSuccess'));
                setEditingCustomer(null);
              } finally {
                setBusy(false);
              }
            }}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
          >
            <h3 className="text-sm font-bold font-display">{t('edit')} {t('customer')}</h3>
            <input value={editingCustomer.name} onChange={(e) => setEditingCustomer({ ...editingCustomer, name: e.target.value })} className={inputCls} required />
            <input value={editingCustomer.phone} onChange={(e) => setEditingCustomer({ ...editingCustomer, phone: e.target.value })} className={inputCls} required />
            <input value={editingCustomer.email || ''} onChange={(e) => setEditingCustomer({ ...editingCustomer, email: e.target.value })} className={inputCls} placeholder={t('email')} />
            <input value={editingCustomer.gstin || ''} onChange={(e) => setEditingCustomer({ ...editingCustomer, gstin: e.target.value })} className={inputCls} placeholder={t('gstin')} />
            {!lockCreditLimit && (
              <input type="number" value={editingCustomer.creditLimit || 0} onChange={(e) => setEditingCustomer({ ...editingCustomer, creditLimit: Number(e.target.value) })} className={inputCls} placeholder={t('creditLimit')} />
            )}
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={editingCustomer.active} onChange={(e) => setEditingCustomer({ ...editingCustomer, active: e.target.checked })} />
              {t('active')}
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingCustomer(null)} className="px-3 py-1.5 text-xs border rounded">{t('cancel')}</button>
              <button type="submit" disabled={busy} className="px-4 py-1.5 text-xs font-semibold rounded bg-[#0F172A] text-white">{t('save')}</button>
            </div>
          </form>
        </div>
      )}

      {editingVendor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await updateVendor(editingVendor.id, editingVendor);
                notify('success', t('savedSuccess'));
                setEditingVendor(null);
              } finally {
                setBusy(false);
              }
            }}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
          >
            <h3 className="text-sm font-bold font-display">{t('edit')} {t('vendor')}</h3>
            <input value={editingVendor.name} onChange={(e) => setEditingVendor({ ...editingVendor, name: e.target.value })} className={inputCls} required />
            <input value={editingVendor.phone} onChange={(e) => setEditingVendor({ ...editingVendor, phone: e.target.value })} className={inputCls} required />
            <input value={editingVendor.email || ''} onChange={(e) => setEditingVendor({ ...editingVendor, email: e.target.value })} className={inputCls} placeholder={t('email')} />
            <input value={editingVendor.gstin || ''} onChange={(e) => setEditingVendor({ ...editingVendor, gstin: e.target.value })} className={inputCls} placeholder={t('gstin')} />
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={editingVendor.active} onChange={(e) => setEditingVendor({ ...editingVendor, active: e.target.checked })} />
              {t('active')}
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingVendor(null)} className="px-3 py-1.5 text-xs border rounded">{t('cancel')}</button>
              <button type="submit" disabled={busy} className="px-4 py-1.5 text-xs font-semibold rounded bg-[#0F172A] text-white">{t('save')}</button>
            </div>
          </form>
        </div>
      )}

      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await updateProduct(editingProduct.id, editingProduct);
                notify('success', t('savedSuccess'));
                setEditingProduct(null);
              } finally {
                setBusy(false);
              }
            }}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
          >
            <h3 className="text-sm font-bold font-display">{t('edit')} {t('product')}</h3>
            <input value={editingProduct.name} onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })} className={inputCls} required />
            <div className="grid grid-cols-2 gap-2">
              {!hidePurchase && (
                <div>
                  <label className="text-[11px] font-semibold">{t('purchasePrice')}</label>
                  <input type="number" step="0.01" value={editingProduct.purchasePrice} onChange={(e) => setEditingProduct({ ...editingProduct, purchasePrice: Number(e.target.value) })} className={inputCls} />
                </div>
              )}
              <div>
                <label className="text-[11px] font-semibold">{t('sellingPrice')}</label>
                <input type="number" step="0.01" value={editingProduct.sellingPrice} onChange={(e) => setEditingProduct({ ...editingProduct, sellingPrice: Number(e.target.value) })} className={inputCls} />
              </div>
              <div>
                <label className="text-[11px] font-semibold">{t('minStock')}</label>
                <input type="number" step="0.01" value={editingProduct.minStock} onChange={(e) => setEditingProduct({ ...editingProduct, minStock: Number(e.target.value) })} className={inputCls} />
              </div>
              <div>
                <label className="text-[11px] font-semibold">{t('gstPercent')}</label>
                <input type="number" step="0.1" value={editingProduct.gstRate ?? 18} onChange={(e) => setEditingProduct({ ...editingProduct, gstRate: Number(e.target.value) })} className={inputCls} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={editingProduct.active} onChange={(e) => setEditingProduct({ ...editingProduct, active: e.target.checked })} />
              {t('active')}
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingProduct(null)} className="px-3 py-1.5 text-xs border rounded">{t('cancel')}</button>
              <button type="submit" disabled={busy} className="px-4 py-1.5 text-xs font-semibold rounded bg-[#0F172A] text-white">{t('save')}</button>
            </div>
          </form>
        </div>
      )}

      {editingWorker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await updateWorker(editingWorker.id, editingWorker);
                notify('success', t('savedSuccess'));
                setEditingWorker(null);
              } finally {
                setBusy(false);
              }
            }}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
          >
            <h3 className="text-sm font-bold font-display">{t('edit')} {t('worker')}</h3>
            <input value={editingWorker.name} onChange={(e) => setEditingWorker({ ...editingWorker, name: e.target.value })} className={inputCls} required />
            <input value={editingWorker.phone || ''} onChange={(e) => setEditingWorker({ ...editingWorker, phone: e.target.value })} className={inputCls} placeholder={t('phone')} />
            <div className="grid grid-cols-2 gap-2">
              <select value={editingWorker.wageType} onChange={(e) => setEditingWorker({ ...editingWorker, wageType: e.target.value as Worker['wageType'] })} className={inputCls}>
                <option value="piece">{t('pieceRate')}</option>
                <option value="daily">{t('dailyWage')}</option>
                <option value="hourly">{t('hourlyWage')}</option>
              </select>
              <input type="number" step="0.01" value={editingWorker.defaultRate} onChange={(e) => setEditingWorker({ ...editingWorker, defaultRate: Number(e.target.value) })} className={inputCls} />
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={editingWorker.active} onChange={(e) => setEditingWorker({ ...editingWorker, active: e.target.checked })} />
              {t('active')}
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingWorker(null)} className="px-3 py-1.5 text-xs border rounded">{t('cancel')}</button>
              <button type="submit" disabled={busy} className="px-4 py-1.5 text-xs font-semibold rounded bg-[#0F172A] text-white">{t('save')}</button>
            </div>
          </form>
        </div>
      )}

      <QuickMasterModal kind={quickModal} onClose={() => setQuickModal(null)} />
    </div>
  );
};
