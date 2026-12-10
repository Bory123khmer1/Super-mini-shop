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

function buildStarterReceiptSvg(orderNum: string, bankName: string, amountText: string, senderName: string, refCode: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="440" viewBox="0 0 320 440">
    <rect width="320" height="440" rx="20" fill="#ffffff"/>
    <rect width="320" height="84" rx="20" fill="#544ee8"/>
    <rect y="60" width="320" height="24" fill="#544ee8"/>
    <circle cx="160" cy="34" r="16" fill="#22c55e"/>
    <path d="M153 34 l5 5 l10 -10" stroke="#ffffff" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="160" y="68" text-anchor="middle" fill="#ffffff" font-family="Arial, sans-serif" font-size="13" font-weight="bold">TRANSFER SUCCESSFUL</text>
    <text x="160" y="122" text-anchor="middle" fill="#1e2547" font-family="Arial, sans-serif" font-size="28" font-weight="bold">${amountText}</text>
    <text x="160" y="142" text-anchor="middle" fill="#6b7280" font-family="Arial, sans-serif" font-size="11">${bankName} · KHQR</text>
    <line x1="24" y1="164" x2="296" y2="164" stroke="#e5e7eb" stroke-dasharray="5 5"/>
    <text x="28" y="194" fill="#6b7280" font-family="Arial, sans-serif" font-size="11">From</text>
    <text x="292" y="194" text-anchor="end" fill="#1e2547" font-family="Arial, sans-serif" font-size="12" font-weight="bold">${senderName}</text>
    <text x="28" y="224" fill="#6b7280" font-family="Arial, sans-serif" font-size="11">To Merchant</text>
    <text x="292" y="224" text-anchor="end" fill="#1e2547" font-family="Arial, sans-serif" font-size="12" font-weight="bold">SOK BORY (KHQR)</text>
    <text x="28" y="254" fill="#6b7280" font-family="Arial, sans-serif" font-size="11">Reference</text>
    <text x="292" y="254" text-anchor="end" fill="#544ee8" font-family="monospace" font-size="12" font-weight="bold">${refCode}</text>
    <text x="28" y="284" fill="#6b7280" font-family="Arial, sans-serif" font-size="11">Order Note</text>
    <text x="292" y="284" text-anchor="end" fill="#1e2547" font-family="monospace" font-size="12">${orderNum}</text>
    <rect x="24" y="318" width="272" height="86" rx="12" fill="#f4f6ff"/>
    <text x="160" y="352" text-anchor="middle" fill="#4b5378" font-family="Arial, sans-serif" font-size="11" font-weight="bold">Bakong KHQR Instant Clearing</text>
    <text x="160" y="374" text-anchor="middle" fill="#7880a0" font-family="monospace" font-size="10">TRX-${refCode}-VERIFIED</text>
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

export const INITIAL_PROFILES: Profile[] = [
  {
    id: 'prof-owner-1',
    telegramUserId: '884120319',
    username: 'bory_sok',
    firstName: 'Bory',
    lastName: 'Sok',
    phone: '012 889 234',
    role: 'shop_owner',
    createdAt: '2026-09-14T08:15:00Z',
  },
  {
    id: 'prof-owner-2',
    telegramUserId: '771930412',
    username: 'krama_studio',
    firstName: 'Sophea',
    lastName: 'Chan',
    phone: '096 552 190',
    role: 'shop_owner',
    createdAt: '2026-10-02T10:20:00Z',
  },
  {
    id: 'prof-owner-3',
    telegramUserId: '662840118',
    username: 'phnom_glow',
    firstName: 'Dara',
    lastName: 'Keo',
    phone: '077 410 338',
    role: 'shop_owner',
    createdAt: '2026-10-21T09:05:00Z',
  },
  {
    id: 'prof-admin-1',
    telegramUserId: '100000001',
    username: 'platform_root',
    firstName: 'Vannak',
    lastName: 'Admin',
    phone: '011 900 100',
    role: 'super_admin',
    createdAt: '2026-08-01T00:00:00Z',
  },
];

export const INITIAL_PLANS: SubscriptionPlan[] = [
  {
    id: 'plan-free',
    code: 'free',
    name: {km: 'ឥតគិតថ្លៃ (Free)', en: 'Free Starter'},
    priceMonthly: 0,
    productLimit: 25,
    offlineSyncEnabled: true,
    customBannersLimit: 1,
    description: {km: 'សមស្របសម្រាប់អ្នកចាប់ផ្តើមលក់អនឡាញដំបូង', en: 'For new merchants launching their first storefront'},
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

export const INITIAL_SHOPS: Shop[] = [
  {
    id: 'shop-bory',
    ownerId: 'prof-owner-1',
    shopTypeSlug: 'coffee',
    slug: 'bory-coffee',
    name: {km: 'បូរី កាហ្វេ និងតែ', en: 'Bory Coffee & Roastery'},
    description: {
      km: 'កាហ្វេពិសេសដុតថ្មីៗ និងតែម៉ាត់ឆាគុណភាពខ្ពស់នៅភ្នំពេញ។ ដឹកជញ្ជូនរហ័សក្នុងក្រុង។',
      en: 'Small-batch specialty espresso, palm-sugar lattes, and ceremonial matcha crafted fresh in Phnom Penh.',
    },
    logoText: 'BC',
    bannerUrl: '/src/assets/images/shop_banner_coffee_1796879853773.jpg',
    defaultLanguage: 'km',
    currency: 'USD',
    exchangeRate: 4100,
    status: 'active',
    phone: '012 889 234',
    telegramHandle: '@bory_coffee_kh',
    address: 'St. 310, Boeung Keng Kang 1, Phnom Penh',
    paymentQrAccountName: 'SOK BORY',
    paymentQrBankName: 'ABA Bank / Bakong KHQR',
    paymentQrPayload: 'KHQR:00020101021130380012kh.com.ababank01090008892345204581453038405802KH5909BORY CAFE6010PHNOM PENH',
    paymentQrImageUrl: buildKhqrSvgDataUrl('ABA Bank / Bakong KHQR', 'SOK BORY', 'BC'),
    adminOrderLink: 'https://t.me/bory_coffee_kh',
    autoSendTelegramOrderSummary: true,
    codEnabled: true,
    adminLinkEnabled: true,
    qrEnabled: true,
    subscriptionId: 'sub-bory',
    createdAt: '2026-09-14T08:30:00Z',
  },
  {
    id: 'shop-krama',
    ownerId: 'prof-owner-2',
    shopTypeSlug: 'clothing',
    slug: 'krama-linen',
    name: {km: 'ក្រមា លីនីន ស្តូឌីយ៉ូ', en: 'Krama Linen Studio'},
    description: {
      km: 'សម្លៀកបំពាក់សាច់ក្រណាត់លីនីនធម្មជាតិ ផាសុខភាពសម្រាប់អាកាសធាតុកម្ពុជា។',
      en: 'Breathable organic linen and woven essentials tailored for tropical comfort.',
    },
    logoText: 'KL',
    bannerUrl: '/src/assets/images/product_linen_shirt_1796879855323.jpg',
    defaultLanguage: 'km',
    currency: 'USD',
    exchangeRate: 4100,
    status: 'active',
    phone: '096 552 190',
    telegramHandle: '@kramalinen',
    address: 'St. 240, Daun Penh, Phnom Penh',
    paymentQrAccountName: 'CHAN SOPHEA',
    paymentQrBankName: 'ACLEDA / KHQR',
    paymentQrPayload: 'KHQR:00020101021130380012kh.com.acleda01090005521905204569153038405802KH5911KRAMA LINEN6010PHNOM PENH',
    paymentQrImageUrl: buildKhqrSvgDataUrl('ACLEDA / KHQR', 'CHAN SOPHEA', 'KL'),
    adminOrderLink: 'https://t.me/kramalinen',
    autoSendTelegramOrderSummary: true,
    codEnabled: true,
    adminLinkEnabled: true,
    qrEnabled: true,
    subscriptionId: 'sub-krama',
    createdAt: '2026-10-02T10:30:00Z',
  },
  {
    id: 'shop-glow',
    ownerId: 'prof-owner-3',
    shopTypeSlug: 'cosmetics',
    slug: 'phnom-glow',
    name: {km: 'ភ្នំ ក្លូ ស្គីនឃែរ', en: 'Phnom Glow Botanicals'},
    description: {
      km: 'ផលិតផលថែរក្សាស្បែកធម្មជាតិ មានការត្រួតពិនិត្យថ្ងៃផុតកំណត់ត្រឹមត្រូវ។',
      en: 'Clean botanical skincare serums and daily SPF with verified batch expiry.',
    },
    logoText: 'PG',
    bannerUrl: '/src/assets/images/product_skincare_serum_1796879852812.jpg',
    defaultLanguage: 'km',
    currency: 'KHR',
    exchangeRate: 4100,
    status: 'active',
    phone: '077 410 338',
    telegramHandle: '@phnomglow',
    address: 'Toul Kork, Phnom Penh',
    paymentQrAccountName: 'KEO DARA',
    paymentQrBankName: 'Wing Bank KHQR',
    paymentQrPayload: 'KHQR:00020101021130380012kh.com.wing01090004103385204597753031165802KH5910PHNOM GLOW6010PHNOM PENH',
    paymentQrImageUrl: buildKhqrSvgDataUrl('Wing Bank KHQR', 'KEO DARA', 'PG'),
    adminOrderLink: 'https://t.me/phnomglow',
    autoSendTelegramOrderSummary: true,
    codEnabled: true,
    adminLinkEnabled: true,
    qrEnabled: true,
    subscriptionId: 'sub-glow',
    createdAt: '2026-10-21T09:15:00Z',
  },
];

export const INITIAL_CATEGORIES: Category[] = [
  {id: 'cat-espresso', shopId: 'shop-bory', name: {km: 'កាហ្វេអេស្ព្រេសូ', en: 'Espresso Bar'}, sortOrder: 1, active: true},
  {id: 'cat-matcha', shopId: 'shop-bory', name: {km: 'តែម៉ាត់ឆា និងតែទឹកដោះគោ', en: 'Matcha & Tea'}, sortOrder: 2, active: true},
  {id: 'cat-beans', shopId: 'shop-bory', name: {km: 'គ្រាប់កាហ្វេដុត', en: 'Roasted Beans'}, sortOrder: 3, active: true},
  {id: 'cat-shirts', shopId: 'shop-krama', name: {km: 'អាវលីនីន', en: 'Linen Shirts'}, sortOrder: 1, active: true},
  {id: 'cat-serums', shopId: 'shop-glow', name: {km: 'សេរ៉ូមថែស្បែក', en: 'Botanical Serums'}, sortOrder: 1, active: true},
];

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'prod-palm-latte',
    shopId: 'shop-bory',
    categoryId: 'cat-espresso',
    name: {km: 'ឡាតេស្ករត្នោតទឹកកក', en: 'Iced Kampot Palm Sugar Latte'},
    description: {
      km: 'អេស្ព្រេសូពីរដងលាយជាមួយទឹកដោះគោស្រស់ និងស្ករត្នោតធម្មជាតិកំពត។',
      en: 'Double-shot single-origin espresso layered with chilled milk and authentic Kampot palm caramel.',
    },
    sku: 'BC-LAT-01',
    mainImage: '/src/assets/images/product_iced_latte_1796879852739.jpg',
    additionalImages: ['/src/assets/images/shop_banner_coffee_1796879853773.jpg'],
    regularPrice: 3.5,
    salePrice: 3.0,
    stock: 48,
    lowStockThreshold: 10,
    status: 'active',
    featured: true,
    attributes: {size: 'Medium', sugarLevel: '50%', toppings: 'Oat Foam', temperature: 'Iced'},
    variants: [
      {id: 'var-lat-m', name: 'Medium · 50% Sugar', sku: 'BC-LAT-01-M', price: 3.0, stock: 30, version: 1},
      {id: 'var-lat-l', name: 'Large · 50% Sugar', sku: 'BC-LAT-01-L', price: 3.75, stock: 18, version: 1},
    ],
    version: 2,
    createdAt: '2026-09-16T07:00:00Z',
    updatedAt: '2026-12-01T08:00:00Z',
  },
  {
    id: 'prod-matcha-oat',
    shopId: 'shop-bory',
    categoryId: 'cat-matcha',
    name: {km: 'ម៉ាត់ឆាទឹកដោះគោអូតទឹកកក', en: 'Ceremonial Matcha Oat Latte'},
    description: {
      km: 'ម្សៅតែបៃតងអ៊ូជីសុទ្ធលាយជាមួយទឹកដោះគោអូតរសជាតិស្រាល។',
      en: 'First-harvest Uji matcha whisked by hand over creamy barista oat milk.',
    },
    sku: 'BC-MAT-02',
    mainImage: '/src/assets/images/product_matcha_oat_1796879852986.jpg',
    additionalImages: [],
    regularPrice: 4.0,
    stock: 24,
    lowStockThreshold: 8,
    status: 'active',
    featured: true,
    attributes: {size: 'Medium', sugarLevel: '25%', toppings: 'None', temperature: 'Iced'},
    variants: [
      {id: 'var-mat-m', name: 'Medium · Oat Milk', sku: 'BC-MAT-02-M', price: 4.0, stock: 16, version: 1},
      {id: 'var-mat-l', name: 'Large · Oat Milk', sku: 'BC-MAT-02-L', price: 4.75, stock: 8, version: 1},
    ],
    version: 1,
    createdAt: '2026-09-20T07:00:00Z',
    updatedAt: '2026-11-28T11:00:00Z',
  },
  {
    id: 'prod-yirgacheffe-beans',
    shopId: 'shop-bory',
    categoryId: 'cat-beans',
    name: {km: 'គ្រាប់កាហ្វេដុត អេត្យូពី (៣៤០ក្រាម)', en: 'Single-Origin Roasted Beans (340g)'},
    description: {
      km: 'គ្រាប់កាហ្វេអារ៉ាប៊ីកាកម្រិតមធ្យម មានក្លិនផ្កា និងផ្លែឈើស្រាលៗ។',
      en: 'Washed heirloom Arabica roasted weekly in Phnom Penh with floral jasmine and bergamot notes.',
    },
    sku: 'BC-BNS-03',
    mainImage: '/src/assets/images/product_coffee_beans_1796879855640.jpg',
    additionalImages: [],
    regularPrice: 14.5,
    salePrice: 12.9,
    stock: 5,
    lowStockThreshold: 8,
    status: 'active',
    featured: true,
    attributes: {size: '340g Bag', sugarLevel: '0%', toppings: 'Whole Bean', temperature: 'Hot'},
    variants: [
      {id: 'var-bns-whole', name: 'Whole Bean · 340g', sku: 'BC-BNS-03-WB', price: 12.9, stock: 3, version: 1},
      {id: 'var-bns-pour', name: 'Pour-Over Grind · 340g', sku: 'BC-BNS-03-PO', price: 12.9, stock: 2, version: 1},
    ],
    version: 1,
    createdAt: '2026-10-01T07:00:00Z',
    updatedAt: '2026-12-05T10:00:00Z',
  },
  {
    id: 'prod-linen-shirt',
    shopId: 'shop-krama',
    categoryId: 'cat-shirts',
    name: {km: 'អាវសាច់លីនីន ដៃខ្លី ពណ៌បៃតងស្រាល', en: 'Sage Organic Linen Short Sleeve Shirt'},
    description: {
      km: 'សាច់ក្រណាត់លីនីន ១០០% ត្រជាក់ស្រួលពាក់ មិនរួញ។',
      en: 'Relaxed-fit tailored collar shirt woven from breathable organic flax linen.',
    },
    sku: 'KL-SH-01',
    mainImage: '/src/assets/images/product_linen_shirt_1796879855323.jpg',
    additionalImages: [],
    regularPrice: 28.0,
    salePrice: 24.0,
    stock: 19,
    lowStockThreshold: 5,
    status: 'active',
    featured: true,
    attributes: {size: 'M', color: 'Sage Stone', material: '100% Organic Linen', collection: 'Unisex'},
    variants: [
      {id: 'var-lin-s', name: 'S · Sage Stone', sku: 'KL-SH-01-S', price: 24.0, stock: 6, version: 1},
      {id: 'var-lin-m', name: 'M · Sage Stone', sku: 'KL-SH-01-M', price: 24.0, stock: 8, version: 1},
      {id: 'var-lin-l', name: 'L · Sage Stone', sku: 'KL-SH-01-L', price: 24.0, stock: 5, version: 1},
    ],
    version: 1,
    createdAt: '2026-10-05T09:00:00Z',
    updatedAt: '2026-12-02T09:00:00Z',
  },
  {
    id: 'prod-botanical-serum',
    shopId: 'shop-glow',
    categoryId: 'cat-serums',
    name: {km: 'សេរ៉ូមផ្សះស្បែក Calm & Renew 30ml', en: 'Botanical Calm & Renew Serum 30ml'},
    description: {
      km: 'ជួយផ្តល់សំណើម និងកាត់បន្ថយស្នាមក្រហម សមស្របសម្រាប់ស្បែកងាយប្រតិកម្ម។',
      en: 'Concentrated niacinamide and centella botanical serum supporting skin barrier repair.',
    },
    sku: 'PG-SER-01',
    mainImage: '/src/assets/images/product_skincare_serum_1796879852812.jpg',
    additionalImages: [],
    regularPrice: 18.0,
    stock: 32,
    lowStockThreshold: 6,
    status: 'active',
    featured: true,
    attributes: {brand: 'Phnom Glow', volume: '30ml', skinType: 'Sensitive', expiryDate: '2028-06-30'},
    variants: [
      {id: 'var-ser-30', name: '30ml Dropper', sku: 'PG-SER-01-30', price: 18.0, stock: 32, version: 1},
    ],
    version: 1,
    createdAt: '2026-10-22T08:00:00Z',
    updatedAt: '2026-12-04T08:00:00Z',
  },
];

export const INITIAL_SHIPPING_METHODS: ShippingMethod[] = [
  {
    id: 'ship-pickup',
    shopId: 'shop-bory',
    type: 'pickup',
    name: {km: 'មកទទួលនៅហាងផ្ទាល់', en: 'In-Store Pickup (BKK1)'},
    baseFee: 0,
    notes: 'Ready in 15 minutes at St. 310 counter',
    active: true,
  },
  {
    id: 'ship-local',
    shopId: 'shop-bory',
    type: 'local_delivery',
    name: {km: 'ដឹកជញ្ជូនរហ័សក្នុងរាជធានីភ្នំពេញ', en: 'Phnom Penh Express Rider'},
    baseFee: 1.5,
    notes: 'Same-day delivery within 45–90 minutes',
    active: true,
  },
  {
    id: 'ship-province',
    shopId: 'shop-bory',
    type: 'province_courier',
    name: {km: 'ផ្ញើតាមក្រុមហ៊ុនដឹកជញ្ជូនខេត្ត', en: 'Provincial Express Courier'},
    baseFee: 2.5,
    notes: 'Next-day arrival via Virak Buntham / J&T',
    active: true,
  },
  {
    id: 'ship-krama-local',
    shopId: 'shop-krama',
    type: 'local_delivery',
    name: {km: 'ដឹកជញ្ជូនភ្នំពេញ', en: 'Phnom Penh Delivery'},
    baseFee: 1.5,
    notes: 'Delivered within 24 hours',
    active: true,
  },
  {
    id: 'ship-glow-local',
    shopId: 'shop-glow',
    type: 'local_delivery',
    name: {km: 'ដឹកជញ្ជូនភ្នំពេញ', en: 'Phnom Penh Delivery'},
    baseFee: 1.25,
    notes: 'Cold-pack safe courier',
    active: true,
  },
];

export const INITIAL_DELIVERY_ZONES: DeliveryZone[] = [
  {id: 'dz-bkk', shopId: 'shop-bory', province: 'Phnom Penh', district: 'Chamkar Mon / BKK', fee: 1.0, estimatedTime: '30–45 mins', active: true},
  {id: 'dz-tk', shopId: 'shop-bory', province: 'Phnom Penh', district: 'Toul Kork', fee: 1.5, estimatedTime: '45–60 mins', active: true},
  {id: 'dz-sr', shopId: 'shop-bory', province: 'Siem Reap', district: 'Krong Siem Reap', fee: 2.5, estimatedTime: '1–2 days', active: true},
  {id: 'dz-bb', shopId: 'shop-bory', province: 'Battambang', district: 'Krong Battambang', fee: 2.5, estimatedTime: '1–2 days', active: true},
];

export const INITIAL_COUPONS: Coupon[] = [
  {
    id: 'cp-bory10',
    shopId: 'shop-bory',
    code: 'WELCOME10',
    discountType: 'percentage',
    discountValue: 10,
    minOrderAmount: 5,
    maxUses: 100,
    usedCount: 14,
    expiresAt: '2027-06-30T23:59:59Z',
    active: true,
  },
  {
    id: 'cp-bory2usd',
    shopId: 'shop-bory',
    code: 'COFFEE2',
    discountType: 'fixed',
    discountValue: 2,
    minOrderAmount: 10,
    maxUses: 50,
    usedCount: 6,
    expiresAt: '2027-03-31T23:59:59Z',
    active: true,
  },
];

export const INITIAL_BANNERS: Banner[] = [
  {
    id: 'ban-bory-1',
    shopId: 'shop-bory',
    title: {km: 'រសជាតិកាហ្វេស្ករត្នោតកំពតថ្មី', en: 'Kampot Palm Sugar Espresso Season'},
    subtitle: {km: 'បញ្ចុះតម្លៃ ១០% ដោយប្រើកូដ WELCOME10 សម្រាប់ការបញ្ជាទិញចាប់ពី $5', en: 'Use code WELCOME10 for 10% off orders above $5'},
    imageUrl: '/src/assets/images/shop_banner_coffee_1796879853773.jpg',
    ctaLabel: {km: 'ទិញឥឡូវនេះ', en: 'Order Fresh'},
    active: true,
    sortOrder: 1,
  },
];

export const INITIAL_CUSTOMERS: Customer[] = [
  {
    id: 'cust-1',
    shopId: 'shop-bory',
    name: 'Sokha Meas',
    phone: '012 345 678',
    province: 'Phnom Penh',
    district: 'Chamkar Mon / BKK',
    address: 'House 18, St. 288, BKK1',
    ordersCount: 2,
    totalSpent: 21.4,
    lastOrderAt: '2026-12-08T14:20:00Z',
  },
  {
    id: 'cust-2',
    shopId: 'shop-bory',
    name: 'Rithy Phan',
    phone: '098 765 432',
    province: 'Phnom Penh',
    district: 'Toul Kork',
    address: 'St. 592, Boeung Kak 2',
    ordersCount: 1,
    totalSpent: 8.5,
    lastOrderAt: '2026-12-09T09:10:00Z',
  },
];

export const INITIAL_ORDERS: Order[] = [
  {
    id: 'ord-1001',
    shopId: 'shop-bory',
    orderNumber: 'BC-2026-1042',
    trackingToken: 'TRK-88291A',
    customerName: 'Sokha Meas',
    customerPhone: '012 345 678',
    customerTelegram: '@sokha_meas',
    deliveryAddress: 'House 18, St. 288, BKK1',
    province: 'Phnom Penh',
    district: 'Chamkar Mon / BKK',
    notes: 'Less ice please',
    shippingMethodId: 'ship-local',
    shippingMethodName: 'Phnom Penh Express Rider',
    subtotal: 15.9,
    shippingFee: 1.0,
    discountAmount: 0,
    total: 16.9,
    status: 'Processing',
    paymentMethod: 'qr',
    paymentStatus: 'Paid',
    receiptImageData: buildStarterReceiptSvg('BC-2026-1042', 'ABA Bank', '$16.90', 'SOKHA MEAS', 'ABA-994120'),
    receiptUploadedAt: '2026-12-08T14:21:00Z',
    verifiedBy: 'Bory Sok',
    verifiedAt: '2026-12-08T14:25:00Z',
    idempotencyKey: 'idem-1001',
    items: [
      {
        id: 'oi-1',
        productId: 'prod-palm-latte',
        variantId: 'var-lat-m',
        productName: {km: 'ឡាតេស្ករត្នោតទឹកកក', en: 'Iced Kampot Palm Sugar Latte'},
        variantName: 'Medium · 50% Sugar',
        sku: 'BC-LAT-01-M',
        unitPrice: 3.0,
        quantity: 1,
        discount: 0,
        total: 3.0,
      },
      {
        id: 'oi-2',
        productId: 'prod-yirgacheffe-beans',
        variantId: 'var-bns-whole',
        productName: {km: 'គ្រាប់កាហ្វេដុត អេត្យូពី (៣៤០ក្រាម)', en: 'Single-Origin Roasted Beans (340g)'},
        variantName: 'Whole Bean · 340g',
        sku: 'BC-BNS-03-WB',
        unitPrice: 12.9,
        quantity: 1,
        discount: 0,
        total: 12.9,
      },
    ],
    history: [
      {id: 'h-1', fromStatus: 'Created', toStatus: 'Pending', changedBy: 'Guest Checkout', note: 'Order created with QR receipt', createdAt: '2026-12-08T14:20:00Z'},
      {id: 'h-2', fromStatus: 'Pending', toStatus: 'Confirmed', changedBy: 'Bory Sok', note: 'ABA KHQR receipt verified', createdAt: '2026-12-08T14:25:00Z'},
      {id: 'h-3', fromStatus: 'Confirmed', toStatus: 'Processing', changedBy: 'Bory Sok', note: 'Brewing and packing beans', createdAt: '2026-12-08T14:30:00Z'},
    ],
    createdAt: '2026-12-08T14:20:00Z',
    updatedAt: '2026-12-08T14:30:00Z',
  },
  {
    id: 'ord-1002',
    shopId: 'shop-bory',
    orderNumber: 'BC-2026-1043',
    trackingToken: 'TRK-51904C',
    customerName: 'Rithy Phan',
    customerPhone: '098 765 432',
    customerTelegram: '@rithy_phan',
    deliveryAddress: 'St. 592, Boeung Kak 2',
    province: 'Phnom Penh',
    district: 'Toul Kork',
    shippingMethodId: 'ship-local',
    shippingMethodName: 'Phnom Penh Express Rider',
    subtotal: 7.0,
    shippingFee: 1.5,
    discountAmount: 0,
    total: 8.5,
    status: 'Pending',
    paymentMethod: 'qr',
    paymentStatus: 'Pending Verification',
    receiptImageData: buildStarterReceiptSvg('BC-2026-1043', 'ABA Bank', '$8.50', 'RITHY PHAN', 'KHQR-773812'),
    receiptUploadedAt: '2026-12-09T09:11:00Z',
    idempotencyKey: 'idem-1002',
    items: [
      {
        id: 'oi-3',
        productId: 'prod-palm-latte',
        variantId: 'var-lat-m',
        productName: {km: 'ឡាតេស្ករត្នោតទឹកកក', en: 'Iced Kampot Palm Sugar Latte'},
        variantName: 'Medium · 50% Sugar',
        sku: 'BC-LAT-01-M',
        unitPrice: 3.0,
        quantity: 1,
        discount: 0,
        total: 3.0,
      },
      {
        id: 'oi-4',
        productId: 'prod-matcha-oat',
        variantId: 'var-mat-m',
        productName: {km: 'ម៉ាត់ឆាទឹកដោះគោអូតទឹកកក', en: 'Ceremonial Matcha Oat Latte'},
        variantName: 'Medium · Oat Milk',
        sku: 'BC-MAT-02-M',
        unitPrice: 4.0,
        quantity: 1,
        discount: 0,
        total: 4.0,
      },
    ],
    history: [
      {id: 'h-4', fromStatus: 'Created', toStatus: 'Pending', changedBy: 'Guest Checkout', note: 'QR receipt uploaded; awaiting owner verification', createdAt: '2026-12-09T09:11:00Z'},
    ],
    createdAt: '2026-12-09T09:10:00Z',
    updatedAt: '2026-12-09T09:11:00Z',
  },
];

export const INITIAL_STOCK_MOVEMENTS: StockMovement[] = [
  {
    id: 'sm-1',
    shopId: 'shop-bory',
    productId: 'prod-yirgacheffe-beans',
    productName: 'Single-Origin Roasted Beans (340g)',
    variantId: 'var-bns-whole',
    variantName: 'Whole Bean · 340g',
    movementType: 'initial',
    quantity: 4,
    reference: 'INIT-ROAST-DEC',
    createdBy: 'Bory Sok',
    createdAt: '2026-12-01T08:00:00Z',
  },
  {
    id: 'sm-2',
    shopId: 'shop-bory',
    productId: 'prod-yirgacheffe-beans',
    productName: 'Single-Origin Roasted Beans (340g)',
    variantId: 'var-bns-whole',
    variantName: 'Whole Bean · 340g',
    movementType: 'order_deduction',
    quantity: -1,
    reference: 'BC-2026-1042',
    createdBy: 'Checkout Tx',
    createdAt: '2026-12-08T14:20:00Z',
  },
];

export const INITIAL_SUBSCRIPTIONS: Subscription[] = [
  {id: 'sub-bory', shopId: 'shop-bory', planId: 'plan-pro', status: 'active', startsAt: '2026-12-01T00:00:00Z', endsAt: '2027-01-01T00:00:00Z'},
  {id: 'sub-krama', shopId: 'shop-krama', planId: 'plan-business', status: 'active', startsAt: '2026-12-01T00:00:00Z', endsAt: '2027-01-01T00:00:00Z'},
  {id: 'sub-glow', shopId: 'shop-glow', planId: 'plan-free', status: 'active', startsAt: '2026-10-21T00:00:00Z', endsAt: '2027-10-21T00:00:00Z'},
];

export const INITIAL_PLATFORM_PAYMENTS: PlatformPayment[] = [
  {
    id: 'pp-1',
    shopId: 'shop-bory',
    shopName: 'Bory Coffee & Roastery',
    subscriptionId: 'sub-bory',
    planName: 'Pro Merchant ($5/mo)',
    amount: 5,
    status: 'Paid',
    submittedAt: '2026-12-01T08:00:00Z',
    reviewedBy: 'Vannak Admin',
    reviewedAt: '2026-12-01T09:12:00Z',
  },
  {
    id: 'pp-2',
    shopId: 'shop-glow',
    shopName: 'Phnom Glow Botanicals',
    subscriptionId: 'sub-glow',
    planName: 'Pro Merchant ($5/mo)',
    amount: 5,
    status: 'Pending Verification',
    receiptPreview: buildStarterReceiptSvg('SUB-PG-2026', 'Wing Bank', '$5.00', 'KEO DARA', 'WING-881209'),
    submittedAt: '2026-12-09T11:30:00Z',
  },
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    shopId: 'shop-bory',
    channel: 'in_app',
    type: 'receipt_uploaded',
    title: {km: 'វិក្កយបត្រ QR ថ្មី', en: 'New QR Payment Receipt'},
    message: {km: 'ការបញ្ជាទិញ BC-2026-1043 កំពុងរង់ចាំការផ្ទៀងផ្ទាត់វិក្កយបត្រ។', en: 'Order BC-2026-1043 uploaded a payment receipt for verification.'},
    read: false,
    eventKey: 'receipt:ord-1002',
    createdAt: '2026-12-09T09:11:00Z',
  },
  {
    id: 'notif-2',
    shopId: 'shop-bory',
    channel: 'telegram',
    type: 'low_stock',
    title: {km: 'ការជូនដំណឹងស្តុកទាប', en: 'Low Stock Alert'},
    message: {km: 'គ្រាប់កាហ្វេដុត អេត្យូពី (៣៤០ក្រាម) នៅសល់តែ ៥ កញ្ចប់ប៉ុណ្ណោះ។', en: 'Single-Origin Roasted Beans (340g) has only 5 units remaining.'},
    read: false,
    eventKey: 'low_stock:prod-yirgacheffe-beans:5',
    createdAt: '2026-12-08T14:21:00Z',
  },
];

export const INITIAL_TICKETS: SupportTicket[] = [
  {
    id: 'tkt-1',
    shopId: 'shop-bory',
    shopName: 'Bory Coffee & Roastery',
    subject: 'Custom KHQR merchant name update',
    message: 'Can I update my KHQR display name after publishing my shop?',
    status: 'resolved',
    reply: 'Yes, update it anytime in My Shop > Payment QR Settings.',
    createdAt: '2026-12-05T10:00:00Z',
  },
];

export const INITIAL_ADMIN_LOGS: AdminLog[] = [
  {
    id: 'log-1',
    actorName: 'Vannak Admin',
    action: 'APPROVE_PLATFORM_PAYMENT',
    targetType: 'platform_payment',
    targetId: 'pp-1',
    details: 'Approved $5.00 Pro subscription renewal for Bory Coffee & Roastery',
    severity: 'info',
    source: 'server',
    createdAt: '2026-12-01T09:12:00Z',
  },
];

export const INITIAL_SYSTEM_SETTINGS: SystemSettings = {
  botUsername: '@SuperMiniShopBot',
  defaultExchangeRate: 4100,
  rateLimitPerMin: 20,
};
