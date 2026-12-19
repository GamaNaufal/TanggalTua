import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  getPublicSupabaseConfig,
  type PublicSupabaseConfig,
} from "@/lib/config/env";

interface CachedClientEntry {
  url: string;
  anonKey: string;
  client: SupabaseClient;
}

let cachedEntry: CachedClientEntry | null = null;

function validateSupabaseConfig(
  config: PublicSupabaseConfig | null,
): PublicSupabaseConfig {
  const url = config?.url?.trim() ?? "";
  const anonKey = config?.anonKey?.trim() ?? "";

  if (!url || !anonKey) {
    const missing: string[] = [];
    if (!url) missing.push("NEXT_PUBLIC_SUPABASE_URL");
    if (!anonKey) missing.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
    throw new Error(
      `Konfigurasi Supabase belum lengkap: ${missing.join(" dan ")} wajib diisi sebelum membuat klien Supabase.`,
    );
  }

  return { url, anonKey };
}

export function createSupabaseClientForConfig(
  config: PublicSupabaseConfig | null,
): SupabaseClient {
  const { url, anonKey } = validateSupabaseConfig(config);
  return createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

export function getSupabaseClient(): SupabaseClient {
  const config = getPublicSupabaseConfig();
  const validated = validateSupabaseConfig(config);

  if (
    cachedEntry &&
    cachedEntry.url === validated.url &&
    cachedEntry.anonKey === validated.anonKey
  ) {
    return cachedEntry.client;
  }

  const client = createSupabaseClientForConfig(validated);
  cachedEntry = {
    url: validated.url,
    anonKey: validated.anonKey,
    client,
  };
  return client;
}
