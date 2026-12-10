import type {Order, Shop} from '../types';
import {sanitizeSafeHref} from './sanitize';

export function buildOrderShareUrl(
  shopSlug: string,
  orderNumber: string,
  trackingToken: string,
  options?: {pay?: boolean},
): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const payParam = options?.pay ? '&pay=1' : '';
  return `${origin}/#/shop/${encodeURIComponent(shopSlug)}/order/${encodeURIComponent(orderNumber)}?token=${encodeURIComponent(trackingToken)}${payParam}`;
}

export function buildAdminOrderMessage(shop: Shop, order: Order, shareUrl: string): string {
  const itemsText = order.items
    .map(
      (item) =>
        `• ${item.productName.km || item.productName.en}${item.variantName ? ` (${item.variantName})` : ''} × ${item.quantity} = $${item.total.toFixed(2)}`,
    )
    .join('\n');

  return [
    `🛒 New Order: ${order.orderNumber} (${shop.name.en})`,
    `👤 Customer: ${order.customerName} (${order.customerPhone})`,
    `📍 Delivery: ${order.deliveryAddress}, ${order.district}, ${order.province}`,
    `📦 Ordered Items:`,
    itemsText,
    `💰 Total: $${order.total.toFixed(2)}`,
    `🔗 View Ordered Items Link: ${shareUrl}`,
  ].join('\n');
}

export function buildCustomerPaymentTelegramMessage(
  shop: Shop,
  order: Order,
  paymentUrl: string,
): string {
  const khrTotal = Math.round(order.total * shop.exchangeRate).toLocaleString('en-US');
  const itemsText = order.items
    .map(
      (item) =>
        `• ${item.productName.km || item.productName.en}${item.variantName ? ` (${item.variantName})` : ''} × ${item.quantity} = $${item.total.toFixed(2)}`,
    )
    .join('\n');

  return [
    `🛍️ ${shop.name.km} (${shop.name.en})`,
    `🧾 Order: ${order.orderNumber}`,
    `👤 សួស្តី ${order.customerName}! នេះជាបញ្ជីទំនិញ និងតំណភ្ជាប់ទូទាត់ប្រាក់របស់អ្នក៖`,
    ``,
    `📦 Item Summary:`,
    itemsText,
    `🚚 Shipping: $${order.shippingFee.toFixed(2)}`,
    order.discountAmount > 0 ? `🎟️ Discount: -$${order.discountAmount.toFixed(2)}` : '',
    `💰 Total: $${order.total.toFixed(2)} (${khrTotal} ៛)`,
    `🏦 QR: ${shop.paymentQrBankName} (${shop.paymentQrAccountName})`,
    ``,
    `💳 Direct Payment & Receipt Upload Link:`,
    paymentUrl,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildCustomerTelegramSendHref(
  customerTelegram: string | undefined,
  paymentUrl: string,
  message: string,
): string {
  const cleanHandle = (customerTelegram || '')
    .trim()
    .replace(/^@/, '')
    .replace(/^https?:\/\/t\.me\//i, '')
    .replace(/[^a-zA-Z0-9_]/g, '');
  if (cleanHandle) {
    return `https://t.me/${encodeURIComponent(cleanHandle)}?text=${encodeURIComponent(message)}`;
  }
  return `https://t.me/share/url?url=${encodeURIComponent(paymentUrl)}&text=${encodeURIComponent(message)}`;
}

export function buildAdminSendHref(adminLink: string, message: string): string {
  const safeBase = sanitizeSafeHref(normalizeAdminLink(adminLink));
  if (safeBase === '#') return '#';

  try {
    const url = new URL(safeBase);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '#';
    if (url.hostname.includes('t.me') || url.hostname.includes('telegram.me')) {
      url.searchParams.set('text', message);
      return url.toString();
    }
    if (url.hostname.includes('wa.me') || url.hostname.includes('whatsapp.com')) {
      url.searchParams.set('text', message);
      return url.toString();
    }
    return url.toString();
  } catch {
    return '#';
  }
}

export function normalizeAdminLink(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('@')) {
    const handle = trimmed.slice(1).replace(/[^a-zA-Z0-9_]/g, '');
    return handle ? `https://t.me/${handle}` : '';
  }
  if (/^https?:\/\//i.test(trimmed)) return sanitizeSafeHref(trimmed) === '#' ? '' : trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) {
    const candidate = `https://${trimmed}`;
    return sanitizeSafeHref(candidate) === '#' ? '' : candidate;
  }
  return '';
}
