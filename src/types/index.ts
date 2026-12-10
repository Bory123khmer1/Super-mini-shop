export type Locale = 'km' | 'en';
export type Currency = 'USD' | 'KHR';
export type UserRole = 'super_admin' | 'shop_owner';
export type WorkspaceView = 'hub' | 'onboarding' | 'owner' | 'storefront' | 'admin';

export type ShopTypeSlug =
  | 'coffee'
  | 'clothing'
  | 'shoes'
  | 'cosmetics'
  | 'grocery'
  | 'electronics'
  | 'jewelry'
  | 'pharmacy'
  | 'home_supplies';

export interface BilingualText {
  km: string;
  en: string;
}

export interface AttributeFieldSchema {
  key: string;
  label: BilingualText;
  type: 'text' | 'number' | 'select' | 'date' | 'boolean';
  required?: boolean;
  options?: string[];
  placeholder?: BilingualText;
}

export interface ShopTypeConfig {
  id: string;
  slug: ShopTypeSlug;
  name: BilingualText;
  description: BilingualText;
  attributeSchema: AttributeFieldSchema[];
  regulatoryNote?: BilingualText;
  active: boolean;
}

export interface Profile {
  id: string;
  telegramUserId: string;
  username: string;
  firstName: string;
  lastName?: string;
  phone?: string;
  role: UserRole;
  createdAt: string;
}

export type PaymentMethod = 'cod' | 'admin_link' | 'qr';

export interface Shop {
  id: string;
  ownerId: string;
  shopTypeSlug: ShopTypeSlug;
  slug: string;
  name: BilingualText;
  description: BilingualText;
  logoText: string;
  logoUrl?: string;
  bannerUrl?: string;
  defaultLanguage: Locale;
  currency: Currency;
  exchangeRate: number; // KHR per 1 USD
  status: 'active' | 'disabled' | 'suspended';
  disabledReason?: 'subscription_expired' | 'admin_suspended' | 'admin_disabled';
  phone: string;
  telegramHandle: string;
  address: string;
  paymentQrAccountName: string;
  paymentQrBankName: string;
  paymentQrPayload: string;
  paymentQrImageUrl?: string;
  adminOrderLink?: string;
  autoSendTelegramOrderSummary?: boolean;
  codEnabled: boolean;
  adminLinkEnabled?: boolean;
  qrEnabled: boolean;
  subscriptionId: string;
  createdAt: string;
}

export interface Category {
  id: string;
  shopId: string;
  name: BilingualText;
  sortOrder: number;
  active: boolean;
}

export interface ProductVariant {
  id: string;
  name: string;
  sku: string;
  price: number; // stored in shop primary currency (USD)
  stock: number;
  version: number;
}

export interface Product {
  id: string;
  shopId: string;
  categoryId: string;
  name: BilingualText;
  description: BilingualText;
  sku: string;
  mainImage: string;
  additionalImages: string[];
  regularPrice: number;
  salePrice?: number;
  stock: number;
  lowStockThreshold: number;
  status: 'active' | 'draft' | 'archived';
  featured: boolean;
  attributes: Record<string, string | number | boolean>;
  variants: ProductVariant[];
  version: number;
  isOfflineDraft?: boolean;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  shopId: string;
  productId: string;
  productName: string;
  variantId?: string;
  variantName?: string;
  movementType: 'initial' | 'adjustment_in' | 'adjustment_out' | 'order_deduction' | 'cancel_restore' | 'refund_restore';
  quantity: number;
  reference: string;
  createdBy: string;
  createdAt: string;
}

export interface Customer {
  id: string;
  shopId: string;
  name: string;
  phone: string;
  province: string;
  district: string;
  address: string;
  ordersCount: number;
  totalSpent: number;
  lastOrderAt: string;
}

export interface ShippingMethod {
  id: string;
  shopId: string;
  type: 'pickup' | 'local_delivery' | 'province_courier';
  name: BilingualText;
  baseFee: number;
  notes: string;
  active: boolean;
}

export interface DeliveryZone {
  id: string;
  shopId: string;
  province: string;
  district: string;
  fee: number;
  estimatedTime: string;
  active: boolean;
}

export interface Coupon {
  id: string;
  shopId: string;
  code: string;
  discountType: 'fixed' | 'percentage';
  discountValue: number;
  minOrderAmount: number;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  active: boolean;
}

export interface Banner {
  id: string;
  shopId: string;
  title: BilingualText;
  subtitle: BilingualText;
  imageUrl: string;
  ctaLabel: BilingualText;
  active: boolean;
  sortOrder: number;
}

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled'
  | 'Refunded';

export type PaymentStatus =
  | 'Unpaid'
  | 'Pending Verification'
  | 'Paid'
  | 'Rejected'
  | 'Refunded';

export interface OrderItem {
  id: string;
  productId: string;
  variantId?: string;
  productName: BilingualText;
  variantName?: string;
  sku: string;
  unitPrice: number;
  quantity: number;
  discount: number;
  total: number;
}

export interface OrderStatusHistory {
  id: string;
  fromStatus: OrderStatus | 'Created';
  toStatus: OrderStatus;
  changedBy: string;
  note: string;
  createdAt: string;
}

export interface Order {
  id: string;
  shopId: string;
  orderNumber: string;
  trackingToken: string;
  customerName: string;
  customerPhone: string;
  customerTelegram?: string;
  deliveryAddress: string;
  province: string;
  district: string;
  notes?: string;
  shippingMethodId: string;
  shippingMethodName: string;
  couponCode?: string;
  subtotal: number;
  shippingFee: number;
  discountAmount: number;
  total: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  receiptImageData?: string;
  receiptUploadedAt?: string;
  telegramDispatchAt?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  verificationNote?: string;
  idempotencyKey: string;
  items: OrderItem[];
  history: OrderStatusHistory[];
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionPlan {
  id: string;
  code: 'free' | 'pro' | 'business';
  name: BilingualText;
  priceMonthly: number;
  productLimit: number;
  offlineSyncEnabled: boolean;
  customBannersLimit: number;
  description: BilingualText;
  active: boolean;
}

export interface Subscription {
  id: string;
  shopId: string;
  planId: string;
  status: 'active' | 'pending_payment' | 'expired' | 'cancelled';
  isTrial?: boolean;
  startsAt: string;
  endsAt: string;
}

export interface PlatformPayment {
  id: string;
  shopId: string;
  shopName: string;
  subscriptionId: string;
  planId?: string;
  planName: string;
  amount: number;
  status: PaymentStatus;
  receiptPreview?: string;
  submittedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  note?: string;
  telegramNotified?: boolean;
}

export interface NotificationItem {
  id: string;
  shopId?: string;
  channel: 'in_app' | 'telegram';
  type:
    | 'new_order'
    | 'order_status'
    | 'receipt_uploaded'
    | 'payment_approved'
    | 'payment_rejected'
    | 'low_stock'
    | 'subscription_expiring'
    | 'system_announcement';
  title: BilingualText;
  message: BilingualText;
  read: boolean;
  eventKey: string;
  orderId?: string;
  actionUrl?: string;
  actionPayload?: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  shopId: string;
  shopName: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  reply?: string;
  createdAt: string;
}

export interface AdminLog {
  id: string;
  actorName: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  severity?: 'info' | 'warning' | 'critical';
  source?: 'server' | 'client';
  createdAt: string;
}

export interface AdminBootstrapStatus {
  mode: 'env_key' | 'claimed' | 'unclaimed';
  requiresInitialClaim: boolean;
  verified: boolean;
  expiresAt: string | null;
  claimedBy: string | null;
  claimedAt: string | null;
}

export interface CartItem {
  id: string; // productId + variantId
  shopId: string;
  productId: string;
  variantId?: string;
  productName: BilingualText;
  variantName?: string;
  sku: string;
  unitPrice: number;
  quantity: number;
  image: string;
  maxStock: number;
}

export type SyncStatus = 'synced' | 'pending' | 'syncing' | 'failed' | 'conflict';

export interface SyncOperation {
  id: string;
  idempotencyId: string;
  scopeKey: string; // userId:shopId
  entityType: 'product' | 'category' | 'banner' | 'image_upload';
  entityId: string;
  operation: 'upsert' | 'archive' | 'upload';
  payload: Record<string, unknown>;
  baseVersion: number;
  status: SyncStatus;
  retryCount: number;
  nextRetryAt: number;
  errorMessage?: string;
  conflictServerSnapshot?: Record<string, unknown>;
  createdAt: string;
}

export interface SystemSettings {
  botUsername: string;
  defaultExchangeRate: number;
  rateLimitPerMin: number;
  freeTrialDays?: number;
  platformQrBankName?: string;
  platformQrAccountName?: string;
  platformQrAccountNumber?: string;
  platformQrImageUrl?: string;
  superAdminTelegramChatId?: string;
  superAdminTelegramHandle?: string;
}

