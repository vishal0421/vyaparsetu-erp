# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants

1. **Zero Self-Elevation**: No non-admin user may write to `/admins/{uid}`, alter their own `roleId` or `active` flag in `/users/{uid}`, or create a `/users/{uid}` document with `roleId == 'admin'` unless they are already the verified bootstrap Admin or registered in `/admins/{uid}`.
2. **Email Verification Gate**: All authenticated writes and privileged reads enforce `request.auth.token.email_verified == true`. Matching an email string alone without `email_verified == true` is denied.
3. **Immutable Audit Trail**: Documents in `/audit_logs/{logId}` are append-only (`create` allowed for verified active staff with `userId == request.auth.uid` and `createdAt == request.time`; `update` and `delete` are unconditionally denied for everyone, including non-admin staff).
4. **Immutable Stock Ledger**: `/inventory_movements/{movementId}` is append-only (`update` and `delete` denied).
5. **Terminal State Locking**: Once a `/sales/{saleId}`, `/purchases/{purchaseId}`, or `/worker_entries/{entryId}` document transitions to `status == 'reversed'`, non-admin users cannot mutate it further.
6. **Temporal Integrity**: `createdAt == request.time` on create and `updatedAt == request.time` on update for every transactional entity.
7. **Volumetric & Key Boundaries**: Every document creation enforces `keys().hasAll(...) && keys().hasOnly(...)`, string `.size()` caps, bounded arrays (`<= 50`), and path ID regex validation (`^[a-zA-Z0-9_\-]+$`).
8. **PII Isolation**: User profiles (`/users/{uid}`) are readable only by the owning user (`request.auth.uid == uid`) or Admin (`isAdmin()`).

## 2. The "Dirty Dozen" Attack Payloads

1. **Self-Admin Escalation**: Non-admin creates `/admins/{attackerUid}` -> `PERMISSION_DENIED`.
2. **Profile Role Spoofing**: Non-admin updates `/users/{uid}` changing `roleId` to `'admin'` -> `PERMISSION_DENIED`.
3. **Unverified Admin Email Spoof**: User with `email == 'kanzariyavishal403@gmail.com'` and `email_verified == false` attempts read/write -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Valid sale payload plus ghost field `isApprovedOverride: true` -> `PERMISSION_DENIED`.
5. **Oversized Document ID Poisoning**: Creating `/vendors/` with 300-char ID or special chars `../admin` -> `PERMISSION_DENIED`.
6. **Negative Stock Injection**: Updating `/products/{id}` with `currentStock: -50` -> `PERMISSION_DENIED`.
7. **Audit Log Tampering**: Updating or deleting an existing `/audit_logs/{id}` -> `PERMISSION_DENIED`.
8. **Inventory Movement Tampering**: Deleting an `/inventory_movements/{id}` record -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Creating a `/sales/{id}` with backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
10. **PII Cross-User Scrape**: Non-admin reading `/users/{otherUid}` -> `PERMISSION_DENIED`.
11. **Terminal State Mutation**: Non-admin editing a `/sales/{id}` whose `status == 'reversed'` -> `PERMISSION_DENIED`.
12. **Creator Identity Spoofing**: Creating a `/purchases/{id}` with `createdBy: 'other-user-uid'` -> `PERMISSION_DENIED`.
