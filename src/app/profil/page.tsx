"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { MOCK_DEMO_ACCOUNTS, useAuth } from "@/components/auth/AuthContext";
import { AppShell } from "@/components/shell/AppShell";
import {
  AlertIcon,
  BowlIcon,
  CheckIcon,
  ClockIcon,
  LogOutIcon,
  MapPinIcon,
  PriceTagIcon,
  RefreshIcon,
  ShieldIcon,
  UserIcon,
} from "@/components/ui/Icons";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/StateFeedback";
import { isMockBackendEnabled } from "@/lib/config/env";
import { repositories, type MyContributions } from "@/lib/repositories";
import type { EntryStatus, PlaceStatus } from "@/lib/domain/types";

type ContributionTab = "prices" | "reviews" | "suggestedPlaces";

function formatRupiah(value: number): string {
  return `Rp ${value.toLocaleString("id-ID")}`;
}

function formatShortDate(iso: string): string {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) {
    return "-";
  }
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(timestamp));
}

function renderEntryStatusBadge(status: EntryStatus) {
  if (status === "active") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-status-sepi-bg text-status-sepi px-2 py-0.5 text-xs font-semibold">
        <CheckIcon size={13} />
        <span>Aktif</span>
      </span>
    );
  }
  if (status === "flagged") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-accent-warm-bg text-accent-warm-ink px-2 py-0.5 text-xs font-semibold">
        <AlertIcon size={13} />
        <span>Ditinjau (Anomali)</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-status-ramai-bg text-status-ramai px-2 py-0.5 text-xs font-semibold">
      <AlertIcon size={13} />
      <span>Ditolak</span>
    </span>
  );
}

function renderPlaceStatusBadge(status: PlaceStatus) {
  if (status === "active") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-status-sepi-bg text-status-sepi px-2 py-0.5 text-xs font-semibold">
        <CheckIcon size={13} />
        <span>Tayang</span>
      </span>
    );
  }
  if (status === "pending") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-status-sedang-bg text-status-sedang px-2 py-0.5 text-xs font-semibold">
        <ClockIcon size={13} />
        <span>Menunggu Verifikasi</span>
      </span>
    );
  }
  if (status === "closed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-status-ramai-bg text-status-ramai px-2 py-0.5 text-xs font-semibold">
        <AlertIcon size={13} />
        <span>Tutup</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-status-ramai-bg text-status-ramai px-2 py-0.5 text-xs font-semibold">
      <AlertIcon size={13} />
      <span>Ditolak</span>
    </span>
  );
}

export default function ProfilePage() {
  const isMockMode = isMockBackendEnabled();
  const { user, loading: authLoading, signIn, signOut, resetMockDatabase } = useAuth();
  const userId = user?.id ?? null;

  const [contribState, setContribState] = useState<{
    userId: string;
    data: MyContributions;
  } | null>(null);
  const [contribLoading, setContribLoading] = useState(false);
  const [contribError, setContribError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [activeTab, setActiveTab] = useState<ContributionTab>("prices");
  const [switcherBusy, setSwitcherBusy] = useState(false);
  const [switcherMessage, setSwitcherMessage] = useState<string | null>(null);
  const [switcherError, setSwitcherError] = useState<string | null>(null);

  const contributions =
    userId && contribState?.userId === userId ? contribState.data : null;
  const isContribLoading =
    contribLoading || (Boolean(userId) && !contribError && contributions === null);

  useEffect(() => {
    if (!userId) {
      return;
    }

    let active = true;

    async function loadContributions(targetUserId: string) {
      setContribLoading(true);
      setContribError(null);
      try {
        const result = await repositories.auth.getMyContributions();
        if (active) {
          setContribState({ userId: targetUserId, data: result });
        }
      } catch (err) {
        if (active) {
          setContribError(
            err instanceof Error
              ? err.message
              : "Gagal memuat riwayat kontribusi dari penyimpanan lokal."
          );
        }
      } finally {
        if (active) {
          setContribLoading(false);
        }
      }
    }

    void loadContributions(userId);

    return () => {
      active = false;
    };
  }, [userId, reloadTick]);

  const nonPublicPlaceIds = useMemo(() => {
    const ids = new Set<string>();
    if (!contributions) {
      return ids;
    }
    for (const place of contributions.suggestedPlaces) {
      if (place.status !== "active") {
        ids.add(place.id);
      }
    }
    return ids;
  }, [contributions]);

  async function handleSwitchAccount(accountId: "user" | "admin") {
    if (!isMockMode) {
      return;
    }
    const preset = MOCK_DEMO_ACCOUNTS.find((item) => item.id === accountId);
    if (!preset) {
      return;
    }
    const switchingSameAccount = user?.email === preset.email;
    setSwitcherBusy(true);
    setSwitcherError(null);
    setSwitcherMessage(null);
    setContribState(null);
    setContribError(null);
    try {
      await signIn({ email: preset.email, password: preset.password });
      if (switchingSameAccount) {
        setReloadTick((n) => n + 1);
      }
      setSwitcherMessage(`Berhasil beralih ke ${preset.label} (${preset.email}).`);
    } catch (err) {
      setSwitcherError(
        err instanceof Error ? err.message : "Gagal mengganti akun simulasi."
      );
    } finally {
      setSwitcherBusy(false);
    }
  }

  async function handleSignOut() {
    setSwitcherBusy(true);
    setSwitcherError(null);
    setSwitcherMessage(null);
    try {
      await signOut();
      setContribState(null);
      setContribError(null);
      setSwitcherMessage("Anda telah keluar dari sesi akun.");
    } catch (err) {
      setSwitcherError(
        err instanceof Error ? err.message : "Gagal keluar dari akun."
      );
    } finally {
      setSwitcherBusy(false);
    }
  }

  async function handleResetData() {
    if (!isMockMode) {
      return;
    }
    setSwitcherBusy(true);
    setSwitcherError(null);
    setSwitcherMessage(null);
    try {
      await resetMockDatabase();
      setContribState(null);
      setContribError(null);
      setSwitcherMessage("Data simulasi berhasil direset ke kondisi awal.");
    } catch (err) {
      setSwitcherError(
        err instanceof Error ? err.message : "Gagal mereset data simulasi."
      );
    } finally {
      setSwitcherBusy(false);
    }
  }

  function handleTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    current: ContributionTab
  ) {
    const order: ContributionTab[] = ["prices", "reviews", "suggestedPlaces"];
    const index = order.indexOf(current);
    if (event.key === "ArrowRight") {
      event.preventDefault();
      setActiveTab(order[(index + 1) % order.length]);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveTab(order[(index - 1 + order.length) % order.length]);
    }
  }

  const simulationCard = (
    <section
      aria-label="Simulasi Akun Fase 1 Mock"
      className="bg-surface border border-border rounded-xl p-5 space-y-3"
    >
      <div className="space-y-1">
        <h2 className="text-sm font-bold text-ink">Simulasi Akun (Fase 1 Mock)</h2>
        <p className="text-xs text-ink-muted leading-relaxed">
          Gunakan akun uji coba untuk mengetes alur kontributor mahasiswa maupun
          panel moderasi admin.
        </p>
      </div>

      {switcherMessage ? (
        <p
          role="status"
          className="rounded-lg border border-brand-ink/30 bg-brand-soft px-3 py-2 text-xs font-medium text-status-sepi"
        >
          {switcherMessage}
        </p>
      ) : null}

      {switcherError ? (
        <p
          role="alert"
          className="rounded-lg border border-status-ramai/30 bg-status-ramai-bg px-3 py-2 text-xs font-medium text-status-ramai"
        >
          {switcherError}
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        <button
          type="button"
          disabled={switcherBusy}
          onClick={() => void handleSwitchAccount("user")}
          className="min-h-11 w-full px-3.5 py-2 rounded-lg border border-border-strong bg-surface text-ink text-sm font-medium hover:bg-surface-muted transition-colors inline-flex items-center justify-between gap-2 disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border"
        >
          <span className="inline-flex items-center gap-2">
            <UserIcon size={16} className="text-status-sepi" />
            <span>Pakai Akun Mahasiswa</span>
          </span>
          {user?.email === "mahasiswa@example.com" ? (
            <span className="text-xs font-semibold text-status-sepi">Aktif</span>
          ) : null}
        </button>

        <button
          type="button"
          disabled={switcherBusy}
          onClick={() => void handleSwitchAccount("admin")}
          className="min-h-11 w-full px-3.5 py-2 rounded-lg border border-border-strong bg-surface text-ink text-sm font-medium hover:bg-surface-muted transition-colors inline-flex items-center justify-between gap-2 disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border"
        >
          <span className="inline-flex items-center gap-2">
            <ShieldIcon size={16} className="text-status-sepi" />
            <span>Pakai Akun Admin</span>
          </span>
          {user?.email === "admin@tanggaltua.id" ? (
            <span className="text-xs font-semibold text-status-sepi">Aktif</span>
          ) : null}
        </button>

        {user ? (
          <button
            type="button"
            disabled={switcherBusy}
            onClick={() => void handleSignOut()}
            className="min-h-11 w-full px-3.5 py-2 rounded-lg border border-border-strong bg-surface text-ink text-sm font-medium hover:bg-surface-muted transition-colors inline-flex items-center justify-center gap-2 disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border"
          >
            <LogOutIcon size={16} />
            <span>Keluar</span>
          </button>
        ) : null}

        <button
          type="button"
          disabled={switcherBusy}
          onClick={() => void handleResetData()}
          className="min-h-11 w-full px-3.5 py-2 rounded-lg bg-accent-warm-bg border border-accent-warm/40 text-accent-warm-ink text-sm font-semibold hover:bg-surface-muted transition-colors inline-flex items-center justify-center gap-2 disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border"
        >
          <RefreshIcon size={16} />
          <span>Reset Data Simulasi</span>
        </button>
      </div>
    </section>
  );

  const priceCountLabel =
    isContribLoading || !contributions ? "..." : contributions.prices.length;
  const reviewCountLabel =
    isContribLoading || !contributions ? "..." : contributions.reviews.length;
  const suggestedCountLabel =
    isContribLoading || !contributions
      ? "..."
      : contributions.suggestedPlaces.length;

  return (
    <AppShell maxWidth="default">
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-[clamp(1.375rem,1.2rem+0.8vw,1.75rem)] font-bold tracking-tight text-ink">
            Profil &amp; Riwayat Kontribusi
          </h1>
          <p className="text-sm text-ink-muted leading-relaxed">
            Pantau laporan harga, ulasan pribadi, dan status usulan tempat makan
            Anda. Identitas Anda selalu tampil anonim di halaman publik.
          </p>
        </div>

        {authLoading ? (
          <LoadingState
            message="Memuat status sesi profil..."
            description={
              isMockMode
                ? "Memeriksa akun aktif di penyimpanan lokal."
                : "Memeriksa sesi akun aktif."
            }
          />
        ) : !user ? (
          <div
            className={
              isMockMode
                ? "grid grid-cols-1 lg:grid-cols-3 gap-4 items-start"
                : "space-y-4"
            }
          >
            <section
              className={`${
                isMockMode ? "lg:col-span-2 " : ""
              }bg-surface border border-border rounded-xl p-6 space-y-4`}
            >
              <div className="w-12 h-12 rounded-lg bg-surface-muted border border-border text-ink-muted flex items-center justify-center">
                <UserIcon size={22} />
              </div>
              {!isMockMode && switcherMessage ? (
                <p
                  role="status"
                  className="rounded-lg border border-brand-ink/30 bg-brand-soft px-3 py-2 text-xs font-medium text-status-sepi"
                >
                  {switcherMessage}
                </p>
              ) : null}
              {!isMockMode && switcherError ? (
                <p
                  role="alert"
                  className="rounded-lg border border-status-ramai/30 bg-status-ramai-bg px-3 py-2 text-xs font-medium text-status-ramai"
                >
                  {switcherError}
                </p>
              ) : null}
              <div className="space-y-1.5">
                <h2 className="text-base font-bold text-ink">
                  Masuk untuk Melihat Kontribusi Anda
                </h2>
                <p className="text-sm text-ink-muted leading-relaxed">
                  Riwayat pembaruan harga, ulasan pribadi, dan status persetujuan
                  usulan tempat makan tersimpan pada akun Anda.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <Link
                  href="/login?redirect=/profil"
                  className="inline-flex items-center justify-center min-h-11 px-5 py-2.5 rounded-lg bg-brand-ink text-white text-sm font-semibold hover:bg-brand-ink-hover transition-colors"
                >
                  Masuk atau Daftar
                </Link>
                <Link
                  href="/"
                  className="inline-flex items-center justify-center min-h-11 px-4 py-2.5 rounded-lg border border-border-strong bg-surface text-ink text-sm font-medium hover:bg-surface-muted transition-colors"
                >
                  Kembali ke Jelajah
                </Link>
              </div>
            </section>
            {isMockMode ? <div className="lg:col-span-1">{simulationCard}</div> : null}
          </div>
        ) : (
          <>
            <div
              className={
                isMockMode
                  ? "grid grid-cols-1 lg:grid-cols-3 gap-4 items-start"
                  : "space-y-4"
              }
            >
              <section
                aria-label="Informasi Akun"
                className={`${
                  isMockMode ? "lg:col-span-2 " : ""
                }bg-surface border border-border rounded-xl p-5 sm:p-6 space-y-5`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-lg bg-brand-soft text-status-sepi flex items-center justify-center shrink-0">
                      {user.role === "admin" ? (
                        <ShieldIcon size={22} />
                      ) : (
                        <UserIcon size={22} />
                      )}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p className="text-base font-bold text-ink break-all">
                        {user.email}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-md bg-brand-soft text-status-sepi px-2.5 py-0.5 text-xs font-semibold">
                          {user.role === "admin" ? (
                            <ShieldIcon size={13} />
                          ) : (
                            <UserIcon size={13} />
                          )}
                          <span>
                            {user.role === "admin"
                              ? "Admin Moderator"
                              : "Mahasiswa Kontributor"}
                          </span>
                        </span>
                        <span className="text-xs text-ink-muted">
                          Label publik: Mahasiswa Undip
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {user.role === "admin" ? (
                      <Link
                        href="/admin"
                        className="inline-flex items-center justify-center gap-2 min-h-11 px-4 py-2 rounded-lg bg-brand-ink text-white text-sm font-semibold hover:bg-brand-ink-hover transition-colors"
                      >
                        <ShieldIcon size={16} />
                        <span>Buka Panel Admin</span>
                      </Link>
                    ) : null}
                    {!isMockMode ? (
                      <button
                        type="button"
                        disabled={switcherBusy}
                        onClick={() => void handleSignOut()}
                        className="inline-flex items-center justify-center gap-2 min-h-11 px-4 py-2 rounded-lg border border-border-strong bg-surface text-ink text-sm font-medium hover:bg-surface-muted transition-colors disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border"
                      >
                        <LogOutIcon size={16} />
                        <span>Keluar</span>
                      </button>
                    ) : null}
                  </div>
                </div>

                {!isMockMode && switcherError ? (
                  <p
                    role="alert"
                    className="rounded-lg border border-status-ramai/30 bg-status-ramai-bg px-3 py-2 text-xs font-medium text-status-ramai"
                  >
                    {switcherError}
                  </p>
                ) : null}

                {user.isBanned ? (
                  <div
                    role="alert"
                    className="rounded-lg border border-status-ramai/30 bg-status-ramai-bg p-3.5 flex items-start gap-2.5 text-sm text-status-ramai"
                  >
                    <AlertIcon size={18} className="mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold">Akun Ditangguhkan</p>
                      <p className="text-xs text-ink mt-0.5">
                        Akun ini dibatasi oleh admin dan tidak dapat mengirim
                        kontribusi baru.
                      </p>
                    </div>
                  </div>
                ) : null}

                <div className="grid grid-cols-3 gap-2.5 sm:gap-3 pt-1">
                  <div className="rounded-lg border border-border bg-surface-muted p-3">
                    <p className="text-xs text-ink-muted">Harga</p>
                    <p className="mt-1 text-lg sm:text-xl font-bold font-mono tabular-nums text-ink">
                      {priceCountLabel}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-surface-muted p-3">
                    <p className="text-xs text-ink-muted">Ulasan</p>
                    <p className="mt-1 text-lg sm:text-xl font-bold font-mono tabular-nums text-ink">
                      {reviewCountLabel}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-surface-muted p-3">
                    <p className="text-xs text-ink-muted">Usulan</p>
                    <p className="mt-1 text-lg sm:text-xl font-bold font-mono tabular-nums text-ink">
                      {suggestedCountLabel}
                    </p>
                  </div>
                </div>
              </section>

              {isMockMode ? <div className="lg:col-span-1">{simulationCard}</div> : null}
            </div>

            <section aria-label="Riwayat Kontribusi Pribadi" className="space-y-4">
              <div
                role="tablist"
                aria-label="Kategori kontribusi saya"
                className="flex flex-wrap gap-2 border-b border-border pb-3"
              >
                <button
                  type="button"
                  role="tab"
                  id="tab-prices"
                  aria-selected={activeTab === "prices"}
                  aria-controls="panel-prices"
                  onClick={() => setActiveTab("prices")}
                  onKeyDown={(e) => handleTabKeyDown(e, "prices")}
                  className={`min-h-11 px-4 py-2 rounded-lg text-sm transition-colors inline-flex items-center gap-2 border ${
                    activeTab === "prices"
                      ? "bg-brand-soft border-brand-ink text-status-sepi font-semibold"
                      : "bg-surface border-border text-ink-muted hover:text-ink hover:bg-surface-muted font-medium"
                  }`}
                >
                  <PriceTagIcon size={16} />
                  <span>Riwayat Harga ({priceCountLabel})</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  id="tab-reviews"
                  aria-selected={activeTab === "reviews"}
                  aria-controls="panel-reviews"
                  onClick={() => setActiveTab("reviews")}
                  onKeyDown={(e) => handleTabKeyDown(e, "reviews")}
                  className={`min-h-11 px-4 py-2 rounded-lg text-sm transition-colors inline-flex items-center gap-2 border ${
                    activeTab === "reviews"
                      ? "bg-brand-soft border-brand-ink text-status-sepi font-semibold"
                      : "bg-surface border-border text-ink-muted hover:text-ink hover:bg-surface-muted font-medium"
                  }`}
                >
                  <BowlIcon size={16} />
                  <span>Ulasan Saya ({reviewCountLabel})</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  id="tab-suggested"
                  aria-selected={activeTab === "suggestedPlaces"}
                  aria-controls="panel-suggested"
                  onClick={() => setActiveTab("suggestedPlaces")}
                  onKeyDown={(e) => handleTabKeyDown(e, "suggestedPlaces")}
                  className={`min-h-11 px-4 py-2 rounded-lg text-sm transition-colors inline-flex items-center gap-2 border ${
                    activeTab === "suggestedPlaces"
                      ? "bg-brand-soft border-brand-ink text-status-sepi font-semibold"
                      : "bg-surface border-border text-ink-muted hover:text-ink hover:bg-surface-muted font-medium"
                  }`}
                >
                  <MapPinIcon size={16} />
                  <span>Usulan Tempat ({suggestedCountLabel})</span>
                </button>
              </div>

              {isContribLoading ? (
                <LoadingState
                  message="Memuat riwayat kontribusi Anda..."
                  description="Mengambil data harga, ulasan, dan usulan tempat makan."
                />
              ) : contribError || !contributions ? (
                <ErrorState
                  message={
                    contribError ??
                    "Gagal memuat riwayat kontribusi dari penyimpanan lokal."
                  }
                  onRetry={() => {
                    setContribError(null);
                    setReloadTick((n) => n + 1);
                  }}
                />
              ) : activeTab === "prices" ? (
                <div
                  id="panel-prices"
                  role="tabpanel"
                  aria-labelledby="tab-prices"
                  className="space-y-3"
                >
                  {contributions.prices.length === 0 ? (
                    <EmptyState
                      title="Belum ada laporan harga"
                      description="Anda belum mengirim pembaruan harga menu. Pilih tempat makan di direktori untuk melaporkan harga terbaru dalam kurang dari 30 detik."
                      actionLabel="Cari Tempat Makan"
                      actionHref="/"
                      icon={<PriceTagIcon size={22} />}
                    />
                  ) : (
                    <ul className="space-y-3">
                      {contributions.prices.map((item) => {
                        const placePrivate = nonPublicPlaceIds.has(item.placeId);
                        return (
                          <li
                            key={item.id}
                            className="bg-surface border border-border rounded-xl p-4 space-y-2"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="space-y-0.5 min-w-0">
                                <p className="text-sm font-semibold text-ink">
                                  {item.menuName}
                                </p>
                                {placePrivate ? (
                                  <p className="text-xs text-ink-muted">
                                    {item.placeName} (menunggu verifikasi tempat)
                                  </p>
                                ) : (
                                  <Link
                                    href={`/tempat/${item.placeId}`}
                                    className="inline-flex items-center min-h-11 -my-2 text-xs font-semibold text-brand-ink hover:text-brand-ink-hover underline-offset-2 hover:underline"
                                  >
                                    {item.placeName}
                                  </Link>
                                )}
                              </div>

                              <div className="flex flex-col items-end gap-1">
                                <span className="text-base font-bold font-mono tabular-nums text-ink">
                                  {formatRupiah(item.price)}
                                </span>
                                {renderEntryStatusBadge(item.status)}
                              </div>
                            </div>

                            {item.flagReason ? (
                              <p className="rounded-md bg-accent-warm-bg text-accent-warm-ink px-3 py-2 text-xs font-medium">
                                Catatan sistem: {item.flagReason}
                              </p>
                            ) : null}

                            <p className="text-xs text-ink-muted">
                              Dilaporkan pada {formatShortDate(item.createdAt)}
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ) : activeTab === "reviews" ? (
                <div
                  id="panel-reviews"
                  role="tabpanel"
                  aria-labelledby="tab-reviews"
                  className="space-y-3"
                >
                  {contributions.reviews.length === 0 ? (
                    <EmptyState
                      title="Belum ada ulasan"
                      description="Bagikan penilaian porsi, rasa, dan kebersihan warung agar skor Value for Money makin akurat untuk mahasiswa Tembalang."
                      actionLabel="Jelajah Tempat Makan"
                      actionHref="/"
                      icon={<BowlIcon size={22} />}
                    />
                  ) : (
                    <ul className="space-y-3">
                      {contributions.reviews.map((rev) => (
                        <li
                          key={rev.id}
                          className="bg-surface border border-border rounded-xl p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Link
                              href={`/tempat/${rev.placeId}`}
                              className="inline-flex items-center min-h-11 -my-2 text-sm font-bold text-brand-ink hover:text-brand-ink-hover hover:underline underline-offset-2"
                            >
                              {rev.placeName}
                            </Link>
                            {renderEntryStatusBadge(rev.status)}
                          </div>

                          <div className="flex flex-wrap gap-2 text-xs font-mono tabular-nums">
                            <span className="rounded-md bg-surface-muted border border-border px-2.5 py-1 text-ink">
                              Porsi {rev.portionRating}/5
                            </span>
                            <span className="rounded-md bg-surface-muted border border-border px-2.5 py-1 text-ink">
                              Rasa {rev.tasteRating}/5
                            </span>
                            <span className="rounded-md bg-surface-muted border border-border px-2.5 py-1 text-ink">
                              Kebersihan {rev.cleanlinessRating}/5
                            </span>
                          </div>

                          {rev.comment ? (
                            <p className="text-sm text-ink leading-relaxed">
                              {rev.comment}
                            </p>
                          ) : null}

                          {rev.tags.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {rev.tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded-md border border-border bg-surface-muted px-2 py-0.5 text-xs text-ink-muted"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          ) : null}

                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted pt-1">
                            <span>
                              Diperbarui pada {formatShortDate(rev.updatedAt)}
                            </span>
                            <Link
                              href={`/tempat/${rev.placeId}`}
                              className="inline-flex items-center min-h-11 -my-2 font-semibold text-brand-ink hover:text-brand-ink-hover"
                            >
                              Sunting Ulasan
                            </Link>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                <div
                  id="panel-suggested"
                  role="tabpanel"
                  aria-labelledby="tab-suggested"
                  className="space-y-3"
                >
                  {contributions.suggestedPlaces.length === 0 ? (
                    <EmptyState
                      title="Belum ada usulan tempat makan"
                      description="Punya warung hemat langganan di sekitar Undip Tembalang yang belum terdaftar? Usulkan titik lokasi dan menu awalnya."
                      actionLabel="Usulkan Tempat Makan"
                      actionHref="/usul-tempat"
                      icon={<MapPinIcon size={22} />}
                    />
                  ) : (
                    <ul className="space-y-3">
                      {contributions.suggestedPlaces.map((place) => (
                        <li
                          key={place.id}
                          className="bg-surface border border-border rounded-xl p-4 space-y-2"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-0.5">
                              {place.status === "active" ? (
                                <Link
                                  href={`/tempat/${place.id}`}
                                  className="inline-flex items-center min-h-11 -my-2 text-sm font-bold text-brand-ink hover:text-brand-ink-hover hover:underline underline-offset-2"
                                >
                                  {place.name}
                                </Link>
                              ) : (
                                <p className="text-sm font-bold text-ink">
                                  {place.name}
                                </p>
                              )}
                              <p className="text-xs text-ink-muted">
                                {place.category} · {place.zone}
                              </p>
                            </div>
                            {renderPlaceStatusBadge(place.status)}
                          </div>
                          <p className="text-xs text-ink-muted">
                            Diusulkan pada {formatShortDate(place.createdAt)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
