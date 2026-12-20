"use client";

import { formatRupiah } from "@/components/places/placePresentation";
import { ChartBarIcon } from "@/components/ui/Icons";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/StateFeedback";
import type { AreaPriceStat, TembalangZone } from "@/lib/domain/types";

export interface AreaPriceChartProps {
  stats: AreaPriceStat[];
  loading: boolean;
  error: string | null;
  selectedZone?: TembalangZone | null;
  onRetry?: () => void;
  onResetFilters?: () => void;
}

export function AreaPriceChart({
  stats,
  loading,
  error,
  selectedZone = null,
  onRetry,
  onResetFilters,
}: AreaPriceChartProps) {
  const validStats = stats.filter(
    (item): item is AreaPriceStat & { avgPrice: number; minPrice: number; maxPrice: number } =>
      item.avgPrice !== null && item.minPrice !== null && item.maxPrice !== null
  );

  const sortedStats = [...stats].sort((a, b) => {
    if (a.avgPrice === null && b.avgPrice === null) {
      return a.zone.localeCompare(b.zone);
    }
    if (a.avgPrice === null) {
      return 1;
    }
    if (b.avgPrice === null) {
      return -1;
    }
    return a.avgPrice - b.avgPrice || a.zone.localeCompare(b.zone);
  });

  const cheapestZone =
    sortedStats.find((item) => item.avgPrice !== null) ?? null;
  const maxAvgPrice =
    validStats.length > 0
      ? Math.max(...validStats.map((item) => item.avgPrice), 1)
      : 1;

  return (
    <section
      aria-labelledby="area-price-heading"
      className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <h2
            id="area-price-heading"
            className="text-[clamp(1.125rem,1.05rem+0.35vw,1.375rem)] font-bold text-ink flex items-center gap-2"
          >
            <ChartBarIcon size={20} className="text-brand-ink" />
            <span>Rata-Rata Harga Menu Utama per Kawasan</span>
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
            Kawasan mana di sekitar Undip Tembalang yang menawarkan menu utama
            paling terjangkau?
          </p>
        </div>

        {loading && stats.length > 0 ? (
          <span
            role="status"
            aria-live="polite"
            className="text-xs font-medium text-ink-muted"
          >
            Memperbarui...
          </span>
        ) : null}
      </div>

      {loading && stats.length === 0 ? (
        <LoadingState
          minHeightClass="min-h-44"
          message="Memuat statistik harga per kawasan..."
          description="Menghitung rata-rata, harga terendah, dan tertinggi menu utama di tiap kawasan Tembalang."
        />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : validStats.length === 0 ? (
        <EmptyState
          title="Belum ada data harga kawasan untuk filter ini"
          description="Belum ada sampel harga menu utama aktif pada kawasan dan rentang waktu yang dipilih. Perluas rentang waktu atau pilih semua kawasan."
          actionLabel={onResetFilters ? "Reset Filter Dashboard" : undefined}
          onAction={onResetFilters}
          icon={<ChartBarIcon size={22} />}
        />
      ) : (
        <div className="space-y-4">
          {cheapestZone && cheapestZone.avgPrice !== null ? (
            <div className="rounded-lg border border-border bg-surface-muted px-3.5 py-2.5 text-xs sm:text-sm text-ink">
              <span>
                {selectedZone
                  ? `Ringkasan kawasan ${cheapestZone.zone}: `
                  : "Kawasan termurah saat ini: "}
              </span>
              <strong className="font-semibold text-ink">
                {cheapestZone.zone}
              </strong>{" "}
              <span>dengan rata-rata </span>
              <span className="font-mono tabular-nums font-bold text-brand-ink">
                {formatRupiah(cheapestZone.avgPrice)}
              </span>{" "}
              <span className="text-ink-muted">
                (
                <span className="font-mono tabular-nums">
                  {cheapestZone.placeCount}
                </span>{" "}
                warung,{" "}
                <span className="font-mono tabular-nums">
                  {cheapestZone.sampleCount}
                </span>{" "}
                menu tercatat).
              </span>
            </div>
          ) : null}

          <ul
            aria-label="Grafik batang rata-rata harga per kawasan"
            className="space-y-3"
          >
            {sortedStats.map((stat) => {
              const hasSample =
                stat.avgPrice !== null &&
                stat.minPrice !== null &&
                stat.maxPrice !== null;
              const isCheapest =
                hasSample &&
                validStats.length > 1 &&
                cheapestZone?.zone === stat.zone;
              const widthPercent = hasSample
                ? Math.max(8, Math.round((stat.avgPrice! / maxAvgPrice) * 100))
                : 0;

              return (
                <li
                  key={stat.zone}
                  className="rounded-lg border border-border bg-surface p-3 sm:p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="text-sm font-semibold text-ink">
                        {stat.zone}
                      </span>
                      {isCheapest ? (
                        <span className="inline-flex items-center rounded-md bg-status-sepi-bg px-2 py-0.5 text-[11px] font-semibold text-status-sepi">
                          Termurah
                        </span>
                      ) : null}
                    </div>

                    {hasSample ? (
                      <span className="text-sm sm:text-base font-bold font-mono tabular-nums text-ink">
                        {formatRupiah(stat.avgPrice!)}
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-ink-muted">
                        Belum ada sampel
                      </span>
                    )}
                  </div>

                  <div
                    aria-hidden="true"
                    className="h-3 w-full rounded-sm border border-border bg-surface-muted overflow-hidden"
                  >
                    {hasSample ? (
                      <div
                        className={`h-full rounded-xs transition-all duration-150 ${
                          isCheapest || validStats.length === 1
                            ? "bg-brand-ink"
                            : "bg-ink-muted"
                        }`}
                        style={{ width: `${widthPercent}%` }}
                      />
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-ink-muted">
                    {hasSample ? (
                      <span className="font-mono tabular-nums">
                        Min {formatRupiah(stat.minPrice!)} · Maks{" "}
                        {formatRupiah(stat.maxPrice!)}
                      </span>
                    ) : (
                      <span>Tidak ada entri harga pada rentang waktu ini</span>
                    )}
                    <span className="font-mono tabular-nums">
                      {stat.placeCount} warung · {stat.sampleCount} menu
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
