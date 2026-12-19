import {
  getDataBackendMode,
  getPublicSupabaseConfig,
  getTurnstileSiteKey,
  isMockBackendEnabled,
} from "@/lib/config/env";

describe("env config & backend mode selector", () => {
  test("defaults to mock backend when Supabase env vars or mode flag are absent", () => {
    expect(getDataBackendMode({})).toBe("mock");
    expect(isMockBackendEnabled({})).toBe(true);
    expect(getPublicSupabaseConfig({})).toBeNull();
    expect(getTurnstileSiteKey({})).toBeNull();
  });

  test("treats blank or whitespace-only values as absent", () => {
    const blankEnv = {
      NEXT_PUBLIC_DATA_BACKEND: "   ",
      NEXT_PUBLIC_SUPABASE_URL: "  ",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "\t\n",
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "   ",
    };

    expect(getDataBackendMode(blankEnv)).toBe("mock");
    expect(isMockBackendEnabled(blankEnv)).toBe(true);
    expect(getPublicSupabaseConfig(blankEnv)).toBeNull();
    expect(getTurnstileSiteKey(blankEnv)).toBeNull();
  });

  test("selects supabase backend when configured and trims values", () => {
    const supabaseEnv = {
      NEXT_PUBLIC_SUPABASE_URL: "  https://demo.supabase.co  ",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: " anon-key-123 ",
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: " 0x4AAAAAAA ",
    };

    expect(getDataBackendMode(supabaseEnv)).toBe("supabase");
    expect(isMockBackendEnabled(supabaseEnv)).toBe(false);
    expect(getPublicSupabaseConfig(supabaseEnv)).toEqual({
      url: "https://demo.supabase.co",
      anonKey: "anon-key-123",
    });
    expect(getTurnstileSiteKey(supabaseEnv)).toBe("0x4AAAAAAA");
    expect(
      getDataBackendMode({ ...supabaseEnv, NEXT_PUBLIC_DATA_BACKEND: "mock" })
    ).toBe("mock");
    expect(
      isMockBackendEnabled({ ...supabaseEnv, NEXT_PUBLIC_DATA_BACKEND: "mock" })
    ).toBe(true);
  });

  test("throws an explicit Indonesian error when NEXT_PUBLIC_DATA_BACKEND is supabase without required config", () => {
    expect(() =>
      getDataBackendMode({ NEXT_PUBLIC_DATA_BACKEND: "supabase" })
    ).toThrow(/NEXT_PUBLIC_SUPABASE_URL.*NEXT_PUBLIC_SUPABASE_ANON_KEY/);

    expect(() =>
      getPublicSupabaseConfig({
        NEXT_PUBLIC_DATA_BACKEND: "supabase",
        NEXT_PUBLIC_SUPABASE_URL: "https://demo.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "   ",
      })
    ).toThrow(/NEXT_PUBLIC_SUPABASE_ANON_KEY/);

    expect(() =>
      getPublicSupabaseConfig({
        NEXT_PUBLIC_DATA_BACKEND: "supabase",
        NEXT_PUBLIC_SUPABASE_URL: "",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key-123",
      })
    ).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  test("rejects unrecognized NEXT_PUBLIC_DATA_BACKEND values with and without Supabase config", () => {
    expect(() =>
      getDataBackendMode({ NEXT_PUBLIC_DATA_BACKEND: "supabse" })
    ).toThrow(/mock.*supabase/i);

    expect(() =>
      getDataBackendMode({
        NEXT_PUBLIC_DATA_BACKEND: "supabse",
        NEXT_PUBLIC_SUPABASE_URL: "https://demo.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key-123",
      })
    ).toThrow(/mock.*supabase/i);
  });
});
