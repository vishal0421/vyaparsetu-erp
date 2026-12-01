import React, { useMemo, useState } from 'react';
import {
  FileText,
  History,
  Paperclip,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { AccessDeniedBanner } from '../../components/AuthScreen';
import { QuickMasterModal, type QuickModalKind } from '../../components/QuickModals';
import { useApp } from '../../context/AppContext';
import {
  createPurchaseTransaction,
  reversePurchaseTransaction,
  updatePurchaseMetadata,
  uploadPurchaseBillFile,
} from '../../services/erpService';
import type { Purchase } from '../../types';
import { formatINR, formatNumber, getCompatibleUnits, todayISO } from '../../utils/format';

interface LineDraft {
  productId: string;
  quantity: string;
  unit: string;
  rate: string;
  gstRate: string;
  batchNo: string;
}

export const PurchaseEntryTab: React.FC = () => {
  const {
    t,
    can,
    getFieldRule,
    vendors,
    products,
    purchases,
    mastersConfig,
    businessProfile,
    invoiceSettings,
    notify,
  } = useApp();

  const [viewMode, setViewMode] = useState<'new' | 'history'>('new');
  const [purchaseDate, setPurchaseDate] = useState(todayISO());
  const [vendorId, setVendorId] = useState('');
  const [vendorSearch, setVendorSearch] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [truckNo, setTruckNo] = useState('');
  const [lrNumber, setLrNumber] = useState('');
  const [transporter, setTransporter] = useState('');
  const [freight, setFreight] = useState('0');
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'partial' | 'unpaid'>('unpaid');
  const [amountPaid, setAmountPaid] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState(mastersConfig.paymentMethods[2] || 'Bank Transfer (NEFT/RTGS)');
  const [remarks, setRemarks] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [uploading, setUploading] = useState(false);

  const [lines, setLines] = useState<LineDraft[]>([
    { productId: '', quantity: '1', unit: 'KG', rate: '0', gstRate: String(invoiceSettings.defaultGstRate || 18), batchNo: '' },
  ]);

  const [saving, setSaving] = useState(false);
  const [quickModal, setQuickModal] = useState<QuickModalKind>(null);

  // History filters & pagination
  const [histSearch, setHistSearch] = useState('');
  const [histStatus, setHistStatus] = useState<'all' | 'paid' | 'partial' | 'unpaid' | 'reversed'>('all');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [editingPurchase, setEditingPurchase] = useState<Purchase | null>(null);

  if (!can('purchases', 'view')) {
    return <AccessDeniedBanner />;
  }

  const activeVendors = useMemo(
    () =>
      vendors.filter(
        (v) =>
          v.active &&
          (!vendorSearch.trim() ||
            v.name.toLowerCase().includes(vendorSearch.toLowerCase()) ||
            v.phone.toLowerCase().includes(vendorSearch.toLowerCase()))
      ),
    [vendors, vendorSearch]
  );

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);
  const selectedVendor = vendors.find((v) => v.id === vendorId);

  const totals = useMemo(() => {
    let subtotal = 0;
    let gstAmount = 0;
    lines.forEach((line) => {
      const base = Number(line.quantity || 0) * Number(line.rate || 0);
      const gst = (base * Number(line.gstRate || 0)) / 100;
      subtotal += base;
      gstAmount += gst;
    });
    const fr = Math.max(0, Number(freight || 0));
    const grandTotal = subtotal + fr + gstAmount;
    const paid =
      paymentStatus === 'paid'
        ? grandTotal
        : paymentStatus === 'unpaid'
        ? 0
        : Math.min(grandTotal, Math.max(0, Number(amountPaid || 0)));
    const remaining = Math.max(0, grandTotal - paid);
    return { subtotal, gstAmount, freight: fr, grandTotal, paid, remaining };
  }, [lines, freight, paymentStatus, amountPaid]);

  const updateLine = (idx: number, patch: Partial<LineDraft>) => {
    setLines((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, ...patch };
        if (patch.productId !== undefined) {
          const prod = products.find((p) => p.id === patch.productId);
          if (prod) {
            next.unit = prod.unit;
            next.rate = String(prod.purchasePrice || 0);
            next.gstRate = String(prod.gstRate ?? invoiceSettings.defaultGstRate ?? 18);
          }
        }
        return next;
      })
    );
  };

  const handleBillFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadPurchaseBillFile(file);
      setAttachmentUrl(uploaded.url);
      setAttachmentName(uploaded.name);
      notify('success', `Uploaded bill attachment: ${uploaded.name}`);
    } catch (err) {
      notify(
        'error',
        err instanceof Error
          ? `${err.message} (Ensure Firebase Storage is enabled in Firebase Console.)`
          : 'Bill upload failed.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleSavePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!can('purchases', 'add')) {
      notify('error', t('accessDeniedBody'));
      return;
    }
    const validLines = lines.filter((l) => l.productId && Number(l.quantity) > 0);
    if (!vendorId) {
      notify('error', 'Please select a vendor.');
      return;
    }
    if (validLines.length === 0) {
      notify('error', 'Please add at least one valid product row.');
      return;
    }

    setSaving(true);
    try {
      const res = await createPurchaseTransaction({
        purchaseDate,
        vendorId,
        billNumber,
        truckNo,
        lrNumber,
        transporter,
        freight: Number(freight || 0),
        paymentStatus,
        amountPaid: Number(amountPaid || 0),
        paymentMethod,
        attachmentUrl,
        attachmentName,
        remarks,
        grnPrefix: invoiceSettings.grnPrefix,
        fiscalYear: businessProfile.fiscalYear,
        items: validLines.map((l) => ({
          productId: l.productId,
          quantity: Number(l.quantity),
          unit: l.unit,
          rate: Number(l.rate || 0),
          gstRate: Number(l.gstRate || 0),
          batchNo: l.batchNo,
        })),
      });
      notify('success', `Saved Purchase ${res.grnNumber}. Inventory & vendor ledger updated.`);
      // Reset form
      setBillNumber('');
      setTruckNo('');
      setLrNumber('');
      setTransporter('');
      setFreight('0');
      setAmountPaid('0');
      setPaymentStatus('unpaid');
      setRemarks('');
      setAttachmentUrl('');
      setAttachmentName('');
      setLines([{ productId: '', quantity: '1', unit: 'KG', rate: '0', gstRate: String(invoiceSettings.defaultGstRate || 18), batchNo: '' }]);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save purchase.');
    } finally {
      setSaving(false);
    }
  };

  const filteredHistory = useMemo(() => {
    const q = histSearch.trim().toLowerCase();
    return purchases.filter((p) => {
      if (histStatus === 'reversed' && p.status !== 'reversed') return false;
      if (histStatus !== 'all' && histStatus !== 'reversed' && (p.status === 'reversed' || p.paymentStatus !== histStatus))
        return false;
      if (!q) return true;
      return (
        p.grnNumber.toLowerCase().includes(q) ||
        p.vendorName.toLowerCase().includes(q) ||
        (p.billNumber || '').toLowerCase().includes(q)
      );
    });
  }, [purchases, histSearch, histStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / pageSize));
  const pagedHistory = filteredHistory.slice((page - 1) * pageSize, page * pageSize);

  const billRule = getFieldRule('purchase.billNumber');
  const truckRule = getFieldRule('purchase.truckNo');
  const transporterRule = getFieldRule('purchase.transporter');
  const freightRule = getFieldRule('purchase.freight');

  const inputCls =
    'w-full h-9 px-3 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB]';

  return (
    <div className="space-y-4">
      {/* Sub-mode switcher matching Stitch GRN Inward bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => setViewMode('new')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded ${
              viewMode === 'new' ? 'bg-[#0F172A] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            {t('newPurchaseTitle')}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('history')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded ${
              viewMode === 'history' ? 'bg-[#0F172A] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            {t('purchaseHistory')} ({purchases.length})
          </button>
        </div>
      </div>

      {viewMode === 'new' ? (
        <form onSubmit={handleSavePurchase} className="space-y-4">
          {/* Header Consignment Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="xl:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('vendor')} *</label>
                  <button
                    type="button"
                    onClick={() => setQuickModal('vendor')}
                    className="text-[11px] font-semibold text-[#2563EB] hover:underline"
                  >
                    + {t('addVendor')}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    value={vendorSearch}
                    onChange={(e) => setVendorSearch(e.target.value)}
                    placeholder="Filter vendor..."
                    className={inputCls}
                  />
                  <select
                    required
                    value={vendorId}
                    onChange={(e) => setVendorId(e.target.value)}
                    className={`${inputCls} sm:col-span-2`}
                  >
                    <option value="">-- Select Vendor --</option>
                    {activeVendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.phone})
                      </option>
                    ))}
                  </select>
                </div>
                {selectedVendor && (
                  <div className="mt-1.5 text-[11px] text-slate-500 flex flex-wrap gap-3">
                    {selectedVendor.gstin && <span className="font-mono">GSTIN: {selectedVendor.gstin}</span>}
                    <span className="font-semibold text-red-600 tabular-nums">
                      Current Payable: {formatINR(selectedVendor.currentOutstanding)}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('date')} *</label>
                <input
                  type="date"
                  required
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className={inputCls}
                />
              </div>

              {billRule.visible && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('billNumber')} {billRule.required ? '*' : ''}
                  </label>
                  <input
                    required={billRule.required}
                    disabled={!billRule.editable}
                    value={billNumber}
                    onChange={(e) => setBillNumber(e.target.value)}
                    placeholder="GKPM/26-27/1104"
                    className={inputCls}
                  />
                </div>
              )}

              {truckRule.visible && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('truckNo')}</label>
                  <input value={truckNo} onChange={(e) => setTruckNo(e.target.value)} placeholder="GJ-12-BV-7821" className={inputCls} />
                </div>
              )}

              {transporterRule.visible && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('transporter')}</label>
                  <input value={transporter} onChange={(e) => setTransporter(e.target.value)} placeholder="Shrinath Roadlines" className={inputCls} />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('lrNumber')}</label>
                <input value={lrNumber} onChange={(e) => setLrNumber(e.target.value)} placeholder="LR-99214" className={inputCls} />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('attachBill')}</label>
                <label className="flex items-center justify-center gap-2 h-9 px-3 rounded border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs cursor-pointer hover:border-[#2563EB]">
                  <Upload className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span className="truncate">{uploading ? 'Uploading...' : attachmentName || 'PDF / Image (max 5MB)'}</span>
                  <input type="file" accept=".pdf,image/*" onChange={handleBillFile} className="hidden" />
                </label>
              </div>
            </div>
          </div>

          {/* Line Items Table Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold font-display text-slate-900 dark:text-white">
                Consignment Item Lines ({lines.length})
              </div>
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
                      { productId: '', quantity: '1', unit: 'KG', rate: '0', gstRate: String(invoiceSettings.defaultGstRate || 18), batchNo: '' },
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
                    <th className="px-3 py-2.5 text-left w-28">Batch</th>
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
                    const lineBase = Number(line.quantity || 0) * Number(line.rate || 0);
                    const lineTotal = lineBase + (lineBase * Number(line.gstRate || 0)) / 100;
                    return (
                      <tr key={idx}>
                        <td className="px-3 py-2">
                          <select
                            required
                            value={line.productId}
                            onChange={(e) => updateLine(idx, { productId: e.target.value })}
                            className={inputCls}
                          >
                            <option value="">-- Select Product --</option>
                            {activeProducts.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.sku})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            value={line.batchNo}
                            onChange={(e) => updateLine(idx, { batchNo: e.target.value })}
                            placeholder="LOT-01"
                            className={inputCls}
                          />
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
                          <select
                            value={line.unit}
                            onChange={(e) => updateLine(idx, { unit: e.target.value })}
                            className={inputCls}
                          >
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
                            value={line.rate}
                            onChange={(e) => updateLine(idx, { rate: e.target.value })}
                            className={`${inputCls} text-right tabular-nums`}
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
                        <td className="px-3 py-2 text-right font-bold tabular-nums text-slate-900 dark:text-white">
                          {formatINR(lineTotal)}
                        </td>
                        <td className="px-3 py-2 text-center">
                          {lines.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-1 text-slate-400 hover:text-red-600"
                            >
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

          {/* Totals, GST ITC & Payment Settlement */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
              <h3 className="text-sm font-bold font-display">{t('remarks')} & Logistics</h3>
              {freightRule.visible && (
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('freight')} (₹)</label>
                  <input type="number" step="0.01" min="0" value={freight} onChange={(e) => setFreight(e.target.value)} className={inputCls} />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold mb-1">{t('remarks')}</label>
                <textarea
                  rows={3}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Inward QC notes, moisture variance, gate instructions..."
                  className="w-full p-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">{t('subtotal')}</span>
                  <span className="tabular-nums font-semibold">{formatINR(totals.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{t('freight')}</span>
                  <span className="tabular-nums font-semibold">{formatINR(totals.freight)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{t('gstAmount')} (CGST + SGST ITC)</span>
                  <span className="tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">{formatINR(totals.gstAmount)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-base font-bold font-display">
                  <span>{t('totalAmount')}</span>
                  <span className="tabular-nums text-[#0F172A] dark:text-white">{formatINR(totals.grandTotal)}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="grid grid-cols-3 gap-1.5">
                  {(['paid', 'partial', 'unpaid'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setPaymentStatus(st)}
                      className={`py-2 text-xs font-semibold rounded border transition-colors ${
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
                      <label className="block text-xs font-semibold mb-1">{t('amountPaid')} (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max={totals.grandTotal}
                        value={amountPaid}
                        onChange={(e) => setAmountPaid(e.target.value)}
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
                  <span className="font-bold text-red-600 dark:text-red-400 text-sm tabular-nums">
                    {formatINR(totals.remaining)}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={saving || !can('purchases', 'add')}
                  className="w-full py-2.5 px-4 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold rounded flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  {saving ? t('saving') : t('savePurchase')}
                </button>
              </div>
            </div>
          </div>
        </form>
      ) : (
        /* PURCHASE HISTORY */
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={histSearch}
                onChange={(e) => { setHistSearch(e.target.value); setPage(1); }}
                placeholder="Search GRN, vendor, bill no..."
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
                    <th className="px-4 py-3 text-left">GRN / Bill</th>
                    <th className="px-4 py-3 text-left">{t('date')}</th>
                    <th className="px-4 py-3 text-left">{t('vendor')}</th>
                    <th className="px-4 py-3 text-right">{t('totalAmount')}</th>
                    <th className="px-4 py-3 text-right">{t('remainingBalance')}</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right">{t('actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pagedHistory.map((p) => (
                    <tr key={p.id} className={p.status === 'reversed' ? 'opacity-60' : ''}>
                      <td className="px-4 py-3">
                        <div className="font-mono font-semibold text-slate-900 dark:text-white">{p.grnNumber}</div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                          <span>{p.billNumber || '—'}</span>
                          {p.attachmentUrl && (
                            <a href={p.attachmentUrl} target="_blank" rel="noreferrer" className="text-[#2563EB] inline-flex items-center gap-0.5 hover:underline">
                              <Paperclip className="w-3 h-3" /> Bill
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 tabular-nums">{p.purchaseDate}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{p.vendorName}</div>
                        <div className="text-[11px] text-slate-500">{p.items.length} items</div>
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums">{formatINR(p.totalAmount)}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-red-600 dark:text-red-400">
                        {formatINR(p.remainingBalance)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="font-semibold uppercase text-[11px]">
                          {p.status === 'reversed' ? t('reversed') : t(p.paymentStatus)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {p.status === 'active' && can('purchases', 'edit') && (
                            <button
                              onClick={() => setEditingPurchase(p)}
                              className="px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                            >
                              {t('edit')}
                            </button>
                          )}
                          {p.status === 'active' && can('purchases', 'delete') && (
                            <button
                              onClick={async () => {
                                try {
                                  await reversePurchaseTransaction(p.id, 'Authorized reversal from Purchase History');
                                  notify('success', `Reversed ${p.grnNumber} and deducted inventory.`);
                                } catch (err) {
                                  notify('error', err instanceof Error ? err.message : 'Reversal failed.');
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <RotateCcw className="w-3 h-3" />
                              {t('reverse')}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {pagedHistory.length === 0 && (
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

      {/* Safe Metadata Edit Modal (Never modifies stock twice) */}
      {editingPurchase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await updatePurchaseMetadata(editingPurchase.id, {
                billNumber: editingPurchase.billNumber,
                truckNo: editingPurchase.truckNo,
                transporter: editingPurchase.transporter,
                remarks: editingPurchase.remarks,
              });
              notify('success', 'Purchase metadata updated safely without duplicate stock change.');
              setEditingPurchase(null);
            }}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
          >
            <h3 className="text-sm font-bold font-display">Edit Purchase Notes — {editingPurchase.grnNumber}</h3>
            <input
              value={editingPurchase.billNumber || ''}
              onChange={(e) => setEditingPurchase({ ...editingPurchase, billNumber: e.target.value })}
              placeholder={t('billNumber')}
              className={inputCls}
            />
            <input
              value={editingPurchase.truckNo || ''}
              onChange={(e) => setEditingPurchase({ ...editingPurchase, truckNo: e.target.value })}
              placeholder={t('truckNo')}
              className={inputCls}
            />
            <input
              value={editingPurchase.transporter || ''}
              onChange={(e) => setEditingPurchase({ ...editingPurchase, transporter: e.target.value })}
              placeholder={t('transporter')}
              className={inputCls}
            />
            <textarea
              rows={3}
              value={editingPurchase.remarks || ''}
              onChange={(e) => setEditingPurchase({ ...editingPurchase, remarks: e.target.value })}
              placeholder={t('remarks')}
              className="w-full p-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingPurchase(null)} className="px-3 py-1.5 text-xs border rounded">{t('cancel')}</button>
              <button type="submit" className="px-4 py-1.5 text-xs font-semibold rounded bg-[#0F172A] text-white">{t('save')}</button>
            </div>
          </form>
        </div>
      )}

      <QuickMasterModal
        kind={quickModal}
        onClose={() => setQuickModal(null)}
        onCreated={(id) => {
          if (quickModal === 'vendor') setVendorId(id);
        }}
      />
    </div>
  );
};
