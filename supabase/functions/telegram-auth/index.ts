// Supabase Edge Function: telegram-auth
// Verifies Telegram WebApp initData HMAC-SHA256 on the server using TELEGRAM_BOT_TOKEN.
// Never exposes TELEGRAM_BOT_TOKEN to the browser.

import {serve} from 'https://deno.land/std@0.208.0/http/server.ts';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.49.1';

function cleanEnv(raw: string | undefined): string {
  return (raw || '').replace(/[\r\n]+/g, '').trim().replace(/^["']|["']$/g, '').trim();
}

async function verifyTelegramInitData(initData: string, botToken: string): Promise<Record<string, string> | null> {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');

  const dataCheckString = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const enc = new TextEncoder();
  const secretKey = await crypto.subtle.importKey(
    'raw',
    enc.encode('WebAppData'),
    {name: 'HMAC', hash: 'SHA-256'},
    false,
    ['sign'],
  );
  const secretBytes = await crypto.subtle.sign('HMAC', secretKey, enc.encode(botToken));
  const dataKey = await crypto.subtle.importKey(
    'raw',
    secretBytes,
    {name: 'HMAC', hash: 'SHA-256'},
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', dataKey, enc.encode(dataCheckString));
  const computedHex = Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  if (computedHex !== hash) return null;

  // Reject stale initData older than 24 hours
  const authDate = Number(params.get('auth_date') || 0);
  if (!authDate || Math.abs(Math.floor(Date.now() / 1000) - authDate) > 86400) return null;

  const out: Record<string, string> = {};
  params.forEach((v, k) => {
    out[k] = v;
  });
  return out;
}

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({error: 'Method not allowed'}), {status: 405});
  }
  const botToken = cleanEnv(Deno.env.get('TELEGRAM_BOT_TOKEN'));
  const supabaseUrl = cleanEnv(Deno.env.get('SUPABASE_URL'));
  const serviceRoleKey = cleanEnv(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
  if (!botToken || !supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({error: 'Server configuration incomplete'}), {status: 500});
  }

  const {initData} = await req.json();
  const verified = await verifyTelegramInitData(String(initData || ''), botToken);
  if (!verified || !verified.user) {
    return new Response(JSON.stringify({error: 'Invalid or expired Telegram initData'}), {status: 401});
  }

  const tgUser = JSON.parse(verified.user);
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const {data: profile, error} = await supabase
    .from('profiles')
    .upsert(
      {
        telegram_user_id: String(tgUser.id),
        username: tgUser.username || null,
        first_name: tgUser.first_name || 'Merchant',
        last_name: tgUser.last_name || null,
      },
      {onConflict: 'telegram_user_id'},
    )
    .select()
    .single();

  if (error) {
    return new Response(JSON.stringify({error: error.message}), {status: 500});
  }

  const {data: shop} = await supabase.from('shops').select('*').eq('owner_id', profile.id).maybeSingle();
  return new Response(JSON.stringify({profile, shop}), {
    headers: {'Content-Type': 'application/json'},
  });
});
