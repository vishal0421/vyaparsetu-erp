import type { Timestamp } from 'firebase/firestore';

export type Language = 'en' | 'gu';
export type ThemeMode = 'light' | 'dark';
export type PlatformRole = 'super_admin' | 'business_admin' | 'staff';

export type PrimaryNav = 'dashboard' | 'entries' | 'masters' | 'reports' | 'settings';
export type EntriesSubTab = 'purchase' | 'sales' | 'customer_payments' | 'vendor_payments' | 'workers';
export type MastersSubTab = 'customers' | 'vendors' | 'products' | 'workers' | 'config';

export type ModuleKey =
  | 'dashboard'
  | 'sales'
  | 'customer_payments'
  | 'purchases'
  | 'vendor_payments'
  | 'workers'
  | 'masters'
  | 'reports'
  | 'settings';

export type ActionKey = 'view' | 'add' | 'edit' | 'delete' | 'export' | 'approve';

export interface ModulePermissions {
  view: boolean;
  add: boolean;
  edit: boolean;
  delete: boolean;
  export: boolean;
  approve: boolean;
}

export interface SensitiveRules {
  hidePurchasePrices: boolean;
  hideProfitMetrics: boolean;
  lockCreditLimitEdit: boolean;
  lockRateOverride: boolean;
}

export interface FieldRule {
  visible: boolean;
  required: boolean;
  editable: boolean;
  defaultValue: string;
}

export type FieldConfigMap = Record<string, FieldRule>;

export interface RoleDoc {
  id: string;
  orgId: string;
  roleKey?: string;
  name: string;
  nameGu?: string;
  description?: string;
  isSystem?: boolean;
  modules: Record<ModuleKey, ModulePermissions>;
  sensitiveRules: SensitiveRules;
  fieldOverrides?: Record<string, FieldRule>;
  updatedAt?: Timestamp | unknown;
}

export interface UserProfile {
  uid: string;
  orgId: string;
  businessId?: string;
  platformRole?: PlatformRole;
  displayName: string;
  email: string;
  phone?: string;
  roleId: string;
  roleName?: string;
  active: boolean;
  language: Language;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface BusinessDoc {
  id: string;
  businessName: string;
  legalName?: string;
  businessNameGu?: string;
  hasGstin: boolean;
  gstin?: string;
  address?: string;
  phone?: string;
  email?: string;
  fiscalYear: string;
  currency: 'INR';
  timezone: string;
  logoUrl?: string;
  setupCompleted: boolean;
  status: 'active' | 'inactive';
  ownerUid?: string;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface UserInvite {
  id: string;
  email: string;
  displayName?: string;
  platformRole: 'business_admin' | 'staff';
  roleId: string;
  roleName?: string;
  businessId: string;
  status: 'pending' | 'claimed';
  invitedBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface BusinessProfileSettings {
  businessName: string;
  legalName?: string;
  businessNameGu: string;
  hasGstin?: boolean;
  gstin: string;
  address: string;
  phone: string;
  email: string;
  logoUrl: string;
  currency: 'INR';
  timezone: string;
  fiscalYear: string;
}

export interface InvoiceSettings {
  invoicePrefix: string;
  grnPrefix: string;
  receiptPrefix: string;
  voucherPrefix: string;
  defaultGstRate: number;
  defaultPaymentTermsDays: number;
  termsAndConditions: string;
  autoEmailOnFullPayment: boolean;
  senderEmailLabel: string;
}

export interface NotificationSettings {
  lowStockAlerts: boolean;
  overdueCustomerAlerts: boolean;
  overdueThresholdDays: number;
  vendorDueAlerts: boolean;
  workerWagesDueAlerts: boolean;
  dailySummaryEnabled: boolean;
}

export interface MastersConfigSettings {
  units: string[];
  categories: string[];
  paymentMethods: string[];
  wageMethods: Array<{ id: 'piece' | 'daily' | 'hourly'; labelEn: string; labelGu: string }>;
  machines: string[];
}

export interface Vendor {
  id: string;
  orgId: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  gstin?: string;
  openingBalance: number;
  currentOutstanding: number;
  notes?: string;
  active: boolean;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Customer {
  id: string;
  orgId: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  gstin?: string;
  openingBalance: number;
  currentOutstanding: number;
  creditLimit?: number;
  notes?: string;
  active: boolean;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Product {
  id: string;
  orgId: string;
  name: string;
  sku: string;
  hsn?: string;
  category: string;
  unit: string;
  baseUnit: string;
  purchasePrice: number;
  sellingPrice: number;
  gstRate?: number;
  openingStock: number;
  minStock: number;
  currentStock: number;
  active: boolean;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Worker {
  id: string;
  orgId: string;
  code: string;
  name: string;
  phone?: string;
  address?: string;
  joiningDate?: string;
  wageType: 'piece' | 'daily' | 'hourly';
  defaultRate: number;
  skillLevel?: string;
  pendingWages: number;
  totalAdvances: number;
  notes?: string;
  active: boolean;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface PurchaseLineItem {
  productId: string;
  productName: string;
  hsn?: string;
  batchNo?: string;
  quantity: number;
  unit: string;
  baseQuantity: number;
  baseUnit: string;
  rate: number;
  gstRate: number;
  lineTotal: number;
}

export interface Purchase {
  id: string;
  orgId: string;
  grnNumber: string;
  billNumber?: string;
  purchaseDate: string;
  vendorId: string;
  vendorName: string;
  truckNo?: string;
  lrNumber?: string;
  transporter?: string;
  subtotal: number;
  freight: number;
  gstAmount: number;
  totalAmount: number;
  amountPaid: number;
  remainingBalance: number;
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  paymentMethod: string;
  status: 'active' | 'reversed';
  attachmentUrl?: string;
  attachmentName?: string;
  remarks?: string;
  items: PurchaseLineItem[];
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface SaleLineItem {
  productId: string;
  productName: string;
  hsn?: string;
  quantity: number;
  unit: string;
  baseQuantity: number;
  baseUnit: string;
  rate: number;
  unitCost: number;
  gstRate: number;
  lineTotal: number;
}

export interface Sale {
  id: string;
  orgId: string;
  invoiceNumber: string;
  saleDate: string;
  dueDate?: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  customerGstin?: string;
  vehicleNo?: string;
  paymentTermsDays?: number;
  subtotal: number;
  discount: number;
  gstAmount: number;
  totalAmount: number;
  estimatedCost: number;
  amountReceived: number;
  remainingBalance: number;
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  paymentMethod: string;
  status: 'active' | 'reversed';
  emailStatus: 'none' | 'queued' | 'sent' | 'failed' | 'not_configured';
  remarks?: string;
  items: SaleLineItem[];
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface PaymentAllocation {
  docId: string;
  docNumber: string;
  allocatedAmount: number;
}

export interface CustomerPayment {
  id: string;
  orgId: string;
  receiptNumber: string;
  customerId: string;
  customerName: string;
  paymentDate: string;
  amount: number;
  paymentMethod: string;
  referenceNo?: string;
  remarks?: string;
  allocations: PaymentAllocation[];
  idempotencyKey: string;
  createdBy: string;
  createdAt?: Timestamp | unknown;
}

export interface VendorPayment {
  id: string;
  orgId: string;
  voucherNumber: string;
  vendorId: string;
  vendorName: string;
  paymentDate: string;
  amount: number;
  paymentMethod: string;
  referenceNo?: string;
  remarks?: string;
  allocations: PaymentAllocation[];
  idempotencyKey: string;
  createdBy: string;
  createdAt?: Timestamp | unknown;
}

export interface WorkerEntry {
  id: string;
  orgId: string;
  entryDate: string;
  shift?: string;
  workerId: string;
  workerName: string;
  workerCode: string;
  wageType: 'piece' | 'daily' | 'hourly';
  workDescription: string;
  machine?: string;
  quantity: number;
  unit: string;
  rate: number;
  grossAmount: number;
  advancePaid: number;
  amountPaid: number;
  remainingWages: number;
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  attendance: 'P' | 'A' | 'HD' | 'OT';
  status: 'active' | 'reversed';
  remarks?: string;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface WorkerPayment {
  id: string;
  orgId: string;
  slipNumber: string;
  workerId: string;
  workerName: string;
  paymentDate: string;
  amount: number;
  paymentType: 'wage_settlement' | 'advance';
  paymentMethod: string;
  purpose?: string;
  referenceNo?: string;
  remarks?: string;
  idempotencyKey: string;
  createdBy: string;
  createdAt?: Timestamp | unknown;
}

export interface InventoryMovement {
  id: string;
  orgId: string;
  productId: string;
  productName: string;
  movementType: 'opening' | 'purchase' | 'sale' | 'purchase_reversal' | 'sale_reversal' | 'adjustment';
  referenceId?: string;
  referenceNumber?: string;
  quantityDelta: number;
  baseUnit: string;
  displayQty: number;
  displayUnit: string;
  unitCost: number;
  stockBefore: number;
  stockAfter: number;
  reason?: string;
  movementDate: string;
  createdBy: string;
  createdAt?: Timestamp | unknown;
}

export interface EmailJob {
  id: string;
  orgId: string;
  saleId: string;
  invoiceNumber: string;
  recipientEmail: string;
  customerName: string;
  status: 'queued' | 'sent' | 'failed' | 'not_configured';
  attempts: number;
  lastError?: string;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface AuditLog {
  id: string;
  orgId: string;
  userId: string;
  userEmail: string;
  userName: string;
  action: string;
  module: string;
  recordId: string;
  summary: string;
  previousValue?: Record<string, unknown>;
  updatedValue?: Record<string, unknown>;
  createdAt?: Timestamp | unknown;
}
