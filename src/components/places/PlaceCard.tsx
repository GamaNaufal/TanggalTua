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
      className="bg-surface border border-border rounded-3xl p-4 sm:p-6 flex flex-col justify-between gap-3.5 sm:gap-4 hover:border-pale-fern hover:-translate-y-0.5 transition-[transform,border-color] duration-200 ease-out transform-gpu min-w-0"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 sm:gap-3 min-w-0">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-medium text-ink-muted">
            <span>{place.category}</span>
            <span aria-hidden="true">·</span>
            <span>{place.zone}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums whitespace-nowrap">
              <MapPinIcon size={13} />
              <span>{formatDistance(place.distanceMeters)}</span>
            </span>
          </div>
          <h3 className="text-[17px] sm:text-[19px] font-bold text-ink leading-snug tracking-tight break-words">
            {place.name}
          </h3>
          <p className="text-xs text-ink-muted leading-relaxed break-words">
            {place.address} · {place.openingHours}
          </p>
        </div>

        <div className="shrink-0 flex flex-row flex-wrap items-center sm:flex-col sm:items-end gap-x-2.5 gap-y-1">
          {vfm.status === "scored" ? (
            <>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap ${
                  vfm.isHigh
                    ? "bg-brand text-forest-depths"
                    : "bg-brand-soft text-status-sepi"
                }`}
              >
                <span>Worth It</span>
                <span className="font-mono tabular-nums">
                  {vfm.score}/100
                </span>
              </span>
              {place.avgPortion !== null ? (
                <span className="text-[11px] font-mono tabular-nums text-ink-muted whitespace-nowrap">
                  Porsi {place.avgPortion.toFixed(1)}/5 ({place.reviewCount} ulasan)
                </span>
              ) : null}
            </>
          ) : (
            <span
              className={`inline-flex items-center rounded-full bg-surface-muted border border-border px-3 py-1 text-xs font-medium text-ink-muted whitespace-nowrap ${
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

      <div className="flex flex-wrap items-end justify-between gap-2.5 pt-3.5 border-t border-border min-w-0">
        <div className="min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold leading-snug max-w-full ${crowd.badgeClass}`}
          >
            <CrowdIcon size={14} className="shrink-0" />
            <span>{crowd.label}</span>
          </span>
        </div>

        <div className="text-left sm:text-right shrink-0">
          {displayPrice !== null ? (
            <p className="text-sm text-ink leading-tight whitespace-nowrap">
              <span className="text-xs font-medium text-ink-muted mr-1.5">
                Mulai
              </span>
              <span className="text-lg sm:text-xl font-bold font-mono tabular-nums text-forest-depths">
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
            <p className="text-[11px] font-mono tabular-nums text-ink-muted mt-0.5 whitespace-nowrap">
              Median {formatRupiah(place.representativePrice)}
            </p>
          ) : null}
        </div>
      </div>

      <Link
        href={`/tempat/${place.id}`}
        className="inline-flex items-center justify-center min-h-11 w-full px-5 py-2.5 rounded-full border border-border-strong bg-surface text-forest-depths text-sm font-bold hover:bg-forest-depths hover:border-forest-depths hover:text-electric-sprout transition-colors"
      >
        Lihat Detail
      </Link>
    </article>
  );
}
