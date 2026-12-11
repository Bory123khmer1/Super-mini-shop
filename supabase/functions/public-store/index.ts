// Supabase Edge Function: public-store
// Serves active shop storefronts and rate-limited public order tracking without exposing private PII.

import {serve} from 'https://deno.land/std@0.208.0/http/server.ts';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const RATE_WINDOW_MS = 60_000;
const MAX_TRACK_REQUESTS = 20;
const ipHits = new Map<string, {count: number; resetAt: number}>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || entry.resetAt < now) {
    ipHits.set(ip, {count: 1, resetAt: now + RATE_WINDOW_MS});
    return true;
  }
  if (entry.count >= MAX_TRACK_REQUESTS) return false;
  entry.count += 1;
  return true;
}

serve(async (req) => {
  const url = new URL(req.url);
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  if (url.pathname.endsWith('/track')) {
    const ip = req.headers.get('x-forwarded-for') || 'unknown';
    if (!checkRateLimit(ip)) {
      return new Response(JSON.stringify({error: 'Too many tracking requests'}), {status: 429});
    }
    const {shopSlug, orderNumber, phoneOrToken} = await req.json();
    const {data: shop} = await supabase
      .from('shops')
      .select('id, name_km, name_en')
      .eq('slug', shopSlug)
      .single();
    if (!shop) return new Response(JSON.stringify({error: 'Shop not found'}), {status: 404});

    const {data: order} = await supabase
      .from('orders')
      .select('order_number, status, payment_status, created_at, total, shipping_fee, customer_phone, tracking_token')
      .eq('shop_id', shop.id)
      .eq('order_number', orderNumber)
      .maybeSingle();

    if (!order || (order.customer_phone !== phoneOrToken && order.tracking_token !== phoneOrToken)) {
      return new Response(JSON.stringify({error: 'Order verification failed'}), {status: 404});
    }

    // Return sanitized summary only (no customer address or full phone)
    return new Response(
      JSON.stringify({
        orderNumber: order.order_number,
        shopName: {km: shop.name_km, en: shop.name_en},
        orderStatus: order.status,
        paymentStatus: order.payment_status,
        orderDate: order.created_at,
        total: order.total,
      }),
      {headers: {'Content-Type': 'application/json'}},
    );
  }

  return new Response(JSON.stringify({ok: true}), {headers: {'Content-Type': 'application/json'}});
});
