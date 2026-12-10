import {createClient, type SupabaseClient} from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;
let initialized = false;

/**
 * Optional public browser-side Supabase client.
 * Uses only VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (never private keys).
 * Returns null safely when Supabase browser env vars are not configured.
 */
export function getPublicSupabaseClient(): SupabaseClient | null {
  if (initialized) return cachedClient;
  initialized = true;

  const url = (import.meta.env.VITE_SUPABASE_URL || '').trim();
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!url || !anonKey) {
    cachedClient = null;
    return null;
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    cachedClient = createClient(parsed.toString(), anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    return cachedClient;
  } catch {
    return null;
  }
}
