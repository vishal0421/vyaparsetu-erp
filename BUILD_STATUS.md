# Build Status & Feature Checklist — VyaparSetu ERP

## 1. Stitch Design Preservation Checklist
- [x] Executive light canvas (`#F8FAFC`), crisp card borders, `#0F172A` primary dark navy, `#2563EB` electric action blue, tabular-nums currency alignment, and Gujarati-safe typography (`Noto Sans Gujarati` + `Plus Jakarta Sans` + `DM Sans` + `JetBrains Mono`).
- [x] **Exact 5 Primary Navigation Modules** on desktop sidebar and mobile bottom 5-tab bar (`Dashboard`, `Entries`, `Masters`, `Reports`, `Settings & Admin`).
- [x] **Purchase GRN Inward Screen** (`screen_287ee3a0.png` reference): vendor selector with inline `+ Add Vendor`, multi-line material table with HSN/batch/unit/GST, freight, payment status (`Full`/`Partial`/`Credit`), bill file upload, and live GST ITC summary.
- [x] **Worker Attendance & Wages Console** (`screen_62db76bb.png` desktop + `screen_d03b1909.png` mobile): floor KPI strip, fast multi-worker wage form (Piece-rate / Daily / Hourly), live daily wage sheet, and Instant Khoraki / Advance Slip drawer.
- [x] **Settings & Governance Hub** (`screen_13a7fb1d.png` reference): governance KPI header, role selector strip + `+ Create Role`, 4-level Granular Permission Matrix, Sensitive Data Rules, Field Visibility & Mandates, Automated 100% Paid Invoice PDF Dispatch toggle & message preview, and sticky dark Save/Reset bar.

## 2. Implemented Features & Modules
- [x] **Firebase Connection**: Connected to `mama-business-management` (Firestore DB `ai-studio-eeeaaffd-6993-4596-b792-42578e006db7`), verified Auth + Firestore connection check.
- [x] **Hardened Firestore Rules Deployed**: `firestore.rules` linted with zero errors and deployed via Firebase integration.
- [x] **Auth & Access Control**: Google Sign-In, Email/Password login/signup, password reset, email verification screen, pending-approval screen, access-denied guards, bootstrap admin (`kanzariyavishal403@gmail.com`).
- [x] **Dashboard**: Live Firestore KPIs, Recharts sales vs purchase chart, top-selling products, low-stock alerts, overdue customers with overdue days, recent transactions & worker logs, 8 quick actions.
- [x] **Purchase Entry & History**: Atomic stock increase, unit conversion (`Ton`/`KG`/`Gram`), vendor balance update, bill upload, safe metadata edit, atomic reversal.
- [x] **Sales & Tax Invoice Billing**: Atomic stock deduction with negative-stock prevention, invoice numbering, print/PDF/share/email modal, atomic reversal.
- [x] **Customer & Vendor Payments**: Invoice/bill allocation, overpayment prevention, idempotency keys, live outstanding updates.
- [x] **Worker Management**: Piece-rate, daily, hourly entries, instant advance/Khoraki slips, wage settlements, reversal support.
- [x] **Masters & Inventory**: Customers, Vendors, Products + Stock Movement Ledger + Authorized Stock Adjustments, Workers, Configurable Masters.
- [x] **All 13 Reports**: Sales, Purchases, Estimated Profit (with COGS assumption note), Inventory Valuation, Stock Movements, Low Stock, Customer Outstanding, Vendor Outstanding, Worker Wages, Customer Ledger, Vendor Ledger, Cash Flow, Payment Collection — with date presets, search, pagination, CSV, PDF, and Print.
- [x] **Express Backend (`server.ts`)**: Firebase ID token verification, rate limiting, `GET /api/health`, `POST /api/auth/verify`, `POST /api/invoices/pdf`, `POST /api/invoices/send-email`.
- [x] **Bilingual (`ENG` + `ગુજરાતી`) + Light/Dark Theme + PWA** (manifest, icons, service worker, offline banner, in-app install button).

## 3. Remaining Manual Setup Steps (Requires Owner Action)
1. **Live SMTP Invoice Emails**: Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` in server secrets/environment variables. Until set, email dispatch honestly reports `not_configured` and logs the job for retry.
2. **Firebase Storage Rules & Bucket**: Ensure Firebase Storage is enabled in Firebase Console for `mama-business-management`, then deploy `/storage.rules` (`firebase deploy --only storage`) if uploading purchase bill attachments.
3. **Composite Indexes (Optional)**: Run `firebase deploy --only firestore:indexes` if deploying custom compound queries.
4. **Production Hosting**: Deploy `server.ts` + `dist/` to Cloud Run or Firebase Hosting + Cloud Run per `DEPLOYMENT.md`.
