// Supabase Edge Function: telegram-webhook
// Handles Telegram bot /start, /myshop, /help, and callback_query events
// with webhook secret verification and resilient fetch error handling.

import {serve} from 'https://deno.land/std@0.208.0/http/server.ts';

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

function resolveHttpsAppUrl(): string | null {
  const raw = cleanEnv(Deno.env.get('APP_URL') || Deno.env.get('VITE_APP_URL'));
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

async function callTelegram(botToken: string, method: string, payload: Record<string, unknown>) {
  return fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/${method}`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(4500),
  });
}

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({error: 'Method not allowed'}), {
      status: 405,
      headers: {'Content-Type': 'application/json'},
    });
  }

  const expectedSecret = cleanEnv(Deno.env.get('TELEGRAM_WEBHOOK_SECRET'));
  const headerSecret = (req.headers.get('x-telegram-bot-api-secret-token') || '').trim();
  if (expectedSecret && (!headerSecret || !safeEqual(headerSecret, expectedSecret))) {
    return new Response('Unauthorized', {status: 401});
  }

  const update = (await req.json().catch(() => ({}))) as {
    message?: {text?: string; chat?: {id?: number | string}};
    callback_query?: {id?: string; data?: string; message?: {chat?: {id?: number | string}}};
  };
  const botToken = cleanEnv(Deno.env.get('TELEGRAM_BOT_TOKEN'));
  const appUrl = resolveHttpsAppUrl();

  if (update.callback_query?.id && botToken) {
    try {
      await callTelegram(botToken, 'answerCallbackQuery', {
        callback_query_id: update.callback_query.id,
      });
    } catch {
      // Ignore callback answer timeout
    }
    return new Response(JSON.stringify({ok: true}), {headers: {'Content-Type': 'application/json'}});
  }

  const messageText = String(update?.message?.text || '').trim();
  const cmd = messageText.split(/\s+/)[0]?.toLowerCase() || '';
  const chatId = update?.message?.chat?.id;

  if (chatId && botToken && (cmd.startsWith('/start') || cmd.startsWith('/myshop') || cmd.startsWith('/help'))) {
    const targetPath = cmd.startsWith('/myshop') ? '/#/owner' : '/#/onboarding';
    const replyMarkup = appUrl
      ? {
          inline_keyboard: [
            [
              {
                text: cmd.startsWith('/myshop')
                  ? '📦 Open Shop Admin'
                  : '🚀 Open SUPER MINI SHOP',
                web_app: {url: `${appUrl}${targetPath}`},
              },
            ],
          ],
        }
      : undefined;

    const text = cmd.startsWith('/help')
      ? '📘 SUPER MINI SHOP Help\n• /start — Create or open your shop\n• /myshop — Open your Shop Admin dashboard'
      : appUrl
        ? '🛍️ Welcome to SUPER MINI SHOP! Tap below to open your shop.'
        : '🛍️ Welcome to SUPER MINI SHOP! Configure APP_URL to enable the Mini App button.';

    try {
      const res = await callTelegram(botToken, 'sendMessage', {
        chat_id: chatId,
        text,
        ...(replyMarkup ? {reply_markup: replyMarkup} : {}),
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
