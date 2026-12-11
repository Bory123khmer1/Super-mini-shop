// Supabase Edge Function: telegram-notify
// Handles BOTH:
// 1) Supabase Database Webhook INSERT events on `sms_orders` / `orders`
// 2) Direct authenticated backend invocations `{ shopId, telegramUserId, eventKey, text, photoDataUrl? }`
// Sends instant, deduplicated Telegram Bot notifications to shop owners using TELEGRAM_BOT_TOKEN.

import {serve} from 'https://deno.land/std@0.208.0/http/server.ts';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.49.1';

function cleanEnv(raw: string | undefined): string {
  return (raw || '').replace(/[\r\n]+/g, '').trim().replace(/^["']|["']$/g, '').trim();
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function isValidTelegramChatId(value: unknown): value is string {
  return typeof value === 'string' && /^-?\d{5,20}$/.test(value.trim());
}

function cleanLine(raw: unknown, maxLen = 140): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

async function sendTelegramMessageOrPhoto(params: {
  botToken: string;
  chatId: string;
  text: string;
  photoDataUrl?: string | null;
  appUrl?: string;
}): Promise<{ok: boolean; error?: string}> {
  const {botToken, chatId, text, photoDataUrl, appUrl} = params;
  const replyMarkup =
    appUrl && appUrl.startsWith('https://')
      ? {
          inline_keyboard: [[{text: '📦 Open Shop Admin / បើកផ្ទាំងគ្រប់គ្រង', url: `${appUrl.replace(/\/+$/, '')}/#/owner`}]],
        }
      : undefined;

  const imgMatch =
    typeof photoDataUrl === 'string'
      ? photoDataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([a-z0-9+/=\s]+)$/i)
      : null;

  if (imgMatch) {
    const ext = imgMatch[1].toLowerCase() === 'jpeg' ? 'jpg' : imgMatch[1].toLowerCase();
    const mime = `image/${ext === 'jpg' ? 'jpeg' : ext}`;
    const rawB64 = imgMatch[2].replace(/\s+/g, '');
    const binary = atob(rawB64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const form = new FormData();
    form.append('chat_id', chatId);
    form.append('caption', text.slice(0, 1000));
    form.append('photo', new Blob([bytes], {type: mime}), `receipt.${ext}`);
    if (replyMarkup) {
      form.append('reply_markup', JSON.stringify(replyMarkup));
    }
    const photoRes = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendPhoto`, {
      method: 'POST',
      body: form,
    });
    if (photoRes.ok) {
      return {ok: true};
    }
  }

  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text: text.slice(0, 4000),
    disable_web_page_preview: true,
  };
  if (replyMarkup) {
    payload.reply_markup = replyMarkup;
  }

  const msgRes = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
  if (!msgRes.ok) {
    const errText = await msgRes.text().catch(() => '');
    return {ok: false, error: `Telegram HTTP ${msgRes.status}${errText ? `: ${errText.slice(0, 120)}` : ''}`};
  }
  return {ok: true};
}

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({error: 'Method not allowed'}), {
      status: 405,
      headers: {'Content-Type': 'application/json'},
    });
  }

  const supabaseUrl = cleanEnv(Deno.env.get('SUPABASE_URL'));
  const serviceRoleKey = cleanEnv(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
  const webhookSecret = cleanEnv(Deno.env.get('TELEGRAM_WEBHOOK_SECRET'));
  const botToken = cleanEnv(Deno.env.get('TELEGRAM_BOT_TOKEN'));
  const appUrl = cleanEnv(Deno.env.get('APP_URL') || Deno.env.get('VITE_APP_URL'));

  const headerSecret = req.headers.get('x-webhook-secret') || '';
  const authHeader = req.headers.get('authorization') || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  const secretValid = Boolean(webhookSecret && headerSecret && safeEqual(headerSecret, webhookSecret));
  const serviceValid = Boolean(serviceRoleKey && bearerToken && safeEqual(bearerToken, serviceRoleKey));
  if (!secretValid && !serviceValid) {
    return new Response(JSON.stringify({error: 'Unauthorized'}), {
      status: 401,
      headers: {'Content-Type': 'application/json'},
    });
  }

  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({error: 'Supabase environment variables are missing'}), {
      status: 500,
      headers: {'Content-Type': 'application/json'},
    });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  // 1) Supabase Database Webhook INSERT event on `sms_orders` or `orders`
  if (body.type === 'INSERT' && body.record && typeof body.record === 'object') {
    const tableName = String(body.table || 'sms_orders');
    const record = body.record as Record<string, unknown>;
    const orderId = String(record.id || '').trim();
    const shopId = String(record.shop_id || '').trim();

    if (!orderId || !shopId) {
      return new Response(JSON.stringify({skipped: true, reason: 'Missing order id or shop_id'}), {
        headers: {'Content-Type': 'application/json'},
      });
    }

    const isSmsTable = tableName === 'sms_orders';
    const {data: shop} = await supabase
      .from(isSmsTable ? 'sms_shops' : 'shops')
      .select('id, owner_id, name_km, name_en, exchange_rate, auto_send_telegram_order_summary')
      .eq('id', shopId)
      .maybeSingle();

    if (!shop) {
      return new Response(JSON.stringify({skipped: true, reason: 'Shop not found'}), {
        headers: {'Content-Type': 'application/json'},
      });
    }
    if (shop.auto_send_telegram_order_summary === false) {
      return new Response(JSON.stringify({skipped: true, reason: 'Owner disabled order Telegram alerts'}), {
        headers: {'Content-Type': 'application/json'},
      });
    }

    const {data: owner} = await supabase
      .from(isSmsTable ? 'sms_profiles' : 'profiles')
      .select('telegram_user_id')
      .eq('id', shop.owner_id)
      .maybeSingle();

    const chatId = owner?.telegram_user_id;
    if (!isValidTelegramChatId(chatId)) {
      return new Response(JSON.stringify({skipped: true, reason: 'Shop owner has no valid numeric Telegram chat ID'}), {
        headers: {'Content-Type': 'application/json'},
      });
    }

    const eventKey = `tg_owner_new_order:${orderId}`;
    const {error: dedupeErr} = await supabase.from('sms_telegram_delivery_logs').insert({
      event_key: eventKey,
      shop_id: shopId,
      order_id: orderId,
      telegram_user_id: chatId,
      event_type: 'new_order_webhook',
      status: 'queued',
    });

    if (dedupeErr) {
      if (dedupeErr.code === '23505') {
        return new Response(JSON.stringify({deduplicated: true}), {
          headers: {'Content-Type': 'application/json'},
        });
      }
      // If sms_telegram_delivery_logs doesn't exist yet on legacy schema, fallback to telegram_notifications
      if (!isSmsTable) {
        const {error: legacyErr} = await supabase.from('telegram_notifications').insert({
          shop_id: shopId,
          telegram_user_id: chatId,
          event_key: eventKey,
          status: 'queued',
        });
        if (legacyErr) {
          return new Response(JSON.stringify({deduplicated: true}), {
            headers: {'Content-Type': 'application/json'},
          });
        }
      }
    }

    if (!botToken) {
      await supabase
        .from('sms_telegram_delivery_logs')
        .update({status: 'skipped', error_message: 'TELEGRAM_BOT_TOKEN not configured'})
        .eq('event_key', eventKey);
      return new Response(JSON.stringify({sent: false, reason: 'TELEGRAM_BOT_TOKEN not configured'}), {
        headers: {'Content-Type': 'application/json'},
      });
    }

    const itemsRaw = Array.isArray(record.items) ? (record.items as Array<Record<string, unknown>>) : [];
    const itemLines = itemsRaw.slice(0, 15).map((item) => {
      const pname = item.productName as {km?: string; en?: string} | undefined;
      const label = cleanLine(pname?.km || pname?.en || item.product_name || 'Item', 80);
      const variant = item.variantName ? ` (${cleanLine(item.variantName, 40)})` : '';
      const qty = Number(item.quantity || 1);
      const lineTotal = Number(item.total || 0);
      return `• ${label}${variant} × ${qty} = $${lineTotal.toFixed(2)}`;
    });

    const totalNum = Number(record.total || 0);
    const rate = Number(shop.exchange_rate || 4100);
    const khrTotal = Math.round(totalNum * rate).toLocaleString('en-US');
    const addressLine = cleanLine(
      [record.delivery_address, record.district, record.province].filter(Boolean).join(', '),
      220,
    );

    const text = [
      `🛒 ការបញ្ជាទិញថ្មី · New Customer Order`,
      `━━━━━━━━━━━━━━━━━━`,
      `🏪 ${cleanLine(shop.name_km, 80)} (${cleanLine(shop.name_en, 80)})`,
      `📦 Order: ${cleanLine(record.order_number, 60)}`,
      `👤 Customer: ${cleanLine(record.customer_name, 100)}`,
      `📞 Phone: ${cleanLine(record.customer_phone, 40)}`,
      record.customer_telegram ? `💬 Telegram: ${cleanLine(record.customer_telegram, 60)}` : '',
      addressLine ? `📍 Address: ${addressLine}` : '',
      itemLines.length > 0 ? `\n🛍️ Items:\n${itemLines.join('\n')}` : '',
      `💰 Total: $${totalNum.toFixed(2)} (${khrTotal} ៛)`,
      `💳 Payment: ${cleanLine(record.payment_method, 40)} · ${cleanLine(record.payment_status, 40)}`,
      appUrl ? `👉 Manage Orders: ${appUrl.replace(/\/+$/, '')}/#/owner` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const sendRes = await sendTelegramMessageOrPhoto({
      botToken,
      chatId,
      text,
      photoDataUrl: typeof record.receipt_image_data === 'string' ? record.receipt_image_data : null,
      appUrl,
    });

    await supabase
      .from('sms_telegram_delivery_logs')
      .update({
        status: sendRes.ok ? 'sent' : 'failed',
        error_message: sendRes.error || null,
        sent_at: sendRes.ok ? new Date().toISOString() : null,
      })
      .eq('event_key', eventKey);

    return new Response(JSON.stringify({sent: sendRes.ok, error: sendRes.error}), {
      headers: {'Content-Type': 'application/json'},
    });
  }

  // 2) Direct authenticated notification payload
  const shopId = typeof body.shopId === 'string' ? body.shopId.trim() : '';
  const telegramUserId = typeof body.telegramUserId === 'string' ? body.telegramUserId.trim() : '';
  const eventKey = typeof body.eventKey === 'string' ? body.eventKey.trim() : '';
  const text = typeof body.text === 'string' ? body.text : '';
  const photoDataUrl = typeof body.photoDataUrl === 'string' ? body.photoDataUrl : undefined;

  if (!shopId || !isValidTelegramChatId(telegramUserId) || !eventKey || !text) {
    return new Response(JSON.stringify({error: 'Invalid notification payload'}), {
      status: 400,
      headers: {'Content-Type': 'application/json'},
    });
  }

  const {error: dedupeErr} = await supabase.from('sms_telegram_delivery_logs').insert({
    event_key: eventKey,
    shop_id: shopId,
    telegram_user_id: telegramUserId,
    event_type: 'direct_notify',
    status: 'queued',
  });

  if (dedupeErr?.code === '23505') {
    return new Response(JSON.stringify({deduplicated: true}), {
      headers: {'Content-Type': 'application/json'},
    });
  }

  if (!botToken) {
    return new Response(JSON.stringify({sent: false, reason: 'TELEGRAM_BOT_TOKEN not configured'}), {
      headers: {'Content-Type': 'application/json'},
    });
  }

  const sendRes = await sendTelegramMessageOrPhoto({
    botToken,
    chatId: telegramUserId,
    text,
    photoDataUrl,
    appUrl,
  });

  await supabase
    .from('sms_telegram_delivery_logs')
    .update({
      status: sendRes.ok ? 'sent' : 'failed',
      error_message: sendRes.error || null,
      sent_at: sendRes.ok ? new Date().toISOString() : null,
    })
    .eq('event_key', eventKey);

  return new Response(JSON.stringify({sent: sendRes.ok, error: sendRes.error}), {
    headers: {'Content-Type': 'application/json'},
  });
});
