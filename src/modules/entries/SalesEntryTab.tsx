import React, { useMemo, useState } from 'react';
import {
  Eye,
  FileText,
  History,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { AccessDeniedBanner } from '../../components/AuthScreen';
import { InvoiceModal } from '../../components/InvoiceModal';
import { QuickMasterModal, type QuickModalKind } from '../../components/QuickModals';
import { useApp } from '../../context/AppContext';
import { createSaleTransaction, reverseSaleTransaction, updateSaleMetadata } from '../../services/erpService';
import type { Sale } from '../../types';
import { addDaysISO, formatINR, formatNumber, getCompatibleUnits, todayISO } from '../../utils/format';

interface SaleLineDraft {
  productId: string;
  quantity: string;
  unit: string;
  rate: string;
  gstRate: string;
}

export const SalesEntryTab: React.FC = () => {
  const {
    t,
    can,
    hideSensitive,
    getFieldRule,
    customers,
    products,
    sales,
    mastersConfig,
    businessProfile,
    invoiceSettings,
    notify,
  } = useApp();

  const [viewMode, setViewMode] = useState<'new' | 'history'>('new');
  const [saleDate, setSaleDate] = useState(todayISO());
  const [paymentTermsDays, setPaymentTermsDays] = useState(String(invoiceSettings.defaultPaymentTermsDays || 15));
  const [customerId, setCustomerId] = useState('');
  const [custSearch, setCustSearch] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [discount, setDiscount] = useState('0');
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'partial' | 'unpaid'>('unpaid');
  const [amountReceived, setAmountReceived] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState(mastersConfig.paymentMethods[1] || 'UPI');
  const [remarks, setRemarks] = useState('');

  const [lines, setLines] = useState<SaleLineDraft[]>([
    { productId: '', quantity: '1', unit: 'Pieces', rate: '0', gstRate: String(invoiceSettings.defaultGstRate || 18) },
  ]);

  const [saving, setSaving] = useState(false);
  const [quickModal, setQuickModal] = useState<QuickModalKind>(null);
  const [previewSale, setPreviewSale] = useState<Sale | null>(null);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);

  // History state
  const [histSearch, setHistSearch] = useState('');
  const [histStatus, setHistStatus] = useState<'all' | 'paid' | 'partial' | 'unpaid' | 'reversed'>('all');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  if (!can('sales', 'view')) {
    return <AccessDeniedBanner />;
  }

  const lockRate = hideSensitive('lockRateOverride');
  const vehicleRule = getFieldRule('sales.vehicleNo');
  const termsRule = getFieldRule('sales.paymentTermsDays');
  const discountRule = getFieldRule('sales.discount');

  const activeCustomers = useMemo(
    () =>
      customers.filter(
        (c) =>
          c.active &&
          (!custSearch.trim() ||
            c.name.toLowerCase().includes(custSearch.toLowerCase()) ||
            c.phone.toLowerCase().includes(custSearch.toLowerCase()))
      ),
    [customers, custSearch]
  );

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);
  const selectedCustomer = customers.find((c) => c.id === customerId);

  const totals = useMemo(() => {
    let subtotal = 0;
    let gstAmount = 0;
    lines.forEach((line) => {
      const base = Number(line.quantity || 0) * Number(line.rate || 0);
      const gst = (base * Number(line.gstRate || 0)) / 100;
      subtotal += base;
      gstAmount += gst;
    });
    const disc = Math.min(subtotal, Math.max(0, Number(discount || 0)));
    const grandTotal = Math.max(0, subtotal - disc + gstAmount);
    const received =
      paymentStatus === 'paid'
        ? grandTotal
        : paymentStatus === 'unpaid'
        ? 0
        : Math.min(grandTotal, Math.max(0, Number(amountReceived || 0)));
    const remaining = Math.max(0, grandTotal - received);
    return { subtotal, disc, gstAmount, grandTotal, received, remaining };
  }, [lines, discount, paymentStatus, amountReceived]);

  const updateLine = (idx: number, patch: Partial<SaleLineDraft>) => {
    setLines((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, ...patch };
        if (patch.productId !== undefined) {
          const prod = products.find((p) => p.id === patch.productId);
          if (prod) {
            next.unit = prod.unit;
            next.rate = String(prod.sellingPrice || 0);
            next.gstRate = String(prod.gstRate ?? invoiceSettings.defaultGstRate ?? 18);
          }
        }
        return next;
      })
    );
  };

  const handleSaveSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!can('sales', 'add')) {
      notify('error', t('accessDeniedBody'));
      return;
    }
    const validLines = lines.filter((l) => l.productId && Number(l.quantity) > 0);
    if (!customerId) {
      notify('error', 'Please select a customer.');
      return;
    }
    if (validLines.length === 0) {
      notify('error', 'Please add at least one product line item.');
      return;
    }

    setSaving(true);
    try {
      const dueDate = addDaysISO(saleDate, Number(paymentTermsDays || 0));
      const { sale, emailResult } = await createSaleTransaction({
        saleDate,
        dueDate,
        customerId,
        vehicleNo,
        paymentTermsDays: Number(paymentTermsDays || 0),
        discount: Number(discount || 0),
        paymentStatus,
        amountReceived: Number(amountReceived || 0),
        paymentMethod,
        remarks,
        invoiceSettings,
        profile: businessProfile,
        items: validLines.map((l) => ({
          productId: l.productId,
          quantity: Number(l.quantity),
          unit: l.unit,
          rate: Number(l.rate || 0),
          gstRate: Number(l.gstRate || 0),
        })),
      });
      notify(
        'success',
        `Invoice ${sale.invoiceNumber} created & stock deducted.` +
          (emailResult ? ` Email: ${emailResult.message}` : '')
      );
      setPreviewSale(sale);
      setVehicleNo('');
      setDiscount('0');
      setAmountReceived('0');
      setPaymentStatus('unpaid');
      setRemarks('');
      setLines([{ productId: '', quantity: '1', unit: 'Pieces', rate: '0', gstRate: String(invoiceSettings.defaultGstRate || 18) }]);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create invoice.');
    } finally {
      setSaving(false);
    }
  };

  const filteredSales = useMemo(() => {
    const q = histSearch.trim().toLowerCase();
    return sales.filter((s) => {
      if (histStatus === 'reversed' && s.status !== 'reversed') return false;
      if (histStatus !== 'all' && histStatus !== 'reversed' && (s.status === 'reversed' || s.paymentStatus !== histStatus))
        return false;
      if (!q) return true;
      return s.invoiceNumber.toLowerCase().includes(q) || s.customerName.toLowerCase().includes(q);
    });
  }, [sales, histSearch, histStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredSales.length / pageSize));
  const pagedSales = filteredSales.slice((page - 1) * pageSize, page * pageSize);

  const inputCls =
    'w-full h-9 px-3 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB]';

  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
        <button
          type="button"
          onClick={() => setViewMode('new')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded ${
            viewMode === 'new' ? 'bg-[#0F172A] text-white' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          {t('newSaleTitle')}
        </button>
        <button
          type="button"
          onClick={() => setViewMode('history')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded ${
            viewMode === 'history' ? 'bg-[#0F172A] text-white' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          {t('salesHistory')} ({sales.length})
        </button>
      </div>

      {viewMode === 'new' ? (
        <form onSubmit={handleSaveSale} className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="xl:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('customer')} *</label>
                  <button type="button" onClick={() => setQuickModal('customer')} className="text-[11px] font-semibold text-[#2563EB] hover:underline">
                    + {t('addCustomer')}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input value={custSearch} onChange={(e) => setCustSearch(e.target.value)} placeholder="Filter customer..." className={inputCls} />
                  <select required value={customerId} onChange={(e) => setCustomerId(e.target.value)} className={`${inputCls} sm:col-span-2`}>
                    <option value="">-- Select Customer --</option>
                    {activeCustomers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.phone})
                      </option>
                    ))}
                  </select>
                </div>
                {selectedCustomer && (
                  <div className="mt-1.5 text-[11px] text-slate-500 flex flex-wrap gap-3">
                    {selectedCustomer.gstin && <span className="font-mono">GSTIN: {selectedCustomer.gstin}</span>}
                    {selectedCustomer.email && <span>{selectedCustomer.email}</span>}
                    <span className="font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                      Current Receivable: {formatINR(selectedCustomer.currentOutstanding)}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">{t('date')} *</label>
                <input type="date" required value={saleDate} onChange={(e) => setSaleDate(e.target.value)} className={inputCls} />
              </div>

              {termsRule.visible && (
                <div>
                  <label className="block text-xs font-semibold mb-1">Payment Terms (Days)</label>
                  <input
                    type="number"
                    min="0"
                    disabled={!termsRule.editable}
                    value={paymentTermsDays}
                    onChange={(e) => setPaymentTermsDays(e.target.value)}
                    className={inputCls}
                  />
                </div>
              )}

              {vehicleRule.visible && (
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    {t('truckNo')} {vehicleRule.required ? '*' : ''}
                  </label>
                  <input
                    required={vehicleRule.required}
                    value={vehicleNo}
                    onChange={(e) => setVehicleNo(e.target.value)}
                    placeholder="GJ-01-HT-4410"
                    className={inputCls}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Product Lines */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold font-display">Invoice Items ({lines.length})</div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQuickModal('product')}
                  className="px-3 py-1.5 text-xs font-semibold rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  + {t('addProduct')}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setLines((prev) => [
                      ...prev,
                      { productId: '', quantity: '1', unit: 'Pieces', rate: '0', gstRate: String(invoiceSettings.defaultGstRate || 18) },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded bg-[#2563EB] hover:bg-blue-700 text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t('addRow')}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2.5 text-left min-w-[200px]">{t('product')}</th>
                    <th className="px-3 py-2.5 text-right w-28">{t('availableStock')}</th>
                    <th className="px-3 py-2.5 text-right w-24">{t('quantity')}</th>
                    <th className="px-3 py-2.5 text-left w-28">{t('unit')}</th>
                    <th className="px-3 py-2.5 text-right w-28">{t('rate')}</th>
                    <th className="px-3 py-2.5 text-right w-20">GST %</th>
                    <th className="px-3 py-2.5 text-right w-32">{t('totalAmount')}</th>
                    <th className="px-3 py-2.5 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {lines.map((line, idx) => {
                    const prod = products.find((p) => p.id === line.productId);
                    const compatibleUnits = prod ? getCompatibleUnits(prod.baseUnit, mastersConfig.units) : mastersConfig.units;
                    const base = Number(line.quantity || 0) * Number(line.rate || 0);
                    const lineTotal = base + (base * Number(line.gstRate || 0)) / 100;
                    return (
                      <tr key={idx}>
                        <td className="px-3 py-2">
                          <select required value={line.productId} onChange={(e) => updateLine(idx, { productId: e.target.value })} className={inputCls}>
                            <option value="">-- Select Product --</option>
                            {activeProducts.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.sku})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {prod ? (
                            <span className={prod.currentStock <= prod.minStock ? 'text-red-600 font-bold' : 'text-emerald-700 dark:text-emerald-400 font-semibold'}>
                              {formatNumber(prod.currentStock)} {prod.baseUnit}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            step="0.001"
                            min="0.001"
                            required
                            value={line.quantity}
                            onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                            className={`${inputCls} text-right tabular-nums`}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <select value={line.unit} onChange={(e) => updateLine(idx, { unit: e.target.value })} className={inputCls}>
                            {compatibleUnits.map((u) => (
                              <option key={u} value={u}>{u}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            disabled={lockRate}
                            value={line.rate}
                            onChange={(e) => updateLine(idx, { rate: e.target.value })}
                            className={`${inputCls} text-right tabular-nums disabled:opacity-60`}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="100"
                            value={line.gstRate}
                            onChange={(e) => updateLine(idx, { gstRate: e.target.value })}
                            className={`${inputCls} text-right tabular-nums`}
                          />
                        </td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums">{formatINR(lineTotal)}</td>
                        <td className="px-3 py-2 text-center">
                          {lines.length > 1 && (
                            <button type="button" onClick={() => setLines((p) => p.filter((_, i) => i !== idx))} className="p-1 text-slate-400 hover:text-red-600">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Summary & Payment */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
              {discountRule.visible && (
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('discount')} (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={!discountRule.editable}
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className={inputCls}
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold mb-1">{t('remarks')}</label>
                <textarea
                  rows={3}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Delivery notes, PO reference..."
                  className="w-full p-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              {invoiceSettings.autoEmailOnFullPayment && (
                <div className="p-3 rounded bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/50 text-[11px] text-blue-800 dark:text-blue-300">
                  Auto-Email PDF on Full Payment is <strong>ON</strong>. Paid invoices with a valid customer email will trigger automatic PDF dispatch.
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">{t('subtotal')}</span>
                  <span className="tabular-nums font-semibold">{formatINR(totals.subtotal)}</span>
                </div>
                {totals.disc > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>{t('discount')}</span>
                    <span className="tabular-nums">- {formatINR(totals.disc)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">{t('gstAmount')}</span>
                  <span className="tabular-nums font-semibold">{formatINR(totals.gstAmount)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-base font-bold font-display">
                  <span>{t('totalAmount')}</span>
                  <span className="tabular-nums">{formatINR(totals.grandTotal)}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="grid grid-cols-3 gap-1.5">
                  {(['paid', 'partial', 'unpaid'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setPaymentStatus(st)}
                      className={`py-2 text-xs font-semibold rounded border ${
                        paymentStatus === st
                          ? 'bg-[#2563EB] text-white border-[#2563EB]'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {t(st)}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {paymentStatus === 'partial' && (
                    <div>
                      <label className="block text-xs font-semibold mb-1">{t('amountReceived')} (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max={totals.grandTotal}
                        value={amountReceived}
                        onChange={(e) => setAmountReceived(e.target.value)}
                        className={`${inputCls} tabular-nums`}
                      />
                    </div>
                  )}
                  <div className={paymentStatus === 'partial' ? '' : 'sm:col-span-2'}>
                    <label className="block text-xs font-semibold mb-1">{t('paymentMethod')}</label>
                    <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className={inputCls}>
                      {mastersConfig.paymentMethods.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs p-2.5 rounded bg-slate-50 dark:bg-slate-800/70">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">{t('remainingBalance')}</span>
                  <span className="font-bold text-amber-700 dark:text-amber-400 text-sm tabular-nums">
                    {formatINR(totals.remaining)}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={saving || !can('sales', 'add')}
                  className="w-full py-2.5 px-4 bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold rounded flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  {saving ? t('saving') : t('saveSale')}
                </button>
              </div>
            </div>
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={histSearch}
                onChange={(e) => { setHistSearch(e.target.value); setPage(1); }}
                placeholder="Search invoice no or customer..."
                className="w-full h-9 pl-8 pr-3 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div className="flex items-center gap-1 text-xs">
              {(['all', 'paid', 'partial', 'unpaid', 'reversed'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => { setHistStatus(st); setPage(1); }}
                  className={`px-2.5 py-1.5 rounded font-medium ${
                    histStatus === st ? 'bg-[#0F172A] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t(st)}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3 text-left">Invoice #</th>
                    <th className="px-4 py-3 text-left">{t('date')}</th>
                    <th className="px-4 py-3 text-left">{t('customer')}</th>
                    <th className="px-4 py-3 text-right">{t('totalAmount')}</th>
                    <th className="px-4 py-3 text-right">{t('remainingBalance')}</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right">{t('actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pagedSales.map((s) => (
                    <tr key={s.id} className={s.status === 'reversed' ? 'opacity-60' : ''}>
                      <td className="px-4 py-3 font-mono font-semibold text-[#2563EB]">{s.invoiceNumber}</td>
                      <td className="px-4 py-3 tabular-nums">{s.saleDate}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{s.customerName}</div>
                        <div className="text-[11px] text-slate-500">{s.items.length} items · Email: {s.emailStatus}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums">{formatINR(s.totalAmount)}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                        {formatINR(s.remainingBalance)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="font-semibold uppercase text-[11px]">
                          {s.status === 'reversed' ? t('reversed') : t(s.paymentStatus)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => setPreviewSale(s)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200"
                          >
                            <Eye className="w-3 h-3" /> PDF
                          </button>
                          {s.status === 'active' && can('sales', 'edit') && (
                            <button
                              onClick={() => setEditingSale(s)}
                              className="px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700"
                            >
                              {t('edit')}
                            </button>
                          )}
                          {s.status === 'active' && can('sales', 'delete') && (
                            <button
                              onClick={async () => {
                                try {
                                  await reverseSaleTransaction(s.id, 'Authorized reversal from Sales History');
                                  notify('success', `Reversed ${s.invoiceNumber} & restored inventory.`);
                                } catch (err) {
                                  notify('error', err instanceof Error ? err.message : 'Reversal failed.');
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <RotateCcw className="w-3 h-3" /> {t('reverse')}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {pagedSales.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">{t('noRecords')}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span>Page {page} of {totalPages}</span>
                <div className="flex gap-1.5">
                  <button disabled={page <= 1} onClick={() => setPage((x) => x - 1)} className="px-2.5 py-1 border rounded disabled:opacity-40">Prev</button>
                  <button disabled={page >= totalPages} onClick={() => setPage((x) => x + 1)} className="px-2.5 py-1 border rounded disabled:opacity-40">Next</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Safe Sale Metadata Edit Modal */}
      {editingSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await updateSaleMetadata(editingSale.id, {
                vehicleNo: editingSale.vehicleNo,
                remarks: editingSale.remarks,
              });
              notify('success', 'Invoice metadata updated safely (inventory untouched).');
              setEditingSale(null);
            }}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
          >
            <h3 className="text-sm font-bold font-display">Edit Invoice Metadata — {editingSale.invoiceNumber}</h3>
            <input
              value={editingSale.vehicleNo || ''}
              onChange={(e) => setEditingSale({ ...editingSale, vehicleNo: e.target.value })}
              placeholder={t('truckNo')}
              className={inputCls}
            />
            <textarea
              rows={3}
              value={editingSale.remarks || ''}
              onChange={(e) => setEditingSale({ ...editingSale, remarks: e.target.value })}
              placeholder={t('remarks')}
              className="w-full p-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingSale(null)} className="px-3 py-1.5 text-xs border rounded">{t('cancel')}</button>
              <button type="submit" className="px-4 py-1.5 text-xs font-semibold rounded bg-[#0F172A] text-white">{t('save')}</button>
            </div>
          </form>
        </div>
      )}

      <InvoiceModal sale={previewSale} onClose={() => setPreviewSale(null)} />
      <QuickMasterModal
        kind={quickModal}
        onClose={() => setQuickModal(null)}
        onCreated={(id) => {
          if (quickModal === 'customer') setCustomerId(id);
        }}
      />
    </div>
  );
};
