// Supabase Edge Function: admin-api
// Protected Super Admin endpoint; verifies user_roles.role === 'super_admin' and writes admin_logs.

import {serve} from 'https://deno.land/std@0.208.0/http/server.ts';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.45.0';

serve(async (req) => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  const {actorId, action, targetType, targetId, payload} = await req.json();

  const {data: roleRow} = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', actorId)
    .eq('role', 'super_admin')
    .maybeSingle();

  if (!roleRow) {
    return new Response(JSON.stringify({error: 'Forbidden: Super Admin required'}), {status: 403});
  }

  await supabase.from('admin_logs').insert({
    actor_id: actorId,
    action,
    target_type: targetType,
    target_id: targetId,
    details: JSON.stringify(payload || {}),
  });

  return new Response(JSON.stringify({ok: true}), {headers: {'Content-Type': 'application/json'}});
});
