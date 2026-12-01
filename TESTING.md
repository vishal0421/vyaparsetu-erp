# Testing & Verification Report

## Automated Checks Performed (Verified)

- **TypeScript Type-Checking (`npm run lint` / `tsc --noEmit`)**: PASSED (exit code 0, zero errors).
- **Production Vite + PWA Build (`npm run build`)**: PASSED (compiled `dist/` bundle + service worker + manifest).
- **Firestore Security Rules Lint (`npx eslint firestore.rules`)**: PASSED (exit code 0, zero errors/warnings) and deployed to `mama-business-management`.
- **Live Express API Verification (`server.ts` on port `3000`)**:
  - `GET /api/health` returned HTTP `200` with `{"ok":true,"projectId":"mama-business-management",...}`.
  - Unauthenticated `POST /api/invoices/pdf` returned HTTP `401 Unauthorized` (auth guard verified).
  - `GET /` returned `<title>VyaparSetu — Business Management ERP</title>`.
- **Core Accounting & Unit Conversion Checks**: PASSED (`2.5 Ton -> 2500 KG`, `500 Gram -> 0.5 KG`, incompatible `Pieces -> KG` throws error, `formatINR(142500) === "₹1,42,500.00"`, `daysBetween` verified).
- **Dependency Audit (`bun audit`)**: Completed; 4 transitive advisories noted in `@grpc/grpc-js` (via `firebase`/`firebase-admin`), `glob`, and `minimatch` (via `eslint`/`vite-plugin-pwa`).

## Firestore Rules Test Suite

A comprehensive emulator test suite is provided in `/firestore.rules.test.ts` covering:
- Unauthenticated read/write denial
- Pending/unverified user denial
- Role-based isolation (`sales_rep` denied `purchases` read/write)
- Non-negative product stock constraint
- Append-only immutability on `audit_logs` and `inventory_movements`
- Privilege escalation denial on `users/{uid}` and `admins/{uid}`

To run against the local Firebase Emulator Suite:
```bash
firebase emulators:exec "npx tsx firestore.rules.test.ts"
```

## Manual QA Checklist (User Acceptance)

1. **Auth & Bootstrap**: Sign in with `kanzariyavishal403@gmail.com` via Google or verified Email/Password -> confirm Dashboard loads and Settings shows Super Admin role.
2. **Masters**: Create Vendor, Customer, Product (`KG` or `Pieces`), Worker -> verify real-time appearance across dropdowns.
3. **Purchase Flow**: Enter a multi-item purchase using `Ton` on a `KG` product -> verify stock increases by `qty × 1000 KG`, `inventory_movements` records the delta, and vendor outstanding updates.
4. **Sales & Stock Guard**: Attempt to sell more than available stock -> confirm error blocks negative stock. Create valid sale -> verify stock deducts, invoice modal opens, PDF downloads, and customer outstanding updates.
5. **Payments & Overpayment Guard**: Collect partial/full customer payment -> confirm overpayment is rejected, invoice status transitions to `PAID`, and customer balance decreases accurately.
6. **Worker Wages & Khoraki**: Log piece-rate work with ₹200 advance -> verify net wages = gross - advance without double counting; issue standalone advance slip -> verify worker balance adjusts cleanly.
7. **Reports & Exports**: Switch through all 13 reports, change date presets, export CSV and PDF.
8. **RBAC & Bilingual**: Toggle `ENG` / `ગુજરાતી`, toggle Dark/Light mode, edit a non-admin role in Settings → Permissions Matrix and confirm changes persist to Firestore.
