// Supabase Edge Function: telegram-webhook
// Handles Telegram bot /start and menu commands with webhook secret verification
// and resilient fetch error handling.

import {serve} from 'https://deno.land/std@0.208.0/http/server.ts';

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function resolveHttpsAppUrl(): string | null {
  const raw = (Deno.env.get('APP_URL') || Deno.env.get('VITE_APP_URL') || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({error: 'Method not allowed'}), {
      status: 405,
      headers: {'Content-Type': 'application/json'},
    });
  }

  const expectedSecret = (Deno.env.get('TELEGRAM_WEBHOOK_SECRET') || '').trim();
  const headerSecret = (req.headers.get('x-telegram-bot-api-secret-token') || '').trim();
  if (expectedSecret && (!headerSecret || !safeEqual(headerSecret, expectedSecret))) {
    return new Response('Unauthorized', {status: 401});
  }

  const update = (await req.json().catch(() => ({}))) as {
    message?: {text?: string; chat?: {id?: number | string}};
  };
  const messageText = String(update?.message?.text || '').trim();
  const chatId = update?.message?.chat?.id;
  const botToken = (Deno.env.get('TELEGRAM_BOT_TOKEN') || '').trim();
  const appUrl = resolveHttpsAppUrl();

  if (chatId && botToken && messageText.startsWith('/start')) {
    const replyMarkup = appUrl
      ? {
          inline_keyboard: [
            [{text: 'Open SUPER MINI SHOP', web_app: {url: appUrl}}],
          ],
        }
      : undefined;

    try {
      const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          chat_id: chatId,
          text: appUrl
            ? 'Welcome to SUPER MINI SHOP! Tap below to open your shop.'
            : 'Welcome to SUPER MINI SHOP! Configure APP_URL to enable the Mini App button.',
          ...(replyMarkup ? {reply_markup: replyMarkup} : {}),
        }),
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) {
        return new Response(JSON.stringify({ok: false, status: res.status}), {
          headers: {'Content-Type': 'application/json'},
        });
      }
    } catch (err) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: err instanceof Error ? err.message : 'Telegram API request failed',
        }),
        {headers: {'Content-Type': 'application/json'}},
      );
    }
  }

  return new Response(JSON.stringify({ok: true}), {headers: {'Content-Type': 'application/json'}});
});
