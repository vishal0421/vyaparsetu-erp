import React, { useState } from 'react';
import { Download, Mail, Printer, Share2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { dispatchInvoiceEmail } from '../services/erpService';
import type { Sale } from '../types';
import { downloadInvoicePDFClient, formatINR } from '../utils/format';

export const InvoiceModal: React.FC<{ sale: Sale | null; onClose: () => void }> = ({ sale, onClose }) => {
  const { businessProfile, invoiceSettings, t, notify } = useApp();
  const [sendingEmail, setSendingEmail] = useState(false);

  if (!sale) return null;

  const handleDownloadPdf = () => {
    downloadInvoicePDFClient(sale, businessProfile, invoiceSettings);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleShare = async () => {
    const summary = `${businessProfile.businessName}\nTax Invoice #${sale.invoiceNumber}\nCustomer: ${sale.customerName}\nDate: ${sale.saleDate}\nTotal: ${formatINR(sale.totalAmount)}\nPaid: ${formatINR(sale.amountReceived)}\nBalance: ${formatINR(sale.remainingBalance)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `Invoice ${sale.invoiceNumber}`, text: summary });
        return;
      } catch {
        // user cancelled
      }
    }
    try {
      await navigator.clipboard.writeText(summary);
      notify('success', 'Invoice summary copied to clipboard.');
    } catch {
      notify('info', 'Copy unavailable in this browser context.');
    }
  };

  const handleSendEmail = async () => {
    if (!sale.customerEmail) {
      notify('error', 'Customer email address is missing on this invoice.');
      return;
    }
    setSendingEmail(true);
    try {
      const res = await dispatchInvoiceEmail({
        sale,
        profile: businessProfile,
        invoiceSettings,
        forceManual: true,
      });
      if (res.status === 'sent') {
        notify('success', res.message);
      } else {
        notify('info', res.message);
      }
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-2xl overflow-hidden my-auto">
        {/* Toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800">
          <div className="text-sm font-bold text-slate-900 dark:text-white font-display">
            {t('invoicePreview')} — #{sale.invoiceNumber}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100"
            >
              <Printer className="w-3.5 h-3.5" />
              {t('print')}
            </button>
            <button
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-[#0F172A] hover:bg-slate-800 text-white"
            >
              <Download className="w-3.5 h-3.5" />
              {t('downloadPdf')}
            </button>
            <button
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100"
            >
              <Share2 className="w-3.5 h-3.5" />
              {t('share')}
            </button>
            <button
              onClick={handleSendEmail}
              disabled={sendingEmail}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-[#2563EB] hover:bg-blue-700 text-white disabled:opacity-60"
            >
              <Mail className="w-3.5 h-3.5" />
              {sendingEmail ? '...' : t('emailInvoice')}
            </button>
            <button onClick={onClose} className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Tax Invoice Sheet */}
        <div className="p-4 sm:p-8 bg-white text-slate-900 space-y-5 sm:space-y-6 max-h-[82vh] overflow-y-auto print:max-h-none print:overflow-visible">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b-2 border-slate-900">
            <div>
              <h2 className="text-xl font-bold font-display text-slate-900">{businessProfile.businessName}</h2>
              {businessProfile.businessNameGu && (
                <p className="text-xs text-slate-500">{businessProfile.businessNameGu}</p>
              )}
              <p className="text-xs text-slate-600 mt-1 max-w-md">{businessProfile.address}</p>
              <p className="text-xs text-slate-600">
                {businessProfile.phone} · {businessProfile.email}
              </p>
              {businessProfile.gstin && (
                <p className="text-xs font-semibold text-slate-800 mt-1">GSTIN: {businessProfile.gstin}</p>
              )}
            </div>
            <div className="sm:text-right">
              <div className="text-lg font-extrabold tracking-tight text-slate-900">TAX INVOICE</div>
              <div className="text-sm font-mono font-semibold text-[#2563EB]">#{sale.invoiceNumber}</div>
              <div className="text-xs text-slate-600 mt-1">
                {t('date')}: <span className="font-semibold text-slate-900">{sale.saleDate}</span>
              </div>
              {sale.dueDate && (
                <div className="text-xs text-slate-600">
                  {t('dueDate')}: <span className="font-semibold text-slate-900">{sale.dueDate}</span>
                </div>
              )}
              <div className="mt-2 inline-block px-2.5 py-0.5 text-xs font-semibold rounded border border-slate-200 bg-slate-50 uppercase">
                {sale.status === 'reversed' ? t('reversed') : t(sale.paymentStatus)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded bg-slate-50 border border-slate-200">
              <div className="font-bold text-slate-500 uppercase tracking-wide mb-1">Bill To</div>
              <div className="text-sm font-bold text-slate-900">{sale.customerName}</div>
              {sale.customerPhone && <div className="text-slate-600 mt-0.5">{t('phone')}: {sale.customerPhone}</div>}
              {sale.customerEmail && <div className="text-slate-600">{t('email')}: {sale.customerEmail}</div>}
              {sale.customerGstin && <div className="text-slate-700 font-semibold mt-0.5">GSTIN: {sale.customerGstin}</div>}
            </div>
            <div className="p-3.5 rounded bg-slate-50 border border-slate-200 space-y-1">
              <div className="font-bold text-slate-500 uppercase tracking-wide mb-1">Dispatch & Payment</div>
              <div>{t('paymentMethod')}: <span className="font-semibold">{sale.paymentMethod}</span></div>
              {sale.vehicleNo && <div>{t('truckNo')}: <span className="font-semibold">{sale.vehicleNo}</span></div>}
              <div>Email Delivery: <span className="font-semibold uppercase">{sale.emailStatus}</span></div>
            </div>
          </div>

          {/* Mobile-friendly item cards (hidden on desktop and during print) */}
          <div className="md:hidden print:hidden space-y-2">
            {sale.items.map((item, i) => (
              <div key={`card_${item.productId}_${i}`} className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 text-xs space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-slate-900 min-w-0">
                    {i + 1}. {item.productName}
                  </div>
                  <div className="font-bold text-slate-900 tabular-nums shrink-0">{formatINR(item.lineTotal)}</div>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 tabular-nums">
                  {item.hsn && <span className="font-mono">HSN: {item.hsn}</span>}
                  <span>{item.quantity} {item.unit} × {formatINR(item.rate)}</span>
                  <span>GST {item.gstRate}%</span>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block print:block overflow-x-auto border border-slate-200 rounded">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 text-slate-600 uppercase">
                <tr>
                  <th className="px-3 py-2 text-left">#</th>
                  <th className="px-3 py-2 text-left">{t('product')}</th>
                  <th className="px-3 py-2 text-left">HSN</th>
                  <th className="px-3 py-2 text-right">{t('quantity')}</th>
                  <th className="px-3 py-2 text-right">{t('rate')}</th>
                  <th className="px-3 py-2 text-right">GST</th>
                  <th className="px-3 py-2 text-right">{t('totalAmount')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sale.items.map((item, i) => (
                  <tr key={`${item.productId}_${i}`}>
                    <td className="px-3 py-2.5 text-slate-500">{i + 1}</td>
                    <td className="px-3 py-2.5 font-medium text-slate-900">{item.productName}</td>
                    <td className="px-3 py-2.5 font-mono text-slate-600">{item.hsn || '—'}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatINR(item.rate)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{item.gstRate}%</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{formatINR(item.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row justify-between gap-4 pt-2">
            <div className="text-xs text-slate-600 max-w-sm space-y-2">
              {sale.remarks && (
                <div>
                  <span className="font-bold text-slate-800">{t('remarks')}: </span>
                  {sale.remarks}
                </div>
              )}
              {invoiceSettings.termsAndConditions && (
                <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-200">
                  <span className="font-semibold text-slate-700">Terms: </span>
                  {invoiceSettings.termsAndConditions}
                </div>
              )}
            </div>
            <div className="w-full sm:w-72 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">{t('subtotal')}</span>
                <span className="tabular-nums font-medium">{formatINR(sale.subtotal)}</span>
              </div>
              {sale.discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>{t('discount')}</span>
                  <span className="tabular-nums">- {formatINR(sale.discount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600">{t('gstAmount')} (CGST + SGST)</span>
                <span className="tabular-nums font-medium">{formatINR(sale.gstAmount)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-300 text-sm font-bold text-slate-900">
                <span>{t('totalAmount')}</span>
                <span className="tabular-nums">{formatINR(sale.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>{t('amountReceived')}</span>
                <span className="tabular-nums font-semibold">{formatINR(sale.amountReceived)}</span>
              </div>
              <div className="flex justify-between text-red-700 font-bold">
                <span>{t('remainingBalance')}</span>
                <span className="tabular-nums">{formatINR(sale.remainingBalance)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
