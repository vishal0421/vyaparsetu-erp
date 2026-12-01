# Security Architecture — VyaparSetu ERP

## 1. Authentication & Account Lifecycle
- **Firebase Authentication** supports Google Sign-In and Email/Password sign-up/sign-in with password recovery.
- **Email Verification Gate**: Both `AppShell` and `firestore.rules` require `request.auth.token.email_verified == true`.
- **Approval Gate**: Newly registered accounts (except bootstrap admin `kanzariyavishal403@gmail.com`) are created with `roleId: "pending"` and `active: false`. They see a Pending Approval screen and cannot read or write any business data until a Super Admin activates them.

## 2. Deployed Firestore Security Rules (`/firestore.rules`)
- Validated with `@firebase/eslint-plugin-security-rules` (0 errors, 0 warnings) and **deployed** to `mama-business-management`.
- **Default Deny**: Catch-all `match /{document=**}` denies all unauthenticated or unmatched access.
- **Module-Level RBAC Enforcement**: Rules read the caller's `/users/{uid}` and `/roles/{roleId}` documents to verify both `allow list` and `allow get`/`write` permissions (e.g., a `sales_rep` cannot query `purchases` or `vendor_payments` even if calling Firestore directly).
- **Schema & Type Validation**: Every collection enforces `hasOnly(...)` field whitelists, string length limits, valid enums, and non-negative numeric invariants (including `currentStock >= 0`).
- **Immutability**: `audit_logs`, `inventory_movements`, `stock_adjustments`, `customer_payments`, `vendor_payments`, and `worker_payments` deny client updates and deletions to preserve financial integrity.
- **Self-Escalation Protection**: Users cannot change their own `roleId`, `active` flag, or write to `/admins/{uid}`.

## 3. Express Backend Security (`/server.ts`)
- **Zero Secrets in Frontend**: SMTP credentials (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`) remain strictly server-side in `process.env`. No Firebase Admin private key is ever placed in client code.
- **Firebase ID Token Verification**: Protected endpoints (`/api/auth/verify`, `/api/invoices/pdf`, `/api/invoices/send-email`) require `Authorization: Bearer <Firebase ID Token>` verified via Firebase Admin SDK `verifyIdToken()`.
- **Rate Limiting**: `express-rate-limit` limits `/api/` requests (120 req/min general; 20 req/min on email dispatch).
- **Input Validation**: Express routes validate recipient email format, invoice fields, and payload size (`1mb` JSON limit).

## 4. Storage Security Rules (`/storage.rules`)
- Purchase bill uploads under `orgs/main/purchase_bills/{fileName}` require an authenticated verified user, size `<= 5 MB`, and MIME type in `application/pdf`, `image/jpeg`, `image/png`, or `image/webp`.
- All other Storage paths are denied by default.

## 5. PWA Cache Safety
- `vite-plugin-pwa` caches only static UI shell assets (`js`, `css`, `html`, `svg`, `png`, fonts).
- `/api/*` endpoints use `NetworkOnly` strategy so financial documents and authenticated responses are never cached in public service worker storage.
