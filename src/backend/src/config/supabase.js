import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';

let adminClient = null;
let authClient = null;

function ensureSupabaseConfig(requireServiceRole) {
  if (!env.SUPABASE_URL) {
    throw new Error('SUPABASE_URL is not configured.');
  }
  if (requireServiceRole && !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured.');
  }
  if (!requireServiceRole && !env.SUPABASE_ANON_KEY) {
    throw new Error('SUPABASE_ANON_KEY is not configured.');
  }
}

export function getSupabaseAdminClient() {
  if (!adminClient) {
    ensureSupabaseConfig(true);
    adminClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return adminClient;
}

export function getSupabaseAuthClient() {
  if (!authClient) {
    ensureSupabaseConfig(false);
    authClient = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return authClient;
}
