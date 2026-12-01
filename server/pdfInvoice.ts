import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface InvoicePdfPayload {
  business: {
    name: string;
    address?: string;
    phone?: string;
    email?: string;
    gstin?: string;
    terms?: string;
  };
  invoice: {
    invoiceNumber: string;
    saleDate: string;
    dueDate?: string;
    customerName: string;
    customerPhone?: string;
    customerEmail?: string;
    customerGstin?: string;
    vehicleNo?: string;
    subtotal: number;
    discount: number;
    gstAmount: number;
    totalAmount: number;
    amountReceived: number;
    remainingBalance: number;
    paymentStatus: string;
    paymentMethod: string;
    remarks?: string;
    items: Array<{
      productName: string;
      hsn?: string;
      quantity: number;
      unit: string;
      rate: number;
      gstRate?: number;
      lineTotal: number;
    }>;
  };
}

function fmtInr(n: number): string {
  return 'Rs. ' + Number(n || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function buildInvoicePdfBuffer(payload: InvoicePdfPayload): Buffer {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const { business, invoice } = payload;

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.setFont('helvetica', 'bold');
  doc.text(business.name || 'VyaparSetu Enterprise', 14, 14);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const bizLine = [business.address, business.phone, business.email].filter(Boolean).join('  |  ');
  if (bizLine) doc.text(bizLine.slice(0, 110), 14, 21);
  if (business.gstin) doc.text(`GSTIN: ${business.gstin}`, 14, 27);

  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('TAX INVOICE', 196, 15, { align: 'right' });
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`#${invoice.invoiceNumber}`, 196, 22, { align: 'right' });
  doc.text(`Status: ${String(invoice.paymentStatus || '').toUpperCase()}`, 196, 27, { align: 'right' });

  // Customer & Invoice Meta
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Bill To:', 14, 42);
  doc.setFont('helvetica', 'normal');
  doc.text(invoice.customerName || '-', 14, 48);
  let yCust = 53;
  if (invoice.customerPhone) {
    doc.text(`Phone: ${invoice.customerPhone}`, 14, yCust);
    yCust += 5;
  }
  if (invoice.customerEmail) {
    doc.text(`Email: ${invoice.customerEmail}`, 14, yCust);
    yCust += 5;
  }
  if (invoice.customerGstin) {
    doc.text(`GSTIN: ${invoice.customerGstin}`, 14, yCust);
  }

  doc.setFont('helvetica', 'bold');
  doc.text('Invoice Details:', 130, 42);
  doc.setFont('helvetica', 'normal');
  doc.text(`Date: ${invoice.saleDate}`, 130, 48);
  if (invoice.dueDate) doc.text(`Due Date: ${invoice.dueDate}`, 130, 53);
  doc.text(`Payment Method: ${invoice.paymentMethod || '-'}`, 130, 58);
  if (invoice.vehicleNo) doc.text(`Vehicle / LR: ${invoice.vehicleNo}`, 130, 63);

  // Line items table
  autoTable(doc, {
    startY: 70,
    head: [['#', 'Product / Description', 'HSN', 'Qty', 'Unit', 'Rate', 'GST %', 'Amount']],
    body: invoice.items.map((item, idx) => [
      String(idx + 1),
      item.productName,
      item.hsn || '-',
      String(item.quantity),
      item.unit,
      fmtInr(item.rate),
      `${item.gstRate ?? 0}%`,
      fmtInr(item.lineTotal),
    ]),
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      3: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 120;
  const summaryY = Math.min(finalY + 10, 235);

  doc.setFontSize(9.5);
  const rows: Array<[string, string, boolean?]> = [
    ['Taxable Subtotal:', fmtInr(invoice.subtotal)],
    ['Discount:', `- ${fmtInr(invoice.discount)}`],
    ['GST (CGST + SGST):', fmtInr(invoice.gstAmount)],
    ['Grand Total:', fmtInr(invoice.totalAmount), true],
    ['Amount Received:', fmtInr(invoice.amountReceived)],
    ['Balance Due:', fmtInr(invoice.remainingBalance), true],
  ];

  let currY = summaryY;
  for (const [label, val, bold] of rows) {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.text(label, 132, currY);
    doc.text(val, 196, currY, { align: 'right' });
    currY += 6;
  }

  if (invoice.remarks) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('Remarks:', 14, summaryY);
    doc.setFont('helvetica', 'normal');
    doc.text(String(invoice.remarks).slice(0, 180), 14, summaryY + 5, { maxWidth: 105 });
  }

  if (business.terms) {
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Terms & Conditions: ${business.terms}`, 14, 278, { maxWidth: 182 });
  }

  const arrayBuf = doc.output('arraybuffer');
  return Buffer.from(arrayBuf);
}
