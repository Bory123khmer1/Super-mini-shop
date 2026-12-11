import {createClient, type SupabaseClient} from '@supabase/supabase-js';

export type PublicSupabaseEnvVar = 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY';

export interface SupabaseClientConfigStatus {
  configured: boolean;
  urlValid: boolean;
  anonKeyValid: boolean;
  missingVars: PublicSupabaseEnvVar[];
  error: string | null;
}

interface ValidatedSupabaseConfig {
  url: string;
  anonKey: string;
}

const PLACEHOLDER_RE = /^(your[_-]|<|placeholder|example|changeme|undefined|null)/i;

let cachedClient: SupabaseClient | null = null;
let cachedConfigKey: string | null = null;

function readTrimmedEnv(name: PublicSupabaseEnvVar): string {
  const raw = import.meta.env?.[name];
  return typeof raw === 'string' ? raw.trim() : '';
}

function isPlaceholderValue(value: string): boolean {
  return !value || PLACEHOLDER_RE.test(value);
}

function decodeJwtRole(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const parsed = JSON.parse(atob(padded)) as {role?: unknown};
    return typeof parsed.role === 'string' ? parsed.role : null;
  } catch {
    return null;
  }
}

function validateSupabaseUrl(rawUrl: string): {ok: true; origin: string} | {ok: false; reason: string} {
  if (isPlaceholderValue(rawUrl)) {
    return {ok: false, reason: 'VITE_SUPABASE_URL is missing or uses a placeholder value.'};
  }
  try {
    const parsed = new URL(rawUrl);
    const isHttps = parsed.protocol === 'https:';
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');

    if (!isHttps && !isLocalHttp) {
      return {
        ok: false,
        reason: 'VITE_SUPABASE_URL must use https:// (or http://localhost for local development).',
      };
    }
    if (parsed.username || parsed.password) {
      return {ok: false, reason: 'VITE_SUPABASE_URL must not contain embedded credentials.'};
    }
    return {ok: true, origin: parsed.origin};
  } catch {
    return {ok: false, reason: 'VITE_SUPABASE_URL is not a valid URL.'};
  }
}

function validateSupabaseAnonKey(rawKey: string): {ok: true; key: string} | {ok: false; reason: string} {
  if (isPlaceholderValue(rawKey)) {
    return {ok: false, reason: 'VITE_SUPABASE_ANON_KEY is missing or uses a placeholder value.'};
  }
  if (rawKey.startsWith('sb_secret_')) {
    return {
      ok: false,
      reason: 'VITE_SUPABASE_ANON_KEY must be a public anon/publishable key, not a secret key.',
    };
  }
  const jwtRole = decodeJwtRole(rawKey);
  if (jwtRole === 'service_role') {
    return {
      ok: false,
      reason: 'Refusing to initialize browser client with a service_role key in VITE_SUPABASE_ANON_KEY.',
    };
  }
  if (rawKey.length < 20) {
    return {ok: false, reason: 'VITE_SUPABASE_ANON_KEY appears incomplete or invalid.'};
  }
  return {ok: true, key: rawKey};
}

function resolveValidatedConfig(): {
  config: ValidatedSupabaseConfig | null;
  status: SupabaseClientConfigStatus;
} {
  const rawUrl = readTrimmedEnv('VITE_SUPABASE_URL');
  const rawAnonKey = readTrimmedEnv('VITE_SUPABASE_ANON_KEY');

  const missingVars: PublicSupabaseEnvVar[] = [];
  if (!rawUrl) missingVars.push('VITE_SUPABASE_URL');
  if (!rawAnonKey) missingVars.push('VITE_SUPABASE_ANON_KEY');

  const urlCheck = validateSupabaseUrl(rawUrl);
  const keyCheck = validateSupabaseAnonKey(rawAnonKey);

  const error =
    missingVars.length > 0
      ? `Missing environment variable(s): ${missingVars.join(', ')}.`
      : !urlCheck.ok
        ? urlCheck.reason
        : !keyCheck.ok
          ? keyCheck.reason
          : null;

  const configured = urlCheck.ok && keyCheck.ok;

  return {
    config: configured ? {url: urlCheck.origin, anonKey: keyCheck.key} : null,
    status: {
      configured,
      urlValid: urlCheck.ok,
      anonKeyValid: keyCheck.ok,
      missingVars,
      error,
    },
  };
}

/**
 * Returns non-secret validation diagnostics for VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.
 */
export function getSupabaseClientStatus(): SupabaseClientConfigStatus {
  return resolveValidatedConfig().status;
}

/**
 * Returns true only when both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY pass validation.
 */
export function isPublicSupabaseConfigured(): boolean {
  return resolveValidatedConfig().status.configured;
}

/**
 * Safe browser-side Supabase client helper.
 * Uses only VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (never private/service_role keys).
 * Returns null safely when Supabase browser environment variables are missing or invalid.
 */
export function getPublicSupabaseClient(): SupabaseClient | null {
  const {config} = resolveValidatedConfig();
  if (!config) {
    cachedClient = null;
    cachedConfigKey = null;
    return null;
  }

  const nextKey = `${config.url}::${config.anonKey}`;
  if (cachedClient && cachedConfigKey === nextKey) {
    return cachedClient;
  }

  cachedClient = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  cachedConfigKey = nextKey;
  return cachedClient;
}

/**
 * Strict browser-side Supabase client helper.
 * Throws a clear error when VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY is missing or invalid.
 */
export function requirePublicSupabaseClient(): SupabaseClient {
  const {config, status} = resolveValidatedConfig();
  if (!config) {
    throw new Error(
      status.error || 'Supabase browser environment variables (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) are not configured.',
    );
  }
  const client = getPublicSupabaseClient();
  if (!client) {
    throw new Error('Failed to initialize Supabase client.');
  }
  return client;
}

export const supabase: SupabaseClient | null = getPublicSupabaseClient();
