"use client";

import { useEffect, useRef, useState } from "react";
import { formatRupiah } from "@/components/places/placePresentation";
import { CloseIcon, PriceTagIcon } from "@/components/ui/Icons";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/StateFeedback";
import { MENU_CATEGORY_LABELS } from "@/lib/domain/constants";
import type { PublicMenuItem, PublicPricePoint } from "@/lib/domain/types";
import { repositories } from "@/lib/repositories";

export interface PriceHistoryDrawerProps {
  open: boolean;
  menuItem: PublicMenuItem | null;
  onClose: () => void;
}

function formatHistoryDate(iso: string): string {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) {
    return "-";
  }
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

function PriceHistoryDialogContent({
  menuItem,
  onClose,
}: {
  menuItem: PublicMenuItem;
  onClose: () => void;
}) {
  const [points, setPoints] = useState<PublicPricePoint[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    let active = true;

    async function loadHistory() {
      setLoading(true);
      setError(null);
      try {
        const result = await repositories.price.getPriceHistory(menuItem.id);
        if (active) {
          setPoints(result);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Gagal memuat riwayat harga menu ini."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadHistory();

    return () => {
      active = false;
    };
  }, [menuItem.id, reloadTick]);

  return (
    <ModalDialog
      ariaLabelledBy="price-history-title"
      initialFocusRef={closeButtonRef}
      onClose={onClose}
    >
      <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-border">
        <div className="space-y-1 min-w-0">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-status-sepi">
            <PriceTagIcon size={14} />
            <span>Catatan Perubahan Harga</span>
          </p>
          <h2 id="price-history-title" className="text-base sm:text-lg font-bold text-ink">
            Riwayat Harga: {menuItem.name}
          </h2>
          <p className="text-xs text-ink-muted">
            {MENU_CATEGORY_LABELS[menuItem.category]} ·{" "}
            <span className="font-mono tabular-nums font-semibold text-ink">
              {points?.length ?? menuItem.history.length}
            </span>{" "}
            catatan harga aktif
          </p>
        </div>

        <button
          ref={closeButtonRef}
          type="button"
          aria-label="Tutup dialog riwayat"
          onClick={onClose}
          className="inline-flex items-center justify-center min-h-11 min-w-11 -mr-1 -mt-1 rounded-lg border border-border-strong bg-surface text-ink hover:bg-surface-muted transition-colors shrink-0"
        >
          <CloseIcon size={18} />
        </button>
      </div>

      <div className="p-4 sm:p-5 overflow-y-auto space-y-3 flex-1">
        {loading ? (
          <LoadingState
            minHeightClass="min-h-36"
            message="Memuat riwayat harga menu..."
            description="Mengambil catatan harga aktif dari komunitas."
          />
        ) : error ? (
          <ErrorState
            message={error}
            onRetry={() => setReloadTick((n) => n + 1)}
          />
        ) : !points || points.length === 0 ? (
          <EmptyState
            title="Belum ada riwayat harga"
            description="Belum ada catatan harga aktif yang tersimpan untuk menu ini."
          />
        ) : (
          <ul className="space-y-2.5">
            {points.map((point, index) => {
              const previousPoint = points[index + 1];
              const diff = previousPoint ? point.price - previousPoint.price : null;

              return (
                <li
                  key={point.id}
                  className="rounded-lg border border-border bg-surface-muted px-3.5 py-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold font-mono tabular-nums text-ink">
                        {formatRupiah(point.price)}
                      </span>
                      {index === 0 ? (
                        <span className="rounded-md bg-brand-soft px-2 py-0.5 text-[11px] font-semibold text-status-sepi">
                          Terbaru
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-ink-muted">
                      Dicatat {formatHistoryDate(point.createdAt)}
                    </p>
                  </div>

                  {diff !== null ? (
                    <span
                      className={`rounded-md px-2.5 py-1 text-xs font-mono tabular-nums font-semibold ${
                        diff > 0
                          ? "bg-accent-warm-bg text-accent-warm-ink"
                          : diff < 0
                            ? "bg-status-sepi-bg text-status-sepi"
                            : "bg-surface border border-border text-ink-muted"
                      }`}
                    >
                      {diff > 0
                        ? `+${formatRupiah(diff)}`
                        : diff < 0
                          ? `-${formatRupiah(Math.abs(diff))}`
                          : "Harga sama"}
                    </span>
                  ) : (
                    <span className="text-xs text-ink-muted">Catatan awal</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="p-4 sm:px-5 border-t border-border bg-surface flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 px-4 py-2 rounded-lg border border-border-strong bg-surface text-sm font-semibold text-ink hover:bg-surface-muted transition-colors"
        >
          Tutup
        </button>
      </div>
    </ModalDialog>
  );
}

export function PriceHistoryDrawer({
  open,
  menuItem,
  onClose,
}: PriceHistoryDrawerProps) {
  if (!open || !menuItem) {
    return null;
  }

  return <PriceHistoryDialogContent menuItem={menuItem} onClose={onClose} />;
}
