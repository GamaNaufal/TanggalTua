"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { UNDIP_GATE_COORDS, VFM_CONFIG } from "@/lib/domain/constants";
import type {
  Coordinates,
  CrowdLabel,
  CrowdSummary,
  PublicPlaceSummary,
} from "@/lib/domain/types";

export function formatRupiah(value: number): string {
  return `Rp ${Math.round(value).toLocaleString("id-ID")}`;
}

export function getDisplayPrice(
  place: Pick<PublicPlaceSummary, "cheapestMainPrice" | "representativePrice">
): number | null {
  return place.cheapestMainPrice ?? place.representativePrice;
}

export type VfmBadgePresentation =
  | {
      status: "scored";
      score: number;
      isHigh: boolean;
    }
  | {
      status: "insufficient-reviews";
      label: string;
    }
  | {
      status: "no-active-price";
      label: string;
    };

export function getVfmBadgePresentation(
  vfmScore: number | null,
  reviewCount: number
): VfmBadgePresentation {
  if (vfmScore !== null && reviewCount >= VFM_CONFIG.minReviews) {
    return {
      status: "scored",
      score: vfmScore,
      isHigh: vfmScore >= 75,
    };
  }
  if (reviewCount < VFM_CONFIG.minReviews) {
    return {
      status: "insufficient-reviews",
      label: `Baru (${reviewCount}/${VFM_CONFIG.minReviews} ulasan)`,
    };
  }
  return {
    status: "no-active-price",
    label: "Belum ada harga aktif",
  };
}

export type PriceTierKey = "cheap" | "mid" | "pricy" | "unknown";

export interface PriceTierMeta {
  tier: PriceTierKey;
  color: string;
  label: string;
}

export const PRICE_TIER_LEGEND: readonly PriceTierMeta[] = [
  { tier: "cheap", color: "#00830F", label: "<= Rp 15.000" },
  { tier: "mid", color: "#C25E00", label: "Rp 15.001 - Rp 25.000" },
  { tier: "pricy", color: "#4B5852", label: "> Rp 25.000" },
  { tier: "unknown", color: "#7F8E86", label: "Harga belum tercatat" },
] as const;

export function getPriceTierMeta(price: number | null): PriceTierMeta {
  if (price === null || !Number.isFinite(price)) {
    return PRICE_TIER_LEGEND[3];
  }
  if (price <= 15000) {
    return PRICE_TIER_LEGEND[0];
  }
  if (price <= 25000) {
    return PRICE_TIER_LEGEND[1];
  }
  return PRICE_TIER_LEGEND[2];
}

export interface CrowdPresentation {
  label: string;
  badgeClass: string;
}

const CROWD_LABELS: Record<
  Exclude<CrowdLabel, "unknown">,
  { title: string; lower: string; badgeClass: string }
> = {
  sepi: {
    title: "Sepi",
    lower: "sepi",
    badgeClass: "bg-status-sepi-bg text-status-sepi",
  },
  sedang: {
    title: "Sedang",
    lower: "sedang",
    badgeClass: "bg-status-sedang-bg text-status-sedang",
  },
  ramai: {
    title: "Ramai",
    lower: "ramai",
    badgeClass: "bg-status-ramai-bg text-status-ramai",
  },
};

export function getCrowdPresentation(
  crowd: CrowdSummary,
  referenceTimeMs?: number | null
): CrowdPresentation {
  if (crowd.level === "unknown" || crowd.source === "none") {
    return {
      label: "Belum cukup data",
      badgeClass: "bg-surface-muted border border-border text-ink-muted",
    };
  }

  const meta = CROWD_LABELS[crowd.level];

  if (crowd.source === "historical") {
    return {
      label: `Biasanya ${meta.lower} di jam ini`,
      badgeClass: meta.badgeClass,
    };
  }

  if (crowd.lastReportedAt && typeof referenceTimeMs === "number") {
    const reportedMs = Date.parse(crowd.lastReportedAt);
    if (Number.isFinite(reportedMs)) {
      const diffMinutes = Math.max(0, Math.round((referenceTimeMs - reportedMs) / 60_000));
      if (diffMinutes < 1) {
        return {
          label: `${meta.title} · dilaporkan baru saja`,
          badgeClass: meta.badgeClass,
        };
      }
      return {
        label: `${meta.title} · dilaporkan ${diffMinutes} mnt lalu`,
        badgeClass: meta.badgeClass,
      };
    }
  }

  return {
    label: `${meta.title} · laporan terbaru`,
    badgeClass: meta.badgeClass,
  };
}

export type GpsStatus = "default" | "requesting" | "gps" | "fallback";

const DEFAULT_UNDIP_MESSAGE = `Jarak dihitung dari Bundaran Undip (${UNDIP_GATE_COORDS.lat}, ${UNDIP_GATE_COORDS.lng}).`;

export function useTembalangLocation() {
  const [userCoords, setUserCoords] = useState<Coordinates | null>(null);
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>("default");
  const [gpsMessage, setGpsMessage] = useState<string>(DEFAULT_UNDIP_MESSAGE);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const requestGps = useCallback(() => {
    if (
      typeof navigator === "undefined" ||
      !navigator.geolocation ||
      typeof navigator.geolocation.getCurrentPosition !== "function"
    ) {
      setUserCoords(null);
      setGpsStatus("fallback");
      setGpsMessage(
        `Peramban tidak mendukung GPS. Jarak dihitung dari Bundaran Undip (${UNDIP_GATE_COORDS.lat}, ${UNDIP_GATE_COORDS.lng}).`
      );
      return;
    }

    setGpsStatus("requesting");
    setGpsMessage("Meminta izin lokasi GPS Anda...");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!mountedRef.current) {
          return;
        }
        setUserCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setGpsStatus("gps");
        setGpsMessage("Jarak dihitung dari lokasi GPS Anda saat ini.");
      },
      () => {
        if (!mountedRef.current) {
          return;
        }
        setUserCoords(null);
        setGpsStatus("fallback");
        setGpsMessage(
          `Izin lokasi tidak tersedia. Jarak dihitung dari Bundaran Undip (${UNDIP_GATE_COORDS.lat}, ${UNDIP_GATE_COORDS.lng}).`
        );
      },
      {
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 60000,
      }
    );
  }, []);

  const resetToUndipGate = useCallback(() => {
    setUserCoords(null);
    setGpsStatus("default");
    setGpsMessage(DEFAULT_UNDIP_MESSAGE);
  }, []);

  return {
    userCoords,
    gpsStatus,
    gpsMessage,
    requestGps,
    resetToUndipGate,
  };
}
