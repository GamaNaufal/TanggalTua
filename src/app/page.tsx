"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PlaceCard } from "@/components/places/PlaceCard";
import { PlaceFilters } from "@/components/places/PlaceFilters";
import { useTembalangLocation } from "@/components/places/placePresentation";
import { AppShell } from "@/components/shell/AppShell";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/StateFeedback";
import type { PlaceFilterInput, PublicPlaceSummary } from "@/lib/domain/types";
import { repositories } from "@/lib/repositories";

const DEFAULT_FILTERS: PlaceFilterInput = {
  search: "",
  maxBudget: null,
  maxDistanceMeters: null,
  zone: null,
  category: null,
  minRating: null,
  minPortionRating: null,
  quietNow: false,
  sortBy: "vfm",
};

export default function HomePage() {
  const [filters, setFilters] = useState<PlaceFilterInput>(DEFAULT_FILTERS);
  const [customBudgetText, setCustomBudgetText] = useState("");
  const [places, setPlaces] = useState<PublicPlaceSummary[] | null>(null);
  const [fetchedAtMs, setFetchedAtMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const {
    userCoords,
    gpsStatus,
    gpsMessage,
    requestGps,
    resetToUndipGate,
  } = useTembalangLocation();

  const effectiveFilters = useMemo<PlaceFilterInput>(
    () => ({
      ...filters,
      userCoords,
    }),
    [filters, userCoords]
  );

  const hasActiveFilters = Boolean(
    (filters.search && filters.search.trim().length > 0) ||
      filters.maxBudget != null ||
      filters.maxDistanceMeters != null ||
      filters.zone != null ||
      filters.category != null ||
      filters.minRating != null ||
      filters.minPortionRating != null ||
      filters.quietNow ||
      (filters.sortBy ?? "vfm") !== "vfm"
  );

  const hasLoadedOnceRef = useRef(false);

  useEffect(() => {
    let active = true;

    async function loadPlaces() {
      setLoading(true);
      setError(null);
      try {
        const result = await repositories.place.listPlaces(effectiveFilters);
        if (active) {
          hasLoadedOnceRef.current = true;
          setPlaces(result);
          setFetchedAtMs(Date.now());
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Gagal memuat data tempat makan dari penyimpanan lokal."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    if (!hasLoadedOnceRef.current) {
      void loadPlaces();
      return () => {
        active = false;
      };
    }

    const timerId = window.setTimeout(() => {
      void loadPlaces();
    }, 60);

    return () => {
      active = false;
      window.clearTimeout(timerId);
    };
  }, [effectiveFilters, reloadTick]);

  function handleFiltersChange(patch: Partial<PlaceFilterInput>) {
    setFilters((prev) => ({ ...prev, ...patch }));
  }

  function handleSelectBudgetPreset(value: number | null) {
    setCustomBudgetText("");
    setFilters((prev) => ({ ...prev, maxBudget: value }));
  }

  function handleCustomBudgetChange(raw: string) {
    setCustomBudgetText(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      setFilters((prev) => ({ ...prev, maxBudget: null }));
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed > 0) {
      setFilters((prev) => ({ ...prev, maxBudget: Math.round(parsed) }));
    }
  }

  function handleResetFilters() {
    setCustomBudgetText("");
    setFilters(DEFAULT_FILTERS);
  }

  return (
    <AppShell maxWidth="default">
      <div className="space-y-5">
        <header className="space-y-1.5">
          <h1 className="text-[clamp(1.375rem,1.2rem+0.8vw,1.75rem)] font-bold tracking-tight text-ink">
            TanggalTua: Makan Murah dan Sepi di Sekitar Undip Tembalang
          </h1>
          <p className="text-sm text-ink-muted leading-relaxed">
            Bandingkan harga menu utama, skor Value for Money, dan laporan
            kepadatan terbaru di warung sekitar kampus.
          </p>
        </header>

        <PlaceFilters
          filters={filters}
          customBudgetText={customBudgetText}
          hasActiveFilters={
            hasActiveFilters && (places === null || places.length > 0)
          }
          gpsStatus={gpsStatus}
          gpsMessage={gpsMessage}
          onFiltersChange={handleFiltersChange}
          onCustomBudgetChange={handleCustomBudgetChange}
          onSelectBudgetPreset={handleSelectBudgetPreset}
          onRequestGps={requestGps}
          onResetGps={resetToUndipGate}
          onResetFilters={handleResetFilters}
        />

        {places !== null && !error ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
            <p>
              Menampilkan{" "}
              <span className="font-mono tabular-nums font-semibold text-ink">
                {places.length}
              </span>{" "}
              tempat makan
            </p>
            {loading ? (
              <span role="status" aria-live="polite">
                Memperbarui daftar...
              </span>
            ) : null}
          </div>
        ) : null}

        {loading && places === null ? (
          <LoadingState
            message="Memuat daftar warung di sekitar Tembalang..."
            description="Menghitung jarak, skor Value for Money, dan status kepadatan terbaru."
          />
        ) : error ? (
          <ErrorState
            message={error}
            onRetry={() => setReloadTick((n) => n + 1)}
          />
        ) : !places || places.length === 0 ? (
          <EmptyState
            title="Belum ada tempat makan yang sesuai"
            description="Belum ada tempat makan yang sesuai dengan budget dan filter ini. Naikkan batas budget atau matikan filter Sepi Sekarang."
            actionLabel="Reset Filter"
            onAction={handleResetFilters}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {places.map((place) => (
              <PlaceCard
                key={place.id}
                place={place}
                referenceTimeMs={fetchedAtMs}
              />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
