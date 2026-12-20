"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import Link from "next/link";
import { useEffect, useRef } from "react";
import {
  formatRupiah,
  getCrowdPresentation,
  getDisplayPrice,
  getPriceTierMeta,
  getVfmBadgePresentation,
  PRICE_TIER_LEGEND,
} from "@/components/places/placePresentation";
import { CloseIcon, CrowdIcon, MapPinIcon } from "@/components/ui/Icons";
import { UNDIP_GATE_COORDS } from "@/lib/domain/constants";
import { formatDistance } from "@/lib/domain/geo";
import type { Coordinates, PublicPlaceSummary } from "@/lib/domain/types";

export interface InteractiveMapClientProps {
  places: PublicPlaceSummary[];
  selectedPlaceId: string | null;
  onSelectPlace: (placeId: string | null) => void;
  userCoords?: Coordinates | null;
  referenceTimeMs?: number | null;
}

export function InteractiveMapClient({
  places,
  selectedPlaceId,
  onSelectPlace,
  userCoords = null,
  referenceTimeMs = null,
}: InteractiveMapClientProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const onSelectPlaceRef = useRef(onSelectPlace);

  useEffect(() => {
    onSelectPlaceRef.current = onSelectPlace;
  }, [onSelectPlace]);

  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) {
      return;
    }

    const map = L.map(container, {
      center: [UNDIP_GATE_COORDS.lat, UNDIP_GATE_COORDS.lng],
      zoom: 15,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const markersLayer = L.layerGroup().addTo(map);
    map.on("click", () => {
      onSelectPlaceRef.current(null);
    });

    mapRef.current = map;
    markersLayerRef.current = markersLayer;

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const layerGroup = markersLayerRef.current;
    if (!layerGroup) {
      return;
    }

    layerGroup.clearLayers();

    for (const place of places) {
      const displayPrice = getDisplayPrice(place);
      const tier = getPriceTierMeta(displayPrice);
      const isSelected = place.id === selectedPlaceId;

      const marker = L.circleMarker([place.lat, place.lng], {
        radius: isSelected ? 11 : 8,
        fillColor: tier.color,
        color: isSelected ? "#122314" : "#FFFFFF",
        weight: isSelected ? 3 : 2,
        opacity: 1,
        fillOpacity: 0.92,
      });

      const priceText =
        displayPrice !== null ? formatRupiah(displayPrice) : "Harga belum tercatat";
      const tooltipEl = document.createElement("span");
      tooltipEl.textContent = `${place.name} - ${priceText}`;
      marker.bindTooltip(tooltipEl, { direction: "top" });
      marker.on("click", (event) => {
        L.DomEvent?.stopPropagation?.(event);
        onSelectPlaceRef.current(place.id);
      });
      marker.addTo(layerGroup);
    }
  }, [places, selectedPlaceId]);

  useEffect(() => {
    if (userCoords && mapRef.current) {
      mapRef.current.panTo([userCoords.lat, userCoords.lng]);
    }
  }, [userCoords]);

  useEffect(() => {
    if (!selectedPlaceId) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onSelectPlaceRef.current(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedPlaceId]);

  const selectedPlace =
    places.find((place) => place.id === selectedPlaceId) ?? null;
  const selectedPrice = selectedPlace ? getDisplayPrice(selectedPlace) : null;
  const selectedCrowd = selectedPlace
    ? getCrowdPresentation(selectedPlace.currentCrowd, referenceTimeMs)
    : null;
  const selectedVfm = selectedPlace
    ? getVfmBadgePresentation(selectedPlace.vfmScore, selectedPlace.reviewCount)
    : null;

  return (
    <div className="relative flex flex-col sm:block h-full w-full">
      <aside
        aria-label="Legenda warna harga peta"
        className="order-1 z-10 w-full sm:w-auto sm:absolute sm:top-3 sm:right-3 sm:max-w-[calc(100%-4.5rem)] border-b sm:border border-border sm:rounded-2xl bg-surface px-3.5 py-2.5 sm:shadow-sheet"
      >
        <p className="text-[11px] font-bold text-ink mb-1">Legenda Harga</p>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1">
          {PRICE_TIER_LEGEND.map((item) => (
            <li
              key={item.tier}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink"
            >
              <span
                aria-hidden="true"
                className="inline-block w-2.5 h-2.5 rounded-full shrink-0 border border-white"
                style={{ backgroundColor: item.color }}
              />
              <span>{item.label}</span>
            </li>
          ))}
        </ul>
      </aside>

      <div
        ref={mapContainerRef}
        data-testid="leaflet-map-canvas"
        aria-label="Kanvas peta interaktif OpenStreetMap Tembalang"
        className="order-2 relative z-0 isolate h-[360px] sm:h-full w-full shrink-0"
      />

      {selectedPlace && selectedCrowd ? (
        <section
          role="region"
          aria-label={`Pratinjau ${selectedPlace.name}`}
          className="order-3 z-10 w-full sm:w-96 sm:absolute sm:bottom-3 sm:right-3 border-t sm:border border-border sm:rounded-2xl bg-surface p-3.5 sm:p-4 sm:shadow-sheet space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-medium text-ink-muted">
                {selectedPlace.category} · {selectedPlace.zone}
              </p>
              <h2 className="text-base font-bold text-ink leading-snug">
                {selectedPlace.name}
              </h2>
              <p className="inline-flex items-center gap-1 text-xs text-ink-muted">
                <MapPinIcon size={14} />
                <span className="font-mono tabular-nums">
                  {formatDistance(selectedPlace.distanceMeters)}
                </span>
              </p>
            </div>

            <button
              type="button"
              aria-label="Tutup pratinjau lokasi"
              onClick={() => onSelectPlace(null)}
              className="inline-flex items-center justify-center min-h-11 min-w-11 -mr-1 -mt-1 rounded-lg border border-border-strong bg-surface text-ink hover:bg-surface-muted transition-colors shrink-0"
            >
              <CloseIcon size={17} />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
            <div>
              {selectedPrice !== null ? (
                <p className="text-sm text-ink">
                  <span className="text-xs text-ink-muted mr-1">Mulai</span>
                  <span className="font-mono tabular-nums font-bold text-base">
                    {formatRupiah(selectedPrice)}
                  </span>
                </p>
              ) : (
                <p className="text-xs text-ink-muted">Harga belum tercatat</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {selectedVfm?.status === "scored" ? (
                <span
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-bold ${
                    selectedVfm.isHigh
                      ? "bg-brand text-forest-depths"
                      : "bg-brand-soft text-status-sepi"
                  }`}
                >
                  <span>Worth It</span>
                  <span className="font-mono tabular-nums font-bold">
                    {selectedVfm.score}/100
                  </span>
                </span>
              ) : selectedVfm ? (
                <span
                  className={`inline-flex items-center rounded-md bg-surface-muted border border-border px-2 py-0.5 text-xs font-medium text-ink-muted ${
                    selectedVfm.status === "insufficient-reviews"
                      ? "font-mono tabular-nums"
                      : ""
                  }`}
                >
                  {selectedVfm.label}
                </span>
              ) : null}

              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${selectedCrowd.badgeClass}`}
              >
                <CrowdIcon size={13} />
                <span>{selectedCrowd.label}</span>
              </span>
            </div>
          </div>

          <div className="flex flex-col min-[380px]:flex-row flex-wrap items-stretch min-[380px]:items-center gap-2">
            <Link
              href={`/tempat/${selectedPlace.id}`}
              className="flex-1 inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-xl bg-brand text-forest-depths text-sm font-bold hover:bg-brand-hover transition-colors"
            >
              Lihat Detail
            </Link>

            <a
              href={`https://www.google.com/maps/search/?api=1&query=${selectedPlace.lat},${selectedPlace.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 min-h-11 px-3.5 py-2 rounded-xl border border-border-strong bg-surface text-ink text-sm font-medium hover:bg-surface-muted transition-colors"
            >
              <MapPinIcon size={15} />
              <span>Buka di Google Maps</span>
            </a>
          </div>
        </section>
      ) : null}
    </div>
  );
}

export default InteractiveMapClient;
