# Firestore Schema & Data Architecture

**Firebase Project:** `mama-business-management`  
**Firestore Database ID:** `ai-studio-eeeaaffd-6993-4596-b792-42578e006db7`  
**Canonical Schema Blueprint:** `/firebase-blueprint.json`  
**Composite Indexes Definition:** `/firestore.indexes.json`

## Collections Overview

| Collection | Key Purpose | Mutability / Transactional Guarantee |
|---|---|---|
| `admins` | UID registry of Super Admins | Admin-managed; grants full privilege checks in `firestore.rules` |
| `users` | Staff profiles (`uid`, `roleId`, `active`, `language`) | Self-create only as `pending`/`active: false` (except bootstrap admin) |
| `roles` | Granular RBAC definitions (`modules`, `sensitiveRules`, `fieldOverrides`) | Admin-only write; read by active verified users |
| `business_settings` | Sections: `profile`, `invoice`, `notifications`, `fields`, `masters_config` | Admin-only write; read by active verified users |
| `invoice_counters` | Atomic sequential counters (`sales`, `purchases`, `customer_payments`, `vendor_payments`, `worker_payments`) | Updated inside `runTransaction` to prevent duplicate numbers |
| `vendors` | Supplier master with `openingBalance` and live `currentOutstanding` | Balance updated atomically on purchase / reversal / vendor payment |
| `customers` | Buyer master with `openingBalance`, `creditLimit`, live `currentOutstanding` | Balance updated atomically on sale / reversal / customer payment |
| `products` | SKU catalog with `baseUnit`, `purchasePrice`, `sellingPrice`, `minStock`, `currentStock` | `currentStock >= 0` enforced by transaction + `firestore.rules` |
| `workers` | Factory workforce master (`code`, `wageType`, `defaultRate`, `pendingWages`, `totalAdvances`) | Balances updated atomically on worker entry / reversal / payment |
| `purchases` | Inward GRN records with line items, GST, freight, payment status, `status` | Created & reversed atomically with stock & vendor balances |
| `sales` | Tax invoices with line items, `estimatedCost`, GST, discount, `emailStatus`, `status` | Created & reversed atomically with stock & customer balances |
| `customer_payments` | Customer receipts with `allocations[]` & `idempotencyKey` | Atomic transaction prevents overpayment & duplicate submissions |
| `vendor_payments` | Vendor vouchers with `allocations[]` & `idempotencyKey` | Atomic transaction prevents overpayment & duplicate submissions |
| `worker_entries` | Daily piece/daily/hourly logs (`grossAmount`, `advancePaid`, `amountPaid`, `remainingWages`) | Atomic transaction prevents advance double-counting |
| `worker_payments` | Instant Khoraki/Advance slips & wage settlements (`paymentType`, `idempotencyKey`) | Atomic transaction updates `pendingWages` and `totalAdvances` |
| `inventory_movements` | Immutable ledger of every stock delta (`opening`, `purchase`, `sale`, `*_reversal`, `adjustment`) | **Append-only** (update & delete denied in `firestore.rules`) |
| `stock_adjustments` | Authorized manual stock corrections with mandatory `reason` | **Append-only** with matching `inventory_movements` entry |
| `email_jobs` | Invoice PDF email dispatch logs (`sent`, `failed`, `not_configured`, `attempts`) | Tracks delivery history & supports manual retry |
| `audit_logs` | Immutable governance trail (`userId`, `action`, `module`, `recordId`, `summary`) | **Append-only** (update & delete denied in `firestore.rules`) |

## Unit Conversion & Stock Integrity

- Weight products (`Ton`, `KG`, `Gram`) normalize to canonical `baseUnit: "KG"` (`1 Ton = 1000 KG`, `1000 Gram = 1 KG`).
- Non-weight units (`Pieces`, `Boxes`, `Reels`, `Bags`, `Liters`) keep their exact unit as `baseUnit`.
- Attempting to combine incompatible units (e.g., `Pieces` into `KG`) throws an explicit validation error and aborts the transaction.
- Sales transactions check live stock inside `runTransaction` and reject any sale that would cause negative stock.
