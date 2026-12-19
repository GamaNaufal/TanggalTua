"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { MOCK_DEMO_ACCOUNTS, useAuth } from "@/components/auth/AuthContext";
import { TurnstileWidget } from "@/components/auth/TurnstileWidget";
import { AppShell } from "@/components/shell/AppShell";
import {
  AlertIcon,
  CheckIcon,
  ShieldIcon,
  UserIcon,
} from "@/components/ui/Icons";
import { LoadingState } from "@/components/ui/StateFeedback";
import { getTurnstileSiteKey, isMockBackendEnabled } from "@/lib/config/env";
import { sanitizeRedirectPath } from "@/lib/domain/validation";

type AuthMode = "signin" | "signup";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function LoginFormClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, signIn, signUp, signOut } = useAuth();
  const isMockMode = isMockBackendEnabled();
  const turnstileSiteKey = getTurnstileSiteKey();

  const redirectTarget = sanitizeRedirectPath(searchParams.get("redirect"));

  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [demoNotice, setDemoNotice] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [turnstileResetSignal, setTurnstileResetSignal] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const handleTurnstileTokenChange = useCallback((token: string | null) => {
    setCaptchaToken(token);
    if (token) {
      setFormError((prev) =>
        prev === "Selesaikan verifikasi keamanan terlebih dahulu." ? null : prev
      );
    }
  }, []);

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setEmailError(null);
    setPasswordError(null);
    setFormError(null);
    setDemoNotice(null);
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, current: AuthMode) {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      switchMode(current === "signin" ? "signup" : "signin");
    }
  }

  function handleFillDemoAccount(accountId: "user" | "admin") {
    if (!isMockMode) {
      return;
    }
    const preset = MOCK_DEMO_ACCOUNTS.find((item) => item.id === accountId);
    if (!preset) {
      return;
    }
    setMode("signin");
    setEmail(preset.email);
    setPassword(preset.password);
    setEmailError(null);
    setPasswordError(null);
    setFormError(null);
    setDemoNotice(
      `Kredensial ${preset.label} (${preset.email}) telah diisi. Tekan Masuk untuk melanjutkan.`
    );
  }

  function validateInputs(): { valid: boolean; normalizedEmail: string } {
    const normalizedEmail = email.trim().toLowerCase();
    let valid = true;

    if (!normalizedEmail || !EMAIL_PATTERN.test(normalizedEmail)) {
      setEmailError("Format email tidak valid. Contoh: nama@example.com");
      valid = false;
    } else {
      setEmailError(null);
    }

    if (!password || password.length < 6) {
      setPasswordError("Kata sandi minimal 6 karakter.");
      valid = false;
    } else {
      setPasswordError(null);
    }

    return { valid, normalizedEmail };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const { valid, normalizedEmail } = validateInputs();
    if (!valid) {
      return;
    }

    if (turnstileSiteKey && !captchaToken) {
      setFormError("Selesaikan verifikasi keamanan terlebih dahulu.");
      return;
    }

    setSubmitting(true);
    try {
      const payload =
        turnstileSiteKey && captchaToken
          ? { email: normalizedEmail, password, captchaToken }
          : { email: normalizedEmail, password };
      if (mode === "signin") {
        await signIn(payload);
      } else {
        await signUp(payload);
      }
      router.push(redirectTarget);
    } catch (err) {
      if (turnstileSiteKey) {
        setCaptchaToken(null);
        setTurnstileResetSignal((prev) => prev + 1);
      }
      setFormError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memproses autentikasi."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <h1 className="text-[clamp(1.375rem,1.2rem+0.8vw,1.75rem)] font-bold tracking-tight text-ink">
          {mode === "signin" ? "Masuk ke TanggalTua" : "Buat Akun Kontributor"}
        </h1>
        <p className="text-sm text-ink-muted leading-relaxed">
          Jelajah harga dan peta tetap terbuka tanpa login. Akun hanya dipakai
          saat memperbarui harga, menulis ulasan, atau melapor kepadatan.
        </p>
      </div>

      {redirectTarget !== "/" ? (
        <div className="rounded-lg border border-border bg-surface px-4 py-3 text-xs text-ink-muted">
          Setelah berhasil masuk, Anda akan diarahkan kembali ke{" "}
          <span className="font-mono font-semibold text-ink">{redirectTarget}</span>.
        </div>
      ) : null}

      {user ? (
        <div className="rounded-xl border border-brand-ink/30 bg-brand-soft p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <CheckIcon size={18} className="text-status-sepi mt-0.5" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-ink">
                Anda sudah masuk sebagai {user.email}
              </p>
              <p className="text-xs text-status-sepi">
                Anda dapat langsung melanjutkan atau mengganti akun di bawah ini.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={redirectTarget}
              className="inline-flex items-center justify-center min-h-11 px-4 rounded-lg bg-brand-ink text-white text-sm font-semibold hover:bg-brand-ink-hover transition-colors"
            >
              Lanjutkan
            </Link>
            <Link
              href="/profil"
              className="inline-flex items-center justify-center min-h-11 px-4 rounded-lg border border-border-strong bg-surface text-ink text-sm font-medium hover:bg-surface-muted transition-colors"
            >
              Buka Profil
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center justify-center min-h-11 px-4 rounded-lg border border-border-strong bg-surface text-ink text-sm font-medium hover:bg-surface-muted transition-colors"
            >
              Keluar
            </button>
          </div>
        </div>
      ) : null}

      <section className="bg-surface border border-border rounded-xl p-5 sm:p-6 space-y-5">
        <div
          role="tablist"
          aria-label="Mode autentikasi"
          className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-surface-muted border border-border"
        >
          <button
            type="button"
            role="tab"
            id="tab-signin"
            aria-selected={mode === "signin"}
            aria-controls="auth-form-panel"
            onClick={() => switchMode("signin")}
            onKeyDown={(e) => handleTabKeyDown(e, "signin")}
            className={`min-h-11 rounded-md text-sm font-semibold transition-colors ${
              mode === "signin"
                ? "bg-surface text-ink border border-border shadow-card-hover"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            Masuk
          </button>
          <button
            type="button"
            role="tab"
            id="tab-signup"
            aria-selected={mode === "signup"}
            aria-controls="auth-form-panel"
            onClick={() => switchMode("signup")}
            onKeyDown={(e) => handleTabKeyDown(e, "signup")}
            className={`min-h-11 rounded-md text-sm font-semibold transition-colors ${
              mode === "signup"
                ? "bg-surface text-ink border border-border shadow-card-hover"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            Daftar
          </button>
        </div>

        <form
          id="auth-form-panel"
          role="tabpanel"
          aria-labelledby={mode === "signin" ? "tab-signin" : "tab-signup"}
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="space-y-4"
        >
          {formError ? (
            <div
              role="alert"
              className="rounded-lg border border-status-ramai/30 bg-status-ramai-bg px-3.5 py-3 flex items-start gap-2.5 text-sm text-status-ramai"
            >
              <AlertIcon size={18} className="mt-0.5 shrink-0" />
              <span>{formError}</span>
            </div>
          ) : null}

          {demoNotice ? (
            <div
              role="status"
              className="rounded-lg border border-brand-ink/30 bg-brand-soft px-3.5 py-2.5 text-xs font-medium text-status-sepi"
            >
              {demoNotice}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-sm font-semibold text-ink">
              Email
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="nama@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) {
                  setEmailError(null);
                }
              }}
              aria-invalid={emailError ? "true" : "false"}
              aria-describedby={emailError ? "login-email-error" : undefined}
              className="w-full min-h-11 px-3.5 py-2.5 rounded-md border border-border-strong bg-surface text-sm text-ink placeholder:text-ink-muted focus:border-brand-ink"
            />
            {emailError ? (
              <p
                id="login-email-error"
                role="alert"
                className="text-xs font-medium text-status-ramai"
              >
                {emailError}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="login-password"
                className="block text-sm font-semibold text-ink"
              >
                Kata Sandi
              </label>
              <button
                type="button"
                aria-pressed={showPassword}
                onClick={() => setShowPassword((prev) => !prev)}
                className="min-h-11 px-2 text-xs font-semibold text-brand-ink hover:text-brand-ink-hover"
              >
                {showPassword ? "Sembunyikan sandi" : "Tampilkan sandi"}
              </button>
            </div>
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              placeholder="Minimal 6 karakter"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (passwordError) {
                  setPasswordError(null);
                }
              }}
              aria-invalid={passwordError ? "true" : "false"}
              aria-describedby={passwordError ? "login-password-error" : undefined}
              className="w-full min-h-11 px-3.5 py-2.5 rounded-md border border-border-strong bg-surface text-sm text-ink placeholder:text-ink-muted focus:border-brand-ink"
            />
            {passwordError ? (
              <p
                id="login-password-error"
                role="alert"
                className="text-xs font-medium text-status-ramai"
              >
                {passwordError}
              </p>
            ) : null}
          </div>

          {mode === "signup" ? (
            <p className="text-xs text-ink-muted leading-relaxed rounded-lg bg-surface-muted border border-border px-3 py-2.5">
              {isMockMode
                ? "Akun baru langsung aktif tanpa tautan konfirmasi email. "
                : ""}
              Di tampilan publik, kontribusi Anda ditampilkan anonim sebagai{" "}
              <strong className="font-semibold text-ink">Mahasiswa Undip</strong>.
            </p>
          ) : null}

          {turnstileSiteKey ? (
            <TurnstileWidget
              siteKey={turnstileSiteKey}
              onTokenChange={handleTurnstileTokenChange}
              resetSignal={turnstileResetSignal}
            />
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-11 px-4 py-2.5 rounded-lg bg-brand-ink text-white text-sm font-semibold hover:bg-brand-ink-hover active:bg-brand-ink-hover disabled:bg-surface-muted disabled:text-ink-muted disabled:border disabled:border-border transition-colors"
          >
            {submitting
              ? "Memproses..."
              : mode === "signin"
                ? "Masuk"
                : "Daftar Akun"}
          </button>
        </form>
      </section>

      {isMockMode ? (
        <section
          aria-label="Akun demo Simulasi Fase 1"
          className="bg-surface border border-border rounded-xl p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="text-sm font-bold text-ink">Simulasi Fase 1</h2>
            <span className="text-xs font-mono text-ink-muted">
              Sandi demo: password123
            </span>
          </div>
          <p className="text-xs text-ink-muted leading-relaxed">
            Gunakan tombol cepat di bawah untuk mengisi kredensial akun simulasi
            tanpa mendaftar ulang.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleFillDemoAccount("user")}
              className="min-h-11 px-3.5 py-2 rounded-lg border border-border-strong bg-surface text-ink text-sm font-medium hover:bg-surface-muted transition-colors inline-flex items-center justify-center gap-2"
            >
              <UserIcon size={16} className="text-status-sepi" />
              <span>Isi Akun Mahasiswa</span>
            </button>
            <button
              type="button"
              onClick={() => handleFillDemoAccount("admin")}
              className="min-h-11 px-3.5 py-2 rounded-lg border border-border-strong bg-surface text-ink text-sm font-medium hover:bg-surface-muted transition-colors inline-flex items-center justify-center gap-2"
            >
              <ShieldIcon size={16} className="text-status-sepi" />
              <span>Isi Akun Admin</span>
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}

export default function LoginPage() {
  return (
    <AppShell maxWidth="narrow">
      <Suspense
        fallback={
          <LoadingState
            message="Memuat formulir masuk..."
            description="Menyiapkan sesi autentikasi TanggalTua."
          />
        }
      >
        <LoginFormClient />
      </Suspense>
    </AppShell>
  );
}
