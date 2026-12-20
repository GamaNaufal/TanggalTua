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
      className="bg-surface border border-border rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4 hover:border-pale-fern hover:shadow-card-hover hover:-translate-y-0.5 transition-[transform,box-shadow,border-color] duration-200 ease-out"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-ink-muted">
            <span>{place.category}</span>
            <span aria-hidden="true">·</span>
            <span>{place.zone}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <MapPinIcon size={13} />
              <span>{formatDistance(place.distanceMeters)}</span>
            </span>
          </div>
          <h3 className="text-[19px] font-bold text-ink leading-snug tracking-tight">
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
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                  vfm.isHigh
                    ? "bg-brand text-forest-depths"
                    : "bg-brand-soft text-status-sepi"
                }`}
              >
                <span>VfM</span>
                <span className="font-mono tabular-nums">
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
              className={`inline-flex items-center rounded-full bg-surface-muted border border-border px-3 py-1 text-xs font-medium text-ink-muted ${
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

      <div className="flex flex-wrap items-end justify-between gap-3 pt-4 border-t border-border">
        <div className="min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${crowd.badgeClass}`}
          >
            <CrowdIcon size={14} />
            <span>{crowd.label}</span>
          </span>
        </div>

        <div className="text-right shrink-0">
          {displayPrice !== null ? (
            <p className="text-sm text-ink leading-tight">
              <span className="text-xs font-medium text-ink-muted mr-1.5">
                Mulai
              </span>
              <span className="text-xl font-bold font-mono tabular-nums text-forest-depths">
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
            <p className="text-[11px] font-mono tabular-nums text-ink-muted mt-0.5">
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
