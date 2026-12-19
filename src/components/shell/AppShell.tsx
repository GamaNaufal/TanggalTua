"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import {
  MOCK_DEMO_ACCOUNTS,
  useOptionalAuth,
} from "@/components/auth/AuthContext";
import { isMockBackendEnabled } from "@/lib/config/env";
import { repositories, type SignInInput } from "@/lib/repositories";
import {
  BowlIcon,
  ChartBarIcon,
  ChevronDownIcon,
  CloseIcon,
  ExploreIcon,
  LogOutIcon,
  MapFoldIcon,
  MenuIcon,
  PlusIcon,
  RefreshIcon,
  ShieldIcon,
  UserIcon,
  type IconProps,
} from "@/components/ui/Icons";

interface NavItem {
  href: string;
  label: string;
  Icon: ComponentType<IconProps>;
}

const PRIMARY_NAV_ITEMS: readonly NavItem[] = [
  { href: "/", label: "Jelajah", Icon: ExploreIcon },
  { href: "/peta", label: "Peta", Icon: MapFoldIcon },
  { href: "/dashboard", label: "Dashboard", Icon: ChartBarIcon },
  { href: "/profil", label: "Profil", Icon: UserIcon },
] as const;

export interface AppShellProps {
  children: ReactNode;
  maxWidth?: "default" | "wide" | "narrow";
  noPaddingBottom?: boolean;
}

function isRouteActive(currentPath: string, href: string): boolean {
  if (href === "/") {
    return currentPath === "/";
  }
  return currentPath === href || currentPath.startsWith(`${href}/`);
}

export function AppShell({
  children,
  maxWidth = "default",
  noPaddingBottom = false,
}: AppShellProps) {
  const pathname = usePathname();
  const currentPath = pathname ?? "/";
  const isMockMode = isMockBackendEnabled();
  const auth = useOptionalAuth();
  const user = auth?.user ?? null;
  const loading = auth?.loading ?? false;
  const signIn =
    auth?.signIn ?? ((input: SignInInput) => repositories.auth.signIn(input));
  const signOut = auth?.signOut ?? (() => repositories.auth.signOut());
  const resetMockDatabase =
    auth?.resetMockDatabase ??
    (async () => {
      if (!isMockBackendEnabled()) {
        throw new Error(
          "Reset data simulasi hanya tersedia saat mode mock lokal aktif."
        );
      }
      await repositories.resetMockDatabase();
    });

  const [simMenuOpen, setSimMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const simContainerRef = useRef<HTMLDivElement | null>(null);
  const simTriggerRef = useRef<HTMLButtonElement | null>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!simMenuOpen && !mobileMenuOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (simMenuOpen) {
          setSimMenuOpen(false);
          simTriggerRef.current?.focus();
        }
        if (mobileMenuOpen) {
          setMobileMenuOpen(false);
          mobileTriggerRef.current?.focus();
        }
      }
    }

    function handlePointerDown(event: MouseEvent) {
      if (
        simMenuOpen &&
        simContainerRef.current &&
        !simContainerRef.current.contains(event.target as Node)
      ) {
        setSimMenuOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [simMenuOpen, mobileMenuOpen]);

  async function handleDemoSwitch(accountId: "user" | "admin") {
    if (!isMockMode) {
      return;
    }
    const preset = MOCK_DEMO_ACCOUNTS.find((item) => item.id === accountId);
    if (!preset) {
      return;
    }
    setActionBusy(true);
    setActionMessage(null);
    try {
      await signIn({ email: preset.email, password: preset.password });
      setSimMenuOpen(false);
      setMobileMenuOpen(false);
    } catch (err) {
      setActionMessage(
        err instanceof Error ? err.message : "Gagal mengganti akun simulasi."
      );
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSignOut() {
    setActionBusy(true);
    setActionMessage(null);
    try {
      await signOut();
      setSimMenuOpen(false);
      setMobileMenuOpen(false);
    } catch (err) {
      setActionMessage(
        err instanceof Error ? err.message : "Gagal keluar dari akun."
      );
    } finally {
      setActionBusy(false);
    }
  }

  async function handleResetSimulation() {
    if (!isMockMode) {
      return;
    }
    setActionBusy(true);
    setActionMessage(null);
    try {
      await resetMockDatabase();
      setSimMenuOpen(false);
      setMobileMenuOpen(false);
    } catch (err) {
      setActionMessage(
        err instanceof Error ? err.message : "Gagal mereset data simulasi."
      );
    } finally {
      setActionBusy(false);
    }
  }

  const widthClass =
    maxWidth === "narrow"
      ? "max-w-3xl"
      : maxWidth === "wide"
        ? "max-w-7xl"
        : "max-w-6xl";

  const desktopNavItems: NavItem[] =
    user?.role === "admin"
      ? [...PRIMARY_NAV_ITEMS, { href: "/admin", label: "Admin", Icon: ShieldIcon }]
      : [...PRIMARY_NAV_ITEMS];

  return (
    <div className="min-h-screen flex flex-col bg-surface-muted text-ink overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:min-h-11 focus:inline-flex focus:items-center focus:px-4 focus:py-2 focus:rounded-lg focus:bg-brand-ink focus:text-white focus:text-sm focus:font-semibold"
      >
        Lewati ke konten utama
      </a>

      <header className="sticky top-0 z-30 bg-surface border-b border-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-4 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-2 min-h-11 pr-1 rounded-lg text-ink hover:text-brand-ink transition-colors shrink-0"
            >
              <span className="w-8 h-8 rounded-lg bg-brand-ink text-white flex items-center justify-center">
                <BowlIcon size={18} />
              </span>
              <span className="flex flex-col leading-tight">
                <span className="font-bold text-base tracking-tight text-ink">
                  TanggalTua
                </span>
                <span className="hidden lg:inline text-[11px] font-medium text-ink-muted">
                  Undip Tembalang
                </span>
              </span>
            </Link>

            <nav
              aria-label="Navigasi utama desktop"
              className="hidden md:flex items-center gap-1"
            >
              {desktopNavItems.map(({ href, label, Icon }) => {
                const active = isRouteActive(currentPath, href);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`relative inline-flex items-center gap-1.5 min-h-11 px-3 rounded-lg text-sm transition-colors ${
                      active
                        ? "bg-brand-soft text-status-sepi font-semibold"
                        : "text-ink-muted hover:text-ink hover:bg-surface-muted font-medium"
                    }`}
                  >
                    <Icon size={17} />
                    <span>{label}</span>
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-3 bottom-1 h-0.5 rounded-full bg-brand-ink"
                      />
                    ) : null}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center justify-end gap-2 min-w-0">
            <Link
              href="/usul-tempat"
              aria-label="+ Usul Tempat"
              className={`hidden md:inline-flex items-center gap-1.5 min-h-11 px-3 rounded-lg border text-sm font-medium transition-colors shrink-0 ${
                isRouteActive(currentPath, "/usul-tempat")
                  ? "bg-brand-soft border-brand-ink text-status-sepi font-semibold"
                  : "bg-surface border-border-strong text-ink hover:bg-surface-muted"
              }`}
            >
              <PlusIcon size={16} />
              <span>Usul Tempat</span>
            </Link>

            {isMockMode ? (
              <div className="relative hidden md:block" ref={simContainerRef}>
                <button
                  ref={simTriggerRef}
                  type="button"
                  aria-expanded={simMenuOpen}
                  aria-controls="desktop-sim-panel"
                  onClick={() => {
                    setSimMenuOpen((prev) => !prev);
                    setActionMessage(null);
                  }}
                  className="inline-flex items-center gap-1.5 min-h-11 px-3 rounded-lg border border-border-strong bg-surface text-ink text-xs font-medium hover:bg-surface-muted transition-colors"
                >
                  <span>Simulasi Fase 1</span>
                  <ChevronDownIcon size={15} />
                </button>

                {simMenuOpen ? (
                  <div
                    id="desktop-sim-panel"
                    role="dialog"
                    aria-label="Simulasi Akun Fase 1"
                    className="absolute right-0 mt-2 w-64 rounded-xl border border-border bg-surface p-3 shadow-sheet z-40 space-y-2"
                  >
                    <p className="text-xs font-semibold text-ink px-1">
                      Simulasi Akun (Fase 1 Mock)
                    </p>
                    {actionMessage ? (
                      <p
                        role="alert"
                        className="text-xs text-status-ramai bg-status-ramai-bg rounded-md px-2 py-1.5"
                      >
                        {actionMessage}
                      </p>
                    ) : null}
                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleDemoSwitch("user")}
                        className="min-h-11 w-full px-3 py-2 rounded-lg text-left text-xs font-medium text-ink bg-surface-muted hover:bg-brand-soft hover:text-status-sepi transition-colors flex items-center justify-between gap-2"
                      >
                        <span>Masuk Akun Mahasiswa</span>
                        {user?.email === "mahasiswa@example.com" ? (
                          <span className="text-[11px] font-semibold text-status-sepi">
                            Aktif
                          </span>
                        ) : null}
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleDemoSwitch("admin")}
                        className="min-h-11 w-full px-3 py-2 rounded-lg text-left text-xs font-medium text-ink bg-surface-muted hover:bg-brand-soft hover:text-status-sepi transition-colors flex items-center justify-between gap-2"
                      >
                        <span>Masuk Akun Admin</span>
                        {user?.email === "admin@tanggaltua.id" ? (
                          <span className="text-[11px] font-semibold text-status-sepi">
                            Aktif
                          </span>
                        ) : null}
                      </button>
                      {user ? (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => void handleSignOut()}
                          className="min-h-11 w-full px-3 py-2 rounded-lg text-left text-xs font-medium text-ink hover:bg-surface-muted border border-border transition-colors flex items-center gap-2"
                        >
                          <LogOutIcon size={15} />
                          <span>Keluar Akun</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleResetSimulation()}
                        className="min-h-11 w-full px-3 py-2 rounded-lg text-left text-xs font-medium text-accent-warm-ink bg-accent-warm-bg border border-accent-warm/40 hover:bg-surface-muted disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border transition-colors flex items-center gap-2"
                      >
                        <RefreshIcon size={15} />
                        <span>Reset Data Simulasi</span>
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {loading ? (
              <span className="inline-flex items-center min-h-11 px-2.5 sm:px-3 text-xs font-medium text-ink-muted shrink-0">
                Memuat...
              </span>
            ) : user ? (
              <Link
                href="/profil"
                className="inline-flex items-center gap-1.5 min-h-11 min-w-0 px-2.5 sm:px-3 rounded-lg border border-border-strong bg-surface text-ink text-xs sm:text-sm font-medium hover:bg-surface-muted transition-colors max-w-[104px] sm:max-w-[200px]"
              >
                {user.role === "admin" ? (
                  <ShieldIcon size={16} className="text-status-sepi" />
                ) : (
                  <UserIcon size={16} className="text-status-sepi" />
                )}
                <span className="truncate">{user.email}</span>
              </Link>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center justify-center min-h-11 px-4 rounded-lg bg-brand-ink text-white text-sm font-semibold hover:bg-brand-ink-hover active:bg-brand-ink-hover transition-colors shrink-0"
              >
                Masuk
              </Link>
            )}

            <button
              ref={mobileTriggerRef}
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-label="Menu navigasi tambahan"
              onClick={() => {
                setMobileMenuOpen((prev) => !prev);
                setActionMessage(null);
              }}
              className="md:hidden inline-flex items-center justify-center gap-1 min-h-11 min-w-11 px-2.5 rounded-lg border border-border-strong bg-surface text-ink text-xs font-semibold hover:bg-surface-muted transition-colors shrink-0"
            >
              {mobileMenuOpen ? <CloseIcon size={18} /> : <MenuIcon size={18} />}
              <span>Menu</span>
            </button>
          </div>
        </div>

        {mobileMenuOpen ? (
          <div
            role="dialog"
            aria-label="Menu tambahan seluler"
            className="md:hidden border-t border-border bg-surface px-4 py-3 shadow-sheet space-y-3"
          >
            <div className="flex flex-col gap-2">
              <Link
                href="/usul-tempat"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex items-center gap-2 min-h-11 px-3 rounded-lg border border-border-strong bg-surface text-ink text-sm font-semibold hover:bg-surface-muted transition-colors"
              >
                <PlusIcon size={17} />
                <span>Usul Tempat Makan</span>
              </Link>
              {user?.role === "admin" ? (
                <Link
                  href="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex items-center gap-2 min-h-11 px-3 rounded-lg bg-brand-soft text-status-sepi text-sm font-semibold"
                >
                  <ShieldIcon size={17} />
                  <span>Panel Moderasi Admin</span>
                </Link>
              ) : null}
            </div>

            {isMockMode ? (
              <div className="border-t border-border pt-3 space-y-2">
                <p className="text-xs font-semibold text-ink-muted">
                  Simulasi Akun (Fase 1 Mock)
                </p>
                {actionMessage ? (
                  <p
                    role="alert"
                    className="text-xs text-status-ramai bg-status-ramai-bg rounded-md px-2.5 py-1.5"
                  >
                    {actionMessage}
                  </p>
                ) : null}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleDemoSwitch("user")}
                    className="min-h-11 px-3 py-2 rounded-lg bg-surface-muted border border-border text-xs font-medium text-ink hover:bg-brand-soft hover:text-status-sepi transition-colors"
                  >
                    Pakai Akun Mahasiswa
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleDemoSwitch("admin")}
                    className="min-h-11 px-3 py-2 rounded-lg bg-surface-muted border border-border text-xs font-medium text-ink hover:bg-brand-soft hover:text-status-sepi transition-colors"
                  >
                    Pakai Akun Admin
                  </button>
                  {user ? (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleSignOut()}
                      className="min-h-11 px-3 py-2 rounded-lg border border-border-strong bg-surface text-xs font-medium text-ink hover:bg-surface-muted transition-colors"
                    >
                      Keluar Akun
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleResetSimulation()}
                    className="min-h-11 px-3 py-2 rounded-lg bg-accent-warm-bg border border-accent-warm/40 text-accent-warm-ink text-xs font-semibold hover:bg-surface-muted disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border transition-colors"
                  >
                    Reset Data Simulasi
                  </button>
                </div>
              </div>
            ) : user ? (
              <div className="border-t border-border pt-3 space-y-2">
                {actionMessage ? (
                  <p
                    role="alert"
                    className="text-xs text-status-ramai bg-status-ramai-bg rounded-md px-2.5 py-1.5"
                  >
                    {actionMessage}
                  </p>
                ) : null}
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center justify-center gap-2 min-h-11 w-full px-3 py-2 rounded-lg border border-border-strong bg-surface text-sm font-medium text-ink hover:bg-surface-muted transition-colors"
                >
                  <LogOutIcon size={16} />
                  <span>Keluar Akun</span>
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </header>

      <main
        id="main-content"
        className={`flex-1 w-full mx-auto px-4 sm:px-6 pt-5 ${
          noPaddingBottom ? "pb-6" : "pb-28 md:pb-10"
        } ${widthClass}`}
      >
        {children}
      </main>

      <footer className="hidden md:block border-t border-border bg-surface py-4 px-6">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          <p>
            TanggalTua · Papan Harga &amp; Kepadatan Tempat Makan Sekitar Undip
            Tembalang
          </p>
          {isMockMode ? (
            <p>Mode Simulasi Lokal (Fase 1)</p>
          ) : (
            <p>Data harga &amp; kepadatan komunitas Undip</p>
          )}
        </div>
      </footer>

      <nav
        aria-label="Navigasi utama seluler"
        className="md:hidden fixed inset-x-0 bottom-0 z-30 bg-surface border-t border-border shadow-sheet pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 gap-1 px-2 py-1.5">
          {PRIMARY_NAV_ITEMS.map(({ href, label, Icon }) => {
            const active = isRouteActive(currentPath, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`relative min-h-11 min-w-11 px-1 py-1.5 rounded-lg flex flex-col items-center justify-center gap-0.5 text-xs transition-colors ${
                  active
                    ? "bg-brand-soft text-status-sepi font-semibold"
                    : "text-ink-muted hover:text-ink hover:bg-surface-muted font-medium"
                }`}
              >
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-3 h-0.5 rounded-full bg-brand-ink"
                  />
                ) : null}
                <Icon size={19} />
                <span className="leading-none">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
