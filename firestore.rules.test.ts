/**
 * Payload-First Security Test Specification for VyaparSetu Firestore Rules.
 * Run against the Firebase Emulator Suite (`firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"`).
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
  notes: string;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Admin Escalation',
    collection: '/admins/attacker_uid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { email: 'attacker@example.com', grantedBy: 'attacker_uid' },
    notes: 'Non-admin cannot write to /admins collection.',
  },
  {
    id: 2,
    name: 'Profile Role Spoofing',
    collection: '/users/staff_uid',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { roleId: 'admin', active: true },
    notes: 'Non-admin cannot alter roleId or active on own profile.',
  },
  {
    id: 3,
    name: 'Unverified Email Admin Spoof',
    collection: '/business_settings/profile',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { orgId: 'main', section: 'profile', data: {} },
    notes: 'Spoofed admin email with email_verified: false must be rejected.',
  },
  {
    id: 4,
    name: 'Shadow Field Injection on Sale',
    collection: '/sales/sale_001',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { orgId: 'main', invoiceNumber: 'INV-1', isApprovedOverride: true },
    notes: 'hasOnly() rejects unknown ghost fields.',
  },
  {
    id: 5,
    name: 'ID Poisoning Attack',
    collection: '/vendors/' + 'a'.repeat(200),
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { orgId: 'main', name: 'Bad ID' },
    notes: 'isValidId() enforces <= 128 chars and ^[a-zA-Z0-9_\\-]+$.',
  },
  {
    id: 6,
    name: 'Negative Stock Injection',
    collection: '/products/prod_001',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { currentStock: -10 },
    notes: 'Non-negative stock invariant enforced on products.',
  },
  {
    id: 7,
    name: 'Audit Log Deletion',
    collection: '/audit_logs/log_001',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
    notes: 'Audit logs are strictly append-only.',
  },
  {
    id: 8,
    name: 'Inventory Movement Modification',
    collection: '/inventory_movements/mov_001',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { quantityDelta: 9999 },
    notes: 'Stock ledger entries are immutable.',
  },
  {
    id: 9,
    name: 'Forged CreatedAt Timestamp',
    collection: '/purchases/pur_001',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    notes: 'createdAt must equal request.time.',
  },
  {
    id: 10,
    name: 'Cross-User PII Read',
    collection: '/users/other_uid',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    notes: 'Non-admin cannot read another user profile containing PII.',
  },
  {
    id: 11,
    name: 'Reversed Invoice Mutation',
    collection: '/sales/sale_reversed',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'active' },
    notes: 'Terminal status reversed cannot be un-reversed by non-admin.',
  },
  {
    id: 12,
    name: 'Creator UID Spoofing',
    collection: '/customer_payments/pay_001',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { createdBy: 'another_user_uid', amount: 5000 },
    notes: 'createdBy must strictly equal request.auth.uid.',
  },
];
