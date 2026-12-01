# Setup Guide — VyaparSetu ERP (`mama-business-management`)

## 1. Firebase Project Connection (Already Provisioned)

The app is connected to Firebase project **`mama-business-management`** using `/firebase-applet-config.json` and Firestore database **`ai-studio-eeeaaffd-6993-4596-b792-42578e006db7`**.

### First-Time Admin Sign-In
- Primary bootstrap Super Admin email: **`kanzariyavishal403@gmail.com`**
- Sign in using **Google Sign-In** or **Email/Password** (with email verification).
- On first verified sign-in, `ensureSystemBootstrap()` automatically creates:
  - `/users/{uid}` and `/admins/{uid}`
  - Default 5 roles in `/roles` (`admin`, `accountant`, `sales_rep`, `supervisor`, `worker_clerk`)
  - Default business profile, invoice settings, notification thresholds, field rules, and masters lists in `/business_settings`.
- All other staff accounts register via Sign Up / Google Sign-In, verify their email, and remain in **Pending Approval** status until an Admin approves and assigns a role in **Settings & Admin → Users**.

## 2. Environment Variables (`.env`)

Copy `.env.example` to `.env` (or configure secrets in your hosting provider). Never commit `.env` or private keys.

| Variable | Required | Purpose |
|---|---|---|
| `PORT` | Optional (default `3000`) | Express + Vite server port |
| `SMTP_HOST` | For live email | SMTP host (e.g., `smtp.gmail.com` or AWS SES) |
| `SMTP_PORT` | For live email | `465` (SSL) or `587` (STARTTLS) |
| `SMTP_SECURE` | For live email | `true` for port 465, `false` for 587 |
| `SMTP_USER` | For live email | SMTP login username |
| `SMTP_PASS` | For live email | SMTP app password / API key |
| `SMTP_FROM` | Optional | Sender display address (defaults to `SMTP_USER`) |

> **Honest Email Behavior**: If SMTP variables are not configured, `/api/health` reports `emailConfigured: false`, and triggering an invoice email cleanly logs status `not_configured` in Firestore (`email_jobs`) without pretending the email was sent.

## 3. Running Locally

```bash
npm install
npm run dev
```

The Express backend (`server.ts`) mounts Vite middleware and serves both the React SPA and `/api/*` routes on `http://localhost:3000`.

## 4. Optional Firebase Console Steps

1. **Firebase Storage**: If you plan to upload purchase bill PDFs/images, verify Firebase Storage is enabled in Firebase Console → Storage for `mama-business-management` and deploy `storage.rules`:
   ```bash
   firebase deploy --only storage
   ```
2. **Composite Indexes**: Deploy `/firestore.indexes.json` via Firebase CLI if you add filtered server-side queries:
   ```bash
   firebase deploy --only firestore:indexes
   ```
3. **Optional Sample Data**: Production starts clean with zero demo records. Super Admins can optionally populate realistic test records once on an empty workspace from **Settings & Admin → Alerts, Theme & Data → Populate Sample Business Data**.
