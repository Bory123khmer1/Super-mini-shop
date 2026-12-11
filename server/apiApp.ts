import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns';
import express from 'express';
import type {NextFunction, Request, Response} from 'express';

try {
  dns.setDefaultResultOrder('ipv4first');
} catch {
  // Ignore on runtimes that do not support setDefaultResultOrder
}

function cleanServerEnv(raw: string | undefined): string {
  let val = (raw || '').replace(/[\r\n]+/g, '').trim();
  if (
    val.length >= 2 &&
    ((val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'")))
  ) {
    val = val.slice(1, -1).trim();
  }
  return val;
}
import type {
  AdminLog,
  Banner,
  Category,
  Coupon,
  DeliveryZone,
  Order,
  OrderStatus,
  PlatformPayment,
  Product,
  Profile,
  ShippingMethod,
  Shop,
  StockMovement,
  SupportTicket,
} from '../src/types/index.ts';
import {
  VALID_ORDER_TRANSITIONS,
  appendAdminAudit,
  buildCustomerPaymentMessage,
  createAutoShopRecord,
  db,
  enforceSubscriptionExpiries,
  getStorageDiagnostics,
  hashSecretScrypt,
  isSupabaseBackendActive,
  persistDb,
  safeEqualHex,
  safeEqualStrings,
  sanitizeExternalUrl,
  sanitizeImageValue,
  sanitizePublicSystemSettings,
  slugify,
  syncAllDataToSupabase,
  syncDatabaseFromSupabaseIfNeeded,
} from './store.ts';
import {
  claimTelegramDelivery,
  updateTelegramDeliveryStatus,
} from './supabaseStore.ts';

interface AuthTokenPayload {
  sub: string;
  actorName: string;
  role: 'super_admin' | 'shop_owner';
  shopId?: string;
  telegramUserId?: string;
  iat: number;
  exp: number;
  jti: string;
}

const IS_VERCEL = process.env.VERCEL === '1';
const ADMIN_TOKEN_TTL_MS = 1000 * 60 * 60 * 4; // 4 hours
const OWNER_TOKEN_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const ADMIN_COOKIE_MAX_AGE_SEC = 60 * 60 * 4;
const OWNER_COOKIE_MAX_AGE_SEC = 60 * 60 * 24;
const OWNER_SESSION_COOKIE = 'sms_owner_session';
const ADMIN_SESSION_COOKIE = 'sms_admin_session';
const AUTH_RATE_WINDOW_MS = 1000 * 60 * 5; // 5 minutes
const MAX_AUTH_FAILURES = 5;

function resolveSessionSigningKey(): string {
  const explicit = process.env.SESSION_SIGNING_SECRET?.trim();
  if (explicit) return explicit;
  // Derive a stable signing key across Vercel serverless cold starts when Supabase service key is configured
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serviceKey) {
    return crypto.createHmac('sha256', 'sms-session-key-v1').update(serviceKey).digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
}

const SESSION_SIGNING_KEY = resolveSessionSigningKey();

const revokedTokenIds = new Map<string, number>();
const failedAttemptTracker = new Map<string, number[]>();
const trackingAttemptTracker = new Map<string, number[]>();

function revokeTokenId(jti: string | undefined, expMs: number | undefined): void {
  if (!jti) return;
  const now = Date.now();
  for (const [key, exp] of revokedTokenIds.entries()) {
    if (exp <= now) revokedTokenIds.delete(key);
  }
  revokedTokenIds.set(jti, expMs && expMs > now ? expMs : now + OWNER_TOKEN_TTL_MS);
}

function appendSetCookie(res: Response, cookieLine: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookieLine);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieLine]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieLine]);
  }
}

function setSessionCookie(res: Response, name: string, token: string, maxAgeSec: number): void {
  const line = `${name}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`;
  appendSetCookie(res, line);
}

function clearSessionCookie(res: Response, name: string): void {
  const line = `${name}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=None; Partitioned`;
  appendSetCookie(res, line);
}

function parseRequestCookies(req: Request): Record<string, string> {
  const raw = req.headers.cookie;
  if (!raw || typeof raw !== 'string') return {};
  const cookies: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function getEnvBootstrapKey(): string {
  return (process.env.ADMIN_BOOTSTRAP_KEY || '').trim();
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function isAuthRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (failedAttemptTracker.get(ip) || []).filter((ts) => now - ts < AUTH_RATE_WINDOW_MS);
  failedAttemptTracker.set(ip, recent);
  return recent.length >= MAX_AUTH_FAILURES;
}

function recordAuthFailure(ip: string): void {
  const now = Date.now();
  const recent = (failedAttemptTracker.get(ip) || []).filter((ts) => now - ts < AUTH_RATE_WINDOW_MS);
  recent.push(now);
  failedAttemptTracker.set(ip, recent);
}

function clearAuthFailures(ip: string): void {
  failedAttemptTracker.delete(ip);
}

function isPublicTrackRateLimited(ip: string): boolean {
  const now = Date.now();
  const limit = Math.max(5, Math.min(120, db.systemSettings.rateLimitPerMin || 20));
  const recent = (trackingAttemptTracker.get(ip) || []).filter((ts) => now - ts < 60_000);
  if (recent.length >= limit) {
    trackingAttemptTracker.set(ip, recent);
    return true;
  }
  recent.push(now);
  trackingAttemptTracker.set(ip, recent);
  return false;
}

function signSessionToken(payload: AuthTokenPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySessionToken(token: string, expectedRole: AuthTokenPayload['role']): AuthTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(body).digest('base64url');
  if (!safeEqualStrings(sig, expectedSig)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AuthTokenPayload;
    if (decoded.role !== expectedRole || !decoded.exp || decoded.exp < Date.now()) {
      return null;
    }
    if (revokedTokenIds.has(decoded.jti)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function extractBearer(req: Request): string | null {
  const auth = req.headers.authorization || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function extractAuthCandidate(
  req: Request,
  role: AuthTokenPayload['role'],
): {token: string | null; viaCookie: boolean; cookieName: string} {
  const cookieName = role === 'super_admin' ? ADMIN_SESSION_COOKIE : OWNER_SESSION_COOKIE;
  const bearer = extractBearer(req);
  if (bearer) {
    return {token: bearer, viaCookie: false, cookieName};
  }
  const cookies = parseRequestCookies(req);
  const cookieToken = cookies[cookieName];
  if (cookieToken && cookieToken.trim()) {
    return {token: cookieToken.trim(), viaCookie: true, cookieName};
  }
  return {token: null, viaCookie: false, cookieName};
}

function isTrustedCookieMutationRequest(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }

  const rawHost =
    (typeof req.headers['x-forwarded-host'] === 'string' &&
      req.headers['x-forwarded-host'].split(',')[0].trim()) ||
    req.headers.host ||
    '';

  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (originHeader) {
    if (!rawHost) return false;
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      return originHost === rawHost.toLowerCase();
    } catch {
      return false;
    }
  }

  const xRequestedWith = req.headers['x-requested-with'];
  if (typeof xRequestedWith === 'string' && xRequestedWith.trim().length > 0) {
    return true;
  }

  const refererHeader = typeof req.headers.referer === 'string' ? req.headers.referer.trim() : '';
  if (refererHeader && rawHost) {
    try {
      const refHost = new URL(refererHeader).host.toLowerCase();
      return refHost === rawHost.toLowerCase();
    } catch {
      return false;
    }
  }

  return false;
}

function requireSuperAdminBearer(req: Request, res: Response, next: NextFunction): void {
  const {token, viaCookie, cookieName} = extractAuthCandidate(req, 'super_admin');
  if (!token) {
    res.status(401).json({error: 'Super Admin verification required.'});
    return;
  }
  if (viaCookie && !isTrustedCookieMutationRequest(req)) {
    res.status(403).json({error: 'Invalid request origin for cookie-authenticated mutation.'});
    return;
  }
  const verified = verifySessionToken(token, 'super_admin');
  if (!verified) {
    if (viaCookie) clearSessionCookie(res, cookieName);
    res.status(403).json({error: 'Invalid or expired Super Admin session.'});
    return;
  }
  (req as Request & {adminSession?: AuthTokenPayload}).adminSession = verified;
  next();
}

function requireShopOwnerBearer(req: Request, res: Response, next: NextFunction): void {
  const {token, viaCookie, cookieName} = extractAuthCandidate(req, 'shop_owner');
  if (!token) {
    res.status(401).json({error: 'Shop Owner authentication required.'});
    return;
  }
  if (viaCookie && !isTrustedCookieMutationRequest(req)) {
    res.status(403).json({error: 'Invalid request origin for cookie-authenticated mutation.'});
    return;
  }
  const verified = verifySessionToken(token, 'shop_owner');
  if (!verified || !verified.shopId) {
    if (viaCookie) clearSessionCookie(res, cookieName);
    res.status(403).json({error: 'Invalid or expired Shop Owner session.'});
    return;
  }
  (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession = verified;
  next();
}

function verifyTelegramWebAppInitData(
  initData: string,
  botToken: string,
): {
  ok: true;
  user: {id: string; username?: string; firstName: string; lastName?: string};
} | {ok: false; error: string} {
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return {ok: false, error: 'Missing Telegram WebApp hash.'};

    const authDate = Number(params.get('auth_date') || 0);
    if (!authDate || Math.abs(Date.now() / 1000 - authDate) > 86_400) {
      return {ok: false, error: 'Telegram WebApp authentication expired.'};
    }

    const entries: string[] = [];
    for (const [k, v] of params.entries()) {
      if (k !== 'hash') entries.push(`${k}=${v}`);
    }
    entries.sort();
    const dataCheckString = entries.join('\n');

    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
    const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

    if (!safeEqualHex(computedHash, hash)) {
      return {ok: false, error: 'Invalid Telegram WebApp signature.'};
    }

    const userRaw = params.get('user');
    if (!userRaw) return {ok: false, error: 'Missing Telegram user payload.'};
    const userObj = JSON.parse(userRaw) as {
      id?: number | string;
      username?: string;
      first_name?: string;
      last_name?: string;
    };
    if (!userObj.id) return {ok: false, error: 'Missing Telegram user ID.'};
    return {
      ok: true,
      user: {
        id: String(userObj.id),
        username: userObj.username,
        firstName: userObj.first_name || 'Merchant',
        lastName: userObj.last_name,
      },
    };
  } catch {
    return {ok: false, error: 'Malformed Telegram WebApp initData.'};
  }
}

function sanitizePublicShop(shop: Shop): Shop {
  return {
    ...shop,
    bannerUrl: sanitizeImageValue(shop.bannerUrl, {allowAssetPath: true, allowExistingSvg: true}),
    paymentQrImageUrl: sanitizeImageValue(shop.paymentQrImageUrl, {
      allowAssetPath: true,
      allowExistingSvg: true,
    }),
    adminOrderLink: sanitizeExternalUrl(shop.adminOrderLink),
  };
}

function generateRecoveryPasscode(): string {
  const bytes = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `SMS-${bytes.slice(0, 4)}-${bytes.slice(4, 8)}-${bytes.slice(8, 12)}`;
}

function isValidTelegramChatId(value: string | undefined | null): value is string {
  return typeof value === 'string' && /^-?\d{5,20}$/.test(value.trim());
}

function resolvePublicAppOrigin(req: Request): string {
  const configured = (process.env.VITE_APP_URL || '').trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed VITE_APP_URL
    }
  }
  return `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
}

function sanitizeTelegramTextLine(raw: unknown, maxLen = 140): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

interface TelegramInlineKeyboardButton {
  text: string;
  url?: string;
  web_app?: {url: string};
  callback_data?: string;
}

interface TelegramInlineKeyboardMarkup {
  inline_keyboard: Array<Array<TelegramInlineKeyboardButton>>;
}

async function fetchTelegramApi(url: string, init: RequestInit): Promise<globalThis.Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(4500),
      });
    } catch (err) {
      lastErr = err;
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
  }
  throw lastErr;
}

async function callTelegramBotMethod<T = Record<string, unknown>>(
  botToken: string,
  method: string,
  payload?: Record<string, unknown>,
): Promise<{ok: boolean; result?: T; description?: string; error?: string}> {
  try {
    const res = await fetchTelegramApi(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/${method}`,
      payload
        ? {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(payload),
          }
        : {method: 'GET'},
    );
    const parsed = (await res.json().catch(() => null)) as
      | {ok?: boolean; result?: T; description?: string}
      | null;
    if (!res.ok || !parsed?.ok) {
      return {
        ok: false,
        description: parsed?.description,
        error: parsed?.description || `Telegram API HTTP ${res.status}`,
      };
    }
    return {ok: true, result: parsed.result};
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Unknown error';
    const causeCode =
      err && typeof err === 'object' && 'cause' in err && err.cause && typeof err.cause === 'object'
        ? String((err.cause as {code?: unknown}).code || '')
        : '';
    return {
      ok: false,
      error: /fetch failed/i.test(rawMsg)
        ? `Cannot reach api.telegram.org${causeCode ? ` (${causeCode})` : ''}. Check network/DNS or outbound HTTPS.`
        : rawMsg,
    };
  }
}

async function sendTelegramBotAlertDetailed(params: {
  chatId: string;
  text: string;
  photoDataUrl?: string;
  replyMarkup?: TelegramInlineKeyboardMarkup;
}): Promise<{ok: boolean; error?: string}> {
  const botToken = cleanServerEnv(process.env.TELEGRAM_BOT_TOKEN);
  const chatId = params.chatId.trim();
  if (!botToken) {
    return {ok: false, error: 'TELEGRAM_BOT_TOKEN is not configured.'};
  }
  if (!isValidTelegramChatId(chatId)) {
    return {ok: false, error: 'Invalid Telegram chat ID.'};
  }

  try {
    // If a raster base64 receipt image was attached, send it via sendPhoto so the recipient sees the receipt right in Telegram
    const imgMatch = params.photoDataUrl?.match(/^data:image\/(png|jpeg|jpg|webp);base64,([a-z0-9+/=\s]+)$/i);
    if (imgMatch) {
      const ext = imgMatch[1].toLowerCase() === 'jpeg' ? 'jpg' : imgMatch[1].toLowerCase();
      const mime = `image/${ext === 'jpg' ? 'jpeg' : ext}`;
      const buffer = Buffer.from(imgMatch[2].replace(/\s+/g, ''), 'base64');
      const form = new FormData();
      form.append('chat_id', chatId);
      form.append('caption', params.text.slice(0, 1000));
      form.append('photo', new Blob([buffer], {type: mime}), `receipt.${ext}`);
      if (params.replyMarkup) {
        form.append('reply_markup', JSON.stringify(params.replyMarkup));
      }

      const photoRes = await fetchTelegramApi(
        `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendPhoto`,
        {
          method: 'POST',
          body: form,
        },
      );
      if (photoRes.ok) {
        return {ok: true};
      }
    }

    const payload: Record<string, unknown> = {
      chat_id: chatId,
      text: params.text.slice(0, 4000),
      disable_web_page_preview: true,
    };
    if (params.replyMarkup) {
      payload.reply_markup = params.replyMarkup;
    }

    const msgRes = await fetchTelegramApi(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`,
      {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload),
      },
    );
    if (!msgRes.ok) {
      const bodyText = await msgRes.text().catch(() => '');
      return {ok: false, error: `Telegram API HTTP ${msgRes.status}${bodyText ? `: ${bodyText.slice(0, 120)}` : ''}`};
    }
    return {ok: true};
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Unknown error';
    const causeCode =
      err && typeof err === 'object' && 'cause' in err && err.cause && typeof err.cause === 'object'
        ? String((err.cause as {code?: unknown}).code || '')
        : '';
    const msg = /fetch failed/i.test(rawMsg)
      ? `Cannot reach api.telegram.org${causeCode ? ` (${causeCode})` : ''}. Check network/DNS or server outbound HTTPS.`
      : rawMsg;
    console.warn('Telegram Bot notification failed:', msg);
    return {ok: false, error: msg};
  }
}

async function sendTelegramBotAlert(params: {
  chatId: string;
  text: string;
  photoDataUrl?: string;
}): Promise<boolean> {
  const result = await sendTelegramBotAlertDetailed(params);
  return result.ok;
}

function buildOwnerOrderTelegramMessage(params: {
  shop: Shop;
  order: Order;
  ownerAdminUrl: string;
  isReceiptUpload?: boolean;
}): {text: string; replyMarkup?: TelegramInlineKeyboardMarkup} {
  const {shop, order, ownerAdminUrl, isReceiptUpload} = params;
  const khrTotal = Math.round(order.total * (shop.exchangeRate || 4100)).toLocaleString('en-US');
  const maxItems = 15;
  const itemLines = order.items.slice(0, maxItems).map((item) => {
    const name = sanitizeTelegramTextLine(item.productName.km || item.productName.en, 80);
    const variant = item.variantName ? ` (${sanitizeTelegramTextLine(item.variantName, 40)})` : '';
    return `• ${name}${variant} × ${item.quantity} = $${item.total.toFixed(2)}`;
  });
  if (order.items.length > maxItems) {
    itemLines.push(`• ... +${order.items.length - maxItems} more item(s)`);
  }

  const methodLabel =
    order.paymentMethod === 'qr'
      ? 'KHQR / Bank QR'
      : order.paymentMethod === 'admin_link'
        ? 'Telegram Admin Link'
        : 'Cash on Delivery (COD)';

  const cleanCustomer = sanitizeTelegramTextLine(order.customerName, 100);
  const cleanPhone = sanitizeTelegramTextLine(order.customerPhone, 40);
  const cleanTg = sanitizeTelegramTextLine(order.customerTelegram, 60);
  const cleanAddress = sanitizeTelegramTextLine(
    [order.deliveryAddress, order.district, order.province].filter(Boolean).join(', '),
    220,
  );
  const cleanNotes = sanitizeTelegramTextLine(order.notes, 180);

  const text = [
    isReceiptUpload
      ? `🧾 វិក្កយបត្រ QR ថ្មី · New QR Receipt`
      : `🛒 ការបញ្ជាទិញថ្មី · New Customer Order`,
    `━━━━━━━━━━━━━━━━━━`,
    `🏪 ${sanitizeTelegramTextLine(shop.name.km, 80)} (${sanitizeTelegramTextLine(shop.name.en, 80)})`,
    `📦 Order: ${order.orderNumber}`,
    `👤 Customer: ${cleanCustomer}`,
    `📞 Phone: ${cleanPhone}`,
    cleanTg ? `💬 Telegram: ${cleanTg}` : '',
    `📍 Address: ${cleanAddress}`,
    ``,
    `🛍️ Items:`,
    ...itemLines,
    `🚚 Shipping (${sanitizeTelegramTextLine(order.shippingMethodName, 60)}): $${order.shippingFee.toFixed(2)}`,
    order.discountAmount > 0 ? `🎟️ Discount: -$${order.discountAmount.toFixed(2)}` : '',
    `💰 Total: $${order.total.toFixed(2)} (${khrTotal} ៛)`,
    `💳 Payment: ${methodLabel} · ${order.paymentStatus}`,
    cleanNotes ? `📝 Note: ${cleanNotes}` : '',
    `👉 Manage Orders: ${ownerAdminUrl}`,
  ]
    .filter(Boolean)
    .join('\n');

  const replyMarkup: TelegramInlineKeyboardMarkup | undefined = ownerAdminUrl.startsWith('https://')
    ? {
        inline_keyboard: [
          [{text: '📦 Open Shop Admin / បើកផ្ទាំងគ្រប់គ្រង', url: ownerAdminUrl}],
        ],
      }
    : undefined;

  return {text, replyMarkup};
}

async function prepareOwnerOrderTelegramClaim(params: {
  shop: Shop;
  orderId: string;
  eventKey: string;
  eventType: string;
}): Promise<{chatId: string} | null> {
  const botToken = cleanServerEnv(process.env.TELEGRAM_BOT_TOKEN);
  if (!botToken || params.shop.autoSendTelegramOrderSummary === false) {
    return null;
  }
  const ownerProfile = db.profiles.find((p) => p.id === params.shop.ownerId);
  const chatId = ownerProfile?.telegramUserId?.trim();
  if (!isValidTelegramChatId(chatId)) {
    return null;
  }
  const claim = await claimTelegramDelivery({
    eventKey: params.eventKey,
    shopId: params.shop.id,
    orderId: params.orderId,
    telegramUserId: chatId,
    eventType: params.eventType,
  });
  if (!claim.claimed) {
    return null;
  }
  return {chatId};
}

async function dispatchOwnerOrderTelegramNotification(params: {
  req: Request;
  shop: Shop;
  order: Order;
  chatId: string;
  eventKey: string;
  isReceiptUpload?: boolean;
}): Promise<boolean> {
  const origin = resolvePublicAppOrigin(params.req);
  const ownerAdminUrl = `${origin}/#/owner`;
  const {text, replyMarkup} = buildOwnerOrderTelegramMessage({
    shop: params.shop,
    order: params.order,
    ownerAdminUrl,
    isReceiptUpload: params.isReceiptUpload,
  });
  const result = await sendTelegramBotAlertDetailed({
    chatId: params.chatId,
    text,
    photoDataUrl: params.order.receiptImageData,
    replyMarkup,
  });
  await updateTelegramDeliveryStatus(
    params.eventKey,
    result.ok ? 'sent' : 'failed',
    result.error,
  );
  return result.ok;
}

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  const jsonParser = express.json({limit: IS_VERCEL ? '4.5mb' : '6mb'});
  app.use((req, res, next) => {
    // If a serverless platform already parsed req.body into an object, do not re-read the consumed stream
    if (
      req.body !== undefined &&
      req.body !== null &&
      typeof req.body === 'object' &&
      !Buffer.isBuffer(req.body)
    ) {
      next();
      return;
    }
    jsonParser(req, res, next);
  });

  // Security headers (preserve iframe embedding in preview without X-Frame-Options)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  const ALLOW_WRITE_WITHOUT_SUPABASE = new Set([
    '/public/coupons/validate',
    '/public/orders/track',
    '/telegram/webhook',
    '/owner/auth/login',
    '/owner/auth/logout',
    '/admin/bootstrap/claim',
    '/admin/auth/verify',
    '/admin/auth/logout',
    '/admin/storage/sync-supabase',
  ]);

  // Ensure DB is initialized and fresh across stateless serverless invocations (Vercel + Supabase)
  app.use('/api', async (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    try {
      const isWrite = req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS';
      await syncDatabaseFromSupabaseIfNeeded(isWrite);

      if (isWrite && !ALLOW_WRITE_WITHOUT_SUPABASE.has(req.path) && !isSupabaseBackendActive()) {
        const diag = getStorageDiagnostics();
        res.status(503).json({
          error: diag.supabaseConfigured
            ? diag.lastError ||
              'Supabase PostgreSQL tables are not ready. Run migrations 006_app_backend_store.sql and 007_relational_sync_tables.sql in Supabase SQL Editor.'
            : 'Supabase database is required (local storage is disabled). Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server.',
        });
        return;
      }

      next();
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // 1. PUBLIC STOREFRONT & CHECKOUT ENDPOINTS (ZERO PII LEAKED)
  // =========================================================================
  app.get('/api/health', (_req, res) => {
    const diag = getStorageDiagnostics();
    res.json({
      ok: true,
      storage: 'supabase',
      supabaseConfigured: diag.supabaseConfigured,
      supabaseConnected: diag.supabaseConnected,
      relationalTablesActive: diag.relationalTablesActive,
      runtime: IS_VERCEL ? 'vercel' : 'node',
    });
  });

  app.get('/api/auth/session', (req, res) => {
    const ownerCand = extractAuthCandidate(req, 'shop_owner');
    const ownerSession = ownerCand.token ? verifySessionToken(ownerCand.token, 'shop_owner') : null;
    const ownerProfile = ownerSession ? db.profiles.find((p) => p.id === ownerSession.sub) : undefined;
    const ownerShop =
      ownerSession && ownerProfile
        ? db.shops.find((s) => s.id === ownerSession.shopId && s.ownerId === ownerProfile.id)
        : undefined;

    if (ownerCand.viaCookie && (!ownerSession || !ownerProfile || !ownerShop)) {
      clearSessionCookie(res, OWNER_SESSION_COOKIE);
    }

    const adminCand = extractAuthCandidate(req, 'super_admin');
    const adminSession = adminCand.token ? verifySessionToken(adminCand.token, 'super_admin') : null;
    if (adminCand.viaCookie && !adminSession) {
      clearSessionCookie(res, ADMIN_SESSION_COOKIE);
    }

    res.json({
      ok: true,
      owner:
        ownerSession && ownerProfile && ownerShop
          ? {
              authenticated: true,
              expiresAt: new Date(ownerSession.exp).toISOString(),
              shopId: ownerShop.id,
              shopSlug: ownerShop.slug,
            }
          : {authenticated: false},
      admin: adminSession
        ? {
            authenticated: true,
            expiresAt: new Date(adminSession.exp).toISOString(),
            actorName: adminSession.actorName,
          }
        : {authenticated: false},
    });
  });

  app.get('/api/public/shops/:slug/status', async (req, res) => {
    if (enforceSubscriptionExpiries()) {
      await persistDb(['subscriptions', 'shops', 'notifications', 'adminLogs']);
    }
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const shop = db.shops.find((s) => s.slug.toLowerCase() === slug);
    if (!shop) {
      res.status(404).json({exists: false});
      return;
    }
    res.json({
      exists: true,
      status: shop.status,
      disabledReason: shop.disabledReason || null,
      name: shop.name,
    });
  });

  app.get('/api/public/bootstrap', async (_req, res) => {
    if (enforceSubscriptionExpiries()) {
      await persistDb(['subscriptions', 'shops', 'notifications', 'adminLogs']);
    }
    const activeShops = db.shops.filter((s) => s.status === 'active').map(sanitizePublicShop);
    const activeShopIds = new Set(activeShops.map((s) => s.id));

    res.json({
      shopTypes: db.shopTypes.filter((st) => st.active),
      plans: db.plans.filter((pl) => pl.active),
      shops: activeShops,
      categories: db.categories.filter((c) => c.active && activeShopIds.has(c.shopId)),
      products: db.products.filter((p) => p.status === 'active' && activeShopIds.has(p.shopId)),
      shippingMethods: db.shippingMethods.filter((m) => m.active && activeShopIds.has(m.shopId)),
      deliveryZones: db.deliveryZones.filter((z) => z.active && activeShopIds.has(z.shopId)),
      banners: db.banners.filter((b) => b.active && activeShopIds.has(b.shopId)),
      systemSettings: sanitizePublicSystemSettings(db.systemSettings),
    });
  });

  app.post('/api/public/coupons/validate', (req, res) => {
    const shopId = typeof req.body?.shopId === 'string' ? req.body.shopId.trim() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const subtotal = Number(req.body?.subtotal || 0);

    if (!shopId || !code) {
      res.status(400).json({valid: false, discountAmount: 0, error: 'Shop ID and coupon code are required.'});
      return;
    }

    const coupon = db.coupons.find((c) => c.shopId === shopId && c.code === code && c.active);
    if (!coupon) {
      res.json({valid: false, discountAmount: 0, error: `Coupon "${code}" is invalid or inactive.`});
      return;
    }
    if (coupon.usedCount >= coupon.maxUses) {
      res.json({valid: false, discountAmount: 0, error: `Coupon "${code}" usage limit reached.`});
      return;
    }
    if (new Date(coupon.expiresAt).getTime() < Date.now()) {
      res.json({valid: false, discountAmount: 0, error: `Coupon "${code}" has expired.`});
      return;
    }
    if (subtotal < coupon.minOrderAmount) {
      res.json({
        valid: false,
        discountAmount: 0,
        error: `Minimum order for "${code}" is $${coupon.minOrderAmount.toFixed(2)}.`,
      });
      return;
    }

    const discountAmount =
      coupon.discountType === 'percentage'
        ? Number(((subtotal * coupon.discountValue) / 100).toFixed(2))
        : Math.min(subtotal, coupon.discountValue);

    res.json({valid: true, discountAmount, code: coupon.code});
  });

  app.post('/api/public/orders', async (req, res) => {
    const body = req.body || {};
    const shopId = typeof body.shopId === 'string' ? body.shopId.trim() : '';
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim().slice(0, 120) : '';
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim().slice(0, 120) : '';
    const customerPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim().slice(0, 40) : '';
    const customerTelegram =
      typeof body.customerTelegram === 'string' ? body.customerTelegram.trim().slice(0, 80) : undefined;
    const deliveryAddress =
      typeof body.deliveryAddress === 'string' ? body.deliveryAddress.trim().slice(0, 300) : '';
    const province = typeof body.province === 'string' ? body.province.trim().slice(0, 80) : '';
    const district = typeof body.district === 'string' ? body.district.trim().slice(0, 80) : '';
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) : undefined;
    const shippingMethodId = typeof body.shippingMethodId === 'string' ? body.shippingMethodId.trim() : '';
    const couponCode = typeof body.couponCode === 'string' ? body.couponCode.trim().toUpperCase() : '';
    const paymentMethod =
      body.paymentMethod === 'cod' || body.paymentMethod === 'admin_link' || body.paymentMethod === 'qr'
        ? body.paymentMethod
        : null;
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (!shopId || !idempotencyKey || !customerName || !customerPhone || !deliveryAddress || !paymentMethod) {
      res.status(400).json({error: 'Missing required order fields.'});
      return;
    }
    if (rawItems.length === 0 || rawItems.length > 50) {
      res.status(400).json({error: 'Order must contain between 1 and 50 line items.'});
      return;
    }

    // Idempotent replay check
    const existingOrder = db.orders.find((o) => o.idempotencyKey === idempotencyKey);
    if (existingOrder) {
      res.json({ok: true, order: existingOrder});
      return;
    }

    if (enforceSubscriptionExpiries()) {
      await persistDb(['subscriptions', 'shops', 'notifications', 'adminLogs']);
    }

    const shop = db.shops.find((s) => s.id === shopId && s.status === 'active');
    if (!shop) {
      res.status(404).json({error: 'This shop is currently closed or unavailable.'});
      return;
    }

    if (paymentMethod === 'cod' && !shop.codEnabled) {
      res.status(400).json({error: 'Direct/COD payment is disabled for this shop.'});
      return;
    }
    if (paymentMethod === 'admin_link' && shop.adminLinkEnabled === false) {
      res.status(400).json({error: 'Send Link to Admin is disabled for this shop.'});
      return;
    }
    if (paymentMethod === 'qr' && !shop.qrEnabled) {
      res.status(400).json({error: 'QR payment is disabled for this shop.'});
      return;
    }

    const receiptImageData = body.receiptImageData
      ? sanitizeImageValue(body.receiptImageData, {allowAssetPath: false, allowExistingSvg: false})
      : undefined;
    if (body.receiptImageData && !receiptImageData) {
      res.status(400).json({error: 'Receipt must be a valid PNG, JPG, or WebP image (max 2MB).'});
      return;
    }

    // Authoritative server-side price, variant & stock validation
    const orderItems: Order['items'] = [];
    const deductions: Array<{productId: string; variantId?: string; quantity: number}> = [];
    let subtotal = 0;

    for (const raw of rawItems) {
      const productId = typeof raw?.productId === 'string' ? raw.productId.trim() : '';
      const variantId = typeof raw?.variantId === 'string' ? raw.variantId.trim() : undefined;
      const quantity = Number.isInteger(raw?.quantity) ? Number(raw.quantity) : 0;

      if (!productId || quantity < 1 || quantity > 999) {
        res.status(400).json({error: 'Invalid order item quantity.'});
        return;
      }

      const serverProduct = db.products.find(
        (p) => p.id === productId && p.shopId === shop.id && p.status === 'active',
      );
      if (!serverProduct) {
        res.status(400).json({error: 'One or more products are no longer available.'});
        return;
      }

      const serverVariant = variantId
        ? serverProduct.variants.find((v) => v.id === variantId)
        : undefined;
      if (variantId && !serverVariant) {
        res.status(400).json({error: `Variant for ${serverProduct.name.en} was not found.`});
        return;
      }

      const availableStock = serverVariant ? serverVariant.stock : serverProduct.stock;
      if (quantity > availableStock) {
        res.status(409).json({
          error: `Insufficient stock for ${serverProduct.name.en} (only ${availableStock} left).`,
        });
        return;
      }

      const unitPrice = serverVariant
        ? serverVariant.price
        : (serverProduct.salePrice ?? serverProduct.regularPrice);
      const lineTotal = Number((unitPrice * quantity).toFixed(2));
      subtotal += lineTotal;

      orderItems.push({
        id: `oi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: serverProduct.id,
        variantId: serverVariant?.id,
        productName: serverProduct.name,
        variantName: serverVariant?.name,
        sku: serverVariant?.sku || serverProduct.sku,
        unitPrice,
        quantity,
        discount: 0,
        total: lineTotal,
      });
      deductions.push({productId: serverProduct.id, variantId: serverVariant?.id, quantity});
    }

    const shipMethod = db.shippingMethods.find(
      (m) => m.id === shippingMethodId && m.shopId === shop.id && m.active,
    );
    const zoneMatch = db.deliveryZones.find(
      (z) => z.shopId === shop.id && z.district === district && z.active,
    );
    const shippingFee = shipMethod?.type === 'pickup' ? 0 : (zoneMatch?.fee ?? shipMethod?.baseFee ?? 0);

    let discountAmount = 0;
    let appliedCoupon: Coupon | undefined;
    if (couponCode) {
      appliedCoupon = db.coupons.find(
        (c) => c.shopId === shop.id && c.code === couponCode && c.active,
      );
      if (!appliedCoupon) {
        res.status(400).json({error: `Coupon "${couponCode}" is invalid or inactive.`});
        return;
      }
      if (appliedCoupon.usedCount >= appliedCoupon.maxUses) {
        res.status(400).json({error: `Coupon "${couponCode}" usage limit reached.`});
        return;
      }
      if (new Date(appliedCoupon.expiresAt).getTime() < Date.now()) {
        res.status(400).json({error: `Coupon "${couponCode}" has expired.`});
        return;
      }
      if (subtotal < appliedCoupon.minOrderAmount) {
        res.status(400).json({
          error: `Minimum order for "${couponCode}" is $${appliedCoupon.minOrderAmount.toFixed(2)}.`,
        });
        return;
      }
      discountAmount =
        appliedCoupon.discountType === 'percentage'
          ? Number(((subtotal * appliedCoupon.discountValue) / 100).toFixed(2))
          : Math.min(subtotal, appliedCoupon.discountValue);
    }

    const total = Number(Math.max(0, subtotal + shippingFee - discountAmount).toFixed(2));
    const prefix = (shop.logoText || 'ORD').toUpperCase();
    const orderNumber = `${prefix}-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
    const trackingToken = `TRK-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const now = new Date().toISOString();

    // Atomic stock deduction & movement ledger
    for (const d of deductions) {
      const prod = db.products.find((p) => p.id === d.productId);
      if (!prod) continue;
      if (d.variantId) {
        prod.variants = prod.variants.map((v) =>
          v.id === d.variantId ? {...v, stock: v.stock - d.quantity} : v,
        );
        prod.stock = prod.variants.reduce((sum, v) => sum + v.stock, 0);
      } else {
        prod.stock = prod.stock - d.quantity;
      }
      prod.updatedAt = now;

      const movement: StockMovement = {
        id: `sm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        shopId: shop.id,
        productId: prod.id,
        productName: prod.name.en,
        variantId: d.variantId,
        variantName: prod.variants.find((v) => v.id === d.variantId)?.name,
        movementType: 'order_deduction',
        quantity: -d.quantity,
        reference: orderNumber,
        createdBy: 'Guest Checkout',
        createdAt: now,
      };
      db.stockMovements.unshift(movement);
    }

    if (appliedCoupon) {
      appliedCoupon.usedCount += 1;
    }

    const paymentStatus: Order['paymentStatus'] =
      paymentMethod === 'qr' && receiptImageData ? 'Pending Verification' : 'Unpaid';

    const newOrder: Order = {
      id: `ord-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      shopId: shop.id,
      orderNumber,
      trackingToken,
      customerName,
      customerPhone,
      customerTelegram: customerTelegram || undefined,
      deliveryAddress,
      province: province || 'Phnom Penh',
      district: district || 'Phnom Penh',
      notes,
      shippingMethodId: shipMethod?.id || shippingMethodId,
      shippingMethodName: shipMethod?.name.en || 'Delivery',
      couponCode: appliedCoupon?.code,
      subtotal: Number(subtotal.toFixed(2)),
      shippingFee,
      discountAmount,
      total,
      status: 'Pending',
      paymentMethod,
      paymentStatus,
      receiptImageData,
      receiptUploadedAt: receiptImageData ? now : undefined,
      idempotencyKey,
      items: orderItems,
      history: [
        {
          id: `h-${Date.now()}`,
          fromStatus: 'Created',
          toStatus: 'Pending',
          changedBy: 'Guest Checkout',
          note:
            paymentMethod === 'qr'
              ? receiptImageData
                ? 'Order placed with QR receipt pending owner verification'
                : 'Order placed with QR payment awaiting receipt upload'
              : paymentMethod === 'admin_link'
                ? 'Order created with shareable items link for Admin confirmation'
                : 'Direct purchase (COD) order placed (Unpaid)',
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    db.orders.unshift(newOrder);

    const existingCust = db.customers.find(
      (c) => c.shopId === shop.id && c.phone === customerPhone,
    );
    if (existingCust) {
      existingCust.ordersCount += 1;
      existingCust.totalSpent = Number((existingCust.totalSpent + total).toFixed(2));
      existingCust.lastOrderAt = now;
    } else {
      db.customers.unshift({
        id: `cust-${Date.now()}`,
        shopId: shop.id,
        name: customerName,
        phone: customerPhone,
        province: province || 'Phnom Penh',
        district: district || 'Phnom Penh',
        address: deliveryAddress,
        ordersCount: 1,
        totalSpent: total,
        lastOrderAt: now,
      });
    }

    const originHeader = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    const paymentLinkUrl = `${originHeader}/#/shop/${encodeURIComponent(shop.slug)}/order/${encodeURIComponent(newOrder.orderNumber)}?token=${encodeURIComponent(newOrder.trackingToken)}&pay=1`;
    const telegramMessage = buildCustomerPaymentMessage(shop, newOrder, paymentLinkUrl);
    const cleanCustomerTg = (customerTelegram || '')
      .trim()
      .replace(/^@/, '')
      .replace(/^https?:\/\/t\.me\//i, '')
      .replace(/[^a-zA-Z0-9_]/g, '');
    const telegramHref = cleanCustomerTg
      ? `https://t.me/${encodeURIComponent(cleanCustomerTg)}?text=${encodeURIComponent(telegramMessage)}`
      : `https://t.me/share/url?url=${encodeURIComponent(paymentLinkUrl)}&text=${encodeURIComponent(telegramMessage)}`;

    db.notifications.unshift({
      id: `notif-${Date.now()}`,
      shopId: shop.id,
      channel: 'in_app',
      type: receiptImageData ? 'receipt_uploaded' : 'new_order',
      title: {
        km: receiptImageData ? `វិក្កយបត្រថ្មី · ${orderNumber}` : `ការបញ្ជាទិញថ្មី · ${orderNumber}`,
        en: receiptImageData ? `New QR Receipt · ${orderNumber}` : `New Order · ${orderNumber}`,
      },
      message: {
        km: `${customerName} បានបញ្ជាទិញសរុប $${total.toFixed(2)}`,
        en: `${customerName} placed an order totaling $${total.toFixed(2)}`,
      },
      read: false,
      eventKey: `new_order:${newOrder.id}`,
      orderId: newOrder.id,
      createdAt: now,
    });

    if (shop.autoSendTelegramOrderSummary !== false) {
      db.notifications.unshift({
        id: `notif-tg-${Date.now()}`,
        shopId: shop.id,
        channel: 'telegram',
        type: 'new_order',
        title: {
          km: `ផ្ញើ Link បង់ប្រាក់តាម Telegram · ${orderNumber}`,
          en: `Send Telegram Payment Link · ${orderNumber}`,
        },
        message: {
          km: `បញ្ជីទំនិញ និង Link បង់ប្រាក់ផ្ទាល់សម្រាប់ ${customerName} រួចរាល់`,
          en: `Direct payment link & item summary ready for ${customerName}`,
        },
        read: false,
        eventKey: `tg_dispatch:${newOrder.id}`,
        orderId: newOrder.id,
        actionUrl: telegramHref,
        actionPayload: telegramMessage,
        createdAt: now,
      });
    }

    const ownerOrderEventKey = `tg_owner_new_order:${newOrder.id}`;
    const ownerTelegramClaim = await prepareOwnerOrderTelegramClaim({
      shop,
      orderId: newOrder.id,
      eventKey: ownerOrderEventKey,
      eventType: receiptImageData ? 'new_order_with_receipt' : 'new_order',
    });

    await persistDb();

    const ownerTelegramNotified = ownerTelegramClaim
      ? await dispatchOwnerOrderTelegramNotification({
          req,
          shop,
          order: newOrder,
          chatId: ownerTelegramClaim.chatId,
          eventKey: ownerOrderEventKey,
          isReceiptUpload: false,
        })
      : false;

    res.status(201).json({ok: true, order: newOrder, ownerTelegramNotified});
  });

  app.post('/api/public/orders/track', (req, res) => {
    const ip = getClientIp(req);
    if (isPublicTrackRateLimited(ip)) {
      res.status(429).json({
        ok: false,
        error: 'Rate limit exceeded. Please wait a moment before tracking again.',
      });
      return;
    }

    const shopSlug = typeof req.body?.shopSlug === 'string' ? req.body.shopSlug.trim() : '';
    const orderNumber = typeof req.body?.orderNumber === 'string' ? req.body.orderNumber.trim() : '';
    const phoneOrToken = typeof req.body?.phoneOrToken === 'string' ? req.body.phoneOrToken.trim() : '';

    const shop = db.shops.find((s) => s.slug === shopSlug);
    if (!shop) {
      res.status(404).json({ok: false, error: 'Shop not found.'});
      return;
    }

    const cleanPhone = phoneOrToken.replace(/\s+/g, '');
    const match = db.orders.find(
      (o) =>
        o.shopId === shop.id &&
        o.orderNumber.toLowerCase() === orderNumber.toLowerCase() &&
        (safeEqualStrings(o.customerPhone.replace(/\s+/g, ''), cleanPhone) ||
          safeEqualStrings(o.trackingToken.toLowerCase(), phoneOrToken.toLowerCase())),
    );

    if (!match) {
      res.status(404).json({
        ok: false,
        error: 'No matching order found. Check order number and phone or tracking token.',
      });
      return;
    }

    res.json({
      ok: true,
      summary: {
        orderNumber: match.orderNumber,
        shopName: shop.name,
        status: match.status,
        paymentStatus: match.paymentStatus,
        createdAt: match.createdAt,
        itemsSummary: match.items.map((i) => `${i.quantity}x ${i.productName.en}`).join(', '),
        total: match.total,
        currency: shop.currency,
        exchangeRate: shop.exchangeRate,
      },
    });
  });

  app.get('/api/public/orders/by-token', (req, res) => {
    const ip = getClientIp(req);
    if (isPublicTrackRateLimited(ip)) {
      res.status(429).json({error: 'Too many requests. Please wait a moment.'});
      return;
    }

    const shopSlug = typeof req.query.shopSlug === 'string' ? req.query.shopSlug.trim() : '';
    const orderNumber = typeof req.query.orderNumber === 'string' ? req.query.orderNumber.trim() : '';
    const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';

    const shop = db.shops.find((s) => s.slug === shopSlug && s.status === 'active');
    if (!shop) {
      res.status(404).json({error: 'Shop not found.'});
      return;
    }
    if (!orderNumber || !token) {
      res.status(400).json({error: 'Order number and verification token are required.'});
      return;
    }

    const match = db.orders.find(
      (o) =>
        o.shopId === shop.id &&
        o.orderNumber.toLowerCase() === orderNumber.toLowerCase() &&
        safeEqualStrings(o.trackingToken.toLowerCase(), token.toLowerCase()),
    );
    if (!match) {
      res.status(404).json({error: 'Invalid order number or token.'});
      return;
    }

    res.json({
      ok: true,
      order: {
        ...match,
        receiptImageData: sanitizeImageValue(match.receiptImageData, {
          allowAssetPath: false,
          allowExistingSvg: true,
        }),
      },
      shop: sanitizePublicShop(shop),
    });
  });

  app.post('/api/public/orders/upload-receipt', async (req, res) => {
    const shopSlug = typeof req.body?.shopSlug === 'string' ? req.body.shopSlug.trim() : '';
    const orderNumber = typeof req.body?.orderNumber === 'string' ? req.body.orderNumber.trim() : '';
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const receiptImageData = sanitizeImageValue(req.body?.receiptImageData, {
      allowAssetPath: false,
      allowExistingSvg: false,
    });

    if (!shopSlug || !orderNumber || !token) {
      res.status(400).json({error: 'Order reference and tracking token are required.'});
      return;
    }
    if (!receiptImageData) {
      res.status(400).json({error: 'Receipt must be a valid PNG, JPG, or WebP image (max 2MB).'});
      return;
    }

    const shop = db.shops.find((s) => s.slug === shopSlug && s.status === 'active');
    if (!shop) {
      res.status(404).json({error: 'Shop not found.'});
      return;
    }

    const order = db.orders.find(
      (o) =>
        o.shopId === shop.id &&
        o.orderNumber.toLowerCase() === orderNumber.toLowerCase() &&
        safeEqualStrings(o.trackingToken.toLowerCase(), token.toLowerCase()),
    );
    if (!order) {
      res.status(404).json({error: 'Invalid order number or verification token.'});
      return;
    }

    const now = new Date().toISOString();
    order.paymentMethod = 'qr';
    order.paymentStatus = 'Pending Verification';
    order.receiptImageData = receiptImageData;
    order.receiptUploadedAt = now;
    order.updatedAt = now;
    order.history.push({
      id: `h-${Date.now()}`,
      fromStatus: order.status,
      toStatus: order.status,
      changedBy: 'Customer Payment Link',
      note: 'Customer uploaded QR payment receipt via direct payment link',
      createdAt: now,
    });

    db.notifications.unshift({
      id: `notif-rcp-${Date.now()}`,
      shopId: shop.id,
      channel: 'in_app',
      type: 'receipt_uploaded',
      title: {
        km: `វិក្កយបត្រ QR ថ្មី · ${order.orderNumber}`,
        en: `Receipt Uploaded · ${order.orderNumber}`,
      },
      message: {
        km: `${order.customerName} បានផ្ទុកឡើងវិក្កយបត្របង់ប្រាក់។`,
        en: `${order.customerName} uploaded a QR payment receipt.`,
      },
      read: false,
      eventKey: `receipt:${order.id}:${Date.now()}`,
      orderId: order.id,
      createdAt: now,
    });

    const receiptEventKey = `tg_owner_receipt:${order.id}:${now}`;
    const ownerReceiptClaim = await prepareOwnerOrderTelegramClaim({
      shop,
      orderId: order.id,
      eventKey: receiptEventKey,
      eventType: 'receipt_uploaded',
    });

    await persistDb();

    const ownerTelegramNotified = ownerReceiptClaim
      ? await dispatchOwnerOrderTelegramNotification({
          req,
          shop,
          order,
          chatId: ownerReceiptClaim.chatId,
          eventKey: receiptEventKey,
          isReceiptUpload: true,
        })
      : false;

    res.json({ok: true, order, ownerTelegramNotified});
  });

  // =========================================================================
  // 2. SHOP OWNER AUTHENTICATION & ONE-TIME TELEGRAM AUTO-SETUP ENDPOINTS
  // =========================================================================
  app.post('/api/owner/auth/telegram-webapp', async (req, res) => {
    const botToken = cleanServerEnv(process.env.TELEGRAM_BOT_TOKEN);
    if (!botToken) {
      res.status(503).json({
        code: 'TELEGRAM_BOT_TOKEN_MISSING',
        error: 'Telegram Mini App signature verification requires TELEGRAM_BOT_TOKEN on server.',
      });
      return;
    }

    const initData = typeof req.body?.initData === 'string' ? req.body.initData : '';
    const checkOnly = req.body?.checkOnly === true;
    const verified = verifyTelegramWebAppInitData(initData, botToken);
    if (!verified.ok) {
      res.status(401).json({error: verified.error});
      return;
    }

    const existingProfile = db.profiles.find((p) => p.telegramUserId === verified.user.id);
    const existingShop = existingProfile
      ? db.shops.find((s) => s.ownerId === existingProfile.id)
      : undefined;

    if (checkOnly && (!existingProfile || !existingShop)) {
      res.json({
        ok: true,
        alreadyBound: false,
        user: verified.user,
      });
      return;
    }

    let profile = existingProfile;
    if (!profile) {
      const cleanUser =
        (verified.user.username || `tg_${verified.user.id}`)
          .replace(/^@/, '')
          .replace(/[^a-zA-Z0-9_]/g, '_')
          .toLowerCase() || `tg_${verified.user.id.slice(-6)}`;
      profile = {
        id: `prof-${Date.now()}`,
        telegramUserId: verified.user.id,
        username: cleanUser,
        firstName: verified.user.firstName,
        lastName: verified.user.lastName,
        role: 'shop_owner',
        createdAt: new Date().toISOString(),
      };
      db.profiles.push(profile);
    }

    let shop = db.shops.find((s) => s.ownerId === profile!.id);
    let isNewShop = false;
    if (!shop) {
      const shopTypeSlug =
        typeof req.body?.shopTypeSlug === 'string' &&
        db.shopTypes.some((st) => st.slug === req.body.shopTypeSlug && st.active)
          ? (req.body.shopTypeSlug as Shop['shopTypeSlug'])
          : 'coffee';
      const created = createAutoShopRecord({profile, shopTypeSlug});
      shop = created.shop;
      isNewShop = true;
    }

    await persistDb();
    const expiresAt = Date.now() + OWNER_TOKEN_TTL_MS;
    const token = signSessionToken({
      sub: profile.id,
      actorName: `${profile.firstName} ${profile.lastName || ''}`.trim(),
      role: 'shop_owner',
      shopId: shop.id,
      telegramUserId: profile.telegramUserId,
      iat: Date.now(),
      exp: expiresAt,
      jti: crypto.randomUUID(),
    });
    setSessionCookie(res, OWNER_SESSION_COOKIE, token, OWNER_COOKIE_MAX_AGE_SEC);

    res.json({
      ok: true,
      token,
      expiresAt: new Date(expiresAt).toISOString(),
      profile,
      shop: sanitizePublicShop(shop),
      user: verified.user,
      isNewShop,
      alreadyBound: !isNewShop,
    });
  });

  app.post('/api/owner/auth/auto-create-shop', async (req, res) => {
    const ip = getClientIp(req);
    if (isAuthRateLimited(ip)) {
      res.status(429).json({error: 'Too many attempts. Wait 5 minutes before trying again.'});
      return;
    }

    const body = req.body || {};
    const tgId =
      typeof body.telegramUserId === 'string'
        ? body.telegramUserId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)
        : '';
    const rawUsername = typeof body.username === 'string' ? body.username.trim() : '';
    const cleanUserBase = rawUsername
      .replace(/^@/, '')
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .toLowerCase();

    if (!tgId || !cleanUserBase) {
      res.status(400).json({
        error: 'Both Telegram User ID and Telegram @username are required for one-time bot setup.',
      });
      return;
    }

    const firstName =
      typeof body.firstName === 'string' && body.firstName.trim()
        ? body.firstName.trim().slice(0, 60)
        : cleanUserBase;
    const lastName = typeof body.lastName === 'string' ? body.lastName.trim().slice(0, 60) : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 30) : '';

    const suppliedPasscode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (suppliedPasscode && (suppliedPasscode.length < 6 || suppliedPasscode.length > 128)) {
      res.status(400).json({error: 'Access passcode must be between 6 and 128 characters.'});
      return;
    }

    // Strict 1-time use: 1 Telegram User ID / 1 Telegram account = 1 Shop
    const existingByTg = db.profiles.find(
      (p) => p.telegramUserId === tgId || p.username.toLowerCase() === cleanUserBase,
    );
    if (existingByTg) {
      res.status(409).json({
        error: `Telegram ID / @${existingByTg.username} can only be used once to create a shop. Sign in via Shop Owner Admin with @${existingByTg.username} and your passcode.`,
      });
      return;
    }

    const generatedCode = suppliedPasscode ? undefined : generateRecoveryPasscode();
    const secretToHash = suppliedPasscode || generatedCode!;
    const {saltHex, hashHex} = hashSecretScrypt(secretToHash);

    const profile: Profile = {
      id: `prof-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      telegramUserId: tgId,
      username: cleanUserBase,
      firstName,
      lastName: lastName || undefined,
      phone,
      role: 'shop_owner',
      createdAt: new Date().toISOString(),
    };

    db.profiles.push(profile);
    db.ownerCredentials[profile.id] = {
      saltHex,
      hashHex,
      updatedAt: new Date().toISOString(),
    };

    const shopTypeSlug =
      typeof body.shopTypeSlug === 'string' &&
      db.shopTypes.some((st) => st.slug === body.shopTypeSlug)
        ? (body.shopTypeSlug as Shop['shopTypeSlug'])
        : 'coffee';

    const {shop} = createAutoShopRecord({profile, shopTypeSlug});
    await persistDb();
    clearAuthFailures(ip);

    const expiresAt = Date.now() + OWNER_TOKEN_TTL_MS;
    const token = signSessionToken({
      sub: profile.id,
      actorName: `${profile.firstName} ${profile.lastName || ''}`.trim(),
      role: 'shop_owner',
      shopId: shop.id,
      telegramUserId: profile.telegramUserId,
      iat: Date.now(),
      exp: expiresAt,
      jti: crypto.randomUUID(),
    });
    setSessionCookie(res, OWNER_SESSION_COOKIE, token, OWNER_COOKIE_MAX_AGE_SEC);

    res.status(201).json({
      ok: true,
      token,
      expiresAt: new Date(expiresAt).toISOString(),
      profile,
      shop: sanitizePublicShop(shop),
      recoveryCode: generatedCode,
      isNewShop: true,
    });
  });

  app.post('/api/owner/auth/create-shop-wizard', async (req, res) => {
    const ip = getClientIp(req);
    if (isAuthRateLimited(ip)) {
      res.status(429).json({error: 'Too many attempts. Wait 5 minutes before trying again.'});
      return;
    }

    const body = req.body || {};
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (passcode.length < 6 || passcode.length > 128) {
      res.status(400).json({error: 'Please choose an access passcode (6–128 characters).'});
      return;
    }

    const rawUsername = typeof body.username === 'string' ? body.username.trim() : '';
    const firstName = typeof body.firstName === 'string' ? body.firstName.trim().slice(0, 60) : '';
    const lastName = typeof body.lastName === 'string' ? body.lastName.trim().slice(0, 60) : '';
    const tgId = typeof body.telegramUserId === 'string' ? body.telegramUserId.trim().slice(0, 40) : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 30) : '';
    const shopInput = body.shop || {};
    const cleanSlug = slugify(typeof shopInput.slug === 'string' ? shopInput.slug : '');

    if (!firstName || !rawUsername || !tgId || !cleanSlug) {
      res.status(400).json({error: 'Telegram account info and unique shop slug are required.'});
      return;
    }
    const cleanUsername = rawUsername.replace(/^@/, '').replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();

    if (db.profiles.some((p) => p.telegramUserId === tgId || p.username.toLowerCase() === cleanUsername)) {
      res.status(409).json({error: 'That Telegram user or username is already registered.'});
      return;
    }
    if (db.shops.some((s) => s.slug === cleanSlug)) {
      res.status(409).json({error: `Slug "${cleanSlug}" is already taken.`});
      return;
    }

    const {saltHex, hashHex} = hashSecretScrypt(passcode);
    const profile: Profile = {
      id: `prof-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      telegramUserId: tgId,
      username: cleanUsername,
      firstName,
      lastName: lastName || undefined,
      phone,
      role: 'shop_owner',
      createdAt: new Date().toISOString(),
    };
    db.profiles.push(profile);
    db.ownerCredentials[profile.id] = {saltHex, hashHex, updatedAt: new Date().toISOString()};

    const shopId = `shop-${Date.now()}`;
    const subId = `sub-${Date.now()}`;
    const now = new Date().toISOString();
    const newShop: Shop = {
      id: shopId,
      ownerId: profile.id,
      shopTypeSlug: db.shopTypes.some((st) => st.slug === shopInput.shopTypeSlug)
        ? shopInput.shopTypeSlug
        : 'coffee',
      slug: cleanSlug,
      name: {
        km: String(shopInput.name?.km || `${firstName}'s Shop`).slice(0, 120),
        en: String(shopInput.name?.en || `${firstName}'s Shop`).slice(0, 120),
      },
      description: {
        km: String(shopInput.description?.km || '').slice(0, 400),
        en: String(shopInput.description?.en || '').slice(0, 400),
      },
      logoText: String(shopInput.logoText || 'SM').slice(0, 3).toUpperCase(),
      bannerUrl: sanitizeImageValue(shopInput.bannerUrl, {allowAssetPath: true, allowExistingSvg: false}),
      defaultLanguage: shopInput.defaultLanguage === 'en' ? 'en' : 'km',
      currency: shopInput.currency === 'KHR' ? 'KHR' : 'USD',
      exchangeRate: Math.max(100, Number(shopInput.exchangeRate) || 4100),
      status: 'active',
      phone: String(shopInput.phone || phone || '').slice(0, 30),
      telegramHandle: String(shopInput.telegramHandle || `@${cleanUsername}`).slice(0, 60),
      address: String(shopInput.address || '').slice(0, 200),
      paymentQrAccountName: String(shopInput.paymentQrAccountName || firstName.toUpperCase()).slice(0, 80),
      paymentQrBankName: String(shopInput.paymentQrBankName || 'ABA / Bakong KHQR').slice(0, 80),
      paymentQrPayload: `KHQR:${cleanSlug}:${phone || tgId}`,
      paymentQrImageUrl: sanitizeImageValue(shopInput.paymentQrImageUrl, {
        allowAssetPath: true,
        allowExistingSvg: false,
      }),
      adminOrderLink: sanitizeExternalUrl(shopInput.adminOrderLink) || `https://t.me/${cleanUsername}`,
      codEnabled: shopInput.codEnabled !== false,
      adminLinkEnabled: shopInput.adminLinkEnabled !== false,
      qrEnabled: shopInput.qrEnabled !== false,
      autoSendTelegramOrderSummary: shopInput.autoSendTelegramOrderSummary !== false,
      subscriptionId: subId,
      createdAt: now,
    };

    const trialDays = Math.max(1, Number(db.systemSettings.freeTrialDays) || 14);
    db.shops.push(newShop);
    db.subscriptions.push({
      id: subId,
      shopId,
      planId: 'plan-free',
      status: 'active',
      isTrial: true,
      startsAt: now,
      endsAt: new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000).toISOString(),
    });
    db.shippingMethods.push(
      {
        id: `ship-pickup-${shopId}`,
        shopId,
        type: 'pickup',
        name: {km: 'មកទទួលនៅហាងផ្ទាល់', en: 'In-Store Pickup'},
        baseFee: 0,
        notes: 'Pickup at shop counter',
        active: true,
      },
      {
        id: `ship-local-${shopId}`,
        shopId,
        type: 'local_delivery',
        name: {km: 'ដឹកជញ្ជូនក្នុងក្រុង', en: 'Local Delivery'},
        baseFee: 1.5,
        notes: 'Same-day local rider',
        active: true,
      },
    );
    db.categories.push({
      id: `cat-auto-${shopId}`,
      shopId,
      name: {km: 'ទំនិញទូទៅ', en: 'General Items'},
      sortOrder: 1,
      active: true,
    });

    await persistDb();
    clearAuthFailures(ip);

    const expiresAt = Date.now() + OWNER_TOKEN_TTL_MS;
    const token = signSessionToken({
      sub: profile.id,
      actorName: `${profile.firstName} ${profile.lastName || ''}`.trim(),
      role: 'shop_owner',
      shopId: newShop.id,
      telegramUserId: profile.telegramUserId,
      iat: Date.now(),
      exp: expiresAt,
      jti: crypto.randomUUID(),
    });
    setSessionCookie(res, OWNER_SESSION_COOKIE, token, OWNER_COOKIE_MAX_AGE_SEC);

    res.status(201).json({
      ok: true,
      token,
      expiresAt: new Date(expiresAt).toISOString(),
      profile,
      shop: sanitizePublicShop(newShop),
    });
  });

  app.post('/api/owner/auth/login', (req, res) => {
    const ip = getClientIp(req);
    if (isAuthRateLimited(ip)) {
      res.status(429).json({error: 'Too many failed login attempts. Wait 5 minutes and try again.'});
      return;
    }

    const usernameRaw = typeof req.body?.username === 'string' ? req.body.username.trim().replace(/^@/, '') : '';
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!usernameRaw || !passcode) {
      res.status(400).json({error: 'Username and passcode are required.'});
      return;
    }

    const profile = db.profiles.find(
      (p) =>
        p.role === 'shop_owner' &&
        (p.username.toLowerCase() === usernameRaw.toLowerCase() || p.telegramUserId === usernameRaw),
    );
    const cred = profile ? db.ownerCredentials[profile.id] : undefined;
    const shop = profile ? db.shops.find((s) => s.ownerId === profile.id) : undefined;

    if (!profile || !shop || !cred) {
      recordAuthFailure(ip);
      res.status(401).json({
        error: 'Invalid merchant username or passcode.',
      });
      return;
    }

    const candidate = hashSecretScrypt(passcode, cred.saltHex);
    if (!safeEqualHex(candidate.hashHex, cred.hashHex)) {
      recordAuthFailure(ip);
      res.status(401).json({error: 'Invalid merchant username or passcode.'});
      return;
    }

    clearAuthFailures(ip);
    const expiresAt = Date.now() + OWNER_TOKEN_TTL_MS;
    const token = signSessionToken({
      sub: profile.id,
      actorName: `${profile.firstName} ${profile.lastName || ''}`.trim(),
      role: 'shop_owner',
      shopId: shop.id,
      telegramUserId: profile.telegramUserId,
      iat: Date.now(),
      exp: expiresAt,
      jti: crypto.randomUUID(),
    });
    setSessionCookie(res, OWNER_SESSION_COOKIE, token, OWNER_COOKIE_MAX_AGE_SEC);

    res.json({
      ok: true,
      token,
      expiresAt: new Date(expiresAt).toISOString(),
      profile,
      shop: sanitizePublicShop(shop),
    });
  });

  app.post('/api/owner/auth/change-password', requireShopOwnerBearer, async (req, res) => {
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const currentPasscode = typeof req.body?.currentPasscode === 'string' ? req.body.currentPasscode.trim() : '';
    const newPasscode = typeof req.body?.newPasscode === 'string' ? req.body.newPasscode.trim() : '';

    if (newPasscode.length < 6 || newPasscode.length > 128) {
      res.status(400).json({error: 'New passcode must be between 6 and 128 characters.'});
      return;
    }

    const existingCred = db.ownerCredentials[session.sub];
    if (existingCred) {
      if (!currentPasscode) {
        res.status(400).json({error: 'Current passcode is required.'});
        return;
      }
      const check = hashSecretScrypt(currentPasscode, existingCred.saltHex);
      if (!safeEqualHex(check.hashHex, existingCred.hashHex)) {
        res.status(401).json({error: 'Current passcode is incorrect.'});
        return;
      }
    }

    const {saltHex, hashHex} = hashSecretScrypt(newPasscode);
    db.ownerCredentials[session.sub] = {
      saltHex,
      hashHex,
      updatedAt: new Date().toISOString(),
    };
    await persistDb();
    res.json({ok: true});
  });

  app.post('/api/owner/auth/logout', (req, res) => {
    const {token, viaCookie} = extractAuthCandidate(req, 'shop_owner');
    if (viaCookie && !isTrustedCookieMutationRequest(req)) {
      res.status(403).json({error: 'Invalid request origin.'});
      return;
    }
    const session = token ? verifySessionToken(token, 'shop_owner') : null;
    if (session?.jti) {
      revokeTokenId(session.jti, session.exp);
    }
    clearSessionCookie(res, OWNER_SESSION_COOKIE);
    res.json({ok: true});
  });

  // =========================================================================
  // 3. PROTECTED SHOP OWNER WORKSPACE ENDPOINTS (STRICT TENANT ISOLATION)
  // =========================================================================
  app.get('/api/owner/workspace', requireShopOwnerBearer, async (req, res) => {
    if (enforceSubscriptionExpiries()) {
      await persistDb(['subscriptions', 'shops', 'notifications', 'adminLogs']);
    }
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const profile = db.profiles.find((p) => p.id === session.sub);
    const shop = db.shops.find((s) => s.id === session.shopId && s.ownerId === session.sub);
    if (!profile || !shop) {
      res.status(404).json({error: 'Owner shop not found.'});
      return;
    }

    res.json({
      profile,
      shop: sanitizePublicShop(shop),
      categories: db.categories.filter((c) => c.shopId === shop.id),
      products: db.products.filter((p) => p.shopId === shop.id),
      stockMovements: db.stockMovements.filter((m) => m.shopId === shop.id),
      customers: db.customers.filter((c) => c.shopId === shop.id),
      shippingMethods: db.shippingMethods.filter((m) => m.shopId === shop.id),
      deliveryZones: db.deliveryZones.filter((z) => z.shopId === shop.id),
      coupons: db.coupons.filter((c) => c.shopId === shop.id),
      banners: db.banners.filter((b) => b.shopId === shop.id),
      orders: db.orders.filter((o) => o.shopId === shop.id),
      notifications: db.notifications.filter((n) => n.shopId === shop.id),
      subscription: db.subscriptions.find((s) => s.shopId === shop.id) || null,
      platformPayments: db.platformPayments.filter((p) => p.shopId === shop.id),
      tickets: db.tickets.filter((t) => t.shopId === shop.id),
    });
  });

  app.patch('/api/owner/shop', requireShopOwnerBearer, async (req, res) => {
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const shop = db.shops.find((s) => s.id === session.shopId && s.ownerId === session.sub);
    if (!shop) {
      res.status(404).json({error: 'Shop not found.'});
      return;
    }

    const patch = req.body || {};
    if (typeof patch.slug === 'string') {
      const normalized = slugify(patch.slug);
      if (!normalized) {
        res.status(400).json({error: 'Slug cannot be empty.'});
        return;
      }
      if (db.shops.some((s) => s.id !== shop.id && s.slug === normalized)) {
        res.status(409).json({error: 'That shop slug is already in use.'});
        return;
      }
      shop.slug = normalized;
    }
    if (typeof patch.shopTypeSlug === 'string' && db.shopTypes.some((st) => st.slug === patch.shopTypeSlug)) {
      shop.shopTypeSlug = patch.shopTypeSlug;
    }
    if (patch.name && typeof patch.name === 'object') {
      shop.name = {
        km: String(patch.name.km ?? shop.name.km).trim().slice(0, 120),
        en: String(patch.name.en ?? shop.name.en).trim().slice(0, 120),
      };
    }
    if (patch.description && typeof patch.description === 'object') {
      shop.description = {
        km: String(patch.description.km ?? shop.description.km).trim().slice(0, 400),
        en: String(patch.description.en ?? shop.description.en).trim().slice(0, 400),
      };
    }
    if (typeof patch.logoText === 'string') {
      shop.logoText = patch.logoText.trim().slice(0, 3).toUpperCase() || shop.logoText;
    }
    if ('bannerUrl' in patch) {
      shop.bannerUrl = patch.bannerUrl
        ? sanitizeImageValue(patch.bannerUrl, {allowAssetPath: true, allowExistingSvg: false})
        : undefined;
    }
    if (patch.defaultLanguage === 'km' || patch.defaultLanguage === 'en') {
      shop.defaultLanguage = patch.defaultLanguage;
    }
    if (patch.currency === 'USD' || patch.currency === 'KHR') {
      shop.currency = patch.currency;
    }
    if (typeof patch.exchangeRate === 'number' && patch.exchangeRate > 0) {
      shop.exchangeRate = patch.exchangeRate;
    }
    if (typeof patch.phone === 'string') shop.phone = patch.phone.trim().slice(0, 40);
    if (typeof patch.telegramHandle === 'string') shop.telegramHandle = patch.telegramHandle.trim().slice(0, 60);
    if (typeof patch.address === 'string') shop.address = patch.address.trim().slice(0, 200);
    if (typeof patch.paymentQrBankName === 'string') shop.paymentQrBankName = patch.paymentQrBankName.trim().slice(0, 80);
    if (typeof patch.paymentQrAccountName === 'string') shop.paymentQrAccountName = patch.paymentQrAccountName.trim().slice(0, 80);
    if ('paymentQrImageUrl' in patch) {
      shop.paymentQrImageUrl = patch.paymentQrImageUrl
        ? sanitizeImageValue(patch.paymentQrImageUrl, {allowAssetPath: true, allowExistingSvg: true})
        : undefined;
    }
    if ('adminOrderLink' in patch) {
      shop.adminOrderLink = patch.adminOrderLink ? sanitizeExternalUrl(patch.adminOrderLink) : undefined;
    }
    if (typeof patch.codEnabled === 'boolean') shop.codEnabled = patch.codEnabled;
    if (typeof patch.adminLinkEnabled === 'boolean') shop.adminLinkEnabled = patch.adminLinkEnabled;
    if (typeof patch.qrEnabled === 'boolean') shop.qrEnabled = patch.qrEnabled;
    if (typeof patch.autoSendTelegramOrderSummary === 'boolean') {
      shop.autoSendTelegramOrderSummary = patch.autoSendTelegramOrderSummary;
    }

    await persistDb();
    res.json({ok: true, shop: sanitizePublicShop(shop)});
  });

  app.post('/api/owner/products', requireShopOwnerBearer, async (req, res) => {
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const incoming = (req.body?.product || {}) as Partial<Product>;
    const baseVersion = typeof req.body?.baseVersion === 'number' ? req.body.baseVersion : incoming.version;

    if (!incoming.id || !incoming.name?.en?.trim()) {
      res.status(400).json({error: 'Product ID and English name are required.'});
      return;
    }

    const safeMainImage =
      sanitizeImageValue(incoming.mainImage, {allowAssetPath: true, allowExistingSvg: false}) ||
      '/src/assets/images/product_iced_latte_1796879852739.jpg';

    const existing = db.products.find((p) => p.id === incoming.id);
    if (existing && existing.shopId !== session.shopId) {
      res.status(403).json({error: 'Forbidden: product belongs to another shop.'});
      return;
    }

    if (existing && typeof baseVersion === 'number' && baseVersion > 0 && existing.version > baseVersion) {
      res.status(409).json({
        error: `Server version (${existing.version}) is newer than local base (${baseVersion}).`,
        serverSnapshot: existing,
      });
      return;
    }

    if (!existing) {
      const sub = db.subscriptions.find((s) => s.shopId === session.shopId);
      const plan = db.plans.find((p) => p.id === sub?.planId) || db.plans[0];
      const activeCount = db.products.filter(
        (p) => p.shopId === session.shopId && p.status !== 'archived',
      ).length;
      if (plan && activeCount >= plan.productLimit) {
        res.status(403).json({
          error: `Product limit reached (${plan.productLimit} products on ${plan.name.en} plan).`,
        });
        return;
      }
    }

    const now = new Date().toISOString();
    const cleanProduct: Product = {
      id: existing?.id || String(incoming.id),
      shopId: session.shopId!,
      categoryId: String(incoming.categoryId || ''),
      name: {
        km: String(incoming.name?.km || incoming.name?.en || '').trim().slice(0, 140),
        en: String(incoming.name?.en || '').trim().slice(0, 140),
      },
      description: {
        km: String(incoming.description?.km || '').trim().slice(0, 600),
        en: String(incoming.description?.en || '').trim().slice(0, 600),
      },
      sku: String(incoming.sku || 'SKU-001').trim().slice(0, 60),
      mainImage: safeMainImage,
      additionalImages: Array.isArray(incoming.additionalImages)
        ? incoming.additionalImages
            .map((u) => sanitizeImageValue(u, {allowAssetPath: true, allowExistingSvg: false}))
            .filter((u): u is string => Boolean(u))
        : [],
      regularPrice: Math.max(0, Number(incoming.regularPrice) || 0),
      salePrice:
        typeof incoming.salePrice === 'number' && incoming.salePrice >= 0
          ? incoming.salePrice
          : undefined,
      stock: existing ? existing.stock : Math.max(0, Math.floor(Number(incoming.stock) || 0)),
      lowStockThreshold: Math.max(0, Math.floor(Number(incoming.lowStockThreshold) || 5)),
      status:
        incoming.status === 'draft' || incoming.status === 'archived' ? incoming.status : 'active',
      featured: Boolean(incoming.featured),
      attributes:
        incoming.attributes && typeof incoming.attributes === 'object' ? incoming.attributes : {},
      variants: Array.isArray(incoming.variants) ? incoming.variants : [],
      version: existing ? existing.version + 1 : 1,
      isOfflineDraft: false,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    if (existing) {
      db.products = db.products.map((p) => (p.id === existing.id ? cleanProduct : p));
    } else {
      db.products.unshift(cleanProduct);
    }

    await persistDb();
    res.json({ok: true, product: cleanProduct});
  });

  app.post('/api/owner/products/:id/archive', requireShopOwnerBearer, async (req, res) => {
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const product = db.products.find((p) => p.id === req.params.id && p.shopId === session.shopId);
    if (!product) {
      res.status(404).json({error: 'Product not found.'});
      return;
    }
    product.status = 'archived';
    product.version += 1;
    product.updatedAt = new Date().toISOString();
    await persistDb();
    res.json({ok: true, product});
  });

  app.post('/api/owner/products/:id/duplicate', requireShopOwnerBearer, async (req, res) => {
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const src = db.products.find((p) => p.id === req.params.id && p.shopId === session.shopId);
    if (!src) {
      res.status(404).json({error: 'Product not found.'});
      return;
    }
    const now = new Date().toISOString();
    const copy: Product = {
      ...structuredClone(src),
      id: `prod-${Date.now()}`,
      name: {km: `${src.name.km} (ច្បាប់ចម្លង)`, en: `${src.name.en} (Copy)`},
      sku: `${src.sku}-COPY-${crypto.randomInt(10, 99)}`,
      status: 'draft',
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    db.products.unshift(copy);
    await persistDb();
    res.status(201).json({ok: true, product: copy});
  });

  app.post('/api/owner/inventory/adjust', requireShopOwnerBearer, async (req, res) => {
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const productId = typeof req.body?.productId === 'string' ? req.body.productId : '';
    const variantId = typeof req.body?.variantId === 'string' ? req.body.variantId : undefined;
    const delta = Math.trunc(Number(req.body?.delta || 0));
    const movementType = req.body?.movementType || 'adjustment_in';
    const reference = typeof req.body?.reference === 'string' ? req.body.reference.trim().slice(0, 80) : 'Manual adjustment';

    const product = db.products.find((p) => p.id === productId && p.shopId === session.shopId);
    if (!product) {
      res.status(404).json({error: 'Product not found in authorized shop.'});
      return;
    }

    if (variantId) {
      const variant = product.variants.find((v) => v.id === variantId);
      if (!variant) {
        res.status(404).json({error: 'Variant not found.'});
        return;
      }
      if (variant.stock + delta < 0) {
        res.status(400).json({error: 'Negative stock prevented by server validation.'});
        return;
      }
      variant.stock += delta;
      product.stock = product.variants.reduce((sum, v) => sum + v.stock, 0);
    } else {
      if (product.stock + delta < 0) {
        res.status(400).json({error: 'Negative stock prevented by server validation.'});
        return;
      }
      product.stock += delta;
    }

    const now = new Date().toISOString();
    product.updatedAt = now;

    const movement: StockMovement = {
      id: `sm-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      shopId: session.shopId!,
      productId: product.id,
      productName: product.name.en,
      variantId,
      variantName: product.variants.find((v) => v.id === variantId)?.name,
      movementType,
      quantity: delta,
      reference,
      createdBy: session.actorName,
      createdAt: now,
    };
    db.stockMovements.unshift(movement);
    await persistDb();
    res.json({ok: true, product, movement});
  });

  app.post('/api/owner/categories', requireShopOwnerBearer, async (req, res) => {
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const cat = req.body as Partial<Category>;
    if (!cat?.id || !cat?.name?.en?.trim()) {
      res.status(400).json({error: 'Category name is required.'});
      return;
    }
    const existing = db.categories.find((c) => c.id === cat.id);
    if (existing && existing.shopId !== session.shopId) {
      res.status(403).json({error: 'Forbidden.'});
      return;
    }
    const nextCat: Category = {
      id: existing?.id || String(cat.id),
      shopId: session.shopId!,
      name: {
        km: String(cat.name.km || cat.name.en).trim().slice(0, 80),
        en: String(cat.name.en).trim().slice(0, 80),
      },
      sortOrder: Number(cat.sortOrder) || 1,
      active: cat.active !== false,
    };
    if (existing) {
      db.categories = db.categories.map((c) => (c.id === existing.id ? nextCat : c));
    } else {
      db.categories.push(nextCat);
    }
    await persistDb();
    res.json({ok: true, category: nextCat});
  });

  app.delete('/api/owner/categories/:id', requireShopOwnerBearer, async (req, res) => {
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const target = db.categories.find((c) => c.id === req.params.id && c.shopId === session.shopId);
    if (!target) {
      res.status(404).json({error: 'Category not found.'});
      return;
    }
    db.categories = db.categories.filter((c) => c.id !== target.id);
    await persistDb();
    res.json({ok: true});
  });

  app.post('/api/owner/coupons', requireShopOwnerBearer, async (req, res) => {
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const cp = req.body as Partial<Coupon>;
    if (!cp?.id || !cp?.code?.trim()) {
      res.status(400).json({error: 'Coupon code is required.'});
      return;
    }
    const existing = db.coupons.find((c) => c.id === cp.id);
    if (existing && existing.shopId !== session.shopId) {
      res.status(403).json({error: 'Forbidden.'});
      return;
    }
    const nextCoupon: Coupon = {
      id: existing?.id || String(cp.id),
      shopId: session.shopId!,
      code: cp.code.trim().toUpperCase().slice(0, 40),
      discountType: cp.discountType === 'fixed' ? 'fixed' : 'percentage',
      discountValue: Math.max(0, Number(cp.discountValue) || 0),
      minOrderAmount: Math.max(0, Number(cp.minOrderAmount) || 0),
      maxUses: Math.max(1, Number(cp.maxUses) || 50),
      usedCount: existing?.usedCount ?? Number(cp.usedCount || 0),
      expiresAt: cp.expiresAt || new Date(Date.now() + 90 * 86_400_000).toISOString(),
      active: cp.active !== false,
    };
    if (existing) {
      db.coupons = db.coupons.map((c) => (c.id === existing.id ? nextCoupon : c));
    } else {
      db.coupons.push(nextCoupon);
    }
    await persistDb();
    res.json({ok: true, coupon: nextCoupon});
  });

  app.post('/api/owner/shipping-methods', requireShopOwnerBearer, async (req, res) => {
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const m = req.body as Partial<ShippingMethod>;
    if (!m?.id || !m?.name?.en?.trim()) {
      res.status(400).json({error: 'Shipping method name is required.'});
      return;
    }
    const existing = db.shippingMethods.find((x) => x.id === m.id);
    if (existing && existing.shopId !== session.shopId) {
      res.status(403).json({error: 'Forbidden.'});
      return;
    }
    const nextMethod: ShippingMethod = {
      id: existing?.id || String(m.id),
      shopId: session.shopId!,
      type:
        m.type === 'pickup' || m.type === 'province_courier' ? m.type : 'local_delivery',
      name: {
        km: String(m.name.km || m.name.en).trim().slice(0, 100),
        en: String(m.name.en).trim().slice(0, 100),
      },
      baseFee: Math.max(0, Number(m.baseFee) || 0),
      notes: String(m.notes || '').trim().slice(0, 200),
      active: m.active !== false,
    };
    if (existing) {
      db.shippingMethods = db.shippingMethods.map((x) => (x.id === existing.id ? nextMethod : x));
    } else {
      db.shippingMethods.push(nextMethod);
    }
    await persistDb();
    res.json({ok: true, shippingMethod: nextMethod});
  });

  app.post('/api/owner/delivery-zones', requireShopOwnerBearer, async (req, res) => {
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const z = req.body as Partial<DeliveryZone>;
    if (!z?.id || !z?.province?.trim() || !z?.district?.trim()) {
      res.status(400).json({error: 'Province and district are required.'});
      return;
    }
    const existing = db.deliveryZones.find((x) => x.id === z.id);
    if (existing && existing.shopId !== session.shopId) {
      res.status(403).json({error: 'Forbidden.'});
      return;
    }
    const nextZone: DeliveryZone = {
      id: existing?.id || String(z.id),
      shopId: session.shopId!,
      province: z.province.trim().slice(0, 80),
      district: z.district.trim().slice(0, 80),
      fee: Math.max(0, Number(z.fee) || 0),
      estimatedTime: String(z.estimatedTime || '1–2 hours').trim().slice(0, 60),
      active: z.active !== false,
    };
    if (existing) {
      db.deliveryZones = db.deliveryZones.map((x) => (x.id === existing.id ? nextZone : x));
    } else {
      db.deliveryZones.push(nextZone);
    }
    await persistDb();
    res.json({ok: true, deliveryZone: nextZone});
  });

  app.post('/api/owner/banners', requireShopOwnerBearer, async (req, res) => {
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const b = req.body as Partial<Banner>;
    if (!b?.id || !b?.title?.en?.trim()) {
      res.status(400).json({error: 'Banner title is required.'});
      return;
    }
    const existing = db.banners.find((x) => x.id === b.id);
    if (existing && existing.shopId !== session.shopId) {
      res.status(403).json({error: 'Forbidden.'});
      return;
    }
    const nextBanner: Banner = {
      id: existing?.id || String(b.id),
      shopId: session.shopId!,
      title: {
        km: String(b.title.km || b.title.en).trim().slice(0, 120),
        en: String(b.title.en).trim().slice(0, 120),
      },
      subtitle: {
        km: String(b.subtitle?.km || '').trim().slice(0, 240),
        en: String(b.subtitle?.en || '').trim().slice(0, 240),
      },
      imageUrl:
        sanitizeImageValue(b.imageUrl, {allowAssetPath: true, allowExistingSvg: false}) ||
        '/src/assets/images/shop_banner_coffee_1796879853773.jpg',
      ctaLabel: {
        km: String(b.ctaLabel?.km || 'ទិញឥឡូវនេះ').trim().slice(0, 60),
        en: String(b.ctaLabel?.en || 'Shop Now').trim().slice(0, 60),
      },
      active: b.active !== false,
      sortOrder: Number(b.sortOrder) || 1,
    };
    if (existing) {
      db.banners = db.banners.map((x) => (x.id === existing.id ? nextBanner : x));
    } else {
      db.banners.push(nextBanner);
    }
    await persistDb();
    res.json({ok: true, banner: nextBanner});
  });

  app.post('/api/owner/orders/:id/transition', requireShopOwnerBearer, async (req, res) => {
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const order = db.orders.find((o) => o.id === req.params.id && o.shopId === session.shopId);
    if (!order) {
      res.status(404).json({error: 'Order not found.'});
      return;
    }

    const toStatus = req.body?.toStatus as OrderStatus;
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 240) : '';
    const allowed = VALID_ORDER_TRANSITIONS[order.status] || [];
    if (!allowed.includes(toStatus)) {
      res.status(400).json({error: `Invalid transition from ${order.status} to ${toStatus}.`});
      return;
    }

    const now = new Date().toISOString();
    if (toStatus === 'Cancelled' || toStatus === 'Refunded') {
      for (const item of order.items) {
        const prod = db.products.find((p) => p.id === item.productId && p.shopId === order.shopId);
        if (!prod) continue;
        if (item.variantId) {
          prod.variants = prod.variants.map((v) =>
            v.id === item.variantId ? {...v, stock: v.stock + item.quantity} : v,
          );
          prod.stock = prod.variants.reduce((sum, v) => sum + v.stock, 0);
        } else {
          prod.stock += item.quantity;
        }
        prod.updatedAt = now;
        db.stockMovements.unshift({
          id: `sm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          shopId: order.shopId,
          productId: prod.id,
          productName: prod.name.en,
          variantId: item.variantId,
          variantName: item.variantName,
          movementType: toStatus === 'Cancelled' ? 'cancel_restore' : 'refund_restore',
          quantity: item.quantity,
          reference: order.orderNumber,
          createdBy: session.actorName,
          createdAt: now,
        });
      }
      if (toStatus === 'Refunded') {
        order.paymentStatus = 'Refunded';
      }
    }

    order.history.push({
      id: `h-${Date.now()}`,
      fromStatus: order.status,
      toStatus,
      changedBy: session.actorName,
      note: note || `Status updated to ${toStatus}`,
      createdAt: now,
    });
    order.status = toStatus;
    order.updatedAt = now;

    await persistDb();
    res.json({ok: true, order});
  });

  app.post('/api/owner/orders/:id/verify-payment', requireShopOwnerBearer, async (req, res) => {
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const order = db.orders.find((o) => o.id === req.params.id && o.shopId === session.shopId);
    if (!order) {
      res.status(404).json({error: 'Order not found.'});
      return;
    }

    const decision =
      req.body?.decision === 'approved' ||
      req.body?.decision === 'rejected' ||
      req.body?.decision === 'cod_collected'
        ? req.body.decision
        : null;
    if (!decision) {
      res.status(400).json({error: 'Invalid payment decision.'});
      return;
    }
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 240) : '';
    const now = new Date().toISOString();

    const nextPayStatus: Order['paymentStatus'] = decision === 'rejected' ? 'Rejected' : 'Paid';
    const nextStatus: OrderStatus =
      decision === 'approved' && order.status === 'Pending' ? 'Confirmed' : order.status;

    order.history.push({
      id: `h-${Date.now()}`,
      fromStatus: order.status,
      toStatus: nextStatus,
      changedBy: session.actorName,
      note:
        decision === 'approved'
          ? `Payment Approved${note ? `: ${note}` : ''}`
          : decision === 'rejected'
            ? `Payment Rejected${note ? `: ${note}` : ''}`
            : `Direct / COD Payment Collected${note ? `: ${note}` : ''}`,
      createdAt: now,
    });
    order.status = nextStatus;
    order.paymentStatus = nextPayStatus;
    order.verifiedBy = session.actorName;
    order.verifiedAt = now;
    order.verificationNote = note || undefined;
    order.updatedAt = now;

    await persistDb();
    res.json({ok: true, order});
  });

  app.post('/api/owner/orders/:id/telegram-dispatch', requireShopOwnerBearer, async (req, res) => {
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const order = db.orders.find((o) => o.id === req.params.id && o.shopId === session.shopId);
    if (!order) {
      res.status(404).json({error: 'Order not found.'});
      return;
    }

    const customerTelegram =
      typeof req.body?.customerTelegram === 'string'
        ? req.body.customerTelegram.trim().slice(0, 80)
        : undefined;
    const now = new Date().toISOString();
    if (customerTelegram) order.customerTelegram = customerTelegram;
    order.telegramDispatchAt = now;
    order.updatedAt = now;
    order.history.push({
      id: `h-${Date.now()}`,
      fromStatus: order.status,
      toStatus: order.status,
      changedBy: session.actorName,
      note: `Sent direct payment link & item summary via Telegram${customerTelegram ? ` (${customerTelegram})` : ''}`,
      createdAt: now,
    });

    for (const n of db.notifications) {
      if (n.orderId === order.id && n.channel === 'telegram') {
        n.read = true;
      }
    }

    await persistDb();
    res.json({ok: true, order});
  });

  app.post('/api/owner/notifications/:id/read', requireShopOwnerBearer, async (req, res) => {
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const notif = db.notifications.find((n) => n.id === req.params.id && n.shopId === session.shopId);
    if (notif) {
      notif.read = true;
      await persistDb();
    }
    res.json({ok: true});
  });

  app.post('/api/owner/subscription-payments', requireShopOwnerBearer, async (req, res) => {
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const shop = db.shops.find((s) => s.id === session.shopId);
    const profile = db.profiles.find((p) => p.id === session.sub);
    const planId = typeof req.body?.planId === 'string' ? req.body.planId.trim() : '';
    const plan = db.plans.find((p) => p.id === planId && p.active);
    if (!shop || !plan) {
      res.status(400).json({error: 'Valid subscription plan is required.'});
      return;
    }
    if (plan.priceMonthly <= 0) {
      res.status(400).json({error: 'Please select a paid subscription plan to renew or upgrade.'});
      return;
    }

    const receiptPreview = sanitizeImageValue(req.body?.receiptPreview, {
      allowAssetPath: false,
      allowExistingSvg: false,
    });
    if (!receiptPreview) {
      res.status(400).json({error: 'Please upload a valid PNG, JPG, or WebP payment receipt image (max 2MB).'});
      return;
    }

    const transferNote =
      typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 240) : '';

    let sub = db.subscriptions.find((s) => s.shopId === shop.id);
    if (!sub) {
      const now = new Date().toISOString();
      sub = {
        id: `sub-${shop.id}`,
        shopId: shop.id,
        planId: 'plan-free',
        status: 'pending_payment',
        isTrial: false,
        startsAt: now,
        endsAt: now,
      };
      db.subscriptions.push(sub);
    } else if (sub.status === 'expired') {
      sub.status = 'pending_payment';
    }

    const submittedAt = new Date().toISOString();
    const rate = db.systemSettings.defaultExchangeRate || 4100;
    const khrAmount = Math.round(plan.priceMonthly * rate).toLocaleString('en-US');
    const originHeader = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    const adminConsoleUrl = `${originHeader}/#/admin`;

    const botMessage = [
      `💳 ការបង់ប្រាក់គម្រោងសេវាថ្មី (New Subscription Receipt)`,
      `━━━━━━━━━━━━━━━━━━`,
      `🏪 ហាង / Shop: ${shop.name.km} (${shop.name.en})`,
      `🔗 Slug: /shop/${shop.slug}`,
      `👤 ម្ចាស់ហាង / Owner: ${profile ? `${profile.firstName} (@${profile.username})` : session.actorName}`,
      `📞 ទូរស័ព្ទ / Phone: ${shop.phone || '—'}`,
      `📦 គម្រោង / Plan: ${plan.name.km} (${plan.name.en})`,
      `💰 ទឹកប្រាក់ / Amount: $${plan.priceMonthly.toFixed(2)} (${khrAmount} ៛)`,
      transferNote ? `📝 កំណត់ចំណាំ / Note: ${transferNote}` : '',
      `📌 ស្ថានភាពហាង / Shop Status: ${shop.status === 'active' ? 'Open' : 'Auto-Closed (Waiting Approval)'}`,
      `👉 ពិនិត្យ និងអនុម័ត / Review in Super Admin:`,
      adminConsoleUrl,
    ]
      .filter(Boolean)
      .join('\n');

    const targetAdminChatId =
      (db.systemSettings.superAdminTelegramChatId || '').trim() ||
      cleanServerEnv(process.env.SUPER_ADMIN_TELEGRAM_CHAT_ID);

    const telegramNotified = targetAdminChatId
      ? await sendTelegramBotAlert({
          chatId: targetAdminChatId,
          text: botMessage,
          photoDataUrl: receiptPreview,
        })
      : false;

    const pp: PlatformPayment = {
      id: `pp-${Date.now()}`,
      shopId: shop.id,
      shopName: shop.name.en,
      subscriptionId: sub.id,
      planId: plan.id,
      planName: `${plan.name.en} ($${plan.priceMonthly}/mo)`,
      amount: plan.priceMonthly,
      status: 'Pending Verification',
      receiptPreview,
      note: transferNote || undefined,
      submittedAt,
      telegramNotified,
    };
    db.platformPayments.unshift(pp);

    appendAdminAudit({
      actorName: session.actorName,
      action: 'SUBSCRIPTION_RECEIPT_SUBMITTED',
      targetType: 'platform_payment',
      targetId: pp.id,
      details: `${shop.name.en} submitted $${plan.priceMonthly.toFixed(2)} receipt for ${plan.name.en}${telegramNotified ? ' (Super Admin Telegram Bot notified)' : ''}`,
      severity: 'info',
    });

    await persistDb();

    const cleanAdminHandle = (
      db.systemSettings.superAdminTelegramHandle ||
      db.systemSettings.botUsername ||
      ''
    )
      .trim()
      .replace(/^https?:\/\/t\.me\//i, '')
      .replace(/^@/, '')
      .replace(/[^a-zA-Z0-9_]/g, '');

    const telegramFallbackUrl = cleanAdminHandle
      ? `https://t.me/${encodeURIComponent(cleanAdminHandle)}?text=${encodeURIComponent(botMessage)}`
      : undefined;

    res.status(201).json({
      ok: true,
      payment: pp,
      subscription: sub,
      telegramNotified,
      telegramFallbackUrl,
    });
  });

  app.post('/api/owner/tickets', requireShopOwnerBearer, async (req, res) => {
    const session = (req as Request & {ownerSession?: AuthTokenPayload}).ownerSession!;
    const shop = db.shops.find((s) => s.id === session.shopId);
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim().slice(0, 140) : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 1000) : '';
    if (!shop || !subject || !message) {
      res.status(400).json({error: 'Subject and message are required.'});
      return;
    }
    const ticket: SupportTicket = {
      id: `tkt-${Date.now()}`,
      shopId: shop.id,
      shopName: shop.name.en,
      subject,
      message,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    db.tickets.unshift(ticket);
    await persistDb();
    res.status(201).json({ok: true, ticket});
  });

  // =========================================================================
  // 4. SUPER ADMIN BOOTSTRAP AUTH, GOVERNANCE & PERSISTENT AUDIT LOGS
  // =========================================================================
  app.get('/api/admin/bootstrap/status', (req, res) => {
    const envConfigured = Boolean(getEnvBootstrapKey());
    const {token, viaCookie} = extractAuthCandidate(req, 'super_admin');
    const session = token ? verifySessionToken(token, 'super_admin') : null;
    if (viaCookie && !session) {
      clearSessionCookie(res, ADMIN_SESSION_COOKIE);
    }

    res.json({
      mode: envConfigured ? 'env_key' : db.adminBootstrap ? 'claimed' : 'unclaimed',
      requiresInitialClaim: !envConfigured && !db.adminBootstrap,
      verified: Boolean(session),
      expiresAt: session ? new Date(session.exp).toISOString() : null,
      claimedBy: db.adminBootstrap?.claimedBy || null,
      claimedAt: db.adminBootstrap?.claimedAt || null,
    });
  });

  app.post('/api/admin/bootstrap/claim', async (req, res) => {
    const ip = getClientIp(req);
    if (isAuthRateLimited(ip)) {
      res.status(429).json({error: 'Too many attempts. Please wait 5 minutes and try again.'});
      return;
    }

    if (getEnvBootstrapKey()) {
      res.status(409).json({
        error: 'Bootstrap key is already configured via server environment. Please verify with that key.',
      });
      return;
    }

    if (db.adminBootstrap) {
      res.status(409).json({
        error: 'Bootstrap credentials have already been claimed. Enter your existing Super Admin passcode.',
      });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    const actorName =
      typeof req.body?.actorName === 'string' && req.body.actorName.trim()
        ? req.body.actorName.trim().slice(0, 80)
        : 'Super Admin';

    if (passcode.length < 8 || passcode.length > 128) {
      res.status(400).json({error: 'Bootstrap passcode must be between 8 and 128 characters.'});
      return;
    }

    const {saltHex, hashHex} = hashSecretScrypt(passcode);
    const now = new Date().toISOString();
    db.adminBootstrap = {
      saltHex,
      hashHex,
      claimedBy: actorName,
      claimedAt: now,
      updatedAt: now,
    };
    clearAuthFailures(ip);

    const expiresAt = Date.now() + ADMIN_TOKEN_TTL_MS;
    const token = signSessionToken({
      sub: 'prof-admin-1',
      actorName,
      role: 'super_admin',
      iat: Date.now(),
      exp: expiresAt,
      jti: crypto.randomUUID(),
    });

    const auditEntry = appendAdminAudit({
      actorName,
      action: 'ADMIN_BOOTSTRAP_CLAIMED',
      targetType: 'system_auth',
      targetId: 'super_admin_bootstrap',
      details: 'First-run Super Admin bootstrap credential claimed and scrypt-hashed on server',
      severity: 'critical',
    });
    await persistDb();
    setSessionCookie(res, ADMIN_SESSION_COOKIE, token, ADMIN_COOKIE_MAX_AGE_SEC);

    res.status(201).json({
      ok: true,
      token,
      expiresAt: new Date(expiresAt).toISOString(),
      auditEntry,
    });
  });

  app.post('/api/admin/auth/verify', async (req, res) => {
    const ip = getClientIp(req);
    if (isAuthRateLimited(ip)) {
      res.status(429).json({error: 'Too many failed verification attempts. Wait 5 minutes before retrying.'});
      return;
    }

    const envKey = getEnvBootstrapKey();
    if (!envKey && !db.adminBootstrap) {
      res.status(412).json({
        error: 'Bootstrap credentials have not been claimed yet. Complete first-run setup first.',
      });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    const actorName =
      typeof req.body?.actorName === 'string' && req.body.actorName.trim()
        ? req.body.actorName.trim().slice(0, 80)
        : 'Super Admin';

    if (!passcode) {
      res.status(400).json({error: 'Bootstrap passcode is required.'});
      return;
    }

    let valid = false;
    if (envKey) {
      valid = safeEqualStrings(passcode, envKey);
    } else if (db.adminBootstrap) {
      const candidate = hashSecretScrypt(passcode, db.adminBootstrap.saltHex);
      valid = safeEqualHex(candidate.hashHex, db.adminBootstrap.hashHex);
    }

    if (!valid) {
      recordAuthFailure(ip);
      const failLog = appendAdminAudit({
        actorName,
        action: 'ADMIN_AUTH_FAILED',
        targetType: 'system_auth',
        targetId: 'super_admin_bootstrap',
        details: `Failed Super Admin credential verification from ${ip}`,
        severity: 'warning',
      });
      await persistDb();
      res.status(401).json({error: 'Invalid Super Admin bootstrap credentials.', auditEntry: failLog});
      return;
    }

    clearAuthFailures(ip);
    const expiresAt = Date.now() + ADMIN_TOKEN_TTL_MS;
    const token = signSessionToken({
      sub: 'prof-admin-1',
      actorName,
      role: 'super_admin',
      iat: Date.now(),
      exp: expiresAt,
      jti: crypto.randomUUID(),
    });

    const auditEntry = appendAdminAudit({
      actorName,
      action: 'ADMIN_AUTH_VERIFIED',
      targetType: 'system_auth',
      targetId: 'super_admin_bootstrap',
      details: `Super Admin session verified (${envKey ? 'env bootstrap key' : 'scrypt claimed credential'})`,
      severity: 'info',
    });
    await persistDb();
    setSessionCookie(res, ADMIN_SESSION_COOKIE, token, ADMIN_COOKIE_MAX_AGE_SEC);

    res.json({
      ok: true,
      token,
      expiresAt: new Date(expiresAt).toISOString(),
      auditEntry,
    });
  });

  app.post('/api/admin/auth/logout', async (req, res) => {
    const {token, viaCookie} = extractAuthCandidate(req, 'super_admin');
    if (viaCookie && !isTrustedCookieMutationRequest(req)) {
      res.status(403).json({error: 'Invalid request origin.'});
      return;
    }
    const session = token ? verifySessionToken(token, 'super_admin') : null;
    let auditEntry: AdminLog | undefined;
    if (session?.jti) {
      revokeTokenId(session.jti, session.exp);
      auditEntry = appendAdminAudit({
        actorName: session.actorName || 'Super Admin',
        action: 'ADMIN_SESSION_LOCKED',
        targetType: 'system_auth',
        targetId: 'super_admin_bootstrap',
        details: 'Super Admin console manually locked and session cookie cleared',
        severity: 'info',
      });
      await persistDb();
    }
    clearSessionCookie(res, ADMIN_SESSION_COOKIE);
    res.json({ok: true, auditEntry});
  });

  app.get('/api/admin/audit-logs', requireSuperAdminBearer, (_req, res) => {
    res.json({logs: db.adminLogs});
  });

  app.post('/api/admin/audit-logs', requireSuperAdminBearer, async (req, res) => {
    const session = (req as Request & {adminSession?: AuthTokenPayload}).adminSession!;
    const action = typeof req.body?.action === 'string' ? req.body.action.trim().slice(0, 80) : '';
    const targetType =
      typeof req.body?.targetType === 'string' ? req.body.targetType.trim().slice(0, 60) : 'system';
    const targetId =
      typeof req.body?.targetId === 'string' ? req.body.targetId.trim().slice(0, 120) : 'global';
    const details =
      typeof req.body?.details === 'string' ? req.body.details.trim().slice(0, 500) : '';
    const severity =
      req.body?.severity === 'critical' || req.body?.severity === 'warning' ? req.body.severity : 'info';

    if (!action) {
      res.status(400).json({error: 'Audit action name is required.'});
      return;
    }

    const entry = appendAdminAudit({
      actorName: session.actorName,
      action,
      targetType,
      targetId,
      details,
      severity,
    });
    await persistDb();
    res.status(201).json({ok: true, entry});
  });

  app.get('/api/admin/console-data', requireSuperAdminBearer, async (_req, res) => {
    if (enforceSubscriptionExpiries()) {
      await persistDb(['subscriptions', 'shops', 'notifications', 'adminLogs']);
    }
    res.json({
      profiles: db.profiles.filter((p) => p.role === 'super_admin' || p.role === 'shop_owner'),
      shops: db.shops.map(sanitizePublicShop),
      shopTypes: db.shopTypes,
      plans: db.plans,
      subscriptions: db.subscriptions,
      platformPayments: db.platformPayments,
      tickets: db.tickets,
      adminLogs: db.adminLogs,
      systemSettings: db.systemSettings,
    });
  });

  app.patch('/api/admin/shops/:id', requireSuperAdminBearer, async (req, res) => {
    const session = (req as Request & {adminSession?: AuthTokenPayload}).adminSession!;
    const shop = db.shops.find((s) => s.id === req.params.id);
    if (!shop) {
      res.status(404).json({error: 'Shop not found.'});
      return;
    }

    const patch = req.body || {};
    if (typeof patch.slug === 'string') {
      const normalized = slugify(patch.slug);
      if (!normalized) {
        res.status(400).json({error: 'Slug cannot be empty.'});
        return;
      }
      if (db.shops.some((s) => s.id !== shop.id && s.slug === normalized)) {
        res.status(409).json({error: 'That shop slug is already in use.'});
        return;
      }
      shop.slug = normalized;
    }
    if (patch.name && typeof patch.name === 'object') {
      shop.name = {
        km: String(patch.name.km ?? shop.name.km).trim().slice(0, 120),
        en: String(patch.name.en ?? shop.name.en).trim().slice(0, 120),
      };
    }
    if (patch.description && typeof patch.description === 'object') {
      shop.description = {
        km: String(patch.description.km ?? shop.description.km).trim().slice(0, 400),
        en: String(patch.description.en ?? shop.description.en).trim().slice(0, 400),
      };
    }
    if (typeof patch.shopTypeSlug === 'string' && db.shopTypes.some((st) => st.slug === patch.shopTypeSlug)) {
      shop.shopTypeSlug = patch.shopTypeSlug;
    }
    if (patch.currency === 'USD' || patch.currency === 'KHR') {
      shop.currency = patch.currency;
    }
    if (typeof patch.exchangeRate === 'number' && patch.exchangeRate > 0) {
      shop.exchangeRate = patch.exchangeRate;
    }
    if (typeof patch.phone === 'string') shop.phone = patch.phone.trim().slice(0, 40);
    if (typeof patch.telegramHandle === 'string') shop.telegramHandle = patch.telegramHandle.trim().slice(0, 60);
    if (typeof patch.address === 'string') shop.address = patch.address.trim().slice(0, 200);
    if ('adminOrderLink' in patch) {
      shop.adminOrderLink = patch.adminOrderLink ? sanitizeExternalUrl(patch.adminOrderLink) : undefined;
    }

    const auditEntry = appendAdminAudit({
      actorName: session.actorName,
      action: 'ADMIN_EDIT_SHOP',
      targetType: 'shop',
      targetId: shop.id,
      details: `Super Admin updated shop details (${shop.slug})`,
      severity: 'warning',
    });
    await persistDb();
    res.json({ok: true, shop: sanitizePublicShop(shop), auditEntry});
  });

  app.post('/api/admin/shops/:id/status', requireSuperAdminBearer, async (req, res) => {
    const session = (req as Request & {adminSession?: AuthTokenPayload}).adminSession!;
    const shop = db.shops.find((s) => s.id === req.params.id);
    if (!shop) {
      res.status(404).json({error: 'Shop not found.'});
      return;
    }
    const status = req.body?.status;
    if (status !== 'active' && status !== 'suspended' && status !== 'disabled') {
      res.status(400).json({error: 'Invalid shop status.'});
      return;
    }
    shop.status = status;
    const auditEntry = appendAdminAudit({
      actorName: session.actorName,
      action: `SET_SHOP_STATUS_${status.toUpperCase()}`,
      targetType: 'shop',
      targetId: shop.id,
      details: `Updated shop status to ${status} (business data preserved)`,
      severity: status === 'suspended' ? 'warning' : 'info',
    });
    await persistDb();
    res.json({ok: true, shop: sanitizePublicShop(shop), auditEntry});
  });

  app.patch('/api/admin/plans/:id', requireSuperAdminBearer, async (req, res) => {
    const session = (req as Request & {adminSession?: AuthTokenPayload}).adminSession!;
    const plan = db.plans.find((p) => p.id === req.params.id);
    if (!plan) {
      res.status(404).json({error: 'Plan not found.'});
      return;
    }
    if (typeof req.body?.priceMonthly === 'number' && req.body.priceMonthly >= 0) {
      plan.priceMonthly = req.body.priceMonthly;
    }
    if (typeof req.body?.productLimit === 'number' && req.body.productLimit >= 1) {
      plan.productLimit = Math.floor(req.body.productLimit);
    }
    const auditEntry = appendAdminAudit({
      actorName: session.actorName,
      action: 'UPDATE_SUBSCRIPTION_PLAN',
      targetType: 'subscription_plan',
      targetId: plan.id,
      details: `Updated plan "${plan.name.en}" ($${plan.priceMonthly}/mo, ${plan.productLimit} products)`,
      severity: 'critical',
    });
    await persistDb();
    res.json({ok: true, plan, auditEntry});
  });

  app.post('/api/admin/platform-payments/:id/review', requireSuperAdminBearer, async (req, res) => {
    const session = (req as Request & {adminSession?: AuthTokenPayload}).adminSession!;
    const target = db.platformPayments.find((p) => p.id === req.params.id);
    if (!target) {
      res.status(404).json({error: 'Platform payment not found.'});
      return;
    }
    const decision = req.body?.decision === 'Paid' ? 'Paid' : req.body?.decision === 'Rejected' ? 'Rejected' : null;
    if (!decision) {
      res.status(400).json({error: 'Decision must be Paid or Rejected.'});
      return;
    }
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 240) : '';
    const now = new Date().toISOString();

    target.status = decision;
    target.reviewedBy = session.actorName;
    target.reviewedAt = now;
    if (note) {
      target.note = note;
    }

    const shop = db.shops.find((s) => s.id === target.shopId);
    const ownerProfile = shop ? db.profiles.find((p) => p.id === shop.ownerId) : undefined;
    const sub = db.subscriptions.find((s) => s.shopId === target.shopId);

    if (decision === 'Paid') {
      const matchedPlan =
        (target.planId ? db.plans.find((pl) => pl.id === target.planId) : undefined) ||
        db.plans.find((pl) => target.planName.includes(pl.name.en)) ||
        db.plans.find((pl) => pl.code === 'pro');

      if (sub && matchedPlan) {
        const currentEndMs = new Date(sub.endsAt).getTime();
        const baseMs =
          !sub.isTrial && sub.status === 'active' && currentEndMs > Date.now()
            ? currentEndMs
            : Date.now();
        sub.planId = matchedPlan.id;
        sub.status = 'active';
        sub.isTrial = false;
        sub.startsAt = now;
        sub.endsAt = new Date(baseMs + 30 * 86_400_000).toISOString();
      }

      // Automatically reopen the shop if it was auto-closed due to expired subscription
      if (shop && (shop.status === 'disabled' || shop.disabledReason === 'subscription_expired')) {
        shop.status = 'active';
        shop.disabledReason = undefined;
      }

      if (shop) {
        db.notifications.unshift({
          id: `notif-sub-ok-${Date.now()}`,
          shopId: shop.id,
          channel: 'in_app',
          type: 'payment_approved',
          title: {
            km: 'ការបង់ប្រាក់គម្រោងសេវាត្រូវបានអនុម័ត · ហាងដំណើរការវិញហើយ',
            en: 'Subscription Approved · Shop Is Live!',
          },
          message: {
            km: `គម្រោង ${target.planName} ត្រូវបានបើកដំណើរការ ៣០ ថ្ងៃ។ ហាងរបស់អ្នកអាចទទួលការបញ្ជាទិញបានធម្មតា។`,
            en: `Your ${target.planName} plan is active for 30 days and your storefront is live.`,
          },
          read: false,
          eventKey: `sub_paid:${target.id}`,
          createdAt: now,
        });

        if (ownerProfile?.telegramUserId) {
          void sendTelegramBotAlert({
            chatId: ownerProfile.telegramUserId,
            text: `✅ គម្រោងសេវាត្រូវបានអនុម័ត!\n🏪 ${shop.name.km} (${shop.name.en})\n📦 ${target.planName}\nហាងរបស់អ្នកកំពុងបើកដំណើរការវិញសម្រាប់រយៈពេល ៣០ ថ្ងៃ។`,
          });
        }
      }
    } else if (decision === 'Rejected') {
      if (sub && new Date(sub.endsAt).getTime() <= Date.now()) {
        sub.status = 'expired';
      }
      if (shop) {
        db.notifications.unshift({
          id: `notif-sub-rej-${Date.now()}`,
          shopId: shop.id,
          channel: 'in_app',
          type: 'payment_rejected',
          title: {
            km: 'វិក្កយបត្រគម្រោងសេវាត្រូវបានបដិសេធ',
            en: 'Subscription Receipt Rejected',
          },
          message: {
            km: note || 'សូមពិនិត្យ និងផ្ទុកឡើងវិក្កយបត្របង់ប្រាក់ត្រឹមត្រូវម្តងទៀត។',
            en: note || 'Please verify your transfer and upload a valid payment receipt again.',
          },
          read: false,
          eventKey: `sub_rej:${target.id}`,
          createdAt: now,
        });
      }
    }

    const auditEntry = appendAdminAudit({
      actorName: session.actorName,
      action: decision === 'Paid' ? 'APPROVE_PLATFORM_PAYMENT' : 'REJECT_PLATFORM_PAYMENT',
      targetType: 'platform_payment',
      targetId: target.id,
      details: `${decision} $${target.amount.toFixed(2)} for ${target.shopName}${decision === 'Paid' ? ' (subscription +30d, shop active)' : ''}${note ? ` (${note})` : ''}`,
      severity: decision === 'Paid' ? 'info' : 'warning',
    });
    await persistDb();
    res.json({
      ok: true,
      payment: target,
      subscriptions: db.subscriptions,
      shops: db.shops.map(sanitizePublicShop),
      auditEntry,
    });
  });

  app.post('/api/admin/subscriptions/:shopId/manage', requireSuperAdminBearer, async (req, res) => {
    const session = (req as Request & {adminSession?: AuthTokenPayload}).adminSession!;
    const shop = db.shops.find((s) => s.id === req.params.shopId);
    const sub = db.subscriptions.find((s) => s.shopId === req.params.shopId);
    if (!shop || !sub) {
      res.status(404).json({error: 'Shop subscription not found.'});
      return;
    }

    const action = req.body?.action;
    const now = new Date().toISOString();

    if (action === 'expire_now') {
      sub.endsAt = new Date(Date.now() - 60_000).toISOString();
      sub.status = 'expired';
      shop.status = 'disabled';
      shop.disabledReason = 'subscription_expired';

      const auditEntry = appendAdminAudit({
        actorName: session.actorName,
        action: 'EXPIRE_SUBSCRIPTION_NOW',
        targetType: 'subscription',
        targetId: sub.id,
        details: `Expired subscription and auto-closed shop "${shop.name.en}" (/${shop.slug})`,
        severity: 'warning',
      });
      await persistDb();
      res.json({
        ok: true,
        subscriptions: db.subscriptions,
        shops: db.shops.map(sanitizePublicShop),
        auditEntry,
      });
      return;
    }

    if (action === 'activate_30d') {
      const planId = typeof req.body?.planId === 'string' ? req.body.planId.trim() : '';
      const targetPlan =
        db.plans.find((p) => p.id === planId) ||
        db.plans.find((p) => p.code === 'pro') ||
        db.plans[0];
      if (targetPlan) sub.planId = targetPlan.id;
      sub.status = 'active';
      sub.isTrial = false;
      sub.startsAt = now;
      sub.endsAt = new Date(Date.now() + 30 * 86_400_000).toISOString();
      shop.status = 'active';
      shop.disabledReason = undefined;

      const auditEntry = appendAdminAudit({
        actorName: session.actorName,
        action: 'ACTIVATE_SUBSCRIPTION_30D',
        targetType: 'subscription',
        targetId: sub.id,
        details: `Activated 30-day subscription and reopened shop "${shop.name.en}" (/${shop.slug})`,
        severity: 'info',
      });
      await persistDb();
      res.json({
        ok: true,
        subscriptions: db.subscriptions,
        shops: db.shops.map(sanitizePublicShop),
        auditEntry,
      });
      return;
    }

    res.status(400).json({error: 'Unsupported subscription management action.'});
  });

  app.post('/api/admin/tickets/:id/resolve', requireSuperAdminBearer, async (req, res) => {
    const session = (req as Request & {adminSession?: AuthTokenPayload}).adminSession!;
    const target = db.tickets.find((t) => t.id === req.params.id);
    if (!target) {
      res.status(404).json({error: 'Ticket not found.'});
      return;
    }
    const reply =
      typeof req.body?.reply === 'string' && req.body.reply.trim()
        ? req.body.reply.trim().slice(0, 800)
        : 'Resolved by support.';
    target.status = 'resolved';
    target.reply = reply;

    const auditEntry = appendAdminAudit({
      actorName: session.actorName,
      action: 'RESOLVE_SUPPORT_TICKET',
      targetType: 'support_ticket',
      targetId: target.id,
      details: `Resolved ticket "${target.subject}" for ${target.shopName}`,
      severity: 'info',
    });
    await persistDb();
    res.json({ok: true, ticket: target, auditEntry});
  });

  app.patch('/api/admin/settings', requireSuperAdminBearer, async (req, res) => {
    const session = (req as Request & {adminSession?: AuthTokenPayload}).adminSession!;
    const body = req.body || {};
    if (typeof body.botUsername === 'string' && body.botUsername.trim()) {
      db.systemSettings.botUsername = body.botUsername.trim().slice(0, 80);
    }
    if (typeof body.defaultExchangeRate === 'number' && body.defaultExchangeRate > 0) {
      db.systemSettings.defaultExchangeRate = Math.round(body.defaultExchangeRate);
    }
    if (typeof body.rateLimitPerMin === 'number' && body.rateLimitPerMin >= 5) {
      db.systemSettings.rateLimitPerMin = Math.min(200, Math.round(body.rateLimitPerMin));
    }
    if (typeof body.freeTrialDays === 'number' && body.freeTrialDays >= 1 && body.freeTrialDays <= 90) {
      db.systemSettings.freeTrialDays = Math.round(body.freeTrialDays);
    }
    if (typeof body.platformQrBankName === 'string') {
      db.systemSettings.platformQrBankName = body.platformQrBankName.trim().slice(0, 80);
    }
    if (typeof body.platformQrAccountName === 'string') {
      db.systemSettings.platformQrAccountName = body.platformQrAccountName.trim().slice(0, 80);
    }
    if (typeof body.platformQrAccountNumber === 'string') {
      db.systemSettings.platformQrAccountNumber = body.platformQrAccountNumber.trim().slice(0, 60);
    }
    if ('platformQrImageUrl' in body) {
      db.systemSettings.platformQrImageUrl = body.platformQrImageUrl
        ? sanitizeImageValue(body.platformQrImageUrl, {allowAssetPath: true, allowExistingSvg: true})
        : undefined;
    }
    if (typeof body.superAdminTelegramChatId === 'string') {
      db.systemSettings.superAdminTelegramChatId = body.superAdminTelegramChatId
        .trim()
        .replace(/[^0-9-]/g, '')
        .slice(0, 40);
    }
    if (typeof body.superAdminTelegramHandle === 'string') {
      db.systemSettings.superAdminTelegramHandle = body.superAdminTelegramHandle.trim().slice(0, 80);
    }

    const auditEntry = appendAdminAudit({
      actorName: session.actorName,
      action: 'UPDATE_SYSTEM_SETTINGS',
      targetType: 'system_settings',
      targetId: 'global',
      details: `Updated platform settings (bot=${db.systemSettings.botUsername}, trial=${db.systemSettings.freeTrialDays || 14}d, rate=${db.systemSettings.defaultExchangeRate})`,
      severity: 'critical',
    });
    await persistDb();
    res.json({ok: true, systemSettings: db.systemSettings, auditEntry});
  });

  app.get('/api/admin/storage/status', requireSuperAdminBearer, (_req, res) => {
    res.json({ok: true, ...getStorageDiagnostics()});
  });

  app.post('/api/admin/storage/sync-supabase', requireSuperAdminBearer, async (req, res) => {
    const session = (req as Request & {adminSession?: AuthTokenPayload}).adminSession!;
    const result = await syncAllDataToSupabase();
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    const auditEntry = appendAdminAudit({
      actorName: session.actorName,
      action: 'SUPABASE_FULL_SYNC',
      targetType: 'database',
      targetId: 'supabase',
      details: `Synced ${result.collectionsSynced} collections and ${result.relationalTablesSynced} relational tables to Supabase`,
      severity: 'info',
    });
    await persistDb(['adminLogs']);
    res.json({...result, auditEntry});
  });

  app.get('/api/admin/telegram/status', requireSuperAdminBearer, async (req, res) => {
    const botToken = cleanServerEnv(process.env.TELEGRAM_BOT_TOKEN);
    const webhookSecret = cleanServerEnv(process.env.TELEGRAM_WEBHOOK_SECRET);
    const origin = resolvePublicAppOrigin(req);
    const httpsOrigin = origin.startsWith('https://') ? origin : null;
    const suggestedWebhookUrl = `${origin}/api/telegram/webhook`;
    const superAdminChatId = (db.systemSettings.superAdminTelegramChatId || '').trim();

    let botApiReachable = false;
    let botInfo: {id: number; username?: string; firstName?: string} | null = null;
    let webhookInfo: {
      url?: string;
      hasCustomCertificate?: boolean;
      pendingUpdateCount?: number;
      lastErrorMessage?: string;
    } | null = null;
    let botApiError: string | null = null;

    if (botToken) {
      const [meRes, whRes] = await Promise.all([
        callTelegramBotMethod<{id: number; username?: string; first_name?: string}>(botToken, 'getMe'),
        callTelegramBotMethod<{
          url?: string;
          has_custom_certificate?: boolean;
          pending_update_count?: number;
          last_error_message?: string;
        }>(botToken, 'getWebhookInfo'),
      ]);
      if (meRes.ok && meRes.result) {
        botApiReachable = true;
        botInfo = {
          id: meRes.result.id,
          username: meRes.result.username,
          firstName: meRes.result.first_name,
        };
      } else {
        botApiError = meRes.error || 'Could not reach Telegram Bot API.';
      }
      if (whRes.ok && whRes.result) {
        webhookInfo = {
          url: whRes.result.url || '',
          hasCustomCertificate: Boolean(whRes.result.has_custom_certificate),
          pendingUpdateCount: Number(whRes.result.pending_update_count || 0),
          lastErrorMessage: whRes.result.last_error_message || undefined,
        };
      }
    }

    res.json({
      ok: true,
      botTokenConfigured: Boolean(botToken),
      botTokenFormatOk: /^\d{6,15}:[A-Za-z0-9_-]{20,}$/.test(botToken),
      webhookSecretConfigured: Boolean(webhookSecret),
      superAdminChatConfigured: isValidTelegramChatId(superAdminChatId),
      httpsAppReady: Boolean(httpsOrigin),
      suggestedWebhookUrl,
      botApiReachable,
      botApiError,
      botInfo,
      webhookInfo,
    });
  });

  app.post('/api/admin/telegram/set-webhook', requireSuperAdminBearer, async (req, res) => {
    const session = (req as Request & {adminSession?: AuthTokenPayload}).adminSession!;
    const botToken = cleanServerEnv(process.env.TELEGRAM_BOT_TOKEN);
    if (!botToken) {
      res.status(400).json({error: 'TELEGRAM_BOT_TOKEN is not configured on the server.'});
      return;
    }

    const origin = resolvePublicAppOrigin(req);
    if (!origin.startsWith('https://')) {
      res.status(400).json({
        error: `Telegram requires an HTTPS webhook URL. Current resolved origin is "${origin}". Set VITE_APP_URL=https://... or open from your HTTPS Vercel/production domain.`,
      });
      return;
    }

    const webhookUrl = `${origin}/api/telegram/webhook`;
    const webhookSecret = cleanServerEnv(process.env.TELEGRAM_WEBHOOK_SECRET);
    const setRes = await callTelegramBotMethod(botToken, 'setWebhook', {
      url: webhookUrl,
      ...(webhookSecret ? {secret_token: webhookSecret} : {}),
      allowed_updates: ['message', 'callback_query'],
      drop_pending_updates: false,
    });

    if (!setRes.ok) {
      res.status(502).json({error: setRes.error || 'Telegram setWebhook failed.'});
      return;
    }

    await callTelegramBotMethod(botToken, 'setMyCommands', {
      commands: [
        {command: 'start', description: 'Open SUPER MINI SHOP / បើកកម្មវិធីហាង'},
        {command: 'myshop', description: 'Manage my shop / គ្រប់គ្រងហាងរបស់ខ្ញុំ'},
        {command: 'help', description: 'Bot guide & support / ជំនួយការប្រើប្រាស់'},
      ],
    });

    const auditEntry = appendAdminAudit({
      actorName: session.actorName,
      action: 'TELEGRAM_SET_WEBHOOK',
      targetType: 'telegram_bot',
      targetId: 'webhook',
      details: `Registered Telegram webhook -> ${webhookUrl}`,
      severity: 'info',
    });
    await persistDb(['adminLogs']);
    res.json({ok: true, webhookUrl, auditEntry});
  });

  app.post('/api/admin/telegram/test', requireSuperAdminBearer, async (req, res) => {
    const botToken = cleanServerEnv(process.env.TELEGRAM_BOT_TOKEN);
    if (!botToken) {
      res.status(400).json({error: 'TELEGRAM_BOT_TOKEN is not configured on the server.'});
      return;
    }
    const chatId = (db.systemSettings.superAdminTelegramChatId || '').trim();
    if (!isValidTelegramChatId(chatId)) {
      res.status(400).json({
        error: 'Configure a valid numeric Super Admin Telegram Chat ID first (then send /start to your bot).',
      });
      return;
    }

    const origin = resolvePublicAppOrigin(req);
    const httpsOrigin = origin.startsWith('https://') ? origin : null;
    const sendRes = await sendTelegramBotAlertDetailed({
      chatId,
      text: [
        '✅ SUPER MINI SHOP · Telegram Bot Test Successful!',
        `━━━━━━━━━━━━━━━━━━`,
        `🤖 Bot Handle: ${db.systemSettings.botUsername || '@SuperMiniShopBot'}`,
        `🗄️ Storage: Supabase PostgreSQL (${db.shops.length} shops, ${db.orders.length} orders)`,
        `🌐 App URL: ${origin}`,
      ].join('\n'),
      replyMarkup: httpsOrigin
        ? {
            inline_keyboard: [
              [{text: '🛡️ Open Super Admin', web_app: {url: `${httpsOrigin}/#/admin`}}],
            ],
          }
        : undefined,
    });

    if (!sendRes.ok) {
      res.status(502).json({error: sendRes.error || 'Failed to deliver Telegram test message.'});
      return;
    }
    res.json({ok: true});
  });

  app.post('/api/telegram/webhook', async (req, res) => {
    const expectedSecret = cleanServerEnv(process.env.TELEGRAM_WEBHOOK_SECRET);
    const headerSecret = String(req.headers['x-telegram-bot-api-secret-token'] || '').trim();
    if (expectedSecret && (!headerSecret || !safeEqualStrings(headerSecret, expectedSecret))) {
      res.status(401).json({error: 'Unauthorized webhook secret.'});
      return;
    }

    const update = (req.body || {}) as {
      message?: {
        text?: string;
        chat?: {id?: number | string};
        from?: {id?: number | string; username?: string; first_name?: string};
      };
      callback_query?: {
        id?: string;
        data?: string;
        from?: {id?: number | string; username?: string; first_name?: string};
        message?: {chat?: {id?: number | string}};
      };
    };

    const botToken = cleanServerEnv(process.env.TELEGRAM_BOT_TOKEN);
    const origin = resolvePublicAppOrigin(req);
    const httpsOrigin = origin.startsWith('https://') ? origin : null;

    if (update.callback_query?.id) {
      if (botToken) {
        await callTelegramBotMethod(botToken, 'answerCallbackQuery', {
          callback_query_id: update.callback_query.id,
        });
      }
      const cbChatId =
        update.callback_query.message?.chat?.id !== undefined
          ? String(update.callback_query.message.chat.id).trim()
          : update.callback_query.from?.id !== undefined
            ? String(update.callback_query.from.id).trim()
            : '';
      if (isValidTelegramChatId(cbChatId) && update.callback_query.data === 'help') {
        await sendTelegramBotAlertDetailed({
          chatId: cbChatId,
          text: [
            '📘 ជំនួយ SUPER MINI SHOP Bot',
            '• /start — បើកកម្មវិធីបង្កើត ឬគ្រប់គ្រងហាង',
            '• /myshop — មើលព័ត៌មានហាង និងបើកផ្ទាំងគ្រប់គ្រង',
            '• រាល់ការបញ្ជាទិញថ្មី នឹងផ្ញើសារជូនដំណឹងមកទីនេះភ្លាមៗ!',
          ].join('\n'),
        });
      }
      res.json({ok: true});
      return;
    }

    const messageText = typeof update?.message?.text === 'string' ? update.message.text.trim() : '';
    const chatIdRaw = update?.message?.chat?.id !== undefined ? String(update.message.chat.id).trim() : '';
    if (!isValidTelegramChatId(chatIdRaw)) {
      res.json({ok: true});
      return;
    }

    const senderId =
      update?.message?.from?.id !== undefined ? String(update.message.from.id).trim() : chatIdRaw;
    const senderUsername = (update?.message?.from?.username || '')
      .replace(/^@/, '')
      .toLowerCase();

    const ownerProfile = db.profiles.find(
      (p) =>
        p.telegramUserId === senderId ||
        p.telegramUserId === chatIdRaw ||
        (senderUsername && p.username.toLowerCase() === senderUsername),
    );
    const ownerShop = ownerProfile
      ? db.shops.find((s) => s.ownerId === ownerProfile.id)
      : undefined;

    const cmd = messageText.split(/\s+/)[0]?.toLowerCase() || '';

    if (cmd.startsWith('/help') || /^help$/i.test(messageText)) {
      const supportHandle = db.systemSettings.superAdminTelegramHandle || '';
      const result = await sendTelegramBotAlertDetailed({
        chatId: chatIdRaw,
        text: [
          '📘 ជំនួយ SUPER MINI SHOP Bot · Help',
          '━━━━━━━━━━━━━━━━━━',
          '1️⃣ ចុចប៊ូតុងខាងក្រោមដើម្បីបង្កើតហាងក្នុង ១០ វិនាទី (1 Telegram = 1 Shop)',
          '2️⃣ ប្រើ /myshop ដើម្បីបើកផ្ទាំងគ្រប់គ្រងហាង និងតំណលក់របស់អ្នក',
          '3️⃣ ពេលអតិថិជនបញ្ជាទិញ ឬផ្ញើវិក្កយបត្រ QR Bot នឹងផ្ញើសារប្រាប់ភ្លាមៗ',
          supportHandle ? `💬 ទាក់ទង Admin: ${supportHandle}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        replyMarkup: httpsOrigin
          ? {
              inline_keyboard: [
                [
                  {
                    text: ownerShop ? '🏪 បើកផ្ទាំងគ្រប់គ្រងហាង' : '🚀 បង្កើតហាងរបស់ខ្ញុំ',
                    web_app: {url: ownerShop ? `${httpsOrigin}/#/owner` : `${httpsOrigin}/#/onboarding`},
                  },
                ],
              ],
            }
          : undefined,
      });
      res.json({ok: result.ok, ...(result.error ? {error: result.error} : {})});
      return;
    }

    if (cmd.startsWith('/myshop') || cmd.startsWith('/orders')) {
      if (ownerShop) {
        const shopOrdersCount = db.orders.filter((o) => o.shopId === ownerShop.id).length;
        const pendingOrdersCount = db.orders.filter(
          (o) => o.shopId === ownerShop.id && o.status === 'Pending',
        ).length;
        const storefrontUrl = `${origin}/#/shop/${ownerShop.slug}`;
        const ownerAdminUrl = `${origin}/#/owner`;
        const result = await sendTelegramBotAlertDetailed({
          chatId: chatIdRaw,
          text: [
            `🏪 ${ownerShop.name.km} (${ownerShop.name.en})`,
            `━━━━━━━━━━━━━━━━━━`,
            `🔗 តំណហាង: ${storefrontUrl}`,
            `📊 ការបញ្ជាទិញសរុប: ${shopOrdersCount} (រង់ចាំ: ${pendingOrdersCount})`,
            `🟢 ស្ថានភាព: ${ownerShop.status === 'active' ? 'កំពុងបើកលក់ · Active' : 'បានផ្អាក · Disabled'}`,
          ].join('\n'),
          replyMarkup: httpsOrigin
            ? {
                inline_keyboard: [
                  [{text: '📦 Open Shop Admin / គ្រប់គ្រងហាង', web_app: {url: `${httpsOrigin}/#/owner`}}],
                  [{text: '🛍️ Open Storefront / មើលហាង', web_app: {url: `${httpsOrigin}/#/shop/${ownerShop.slug}`}}],
                ],
              }
            : {
                inline_keyboard: [[{text: '📦 Open Shop Admin', url: ownerAdminUrl}]],
              },
        });
        res.json({ok: result.ok, ...(result.error ? {error: result.error} : {})});
        return;
      }

      const result = await sendTelegramBotAlertDetailed({
        chatId: chatIdRaw,
        text: httpsOrigin
          ? '🛍️ អ្នកមិនទាន់មានហាងនៅឡើយទេ!\nចុចប៊ូតុងខាងក្រោមដើម្បីបង្កើតហាងរបស់អ្នកដោយឥតគិតថ្លៃ៖'
          : `🛍️ You don't have a shop yet. Create one here: ${origin}/#/onboarding`,
        replyMarkup: httpsOrigin
          ? {
              inline_keyboard: [
                [{text: '🚀 បង្កើតហាងឥឡូវនេះ · Create Shop', web_app: {url: `${httpsOrigin}/#/onboarding`}}],
              ],
            }
          : undefined,
      });
      res.json({ok: result.ok, ...(result.error ? {error: result.error} : {})});
      return;
    }

    if (cmd.startsWith('/start')) {
      const startParam = messageText.slice(cmd.length).trim();
      const targetShopSlug = startParam.startsWith('shop_') ? startParam.slice('shop_'.length) : '';
      const linkedShop = targetShopSlug
        ? db.shops.find((s) => s.slug.toLowerCase() === targetShopSlug.toLowerCase())
        : undefined;

      if (linkedShop && httpsOrigin) {
        const result = await sendTelegramBotAlertDetailed({
          chatId: chatIdRaw,
          text: `🛍️ សូមស្វាគមន៍មកកាន់ ${linkedShop.name.km} (${linkedShop.name.en})!\nចុចប៊ូតុងខាងក្រោមដើម្បីមើលទំនិញ និងបញ្ជាទិញ៖`,
          replyMarkup: {
            inline_keyboard: [
              [{text: `🛍️ បើកហាង ${linkedShop.name.en}`, web_app: {url: `${httpsOrigin}/#/shop/${linkedShop.slug}`}}],
            ],
          },
        });
        res.json({ok: result.ok, ...(result.error ? {error: result.error} : {})});
        return;
      }

      const replyMarkup: TelegramInlineKeyboardMarkup | undefined = httpsOrigin
        ? ownerShop
          ? {
              inline_keyboard: [
                [{text: '📦 បើកផ្ទាំងគ្រប់គ្រងហាង · Shop Admin', web_app: {url: `${httpsOrigin}/#/owner`}}],
                [{text: '🛍️ មើលហាងរបស់ខ្ញុំ · Storefront', web_app: {url: `${httpsOrigin}/#/shop/${ownerShop.slug}`}}],
                [{text: 'ℹ️ ជំនួយ · Help', callback_data: 'help'}],
              ],
            }
          : {
              inline_keyboard: [
                [{text: '🚀 បើក SUPER MINI SHOP · Create Shop', web_app: {url: `${httpsOrigin}/#/onboarding`}}],
                [{text: 'ℹ️ ជំនួយ · Help', callback_data: 'help'}],
              ],
            }
        : undefined;

      const result = await sendTelegramBotAlertDetailed({
        chatId: chatIdRaw,
        text: ownerShop
          ? `👋 សូមស្វាគមន៍ការត្រឡប់មកវិញ, ${ownerProfile?.firstName || 'Merchant'}!\n🏪 ហាងរបស់អ្នក៖ ${ownerShop.name.km} (/${ownerShop.slug})\nចុចប៊ូតុងខាងក្រោមដើម្បីគ្រប់គ្រងហាង ឬមើលការបញ្ជាទិញ៖`
          : httpsOrigin
            ? `🛍️ សូមស្វាគមន៍មកកាន់ SUPER MINI SHOP!\nTelegram ID របស់អ្នកគឺ ${chatIdRaw}។ ចុចប៊ូតុងខាងក្រោមដើម្បីបង្កើតហាងអនឡាញរបស់អ្នកភ្លាមៗ៖`
            : `🛍️ Welcome to SUPER MINI SHOP!\nOpen app: ${origin}`,
        replyMarkup,
      });
      res.json({ok: result.ok, ...(result.error ? {error: result.error} : {})});
      return;
    }

    res.json({ok: true});
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({error: 'API route not found.'});
  });

  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled server error:', err);
    if (res.headersSent) return;
    if (req.path.startsWith('/api/')) {
      res.status(500).json({error: 'Internal server error.'});
      return;
    }
    res.status(500).send('Internal server error.');
  });

  return app;
}
