import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { authSessionStorage } from '../data/secure-store-adapter';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** False until a real Supabase project is configured; Connected Families' backend features stay hidden. */
export const isSupabaseConfigured = Boolean(url && anonKey);

/**
 * The publishable anon key is safe to ship in the app (docs/CONNECTED_FAMILIES_PLAN.md: "The
 * publishable client key can ship in the app; a secret/service key must never ship in any
 * build"). Every query runs against the `connected_families` schema, kept separate from
 * whatever else this local Supabase instance hosts.
 */
export const supabase = createClient(url ?? 'https://placeholder.invalid', anonKey ?? 'placeholder', {
  db: { schema: 'connected_families' },
  auth: {
    storage: authSessionStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
