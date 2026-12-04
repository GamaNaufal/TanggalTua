"use client";

import { formatRupiah } from "@/components/places/placePresentation";
import { AlertIcon, CheckIcon, PriceTagIcon } from "@/components/ui/Icons";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/StateFeedback";
import type { ReportTargetType } from "@/lib/domain/types";
import type {
  AdminFlaggedPriceItem,
  AdminModerationReportItem,
} from "@/lib/repositories";
import { formatAdminDate } from "./adminShared";

export interface AdminFlagsTabProps {
  flaggedPrices: AdminFlaggedPriceItem[];
  openReports: AdminModerationReportItem[];
  loading: boolean;
  error: string | null;
  busyKey: string | null;
  onRetry: () => void;
  onResolvePriceFlag: (id: string, decision: "active" | "rejected") => Promise<void>;
  onResolveReview: (id: string, decision: "active" | "rejected") => Promise<void>;
  onHideMenuItem: (id: string) => Promise<void>;
  onResolvePlace: (id: string, decision: "active" | "rejected") => Promise<void>;
  onClosePlace: (id: string) => Promise<void>;
  onInspectPlaceInPlacesTab: (placeName: string) => void;
  onOpenCommunityTab: () => void;
}

const TARGET_TYPE_LABELS: Record<ReportTargetType, string> = {
  place: "Tempat Makan",
  menu_item: "Menu",
  price_entry: "Entri Harga",
  review: "Ulasan",
};

const TARGET_STATUS_LABELS: Record<string, string> = {
  pending: "Menunggu",
  active: "Aktif",
  flagged: "Ditinjau",
  rejected: "Ditolak",
  closed: "Tutup",
  merged: "Digabung",
  unknown: "Tidak ditemukan",
};

export function AdminFlagsTab({
  flaggedPrices,
  openReports,
  loading,
  error,
  busyKey,
  onRetry,
  onResolvePriceFlag,
  onResolveReview,
  onHideMenuItem,
  onResolvePlace,
  onClosePlace,
  onInspectPlaceInPlacesTab,
  onOpenCommunityTab,
}: AdminFlagsTabProps) {
  if (loading) {
    return (
      <LoadingState
        message="Memuat antrean flag harga dan laporan..."
        description="Mengambil entri harga anomali dan laporan komunitas yang berstatus terbuka."
      />
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={onRetry} />;
  }

  return (
    <div className="space-y-6">
      <section aria-label="Antrean Flag Harga Anomali" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-ink">
              Antrean Flag Harga Anomali
            </h2>
            <p className="text-xs text-ink-muted">
              Entri harga dengan deviasi di atas 50% dari median riwayat otomatis ditahan untuk tinjauan admin.
            </p>
          </div>
          <span className="rounded-md bg-surface border border-border px-2.5 py-1 text-xs font-mono tabular-nums font-semibold text-ink">
            {flaggedPrices.length} ditinjau
          </span>
        </div>

        {flaggedPrices.length === 0 ? (
          <EmptyState
            title="Tidak ada flag harga yang tertunda"
            description="Semua entri harga yang terdeteksi menyimpang sudah disetujui atau ditolak."
            icon={<PriceTagIcon size={22} />}
          />
        ) : (
          <ul className="space-y-3">
            {flaggedPrices.map((item) => {
              const busy = busyKey !== null;
              return (
                <li
                  key={item.entry.id}
                  className="bg-surface border border-border rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-sm font-bold text-ink">{item.menuName}</h3>
                      <p className="text-xs text-ink-muted">{item.placeName}</p>
                      <p className="text-xs text-ink-muted">
                        Pelapor (khusus admin):{" "}
                        <span className="font-medium text-ink">{item.userEmail}</span> ·{" "}
                        {formatAdminDate(item.entry.createdAt)}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <span className="text-lg font-bold font-mono tabular-nums text-ink">
                        {formatRupiah(item.entry.price)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-accent-warm-bg text-accent-warm-ink px-2 py-0.5 text-xs font-semibold">
                        <AlertIcon size={13} />
                        <span>Flag Anomali</span>
                      </span>
                    </div>
                  </div>

                  {item.entry.flagReason ? (
                    <p className="rounded-md bg-accent-warm-bg text-accent-warm-ink px-3 py-2 text-xs font-medium">
                      Alasan sistem: {item.entry.flagReason}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onResolvePriceFlag(item.entry.id, "active")}
                      className="min-h-11 px-4 py-2 rounded-lg bg-brand-ink text-white text-xs font-semibold hover:bg-brand-ink-hover disabled:bg-surface-muted disabled:text-ink-muted disabled:border disabled:border-border transition-colors inline-flex items-center gap-1.5"
                    >
                      <CheckIcon size={15} />
                      <span>Setujui Harga</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onResolvePriceFlag(item.entry.id, "rejected")}
                      className="min-h-11 px-4 py-2 rounded-lg border border-status-ramai/40 bg-status-ramai-bg text-status-ramai text-xs font-semibold hover:bg-surface-muted disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border transition-colors"
                    >
                      Tolak &amp; Sembunyikan
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-label="Laporan Komunitas Terbuka" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-ink">
              Laporan Komunitas Terbuka
            </h2>
            <p className="text-xs text-ink-muted">
              Tindak lanjuti laporan pengguna terkait harga tidak sesuai, menu usang, ulasan bermasalah, atau tempat makan.
            </p>
          </div>
          <span className="rounded-md bg-surface border border-border px-2.5 py-1 text-xs font-mono tabular-nums font-semibold text-ink">
            {openReports.length} terbuka
          </span>
        </div>

        {openReports.length === 0 ? (
          <EmptyState
            title="Tidak ada laporan komunitas terbuka"
            description="Seluruh laporan pengguna telah ditindaklanjuti."
            icon={<AlertIcon size={22} />}
          />
        ) : (
          <ul className="space-y-3">
            {openReports.map((item) => {
              const { report } = item;
              const busy = busyKey !== null;
              const typeLabel = TARGET_TYPE_LABELS[report.targetType];
              const statusLabel =
                TARGET_STATUS_LABELS[item.targetStatus] ?? item.targetStatus;

              return (
                <li
                  key={report.id}
                  className="bg-surface border border-border rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-md bg-brand-soft text-status-sepi px-2 py-0.5 text-xs font-semibold">
                          {typeLabel}
                        </span>
                        <span className="inline-flex items-center rounded-md bg-surface-muted border border-border px-2 py-0.5 text-xs font-medium text-ink-muted">
                          Status: {statusLabel} ({item.targetStatus})
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-ink">{item.targetLabel}</h3>
                      <p className="text-xs text-ink-muted">
                        Pelapor (khusus admin):{" "}
                        <span className="font-medium text-ink">
                          {item.reporterEmail}
                        </span>{" "}
                        · {formatAdminDate(report.createdAt)}
                      </p>
                    </div>
                  </div>

                  <p className="rounded-md bg-surface-muted border border-border px-3 py-2 text-xs text-ink">
                    Alasan laporan: {report.reason}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border">
                    {report.targetType === "price_entry" ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void onResolvePriceFlag(report.targetId, "active")
                          }
                          className="min-h-11 px-4 py-2 rounded-lg bg-brand-ink text-white text-xs font-semibold hover:bg-brand-ink-hover disabled:bg-surface-muted disabled:text-ink-muted disabled:border disabled:border-border transition-colors"
                        >
                          Setujui Harga
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void onResolvePriceFlag(report.targetId, "rejected")
                          }
                          className="min-h-11 px-4 py-2 rounded-lg border border-status-ramai/40 bg-status-ramai-bg text-status-ramai text-xs font-semibold hover:bg-surface-muted disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border transition-colors"
                        >
                          Tolak &amp; Sembunyikan
                        </button>
                      </>
                    ) : null}

                    {report.targetType === "review" ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void onResolveReview(report.targetId, "active")
                          }
                          className="min-h-11 px-4 py-2 rounded-lg bg-brand-ink text-white text-xs font-semibold hover:bg-brand-ink-hover disabled:bg-surface-muted disabled:text-ink-muted disabled:border disabled:border-border transition-colors"
                        >
                          Pertahankan Ulasan
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void onResolveReview(report.targetId, "rejected")
                          }
                          className="min-h-11 px-4 py-2 rounded-lg border border-status-ramai/40 bg-status-ramai-bg text-status-ramai text-xs font-semibold hover:bg-surface-muted disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border transition-colors"
                        >
                          Sembunyikan Ulasan
                        </button>
                      </>
                    ) : null}

                    {report.targetType === "menu_item" ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void onHideMenuItem(report.targetId)}
                          className="min-h-11 px-4 py-2 rounded-lg border border-status-ramai/40 bg-status-ramai-bg text-status-ramai text-xs font-semibold hover:bg-surface-muted disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border transition-colors"
                        >
                          Sembunyikan Menu
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={onOpenCommunityTab}
                          className="min-h-11 px-4 py-2 rounded-lg border border-border-strong bg-surface text-ink text-xs font-semibold hover:bg-surface-muted transition-colors"
                        >
                          Gabung di Tab Menu
                        </button>
                      </>
                    ) : null}

                    {report.targetType === "place" &&
                    item.targetStatus === "pending" ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void onResolvePlace(report.targetId, "active")
                          }
                          className="min-h-11 px-4 py-2 rounded-lg bg-brand-ink text-white text-xs font-semibold hover:bg-brand-ink-hover disabled:bg-surface-muted disabled:text-ink-muted disabled:border disabled:border-border transition-colors"
                        >
                          Setujui Tempat
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void onResolvePlace(report.targetId, "rejected")
                          }
                          className="min-h-11 px-4 py-2 rounded-lg border border-status-ramai/40 bg-status-ramai-bg text-status-ramai text-xs font-semibold hover:bg-surface-muted disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border transition-colors"
                        >
                          Tolak Tempat
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onInspectPlaceInPlacesTab("")}
                          className="min-h-11 px-4 py-2 rounded-lg border border-border-strong bg-surface text-ink text-xs font-semibold hover:bg-surface-muted transition-colors"
                        >
                          Tinjau di Tab Tempat
                        </button>
                      </>
                    ) : null}

                    {report.targetType === "place" &&
                    item.targetStatus === "active" ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void onClosePlace(report.targetId)}
                          className="min-h-11 px-4 py-2 rounded-lg border border-status-ramai/40 bg-status-ramai-bg text-status-ramai text-xs font-semibold hover:bg-surface-muted disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border transition-colors"
                        >
                          Tutup Permanen
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onInspectPlaceInPlacesTab(item.targetLabel)}
                          className="min-h-11 px-4 py-2 rounded-lg border border-border-strong bg-surface text-ink text-xs font-semibold hover:bg-surface-muted transition-colors"
                        >
                          Sunting di Tab Tempat
                        </button>
                      </>
                    ) : null}

                    {report.targetType === "place" &&
                    item.targetStatus !== "pending" &&
                    item.targetStatus !== "active" ? (
                      <p className="text-xs text-ink-muted">
                        Target tempat makan sudah berstatus {statusLabel.toLowerCase()}.
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
