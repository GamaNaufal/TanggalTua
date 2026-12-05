"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { AdminCommunityTab } from "@/components/admin/AdminCommunityTab";
import { AdminFlagsTab } from "@/components/admin/AdminFlagsTab";
import { AdminMetricsTab } from "@/components/admin/AdminMetricsTab";
import { AdminPlacesTab } from "@/components/admin/AdminPlacesTab";
import type { AdminTabKey } from "@/components/admin/adminShared";
import { useAuth } from "@/components/auth/AuthContext";
import { AppShell } from "@/components/shell/AppShell";
import {
  AlertIcon,
  BowlIcon,
  ChartBarIcon,
  CheckIcon,
  MapPinIcon,
  RefreshIcon,
  ShieldIcon,
} from "@/components/ui/Icons";
import { LoadingState } from "@/components/ui/StateFeedback";
import type { TrialMetrics } from "@/lib/domain/types";
import {
  repositories,
  type ModerationQueue,
  type UpdateActivePlacePatch,
  type UpdatePlacePatch,
} from "@/lib/repositories";

const TAB_ORDER: readonly AdminTabKey[] = [
  "places",
  "flags",
  "community",
  "metrics",
] as const;

export default function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const isAuthorizedAdmin = Boolean(
    user && user.role === "admin" && !user.isBanned
  );

  const [activeTab, setActiveTab] = useState<AdminTabKey>("places");
  const [activePlaceSearch, setActivePlaceSearch] = useState("");

  const [queueState, setQueueState] = useState<{
    userId: string;
    data: ModerationQueue;
  } | null>(null);
  const [queueLoading, setQueueLoading] = useState(false);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [queueReloadTick, setQueueReloadTick] = useState(0);

  const [metricsState, setMetricsState] = useState<{
    userId: string;
    data: TrialMetrics;
  } | null>(null);
  const [metricsLoading, setMetricsLoading] = useState(false);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [metricsReloadTick, setMetricsReloadTick] = useState(0);

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const tabButtonRefs = useRef<Record<AdminTabKey, HTMLButtonElement | null>>({
    places: null,
    flags: null,
    community: null,
    metrics: null,
  });

  const queue =
    userId && isAuthorizedAdmin && queueState?.userId === userId
      ? queueState.data
      : null;
  const metrics =
    userId && isAuthorizedAdmin && metricsState?.userId === userId
      ? metricsState.data
      : null;

  const isQueueLoading =
    queueLoading ||
    (isAuthorizedAdmin && !queueError && queue === null);
  const isMetricsLoading =
    metricsLoading ||
    (isAuthorizedAdmin && !metricsError && metrics === null);

  useEffect(() => {
    if (authLoading || !isAuthorizedAdmin || !userId) {
      return;
    }

    let active = true;
    const targetUserId = userId;

    async function loadQueue() {
      setQueueLoading(true);
      setQueueError(null);
      try {
        const result = await repositories.admin.getModerationQueue();
        if (active) {
          setQueueState({ userId: targetUserId, data: result });
        }
      } catch (err) {
        if (active) {
          setQueueError(
            err instanceof Error
              ? err.message
              : "Gagal memuat antrean moderasi admin."
          );
        }
      } finally {
        if (active) {
          setQueueLoading(false);
        }
      }
    }

    void loadQueue();

    return () => {
      active = false;
    };
  }, [authLoading, isAuthorizedAdmin, userId, queueReloadTick]);

  useEffect(() => {
    if (authLoading || !isAuthorizedAdmin || !userId) {
      return;
    }

    let active = true;
    const targetUserId = userId;

    async function loadMetrics() {
      setMetricsLoading(true);
      setMetricsError(null);
      try {
        const result = await repositories.admin.getTrialMetrics();
        if (active) {
          setMetricsState({ userId: targetUserId, data: result });
        }
      } catch (err) {
        if (active) {
          setMetricsError(
            err instanceof Error
              ? err.message
              : "Gagal memuat metrik uji coba dari penyimpanan lokal."
          );
        }
      } finally {
        if (active) {
          setMetricsLoading(false);
        }
      }
    }

    void loadMetrics();

    return () => {
      active = false;
    };
  }, [authLoading, isAuthorizedAdmin, userId, metricsReloadTick]);

  const refreshAdminData = useCallback(async () => {
    if (!userId || !isAuthorizedAdmin) {
      return;
    }
    const [nextQueue, nextMetrics] = await Promise.allSettled([
      repositories.admin.getModerationQueue(),
      repositories.admin.getTrialMetrics(),
    ]);
    if (nextQueue.status === "fulfilled") {
      setQueueState({ userId, data: nextQueue.value });
      setQueueError(null);
    } else {
      setQueueError(
        nextQueue.reason instanceof Error
          ? nextQueue.reason.message
          : "Gagal memuat ulang antrean moderasi."
      );
    }
    if (nextMetrics.status === "fulfilled") {
      setMetricsState({ userId, data: nextMetrics.value });
      setMetricsError(null);
    } else {
      setMetricsError(
        nextMetrics.reason instanceof Error
          ? nextMetrics.reason.message
          : "Gagal memuat ulang metrik uji coba."
      );
    }
  }, [userId, isAuthorizedAdmin]);

  async function runAdminMutation(
    key: string,
    operation: () => Promise<void>,
    successMessage: string
  ): Promise<boolean> {
    setBusyKey(key);
    setActionError(null);
    setActionStatus(null);
    try {
      await operation();
      await refreshAdminData();
      setActionStatus(successMessage);
      return true;
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Gagal memproses tindakan moderasi."
      );
      return false;
    } finally {
      setBusyKey(null);
    }
  }

  function handleTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    current: AdminTabKey
  ) {
    const index = TAB_ORDER.indexOf(current);
    let nextTab: AdminTabKey | null = null;

    if (event.key === "ArrowRight") {
      nextTab = TAB_ORDER[(index + 1) % TAB_ORDER.length];
    } else if (event.key === "ArrowLeft") {
      nextTab = TAB_ORDER[(index - 1 + TAB_ORDER.length) % TAB_ORDER.length];
    } else if (event.key === "Home") {
      nextTab = TAB_ORDER[0];
    } else if (event.key === "End") {
      nextTab = TAB_ORDER[TAB_ORDER.length - 1];
    }

    if (nextTab) {
      event.preventDefault();
      setActiveTab(nextTab);
      tabButtonRefs.current[nextTab]?.focus();
    }
  }

  const pendingPlacesCount = queue?.pendingPlaces.length ?? 0;
  const flagsAndReportsCount =
    (queue?.flaggedPrices.length ?? 0) + (queue?.openReports.length ?? 0);

  return (
    <AppShell maxWidth="default">
      <div className="space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <h1 className="text-[clamp(1.375rem,1.2rem+0.8vw,1.75rem)] font-bold tracking-tight text-ink">
              Panel Moderasi Admin
            </h1>
            <p className="text-sm text-ink-muted leading-relaxed">
              Kelola antrean tempat makan baru, tinjau anomali harga dan laporan komunitas, gabungkan menu duplikat, serta pantau metrik uji coba.
            </p>
          </div>

          {isAuthorizedAdmin ? (
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => void refreshAdminData()}
              className="min-h-11 px-4 py-2 rounded-lg border border-border-strong bg-surface text-ink text-xs font-semibold hover:bg-surface-muted disabled:bg-surface-muted disabled:text-ink-muted transition-colors inline-flex items-center gap-1.5"
            >
              <RefreshIcon size={15} />
              <span>Muat Ulang Data</span>
            </button>
          ) : null}
        </header>

        {authLoading ? (
          <LoadingState
            message="Memeriksa sesi admin..."
            description="Memvalidasi peran akun aktif pada penyimpanan lokal."
          />
        ) : !user ? (
          <section
            aria-label="Autentikasi Admin Diperlukan"
            className="bg-surface border border-border rounded-xl p-6 space-y-4"
          >
            <div className="w-12 h-12 rounded-lg bg-surface-muted border border-border text-ink-muted flex items-center justify-center">
              <ShieldIcon size={22} />
            </div>
            <div className="space-y-1.5 max-w-xl">
              <h2 className="text-base font-bold text-ink">
                Masuk sebagai Admin untuk membuka panel moderasi
              </h2>
              <p className="text-sm text-ink-muted leading-relaxed">
                Halaman ini hanya tersedia untuk akun moderator TanggalTua. Silakan masuk terlebih dahulu untuk melanjutkan.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                href="/login?redirect=/admin"
                className="inline-flex items-center justify-center min-h-11 px-5 py-2.5 rounded-lg bg-brand-ink text-white text-sm font-semibold hover:bg-brand-ink-hover transition-colors"
              >
                Masuk sebagai Admin
              </Link>
              <Link
                href="/"
                className="inline-flex items-center justify-center min-h-11 px-4 py-2.5 rounded-lg border border-border-strong bg-surface text-ink text-sm font-medium hover:bg-surface-muted transition-colors"
              >
                Kembali ke Jelajah
              </Link>
            </div>
          </section>
        ) : user.role !== "admin" || user.isBanned ? (
          <section
            role="alert"
            aria-label="Akses Ditolak"
            className="bg-surface border border-status-ramai/30 rounded-xl p-6 space-y-4"
          >
            <div className="w-12 h-12 rounded-lg bg-status-ramai-bg text-status-ramai flex items-center justify-center">
              <AlertIcon size={22} />
            </div>
            <div className="space-y-1.5 max-w-xl">
              <h2 className="text-base font-bold text-status-ramai">
                Akses khusus admin
              </h2>
              <p className="text-sm text-ink leading-relaxed">
                {user.isBanned
                  ? "Akun ini sedang ditangguhkan sehingga tidak memiliki akses moderasi."
                  : `Akun ${user.email} saat ini terdaftar sebagai Mahasiswa Kontributor. Hanya akun dengan peran admin aktif yang dapat membuka antrean moderasi dan metrik uji coba.`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                href="/"
                className="inline-flex items-center justify-center min-h-11 px-5 py-2.5 rounded-lg bg-brand-ink text-white text-sm font-semibold hover:bg-brand-ink-hover transition-colors"
              >
                Kembali ke Jelajah
              </Link>
              <Link
                href="/profil"
                className="inline-flex items-center justify-center min-h-11 px-4 py-2.5 rounded-lg border border-border-strong bg-surface text-ink text-sm font-medium hover:bg-surface-muted transition-colors"
              >
                Buka Profil
              </Link>
            </div>
          </section>
        ) : (
          <div className="space-y-4">
            {actionStatus ? (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border border-brand-ink/30 bg-brand-soft px-4 py-3 flex items-start gap-2.5 text-sm font-medium text-status-sepi"
              >
                <CheckIcon size={18} className="mt-0.5 shrink-0" />
                <span>{actionStatus}</span>
              </div>
            ) : null}

            {actionError ? (
              <div
                role="alert"
                className="rounded-xl border border-status-ramai/30 bg-status-ramai-bg px-4 py-3 flex items-start gap-2.5 text-sm font-medium text-status-ramai"
              >
                <AlertIcon size={18} className="mt-0.5 shrink-0" />
                <span>{actionError}</span>
              </div>
            ) : null}

            <div
              role="tablist"
              aria-label="Kategori moderasi admin"
              className="flex flex-wrap gap-2 border-b border-border pb-3"
            >
              <button
                ref={(el) => {
                  tabButtonRefs.current.places = el;
                }}
                type="button"
                role="tab"
                id="admin-tab-places"
                aria-selected={activeTab === "places"}
                aria-controls="admin-panel-places"
                tabIndex={activeTab === "places" ? 0 : -1}
                onClick={() => setActiveTab("places")}
                onKeyDown={(e) => handleTabKeyDown(e, "places")}
                className={`min-h-11 px-4 py-2 rounded-lg text-sm transition-colors inline-flex items-center gap-2 border ${
                  activeTab === "places"
                    ? "bg-brand-soft border-brand-ink text-status-sepi font-semibold"
                    : "bg-surface border-border text-ink-muted hover:text-ink hover:bg-surface-muted font-medium"
                }`}
              >
                <MapPinIcon size={16} />
                <span>Tempat Makan</span>
                {queue ? (
                  <span className="rounded-sm bg-surface px-1.5 py-0.5 text-xs font-mono tabular-nums text-ink border border-border">
                    {pendingPlacesCount}
                  </span>
                ) : null}
              </button>

              <button
                ref={(el) => {
                  tabButtonRefs.current.flags = el;
                }}
                type="button"
                role="tab"
                id="admin-tab-flags"
                aria-selected={activeTab === "flags"}
                aria-controls="admin-panel-flags"
                tabIndex={activeTab === "flags" ? 0 : -1}
                onClick={() => setActiveTab("flags")}
                onKeyDown={(e) => handleTabKeyDown(e, "flags")}
                className={`min-h-11 px-4 py-2 rounded-lg text-sm transition-colors inline-flex items-center gap-2 border ${
                  activeTab === "flags"
                    ? "bg-brand-soft border-brand-ink text-status-sepi font-semibold"
                    : "bg-surface border-border text-ink-muted hover:text-ink hover:bg-surface-muted font-medium"
                }`}
              >
                <AlertIcon size={16} />
                <span>Flag Harga &amp; Laporan</span>
                {queue ? (
                  <span className="rounded-sm bg-surface px-1.5 py-0.5 text-xs font-mono tabular-nums text-ink border border-border">
                    {flagsAndReportsCount}
                  </span>
                ) : null}
              </button>

              <button
                ref={(el) => {
                  tabButtonRefs.current.community = el;
                }}
                type="button"
                role="tab"
                id="admin-tab-community"
                aria-selected={activeTab === "community"}
                aria-controls="admin-panel-community"
                tabIndex={activeTab === "community" ? 0 : -1}
                onClick={() => setActiveTab("community")}
                onKeyDown={(e) => handleTabKeyDown(e, "community")}
                className={`min-h-11 px-4 py-2 rounded-lg text-sm transition-colors inline-flex items-center gap-2 border ${
                  activeTab === "community"
                    ? "bg-brand-soft border-brand-ink text-status-sepi font-semibold"
                    : "bg-surface border-border text-ink-muted hover:text-ink hover:bg-surface-muted font-medium"
                }`}
              >
                <BowlIcon size={16} />
                <span>Ulasan, Menu &amp; Akun</span>
              </button>

              <button
                ref={(el) => {
                  tabButtonRefs.current.metrics = el;
                }}
                type="button"
                role="tab"
                id="admin-tab-metrics"
                aria-selected={activeTab === "metrics"}
                aria-controls="admin-panel-metrics"
                tabIndex={activeTab === "metrics" ? 0 : -1}
                onClick={() => setActiveTab("metrics")}
                onKeyDown={(e) => handleTabKeyDown(e, "metrics")}
                className={`min-h-11 px-4 py-2 rounded-lg text-sm transition-colors inline-flex items-center gap-2 border ${
                  activeTab === "metrics"
                    ? "bg-brand-soft border-brand-ink text-status-sepi font-semibold"
                    : "bg-surface border-border text-ink-muted hover:text-ink hover:bg-surface-muted font-medium"
                }`}
              >
                <ChartBarIcon size={16} />
                <span>Metrik Uji Coba</span>
              </button>
            </div>

            {activeTab === "places" ? (
              <div
                id="admin-panel-places"
                role="tabpanel"
                aria-labelledby="admin-tab-places"
              >
                <AdminPlacesTab
                  pendingPlaces={queue?.pendingPlaces ?? []}
                  activePlaces={queue?.activePlaces ?? []}
                  loading={isQueueLoading}
                  error={queueError}
                  busyKey={busyKey}
                  searchQuery={activePlaceSearch}
                  onSearchQueryChange={setActivePlaceSearch}
                  onRetry={() => {
                    setQueueError(null);
                    setQueueReloadTick((n) => n + 1);
                  }}
                  onApprovePlace={async (id: string, patch: UpdatePlacePatch) => {
                    await runAdminMutation(
                      `place-${id}`,
                      async () => {
                        await repositories.admin.resolvePlace(id, "active", patch);
                      },
                      "Tempat makan disetujui dan langsung tayang di direktori publik."
                    );
                  }}
                  onRejectPlace={async (id: string) => {
                    await runAdminMutation(
                      `place-${id}`,
                      async () => {
                        await repositories.admin.resolvePlace(id, "rejected");
                      },
                      "Usulan tempat makan ditolak."
                    );
                  }}
                  onUpdateActivePlace={async (
                    id: string,
                    patch: UpdateActivePlacePatch
                  ): Promise<boolean> => {
                    return await runAdminMutation(
                      `active-place-${id}`,
                      async () => {
                        await repositories.admin.updateActivePlace(id, patch);
                      },
                      patch.status === "closed"
                        ? "Tempat makan ditandai tutup permanen dan disembunyikan dari publik."
                        : "Perubahan data tempat makan berhasil disimpan."
                    );
                  }}
                />
              </div>
            ) : null}

            {activeTab === "flags" ? (
              <div
                id="admin-panel-flags"
                role="tabpanel"
                aria-labelledby="admin-tab-flags"
              >
                <AdminFlagsTab
                  flaggedPrices={queue?.flaggedPrices ?? []}
                  openReports={queue?.openReports ?? []}
                  loading={isQueueLoading}
                  error={queueError}
                  busyKey={busyKey}
                  onRetry={() => {
                    setQueueError(null);
                    setQueueReloadTick((n) => n + 1);
                  }}
                  onResolvePriceFlag={async (id, decision) => {
                    await runAdminMutation(
                      `price-${id}`,
                      async () => {
                        await repositories.admin.resolvePriceFlag(id, decision);
                      },
                      decision === "active"
                        ? "Entri harga disetujui dan tampil di riwayat publik."
                        : "Entri harga ditolak dan disembunyikan."
                    );
                  }}
                  onResolveReview={async (id, decision) => {
                    await runAdminMutation(
                      `review-${id}`,
                      async () => {
                        await repositories.admin.resolveReview(id, decision);
                      },
                      decision === "active"
                        ? "Ulasan dipertahankan dan laporan diselesaikan."
                        : "Ulasan disembunyikan dan laporan diselesaikan."
                    );
                  }}
                  onHideMenuItem={async (id) => {
                    await runAdminMutation(
                      `menu-${id}`,
                      async () => {
                        await repositories.admin.hideMenuItem(id);
                      },
                      "Menu disembunyikan dan laporan terkait diselesaikan."
                    );
                  }}
                  onResolvePlace={async (id, decision) => {
                    await runAdminMutation(
                      `place-${id}`,
                      async () => {
                        await repositories.admin.resolvePlace(id, decision);
                      },
                      decision === "active"
                        ? "Tempat makan disetujui dan laporan diselesaikan."
                        : "Usulan tempat makan ditolak dan laporan diselesaikan."
                    );
                  }}
                  onClosePlace={async (id) => {
                    await runAdminMutation(
                      `active-place-${id}`,
                      async () => {
                        await repositories.admin.updateActivePlace(id, {
                          status: "closed",
                        });
                      },
                      "Tempat makan ditandai tutup permanen dan laporan diselesaikan."
                    );
                  }}
                  onInspectPlaceInPlacesTab={(placeName) => {
                    setActivePlaceSearch(placeName);
                    setActiveTab("places");
                  }}
                  onOpenCommunityTab={() => setActiveTab("community")}
                />
              </div>
            ) : null}

            {activeTab === "community" ? (
              <div
                id="admin-panel-community"
                role="tabpanel"
                aria-labelledby="admin-tab-community"
              >
                <AdminCommunityTab
                  currentUserId={user.id}
                  activeReviews={queue?.activeReviews ?? []}
                  activeMenus={queue?.activeMenus ?? []}
                  users={queue?.users ?? []}
                  loading={isQueueLoading}
                  error={queueError}
                  busyKey={busyKey}
                  onRetry={() => {
                    setQueueError(null);
                    setQueueReloadTick((n) => n + 1);
                  }}
                  onHideReview={async (reviewId) => {
                    await runAdminMutation(
                      `review-${reviewId}`,
                      async () => {
                        await repositories.admin.resolveReview(
                          reviewId,
                          "rejected"
                        );
                      },
                      "Ulasan berhasil disembunyikan dari halaman publik."
                    );
                  }}
                  onMergeMenus={async (sourceId, targetId) => {
                    await runAdminMutation(
                      "merge-menu",
                      async () => {
                        await repositories.admin.mergeMenuItem(sourceId, targetId);
                      },
                      "Menu duplikat berhasil digabungkan ke menu utama."
                    );
                  }}
                  onHideMenu={async (menuId) => {
                    await runAdminMutation(
                      `menu-${menuId}`,
                      async () => {
                        await repositories.admin.hideMenuItem(menuId);
                      },
                      "Menu berhasil disembunyikan dari daftar publik."
                    );
                  }}
                  onToggleUserBan={async (
                    targetUserId,
                    banned,
                    hideExistingContent
                  ) => {
                    await runAdminMutation(
                      `user-${targetUserId}`,
                      async () => {
                        await repositories.admin.setUserBan(
                          targetUserId,
                          banned,
                          hideExistingContent
                        );
                      },
                      banned
                        ? hideExistingContent
                          ? "Akun ditangguhkan dan kontribusi aktifnya disembunyikan."
                          : "Akun berhasil ditangguhkan."
                        : "Penangguhan akun dicabut."
                    );
                  }}
                />
              </div>
            ) : null}

            {activeTab === "metrics" ? (
              <div
                id="admin-panel-metrics"
                role="tabpanel"
                aria-labelledby="admin-tab-metrics"
              >
                <AdminMetricsTab
                  metrics={metrics}
                  loading={isMetricsLoading}
                  error={metricsError}
                  onRetry={() => {
                    setMetricsError(null);
                    setMetricsReloadTick((n) => n + 1);
                  }}
                />
              </div>
            ) : null}
          </div>
        )}
      </div>
    </AppShell>
  );
}
