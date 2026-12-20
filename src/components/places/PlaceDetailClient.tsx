"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useOptionalAuth } from "@/components/auth/AuthContext";
import { CrowdHeatmapGrid } from "@/components/places/CrowdHeatmapGrid";
import {
  formatRupiah,
  getCrowdPresentation,
  getVfmBadgePresentation,
  useTembalangLocation,
} from "@/components/places/placePresentation";
import { PriceHistoryDrawer } from "@/components/places/PriceHistoryDrawer";
import {
  QuickPriceModal,
  type QuickPriceModalMode,
  type QuickPriceSubmitOutcome,
} from "@/components/places/QuickPriceModal";
import { ReviewModal } from "@/components/places/ReviewModal";
import { AppShell } from "@/components/shell/AppShell";
import {
  AlertIcon,
  BowlIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  CrowdIcon,
  LocateIcon,
  MapPinIcon,
  PlusIcon,
  PriceTagIcon,
  UserIcon,
} from "@/components/ui/Icons";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/StateFeedback";
import { MENU_CATEGORY_LABELS, VFM_CONFIG } from "@/lib/domain/constants";
import { formatDistance } from "@/lib/domain/geo";
import type {
  CrowdLevel,
  MenuCategory,
  PublicMenuItem,
  PublicPlaceDetail,
  ReportTargetType,
} from "@/lib/domain/types";
import { repositories } from "@/lib/repositories";

export interface PlaceDetailClientProps {
  placeId: string;
}

interface BannerState {
  tone: "success" | "warm" | "error";
  message: string;
}

interface ReportTarget {
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
}

const MENU_CATEGORY_ORDER: Record<MenuCategory, number> = {
  main: 0,
  package: 1,
  side: 2,
  drink: 3,
};

const QUICK_CROWD_OPTIONS: readonly { level: CrowdLevel; label: string }[] = [
  { level: 1, label: "Sepi" },
  { level: 2, label: "Sedang" },
  { level: 3, label: "Ramai" },
] as const;

const REPORT_REASON_PRESETS = [
  "Harga sudah tidak sesuai",
  "Menu sudah tidak tersedia",
  "Jam buka atau alamat kurang tepat",
  "Konten tidak pantas atau spam",
] as const;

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

function getBannerStyle(tone: BannerState["tone"]): string {
  if (tone === "warm") {
    return "border-accent-warm/40 bg-accent-warm-bg text-accent-warm-ink";
  }
  if (tone === "error") {
    return "border-status-ramai/30 bg-status-ramai-bg text-status-ramai";
  }
  return "border-brand-ink/30 bg-brand-soft text-status-sepi";
}

function buildPostSaveBanner(
  successMessage: string,
  refreshed: boolean,
  preferredTone: BannerState["tone"] = "success"
): BannerState {
  if (refreshed) {
    return { tone: preferredTone, message: successMessage };
  }
  const trimmed = successMessage.replace(/\.$/, "");
  return {
    tone: "warm",
    message: `${trimmed}, namun gagal memuat ulang tampilan terbaru. Silakan muat ulang halaman.`,
  };
}

interface ReportDialogProps {
  target: ReportTarget;
  onClose: () => void;
  onSubmitted: () => void;
}

function ReportContentDialog({ target, onClose, onSubmitted }: ReportDialogProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmed = reason.trim();
    if (!trimmed) {
      setError("Alasan laporan wajib diisi.");
      return;
    }

    setSubmitting(true);
    try {
      await repositories.review.reportContent({
        targetType: target.targetType,
        targetId: target.targetId,
        reason: trimmed,
      });
      onSubmitted();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengirim laporan ke moderator."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalDialog
      ariaLabelledBy="report-dialog-title"
      maxWidthClass="sm:max-w-md"
      closeDisabled={submitting}
      initialFocusRef={closeButtonRef}
      onClose={onClose}
    >
      <div className="overflow-y-auto">
        <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-border">
          <div className="space-y-1 min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-warm-ink">
              <AlertIcon size={14} />
              <span>Laporan Komunitas</span>
            </p>
            <h2 id="report-dialog-title" className="text-base font-bold text-ink">
              Laporkan {target.targetLabel}
            </h2>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            aria-label="Tutup dialog laporan"
            disabled={submitting}
            onClick={onClose}
            className="inline-flex items-center justify-center min-h-11 min-w-11 -mr-1 -mt-1 rounded-lg border border-border-strong bg-surface text-ink hover:bg-surface-muted transition-colors shrink-0"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="p-4 sm:p-5 space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-lg border border-status-ramai/30 bg-status-ramai-bg px-3.5 py-2.5 flex items-start gap-2 text-xs sm:text-sm font-medium text-status-ramai"
            >
              <AlertIcon size={17} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink-muted">
              Pilih alasan cepat atau tulis detail di bawah:
            </p>
            <div className="flex flex-wrap gap-2">
              {REPORT_REASON_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setReason(preset);
                    if (error) {
                      setError(null);
                    }
                  }}
                  className="min-h-11 px-3 py-1.5 rounded-lg border border-border-strong bg-surface-muted text-xs font-medium text-ink hover:bg-brand-soft hover:border-brand-ink hover:text-status-sepi transition-colors"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="report-reason"
              className="block text-sm font-semibold text-ink"
            >
              Alasan Laporan
            </label>
            <textarea
              id="report-reason"
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) {
                  setError(null);
                }
              }}
              placeholder="Jelaskan informasi yang perlu diperiksa oleh admin."
              className="w-full px-3.5 py-2.5 rounded-md border border-border-strong bg-surface text-sm text-ink placeholder:text-ink-muted"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="min-h-11 px-4 py-2 rounded-lg border border-border-strong bg-surface text-sm font-medium text-ink hover:bg-surface-muted transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-11 px-4 py-2 rounded-lg bg-brand-ink text-white text-sm font-semibold hover:bg-brand-ink-hover disabled:bg-surface-muted disabled:text-ink-muted disabled:border disabled:border-border transition-colors"
            >
              {submitting ? "Mengirim..." : "Kirim Laporan"}
            </button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
}

export function PlaceDetailClient({ placeId }: PlaceDetailClientProps) {
  const router = useRouter();
  const auth = useOptionalAuth();
  const user = auth?.user ?? null;
  const userId = user?.id ?? null;
  const authLoading = auth?.loading ?? false;

  const {
    userCoords,
    gpsStatus,
    gpsMessage,
    requestGps,
    resetToUndipGate,
  } = useTembalangLocation();

  const [detailState, setDetailState] = useState<{
    placeId: string;
    detail: PublicPlaceDetail | null;
  } | null>(null);
  const [fetchedAtMs, setFetchedAtMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [banner, setBanner] = useState<BannerState | null>(null);
  const [priceModalState, setPriceModalState] = useState<{
    open: boolean;
    mode: QuickPriceModalMode;
    menuId: string | null;
  }>({ open: false, mode: "update", menuId: null });
  const [historyMenu, setHistoryMenu] = useState<PublicMenuItem | null>(null);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [crowdPickerOpen, setCrowdPickerOpen] = useState(false);
  const [crowdSubmitting, setCrowdSubmitting] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);

  const hasLoadedForId = detailState !== null && detailState.placeId === placeId;
  const detail = hasLoadedForId ? detailState.detail : null;
  const isInitialLoading =
    (authLoading && detailState === null) ||
    loading ||
    (!hasLoadedForId && !error);

  const refreshDetailSilently = useCallback(async (): Promise<boolean> => {
    try {
      const fresh = await repositories.place.getPlaceDetail(placeId, userCoords);
      setDetailState({ placeId, detail: fresh });
      setFetchedAtMs(Date.now());
      return true;
    } catch {
      return false;
    }
  }, [placeId, userCoords]);

  useEffect(() => {
    if (authLoading) {
      return;
    }

    let active = true;

    async function loadDetail() {
      setError(null);
      try {
        const result = await repositories.place.getPlaceDetail(placeId, userCoords);
        if (active) {
          setDetailState({ placeId, detail: result });
          setFetchedAtMs(Date.now());
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Gagal memuat detail tempat makan dari penyimpanan lokal."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadDetail();

    return () => {
      active = false;
    };
  }, [authLoading, placeId, userCoords, userId, reloadTick]);

  const sortedMenus = useMemo(() => {
    if (!detail) {
      return [];
    }
    return [...detail.menus].sort((a, b) => {
      const catDiff = MENU_CATEGORY_ORDER[a.category] - MENU_CATEGORY_ORDER[b.category];
      if (catDiff !== 0) {
        return catDiff;
      }
      return a.latestPrice - b.latestPrice || a.name.localeCompare(b.name);
    });
  }, [detail]);

  const ownReview = useMemo(
    () => detail?.reviews.find((review) => review.isOwn) ?? null,
    [detail]
  );

  function requireAuthOrRedirect(): boolean {
    if (!user) {
      router.push(`/login?redirect=${encodeURIComponent(`/tempat/${placeId}`)}`);
      return false;
    }
    return true;
  }

  function handleOpenPriceModal(mode: QuickPriceModalMode, menuId: string | null = null) {
    if (!requireAuthOrRedirect()) {
      return;
    }
    setPriceModalState({ open: true, mode, menuId });
  }

  function handleToggleCrowdPicker() {
    if (!requireAuthOrRedirect()) {
      return;
    }
    setCrowdPickerOpen((prev) => !prev);
  }

  function handleOpenReviewModal() {
    if (!requireAuthOrRedirect()) {
      return;
    }
    setReviewModalOpen(true);
  }

  function handleOpenReportModal(target: ReportTarget) {
    if (!requireAuthOrRedirect()) {
      return;
    }
    setReportTarget(target);
  }

  async function handlePriceSuccess(outcome: QuickPriceSubmitOutcome) {
    const refreshed = await refreshDetailSilently();
    const savedAmount = formatRupiah(outcome.result.priceEntry.price);
    const isFlagged = outcome.result.priceEntry.status === "flagged";

    if (isFlagged) {
      const extraCrowd = outcome.crowdWarning
        ? ` Catatan keramaian: ${outcome.crowdWarning}`
        : outcome.crowdUpdated
          ? " Laporan keramaian juga diperbarui."
          : "";
      setBanner(
        buildPostSaveBanner(
          `Harga ${savedAmount} tercatat sebagai anomali (> 50% dari median) dan masuk antrean ditinjau admin.${extraCrowd}`,
          refreshed,
          "warm"
        )
      );
      return;
    }

    if (outcome.crowdWarning) {
      setBanner(
        buildPostSaveBanner(
          `Harga menu berhasil disimpan. Catatan keramaian: ${outcome.crowdWarning}`,
          refreshed,
          "warm"
        )
      );
      return;
    }

    setBanner(
      buildPostSaveBanner(
        outcome.crowdUpdated
          ? "Harga menu dan kondisi keramaian berhasil diperbarui."
          : "Harga menu berhasil disimpan.",
        refreshed
      )
    );
  }

  async function handleStandaloneCrowdSubmit(level: CrowdLevel) {
    if (!requireAuthOrRedirect()) {
      return;
    }
    setCrowdSubmitting(true);
    try {
      await repositories.crowd.submitCrowdReport({ placeId, level });
      setCrowdPickerOpen(false);
      const refreshed = await refreshDetailSilently();
      setBanner(
        buildPostSaveBanner(
          "Laporan kondisi keramaian saat ini berhasil diperbarui.",
          refreshed
        )
      );
    } catch (err) {
      setBanner({
        tone: "warm",
        message:
          err instanceof Error
            ? err.message
            : "Laporan keramaian belum dapat dikirim saat ini.",
      });
    } finally {
      setCrowdSubmitting(false);
    }
  }

  async function handleReviewSuccess(_review: unknown, isEdit: boolean) {
    const refreshed = await refreshDetailSilently();
    setBanner(
      buildPostSaveBanner(
        isEdit
          ? "Perubahan ulasan anonim Anda berhasil disimpan."
          : "Ulasan anonim Anda berhasil dikirim sebagai Mahasiswa Undip.",
        refreshed
      )
    );
  }

  const vfm = detail
    ? getVfmBadgePresentation(detail.vfmScore, detail.reviewCount)
    : null;

  return (
    <AppShell maxWidth="default">
      {isInitialLoading ? (
        <LoadingState
          message="Memuat detail tempat makan..."
          description="Mengambil daftar menu, skor Worth It, pola kepadatan, dan ulasan mahasiswa."
        />
      ) : error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setLoading(true);
            setReloadTick((n) => n + 1);
          }}
          secondaryHref="/"
          secondaryLabel="Kembali ke Jelajah"
        />
      ) : !detail ? (
        <EmptyState
          title="Tempat makan tidak ditemukan"
          description="Tempat makan yang Anda cari tidak tersedia, masih menunggu verifikasi admin, atau sudah ditutup."
          actionLabel="Kembali ke Jelajah"
          actionHref="/"
        />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href="/"
              className="inline-flex items-center min-h-11 px-3 py-2 rounded-lg border border-border-strong bg-surface text-xs sm:text-sm font-semibold text-ink hover:bg-surface-muted transition-colors"
            >
              Kembali ke Jelajah
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={gpsStatus === "requesting"}
                onClick={requestGps}
                className={`inline-flex items-center gap-1.5 min-h-11 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                  gpsStatus === "gps"
                    ? "bg-brand-soft border-brand-ink text-status-sepi"
                    : "bg-surface border-border-strong text-ink hover:bg-surface-muted"
                }`}
              >
                <LocateIcon size={15} />
                <span>
                  {gpsStatus === "requesting" ? "Mencari GPS..." : "Gunakan GPS"}
                </span>
              </button>

              {gpsStatus === "gps" ? (
                <button
                  type="button"
                  onClick={resetToUndipGate}
                  className="inline-flex items-center min-h-11 px-3 py-2 rounded-lg border border-border-strong bg-surface text-xs font-medium text-ink hover:bg-surface-muted transition-colors"
                >
                  Pakai Bundaran Undip
                </button>
              ) : null}
            </div>
          </div>

          {banner ? (
            <div
              role={banner.tone === "error" ? "alert" : "status"}
              className={`rounded-xl border px-4 py-3 flex items-start justify-between gap-3 text-xs sm:text-sm font-medium ${getBannerStyle(banner.tone)}`}
            >
              <div className="flex items-start gap-2 min-w-0">
                {banner.tone === "success" ? (
                  <CheckIcon size={18} className="mt-0.5 shrink-0" />
                ) : (
                  <AlertIcon size={18} className="mt-0.5 shrink-0" />
                )}
                <p className="leading-relaxed">{banner.message}</p>
              </div>

              <button
                type="button"
                aria-label="Tutup pemberitahuan"
                onClick={() => setBanner(null)}
                className="inline-flex items-center justify-center min-h-11 min-w-11 -my-2 -mr-2 rounded-lg text-current hover:bg-surface/60 transition-colors shrink-0"
              >
                <CloseIcon size={16} />
              </button>
            </div>
          ) : null}

          <header className="bg-surface border border-border rounded-xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
              <div className="space-y-2 min-w-0 flex-1">
                <p className="text-xs sm:text-sm font-medium text-ink-muted">
                  {detail.category} · {detail.zone}
                </p>
                <h1 className="text-[clamp(1.375rem,1.2rem+0.8vw,1.75rem)] font-bold tracking-tight text-ink leading-tight">
                  {detail.name}
                </h1>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-ink-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPinIcon size={15} className="text-brand-ink" />
                    <span>{detail.address}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <ClockIcon size={15} className="text-brand-ink" />
                    <span className="font-mono tabular-nums">
                      {detail.openingHours}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-ink">
                    {formatDistance(detail.distanceMeters)}
                  </span>
                </div>
                <p className="text-xs text-ink-muted">{gpsMessage}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
                <button
                  type="button"
                  onClick={() => handleOpenPriceModal("update")}
                  className="inline-flex items-center justify-center gap-1.5 min-h-11 w-full sm:w-auto px-4 py-2 rounded-full bg-brand text-forest-depths text-sm font-bold hover:bg-brand-hover active:bg-brand-hover transition-colors"
                >
                  <PlusIcon size={16} />
                  <span>+ Update Harga</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenPriceModal("new-menu")}
                  className="inline-flex items-center justify-center gap-1.5 min-h-11 flex-1 sm:flex-none px-3.5 py-2 rounded-full border border-border-strong bg-surface text-ink text-sm font-semibold hover:bg-surface-muted transition-colors whitespace-nowrap"
                >
                  <PlusIcon size={15} />
                  <span>+ Tambah Menu</span>
                </button>

                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${detail.lat},${detail.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 min-h-11 flex-1 sm:flex-none px-3.5 py-2 rounded-full border border-border-strong bg-surface text-ink text-sm font-medium hover:bg-surface-muted transition-colors whitespace-nowrap"
                >
                  <MapPinIcon size={15} />
                  <span>Buka di Google Maps</span>
                </a>

                <button
                  type="button"
                  aria-label={`Laporkan tempat makan ${detail.name}`}
                  onClick={() =>
                    handleOpenReportModal({
                      targetType: "place",
                      targetId: detail.id,
                      targetLabel: detail.name,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 min-h-11 px-3.5 py-2 rounded-full border border-border-strong bg-surface text-ink-muted text-xs sm:text-sm font-medium hover:text-ink hover:bg-surface-muted transition-colors"
                >
                  <AlertIcon size={15} />
                  <span>Laporkan</span>
                </button>
              </div>
            </div>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <aside className="lg:col-span-4 lg:order-2 space-y-4">
              <section
                aria-label="Ringkasan Skor Worth It"
                className="bg-surface border border-border rounded-xl p-4 sm:p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-ink-muted">
                      Skor Worth It (Harga &amp; Porsi)
                    </p>
                    {vfm?.status === "scored" ? (
                      <p className="mt-1 flex items-baseline gap-1.5">
                        <span className="text-xs font-bold text-status-sepi">
                          Worth It
                        </span>
                        <span className="text-2xl font-bold font-mono tabular-nums text-ink">
                          {vfm.score}/100
                        </span>
                      </p>
                    ) : vfm ? (
                      <p
                        className={`mt-1 inline-flex items-center rounded-md border border-border bg-surface-muted px-2.5 py-1 text-sm font-semibold text-ink ${
                          vfm.status === "insufficient-reviews"
                            ? "font-mono tabular-nums"
                            : ""
                        }`}
                      >
                        {vfm.label}
                      </p>
                    ) : null}
                  </div>

                  <div className="text-right">
                    <p className="text-xs font-semibold text-ink-muted">
                      Menu utama termurah
                    </p>
                    <p className="mt-1 text-lg font-bold font-mono tabular-nums text-ink">
                      {detail.cheapestMainPrice !== null
                        ? formatRupiah(detail.cheapestMainPrice)
                        : "Belum tercatat"}
                    </p>
                    {detail.representativePrice !== null ? (
                      <p className="text-[11px] font-mono tabular-nums text-ink-muted">
                        Median {formatRupiah(detail.representativePrice)}
                      </p>
                    ) : null}
                  </div>
                </div>

                {vfm && vfm.status !== "scored" ? (
                  <p className="rounded-lg border border-border bg-surface-muted px-3 py-2 text-xs text-ink-muted leading-relaxed">
                    {vfm.status === "insufficient-reviews"
                      ? `Skor Worth It baru ditampilkan secara numerik setelah minimal ${VFM_CONFIG.minReviews} ulasan aktif terkumpul.`
                      : `Sudah ada ${detail.reviewCount} ulasan, namun belum ada harga menu aktif untuk menghitung skor Worth It.`}
                  </p>
                ) : null}

                <div className="grid grid-cols-3 gap-1.5 sm:gap-2 pt-2 border-t border-border text-center">
                  <div className="rounded-xl border border-border bg-surface-muted px-1.5 py-2.5 sm:p-2.5 min-w-0">
                    <p className="text-[11px] font-medium text-ink-muted">Porsi</p>
                    <p className="mt-0.5 text-xs sm:text-sm font-bold font-mono tabular-nums text-ink whitespace-nowrap">
                      {detail.avgPortion !== null
                        ? `${detail.avgPortion.toFixed(1)}/5`
                        : "-"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-surface-muted px-1.5 py-2.5 sm:p-2.5 min-w-0">
                    <p className="text-[11px] font-medium text-ink-muted">Rasa</p>
                    <p className="mt-0.5 text-xs sm:text-sm font-bold font-mono tabular-nums text-ink whitespace-nowrap">
                      {detail.avgTaste !== null
                        ? `${detail.avgTaste.toFixed(1)}/5`
                        : "-"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-surface-muted px-1.5 py-2.5 sm:p-2.5 min-w-0">
                    <p className="text-[11px] font-medium text-ink-muted">
                      Bersih
                    </p>
                    <p className="mt-0.5 text-xs sm:text-sm font-bold font-mono tabular-nums text-ink whitespace-nowrap">
                      {detail.avgCleanliness !== null
                        ? `${detail.avgCleanliness.toFixed(1)}/5`
                        : "-"}
                    </p>
                  </div>
                </div>
              </section>

              <section
                aria-label="Kondisi kepadatan saat ini"
                className="bg-surface border border-border rounded-xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-ink">
                    Kondisi Kepadatan Saat Ini
                  </h2>
                  <span className="text-xs font-mono tabular-nums text-ink-muted">
                    {detail.currentCrowd.sampleCount} sampel
                  </span>
                </div>

                {(() => {
                  const crowd = getCrowdPresentation(
                    detail.currentCrowd,
                    fetchedAtMs
                  );
                  return (
                    <div
                      className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold ${crowd.badgeClass}`}
                    >
                      <CrowdIcon size={16} />
                      <span>{crowd.label}</span>
                    </div>
                  );
                })()}

                <div>
                  <button
                    type="button"
                    aria-expanded={crowdPickerOpen}
                    onClick={handleToggleCrowdPicker}
                    className="w-full inline-flex items-center justify-center gap-1.5 min-h-11 px-4 py-2 rounded-lg border border-border-strong bg-surface text-sm font-semibold text-ink hover:bg-surface-muted transition-colors"
                  >
                    <CrowdIcon size={16} className="text-brand-ink" />
                    <span>+ Lapor Kepadatan</span>
                  </button>
                </div>

                {crowdPickerOpen ? (
                  <div
                    role="region"
                    aria-label="Lapor Kepadatan Saat Ini"
                    className="rounded-lg border border-border bg-surface-muted p-3 space-y-2"
                  >
                    <p className="text-xs font-semibold text-ink">
                      Pilih kondisi antrean sekarang (jeda 60 menit per tempat):
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {QUICK_CROWD_OPTIONS.map((opt) => (
                        <button
                          key={opt.level}
                          type="button"
                          disabled={crowdSubmitting}
                          onClick={() => void handleStandaloneCrowdSubmit(opt.level)}
                          className="min-h-11 px-2 py-2 rounded-lg border border-border-strong bg-surface text-xs font-semibold text-ink hover:bg-brand-soft hover:border-brand-ink hover:text-status-sepi transition-colors disabled:bg-surface-muted disabled:text-ink-muted"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </section>
            </aside>

            <div className="lg:col-span-8 lg:order-1 space-y-6 min-w-0">
              <section
                aria-label="Daftar menu tersedia"
                className="bg-surface border border-border rounded-xl p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <h2 className="text-[clamp(1.125rem,1.05rem+0.35vw,1.375rem)] font-bold text-ink flex items-center gap-2">
                      <PriceTagIcon size={20} className="text-brand-ink" />
                      <span>Daftar Menu dan Harga</span>
                    </h2>
                    <p className="text-xs sm:text-sm text-ink-muted">
                      Harga terbaru dari laporan mahasiswa. Ketuk Riwayat Harga
                      untuk melihat perubahan dari waktu ke waktu.
                    </p>
                  </div>
                </div>

                {sortedMenus.length === 0 ? (
                  <EmptyState
                    title="Belum ada daftar menu tercatat"
                    description="Tambahkan menu dan harga pertama agar mahasiswa Tembalang dapat melihat estimasi biaya makan di sini."
                    actionLabel="+ Tambah Menu"
                    onAction={() => handleOpenPriceModal("new-menu")}
                  />
                ) : (
                  <ul className="divide-y divide-border border border-border rounded-xl overflow-hidden">
                    {sortedMenus.map((menu) => (
                      <li
                        key={menu.id}
                        className="bg-surface p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3
                              id={`menu-title-${menu.id}`}
                              className="text-base font-semibold text-ink leading-snug"
                            >
                              {menu.name}
                            </h3>
                            <span className="rounded-md bg-surface-muted border border-border px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                              {MENU_CATEGORY_LABELS[menu.category]}
                            </span>
                          </div>
                          <p className="text-xs text-ink-muted">
                            Diperbarui {formatShortDate(menu.latestUpdatedAt)}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0">
                          <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-ink mr-1">
                            {formatRupiah(menu.latestPrice)}
                          </span>

                          <button
                            type="button"
                            aria-describedby={`menu-title-${menu.id}`}
                            onClick={() => setHistoryMenu(menu)}
                            className="min-h-11 px-3 py-2 rounded-lg border border-border-strong bg-surface text-xs font-semibold text-ink hover:bg-surface-muted transition-colors"
                          >
                            Riwayat Harga
                          </button>

                          <button
                            type="button"
                            aria-describedby={`menu-title-${menu.id}`}
                            onClick={() => handleOpenPriceModal("update", menu.id)}
                            className="min-h-11 px-3 py-2 rounded-lg border border-brand-ink bg-brand-soft text-xs font-semibold text-status-sepi hover:bg-brand-ink hover:text-white transition-colors"
                          >
                            Update
                          </button>

                          <button
                            type="button"
                            aria-label={`Laporkan menu ${menu.name}`}
                            onClick={() =>
                              handleOpenReportModal({
                                targetType: "menu_item",
                                targetId: menu.id,
                                targetLabel: menu.name,
                              })
                            }
                            className="min-h-11 px-2.5 py-2 rounded-lg border border-border-strong bg-surface text-xs font-medium text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors"
                          >
                            Laporkan
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <CrowdHeatmapGrid
                cells={detail.heatmap.cells}
                quietestHours={detail.heatmap.quietestHours}
              />

              <section
                aria-label="Ulasan anonim mahasiswa"
                className="bg-surface border border-border rounded-xl p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <h2 className="text-[clamp(1.125rem,1.05rem+0.35vw,1.375rem)] font-bold text-ink flex items-center gap-2">
                      <BowlIcon size={20} className="text-brand-ink" />
                      <span>
                        Ulasan Mahasiswa (
                        <span className="font-mono tabular-nums">
                          {detail.reviews.length}
                        </span>
                        )
                      </span>
                    </h2>
                    <p className="text-xs sm:text-sm text-ink-muted">
                      Semua ulasan ditampilkan anonim sebagai Mahasiswa Undip.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleOpenReviewModal}
                    className="inline-flex items-center justify-center gap-1.5 min-h-11 px-4 py-2 rounded-lg bg-brand-ink text-white text-sm font-semibold hover:bg-brand-ink-hover transition-colors"
                  >
                    <PlusIcon size={16} />
                    <span>{ownReview ? "Edit Ulasan" : "+ Tulis Ulasan"}</span>
                  </button>
                </div>

                {detail.reviews.length === 0 ? (
                  <EmptyState
                    title="Belum ada ulasan mahasiswa"
                    description="Bagikan penilaian porsi, rasa, dan kebersihan tempat makan ini agar mahasiswa lain mendapat gambaran nyata."
                    actionLabel="+ Tulis Ulasan"
                    onAction={handleOpenReviewModal}
                  />
                ) : (
                  <ul className="space-y-3">
                    {detail.reviews.map((review) => (
                      <li
                        key={review.id}
                        className="rounded-xl border border-border bg-surface-muted p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                              <UserIcon size={15} className="text-status-sepi" />
                              <span>{review.authorLabel}</span>
                            </span>
                            {review.isOwn ? (
                              <span className="rounded-md bg-brand-soft px-2 py-0.5 text-xs font-semibold text-status-sepi">
                                Ulasan Anda
                              </span>
                            ) : null}
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="text-xs text-ink-muted">
                              {formatShortDate(review.updatedAt)}
                            </span>
                            <button
                              type="button"
                              aria-label="Laporkan ulasan ini"
                              onClick={() =>
                                handleOpenReportModal({
                                  targetType: "review",
                                  targetId: review.id,
                                  targetLabel: "Ulasan Mahasiswa Undip",
                                })
                              }
                              className="min-h-11 px-2.5 py-1.5 rounded-lg border border-border-strong bg-surface text-xs font-medium text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors"
                            >
                              Laporkan
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2 text-xs font-mono tabular-nums">
                          <span className="rounded-md bg-surface border border-border px-2.5 py-1 text-ink font-semibold">
                            Porsi {review.portionRating}/5
                          </span>
                          <span className="rounded-md bg-surface border border-border px-2.5 py-1 text-ink font-semibold">
                            Rasa {review.tasteRating}/5
                          </span>
                          <span className="rounded-md bg-surface border border-border px-2.5 py-1 text-ink font-semibold">
                            Kebersihan {review.cleanlinessRating}/5
                          </span>
                        </div>

                        {review.comment ? (
                          <p className="text-sm text-ink leading-relaxed">
                            {review.comment}
                          </p>
                        ) : null}

                        {review.tags.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {review.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-md border border-border bg-surface px-2.5 py-0.5 text-xs text-ink-muted"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>

          <QuickPriceModal
            open={priceModalState.open}
            placeId={detail.id}
            placeName={detail.name}
            menus={sortedMenus}
            initialMode={priceModalState.mode}
            initialMenuId={priceModalState.menuId}
            onClose={() =>
              setPriceModalState({ open: false, mode: "update", menuId: null })
            }
            onSuccess={handlePriceSuccess}
          />

          <PriceHistoryDrawer
            open={historyMenu !== null}
            menuItem={historyMenu}
            onClose={() => setHistoryMenu(null)}
          />

          <ReviewModal
            open={reviewModalOpen}
            placeId={detail.id}
            placeName={detail.name}
            existingReview={ownReview}
            onClose={() => setReviewModalOpen(false)}
            onSuccess={handleReviewSuccess}
          />

          {reportTarget ? (
            <ReportContentDialog
              target={reportTarget}
              onClose={() => setReportTarget(null)}
              onSubmitted={() =>
                setBanner({
                  tone: "success",
                  message: "Laporan berhasil dikirim ke tim moderasi admin.",
                })
              }
            />
          ) : null}
        </div>
      )}
    </AppShell>
  );
}
