"use client";

import Link from "next/link";
import { formatRupiah } from "@/components/places/placePresentation";
import { AlertIcon, PriceTagIcon } from "@/components/ui/Icons";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/StateFeedback";
import type { PriceTrendsResult } from "@/lib/repositories/interfaces";

export interface PriceTrendChartProps {
  trends: PriceTrendsResult | null;
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
  onResetFilters?: () => void;
}

const SVG_WIDTH = 640;
const SVG_HEIGHT = 240;
const PAD_TOP = 24;
const PAD_RIGHT = 24;
const PAD_BOTTOM = 38;
const PAD_LEFT = 76;
const PLOT_WIDTH = SVG_WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_HEIGHT = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM;

function formatCompactRupiahAxis(value: number): string {
  if (value >= 1000) {
    const thousands = value / 1000;
    const text = Number.isInteger(thousands)
      ? String(thousands)
      : thousands.toFixed(1).replace(/\.0$/, "");
    return `Rp ${text}rb`;
  }
  return formatRupiah(value);
}

function getVisibleTickIndices(count: number): Set<number> {
  if (count <= 6) {
    return new Set(Array.from({ length: count }, (_, idx) => idx));
  }
  const indices = new Set<number>([0, count - 1]);
  const step = Math.ceil((count - 1) / 4);
  for (let i = step; i < count - 1; i += step) {
    indices.add(i);
  }
  return indices;
}

export function PriceTrendChart({
  trends,
  loading,
  error,
  onRetry,
  onResetFilters,
}: PriceTrendChartProps) {
  const points = trends?.points ?? [];
  const topRisers = trends?.topRisers ?? [];
  const isEmpty = points.length === 0 && topRisers.length === 0;

  let minY = 0;
  let maxY = 15000;
  if (points.length > 0) {
    const rawMin = Math.min(...points.map((pt) => pt.avgPrice));
    const rawMax = Math.max(...points.map((pt) => pt.avgPrice));
    if (rawMin === rawMax) {
      minY = Math.max(0, rawMin - 2000);
      maxY = rawMax + 2000;
    } else {
      const span = rawMax - rawMin;
      minY = Math.max(0, Math.floor((rawMin - span * 0.15) / 500) * 500);
      maxY = Math.ceil((rawMax + span * 0.15) / 500) * 500;
    }
  }
  const midY = Math.round((minY + maxY) / 2);
  const ySpan = Math.max(1, maxY - minY);

  const plottedPoints = points.map((pt, index) => {
    const x =
      points.length === 1
        ? PAD_LEFT + PLOT_WIDTH / 2
        : PAD_LEFT + (index / (points.length - 1)) * PLOT_WIDTH;
    const y = PAD_TOP + PLOT_HEIGHT - ((pt.avgPrice - minY) / ySpan) * PLOT_HEIGHT;
    return { ...pt, x, y };
  });

  const polylinePoints = plottedPoints
    .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(" ");

  const visibleTickIndices = getVisibleTickIndices(plottedPoints.length);

  const firstPoint = points.length >= 2 ? points[0] : null;
  const lastPoint = points.length >= 2 ? points[points.length - 1] : null;
  const deltaAmount =
    firstPoint && lastPoint ? lastPoint.avgPrice - firstPoint.avgPrice : null;
  const deltaPercent =
    firstPoint && lastPoint && firstPoint.avgPrice > 0
      ? Math.round(((lastPoint.avgPrice - firstPoint.avgPrice) / firstPoint.avgPrice) * 1000) / 10
      : null;

  return (
    <section
      aria-labelledby="price-trend-heading"
      className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <h2
            id="price-trend-heading"
            className="text-[clamp(1.125rem,1.05rem+0.35vw,1.375rem)] font-bold text-ink flex items-center gap-2"
          >
            <PriceTagIcon size={20} className="text-brand-ink" />
            <span>Tren Kenaikan Harga Menu Utama</span>
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
            Bagaimana pergerakan harga menu utama dari waktu ke waktu, dan menu
            mana yang mengalami kenaikan tertinggi?
          </p>
        </div>

        {loading && trends !== null ? (
          <span
            role="status"
            aria-live="polite"
            className="text-xs font-medium text-ink-muted"
          >
            Memperbarui...
          </span>
        ) : null}
      </div>

      {loading && trends === null ? (
        <LoadingState
          minHeightClass="min-h-48"
          message="Memuat tren kenaikan harga..."
          description="Mengolah riwayat harga mingguan dan daftar kenaikan harga tertinggi."
        />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : isEmpty ? (
        <EmptyState
          title="Belum ada riwayat tren harga pada periode ini"
          description="Belum ada entri harga yang cukup untuk menampilkan tren di rentang waktu dan kawasan ini. Coba pilih 90 Hari atau Semua."
          actionLabel={onResetFilters ? "Reset Filter Dashboard" : undefined}
          onAction={onResetFilters}
          icon={<PriceTagIcon size={22} />}
        />
      ) : (
        <div className="space-y-4">
          {firstPoint && lastPoint && deltaAmount !== null && deltaPercent !== null ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted px-3.5 py-2.5 text-xs sm:text-sm">
              <p className="text-ink">
                Periode{" "}
                <span className="font-semibold">{firstPoint.label}</span>{" "}
                (<span className="font-mono tabular-nums">{formatRupiah(firstPoint.avgPrice)}</span>) ke{" "}
                <span className="font-semibold">{lastPoint.label}</span>{" "}
                (<span className="font-mono tabular-nums font-bold">{formatRupiah(lastPoint.avgPrice)}</span>)
              </p>

              <span
                className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-mono tabular-nums font-semibold ${
                  deltaAmount > 0
                    ? "bg-accent-warm-bg text-accent-warm-ink"
                    : deltaAmount < 0
                      ? "bg-status-sepi-bg text-status-sepi"
                      : "bg-surface border border-border text-ink-muted"
                }`}
              >
                {deltaAmount > 0
                  ? `+${formatRupiah(deltaAmount)} (+${deltaPercent.toFixed(1)}%)`
                  : deltaAmount < 0
                    ? `-${formatRupiah(Math.abs(deltaAmount))} (${deltaPercent.toFixed(1)}%)`
                    : "Stabil (0%)"}
              </span>
            </div>
          ) : null}

          {plottedPoints.length > 0 ? (
            <div className="rounded-lg border border-border bg-surface-muted p-3 sm:p-4">
              <svg
                viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
                width={SVG_WIDTH}
                height={SVG_HEIGHT}
                role="img"
                aria-labelledby="price-trend-svg-title price-trend-svg-desc"
                className="w-full h-auto"
              >
                <title id="price-trend-svg-title">
                  Grafik garis pergerakan harga menu utama
                </title>
                <desc id="price-trend-svg-desc">
                  {plottedPoints.length === 1
                    ? `Satu periode (${plottedPoints[0].label}) dengan nilai ${formatRupiah(plottedPoints[0].avgPrice)}.`
                    : `Pergerakan harga dari ${plottedPoints[0].label} (${formatRupiah(plottedPoints[0].avgPrice)}) hingga ${plottedPoints[plottedPoints.length - 1].label} (${formatRupiah(plottedPoints[plottedPoints.length - 1].avgPrice)}).`}
                </desc>

                {[minY, midY, maxY].map((tickVal) => {
                  const y =
                    PAD_TOP +
                    PLOT_HEIGHT -
                    ((tickVal - minY) / ySpan) * PLOT_HEIGHT;
                  return (
                    <g key={tickVal}>
                      <line
                        x1={PAD_LEFT}
                        x2={SVG_WIDTH - PAD_RIGHT}
                        y1={y}
                        y2={y}
                        stroke="#D9DECA"
                        strokeWidth={1}
                      />
                      <text
                        x={PAD_LEFT - 10}
                        y={y + 4}
                        textAnchor="end"
                        fill="#525849"
                        fontSize="11"
                        fontFamily="var(--font-mono)"
                      >
                        {formatCompactRupiahAxis(tickVal)}
                      </text>
                    </g>
                  );
                })}

                {plottedPoints.length >= 2 ? (
                  <polyline
                    fill="none"
                    stroke="#1E7E00"
                    strokeWidth={3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={polylinePoints}
                  />
                ) : null}

                {plottedPoints.map((pt, index) => (
                  <g key={pt.period}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={5}
                      fill="#1E7E00"
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    >
                      <title>
                        {pt.label}: {formatRupiah(pt.avgPrice)} ({pt.sampleCount}{" "}
                        entri)
                      </title>
                    </circle>
                    {visibleTickIndices.has(index) ? (
                      <text
                        x={pt.x}
                        y={SVG_HEIGHT - 12}
                        textAnchor="middle"
                        fill="#525849"
                        fontSize="11"
                      >
                        {pt.label}
                      </text>
                    ) : null}
                  </g>
                ))}
              </svg>
            </div>
          ) : null}

          {points.length > 0 ? (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-ink-muted">
                Ringkasan nilai mingguan per periode
              </h3>
              <ul
                aria-label="Ringkasan nilai mingguan per periode"
                className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2"
              >
                {points.map((pt) => (
                  <li
                    key={pt.period}
                    className="rounded-lg border border-border bg-surface-muted px-3 py-2 space-y-0.5"
                  >
                    <p className="text-xs font-medium text-ink-muted">
                      {pt.label}
                    </p>
                    <p className="text-sm font-bold font-mono tabular-nums text-ink">
                      {formatRupiah(pt.avgPrice)}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-ink-muted">
                      {pt.sampleCount} entri harga
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="space-y-2.5 pt-1">
            <h3 className="text-sm font-bold text-ink flex items-center gap-1.5">
              <AlertIcon size={16} className="text-accent-warm-ink" />
              <span>Menu dengan Kenaikan Harga Tertinggi</span>
            </h3>

            {topRisers.length === 0 ? (
              <p className="rounded-lg border border-border bg-surface-muted px-3.5 py-2.5 text-xs text-ink-muted">
                Belum ada menu dengan kenaikan harga dalam periode dan kawasan
                yang dipilih.
              </p>
            ) : (
              <ul
                aria-label="Daftar menu dengan kenaikan harga tertinggi"
                className="divide-y divide-border rounded-lg border border-border bg-surface"
              >
                {topRisers.map((riser) => (
                  <li
                    key={riser.menuItemId}
                    className="p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm font-semibold text-ink">
                        {riser.menuName}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
                        <Link
                          href={`/tempat/${riser.placeId}`}
                          className="inline-flex items-center min-h-11 -my-2.5 font-semibold text-brand-ink hover:text-brand-ink-hover hover:underline underline-offset-2"
                        >
                          {riser.placeName}
                        </Link>
                        <span>{riser.zone}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                      <span className="text-xs font-mono tabular-nums text-ink-muted">
                        {formatRupiah(riser.previousPrice)} ke{" "}
                        <strong className="font-bold text-ink">
                          {formatRupiah(riser.latestPrice)}
                        </strong>
                      </span>
                      <span className="inline-flex items-center rounded-md bg-accent-warm-bg px-2.5 py-1 text-xs font-mono tabular-nums font-semibold text-accent-warm-ink">
                        +{formatRupiah(riser.changeAmount)} (+
                        {riser.changePercent.toFixed(1)}%)
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
