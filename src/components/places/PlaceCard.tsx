import Link from "next/link";
import { CrowdIcon, MapPinIcon } from "@/components/ui/Icons";
import { formatDistance } from "@/lib/domain/geo";
import type { PublicPlaceSummary } from "@/lib/domain/types";
import {
  formatRupiah,
  getCrowdPresentation,
  getDisplayPrice,
  getVfmBadgePresentation,
} from "./placePresentation";

export interface PlaceCardProps {
  place: PublicPlaceSummary;
  referenceTimeMs?: number | null;
}

export function PlaceCard({ place, referenceTimeMs }: PlaceCardProps) {
  const displayPrice = getDisplayPrice(place);
  const crowd = getCrowdPresentation(place.currentCrowd, referenceTimeMs);
  const vfm = getVfmBadgePresentation(place.vfmScore, place.reviewCount);

  return (
    <article
      data-testid="place-card"
      className="bg-surface border border-border rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:shadow-card-hover transition-shadow"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs font-medium text-ink-muted">
            {place.category} · {place.zone}
          </p>
          <h3 className="text-base font-semibold text-ink leading-snug">
            {place.name}
          </h3>
          <p className="text-xs text-ink-muted leading-relaxed">
            {place.address} · {place.openingHours}
          </p>
        </div>

        <div className="shrink-0 flex flex-col items-end gap-1">
          {vfm.status === "scored" ? (
            <>
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                  vfm.isHigh
                    ? "bg-brand-ink text-white"
                    : "bg-brand-soft text-status-sepi"
                }`}
              >
                <span>VfM</span>
                <span className="font-mono tabular-nums font-bold">
                  {vfm.score}/100
                </span>
              </span>
              {place.avgPortion !== null ? (
                <span className="text-[11px] font-mono tabular-nums text-ink-muted">
                  Porsi {place.avgPortion.toFixed(1)}/5 ({place.reviewCount} ulasan)
                </span>
              ) : null}
            </>
          ) : (
            <span
              className={`inline-flex items-center rounded-md bg-surface-muted border border-border px-2.5 py-1 text-xs font-medium text-ink-muted ${
                vfm.status === "insufficient-reviews"
                  ? "font-mono tabular-nums"
                  : ""
              }`}
            >
              {vfm.label}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted">
          <MapPinIcon size={15} />
          <span className="font-mono tabular-nums">
            {formatDistance(place.distanceMeters)}
          </span>
        </span>

        <div className="text-right">
          {displayPrice !== null ? (
            <p className="text-sm text-ink">
              <span className="text-xs text-ink-muted mr-1.5">Mulai</span>
              <span className="text-base font-bold font-mono tabular-nums text-ink">
                {formatRupiah(displayPrice)}
              </span>
            </p>
          ) : (
            <p className="text-xs font-medium text-ink-muted">
              Harga belum tercatat
            </p>
          )}
          {place.representativePrice !== null &&
          place.cheapestMainPrice !== null &&
          place.representativePrice !== place.cheapestMainPrice ? (
            <p className="text-[11px] font-mono tabular-nums text-ink-muted">
              Median {formatRupiah(place.representativePrice)}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <span
          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${crowd.badgeClass}`}
        >
          <CrowdIcon size={14} />
          <span>{crowd.label}</span>
        </span>

        <Link
          href={`/tempat/${place.id}`}
          className="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-lg border border-border-strong bg-surface text-ink text-sm font-semibold hover:bg-brand-soft hover:border-brand-ink hover:text-status-sepi transition-colors shrink-0"
        >
          Lihat Detail
        </Link>
      </div>
    </article>
  );
}
