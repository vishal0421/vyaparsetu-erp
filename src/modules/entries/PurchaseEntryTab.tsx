import React, { useMemo, useRef, useState } from 'react';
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
  const [formErrors, setFormErrors] = useState<{
    vendorId?: string;
    purchaseDate?: string;
    lines?: Record<number, string>;
  }>({});
  const vendorSelectRef = useRef<HTMLSelectElement | null>(null);
  const purchaseDateRef = useRef<HTMLInputElement | null>(null);
  const lineSelectRefs = useRef<Record<number, HTMLSelectElement | null>>({});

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
    setFormErrors((prev) => {
      if (!prev.lines || !prev.lines[idx]) return prev;
      const nextLines = { ...prev.lines };
      delete nextLines[idx];
      return { ...prev, lines: nextLines };
    });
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

  const handleRemoveLine = (idx: number) => {
    if (lines.length <= 1) return;
    const target = lines[idx];
    const hasData = Boolean(
      target.productId || target.batchNo || Number(target.rate || 0) > 0 || Number(target.quantity || 1) !== 1
    );
    if (hasData && !window.confirm(t('removeItemConfirm'))) {
      return;
    }
    setLines((prev) => prev.filter((_, i) => i !== idx));
    setFormErrors({});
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
    if (saving) return;
    if (!can('purchases', 'add')) {
      notify('error', t('accessDeniedBody'));
      return;
    }

    const nextErrors: { vendorId?: string; purchaseDate?: string; lines?: Record<number, string> } = {};
    let firstInvalidEl: HTMLElement | null = null;

    if (!vendorId) {
      nextErrors.vendorId = t('errSelectVendor');
      firstInvalidEl = vendorSelectRef.current;
    }
    if (!purchaseDate) {
      nextErrors.purchaseDate = t('errSelectDate');
      if (!firstInvalidEl) firstInvalidEl = purchaseDateRef.current;
    }

    const lineErrs: Record<number, string> = {};
    lines.forEach((l, i) => {
      if (!l.productId) {
        lineErrs[i] = t('errAddValidItem');
        if (!firstInvalidEl) firstInvalidEl = lineSelectRefs.current[i] || null;
      } else if (!(Number(l.quantity) > 0)) {
        lineErrs[i] = t('errInvalidQty');
        if (!firstInvalidEl) firstInvalidEl = lineSelectRefs.current[i] || null;
      } else if (Number(l.rate || 0) < 0) {
        lineErrs[i] = t('errInvalidRate');
        if (!firstInvalidEl) firstInvalidEl = lineSelectRefs.current[i] || null;
      }
    });
    if (Object.keys(lineErrs).length > 0) {
      nextErrors.lines = lineErrs;
    }

    const validLines = lines.filter((l) => l.productId && Number(l.quantity) > 0 && Number(l.rate || 0) >= 0);
    if (nextErrors.vendorId || nextErrors.purchaseDate || validLines.length === 0 || Object.keys(lineErrs).length > 0) {
      setFormErrors(nextErrors);
      const firstMsg =
        nextErrors.vendorId || nextErrors.purchaseDate || Object.values(lineErrs)[0] || t('errAddValidItem');
      notify('error', firstMsg);
      if (firstInvalidEl) {
        firstInvalidEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        firstInvalidEl.focus();
      }
      return;
    }

    setFormErrors({});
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
    'w-full h-11 sm:h-9 px-3 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-600/15';

  return (
    <div className="space-y-4 min-w-0">
      {/* Sub-mode switcher matching Stitch GRN Inward bar */}
      <div className="grid grid-cols-2 sm:inline-flex rounded-xl sm:rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 gap-1">
        <button
          type="button"
          onClick={() => setViewMode('new')}
          className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3 sm:px-3.5 py-2 sm:py-1.5 text-xs font-semibold rounded-lg sm:rounded ${
            viewMode === 'new' ? 'bg-[#0F172A] text-white' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <FileText className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{t('newPurchaseTitle')}</span>
        </button>
        <button
          type="button"
          onClick={() => setViewMode('history')}
          className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3 sm:px-3.5 py-2 sm:py-1.5 text-xs font-semibold rounded-lg sm:rounded ${
            viewMode === 'history' ? 'bg-[#0F172A] text-white' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <History className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{t('purchaseHistory')} ({purchases.length})</span>
        </button>
      </div>

      {viewMode === 'new' ? (
        <form onSubmit={handleSavePurchase} noValidate className="space-y-4">
          {/* Header Sections: 1) Vendor Information, 2) Purchase Details */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-4 sm:p-5 space-y-3 min-w-0">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                  1. {t('section_vendor_info')}
                </span>
                <button
                  type="button"
                  onClick={() => setQuickModal('vendor')}
                  className="min-h-[36px] px-2.5 text-xs font-semibold text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg"
                >
                  + {t('addVendor')}
                </button>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('vendor')} *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    value={vendorSearch}
                    onChange={(e) => setVendorSearch(e.target.value)}
                    placeholder={t('filterVendorPlaceholder')}
                    className={inputCls}
                  />
                  <select
                    ref={vendorSelectRef}
                    value={vendorId}
                    onChange={(e) => {
                      setVendorId(e.target.value);
                      setFormErrors((prev) => ({ ...prev, vendorId: undefined }));
                    }}
                    className={`${inputCls} sm:col-span-2 ${
                      formErrors.vendorId ? 'border-red-500 ring-2 ring-red-500/15' : ''
                    }`}
                  >
                    <option value="">{t('selectVendorOption')}</option>
                    {activeVendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.phone})
                      </option>
                    ))}
                  </select>
                </div>
                {formErrors.vendorId && (
                  <p className="mt-1.5 text-xs font-semibold text-red-600">{formErrors.vendorId}</p>
                )}
                {selectedVendor && (
                  <div className="mt-2.5 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-4 gap-y-1">
                    {selectedVendor.gstin && <span className="font-mono">GSTIN: {selectedVendor.gstin}</span>}
                    <span className="font-semibold text-red-600 tabular-nums">
                      {t('remainingBalance')}: {formatINR(selectedVendor.currentOutstanding)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-4 sm:p-5 space-y-3 min-w-0">
              <div className="pb-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                  2. {t('section_purchase_info')}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('date')} *</label>
                  <input
                    ref={purchaseDateRef}
                    type="date"
                    value={purchaseDate}
                    onChange={(e) => {
                      setPurchaseDate(e.target.value);
                      setFormErrors((prev) => ({ ...prev, purchaseDate: undefined }));
                    }}
                    className={`${inputCls} ${formErrors.purchaseDate ? 'border-red-500 ring-2 ring-red-500/15' : ''}`}
                  />
                  {formErrors.purchaseDate && (
                    <p className="mt-1 text-xs font-semibold text-red-600">{formErrors.purchaseDate}</p>
                  )}
                </div>

                {billRule.visible && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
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
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('truckNo')}</label>
                    <input value={truckNo} onChange={(e) => setTruckNo(e.target.value)} placeholder="GJ-12-BV-7821" className={inputCls} />
                  </div>
                )}

                {transporterRule.visible && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('transporter')}</label>
                    <input value={transporter} onChange={(e) => setTransporter(e.target.value)} placeholder="Shrinath Roadlines" className={inputCls} />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('lrNumber')}</label>
                  <input value={lrNumber} onChange={(e) => setLrNumber(e.target.value)} placeholder="LR-99214" className={inputCls} />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('attachBill')}</label>
                  <label className="flex items-center justify-center gap-2 h-11 sm:h-9 px-3 rounded-lg sm:rounded border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs cursor-pointer hover:border-[#2563EB]">
                    <Upload className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                    <span className="truncate">{uploading ? 'Uploading...' : attachmentName || 'PDF / Image (max 5MB)'}</span>
                    <input type="file" accept=".pdf,image/*" onChange={handleBillFile} className="hidden" />
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Line Items Card (Mobile Cards + Desktop Table) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold font-display text-slate-900 dark:text-white">
                3. {t('section_purchase_items')} ({lines.length})
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQuickModal('product')}
                  className="min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold rounded-lg sm:rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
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
                  className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg sm:rounded bg-[#2563EB] hover:bg-blue-700 text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t('addRow')}
                </button>
              </div>
            </div>

            {/* Mobile Item Cards */}
            <div className="md:hidden p-3 space-y-3">
              {lines.map((line, idx) => {
                const prod = products.find((p) => p.id === line.productId);
                const compatibleUnits = prod ? getCompatibleUnits(prod.baseUnit, mastersConfig.units) : mastersConfig.units;
                const lineBase = Number(line.quantity || 0) * Number(line.rate || 0);
                const lineTotal = lineBase + (lineBase * Number(line.gstRate || 0)) / 100;
                const lineError = formErrors.lines?.[idx];
                return (
                  <div
                    key={idx}
                    className={`p-3.5 rounded-xl border space-y-3 ${
                      lineError
                        ? 'border-red-400 bg-red-50/40 dark:bg-red-950/20'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100">#{idx + 1}</span>
                      {lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveLine(idx)}
                          aria-label={t('delete')}
                          className="h-9 w-9 flex items-center justify-center rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        {t('product')} *
                      </label>
                      <select
                        ref={(el) => {
                          lineSelectRefs.current[idx] = el;
                        }}
                        value={line.productId}
                        onChange={(e) => updateLine(idx, { productId: e.target.value })}
                        className={inputCls}
                      >
                        <option value="">{t('selectProductOption')}</option>
                        {activeProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.sku})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          {t('quantity')} *
                        </label>
                        <input
                          type="number"
                          step="0.001"
                          min="0.001"
                          value={line.quantity}
                          onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                          className={`${inputCls} text-right tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          {t('unit')}
                        </label>
                        <select
                          value={line.unit}
                          onChange={(e) => updateLine(idx, { unit: e.target.value })}
                          className={inputCls}
                        >
                          {compatibleUnits.map((u) => (
                            <option key={u} value={u}>{u}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          {t('rate')} (₹) *
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={line.rate}
                          onChange={(e) => updateLine(idx, { rate: e.target.value })}
                          className={`${inputCls} text-right tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          GST %
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="100"
                          value={line.gstRate}
                          onChange={(e) => updateLine(idx, { gstRate: e.target.value })}
                          className={`${inputCls} text-right tabular-nums`}
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Batch / Lot #
                        </label>
                        <input
                          value={line.batchNo}
                          onChange={(e) => updateLine(idx, { batchNo: e.target.value })}
                          placeholder="LOT-01"
                          className={inputCls}
                        />
                      </div>
                    </div>
                    {lineError && <p className="text-xs font-semibold text-red-600">{lineError}</p>}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-xs">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">{t('lineTotal')}</span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatINR(lineTotal)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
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
                    const lineError = formErrors.lines?.[idx];
                    return (
                      <tr key={idx} className={lineError ? 'bg-red-50/40 dark:bg-red-950/20' : ''}>
                        <td className="px-3 py-2">
                          <select
                            value={line.productId}
                            onChange={(e) => updateLine(idx, { productId: e.target.value })}
                            className={inputCls}
                          >
                            <option value="">{t('selectProductOption')}</option>
                            {activeProducts.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.sku})
                              </option>
                            ))}
                          </select>
                          {lineError && <div className="text-[11px] font-semibold text-red-600 mt-1">{lineError}</div>}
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
                              onClick={() => handleRemoveLine(idx)}
                              className="p-1.5 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-4 h-4" />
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
                  className="w-full min-h-[48px] py-3 px-4 bg-[#0F172A] hover:bg-slate-800 text-white text-sm font-bold rounded-xl sm:rounded flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  {saving ? t('saving') : t('savePurchaseBtn')}
                </button>
              </div>
            </div>
          </div>
        </form>
      ) : (
        /* PURCHASE HISTORY */
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-3">
            <div className="relative flex-1 min-w-0 sm:max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 sm:top-2.5" />
              <input
                value={histSearch}
                onChange={(e) => { setHistSearch(e.target.value); setPage(1); }}
                placeholder={t('filterVendorPlaceholder')}
                className="w-full h-11 sm:h-9 pl-9 pr-3 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs">
              {(['all', 'paid', 'partial', 'unpaid', 'reversed'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => { setHistStatus(st); setPage(1); }}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 ${
                    histStatus === st ? 'bg-[#0F172A] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t(st)}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg overflow-hidden">
            {/* Mobile Purchase History Cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {pagedHistory.length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-slate-500">{t('noRecords')}</div>
              ) : (
                pagedHistory.map((p) => (
                  <div key={p.id} className={`p-3.5 space-y-2.5 ${p.status === 'reversed' ? 'opacity-60' : ''}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-mono font-bold text-slate-900 dark:text-white">
                          {p.grnNumber} {p.billNumber ? `· ${p.billNumber}` : ''}
                        </div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{p.vendorName}</div>
                        <div className="text-[11px] text-slate-500">
                          {p.purchaseDate} · {p.items.length} items
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold uppercase text-[10px] shrink-0">
                        {p.status === 'reversed' ? t('reversed') : t(p.paymentStatus)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                      <div>
                        <div className="text-[11px] text-slate-500">{t('totalAmount')}</div>
                        <div className="font-bold tabular-nums">{formatINR(p.totalAmount)}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-slate-500">{t('remainingBalance')}</div>
                        <div className="font-bold tabular-nums text-red-600 dark:text-red-400">
                          {formatINR(p.remainingBalance)}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {p.attachmentUrl && (
                        <a
                          href={p.attachmentUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-50 dark:bg-blue-950/40 text-[#2563EB]"
                        >
                          <Paperclip className="w-3.5 h-3.5" /> Bill
                        </a>
                      )}
                      {p.status === 'active' && can('purchases', 'edit') && (
                        <button
                          type="button"
                          onClick={() => setEditingPurchase(p)}
                          className="flex-1 min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700"
                        >
                          {t('edit')}
                        </button>
                      )}
                      {p.status === 'active' && can('purchases', 'delete') && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await reversePurchaseTransaction(p.id, 'Authorized reversal from Purchase History');
                              notify('success', `Reversed ${p.grnNumber} and deducted inventory.`);
                            } catch (err) {
                              notify('error', err instanceof Error ? err.message : 'Reversal failed.');
                            }
                          }}
                          className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-red-200 dark:border-red-900/40 text-red-600 hover:bg-red-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> {t('reverse')}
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
