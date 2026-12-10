// Supabase Edge Function: telegram-webhook
// Handles Telegram bot /start and menu commands with webhook secret verification.

import {serve} from 'https://deno.land/std@0.208.0/http/server.ts';

serve(async (req) => {
  const expectedSecret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET');
  const headerSecret = req.headers.get('x-telegram-bot-api-secret-token');
  if (expectedSecret && headerSecret !== expectedSecret) {
    return new Response('Unauthorized', {status: 401});
  }

  const update = await req.json();
  const messageText = update?.message?.text || '';
  const chatId = update?.message?.chat?.id;
  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
  const appUrl = Deno.env.get('APP_URL') || 'https://super-mini-shop.wasmer.app';

  if (chatId && botToken && messageText.startsWith('/start')) {
    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        chat_id: chatId,
        text: 'Welcome to SUPER MINI SHOP! One Account. One Shop. One Powerful Platform.',
        reply_markup: {
          inline_keyboard: [
            [{text: 'Open SUPER MINI SHOP', web_app: {url: appUrl}}],
            [{text: 'Create My Shop'}, {text: 'Open My Shop'}],
            [{text: 'My Subscription'}, {text: 'Help & Support'}],
          ],
        },
      }),
    });
  }

  return new Response(JSON.stringify({ok: true}), {headers: {'Content-Type': 'application/json'}});
});
