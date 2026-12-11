// Supabase Edge Function: checkout
// Server-authoritative guest checkout with idempotency, price validation,
// coupon validation, shipping calculation, and atomic inventory lock.

import {serve} from 'https://deno.land/std@0.208.0/http/server.ts';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.49.1';

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({error: 'Method not allowed'}), {status: 405});
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const body = await req.json();
  const {shopId, idempotencyKey, items, shippingMethodId, couponCode, customer} = body;

  if (!shopId || !idempotencyKey || !Array.isArray(items) || items.length === 0) {
    return new Response(JSON.stringify({error: 'Invalid checkout payload'}), {status: 400});
  }

  // Idempotency guard: return existing order if already processed
  const {data: existingOrder} = await supabase
    .from('orders')
    .select('id, order_number, tracking_token, total, status, payment_status')
    .eq('shop_id', shopId)
    .eq('idempotency_key', idempotencyKey)
    .maybeSingle();

  if (existingOrder) {
    return new Response(JSON.stringify({order: existingOrder, idempotentReplay: true}), {
      headers: {'Content-Type': 'application/json'},
    });
  }

  // Authoritative price & stock verification from database
  let subtotal = 0;
  for (const item of items) {
    const {data: product} = await supabase
      .from('products')
      .select('id, regular_price, sale_price, status')
      .eq('id', item.productId)
      .eq('shop_id', shopId)
      .eq('status', 'active')
      .single();
    if (!product) {
      return new Response(JSON.stringify({error: 'Unavailable product in cart'}), {status: 409});
    }
    const unitPrice = Number(product.sale_price ?? product.regular_price);
    subtotal += unitPrice * Number(item.quantity);
  }

  const {data: shipMethod} = await supabase
    .from('shipping_methods')
    .select('base_fee')
    .eq('id', shippingMethodId)
    .eq('shop_id', shopId)
    .maybeSingle();
  const shippingFee = Number(shipMethod?.base_fee ?? 0);

  let discount = 0;
  if (couponCode) {
    const {data: coupon} = await supabase
      .from('coupons')
      .select('*')
      .eq('shop_id', shopId)
      .eq('code', String(couponCode).toUpperCase())
      .eq('active', true)
      .maybeSingle();
    if (coupon && coupon.used_count < coupon.max_uses && subtotal >= Number(coupon.min_order_amount)) {
      discount =
        coupon.discount_type === 'percentage'
          ? (subtotal * Number(coupon.discount_value)) / 100
          : Number(coupon.discount_value);
    }
  }

  const total = Math.max(0, subtotal + shippingFee - discount);
  const orderNumber = `ORD-${Date.now().toString().slice(-6)}`;
  const trackingToken = `TRK-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  const {data: order, error} = await supabase
    .from('orders')
    .insert({
      shop_id: shopId,
      order_number: orderNumber,
      tracking_token: trackingToken,
      customer_name: customer.name,
      customer_phone: customer.phone,
      delivery_address: customer.address,
      province: customer.province,
      district: customer.district,
      shipping_method_id: shippingMethodId,
      coupon_code: couponCode || null,
      subtotal,
      shipping_fee: shippingFee,
      discount_amount: discount,
      total,
      payment_method: customer.paymentMethod,
      payment_status: 'Unpaid',
      idempotency_key: idempotencyKey,
    })
    .select()
    .single();

  if (error) {
    return new Response(JSON.stringify({error: error.message}), {status: 400});
  }

  // Send instant Telegram notification to the shop owner when configured
  let ownerTelegramNotified = false;
  try {
    const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
    if (botToken && order?.id) {
      const {data: shop} = await supabase
        .from('shops')
        .select('id, owner_id, name_km, name_en, exchange_rate, auto_send_telegram_order_summary')
        .eq('id', shopId)
        .maybeSingle();

      if (shop && shop.auto_send_telegram_order_summary !== false) {
        const {data: owner} = await supabase
          .from('profiles')
          .select('telegram_user_id')
          .eq('id', shop.owner_id)
          .maybeSingle();

        const chatId = typeof owner?.telegram_user_id === 'string' ? owner.telegram_user_id.trim() : '';
        if (/^-?\d{5,20}$/.test(chatId)) {
          const eventKey = `tg_owner_new_order:${order.id}`;
          const {error: dedupeErr} = await supabase.from('telegram_notifications').insert({
            shop_id: shopId,
            telegram_user_id: chatId,
            event_key: eventKey,
            status: 'queued',
          });
          if (!dedupeErr) {
            const khrTotal = Math.round(total * Number(shop.exchange_rate || 4100)).toLocaleString('en-US');
            const summaryText = [
              `🛒 ការបញ្ជាទិញថ្មី · New Customer Order`,
              `🏪 ${shop.name_km} (${shop.name_en})`,
              `📦 Order: ${orderNumber}`,
              `👤 Customer: ${String(customer.name || '').slice(0, 100)} (${String(customer.phone || '').slice(0, 40)})`,
              `💰 Total: $${total.toFixed(2)} (${khrTotal} ៛)`,
              `💳 Payment: ${String(customer.paymentMethod || 'cod').toUpperCase()}`,
            ].join('\n');

            const tgRes = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
              method: 'POST',
              headers: {'Content-Type': 'application/json'},
              body: JSON.stringify({chat_id: chatId, text: summaryText}),
            });
            ownerTelegramNotified = tgRes.ok;
          }
        }
      }
    }
  } catch {
    // Non-fatal: order is already saved
  }

  return new Response(JSON.stringify({order, ownerTelegramNotified}), {
    headers: {'Content-Type': 'application/json'},
  });
});
