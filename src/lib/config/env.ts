export type DataBackendMode = "mock" | "supabase";

export interface PublicSupabaseConfig {
  url: string;
  anonKey: string;
}

export type PublicEnvRecord = Record<string, string | undefined>;

function readDefaultPublicEnv(): PublicEnvRecord {
  // Direct static property reads are required so Next.js inlines NEXT_PUBLIC_* into client bundles.
  return {
    NEXT_PUBLIC_DATA_BACKEND: process.env.NEXT_PUBLIC_DATA_BACKEND,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
  };
}

function readTrimmed(env: PublicEnvRecord, key: string): string | null {
  const value = env[key]?.trim();
  return value ? value : null;
}

export function getPublicSupabaseConfig(
  env: PublicEnvRecord = readDefaultPublicEnv(),
): PublicSupabaseConfig | null {
  const mode = readTrimmed(env, "NEXT_PUBLIC_DATA_BACKEND");
  const url = readTrimmed(env, "NEXT_PUBLIC_SUPABASE_URL");
  const anonKey = readTrimmed(env, "NEXT_PUBLIC_SUPABASE_ANON_KEY");

  if (!url || !anonKey) {
    if (mode === "supabase") {
      const missing: string[] = [];
      if (!url) missing.push("NEXT_PUBLIC_SUPABASE_URL");
      if (!anonKey) missing.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
      throw new Error(
        `Mode backend Supabase aktif (NEXT_PUBLIC_DATA_BACKEND="supabase"), tetapi variabel ${missing.join(" dan ")} belum diisi.`,
      );
    }
    return null;
  }

  return { url, anonKey };
}

export function getDataBackendMode(
  env: PublicEnvRecord = readDefaultPublicEnv(),
): DataBackendMode {
  const mode = readTrimmed(env, "NEXT_PUBLIC_DATA_BACKEND");
  if (mode !== null && mode !== "mock" && mode !== "supabase") {
    throw new Error(
      `Nilai NEXT_PUBLIC_DATA_BACKEND "${mode}" tidak dikenali. Gunakan "mock" atau "supabase".`,
    );
  }
  if (mode === "mock") {
    return "mock";
  }

  const supabaseConfig = getPublicSupabaseConfig(env);
  if (mode === "supabase" || supabaseConfig !== null) {
    return "supabase";
  }

  return "mock";
}

export function isMockBackendEnabled(
  env: PublicEnvRecord = readDefaultPublicEnv(),
): boolean {
  return getDataBackendMode(env) === "mock";
}

export function getTurnstileSiteKey(
  env: PublicEnvRecord = readDefaultPublicEnv(),
): string | null {
  return readTrimmed(env, "NEXT_PUBLIC_TURNSTILE_SITE_KEY");
}
