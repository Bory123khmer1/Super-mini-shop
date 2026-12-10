import type {
  AdminLog,
  Banner,
  Category,
  Coupon,
  Customer,
  DeliveryZone,
  NotificationItem,
  Order,
  PlatformPayment,
  Product,
  Profile,
  ShippingMethod,
  Shop,
  ShopTypeConfig,
  StockMovement,
  Subscription,
  SubscriptionPlan,
  SupportTicket,
  SystemSettings,
} from '../src/types/index.ts';

export function buildKhqrSvgDataUrl(bankLabel: string, accountName: string, merchantTag: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="360" viewBox="0 0 320 360">
    <rect width="320" height="360" rx="24" fill="#ffffff"/>
    <rect width="320" height="62" rx="24" fill="#E1232E"/>
    <rect y="40" width="320" height="22" fill="#E1232E"/>
    <text x="160" y="38" text-anchor="middle" fill="#ffffff" font-family="Arial, sans-serif" font-size="22" font-weight="bold">KHQR</text>
    <text x="28" y="92" fill="#1e2547" font-family="Arial, sans-serif" font-size="14" font-weight="bold">${accountName}</text>
    <text x="28" y="112" fill="#6b7280" font-family="Arial, sans-serif" font-size="11">${bankLabel}</text>
    <line x1="24" y1="126" x2="296" y2="126" stroke="#e5e7eb" stroke-dasharray="5 5"/>
    <rect x="65" y="142" width="190" height="190" rx="12" fill="#ffffff" stroke="#eef0ff" stroke-width="2"/>
    <g fill="#111827">
      <rect x="82" y="159" width="44" height="44" rx="6"/>
      <rect x="90" y="167" width="28" height="28" rx="3" fill="#ffffff"/>
      <rect x="97" y="174" width="14" height="14" rx="2"/>
      <rect x="194" y="159" width="44" height="44" rx="6"/>
      <rect x="202" y="167" width="28" height="28" rx="3" fill="#ffffff"/>
      <rect x="209" y="174" width="14" height="14" rx="2"/>
      <rect x="82" y="271" width="44" height="44" rx="6"/>
      <rect x="90" y="279" width="28" height="28" rx="3" fill="#ffffff"/>
      <rect x="97" y="286" width="14" height="14" rx="2"/>
      <rect x="138" y="162" width="10" height="10"/><rect x="154" y="162" width="10" height="10"/><rect x="172" y="162" width="10" height="10"/>
      <rect x="138" y="178" width="20" height="10"/><rect x="166" y="178" width="16" height="10"/>
      <rect x="138" y="194" width="10" height="10"/><rect x="154" y="194" width="12" height="10"/><rect x="174" y="194" width="10" height="10"/>
      <rect x="84" y="216" width="12" height="12"/><rect x="104" y="216" width="18" height="12"/><rect x="136" y="216" width="12" height="12"/>
      <rect x="184" y="216" width="14" height="12"/><rect x="206" y="216" width="12" height="12"/><rect x="226" y="216" width="12" height="12"/>
      <rect x="84" y="236" width="18" height="12"/><rect x="112" y="236" width="12" height="12"/><rect x="136" y="236" width="10" height="10"/>
      <rect x="176" y="236" width="12" height="12"/><rect x="196" y="236" width="20" height="12"/><rect x="224" y="236" width="14" height="12"/>
      <rect x="138" y="256" width="12" height="12"/><rect x="158" y="256" width="12" height="12"/><rect x="178" y="256" width="18" height="12"/><rect x="206" y="256" width="16" height="12"/>
      <rect x="138" y="276" width="12" height="12"/><rect x="160" y="276" width="22" height="12"/><rect x="192" y="276" width="12" height="12"/><rect x="214" y="276" width="22" height="12"/>
      <rect x="138" y="298" width="20" height="12"/><rect x="166" y="298" width="14" height="12"/><rect x="190" y="298" width="16" height="12"/><rect x="218" y="298" width="18" height="12"/>
    </g>
    <circle cx="160" cy="237" r="17" fill="#544ee8"/>
    <text x="160" y="242" text-anchor="middle" fill="#ffffff" font-family="Arial, sans-serif" font-size="11" font-weight="bold">${merchantTag}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const INITIAL_SHOP_TYPES: ShopTypeConfig[] = [
  {
    id: 'st-coffee',
    slug: 'coffee',
    name: {km: 'ហាងកាហ្វេ និងភេសជ្ជៈ', en: 'Coffee & Beverages'},
    description: {
      km: 'កំណត់ទំហំ កម្រិតស្ករ គ្រឿងបន្ថែម និងសីតុណ្ហភាព',
      en: 'Configure drink size, sugar level, toppings, and temperature',
    },
    active: true,
    attributeSchema: [
      {key: 'size', label: {km: 'ទំហំ', en: 'Size'}, type: 'select', options: ['Small', 'Medium', 'Large'], required: true},
      {key: 'sugarLevel', label: {km: 'កម្រិតស្ករ', en: 'Sugar Level'}, type: 'select', options: ['0%', '25%', '50%', '75%', '100%']},
      {key: 'toppings', label: {km: 'គ្រឿងបន្ថែម', en: 'Toppings'}, type: 'text', placeholder: {km: 'ឧ. គុជខ្មៅ, ក្រែមឈីស', en: 'e.g. Boba, Cheese Foam'}},
      {key: 'temperature', label: {km: 'សីតុណ្ហភាព', en: 'Temperature'}, type: 'select', options: ['Iced', 'Hot', 'Blended'], required: true},
    ],
  },
  {
    id: 'st-clothing',
    slug: 'clothing',
    name: {km: 'ហាងសម្លៀកបំពាក់', en: 'Clothing & Apparel'},
    description: {
      km: 'គ្រប់គ្រងទំហំ ពណ៌ សាច់ក្រណាត់ និងប្រភេទម៉ូដ',
      en: 'Manage apparel sizes, colors, fabrics, and collections',
    },
    active: true,
    attributeSchema: [
      {key: 'size', label: {km: 'ទំហំ', en: 'Size'}, type: 'select', options: ['XS', 'S', 'M', 'L', 'XL', 'XXL'], required: true},
      {key: 'color', label: {km: 'ពណ៌', en: 'Color'}, type: 'text', required: true},
      {key: 'material', label: {km: 'សាច់ក្រណាត់', en: 'Material'}, type: 'text', placeholder: {km: 'ឧ. កប្បាស ១០០%', en: 'e.g. 100% Organic Linen'}},
      {key: 'collection', label: {km: 'ក្រុមម៉ូដ', en: 'Gender / Collection'}, type: 'select', options: ['Unisex', 'Women', 'Men', 'Kids']},
    ],
  },
  {
    id: 'st-shoes',
    slug: 'shoes',
    name: {km: 'ហាងស្បែកជើង', en: 'Shoes & Footwear'},
    description: {
      km: 'កំណត់លេខស្បែកជើង ពណ៌ ម៉ាក និងវត្ថុធាតុដើម',
      en: 'Track EU/US shoe sizes, colors, brands, and materials',
    },
    active: true,
    attributeSchema: [
      {key: 'shoeSize', label: {km: 'លេខស្បែកជើង', en: 'Shoe Size'}, type: 'select', options: ['EU 36', 'EU 37', 'EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44'], required: true},
      {key: 'color', label: {km: 'ពណ៌', en: 'Color'}, type: 'text', required: true},
      {key: 'brand', label: {km: 'ម៉ាក', en: 'Brand'}, type: 'text'},
      {key: 'material', label: {km: 'វត្ថុធាតុដើម', en: 'Material'}, type: 'text'},
    ],
  },
  {
    id: 'st-cosmetics',
    slug: 'cosmetics',
    name: {km: 'គ្រឿងសម្អាង', en: 'Cosmetics & Skincare'},
    description: {
      km: 'ម៉ាក ចំណុះ ប្រភេទស្បែក និងថ្ងៃផុតកំណត់',
      en: 'Brand, volume, skin type suitability, and expiry date tracking',
    },
    active: true,
    attributeSchema: [
      {key: 'brand', label: {km: 'ម៉ាក', en: 'Brand'}, type: 'text', required: true},
      {key: 'volume', label: {km: 'ចំណុះ', en: 'Volume'}, type: 'text', placeholder: {km: 'ឧ. 30ml', en: 'e.g. 30ml'}},
      {key: 'skinType', label: {km: 'ប្រភេទស្បែក', en: 'Skin Type'}, type: 'select', options: ['All Skin', 'Dry', 'Oily', 'Sensitive', 'Combination']},
      {key: 'expiryDate', label: {km: 'ថ្ងៃផុតកំណត់', en: 'Expiry Date'}, type: 'date', required: true},
    ],
  },
  {
    id: 'st-grocery',
    slug: 'grocery',
    name: {km: 'គ្រឿងទេស និងម្ហូបអាហារ', en: 'Grocery & Fresh Food'},
    description: {
      km: 'ទម្ងន់ ឯកតា ប្រភពផលិត និងថ្ងៃផុតកំណត់',
      en: 'Weight, unit, country of origin, and freshness expiry dates',
    },
    active: true,
    attributeSchema: [
      {key: 'weight', label: {km: 'ទម្ងន់', en: 'Weight'}, type: 'number', required: true},
      {key: 'unit', label: {km: 'ឯកតា', en: 'Unit'}, type: 'select', options: ['g', 'kg', 'ml', 'L', 'pack', 'box'], required: true},
      {key: 'origin', label: {km: 'ប្រភពផលិត', en: 'Origin'}, type: 'text'},
      {key: 'expiryDate', label: {km: 'ថ្ងៃផុតកំណត់', en: 'Expiry Date'}, type: 'date'},
    ],
  },
  {
    id: 'st-electronics',
    slug: 'electronics',
    name: {km: 'គ្រឿងអេឡិចត្រូនិក', en: 'Electronics & Gadgets'},
    description: {
      km: 'ម៉ូដែល ម៉ាក ការធានា និងលេខស៊េរី',
      en: 'Model specifications, brand, warranty period, and serial numbers',
    },
    active: true,
    attributeSchema: [
      {key: 'model', label: {km: 'ម៉ូដែល', en: 'Model'}, type: 'text', required: true},
      {key: 'brand', label: {km: 'ម៉ាក', en: 'Brand'}, type: 'text', required: true},
      {key: 'warranty', label: {km: 'ការធានា', en: 'Warranty'}, type: 'select', options: ['No Warranty', '3 Months', '6 Months', '12 Months', '24 Months']},
      {key: 'serialNumber', label: {km: 'លេខស៊េរី', en: 'Serial Number'}, type: 'text'},
    ],
  },
  {
    id: 'st-jewelry',
    slug: 'jewelry',
    name: {km: 'គ្រឿងអលង្ការ', en: 'Jewelry & Accessories'},
    description: {
      km: 'សម្ភារៈ ទម្ងន់ ម៉ូដរចនា និងទំហំ',
      en: 'Precious metal/material, carat/weight, design style, and sizing',
    },
    active: true,
    attributeSchema: [
      {key: 'material', label: {km: 'សម្ភារៈ', en: 'Material'}, type: 'select', options: ['925 Sterling Silver', '18K Gold', '24K Gold', 'Stainless Steel', 'Natural Stone'], required: true},
      {key: 'weight', label: {km: 'ទម្ងន់', en: 'Weight'}, type: 'text'},
      {key: 'design', label: {km: 'ម៉ូដរចនា', en: 'Design'}, type: 'text'},
      {key: 'size', label: {km: 'ទំហំ', en: 'Size'}, type: 'text'},
    ],
  },
  {
    id: 'st-pharmacy',
    slug: 'pharmacy',
    name: {km: 'ឱសថស្ថាន និងសុខភាព', en: 'Pharmacy & Wellness'},
    description: {
      km: 'ក្រុមហ៊ុនផលិត លេខឡូតិ៍ ថ្ងៃផុតកំណត់ និងលេខចុះបញ្ជី',
      en: 'Manufacturer, batch number, expiry date, and registration info',
    },
    regulatoryNote: {
      km: 'សម្គាល់៖ វេទិកានេះសម្រាប់គ្រប់គ្រងស្តុក និងការបញ្ជាទិញប៉ុណ្ណោះ មិនជំនួសបទប្បញ្ញត្តិឱសថស្ថាន ឬការប្រឹក្សាវេជ្ជសាស្ត្រឡើយ។',
      en: 'Regulatory notice: This inventory & order tool does not replace licensed pharmacy compliance, regulatory filings, or professional medical consultation.',
    },
    active: true,
    attributeSchema: [
      {key: 'manufacturer', label: {km: 'ក្រុមហ៊ុនផលិត', en: 'Manufacturer'}, type: 'text', required: true},
      {key: 'batchNumber', label: {km: 'លេខឡូតិ៍ (Batch)', en: 'Batch Number'}, type: 'text', required: true},
      {key: 'expiryDate', label: {km: 'ថ្ងៃផុតកំណត់', en: 'Expiry Date'}, type: 'date', required: true},
      {key: 'registrationInfo', label: {km: 'លេខចុះបញ្ជីផលិតផល', en: 'Product Registration Info'}, type: 'text', required: true},
    ],
  },
  {
    id: 'st-home',
    slug: 'home_supplies',
    name: {km: 'សម្ភារៈប្រើប្រាស់ក្នុងផ្ទះ', en: 'Home Supplies'},
    description: {
      km: 'វិមាត្រ សម្ភារៈ ពណ៌ និងទម្ងន់',
      en: 'Dimensions, material, color, and item weight',
    },
    active: true,
    attributeSchema: [
      {key: 'dimensions', label: {km: 'វិមាត្រ (L x W x H)', en: 'Dimensions'}, type: 'text'},
      {key: 'material', label: {km: 'សម្ភារៈ', en: 'Material'}, type: 'text', required: true},
      {key: 'color', label: {km: 'ពណ៌', en: 'Color'}, type: 'text'},
      {key: 'weight', label: {km: 'ទម្ងន់', en: 'Weight'}, type: 'text'},
    ],
  },
];

export const INITIAL_PROFILES: Profile[] = [];

export const INITIAL_PLANS: SubscriptionPlan[] = [
  {
    id: 'plan-free',
    code: 'free',
    name: {km: 'សាកល្បងឥតគិតថ្លៃ ១៤ ថ្ងៃ', en: '14-Day Free Trial'},
    priceMonthly: 0,
    productLimit: 25,
    offlineSyncEnabled: true,
    customBannersLimit: 1,
    description: {
      km: 'ប្រើប្រាស់ដោយឥតគិតថ្លៃ ១៤ ថ្ងៃសម្រាប់គណនីហាងថ្មី — ហាងនឹងបិទដោយស្វ័យប្រវត្តិពេលផុតកំណត់',
      en: 'Free 14-day trial for new shop accounts — storefront auto-closes when trial ends',
    },
    active: true,
  },
  {
    id: 'plan-pro',
    code: 'pro',
    name: {km: 'អាជីវកម្មខ្នាតតូច (Pro)', en: 'Pro Merchant'},
    priceMonthly: 5,
    productLimit: 250,
    offlineSyncEnabled: true,
    customBannersLimit: 5,
    description: {km: 'គ្រប់គ្រងស្តុកកម្រិតខ្ពស់ គូប៉ុង និងការជូនដំណឹង Telegram', en: 'Full inventory ledger, coupons, and Telegram alerts'},
    active: true,
  },
  {
    id: 'plan-business',
    code: 'business',
    name: {km: 'សហគ្រាស (Business)', en: 'Business Scale'},
    priceMonthly: 10,
    productLimit: 2000,
    offlineSyncEnabled: true,
    customBannersLimit: 15,
    description: {km: 'គ្មានដែនកំណត់របាយការណ៍ និងជំនួយអាទិភាព', en: 'High-volume catalog, export reports, and priority support'},
    active: true,
  },
];

export const INITIAL_SHOPS: Shop[] = [];
export const INITIAL_CATEGORIES: Category[] = [];
export const INITIAL_PRODUCTS: Product[] = [];
export const INITIAL_SHIPPING_METHODS: ShippingMethod[] = [];
export const INITIAL_DELIVERY_ZONES: DeliveryZone[] = [];
export const INITIAL_COUPONS: Coupon[] = [];
export const INITIAL_BANNERS: Banner[] = [];
export const INITIAL_CUSTOMERS: Customer[] = [];
export const INITIAL_ORDERS: Order[] = [];
export const INITIAL_STOCK_MOVEMENTS: StockMovement[] = [];
export const INITIAL_SUBSCRIPTIONS: Subscription[] = [];
export const INITIAL_PLATFORM_PAYMENTS: PlatformPayment[] = [];
export const INITIAL_NOTIFICATIONS: NotificationItem[] = [];
export const INITIAL_TICKETS: SupportTicket[] = [];
export const INITIAL_ADMIN_LOGS: AdminLog[] = [];

export const INITIAL_SYSTEM_SETTINGS: SystemSettings = {
  botUsername: '@SuperMiniShopBot',
  defaultExchangeRate: 4100,
  rateLimitPerMin: 20,
  freeTrialDays: 14,
  platformQrBankName: 'ABA Bank / Bakong KHQR',
  platformQrAccountName: 'SUPER MINI SHOP PLATFORM',
  platformQrAccountNumber: '000 123 456',
  platformQrImageUrl: buildKhqrSvgDataUrl('ABA / Bakong KHQR', 'SUPER MINI SHOP', 'SMS'),
  superAdminTelegramChatId: '',
  superAdminTelegramHandle: '@SuperMiniShopBot',
};
