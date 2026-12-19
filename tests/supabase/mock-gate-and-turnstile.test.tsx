import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Profile } from "@/lib/domain/types";
import type { MyContributions } from "@/lib/repositories";

const TURNSTILE_SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface MockTurnstileOptions {
  sitekey: string;
  theme?: string;
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => void;
}

const navMocks = vi.hoisted(() => ({
  push: vi.fn(),
  pathname: "/login",
  search: "",
}));

const repoMocks = vi.hoisted(() => ({
  getSession: vi.fn<() => Promise<Profile | null>>().mockResolvedValue(null),
  signIn: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  getMyContributions: vi.fn<() => Promise<MyContributions>>(),
  subscribe: vi.fn(() => () => {}),
  resetMockDatabase: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navMocks.push }),
  usePathname: () => navMocks.pathname,
  useSearchParams: () => new URLSearchParams(navMocks.search),
}));

vi.mock("@/lib/repositories", () => ({
  repositories: {
    auth: {
      getSession: repoMocks.getSession,
      signIn: repoMocks.signIn,
      signUp: repoMocks.signUp,
      signOut: repoMocks.signOut,
      getMyContributions: repoMocks.getMyContributions,
      subscribe: repoMocks.subscribe,
    },
    resetMockDatabase: repoMocks.resetMockDatabase,
  },
}));

const SAMPLE_USER: Profile = {
  id: "u-supabase-1",
  email: "mhs.supabase@example.com",
  role: "user",
  isBanned: false,
  createdAt: "2026-12-01T00:00:00.000Z",
};

const SAMPLE_CONTRIBUTIONS: MyContributions = {
  prices: [
    {
      id: "pr-1",
      placeId: "p01",
      placeName: "Warung Hemat Tembalang",
      menuItemId: "m01",
      menuName: "Nasi Telur Balado",
      price: 12000,
      status: "active",
      createdAt: "2026-12-02T00:00:00.000Z",
    },
  ],
  reviews: [],
  suggestedPlaces: [],
};

function stubSupabaseEnv(turnstileSiteKey?: string) {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://demo.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
  vi.stubEnv("NEXT_PUBLIC_DATA_BACKEND", "supabase");
  if (turnstileSiteKey) {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", turnstileSiteKey);
  }
}

function installTurnstileMock() {
  let capturedOptions: MockTurnstileOptions | null = null;
  let nextWidgetId = 1;
  const renderFn = vi.fn((_container: HTMLElement, options: MockTurnstileOptions) => {
    capturedOptions = options;
    return `widget-${nextWidgetId++}`;
  });
  const resetFn = vi.fn();
  const removeFn = vi.fn();

  Object.defineProperty(window, "turnstile", {
    configurable: true,
    writable: true,
    value: {
      render: renderFn,
      reset: resetFn,
      remove: removeFn,
    },
  });

  return {
    render: renderFn,
    reset: resetFn,
    remove: removeFn,
    getOptions: () => capturedOptions,
  };
}

describe("Task 2: Mock backend gating and Cloudflare Turnstile widget", () => {
  beforeEach(() => {
    navMocks.push.mockReset();
    navMocks.pathname = "/login";
    navMocks.search = "";

    repoMocks.getSession.mockReset().mockResolvedValue(null);
    repoMocks.signIn.mockReset();
    repoMocks.signUp.mockReset();
    repoMocks.signOut.mockReset().mockResolvedValue(undefined);
    repoMocks.getMyContributions.mockReset().mockResolvedValue(SAMPLE_CONTRIBUTIONS);
    repoMocks.subscribe.mockReset().mockReturnValue(() => {});
    repoMocks.resetMockDatabase.mockReset().mockResolvedValue(undefined);

    document
      .querySelectorAll(`script[src="${TURNSTILE_SCRIPT_SRC}"]`)
      .forEach((node) => node.remove());
    delete (window as { turnstile?: unknown }).turnstile;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    delete (window as { turnstile?: unknown }).turnstile;
    document
      .querySelectorAll(`script[src="${TURNSTILE_SCRIPT_SRC}"]`)
      .forEach((node) => node.remove());
  });

  test("hides mock switchers across AppShell (desktop + mobile drawer) and /login when NEXT_PUBLIC_DATA_BACKEND=supabase, and blocks /login without Turnstile token", async () => {
    stubSupabaseEnv("0x4TESTKEY");
    vi.resetModules();

    const { AuthProvider } = await import("@/components/auth/AuthContext");
    const { default: LoginPage } = await import("@/app/login/page");

    repoMocks.getSession.mockResolvedValue(SAMPLE_USER);

    const user = userEvent.setup();
    const { container } = render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getAllByText(SAMPLE_USER.email).length).toBeGreaterThanOrEqual(1)
    );

    expect(screen.queryByRole("button", { name: /Simulasi Fase 1/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Akun Mahasiswa/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Akun Admin/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Reset Data Simulasi/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Mode Simulasi Lokal/i)).not.toBeInTheDocument();

    // Open mobile drawer and verify no mock controls appear while normal Keluar Akun remains
    await user.click(screen.getByRole("button", { name: /Menu navigasi tambahan/i }));
    const mobileDialog = screen.getByRole("dialog", { name: /Menu tambahan seluler/i });
    expect(mobileDialog).not.toHaveTextContent(/Simulasi/i);
    expect(mobileDialog).not.toHaveTextContent(/Akun Mahasiswa/i);
    expect(mobileDialog).not.toHaveTextContent(/Akun Admin/i);
    expect(mobileDialog).not.toHaveTextContent(/Reset Data Simulasi/i);
    expect(screen.getByRole("button", { name: /Keluar Akun/i })).toBeInTheDocument();
    await user.keyboard("{Escape}");

    // Submitting without Turnstile token must block before calling signIn
    await user.type(screen.getByLabelText(/Email/i), "mhs@example.com");
    await user.type(screen.getByLabelText(/Kata Sandi/i), "password123");
    await user.click(screen.getByRole("button", { name: /^Masuk$/i }));

    expect(
      screen.getByText(/Selesaikan verifikasi keamanan terlebih dahulu\./i)
    ).toBeInTheDocument();
    expect(repoMocks.signIn).not.toHaveBeenCalled();

    // Zero em-dashes in rendered UI
    expect(container.textContent).not.toContain("\u2014");
  });

  test("hides mock switcher and reset button on /profil in supabase mode while keeping Keluar and personal contributions", async () => {
    stubSupabaseEnv();
    navMocks.pathname = "/profil";
    repoMocks.getSession.mockResolvedValue(SAMPLE_USER);
    vi.resetModules();

    const { AuthProvider } = await import("@/components/auth/AuthContext");
    const { default: ProfilePage } = await import("@/app/profil/page");

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <ProfilePage />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByText(/Nasi Telur Balado/i)).toBeInTheDocument()
    );

    expect(screen.queryByText(/Simulasi Akun \(Fase 1 Mock\)/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Pakai Akun Mahasiswa/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Pakai Akun Admin/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Reset Data Simulasi/i })).not.toBeInTheDocument();

    const logoutButton = screen.getByRole("button", { name: /^Keluar$/i });
    expect(logoutButton).toBeInTheDocument();
    await user.click(logoutButton);
    expect(repoMocks.signOut).toHaveBeenCalledTimes(1);
  });

  test("AuthContext.resetMockDatabase throws explicit Indonesian error outside mock mode", async () => {
    stubSupabaseEnv();
    vi.resetModules();

    const { AuthProvider, useAuth } = await import("@/components/auth/AuthContext");

    let capturedError: string | null = null;
    function ResetProbe() {
      const { resetMockDatabase } = useAuth();
      return (
        <button
          type="button"
          onClick={() => {
            void resetMockDatabase().catch((err: unknown) => {
              capturedError = err instanceof Error ? err.message : String(err);
            });
          }}
        >
          Trigger Reset
        </button>
      );
    }

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <ResetProbe />
      </AuthProvider>
    );

    await user.click(screen.getByRole("button", { name: /Trigger Reset/i }));

    await waitFor(() => expect(capturedError).not.toBeNull());
    expect(capturedError).toMatch(/mode mock/i);
    expect(repoMocks.resetMockDatabase).not.toHaveBeenCalled();
  });

  test("TurnstileWidget loads script once, reserves min-h-[65px], forwards token to signIn/signUp, resets on failed auth, and cleans up on unmount", async () => {
    stubSupabaseEnv("0x4TESTKEY");
    vi.resetModules();

    const { AuthProvider } = await import("@/components/auth/AuthContext");
    const { default: LoginPage } = await import("@/app/login/page");

    repoMocks.signIn
      .mockRejectedValueOnce(new Error("Email atau kata sandi salah."))
      .mockResolvedValueOnce(SAMPLE_USER);
    repoMocks.signUp.mockResolvedValueOnce(SAMPLE_USER);

    const user = userEvent.setup();
    const { unmount } = render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByTestId("turnstile-widget")).toBeInTheDocument()
    );

    // Script injected exactly once with async and defer
    const scripts = document.querySelectorAll<HTMLScriptElement>(
      `script[src="${TURNSTILE_SCRIPT_SRC}"]`
    );
    expect(scripts).toHaveLength(1);
    expect(scripts[0].async).toBe(true);
    expect(scripts[0].defer).toBe(true);

    // Container reserves >= 65px height
    const widgetContainer = screen.getByTestId("turnstile-widget");
    expect(widgetContainer.className).toContain("min-h-[65px]");

    // Mounting a second instance reuses the existing script tag without duplicating it
    const { TurnstileWidget } = await import("@/components/auth/TurnstileWidget");
    const secondMount = render(
      <TurnstileWidget siteKey="0x4TESTKEY" onTokenChange={vi.fn()} resetSignal={0} />
    );
    expect(
      document.querySelectorAll(`script[src="${TURNSTILE_SCRIPT_SRC}"]`)
    ).toHaveLength(1);
    secondMount.unmount();

    // Simulate Cloudflare script finishing load
    const turnstileMock = installTurnstileMock();
    act(() => {
      scripts[0].dispatchEvent(new Event("load"));
    });
    expect(turnstileMock.render).toHaveBeenCalledTimes(1);
    expect(turnstileMock.render.mock.calls[0][1].sitekey).toBe("0x4TESTKEY");

    // Issue token and submit signIn that fails -> resets widget and clears token
    act(() => {
      turnstileMock.getOptions()?.callback("token-attempt-1");
    });

    await user.type(screen.getByLabelText(/Email/i), "mhs@example.com");
    await user.type(screen.getByLabelText(/Kata Sandi/i), "password123");
    await user.click(screen.getByRole("button", { name: /^Masuk$/i }));

    await waitFor(() =>
      expect(repoMocks.signIn).toHaveBeenCalledWith({
        email: "mhs@example.com",
        password: "password123",
        captchaToken: "token-attempt-1",
      })
    );
    expect(screen.getByText(/Email atau kata sandi salah\./i)).toBeInTheDocument();
    expect(turnstileMock.reset).toHaveBeenCalledWith("widget-1");

    // Resubmitting without a fresh token is blocked
    await user.click(screen.getByRole("button", { name: /^Masuk$/i }));
    expect(
      screen.getByText(/Selesaikan verifikasi keamanan terlebih dahulu\./i)
    ).toBeInTheDocument();
    expect(repoMocks.signIn).toHaveBeenCalledTimes(1);

    // Expired callback also clears token
    act(() => {
      turnstileMock.getOptions()?.callback("token-expiring");
    });
    act(() => {
      turnstileMock.getOptions()?.["expired-callback"]();
    });
    await user.click(screen.getByRole("button", { name: /^Masuk$/i }));
    expect(repoMocks.signIn).toHaveBeenCalledTimes(1);

    // Fresh token clears verification error and succeeds for Daftar (signUp)
    act(() => {
      turnstileMock.getOptions()?.callback("token-signup-ok");
    });
    expect(
      screen.queryByText(/Selesaikan verifikasi keamanan terlebih dahulu\./i)
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /Daftar/i }));
    await user.click(screen.getByRole("button", { name: /Daftar Akun/i }));
    await waitFor(() =>
      expect(repoMocks.signUp).toHaveBeenCalledWith({
        email: "mhs@example.com",
        password: "password123",
        captchaToken: "token-signup-ok",
      })
    );

    unmount();
    expect(turnstileMock.remove).toHaveBeenCalledWith("widget-1");
  });

  test("preserves existing Fase 1 mock UI when backend mode defaults to mock and omits Turnstile script when siteKey is absent", async () => {
    vi.stubEnv("NEXT_PUBLIC_DATA_BACKEND", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    vi.resetModules();

    const { AuthProvider } = await import("@/components/auth/AuthContext");
    const { default: LoginPage } = await import("@/app/login/page");
    const { default: ProfilePage } = await import("@/app/profil/page");

    repoMocks.signIn.mockResolvedValue(SAMPLE_USER);

    const { unmount } = render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByRole("link", { name: /^Masuk$/i })).toBeInTheDocument()
    );

    expect(screen.getByRole("button", { name: /Simulasi Fase 1/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Isi Akun Mahasiswa/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Isi Akun Admin/i })).toBeInTheDocument();
    expect(screen.getByText(/Mode Simulasi Lokal \(Fase 1\)/i)).toBeInTheDocument();
    expect(
      document.querySelectorAll(`script[src="${TURNSTILE_SCRIPT_SRC}"]`)
    ).toHaveLength(0);
    unmount();

    navMocks.pathname = "/profil";
    render(
      <AuthProvider>
        <ProfilePage />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByText(/Simulasi Akun \(Fase 1 Mock\)/i)).toBeInTheDocument()
    );
    expect(screen.getByRole("button", { name: /Pakai Akun Mahasiswa/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reset Data Simulasi/i })).toBeInTheDocument();
  });

  test("AuthProvider catches synchronous repositories.auth.subscribe errors without crashing", async () => {
    stubSupabaseEnv();
    vi.resetModules();

    repoMocks.subscribe.mockImplementationOnce(() => {
      throw new Error("Koneksi langganan sesi gagal.");
    });

    const { AuthProvider, useAuth } = await import("@/components/auth/AuthContext");

    function AuthStateProbe() {
      const { loading, error } = useAuth();
      return (
        <div>
          <span data-testid="auth-loading">{String(loading)}</span>
          <span data-testid="auth-error">{error ?? ""}</span>
        </div>
      );
    }

    render(
      <AuthProvider>
        <AuthStateProbe />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByTestId("auth-loading")).toHaveTextContent("false")
    );
    expect(screen.getByTestId("auth-error")).toHaveTextContent(
      "Koneksi langganan sesi gagal."
    );
  });

  test("TurnstileWidget clears token on error-callback and removes failed script so remount retries cleanly", async () => {
    stubSupabaseEnv("0x4TESTKEY");
    vi.resetModules();

    const { TurnstileWidget } = await import("@/components/auth/TurnstileWidget");
    const onTokenChange = vi.fn();

    const firstMount = render(
      <TurnstileWidget
        siteKey="0x4TESTKEY"
        onTokenChange={onTokenChange}
        resetSignal={0}
      />
    );

    const firstScript = document.querySelector<HTMLScriptElement>(
      `script[src="${TURNSTILE_SCRIPT_SRC}"]`
    );
    expect(firstScript).not.toBeNull();

    // Script load error must remove the failed script element and clear any token
    act(() => {
      firstScript!.dispatchEvent(new Event("error"));
    });

    expect(
      document.querySelectorAll(`script[src="${TURNSTILE_SCRIPT_SRC}"]`)
    ).toHaveLength(0);
    expect(screen.getByRole("alert")).toHaveTextContent(/gagal dimuat/i);
    expect(onTokenChange).toHaveBeenLastCalledWith(null);

    firstMount.unmount();

    // Remounting injects a fresh script element that succeeds on load
    onTokenChange.mockClear();
    const secondMount = render(
      <TurnstileWidget
        siteKey="0x4TESTKEY"
        onTokenChange={onTokenChange}
        resetSignal={0}
      />
    );

    const retryScript = document.querySelector<HTMLScriptElement>(
      `script[src="${TURNSTILE_SCRIPT_SRC}"]`
    );
    expect(retryScript).not.toBeNull();
    expect(retryScript).not.toBe(firstScript);

    const turnstileMock = installTurnstileMock();
    act(() => {
      retryScript!.dispatchEvent(new Event("load"));
    });

    expect(turnstileMock.render).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    // error-callback clears an already-resolved token
    act(() => {
      turnstileMock.getOptions()?.callback("token-before-error");
    });
    expect(onTokenChange).toHaveBeenLastCalledWith("token-before-error");

    act(() => {
      turnstileMock.getOptions()?.["error-callback"]();
    });
    expect(onTokenChange).toHaveBeenLastCalledWith(null);

    secondMount.unmount();
  });

  test("shows instant-signup copy on /login Daftar tab in supabase mode", async () => {
    stubSupabaseEnv();
    vi.resetModules();

    const { AuthProvider } = await import("@/components/auth/AuthContext");
    const { default: LoginPage } = await import("@/app/login/page");

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>
    );

    await user.click(screen.getByRole("tab", { name: /Daftar/i }));

    expect(
      screen.getByText(/Akun baru langsung aktif tanpa tautan konfirmasi email\./i)
    ).toBeInTheDocument();
  });
});
