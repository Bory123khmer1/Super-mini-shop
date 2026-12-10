// Supabase Edge Function: telegram-notify
// Sends deduplicated notifications via Telegram Bot API using server-only TELEGRAM_BOT_TOKEN.

import {serve} from 'https://deno.land/std@0.208.0/http/server.ts';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.45.0';

serve(async (req) => {
  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  const {shopId, telegramUserId, eventKey, text} = await req.json();

  const {error: dedupeErr} = await supabase.from('telegram_notifications').insert({
    shop_id: shopId,
    telegram_user_id: telegramUserId,
    event_key: eventKey,
    status: 'queued',
  });

  if (dedupeErr) {
    return new Response(JSON.stringify({deduplicated: true}), {headers: {'Content-Type': 'application/json'}});
  }

  if (botToken) {
    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({chat_id: telegramUserId, text}),
    });
  }

  return new Response(JSON.stringify({sent: true}), {headers: {'Content-Type': 'application/json'}});
});
