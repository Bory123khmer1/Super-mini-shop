// Supabase Edge Function: create-shop
// Enforces 1 Telegram User = 1 Shop and server-side slug uniqueness.

import {serve} from 'https://deno.land/std@0.208.0/http/server.ts';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.49.1';

serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', {status: 405});
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  const {ownerId, shopTypeId, slug, nameKm, nameEn, defaultLanguage, currency, phone, address} = await req.json();

  const normalizedSlug = String(slug || '').toLowerCase().replace(/[^a-z0-9-]/g, '-');
  const {data: existingOwnerShop} = await supabase.from('shops').select('id').eq('owner_id', ownerId).maybeSingle();
  if (existingOwnerShop) {
    return new Response(JSON.stringify({error: 'Owner already owns a shop (1:1 rule)'}), {status: 409});
  }

  const {data: slugClash} = await supabase.from('shops').select('id').eq('slug', normalizedSlug).maybeSingle();
  if (slugClash) {
    return new Response(JSON.stringify({error: 'Shop slug already taken'}), {status: 409});
  }

  const {data: shop, error} = await supabase
    .from('shops')
    .insert({
      owner_id: ownerId,
      shop_type_id: shopTypeId,
      slug: normalizedSlug,
      name_km: nameKm,
      name_en: nameEn,
      default_language: defaultLanguage || 'km',
      currency: currency || 'USD',
    })
    .select()
    .single();

  if (error) return new Response(JSON.stringify({error: error.message}), {status: 400});
  await supabase.from('shop_settings').insert({shop_id: shop.id, phone, address});
  return new Response(JSON.stringify({shop}), {headers: {'Content-Type': 'application/json'}});
});
