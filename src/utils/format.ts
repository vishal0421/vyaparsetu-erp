import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { BusinessProfileSettings, InvoiceSettings, Sale } from '../types';

export function formatINR(amount: number | undefined | null): string {
  const num = Number(amount || 0);
  const abs = Math.abs(num);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${num < 0 ? '-' : ''}₹${formatted}`;
}

export function formatNumber(n: number | undefined | null, decimals = 2): string {
  return Number(n || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(dateStr: string, days: number): string {
  const dt = new Date(`${dateStr}T00:00:00`);
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysBetween(olderDateStr: string, newerDateStr = todayISO()): number {
  if (!olderDateStr) return 0;
  const a = new Date(`${olderDateStr}T00:00:00`).getTime();
  const b = new Date(`${newerDateStr}T00:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.max(0, Math.floor((b - a) / (1000 * 60 * 60 * 24)));
}

export function getDateRangePreset(preset: 'today' | 'yesterday' | 'week' | 'month' | 'all'): { start: string; end: string } {
  const end = todayISO();
  const now = new Date(`${end}T00:00:00`);
  if (preset === 'today') return { start: end, end };
  if (preset === 'yesterday') {
    const y = addDaysISO(end, -1);
    return { start: y, end: y };
  }
  if (preset === 'week') {
    return { start: addDaysISO(end, -6), end };
  }
  if (preset === 'month') {
    const start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    return { start, end };
  }
  return { start: '2000-01-01', end: '2099-12-31' };
}

// =========================================================================
// Unit Normalization (Weight family: Ton <-> KG <-> Gram)
// Never combines incompatible units!
// =========================================================================
const WEIGHT_FACTORS_TO_KG: Record<string, number> = {
  ton: 1000,
  mt: 1000,
  kg: 1,
  gram: 0.001,
  g: 0.001,
  gm: 0.001,
};

export function normalizeUnitKey(unit: string): string {
  return String(unit || '').trim().toLowerCase();
}

export function areUnitsCompatible(unitA: string, unitB: string): boolean {
  const a = normalizeUnitKey(unitA);
  const b = normalizeUnitKey(unitB);
  if (a === b) return true;
  return a in WEIGHT_FACTORS_TO_KG && b in WEIGHT_FACTORS_TO_KG;
}

export function convertQuantityToBaseUnit(qty: number, fromUnit: string, baseUnit: string): number {
  const a = normalizeUnitKey(fromUnit);
  const b = normalizeUnitKey(baseUnit);
  if (a === b) return Number(qty);
  if (a in WEIGHT_FACTORS_TO_KG && b in WEIGHT_FACTORS_TO_KG) {
    const qtyInKg = Number(qty) * WEIGHT_FACTORS_TO_KG[a];
    return Number((qtyInKg / WEIGHT_FACTORS_TO_KG[b]).toFixed(6));
  }
  throw new Error(`Incompatible units: cannot convert ${fromUnit} to ${baseUnit}.`);
}

export function getCompatibleUnits(baseUnit: string, allUnits: string[]): string[] {
  const b = normalizeUnitKey(baseUnit);
  if (b in WEIGHT_FACTORS_TO_KG) {
    const weightOptions = allUnits.filter((u) => normalizeUnitKey(u) in WEIGHT_FACTORS_TO_KG);
    return weightOptions.length > 0 ? weightOptions : ['Ton', 'KG', 'Gram'];
  }
  return [baseUnit];
}

// =========================================================================
// CSV Export
// =========================================================================
export function downloadCSV(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// =========================================================================
// Client-side PDF Report & Invoice Generators
// =========================================================================
export function downloadReportPDF(
  title: string,
  subtitle: string,
  businessName: string,
  headers: string[],
  rows: Array<Array<string | number>>,
  totalsSummary?: string
) {
  const doc = new jsPDF({ orientation: headers.length > 6 ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(businessName || 'VyaparSetu ERP', 14, 11);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`${title}  |  ${subtitle}`, 14, 18);

  autoTable(doc, {
    startY: 30,
    head: [headers],
    body: rows.map((r) => r.map((c) => String(c ?? ''))),
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { fontSize: 8, textColor: [15, 23, 42] },
  });

  if (totalsSummary) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 80;
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text(totalsSummary, 14, Math.min(finalY + 10, doc.internal.pageSize.getHeight() - 12));
  }

  const safeTitle = title.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  doc.save(`${safeTitle}_${todayISO()}.pdf`);
}

export function downloadInvoicePDFClient(
  sale: Sale,
  profile: BusinessProfileSettings,
  invoiceSettings: InvoiceSettings
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const fmtRs = (n: number) => `Rs. ${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.setFont('helvetica', 'bold');
  doc.text(profile.businessName || 'VyaparSetu Enterprise', 14, 14);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text([profile.address, profile.phone, profile.email].filter(Boolean).join(' | ').slice(0, 108), 14, 21);
  if (profile.gstin) doc.text(`GSTIN: ${profile.gstin}`, 14, 28);

  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('TAX INVOICE', 196, 14, { align: 'right' });
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`#${sale.invoiceNumber}`, 196, 21, { align: 'right' });
  doc.text(`Status: ${sale.paymentStatus.toUpperCase()}`, 196, 28, { align: 'right' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Bill To:', 14, 44);
  doc.setFont('helvetica', 'normal');
  doc.text(sale.customerName, 14, 50);
  let y = 55;
  if (sale.customerPhone) { doc.text(`Phone: ${sale.customerPhone}`, 14, y); y += 5; }
  if (sale.customerEmail) { doc.text(`Email: ${sale.customerEmail}`, 14, y); y += 5; }
  if (sale.customerGstin) { doc.text(`GSTIN: ${sale.customerGstin}`, 14, y); }

  doc.setFont('helvetica', 'bold');
  doc.text('Invoice Details:', 130, 44);
  doc.setFont('helvetica', 'normal');
  doc.text(`Invoice Date: ${sale.saleDate}`, 130, 50);
  if (sale.dueDate) doc.text(`Due Date: ${sale.dueDate}`, 130, 55);
  doc.text(`Method: ${sale.paymentMethod}`, 130, 60);
  if (sale.vehicleNo) doc.text(`Vehicle No: ${sale.vehicleNo}`, 130, 65);

  autoTable(doc, {
    startY: 73,
    head: [['#', 'Product', 'HSN', 'Qty', 'Unit', 'Rate', 'GST%', 'Total']],
    body: sale.items.map((item, idx) => [
      String(idx + 1),
      item.productName,
      item.hsn || '-',
      String(item.quantity),
      item.unit,
      fmtRs(item.rate),
      `${item.gstRate}%`,
      fmtRs(item.lineTotal),
    ]),
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      3: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 125;
  let sy = Math.min(finalY + 10, 232);
  const summaryRows: Array<[string, string, boolean?]> = [
    ['Taxable Subtotal:', fmtRs(sale.subtotal)],
    ['Discount:', `- ${fmtRs(sale.discount)}`],
    ['GST Total (CGST + SGST):', fmtRs(sale.gstAmount)],
    ['Grand Total:', fmtRs(sale.totalAmount), true],
    ['Amount Received:', fmtRs(sale.amountReceived)],
    ['Remaining Balance:', fmtRs(sale.remainingBalance), true],
  ];

  for (const [label, value, bold] of summaryRows) {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 10 : 9.5);
    doc.text(label, 128, sy);
    doc.text(value, 196, sy, { align: 'right' });
    sy += 6;
  }

  if (sale.remarks) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('Remarks:', 14, Math.min(finalY + 10, 232));
    doc.setFont('helvetica', 'normal');
    doc.text(sale.remarks, 14, Math.min(finalY + 15, 237), { maxWidth: 105 });
  }

  if (invoiceSettings.termsAndConditions) {
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Terms: ${invoiceSettings.termsAndConditions}`, 14, 280, { maxWidth: 182 });
  }

  doc.save(`Invoice_${sale.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
}
