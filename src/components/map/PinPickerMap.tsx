"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { LocateIcon, MapPinIcon } from "@/components/ui/Icons";
import { LoadingState } from "@/components/ui/StateFeedback";
import { UNDIP_GATE_COORDS } from "@/lib/domain/constants";
import type { Coordinates } from "@/lib/domain/types";

const DynamicPinPickerMap = dynamic(() => import("./PinPickerMapClient"), {
  ssr: false,
  loading: () => (
    <LoadingState
      minHeightClass="h-full min-h-[280px]"
      message="Menyiapkan peta pemilih titik lokasi..."
      description="Memuat kanvas OpenStreetMap Tembalang untuk menandai warung."
    />
  ),
});

export interface PinPickerMapProps {
  lat: number;
  lng: number;
  onChange: (coords: Coordinates) => void;
  onValidationChange?: (isValid: boolean) => void;
  defaultCoords?: Coordinates;
  defaultLabel?: string;
}

export function PinPickerMap({
  lat,
  lng,
  onChange,
  onValidationChange,
  defaultCoords = UNDIP_GATE_COORDS,
  defaultLabel = "Bundaran Undip",
}: PinPickerMapProps) {
  const [gpsStatus, setGpsStatus] = useState<
    "idle" | "requesting" | "gps" | "fallback"
  >("idle");
  const [gpsMessage, setGpsMessage] = useState<string>(
    "Ketuk langsung pada peta atau gunakan GPS untuk menentukan titik warung."
  );
  const [manualDraft, setManualDraft] = useState<{
    latText: string;
    lngText: string;
    syncedLat: number;
    syncedLng: number;
    isValid: boolean;
  } | null>(null);

  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const displayedLat =
    manualDraft &&
    manualDraft.syncedLat === lat &&
    manualDraft.syncedLng === lng
      ? manualDraft.latText
      : lat.toFixed(6);

  const displayedLng =
    manualDraft &&
    manualDraft.syncedLat === lat &&
    manualDraft.syncedLng === lng
      ? manualDraft.lngText
      : lng.toFixed(6);

  function handleRequestGps() {
    if (
      typeof navigator === "undefined" ||
      !navigator.geolocation ||
      typeof navigator.geolocation.getCurrentPosition !== "function"
    ) {
      setGpsStatus("fallback");
      setGpsMessage(
        `Peramban tidak mendukung GPS. Koordinat tetap di sekitar ${defaultLabel}.`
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
        const nextCoords: Coordinates = {
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
        };
        setManualDraft(null);
        onValidationChange?.(true);
        onChange(nextCoords);
        setGpsStatus("gps");
        setGpsMessage("Titik lokasi berhasil diperbarui dari GPS Anda.");
      },
      () => {
        if (!mountedRef.current) {
          return;
        }
        setGpsStatus("fallback");
        setGpsMessage(
          `Izin GPS tidak tersedia. Ketuk peta atau pakai titik ${defaultLabel}.`
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 60000,
      }
    );
  }

  function handleResetDefault() {
    setManualDraft(null);
    onValidationChange?.(true);
    onChange({
      lat: Number(defaultCoords.lat.toFixed(6)),
      lng: Number(defaultCoords.lng.toFixed(6)),
    });
    setGpsStatus("idle");
    setGpsMessage(`Titik dipusatkan ke ${defaultLabel}.`);
  }

  function handleManualCoordChange(field: "lat" | "lng", value: string) {
    const nextLatText = field === "lat" ? value : displayedLat;
    const nextLngText = field === "lng" ? value : displayedLng;
    const parsedLat = Number(nextLatText);
    const parsedLng = Number(nextLngText);

    const validPair =
      nextLatText.trim() !== "" &&
      nextLngText.trim() !== "" &&
      Number.isFinite(parsedLat) &&
      Number.isFinite(parsedLng) &&
      parsedLat >= -90 &&
      parsedLat <= 90 &&
      parsedLng >= -180 &&
      parsedLng <= 180 &&
      !(parsedLat === 0 && parsedLng === 0);

    onValidationChange?.(validPair);

    if (validPair) {
      setManualDraft({
        latText: nextLatText,
        lngText: nextLngText,
        syncedLat: parsedLat,
        syncedLng: parsedLng,
        isValid: true,
      });
      onChange({ lat: parsedLat, lng: parsedLng });
    } else {
      setManualDraft({
        latText: nextLatText,
        lngText: nextLngText,
        syncedLat: lat,
        syncedLng: lng,
        isValid: false,
      });
    }
  }

  const hasInvalidManualInput =
    manualDraft !== null &&
    !manualDraft.isValid &&
    manualDraft.syncedLat === lat &&
    manualDraft.syncedLng === lng;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted">
          <MapPinIcon size={15} className="text-brand-ink" />
          <span className="font-mono tabular-nums text-ink font-semibold">
            {lat.toFixed(5)}, {lng.toFixed(5)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={gpsStatus === "requesting"}
            onClick={handleRequestGps}
            className={`inline-flex items-center justify-center gap-1.5 min-h-11 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors ${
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

          <button
            type="button"
            onClick={handleResetDefault}
            className="inline-flex items-center justify-center min-h-11 px-3 py-2 rounded-lg border border-border-strong bg-surface text-xs font-medium text-ink hover:bg-surface-muted transition-colors"
          >
            Pusatkan ke {defaultLabel}
          </button>
        </div>
      </div>

      <div
        data-testid="pin-picker-map-frame"
        className="relative w-full h-72 min-h-[280px] rounded-xl border border-border overflow-hidden bg-surface-muted"
      >
        <DynamicPinPickerMap
          lat={lat}
          lng={lng}
          onChange={(coords) => {
            setManualDraft(null);
            onValidationChange?.(true);
            onChange(coords);
            setGpsMessage("Titik pin diperbarui dari ketukan peta.");
          }}
        />
      </div>

      <p className="text-xs text-ink-muted leading-relaxed">{gpsMessage}</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label
            htmlFor="pin-lat-input"
            className="block text-xs font-semibold text-ink"
          >
            Lintang (Latitude)
          </label>
          <input
            id="pin-lat-input"
            type="text"
            inputMode="decimal"
            value={displayedLat}
            onChange={(e) => handleManualCoordChange("lat", e.target.value)}
            className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-xs sm:text-sm font-mono tabular-nums text-ink"
          />
        </div>
        <div className="space-y-1">
          <label
            htmlFor="pin-lng-input"
            className="block text-xs font-semibold text-ink"
          >
            Bujur (Longitude)
          </label>
          <input
            id="pin-lng-input"
            type="text"
            inputMode="decimal"
            value={displayedLng}
            onChange={(e) => handleManualCoordChange("lng", e.target.value)}
            className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-xs sm:text-sm font-mono tabular-nums text-ink"
          />
        </div>
      </div>

      {hasInvalidManualInput ? (
        <p role="alert" className="text-xs font-medium text-status-ramai">
          Masukkan koordinat lintang (-90 sampai 90) dan bujur (-180 sampai
          180) yang valid.
        </p>
      ) : null}
    </div>
  );
}
