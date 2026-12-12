import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';

function sanitizeEnvValue(raw: string | undefined): string {
  return (raw ?? '').trim().replace(/^['"]|['"]$/g, '');
}

function isValidHttpUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const supabaseUrl = sanitizeEnvValue(import.meta.env.VITE_SUPABASE_URL);
const supabaseAnonKey = sanitizeEnvValue(import.meta.env.VITE_SUPABASE_ANON_KEY);

function resolveSupabaseSetup(): {
  client: SupabaseClient<Database> | null;
  configured: boolean;
  configError: string | null;
} {
  if (
    !supabaseUrl ||
    !supabaseAnonKey ||
    supabaseUrl.includes('your-project-ref') ||
    supabaseAnonKey.includes('your-supabase-anon-key')
  ) {
    return {
      client: null,
      configured: false,
      configError:
        'Supabase environment variables are missing. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.',
    };
  }

  if (!isValidHttpUrl(supabaseUrl)) {
    return {
      client: null,
      configured: false,
      configError:
        'VITE_SUPABASE_URL must be a valid https:// or http:// Supabase project URL.',
    };
  }

  try {
    const client = createClient<Database>(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    return {
      client,
      configured: true,
      configError: null,
    };
  } catch (err) {
    return {
      client: null,
      configured: false,
      configError:
        err instanceof Error
          ? err.message
          : 'Failed to initialize Supabase client. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
    };
  }
}

const resolved = resolveSupabaseSetup();

export const isSupabaseConfigured = resolved.configured;
export const supabaseConfigError = resolved.configError;
export const supabase: SupabaseClient<Database> | null = resolved.client;

export function getSupabaseClient(): SupabaseClient<Database> {
  if (!supabase) {
    throw new Error(
      supabaseConfigError ??
        'Supabase environment variables are not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.',
    );
  }
  return supabase;
}
