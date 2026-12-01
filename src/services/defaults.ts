import type {
  BusinessProfileSettings,
  FieldConfigMap,
  InvoiceSettings,
  MastersConfigSettings,
  ModuleKey,
  ModulePermissions,
  NotificationSettings,
  RoleDoc,
} from '../types';

const FULL: ModulePermissions = { view: true, add: true, edit: true, delete: true, export: true, approve: true };
const NONE: ModulePermissions = { view: false, add: false, edit: false, delete: false, export: false, approve: false };

export const ALL_MODULE_KEYS: ModuleKey[] = [
  'dashboard',
  'sales',
  'customer_payments',
  'purchases',
  'vendor_payments',
  'workers',
  'masters',
  'reports',
  'settings',
];

export const DEFAULT_ROLES: RoleDoc[] = [
  {
    id: 'admin',
    orgId: 'main',
    name: 'Super Admin',
    nameGu: 'સુપર એડમિન',
    description: 'Full unrestricted access across all modules, financial reports, users, and governance policies.',
    isSystem: true,
    modules: {
      dashboard: { ...FULL },
      sales: { ...FULL },
      customer_payments: { ...FULL },
      purchases: { ...FULL },
      vendor_payments: { ...FULL },
      workers: { ...FULL },
      masters: { ...FULL },
      reports: { ...FULL },
      settings: { ...FULL },
    },
    sensitiveRules: {
      hidePurchasePrices: false,
      hideProfitMetrics: false,
      lockCreditLimitEdit: false,
      lockRateOverride: false,
    },
  },
  {
    id: 'accountant',
    orgId: 'main',
    name: 'Accountant',
    nameGu: 'એકાઉન્ટન્ટ',
    description: 'Full ledger, billing, purchases, payments, GST reports, and audit exports. No system governance edits.',
    isSystem: true,
    modules: {
      dashboard: { view: true, add: false, edit: false, delete: false, export: true, approve: false },
      sales: { view: true, add: true, edit: true, delete: false, export: true, approve: true },
      customer_payments: { view: true, add: true, edit: true, delete: false, export: true, approve: true },
      purchases: { view: true, add: true, edit: true, delete: false, export: true, approve: true },
      vendor_payments: { view: true, add: true, edit: true, delete: false, export: true, approve: true },
      workers: { view: true, add: true, edit: true, delete: false, export: true, approve: true },
      masters: { view: true, add: true, edit: true, delete: false, export: true, approve: false },
      reports: { view: true, add: false, edit: false, delete: false, export: true, approve: false },
      settings: { ...NONE },
    },
    sensitiveRules: {
      hidePurchasePrices: false,
      hideProfitMetrics: false,
      lockCreditLimitEdit: false,
      lockRateOverride: false,
    },
  },
  {
    id: 'sales_rep',
    orgId: 'main',
    name: 'Sales Executive',
    nameGu: 'સેલ્સ એક્ઝિક્યુટિવ',
    description: 'Branch sales operator. Purchase module, supplier cost prices, profit reports, and ledger deletions are locked.',
    isSystem: true,
    modules: {
      dashboard: { view: true, add: false, edit: false, delete: false, export: true, approve: false },
      sales: { view: true, add: true, edit: true, delete: false, export: true, approve: false },
      customer_payments: { view: true, add: true, edit: false, delete: false, export: true, approve: false },
      purchases: { ...NONE },
      vendor_payments: { ...NONE },
      workers: { view: true, add: true, edit: false, delete: false, export: true, approve: false },
      masters: { view: true, add: true, edit: true, delete: false, export: true, approve: false },
      reports: { view: true, add: false, edit: false, delete: false, export: true, approve: false },
      settings: { ...NONE },
    },
    sensitiveRules: {
      hidePurchasePrices: true,
      hideProfitMetrics: true,
      lockCreditLimitEdit: true,
      lockRateOverride: true,
    },
  },
  {
    id: 'supervisor',
    orgId: 'main',
    name: 'Factory Supervisor',
    nameGu: 'ફેક્ટરી સુપરવાઇઝર',
    description: 'Floor attendance, worker piece-rate & daily wage logging, inward GRN inspection, and stock viewing.',
    isSystem: true,
    modules: {
      dashboard: { view: true, add: false, edit: false, delete: false, export: false, approve: false },
      sales: { ...NONE },
      customer_payments: { ...NONE },
      purchases: { view: true, add: true, edit: false, delete: false, export: false, approve: false },
      vendor_payments: { ...NONE },
      workers: { view: true, add: true, edit: true, delete: false, export: true, approve: true },
      masters: { view: true, add: true, edit: false, delete: false, export: false, approve: false },
      reports: { view: true, add: false, edit: false, delete: false, export: false, approve: false },
      settings: { ...NONE },
    },
    sensitiveRules: {
      hidePurchasePrices: true,
      hideProfitMetrics: true,
      lockCreditLimitEdit: true,
      lockRateOverride: false,
    },
  },
  {
    id: 'worker_clerk',
    orgId: 'main',
    name: 'Worker Clerk',
    nameGu: 'કારીગર ક્લાર્ક',
    description: 'Daily worker floor entry and advance slip logging only.',
    isSystem: true,
    modules: {
      dashboard: { view: true, add: false, edit: false, delete: false, export: false, approve: false },
      sales: { ...NONE },
      customer_payments: { ...NONE },
      purchases: { ...NONE },
      vendor_payments: { ...NONE },
      workers: { view: true, add: true, edit: false, delete: false, export: false, approve: false },
      masters: { view: false, add: false, edit: false, delete: false, export: false, approve: false },
      reports: { ...NONE },
      settings: { ...NONE },
    },
    sensitiveRules: {
      hidePurchasePrices: true,
      hideProfitMetrics: true,
      lockCreditLimitEdit: true,
      lockRateOverride: true,
    },
  },
];

export const DEFAULT_BUSINESS_PROFILE: BusinessProfileSettings = {
  businessName: 'Patel Agro & Packaging LLP',
  businessNameGu: 'પટેલ એગ્રો & પેકેજિંગ LLP',
  gstin: '24AAACP1234F1Z9',
  address: 'Plot 42, Sanand GIDC Phase II, Ahmedabad, Gujarat 382110',
  phone: '+91 98250 12345',
  email: 'billing@patelagro.in',
  logoUrl: '',
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  fiscalYear: 'FY 2026-27',
};

export const DEFAULT_INVOICE_SETTINGS: InvoiceSettings = {
  invoicePrefix: 'INV-2026-',
  grnPrefix: 'GRN-2026-',
  receiptPrefix: 'RCP-2026-',
  voucherPrefix: 'VCH-2026-',
  defaultGstRate: 18,
  defaultPaymentTermsDays: 15,
  termsAndConditions: 'Goods once sold will not be taken back. Subject to Ahmedabad jurisdiction. Interest @18% p.a. applicable on overdue invoices.',
  autoEmailOnFullPayment: false,
  senderEmailLabel: 'billing@patelagro.in',
};

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  lowStockAlerts: true,
  overdueCustomerAlerts: true,
  overdueThresholdDays: 15,
  vendorDueAlerts: true,
  workerWagesDueAlerts: true,
  dailySummaryEnabled: false,
};

export const DEFAULT_FIELD_CONFIG: FieldConfigMap = {
  'sales.customerGstin': { visible: true, required: false, editable: true, defaultValue: '' },
  'sales.vehicleNo': { visible: true, required: false, editable: true, defaultValue: '' },
  'sales.paymentTermsDays': { visible: true, required: true, editable: true, defaultValue: '15' },
  'sales.discount': { visible: true, required: false, editable: true, defaultValue: '0' },
  'sales.remarks': { visible: true, required: false, editable: true, defaultValue: '' },
  'purchase.billNumber': { visible: true, required: true, editable: true, defaultValue: '' },
  'purchase.truckNo': { visible: true, required: false, editable: true, defaultValue: '' },
  'purchase.transporter': { visible: true, required: false, editable: true, defaultValue: '' },
  'purchase.freight': { visible: true, required: false, editable: true, defaultValue: '0' },
  'worker.machine': { visible: true, required: false, editable: true, defaultValue: 'Corrugation Line 01' },
  'worker.shift': { visible: true, required: false, editable: true, defaultValue: 'Shift A (Day)' },
};

export const DEFAULT_MASTERS_CONFIG: MastersConfigSettings = {
  units: ['KG', 'Gram', 'Ton', 'Pieces', 'Boxes', 'Reels', 'Bags', 'Liters'],
  categories: ['Raw Materials', 'Finished Packaging', 'Kraft Paper Reels', 'Polymers & Resins', 'Adhesives & Starch', 'General'],
  paymentMethods: ['Cash', 'UPI', 'Bank Transfer (NEFT/RTGS)', 'Cheque', 'Card'],
  wageMethods: [
    { id: 'piece', labelEn: 'Piece-Rate (Qty × Rate)', labelGu: 'પીસ-રેટ (જથ્થો × દર)' },
    { id: 'daily', labelEn: 'Daily Wages', labelGu: 'દૈનિક વેતન' },
    { id: 'hourly', labelEn: 'Hourly / Overtime', labelGu: 'કલાક / ઓવરટાઇમ' },
  ],
  machines: ['Corrugation Line 01', 'Corrugation Line 02', 'Slitter-Rewinder M01', 'Print Table 03', 'Dispatch Yard'],
};
