import nodemailer from 'nodemailer';
import { buildInvoicePdfBuffer, type InvoicePdfPayload } from './pdfInvoice.ts';

export interface EmailDispatchResult {
  status: 'sent' | 'not_configured' | 'failed';
  messageId?: string;
  error?: string;
  missingEnvVars?: string[];
}

export function isSmtpConfigured(): { configured: boolean; missing: string[] } {
  const required = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'];
  const missing = required.filter((k) => {
    const val = (process.env[k] || '').trim();
    return !val || val.startsWith('MY_') || val.includes('example.com');
  });
  return { configured: missing.length === 0, missing };
}

export async function sendInvoiceEmail(
  recipientEmail: string,
  payload: InvoicePdfPayload
): Promise<EmailDispatchResult> {
  const smtpCheck = isSmtpConfigured();
  if (!smtpCheck.configured) {
    return {
      status: 'not_configured',
      missingEnvVars: smtpCheck.missing,
      error: `SMTP credentials are not configured on the server (${smtpCheck.missing.join(', ')}).`,
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    const pdfBuffer = buildInvoicePdfBuffer(payload);
    const amountFormatted = Number(payload.invoice.totalAmount || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: recipientEmail,
      subject: `Invoice #${payload.invoice.invoiceNumber} — Paid in Full | ${payload.business.name}`,
      text: [
        `Namaste ${payload.invoice.customerName},`,
        '',
        `Thank you for your payment of Rs. ${amountFormatted} towards Tax Invoice #${payload.invoice.invoiceNumber} from ${payload.business.name}.`,
        `Your paid invoice PDF is attached to this email.`,
        '',
        `Regards,`,
        payload.business.name,
      ].join('\n'),
      attachments: [
        {
          filename: `Invoice_${payload.invoice.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        },
      ],
    });

    return {
      status: 'sent',
      messageId: info.messageId,
    };
  } catch (err) {
    return {
      status: 'failed',
      error: err instanceof Error ? err.message : 'SMTP delivery failed',
    };
  }
}
