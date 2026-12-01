import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import http from 'http';
import path from 'path';
import fs from 'fs';
import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  fetchVerifiedUserAuthorization,
  loadFirebaseConfig,
  verifyFirebaseIdToken,
  type VerifiedUserAuthorization,
} from './server/firebaseAdmin.ts';
import { buildInvoicePdfBuffer, type InvoicePdfPayload } from './server/pdfInvoice.ts';
import { isSmtpConfigured, sendInvoiceEmail } from './server/emailService.ts';

interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
  authz?: VerifiedUserAuthorization;
}

const PORT = Number(process.env.PORT || 3000);
const isProduction =
  process.env.NODE_ENV === 'production' ||
  process.argv.includes('--production') ||
  process.env.RENDER === 'true';

// Basic email validation
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Authorization Bearer token.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.length > 4096) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }
  try {
    const decoded = await verifyFirebaseIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Verified email address is required for API access.' });
      return;
    }
    req.user = decoded;
    req.authz = await fetchVerifiedUserAuthorization(token, decoded);
    next();
  } catch {
    res.status(401).json({ error: 'Authentication token verification failed.' });
  }
}

function requireActiveAccount(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.authz?.active || req.authz.roleId === 'pending') {
    res.status(403).json({ error: 'Account is pending administrator activation.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers (preserve iframe compatibility — never set X-Frame-Options)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please wait a minute and try again.' },
  });

  const emailLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Email rate limit exceeded. Please try again shortly.' },
  });

  app.use('/api', apiLimiter);

  // Public health check (no secrets or metadata exposed)
  app.get('/api/health', (_req, res) => {
    const cfg = loadFirebaseConfig();
    const smtp = isSmtpConfigured();
    res.json({
      ok: true,
      projectId: cfg.projectId || 'mama-business-management',
      emailConfigured: smtp.configured,
      missingEmailVars: smtp.missing,
    });
  });

  // Verify caller Firebase ID token server-side
  app.post('/api/auth/verify', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      verified: true,
      uid: req.user?.uid,
      email: req.user?.email,
      emailVerified: req.user?.email_verified,
      active: req.authz?.active ?? false,
      platformRole: req.authz?.platformRole ?? 'staff',
      businessId: req.authz?.businessId ?? '',
    });
  });

  // Server-side verified PDF invoice generation
  app.post('/api/invoices/pdf', requireAuth, requireActiveAccount, (req: AuthenticatedRequest, res) => {
    const body = req.body as Partial<InvoicePdfPayload>;
    if (!body?.invoice?.invoiceNumber || !Array.isArray(body?.invoice?.items) || body.invoice.items.length === 0) {
      res.status(400).json({ error: 'Valid invoice header and at least one line item are required.' });
      return;
    }
    try {
      const buffer = buildInvoicePdfBuffer(body as InvoicePdfPayload);
      const safeName = String(body.invoice.invoiceNumber).replace(/[^a-zA-Z0-9_-]/g, '_');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="Invoice_${safeName}.pdf"`);
      res.send(buffer);
    } catch {
      res.status(500).json({ error: 'Failed to generate invoice PDF.' });
    }
  });

  // Server-side automated or manual Invoice PDF email dispatch
  app.post('/api/invoices/send-email', requireAuth, requireActiveAccount, emailLimiter, async (req: AuthenticatedRequest, res) => {
    const body = req.body as Partial<InvoicePdfPayload> & { recipientEmail?: string; forceManual?: boolean };
    const recipient = String(body.recipientEmail || body.invoice?.customerEmail || '').trim();

    if (!EMAIL_REGEX.test(recipient)) {
      res.status(400).json({ status: 'failed', error: 'A valid customer email address is required.' });
      return;
    }
    if (!body.invoice?.invoiceNumber || !Array.isArray(body.invoice.items) || body.invoice.items.length === 0) {
      res.status(400).json({ status: 'failed', error: 'Invoice payload with line items is required.' });
      return;
    }
    if (!body.forceManual && body.invoice.paymentStatus !== 'paid') {
      res.status(400).json({
        status: 'failed',
        error: 'Automated email dispatch is only permitted when the invoice is fully paid.',
      });
      return;
    }

    const result = await sendInvoiceEmail(recipient, {
      business: body.business || { name: 'VyaparSetu Enterprise' },
      invoice: body.invoice,
    });

    if (result.status === 'sent') {
      res.json(result);
    } else if (result.status === 'not_configured') {
      res.status(200).json(result);
    } else {
      res.status(502).json(result);
    }
  });

  // Catch-all JSON 404 for unknown /api/* routes before SPA fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  const httpServer = http.createServer(app);
  const disableHmr = process.env.DISABLE_HMR === 'true';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !disableHmr,
        ws: disableHmr ? false : { server: httpServer },
      },
      plugins: disableHmr
        ? [
            {
              name: 'disable-hmr-client-ws',
              transform(code, id) {
                if (id.includes('vite/dist/client/client.mjs')) {
                  return code.replace(
                    /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
                    'const transport = normalizeModuleRunnerTransport({ connect() {}, disconnect() {}, send() {} });'
                  );
                }
              },
            },
          ]
        : [],
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest'
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`VyaparSetu server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
