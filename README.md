# VyaparSetu ERP — Full-Stack Business Management Software

VyaparSetu is a bilingual (**English + Gujarati**) full-stack business management ERP connected to Firebase project **`mama-business-management`**, implementing the uploaded VyaparSetu Stitch design system across desktop and mobile.

## Core Modules (Exact 5-Module Navigation)

1. **Dashboard** — Live Firestore KPIs (today's sales, purchases, customer & vendor outstanding, stock value, pending worker wages, payments received/made, estimated profit), Recharts trends, top-selling products, low-stock alerts, overdue customers with overdue days, recent activity, and 8 quick actions.
2. **Entries**
   - **Purchase Entry (GRN Inward)** — Multi-line items, searchable vendor/product dropdowns with inline `+` creation, weight unit conversion (`Ton`/`KG`/`Gram`), GST calculation, freight, payment status, bill attachment upload, safe metadata editing, and stock-reversing cancellations.
   - **Sales & Tax Invoice Billing** — Multi-line items, inline customer/product creation, live stock validation (blocks negative stock), discount, GST, print/PDF/share/email invoice modal, and automated PDF email dispatch when fully paid (if enabled + SMTP configured).
   - **Customer Payments** — Invoice-level FIFO or manual allocation, overpayment guard, idempotency key duplicate guard, and automatic invoice email trigger when a partial invoice becomes fully paid.
   - **Vendor Payments** — Supplier payment vouchers with purchase bill allocation, overpayment guard, and live vendor balance updates.
   - **Worker Attendance, Wages & Advances** — Piece-rate, daily, and hourly wage modes; instant Khoraki/Advance slip console (matching Stitch desktop & mobile screens); clean non-double-counted advance tracking; and wage settlements.
3. **Masters** — Customers, Vendors, Products (with Stock Movement Ledger & Authorized Stock Adjustments), Workers, and Configurable Masters (Units, Categories, Payment Methods, Machines).
4. **Reports** — 13 live reports (Sales, Purchases, Estimated Profit with explicit COGS methodology note, Inventory Valuation, Stock Movements, Low Stock, Customer Outstanding, Vendor Outstanding, Worker Wages, Customer Ledger, Vendor Ledger, Cash Flow, Payment Collection) with date presets, search, pagination, CSV export, PDF export, and Print.
5. **Settings & Administration** — Business Profile, Invoice Numbering & Automated 100% Paid PDF Email toggle + delivery log, User Management, 4-level Granular RBAC Permission Matrix + Sensitive Data Rules, Field Visibility & Mandates, Alerts/Theme/PWA Install + Optional Admin Sample Test Data Seeder, and Immutable Audit Logs.

## Technology Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Vite, Recharts, jsPDF + jspdf-autotable, Lucide Icons, `vite-plugin-pwa`.
- **Backend**: Node.js, Express.js, TypeScript (`server.ts`), Firebase Admin SDK (`verifyIdToken`), `express-rate-limit`, Nodemailer SMTP.
- **Database & Auth**: Cloud Firestore (`ai-studio-eeeaaffd-6993-4596-b792-42578e006db7` in `mama-business-management`), Firebase Auth (Google Sign-In + Email/Password + Email Verification + Password Recovery), Firebase Storage (purchase bill uploads).

## Documentation Index

- `SETUP.md` — Local development, Firebase configuration, and SMTP email setup.
- `FIRESTORE_SCHEMA.md` — Collections, fields, transactions, and composite indexes.
- `SECURITY.md` — RBAC enforcement, deployed Firestore rules, Storage rules, and API security.
- `DEPLOYMENT.md` — Firebase Hosting, Cloud Run / Express deployment, and Firebase CLI commands.
- `TESTING.md` — Verification results, automated checks, and manual QA checklist.
- `BUILD_STATUS.md` — Complete checklist of implemented screens, deployed resources, and remaining manual steps.
