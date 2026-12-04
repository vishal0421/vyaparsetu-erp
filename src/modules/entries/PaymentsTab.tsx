import React, { useMemo, useState } from 'react';
import { CheckCircle2, Search, Wallet } from 'lucide-react';
import { AccessDeniedBanner } from '../../components/AuthScreen';
import { useApp } from '../../context/AppContext';
import { recordCustomerPayment, recordVendorPayment } from '../../services/erpService';
import { daysBetween, formatINR, todayISO } from '../../utils/format';

export const PaymentsTab: React.FC<{ mode: 'customer' | 'vendor' }> = ({ mode }) => {
  const {
    t,
    can,
    customers,
    vendors,
    sales,
    purchases,
    customerPayments,
    vendorPayments,
    mastersConfig,
    businessProfile,
    invoiceSettings,
    notify,
  } = useApp();

  const moduleKey = mode === 'customer' ? 'customer_payments' : 'vendor_payments';
  const [partySearch, setPartySearch] = useState('');
  const [selectedPartyId, setSelectedPartyId] = useState('');
  const [paymentDate, setPaymentDate] = useState(todayISO());
  const [paymentMethod, setPaymentMethod] = useState(mastersConfig.paymentMethods[1] || 'UPI');
  const [referenceNo, setReferenceNo] = useState('');
  const [remarks, setRemarks] = useState('');
  const [allocMap, setAllocMap] = useState<Record<string, string>>({});
  const [idempotencyKey, setIdempotencyKey] = useState(() => `pmt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const [saving, setSaving] = useState(false);

  if (!can(moduleKey, 'view')) {
    return <AccessDeniedBanner />;
  }

  const parties = mode === 'customer' ? customers : vendors;
  const filteredParties = useMemo(() => {
    const q = partySearch.trim().toLowerCase();
    return parties.filter(
      (p) => !q || p.name.toLowerCase().includes(q) || p.phone.toLowerCase().includes(q)
    );
  }, [parties, partySearch]);

  const selectedParty = parties.find((p) => p.id === selectedPartyId);

  const openDocs = useMemo(() => {
    if (!selectedPartyId) return [];
    if (mode === 'customer') {
      return sales
        .filter((s) => s.customerId === selectedPartyId && s.status === 'active' && Number(s.remainingBalance) > 0)
        .map((s) => ({
          id: s.id,
          number: s.invoiceNumber,
          date: s.saleDate,
          dueDate: s.dueDate || s.saleDate,
          total: s.totalAmount,
          previouslyPaid: s.amountReceived,
          remaining: s.remainingBalance,
        }));
    }
    return purchases
      .filter((p) => p.vendorId === selectedPartyId && p.status === 'active' && Number(p.remainingBalance) > 0)
      .map((p) => ({
        id: p.id,
        number: p.billNumber || p.grnNumber,
        date: p.purchaseDate,
        dueDate: p.purchaseDate,
        total: p.totalAmount,
        previouslyPaid: p.amountPaid,
        remaining: p.remainingBalance,
      }));
  }, [mode, selectedPartyId, sales, purchases]);

  const totalAllocated = useMemo(
    () => openDocs.reduce((sum, d) => sum + Math.max(0, Number(allocMap[d.id] || 0)), 0),
    [openDocs, allocMap]
  );

  // Outstanding Aging Table (Customers or Vendors)
  const outstandingSummary = useMemo(() => {
    const today = todayISO();
    return parties
      .map((party) => {
        if (mode === 'customer') {
          const partySales = sales.filter((s) => s.customerId === party.id && s.status === 'active');
          const totalBilled = partySales.reduce((a, s) => a + Number(s.totalAmount || 0), 0);
          const totalPaid = partySales.reduce((a, s) => a + Number(s.amountReceived || 0), 0);
          const unpaid = partySales.filter((s) => Number(s.remainingBalance) > 0);
          const oldest = unpaid.map((s) => s.dueDate || s.saleDate).sort()[0] || '';
          const lastPay = customerPayments
            .filter((p) => p.customerId === party.id)
            .map((p) => p.paymentDate)
            .sort()
            .reverse()[0] || '—';
          return {
            id: party.id,
            name: party.name,
            phone: party.phone,
            totalBilled,
            totalPaid,
            outstanding: Number(party.currentOutstanding || 0),
            oldestUnpaidDate: oldest || '—',
            overdueDays: oldest ? daysBetween(oldest, today) : 0,
            pendingCount: unpaid.length,
            lastPaymentDate: lastPay,
          };
        } else {
          const partyPur = purchases.filter((p) => p.vendorId === party.id && p.status === 'active');
          const totalBilled = partyPur.reduce((a, p) => a + Number(p.totalAmount || 0), 0);
          const totalPaid = partyPur.reduce((a, p) => a + Number(p.amountPaid || 0), 0);
          const unpaid = partyPur.filter((p) => Number(p.remainingBalance) > 0);
          const oldest = unpaid.map((p) => p.purchaseDate).sort()[0] || '';
          const lastPay = vendorPayments
            .filter((p) => p.vendorId === party.id)
            .map((p) => p.paymentDate)
            .sort()
            .reverse()[0] || '—';
          return {
            id: party.id,
            name: party.name,
            phone: party.phone,
            totalBilled,
            totalPaid,
            outstanding: Number(party.currentOutstanding || 0),
            oldestUnpaidDate: oldest || '—',
            overdueDays: oldest ? daysBetween(oldest, today) : 0,
            pendingCount: unpaid.length,
            lastPaymentDate: lastPay,
          };
        }
      })
      .filter((row) => row.outstanding > 0 || row.totalBilled > 0)
      .sort((a, b) => b.outstanding - a.outstanding);
  }, [parties, mode, sales, purchases, customerPayments, vendorPayments]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!can(moduleKey, 'add')) {
      notify('error', t('accessDeniedBody'));
      return;
    }
    if (!selectedPartyId) {
      notify('error', 'Select a party first.');
      return;
    }
    const allocations = openDocs
      .map((d) => ({ id: d.id, amount: Number(allocMap[d.id] || 0), max: d.remaining }))
      .filter((a) => a.amount > 0);

    if (allocations.length === 0) {
      notify('error', 'Enter a payment amount against at least one open invoice/bill.');
      return;
    }
    for (const a of allocations) {
      if (a.amount > a.max + 0.01) {
        notify('error', `Entered amount exceeds remaining balance (${formatINR(a.max)}). Overpayments are blocked.`);
        return;
      }
    }

    setSaving(true);
    try {
      if (mode === 'customer') {
        const res = await recordCustomerPayment({
          customerId: selectedPartyId,
          paymentDate,
          paymentMethod,
          referenceNo,
          remarks,
          allocations: allocations.map((a) => ({ saleId: a.id, amount: a.amount })),
          idempotencyKey,
          invoiceSettings,
          profile: businessProfile,
        });
        notify('success', `Customer Receipt ${res.receiptNumber} recorded (${formatINR(totalAllocated)}).`);
      } else {
        const res = await recordVendorPayment({
          vendorId: selectedPartyId,
          paymentDate,
          paymentMethod,
          referenceNo,
          remarks,
          allocations: allocations.map((a) => ({ purchaseId: a.id, amount: a.amount })),
          idempotencyKey,
          voucherPrefix: invoiceSettings.voucherPrefix,
          fiscalYear: businessProfile.fiscalYear,
        });
        notify('success', `Vendor Voucher ${res.voucherNumber} recorded (${formatINR(totalAllocated)}).`);
      }
      setAllocMap({});
      setReferenceNo('');
      setRemarks('');
      setIdempotencyKey(`pmt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Payment failed.');
    } finally {
      setSaving(false);
    }
  };

  const recentPayments = mode === 'customer' ? customerPayments : vendorPayments;
  const inputCls =
    'w-full h-11 sm:h-9 px-3 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-600/15';

  return (
    <div className="space-y-4 sm:space-y-5 min-w-0">
      {/* Payment Collection / Disbursement Card */}
      <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-4 sm:p-5 space-y-4 sm:space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <Wallet className="w-4 h-4 text-[#2563EB] shrink-0" />
            <h2 className="text-base font-bold font-display truncate">
              {mode === 'customer' ? t('receivePaymentTitle') : t('payVendorTitle')}
            </h2>
          </div>
          {selectedParty && (
            <div className="text-xs font-semibold tabular-nums">
              {t('remainingBalance')}:{' '}
              <span className={mode === 'customer' ? 'text-amber-700 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}>
                {formatINR(selectedParty.currentOutstanding)}
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <div className="xl:col-span-2">
            <label className="block text-xs font-semibold mb-1.5">
              {mode === 'customer' ? t('customer') : t('vendor')} *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 sm:top-2.5" />
                <input
                  value={partySearch}
                  onChange={(e) => setPartySearch(e.target.value)}
                  placeholder={mode === 'customer' ? t('filterCustomerPlaceholder') : t('filterVendorPlaceholder')}
                  className="w-full h-11 sm:h-9 pl-9 pr-3 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <select
                required
                value={selectedPartyId}
                onChange={(e) => {
                  setSelectedPartyId(e.target.value);
                  setAllocMap({});
                }}
                className={`${inputCls} sm:col-span-2`}
              >
                <option value="">{mode === 'customer' ? t('selectCustomerOption') : t('selectVendorOption')}</option>
                {filteredParties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.phone}) — {formatINR(p.currentOutstanding)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">{t('date')} *</label>
            <input type="date" required value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} className={inputCls} />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">{t('paymentMethod')} *</label>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className={inputCls}>
              {mastersConfig.paymentMethods.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">{t('referenceNo')}</label>
            <input value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} placeholder="UTR / UPI Ref / Cheque #" className={inputCls} />
          </div>

          <div className="xl:col-span-3">
            <label className="block text-xs font-semibold mb-1.5">{t('remarks')}</label>
            <input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="..." className={inputCls} />
          </div>
        </div>

        {/* Open Unpaid & Partial Invoices/Bills */}
        {selectedPartyId && (
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/70 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <span>{mode === 'customer' ? t('unpaidInvoices') : t('unpaidPurchases')} ({openDocs.length})</span>
              <span className="tabular-nums text-[#2563EB]">Total: {formatINR(totalAllocated)}</span>
            </div>
            {openDocs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">{t('noRecords')}</div>
            ) : (
              <>
                {/* Mobile Open Docs Cards */}
                <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {openDocs.map((doc) => {
                    const val = Number(allocMap[doc.id] || 0);
                    const after = Math.max(0, doc.remaining - val);
                    return (
                      <div key={doc.id} className="p-3.5 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-slate-900 dark:text-white">{doc.number}</span>
                          <span className="text-slate-500 tabular-nums">{doc.date}</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                          <div>
                            <div className="text-[10px] text-slate-500">{t('totalAmount')}</div>
                            <div className="font-semibold tabular-nums">{formatINR(doc.total)}</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-500">{t('remainingBalance')}</div>
                            <div className="font-bold text-red-600 dark:text-red-400 tabular-nums">{formatINR(doc.remaining)}</div>
                          </div>
                          <div className="text-right">
                            <div className="text-[10px] text-slate-500">After</div>
                            <div className="font-semibold tabular-nums">{formatINR(after)}</div>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('allocateAmount')} (₹)
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              max={doc.remaining}
                              value={allocMap[doc.id] || ''}
                              onChange={(e) => setAllocMap((prev) => ({ ...prev, [doc.id]: e.target.value }))}
                              placeholder="0.00"
                              className="flex-1 min-w-0 h-11 px-3 text-right text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() => setAllocMap((prev) => ({ ...prev, [doc.id]: String(doc.remaining) }))}
                              className="h-11 px-4 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 shrink-0"
                            >
                              Full
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Open Docs Table */}
                <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/40 text-slate-500 uppercase">
                    <tr>
                      <th className="px-3 py-2 text-left">Doc #</th>
                      <th className="px-3 py-2 text-left">{t('date')}</th>
                      <th className="px-3 py-2 text-right">Bill Total</th>
                      <th className="px-3 py-2 text-right">Prev Paid</th>
                      <th className="px-3 py-2 text-right">Remaining</th>
                      <th className="px-3 py-2 text-right w-40">{t('allocateAmount')}</th>
                      <th className="px-3 py-2 text-right">After Payment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {openDocs.map((doc) => {
                      const val = Number(allocMap[doc.id] || 0);
                      const after = Math.max(0, doc.remaining - val);
                      return (
                        <tr key={doc.id}>
                          <td className="px-3 py-2.5 font-mono font-semibold">{doc.number}</td>
                          <td className="px-3 py-2.5 tabular-nums">{doc.date}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{formatINR(doc.total)}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700 dark:text-emerald-400">{formatINR(doc.previouslyPaid)}</td>
                          <td className="px-3 py-2.5 text-right font-bold tabular-nums text-red-600 dark:text-red-400">{formatINR(doc.remaining)}</td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                max={doc.remaining}
                                value={allocMap[doc.id] || ''}
                                onChange={(e) => setAllocMap((prev) => ({ ...prev, [doc.id]: e.target.value }))}
                                placeholder="0.00"
                                className="w-full h-8 px-2 text-right text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                              />
                              <button
                                type="button"
                                onClick={() => setAllocMap((prev) => ({ ...prev, [doc.id]: String(doc.remaining) }))}
                                className="px-2 h-8 text-[10px] font-semibold rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 shrink-0"
                              >
                                Full
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{formatINR(after)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={saving || totalAllocated <= 0 || !can(moduleKey, 'add')}
            className="w-full sm:w-auto min-h-[48px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm sm:text-xs font-bold rounded-xl sm:rounded bg-[#0F172A] hover:bg-slate-800 text-white disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            {saving ? t('saving') : `${t('savePaymentBtn')} (${formatINR(totalAllocated)})`}
          </button>
        </div>
      </form>

      {/* Party Outstanding Aging */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-bold text-sm font-display">
          {mode === 'customer' ? t('customerOutstanding') : t('vendorOutstanding')} — {t('outstandingSummary')}
        </div>

        {/* Mobile Outstanding Cards */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {outstandingSummary.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500">{t('noRecords')}</div>
          ) : (
            outstandingSummary.map((r) => (
              <button
                type="button"
                key={r.id}
                onClick={() => setSelectedPartyId(r.id)}
                className="w-full text-left p-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{r.name}</div>
                    <div className="text-xs text-slate-500">{r.phone}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold tabular-nums text-red-600 dark:text-red-400">{formatINR(r.outstanding)}</div>
                    {r.overdueDays > 0 && (
                      <div className="text-[11px] font-semibold text-red-600">{r.overdueDays} {t('days')}</div>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>{t('pendingInvoices')}: {r.pendingCount}</span>
                  <span>{t('lastPaymentDate')}: {r.lastPaymentDate}</span>
                </div>
              </button>
            ))
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-2.5 text-left">{mode === 'customer' ? t('customer') : t('vendor')}</th>
                <th className="px-4 py-2.5 text-right">Total Billed</th>
                <th className="px-4 py-2.5 text-right">Total Paid</th>
                <th className="px-4 py-2.5 text-right">Outstanding</th>
                <th className="px-4 py-2.5 text-left">{t('oldestUnpaid')}</th>
                <th className="px-4 py-2.5 text-right">{t('overdueDays')}</th>
                <th className="px-4 py-2.5 text-right">{t('pendingInvoices')}</th>
                <th className="px-4 py-2.5 text-left">{t('lastPaymentDate')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {outstandingSummary.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => setSelectedPartyId(r.id)}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                >
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900 dark:text-white">{r.name}</div>
                    <div className="text-[11px] text-slate-500">{r.phone}</div>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(r.totalBilled)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-emerald-700 dark:text-emerald-400">{formatINR(r.totalPaid)}</td>
                  <td className="px-4 py-2.5 text-right font-bold tabular-nums text-red-600 dark:text-red-400">{formatINR(r.outstanding)}</td>
                  <td className="px-4 py-2.5 tabular-nums">{r.oldestUnpaidDate}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-semibold">
                    {r.overdueDays > 0 ? <span className="text-red-600">{r.overdueDays} {t('days')}</span> : '0'}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{r.pendingCount}</td>
                  <td className="px-4 py-2.5 tabular-nums text-slate-500">{r.lastPaymentDate}</td>
                </tr>
              ))}
              {outstandingSummary.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">{t('noRecords')}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Payment Receipts / Vouchers */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-bold text-sm font-display">
          Recent {mode === 'customer' ? 'Receipts' : 'Vendor Vouchers'} ({recentPayments.length})
        </div>

        {/* Mobile Receipts Cards */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {recentPayments.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500">{t('noRecords')}</div>
          ) : (
            recentPayments.slice(0, 20).map((p) => (
              <div key={p.id} className="p-3.5 space-y-1.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-[#2563EB]">
                      {'receiptNumber' in p ? p.receiptNumber : p.voucherNumber}
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {'customerName' in p ? p.customerName : p.vendorName}
                    </div>
                  </div>
                  <div className="text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                    {formatINR(p.amount)}
                  </div>
                </div>
                <div className="text-[11px] text-slate-500">
                  {p.paymentDate} · {p.paymentMethod} {p.referenceNo ? `(${p.referenceNo})` : ''}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  {p.allocations.map((a) => `${a.docNumber} (${formatINR(a.allocatedAmount)})`).join(', ')}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-2.5 text-left">Ref #</th>
                <th className="px-4 py-2.5 text-left">{t('date')}</th>
                <th className="px-4 py-2.5 text-left">Party</th>
                <th className="px-4 py-2.5 text-left">{t('paymentMethod')}</th>
                <th className="px-4 py-2.5 text-left">Allocated Bills</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentPayments.slice(0, 20).map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2.5 font-mono font-semibold text-[#2563EB]">
                    {'receiptNumber' in p ? p.receiptNumber : p.voucherNumber}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums">{p.paymentDate}</td>
                  <td className="px-4 py-2.5 font-semibold">{'customerName' in p ? p.customerName : p.vendorName}</td>
                  <td className="px-4 py-2.5">{p.paymentMethod} {p.referenceNo ? `(${p.referenceNo})` : ''}</td>
                  <td className="px-4 py-2.5 text-slate-500">
                    {p.allocations.map((a) => `${a.docNumber} (${formatINR(a.allocatedAmount)})`).join(', ')}
                  </td>
                  <td className="px-4 py-2.5 text-right font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatINR(p.amount)}
                  </td>
                </tr>
              ))}
              {recentPayments.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">{t('noRecords')}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
