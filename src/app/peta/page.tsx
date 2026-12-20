"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { TembalangMap } from "@/components/map/TembalangMap";
import { useTembalangLocation } from "@/components/places/placePresentation";
import { AppShell } from "@/components/shell/AppShell";
import { CrowdIcon, LocateIcon } from "@/components/ui/Icons";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/StateFeedback";
import { TEMBALANG_ZONES } from "@/lib/domain/constants";
import type { PublicPlaceSummary, TembalangZone } from "@/lib/domain/types";
import { repositories } from "@/lib/repositories";

export default function PetaPage() {
  const [selectedZone, setSelectedZone] = useState<TembalangZone | null>(null);
  const [quietNow, setQuietNow] = useState(false);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);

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

  const filters = useMemo(
    () => ({
      zone: selectedZone,
      quietNow,
      userCoords,
      sortBy: "vfm" as const,
    }),
    [selectedZone, quietNow, userCoords]
  );

  useEffect(() => {
    let active = true;

    async function loadMapPlaces() {
      setLoading(true);
      setError(null);
      try {
        const result = await repositories.place.listPlaces(filters);
        if (active) {
          setPlaces(result);
          setFetchedAtMs(Date.now());
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Gagal memuat data peta tempat makan dari penyimpanan lokal."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadMapPlaces();

    return () => {
      active = false;
    };
  }, [filters, reloadTick]);

  function handleResetMapFilters() {
    setSelectedZone(null);
    setQuietNow(false);
    setSelectedPlaceId(null);
  }

  return (
    <AppShell maxWidth="default">
      <div className="space-y-4">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <h1 className="text-[clamp(1.5rem,1.2rem+1.1vw,2.125rem)] font-bold tracking-[-0.025em] text-ink leading-tight">
              Peta Tempat Makan{" "}
              <span className="font-serif italic font-normal text-brand-ink tracking-normal">
                Tembalang
              </span>
            </h1>
            <p className="text-sm text-ink-muted leading-relaxed">
              Ketuk pin berwarna untuk melihat harga termurah, skor Value for
              Money, dan kepadatan terkini di sekitar Undip Tembalang.
            </p>
          </div>

          <Link
            href="/"
            className="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-full border border-border-strong bg-surface text-sm font-semibold text-ink hover:bg-brand-soft transition-colors shrink-0"
          >
            Lihat Mode Daftar
          </Link>
        </header>

        <section
          aria-label="Filter peta kawasan Tembalang"
          className="bg-surface border border-border rounded-3xl p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-ink">
              Filter kawasan dan kondisi kepadatan
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={quietNow}
                onClick={() => setQuietNow((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 min-h-11 px-3.5 py-2 rounded-full border text-xs sm:text-sm transition-colors ${
                  quietNow
                    ? "bg-forest-depths border-forest-depths text-electric-sprout font-bold"
                    : "bg-surface border-border-strong text-ink hover:bg-brand-soft font-medium"
                }`}
              >
                <CrowdIcon size={16} />
                <span>Sepi Sekarang</span>
              </button>

              <button
                type="button"
                disabled={gpsStatus === "requesting"}
                onClick={requestGps}
                className={`inline-flex items-center gap-1.5 min-h-11 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                  gpsStatus === "gps"
                    ? "bg-brand border-brand text-forest-depths"
                    : "bg-surface border-border-strong text-ink hover:bg-surface-muted"
                }`}
              >
                <LocateIcon size={15} />
                <span>
                  {gpsStatus === "requesting" ? "Mencari GPS..." : "Gunakan GPS"}
                </span>
              </button>

              {gpsStatus === "gps" ? (
                <button
                  type="button"
                  onClick={resetToUndipGate}
                  className="inline-flex items-center justify-center min-h-11 px-3 py-2 rounded-lg border border-border-strong bg-surface text-xs font-medium text-ink hover:bg-surface-muted transition-colors"
                >
                  Pakai Bundaran Undip
                </button>
              ) : null}
            </div>
          </div>

          <div
            role="group"
            aria-label="Pilih kawasan Tembalang"
            className="flex flex-wrap gap-2"
          >
            <button
              type="button"
              aria-pressed={selectedZone === null}
              onClick={() => {
                setSelectedZone(null);
                setSelectedPlaceId(null);
              }}
              className={`min-h-11 px-3.5 py-2 rounded-full border text-xs sm:text-sm transition-colors ${
                selectedZone === null
                  ? "bg-forest-depths border-forest-depths text-electric-sprout font-bold"
                  : "bg-surface border-border-strong text-ink hover:bg-brand-soft font-medium"
              }`}
            >
              Semua Kawasan
            </button>

            {TEMBALANG_ZONES.map((zone) => {
              const active = selectedZone === zone;
              return (
                <button
                  key={zone}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedZone(active ? null : zone);
                    setSelectedPlaceId(null);
                  }}
                  className={`min-h-11 px-3.5 py-2 rounded-full border text-xs sm:text-sm transition-colors ${
                    active
                      ? "bg-forest-depths border-forest-depths text-electric-sprout font-bold"
                      : "bg-surface border-border-strong text-ink hover:bg-brand-soft font-medium"
                  }`}
                >
                  {zone}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border text-xs text-ink-muted">
            <p>{gpsMessage}</p>
            {places !== null && !error ? (
              <p>
                Menampilkan{" "}
                <span className="font-mono tabular-nums font-semibold text-ink">
                  {places.length}
                </span>{" "}
                titik warung
              </p>
            ) : null}
          </div>
        </section>

        {loading && places === null ? (
          <LoadingState
            minHeightClass="h-[65vh] min-h-[360px]"
            message="Memuat peta tempat makan Tembalang..."
            description="Mengambil lokasi warung, harga menu utama, dan laporan kepadatan."
          />
        ) : error ? (
          <ErrorState
            message={error}
            onRetry={() => setReloadTick((n) => n + 1)}
          />
        ) : !places || places.length === 0 ? (
          <EmptyState
            title="Belum ada pin tempat makan untuk filter ini"
            description="Tidak ada tempat makan yang sesuai dengan kawasan dan filter Sepi Sekarang saat ini. Reset filter untuk melihat seluruh warung di Tembalang."
            actionLabel="Reset Filter Peta"
            onAction={handleResetMapFilters}
          />
        ) : (
          <TembalangMap
            places={places}
            selectedPlaceId={selectedPlaceId}
            onSelectPlace={setSelectedPlaceId}
            userCoords={userCoords}
            referenceTimeMs={fetchedAtMs}
          />
        )}
      </div>
    </AppShell>
  );
}
