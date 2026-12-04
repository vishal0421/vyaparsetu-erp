import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Printer,
  Search,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  daysBetween,
  downloadCSV,
  downloadReportPDF,
  formatINR,
  formatNumber,
  getDateRangePreset,
  todayISO,
} from '../utils/format';

type ReportKey =
  | 'sales'
  | 'purchases'
  | 'profit'
  | 'inventory'
  | 'stock_movements'
  | 'low_stock'
  | 'customer_outstanding'
  | 'vendor_outstanding'
  | 'worker_wages'
  | 'customer_ledger'
  | 'vendor_ledger'
  | 'cash_flow'
  | 'payment_collection';

type DatePreset = 'today' | 'yesterday' | 'week' | 'month' | 'all' | 'custom';

interface ReportTableData {
  title: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  summaryChips: Array<{ label: string; value: string; tone?: 'blue' | 'emerald' | 'amber' | 'red' | 'slate' }>;
  footerSummary: string;
  note?: string;
}

const PAGE_SIZE = 20;

export const ReportsModule: React.FC = () => {
  const {
    can,
    hideSensitive,
    t,
    lang,
    businessProfile,
    sales,
    purchases,
    products,
    inventoryMovements,
    customers,
    vendors,
    workers,
    workerEntries,
    workerPayments,
    customerPayments,
    vendorPayments,
  } = useApp();

  const [reportKey, setReportKey] = useState<ReportKey>('sales');
  const [preset, setPreset] = useState<DatePreset>('month');
  const defaultRange = getDateRangePreset('month');
  const [startDate, setStartDate] = useState(defaultRange.start);
  const [endDate, setEndDate] = useState(defaultRange.end);
  const [search, setSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedVendorId, setSelectedVendorId] = useState('');
  const [page, setPage] = useState(1);

  const canViewReports = can('reports', 'view');
  const canExport = can('reports', 'export');
  const hidePurchasePrices = hideSensitive('hidePurchasePrices');
  const hideProfitMetrics = hideSensitive('hideProfitMetrics');

  const applyPreset = (p: DatePreset) => {
    setPreset(p);
    setPage(1);
    if (p !== 'custom') {
      const r = getDateRangePreset(p);
      setStartDate(r.start);
      setEndDate(r.end);
    }
  };

  const inRange = (dateStr: string | undefined) => {
    if (!dateStr) return false;
    return dateStr >= startDate && dateStr <= endDate;
  };

  const reportDefinitions: Array<{
    key: ReportKey;
    labelEn: string;
    labelGu: string;
    restricted?: boolean;
  }> = [
    { key: 'sales', labelEn: '1. Sales Report', labelGu: '૧. વેચાણ અહેવાલ', restricted: !can('sales', 'view') },
    {
      key: 'purchases',
      labelEn: '2. Purchases Report',
      labelGu: '૨. ખરીદી અહેવાલ',
      restricted: !can('purchases', 'view') || hidePurchasePrices,
    },
    {
      key: 'profit',
      labelEn: '3. Estimated Profit Summary',
      labelGu: '૩. અંદાજિત નફાનો સારાંશ',
      restricted: hideProfitMetrics || hidePurchasePrices,
    },
    { key: 'inventory', labelEn: '4. Inventory Valuation', labelGu: '૪. ઇન્વેન્ટરી અને સ્ટોક મૂલ્ય' },
    { key: 'stock_movements', labelEn: '5. Stock Movement Ledger', labelGu: '૫. સ્ટોક હલચલ ખાતાવહી' },
    { key: 'low_stock', labelEn: '6. Low-Stock Alerts', labelGu: '૬. ઓછા સ્ટોકની ચેતવણી' },
    {
      key: 'customer_outstanding',
      labelEn: '7. Customer Outstanding',
      labelGu: '૭. ગ્રાહક બાકી લેણું',
      restricted: !can('sales', 'view') && !can('customer_payments', 'view'),
    },
    {
      key: 'vendor_outstanding',
      labelEn: '8. Vendor Outstanding',
      labelGu: '૮. વેપારી બાકી ચૂકવણું',
      restricted: !can('purchases', 'view') && !can('vendor_payments', 'view'),
    },
    {
      key: 'worker_wages',
      labelEn: '9. Worker Wages & Advances',
      labelGu: '૯. કારીગર મજૂરી અને ઉપાડ',
      restricted: !can('workers', 'view'),
    },
    {
      key: 'customer_ledger',
      labelEn: '10. Customer Ledger',
      labelGu: '૧૦. ગ્રાહક ખાતાવહી',
      restricted: !can('sales', 'view') && !can('customer_payments', 'view'),
    },
    {
      key: 'vendor_ledger',
      labelEn: '11. Vendor Ledger',
      labelGu: '૧૧. વેપારી ખાતાવહી',
      restricted: !can('purchases', 'view') && !can('vendor_payments', 'view'),
    },
    {
      key: 'cash_flow',
      labelEn: '12. Cash Flow Statement',
      labelGu: '૧૨. કેશ ફ્લો સ્ટેટમેન્ટ',
      restricted: hideProfitMetrics,
    },
    {
      key: 'payment_collection',
      labelEn: '13. Payment Collection',
      labelGu: '૧૩. ચુકવણી સંગ્રહ અહેવાલ',
      restricted: !can('customer_payments', 'view'),
    },
  ];

  const activeDef = reportDefinitions.find((r) => r.key === reportKey) || reportDefinitions[0];

  const reportData = useMemo<ReportTableData>(() => {
    const activeSales = sales.filter((s) => s.status === 'active' && inRange(s.saleDate));
    const activePurchases = purchases.filter((p) => p.status === 'active' && inRange(p.purchaseDate));
    const rangeCustPay = customerPayments.filter((p) => inRange(p.paymentDate));
    const rangeVendPay = vendorPayments.filter((p) => inRange(p.paymentDate));
    const rangeWrkEntries = workerEntries.filter((w) => w.status === 'active' && inRange(w.entryDate));
    const rangeWrkPay = workerPayments.filter((p) => inRange(p.paymentDate));
    const rangeMovements = inventoryMovements.filter((m) => inRange(m.movementDate));

    switch (reportKey) {
      case 'sales': {
        const totalSales = activeSales.reduce((a, b) => a + b.totalAmount, 0);
        const totalGst = activeSales.reduce((a, b) => a + b.gstAmount, 0);
        const totalRec = activeSales.reduce((a, b) => a + b.amountReceived, 0);
        const totalDue = activeSales.reduce((a, b) => a + b.remainingBalance, 0);
        return {
          title: 'Sales Report',
          headers: ['Date', 'Invoice #', 'Customer', 'Taxable', 'GST', 'Total', 'Received', 'Balance', 'Status'],
          rows: activeSales.map((s) => [
            s.saleDate,
            s.invoiceNumber,
            s.customerName,
            formatINR(s.subtotal - s.discount),
            formatINR(s.gstAmount),
            formatINR(s.totalAmount),
            formatINR(s.amountReceived),
            formatINR(s.remainingBalance),
            s.paymentStatus.toUpperCase(),
          ]),
          summaryChips: [
            { label: 'Invoices', value: String(activeSales.length), tone: 'slate' },
            { label: 'Total Sales', value: formatINR(totalSales), tone: 'blue' },
            { label: 'GST Collected', value: formatINR(totalGst), tone: 'slate' },
            { label: 'Received', value: formatINR(totalRec), tone: 'emerald' },
            { label: 'Outstanding', value: formatINR(totalDue), tone: 'amber' },
          ],
          footerSummary: `Total Invoices: ${activeSales.length} | Sales: ${formatINR(totalSales)} | Received: ${formatINR(totalRec)} | Balance: ${formatINR(totalDue)}`,
        };
      }

      case 'purchases': {
        const totalPur = activePurchases.reduce((a, b) => a + b.totalAmount, 0);
        const totalGst = activePurchases.reduce((a, b) => a + b.gstAmount, 0);
        const totalPaid = activePurchases.reduce((a, b) => a + b.amountPaid, 0);
        const totalBal = activePurchases.reduce((a, b) => a + b.remainingBalance, 0);
        return {
          title: 'Purchases Report',
          headers: ['Date', 'GRN #', 'Vendor Bill #', 'Vendor', 'Subtotal', 'GST ITC', 'Total', 'Paid', 'Balance'],
          rows: activePurchases.map((p) => [
            p.purchaseDate,
            p.grnNumber,
            p.billNumber || '-',
            p.vendorName,
            formatINR(p.subtotal + p.freight),
            formatINR(p.gstAmount),
            formatINR(p.totalAmount),
            formatINR(p.amountPaid),
            formatINR(p.remainingBalance),
          ]),
          summaryChips: [
            { label: 'GRNs', value: String(activePurchases.length), tone: 'slate' },
            { label: 'Total Purchases', value: formatINR(totalPur), tone: 'blue' },
            { label: 'GST Input (ITC)', value: formatINR(totalGst), tone: 'emerald' },
            { label: 'Paid', value: formatINR(totalPaid), tone: 'slate' },
            { label: 'Payable', value: formatINR(totalBal), tone: 'red' },
          ],
          footerSummary: `Total GRNs: ${activePurchases.length} | Purchases: ${formatINR(totalPur)} | GST ITC: ${formatINR(totalGst)} | Balance Payable: ${formatINR(totalBal)}`,
        };
      }

      case 'profit': {
        const revenueExGst = activeSales.reduce((a, b) => a + (b.subtotal - b.discount), 0);
        const totalInvoiceValue = activeSales.reduce((a, b) => a + b.totalAmount, 0);
        const cogs = activeSales.reduce((a, b) => a + Number(b.estimatedCost || 0), 0);
        const wagesEarned = rangeWrkEntries.reduce((a, b) => a + Number(b.grossAmount || 0), 0);
        const grossProfit = revenueExGst - cogs;
        const estNet = grossProfit - wagesEarned;
        const margin = revenueExGst > 0 ? (estNet / revenueExGst) * 100 : 0;

        // Per-invoice breakdown
        const rows = activeSales.map((s) => {
          const rev = s.subtotal - s.discount;
          const cost = Number(s.estimatedCost || 0);
          const gp = rev - cost;
          const pct = rev > 0 ? `${((gp / rev) * 100).toFixed(1)}%` : '0.0%';
          return [
            s.saleDate,
            s.invoiceNumber,
            s.customerName,
            formatINR(rev),
            formatINR(cost),
            formatINR(gp),
            pct,
          ];
        });

        return {
          title: 'Estimated Profit Summary',
          headers: ['Date', 'Invoice #', 'Customer', 'Net Revenue (Ex-GST)', 'Est. COGS', 'Gross Margin', 'Margin %'],
          rows,
          summaryChips: [
            { label: 'Net Revenue (Ex-GST)', value: formatINR(revenueExGst), tone: 'blue' },
            { label: 'Est. COGS', value: formatINR(cogs), tone: 'amber' },
            { label: 'Worker Wages', value: formatINR(wagesEarned), tone: 'red' },
            { label: 'Gross Profit', value: formatINR(grossProfit), tone: 'emerald' },
            {
              label: `Est. Operating Profit (${margin.toFixed(1)}%)`,
              value: formatINR(estNet),
              tone: estNet >= 0 ? 'emerald' : 'red',
            },
          ],
          footerSummary: `Revenue (Ex-GST): ${formatINR(revenueExGst)} (Incl. GST: ${formatINR(totalInvoiceValue)}) | Est. COGS: ${formatINR(cogs)} | Wages: ${formatINR(wagesEarned)} | Est. Profit: ${formatINR(estNet)}`,
          note: t('profitAssumptionNote'),
        };
      }

      case 'inventory': {
        const activeProducts = products.filter((p) => p.active);
        const totalCostVal = activeProducts.reduce((a, p) => a + p.currentStock * p.purchasePrice, 0);
        const totalSellVal = activeProducts.reduce((a, p) => a + p.currentStock * p.sellingPrice, 0);
        const lowCount = activeProducts.filter((p) => p.currentStock <= p.minStock).length;
        return {
          title: 'Inventory Valuation Report',
          headers: hidePurchasePrices
            ? ['SKU', 'Product', 'Category', 'Current Stock', 'Min Stock', 'Selling Rate', 'Retail Value', 'Status']
            : ['SKU', 'Product', 'Category', 'Current Stock', 'Min Stock', 'Purchase Rate', 'Stock Value (Cost)', 'Status'],
          rows: activeProducts.map((p) => {
            const isLow = p.currentStock <= p.minStock;
            if (hidePurchasePrices) {
              return [
                p.sku,
                p.name,
                p.category,
                `${formatNumber(p.currentStock)} ${p.baseUnit}`,
                `${formatNumber(p.minStock)} ${p.baseUnit}`,
                formatINR(p.sellingPrice),
                formatINR(p.currentStock * p.sellingPrice),
                isLow ? 'LOW STOCK' : 'HEALTHY',
              ];
            }
            return [
              p.sku,
              p.name,
              p.category,
              `${formatNumber(p.currentStock)} ${p.baseUnit}`,
              `${formatNumber(p.minStock)} ${p.baseUnit}`,
              formatINR(p.purchasePrice),
              formatINR(p.currentStock * p.purchasePrice),
              isLow ? 'LOW STOCK' : 'HEALTHY',
            ];
          }),
          summaryChips: [
            { label: 'Active SKUs', value: String(activeProducts.length), tone: 'slate' },
            { label: 'Low Stock SKUs', value: String(lowCount), tone: lowCount > 0 ? 'amber' : 'emerald' },
            ...(!hidePurchasePrices ? [{ label: 'Inventory Cost Value', value: formatINR(totalCostVal), tone: 'blue' as const }] : []),
            { label: 'Estimated Sales Value', value: formatINR(totalSellVal), tone: 'emerald' },
          ],
          footerSummary: `Active SKUs: ${activeProducts.length} | Low Stock: ${lowCount}${!hidePurchasePrices ? ` | Cost Value: ${formatINR(totalCostVal)}` : ''} | Retail Value: ${formatINR(totalSellVal)}`,
        };
      }

      case 'stock_movements': {
        const totalIn = rangeMovements.filter((m) => m.quantityDelta > 0).length;
        const totalOut = rangeMovements.filter((m) => m.quantityDelta < 0).length;
        return {
          title: 'Stock Movement Ledger',
          headers: ['Date', 'Product', 'Type', 'Ref #', 'Change (Base)', 'Entered Qty', 'Before', 'After', 'Reason'],
          rows: rangeMovements.map((m) => [
            m.movementDate,
            m.productName,
            m.movementType.toUpperCase(),
            m.referenceNumber || '-',
            `${m.quantityDelta > 0 ? '+' : ''}${formatNumber(m.quantityDelta, 3)} ${m.baseUnit}`,
            `${formatNumber(m.displayQty, 3)} ${m.displayUnit}`,
            `${formatNumber(m.stockBefore, 3)} ${m.baseUnit}`,
            `${formatNumber(m.stockAfter, 3)} ${m.baseUnit}`,
            m.reason || '-',
          ]),
          summaryChips: [
            { label: 'Total Movements', value: String(rangeMovements.length), tone: 'slate' },
            { label: 'Inward Entries', value: String(totalIn), tone: 'emerald' },
            { label: 'Outward Entries', value: String(totalOut), tone: 'amber' },
          ],
          footerSummary: `Movements in period: ${rangeMovements.length} (Inward: ${totalIn}, Outward: ${totalOut})`,
        };
      }

      case 'low_stock': {
        const low = products.filter((p) => p.active && p.currentStock <= p.minStock);
        return {
          title: 'Low-Stock Alerts Report',
          headers: ['SKU', 'Product', 'Category', 'Current Stock', 'Min Threshold', 'Deficit', 'Action Needed'],
          rows: low.map((p) => {
            const deficit = Math.max(0, p.minStock - p.currentStock);
            return [
              p.sku,
              p.name,
              p.category,
              `${formatNumber(p.currentStock)} ${p.baseUnit}`,
              `${formatNumber(p.minStock)} ${p.baseUnit}`,
              `${formatNumber(deficit)} ${p.baseUnit}`,
              p.currentStock <= 0 ? 'OUT OF STOCK - URGENT' : 'REORDER NOW',
            ];
          }),
          summaryChips: [
            { label: 'Low Stock Items', value: String(low.length), tone: low.length > 0 ? 'red' : 'emerald' },
            { label: 'Out of Stock', value: String(low.filter((p) => p.currentStock <= 0).length), tone: 'red' },
          ],
          footerSummary: `Total items at or below minimum threshold: ${low.length}`,
        };
      }

      case 'customer_outstanding': {
        const withDue = customers
          .map((c) => {
            const openInvoices = sales.filter((s) => s.status === 'active' && s.customerId === c.id && s.remainingBalance > 0);
            const maxOverdue = openInvoices.reduce((m, s) => Math.max(m, daysBetween(s.dueDate || s.saleDate)), 0);
            return { ...c, openCount: openInvoices.length, maxOverdue };
          })
          .filter((c) => c.currentOutstanding > 0)
          .sort((a, b) => b.currentOutstanding - a.currentOutstanding);

        const totalDue = withDue.reduce((a, c) => a + c.currentOutstanding, 0);
        return {
          title: 'Customer Outstanding & Overdue Report',
          headers: ['Customer', 'Phone', 'GSTIN', 'Open Invoices', 'Max Overdue Days', 'Credit Limit', 'Outstanding Balance'],
          rows: withDue.map((c) => [
            c.name,
            c.phone,
            c.gstin || '-',
            String(c.openCount),
            c.maxOverdue > 0 ? `${c.maxOverdue} days` : 'Current',
            c.creditLimit ? formatINR(c.creditLimit) : '-',
            formatINR(c.currentOutstanding),
          ]),
          summaryChips: [
            { label: 'Customers with Due', value: String(withDue.length), tone: 'slate' },
            { label: 'Total Receivable', value: formatINR(totalDue), tone: 'amber' },
            { label: 'Overdue Parties', value: String(withDue.filter((c) => c.maxOverdue > 0).length), tone: 'red' },
          ],
          footerSummary: `Total Customer Receivable across ${withDue.length} parties: ${formatINR(totalDue)}`,
        };
      }

      case 'vendor_outstanding': {
        const withDue = vendors
          .map((v) => {
            const openBills = purchases.filter((p) => p.status === 'active' && p.vendorId === v.id && p.remainingBalance > 0);
            return { ...v, openCount: openBills.length };
          })
          .filter((v) => v.currentOutstanding > 0)
          .sort((a, b) => b.currentOutstanding - a.currentOutstanding);

        const totalPayable = withDue.reduce((a, v) => a + v.currentOutstanding, 0);
        return {
          title: 'Vendor Outstanding Report',
          headers: ['Vendor', 'Phone', 'GSTIN', 'Open GRNs', 'Opening Bal', 'Outstanding Payable'],
          rows: withDue.map((v) => [
            v.name,
            v.phone,
            v.gstin || '-',
            String(v.openCount),
            formatINR(v.openingBalance),
            formatINR(v.currentOutstanding),
          ]),
          summaryChips: [
            { label: 'Vendors with Payable', value: String(withDue.length), tone: 'slate' },
            { label: 'Total Payable', value: formatINR(totalPayable), tone: 'red' },
          ],
          footerSummary: `Total Vendor Payable across ${withDue.length} suppliers: ${formatINR(totalPayable)}`,
        };
      }

      case 'worker_wages': {
        const totalEarned = rangeWrkEntries.reduce((a, w) => a + w.grossAmount, 0);
        const totalEntryAdv = rangeWrkEntries.reduce((a, w) => a + w.advancePaid, 0);
        const totalSlipPaid = rangeWrkPay.reduce((a, p) => a + p.amount, 0);
        const totalPendingAll = workers.reduce((a, w) => a + Number(w.pendingWages || 0), 0);

        const rows = workers.map((w) => {
          const wEntries = rangeWrkEntries.filter((e) => e.workerId === w.id);
          const wPays = rangeWrkPay.filter((p) => p.workerId === w.id);
          const earned = wEntries.reduce((a, e) => a + e.grossAmount, 0);
          const adv =
            wEntries.reduce((a, e) => a + e.advancePaid, 0) +
            wPays.filter((p) => p.paymentType === 'advance').reduce((a, p) => a + p.amount, 0);
          const paid =
            wEntries.reduce((a, e) => a + e.amountPaid, 0) +
            wPays.filter((p) => p.paymentType === 'wage_settlement').reduce((a, p) => a + p.amount, 0);
          return [
            w.code,
            w.name,
            w.wageType.toUpperCase(),
            String(wEntries.length),
            formatINR(earned),
            formatINR(adv),
            formatINR(paid),
            formatINR(w.pendingWages),
          ];
        });

        return {
          title: 'Worker Wages & Advances Report',
          headers: ['Code', 'Worker Name', 'Wage Type', 'Entries (Period)', 'Earned (Period)', 'Advances (Period)', 'Wages Paid (Period)', 'Current Pending Bal'],
          rows,
          summaryChips: [
            { label: 'Earned (Period)', value: formatINR(totalEarned), tone: 'blue' },
            { label: 'Entry Advances', value: formatINR(totalEntryAdv), tone: 'amber' },
            { label: 'Slips Issued', value: formatINR(totalSlipPaid), tone: 'emerald' },
            { label: 'Total Pending Liability', value: formatINR(totalPendingAll), tone: 'red' },
          ],
          footerSummary: `Period Earned: ${formatINR(totalEarned)} | Slips Paid: ${formatINR(totalSlipPaid)} | Live Pending Wages: ${formatINR(totalPendingAll)}`,
        };
      }

      case 'customer_ledger': {
        const cust = customers.find((c) => c.id === selectedCustomerId) || customers[0];
        if (!cust) {
          return {
            title: 'Customer Ledger',
            headers: ['Date', 'Type', 'Ref #', 'Particulars', 'Debit (Sale)', 'Credit (Receipt)', 'Running Balance'],
            rows: [],
            summaryChips: [],
            footerSummary: 'No customer selected.',
          };
        }
        const entries: Array<{ date: string; type: string; ref: string; desc: string; debit: number; credit: number }> = [];
        if (cust.openingBalance !== 0) {
          entries.push({
            date: '0000-00-00',
            type: 'OPENING',
            ref: '-',
            desc: 'Opening Balance',
            debit: cust.openingBalance > 0 ? cust.openingBalance : 0,
            credit: cust.openingBalance < 0 ? Math.abs(cust.openingBalance) : 0,
          });
        }
        sales
          .filter((s) => s.status === 'active' && s.customerId === cust.id && inRange(s.saleDate))
          .forEach((s) => {
            entries.push({
              date: s.saleDate,
              type: 'SALE',
              ref: s.invoiceNumber,
              desc: `${s.items.length} item(s) · ${s.paymentStatus}`,
              debit: s.totalAmount,
              credit: 0,
            });
            if (s.amountReceived > 0) {
              entries.push({
                date: s.saleDate,
                type: 'RECEIPT (AT BILLING)',
                ref: s.invoiceNumber,
                desc: `Immediate receipt via ${s.paymentMethod}`,
                debit: 0,
                credit: s.amountReceived,
              });
            }
          });
        customerPayments
          .filter((p) => p.customerId === cust.id && inRange(p.paymentDate))
          .forEach((p) => {
            entries.push({
              date: p.paymentDate,
              type: 'RECEIPT',
              ref: p.receiptNumber,
              desc: `${p.paymentMethod}${p.referenceNo ? ` · Ref: ${p.referenceNo}` : ''}`,
              debit: 0,
              credit: p.amount,
            });
          });

        entries.sort((a, b) => a.date.localeCompare(b.date));
        let running = 0;
        const rows = entries.map((e) => {
          running += e.debit - e.credit;
          return [
            e.date === '0000-00-00' ? 'Opening' : e.date,
            e.type,
            e.ref,
            e.desc,
            e.debit > 0 ? formatINR(e.debit) : '-',
            e.credit > 0 ? formatINR(e.credit) : '-',
            formatINR(running),
          ];
        });
        const totalDr = entries.reduce((a, e) => a + e.debit, 0);
        const totalCr = entries.reduce((a, e) => a + e.credit, 0);

        return {
          title: `Customer Ledger — ${cust.name}`,
          headers: ['Date', 'Type', 'Ref #', 'Particulars', 'Debit (₹)', 'Credit (₹)', 'Running Balance'],
          rows,
          summaryChips: [
            { label: 'Total Billed (Dr)', value: formatINR(totalDr), tone: 'blue' },
            { label: 'Total Received (Cr)', value: formatINR(totalCr), tone: 'emerald' },
            { label: 'Live Outstanding', value: formatINR(cust.currentOutstanding), tone: 'amber' },
          ],
          footerSummary: `${cust.name} | Total Dr: ${formatINR(totalDr)} | Total Cr: ${formatINR(totalCr)} | Live Outstanding: ${formatINR(cust.currentOutstanding)}`,
        };
      }

      case 'vendor_ledger': {
        const vend = vendors.find((v) => v.id === selectedVendorId) || vendors[0];
        if (!vend) {
          return {
            title: 'Vendor Ledger',
            headers: ['Date', 'Type', 'Ref #', 'Particulars', 'Credit (Purchase)', 'Debit (Payment)', 'Running Payable'],
            rows: [],
            summaryChips: [],
            footerSummary: 'No vendor selected.',
          };
        }
        const entries: Array<{ date: string; type: string; ref: string; desc: string; credit: number; debit: number }> = [];
        if (vend.openingBalance !== 0) {
          entries.push({
            date: '0000-00-00',
            type: 'OPENING',
            ref: '-',
            desc: 'Opening Balance Payable',
            credit: vend.openingBalance > 0 ? vend.openingBalance : 0,
            debit: vend.openingBalance < 0 ? Math.abs(vend.openingBalance) : 0,
          });
        }
        purchases
          .filter((p) => p.status === 'active' && p.vendorId === vend.id && inRange(p.purchaseDate))
          .forEach((p) => {
            entries.push({
              date: p.purchaseDate,
              type: 'PURCHASE',
              ref: p.grnNumber,
              desc: `Bill ${p.billNumber || '-'} · ${p.items.length} item(s)`,
              credit: p.totalAmount,
              debit: 0,
            });
            if (p.amountPaid > 0) {
              entries.push({
                date: p.purchaseDate,
                type: 'PAYMENT (AT GRN)',
                ref: p.grnNumber,
                desc: `Paid via ${p.paymentMethod}`,
                credit: 0,
                debit: p.amountPaid,
              });
            }
          });
        vendorPayments
          .filter((p) => p.vendorId === vend.id && inRange(p.paymentDate))
          .forEach((p) => {
            entries.push({
              date: p.paymentDate,
              type: 'VOUCHER',
              ref: p.voucherNumber,
              desc: `${p.paymentMethod}${p.referenceNo ? ` · Ref: ${p.referenceNo}` : ''}`,
              credit: 0,
              debit: p.amount,
            });
          });

        entries.sort((a, b) => a.date.localeCompare(b.date));
        let running = 0;
        const rows = entries.map((e) => {
          running += e.credit - e.debit;
          return [
            e.date === '0000-00-00' ? 'Opening' : e.date,
            e.type,
            e.ref,
            e.desc,
            e.credit > 0 ? formatINR(e.credit) : '-',
            e.debit > 0 ? formatINR(e.debit) : '-',
            formatINR(running),
          ];
        });
        const totalCr = entries.reduce((a, e) => a + e.credit, 0);
        const totalDr = entries.reduce((a, e) => a + e.debit, 0);

        return {
          title: `Vendor Ledger — ${vend.name}`,
          headers: ['Date', 'Type', 'Ref #', 'Particulars', 'Purchase (Cr)', 'Paid (Dr)', 'Running Payable'],
          rows,
          summaryChips: [
            { label: 'Total Purchases', value: formatINR(totalCr), tone: 'blue' },
            { label: 'Total Paid', value: formatINR(totalDr), tone: 'emerald' },
            { label: 'Live Payable', value: formatINR(vend.currentOutstanding), tone: 'red' },
          ],
          footerSummary: `${vend.name} | Purchases: ${formatINR(totalCr)} | Paid: ${formatINR(totalDr)} | Live Payable: ${formatINR(vend.currentOutstanding)}`,
        };
      }

      case 'cash_flow': {
        const events: Array<{ date: string; category: string; ref: string; party: string; method: string; inflow: number; outflow: number }> = [];
        activeSales
          .filter((s) => s.amountReceived > 0)
          .forEach((s) =>
            events.push({
              date: s.saleDate,
              category: 'Sale Immediate Receipt',
              ref: s.invoiceNumber,
              party: s.customerName,
              method: s.paymentMethod,
              inflow: s.amountReceived,
              outflow: 0,
            })
          );
        rangeCustPay.forEach((p) =>
          events.push({
            date: p.paymentDate,
            category: 'Customer Collection',
            ref: p.receiptNumber,
            party: p.customerName,
            method: p.paymentMethod,
            inflow: p.amount,
            outflow: 0,
          })
        );
        activePurchases
          .filter((p) => p.amountPaid > 0)
          .forEach((p) =>
            events.push({
              date: p.purchaseDate,
              category: 'Purchase Immediate Payment',
              ref: p.grnNumber,
              party: p.vendorName,
              method: p.paymentMethod,
              inflow: 0,
              outflow: p.amountPaid,
            })
          );
        rangeVendPay.forEach((p) =>
          events.push({
            date: p.paymentDate,
            category: 'Vendor Payout',
            ref: p.voucherNumber,
            party: p.vendorName,
            method: p.paymentMethod,
            inflow: 0,
            outflow: p.amount,
          })
        );
        rangeWrkEntries
          .filter((w) => w.advancePaid + w.amountPaid > 0)
          .forEach((w) =>
            events.push({
              date: w.entryDate,
              category: 'Worker Entry Cash Outflow',
              ref: w.workerCode,
              party: w.workerName,
              method: 'Cash',
              inflow: 0,
              outflow: w.advancePaid + w.amountPaid,
            })
          );
        rangeWrkPay.forEach((p) =>
          events.push({
            date: p.paymentDate,
            category: p.paymentType === 'advance' ? 'Worker Advance Slip' : 'Worker Wage Settlement',
            ref: p.slipNumber,
            party: p.workerName,
            method: p.paymentMethod,
            inflow: 0,
            outflow: p.amount,
          })
        );

        events.sort((a, b) => b.date.localeCompare(a.date));
        const totalIn = events.reduce((a, e) => a + e.inflow, 0);
        const totalOut = events.reduce((a, e) => a + e.outflow, 0);
        const net = totalIn - totalOut;

        return {
          title: 'Cash Flow Statement',
          headers: ['Date', 'Category', 'Ref #', 'Party', 'Method', 'Inflow (₹)', 'Outflow (₹)'],
          rows: events.map((e) => [
            e.date,
            e.category,
            e.ref,
            e.party,
            e.method,
            e.inflow > 0 ? formatINR(e.inflow) : '-',
            e.outflow > 0 ? formatINR(e.outflow) : '-',
          ]),
          summaryChips: [
            { label: 'Total Cash Inflow', value: formatINR(totalIn), tone: 'emerald' },
            { label: 'Total Cash Outflow', value: formatINR(totalOut), tone: 'red' },
            { label: 'Net Cash Flow', value: formatINR(net), tone: net >= 0 ? 'blue' : 'red' },
          ],
          footerSummary: `Inflows: ${formatINR(totalIn)} | Outflows: ${formatINR(totalOut)} | Net Cash Flow: ${formatINR(net)}`,
        };
      }

      case 'payment_collection': {
        const allReceipts: Array<{ date: string; ref: string; customer: string; source: string; method: string; amount: number }> = [];
        activeSales
          .filter((s) => s.amountReceived > 0)
          .forEach((s) =>
            allReceipts.push({
              date: s.saleDate,
              ref: s.invoiceNumber,
              customer: s.customerName,
              source: 'Direct at Billing',
              method: s.paymentMethod,
              amount: s.amountReceived,
            })
          );
        rangeCustPay.forEach((p) =>
          allReceipts.push({
            date: p.paymentDate,
            ref: p.receiptNumber,
            customer: p.customerName,
            source: p.allocations.length > 0 ? `Allocated (${p.allocations.length} inv)` : 'On-Account Receipt',
            method: p.paymentMethod,
            amount: p.amount,
          })
        );
        allReceipts.sort((a, b) => b.date.localeCompare(a.date));
        const totalCollected = allReceipts.reduce((a, r) => a + r.amount, 0);

        return {
          title: 'Payment Collection Report',
          headers: ['Date', 'Receipt / Inv #', 'Customer', 'Source', 'Payment Method', 'Amount Collected'],
          rows: allReceipts.map((r) => [r.date, r.ref, r.customer, r.source, r.method, formatINR(r.amount)]),
          summaryChips: [
            { label: 'Receipts Count', value: String(allReceipts.length), tone: 'slate' },
            { label: 'Total Collected', value: formatINR(totalCollected), tone: 'emerald' },
          ],
          footerSummary: `Total Payment Collections (${allReceipts.length} receipts): ${formatINR(totalCollected)}`,
        };
      }
    }
  }, [
    reportKey,
    sales,
    purchases,
    products,
    inventoryMovements,
    customers,
    vendors,
    workers,
    workerEntries,
    workerPayments,
    customerPayments,
    vendorPayments,
    startDate,
    endDate,
    selectedCustomerId,
    selectedVendorId,
    hidePurchasePrices,
    t,
  ]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return reportData.rows;
    return reportData.rows.filter((row) => row.some((cell) => String(cell).toLowerCase().includes(q)));
  }, [reportData.rows, search]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  if (!canViewReports) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-12 text-center">
        <Lock className="w-10 h-10 text-slate-400 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900 dark:text-white font-display">{t('accessDenied')}</h2>
        <p className="text-xs text-slate-500 mt-1">Your current role does not have permission to view Reports.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5 min-w-0">
      {/* Header */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white font-display flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#2563EB]" />
            {t('nav_reports')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Live Firestore analytics · {startDate} to {endDate}
          </p>
        </div>

        {/* Export Actions */}
        <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2">
          {canExport && !activeDef.restricted && (
            <>
              <button
                type="button"
                onClick={() => downloadCSV(`${reportKey}_${todayISO()}.csv`, reportData.headers, filteredRows)}
                className="min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg sm:rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>{t('exportCSV')}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadReportPDF(
                    reportData.title,
                    `${startDate} to ${endDate}`,
                    businessProfile.businessName,
                    reportData.headers,
                    filteredRows,
                    reportData.footerSummary
                  )
                }
                className="min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg sm:rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <FileText className="w-3.5 h-3.5 text-red-600" />
                <span>{t('exportPDF')}</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg sm:rounded bg-[#0F172A] hover:bg-slate-800 text-white"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t('print')}</span>
          </button>
        </div>
      </div>

      {/* Report Selector: Clean dropdown on mobile + grid on sm+ */}
      <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-3">
        <div className="sm:hidden">
          <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1.5">
            {t('nav_reports')}
          </label>
          <select
            value={reportKey}
            onChange={(e) => {
              setReportKey(e.target.value as ReportKey);
              setPage(1);
            }}
            className="w-full h-11 px-3 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            {reportDefinitions.map((def) => (
              <option key={def.key} value={def.key}>
                {lang === 'gu' ? def.labelGu : def.labelEn} {def.restricted ? '(Locked)' : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="hidden sm:grid sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-7 gap-2">
          {reportDefinitions.map((def) => {
            const active = reportKey === def.key;
            return (
              <button
                key={def.key}
                type="button"
                onClick={() => {
                  setReportKey(def.key);
                  setPage(1);
                }}
                className={`px-2.5 py-2 rounded text-left text-xs font-medium border transition-colors flex items-center justify-between gap-1 ${
                  active
                    ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-[#2563EB] dark:border-[#2563EB]'
                    : def.restricted
                    ? 'bg-slate-50 dark:bg-slate-800/40 text-slate-400 border-slate-200 dark:border-slate-800'
                    : 'bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                }`}
              >
                <span className="truncate">{lang === 'gu' ? def.labelGu : def.labelEn}</span>
                {def.restricted && <Lock className="w-3 h-3 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters Bar */}
      <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-3.5 sm:p-4 grid grid-cols-1 sm:flex sm:flex-wrap sm:items-end gap-3">
        <div className="w-full sm:w-auto">
          <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">{t('dateRange')}</label>
          <div className="grid grid-cols-5 sm:inline-flex rounded-lg sm:rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 gap-0.5">
            {(['today', 'yesterday', 'week', 'month', 'all'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => applyPreset(p)}
                className={`min-h-[38px] sm:min-h-0 px-1.5 sm:px-2.5 py-1.5 text-[11px] font-semibold rounded transition-colors truncate ${
                  preset === p ? 'bg-[#2563EB] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {p === 'today'
                  ? t('today')
                  : p === 'yesterday'
                  ? t('yesterday')
                  : p === 'week'
                  ? t('thisWeek')
                  : p === 'month'
                  ? t('thisMonth')
                  : 'All'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-end sm:gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">From</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setPreset('custom');
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="w-full h-11 sm:h-9 px-2.5 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">To</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setPreset('custom');
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="w-full h-11 sm:h-9 px-2.5 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        {reportKey === 'customer_ledger' && (
          <div className="w-full sm:w-auto sm:min-w-[220px]">
            <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">{t('customer')}</label>
            <select
              value={selectedCustomerId || customers[0]?.id || ''}
              onChange={(e) => {
                setSelectedCustomerId(e.target.value);
                setPage(1);
              }}
              className="w-full h-11 sm:h-9 px-2.5 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {reportKey === 'vendor_ledger' && (
          <div className="w-full sm:w-auto sm:min-w-[220px]">
            <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">{t('vendor')}</label>
            <select
              value={selectedVendorId || vendors[0]?.id || ''}
              onChange={(e) => {
                setSelectedVendorId(e.target.value);
                setPage(1);
              }}
              className="w-full h-11 sm:h-9 px-2.5 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="w-full sm:flex-1 sm:min-w-[200px]">
          <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">{t('search')}</label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 sm:top-2.5" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Filter rows..."
              className="w-full h-11 sm:h-9 pl-9 pr-3 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>
      </div>

      {/* Restricted Guard */}
      {activeDef.restricted ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-12 text-center">
          <Lock className="w-8 h-8 text-red-500 mx-auto mb-2.5" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white font-display">Restricted Financial Report</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Sensitive role policies (such as hidden purchase costs or profit visibility) prevent viewing{' '}
            <strong>{activeDef.labelEn}</strong>. Contact your Super Admin to adjust role permissions.
          </p>
        </div>
      ) : (
        <>
          {/* Summary KPI Strip */}
          {reportData.summaryChips.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {reportData.summaryChips.map((chip, idx) => (
                <div
                  key={idx}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5"
                >
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{chip.label}</div>
                  <div
                    className={`mt-1 text-base font-bold tabular-nums ${
                      chip.tone === 'emerald'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : chip.tone === 'red'
                        ? 'text-red-600 dark:text-red-400'
                        : chip.tone === 'amber'
                        ? 'text-amber-600 dark:text-amber-400'
                        : chip.tone === 'blue'
                        ? 'text-[#2563EB] dark:text-blue-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {chip.value}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Methodology Note (e.g. Estimated Profit COGS Assumption) */}
          {reportData.note && (
            <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 rounded-lg p-3.5 flex items-start gap-2.5 text-xs text-blue-900 dark:text-blue-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#2563EB]" />
              <span>{reportData.note}</span>
            </div>
          )}

          {/* Report Table Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white font-display">{reportData.title}</h2>
                <p className="text-[11px] text-slate-500">
                  {businessProfile.businessName} · {filteredRows.length} rows
                </p>
              </div>
              {canExport && (
                <button
                  onClick={() => downloadCSV(`${reportKey}_${todayISO()}.csv`, reportData.headers, filteredRows)}
                  className="no-print text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
              )}
            </div>

            {/* Mobile Key-Value Cards (No forced horizontal scroll) */}
            <div className="md:hidden print:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {pagedRows.length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-slate-500">{t('noRecords')}</div>
              ) : (
                pagedRows.map((row, rIdx) => (
                  <div key={rIdx} className="p-3.5 space-y-1.5 text-xs">
                    {row.map((cell, cIdx) => {
                      const header = reportData.headers[cIdx] || `Col ${cIdx + 1}`;
                      const sCell = String(cell);
                      const isMoney = sCell.includes('₹');
                      return (
                        <div key={cIdx} className="flex items-start justify-between gap-3">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                            {header}
                          </span>
                          <span
                            className={`text-right break-words min-w-0 ${
                              cIdx === 0 || isMoney
                                ? 'font-bold text-slate-900 dark:text-white tabular-nums'
                                : 'text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {sCell}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            <div className="hidden md:block print:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {reportData.headers.map((h, i) => (
                      <th key={i} className="px-3.5 py-2.5 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {pagedRows.length === 0 ? (
                    <tr>
                      <td colSpan={reportData.headers.length} className="px-4 py-10 text-center text-slate-500">
                        {t('noRecords')}
                      </td>
                    </tr>
                  ) : (
                    pagedRows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        {row.map((cell, cIdx) => {
                          const sCell = String(cell);
                          const isMoney = sCell.includes('₹');
                          return (
                            <td
                              key={cIdx}
                              className={`px-3.5 py-2.5 whitespace-nowrap ${
                                isMoney ? 'font-semibold tabular-nums' : 'text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              {sCell}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer Totals & Pagination */}
            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                {reportData.footerSummary}
              </div>
              {totalPages > 1 && (
                <div className="no-print flex items-center gap-1.5 shrink-0">
                  <button
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="min-h-[38px] sm:min-h-0 px-3 py-1 rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <span className="px-2 tabular-nums">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="min-h-[38px] sm:min-h-0 px-3 py-1 rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
