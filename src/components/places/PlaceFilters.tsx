"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  CloseIcon,
  CrowdIcon,
  LocateIcon,
  PlusIcon,
  SearchIcon,
  SlidersIcon,
} from "@/components/ui/Icons";
import { PLACE_CATEGORIES, TEMBALANG_ZONES } from "@/lib/domain/constants";
import type {
  PlaceCategory,
  PlaceFilterInput,
  PlaceSortBy,
  TembalangZone,
} from "@/lib/domain/types";
import {
  formatRupiah,
  getDisplayPrice,
  type GpsStatus,
} from "./placePresentation";

export interface HeroSummaryStats {
  totalPlaces: number;
  cheapestPrice: number | null;
  quietCount: number;
}

export { getDisplayPrice };

export const BUDGET_PRESETS: readonly { label: string; value: number | null }[] = [
  { label: "Semua", value: null },
  { label: "<= Rp 10rb", value: 10000 },
  { label: "<= Rp 15rb", value: 15000 },
  { label: "<= Rp 20rb", value: 20000 },
  { label: "<= Rp 25rb", value: 25000 },
] as const;

export const DISTANCE_OPTIONS: readonly { label: string; value: string }[] = [
  { label: "Semua jarak", value: "" },
  { label: "< 500 m", value: "500" },
  { label: "< 1 km", value: "1000" },
  { label: "< 2 km", value: "2000" },
] as const;

export const SORT_OPTIONS: readonly { label: string; value: PlaceSortBy }[] = [
  { label: "Paling Worth It", value: "vfm" },
  { label: "Harga Termurah", value: "cheapest" },
  { label: "Terdekat", value: "nearest" },
  { label: "Rating Porsi Tertinggi", value: "portion" },
] as const;

export interface PlaceFiltersProps {
  filters: PlaceFilterInput;
  customBudgetText: string;
  hasActiveFilters: boolean;
  gpsStatus: GpsStatus;
  gpsMessage: string;
  heroStats?: HeroSummaryStats | null;
  onFiltersChange: (patch: Partial<PlaceFilterInput>) => void;
  onCustomBudgetChange: (raw: string) => void;
  onSelectBudgetPreset: (value: number | null) => void;
  onRequestGps: () => void;
  onResetGps: () => void;
  onResetFilters: () => void;
}

function getRatingSelectValue(filters: PlaceFilterInput): string {
  if (filters.minPortionRating === 4) {
    return "portion:4";
  }
  if (filters.minRating === 4) {
    return "avg:4";
  }
  if (filters.minRating === 3.5) {
    return "avg:3.5";
  }
  return "";
}

function countAdvancedFilters(
  filters: PlaceFilterInput,
  customBudgetText: string
): number {
  let count = 0;
  if (customBudgetText.trim() !== "") count += 1;
  if ((filters.sortBy ?? "vfm") !== "vfm") count += 1;
  if (filters.zone != null) count += 1;
  if (filters.category != null) count += 1;
  if (filters.maxDistanceMeters != null) count += 1;
  if (filters.minRating != null || filters.minPortionRating != null) count += 1;
  return count;
}

export function PlaceFilters({
  filters,
  customBudgetText,
  hasActiveFilters,
  gpsStatus,
  gpsMessage,
  heroStats = null,
  onFiltersChange,
  onCustomBudgetChange,
  onSelectBudgetPreset,
  onRequestGps,
  onResetGps,
  onResetFilters,
}: PlaceFiltersProps) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);
  const activeAdvancedCount = countAdvancedFilters(filters, customBudgetText);

  useEffect(() => {
    if (!advancedOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setAdvancedOpen(false);
        toggleBtnRef.current?.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [advancedOpen]);

  return (
    <section
      aria-label="Filter dan pencarian tempat makan"
      className="space-y-3"
    >
      <div className="bg-forest-depths rounded-3xl sm:rounded-[28px] p-4 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-center tt-fade-up">
        <div className="lg:col-span-8 space-y-4 sm:space-y-5 min-w-0">
          <div className="space-y-2">
            <h1 className="text-[clamp(1.5rem,1.2rem+1.6vw,2.75rem)] font-bold tracking-[-0.03em] text-pure-white leading-[1.1]">
              TanggalTua: makan hemat,{" "}
              <span className="font-serif italic font-normal text-electric-sprout tracking-normal">
                tanpa antre
              </span>{" "}
              di Tembalang.
            </h1>
            <p className="text-sm sm:text-base text-mist-green leading-relaxed max-w-xl">
              Bandingkan harga menu utama, skor Worth It (harga dan porsi), dan
              laporan kepadatan komunitas di sekitar kampus Undip.
            </p>
          </div>

          <div className="space-y-2 max-w-xl">
            <label
              htmlFor="place-search"
              className="block text-xs font-medium text-sprout-wash"
            >
              Cari tempat atau menu
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted">
                <SearchIcon size={18} />
              </span>
              <input
                id="place-search"
                type="search"
                value={filters.search ?? ""}
                onChange={(e) => onFiltersChange({ search: e.target.value })}
                placeholder="Cari warteg, ayam geprek, atau kawasan..."
                className="w-full min-h-12 pl-11 pr-4 py-3 rounded-full border border-pure-white bg-pure-white text-sm text-ink placeholder:text-ink-muted"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={gpsStatus === "requesting"}
              onClick={onRequestGps}
              className={`inline-flex items-center justify-center gap-1.5 min-h-11 px-4 py-2 rounded-full border text-xs font-bold transition-colors shrink-0 ${
                gpsStatus === "gps"
                  ? "bg-brand border-brand text-forest-depths"
                  : "bg-moss-shadow border-pale-fern/40 text-pure-white hover:bg-brand hover:border-brand hover:text-forest-depths"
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
                onClick={onResetGps}
                className="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-full border border-pale-fern/40 bg-moss-shadow text-pure-white text-xs font-medium hover:bg-pure-white hover:text-forest-depths transition-colors shrink-0"
              >
                Pakai Bundaran Undip
              </button>
            ) : null}

            <p className="text-xs text-mist-green leading-relaxed">{gpsMessage}</p>
          </div>
        </div>

        <aside
          aria-label="Ringkasan data saat ini"
          className="lg:col-span-4 rounded-2xl bg-moss-shadow border border-pale-fern/25 p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-3 sm:gap-4 min-w-0"
        >
          <div className="space-y-0.5 min-w-0 order-1 lg:pb-3.5 lg:border-b lg:border-pale-fern/20">
            <p className="text-[11px] font-medium text-mist-green">
              Warung tampil
            </p>
            <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-pure-white">
              {heroStats ? heroStats.totalPlaces : "..."}
            </p>
          </div>

          <div className="space-y-0.5 min-w-0 order-3 col-span-2 pt-2.5 border-t border-pale-fern/20 sm:order-2 sm:col-span-1 sm:pt-0 sm:border-t-0 lg:pb-3.5 lg:border-b lg:border-pale-fern/20">
            <p className="text-[11px] font-medium text-mist-green">
              Harga termurah
            </p>
            <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-electric-sprout whitespace-nowrap">
              {heroStats === null
                ? "..."
                : heroStats.cheapestPrice !== null
                  ? formatRupiah(heroStats.cheapestPrice)
                  : "-"}
            </p>
          </div>

          <div className="space-y-0.5 min-w-0 order-2 sm:order-3">
            <p className="text-[11px] font-medium text-mist-green">
              Sepi sekarang
            </p>
            <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-pure-white">
              {heroStats ? heroStats.quietCount : "..."}
            </p>
          </div>
        </aside>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto tt-no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap">
        <button
          ref={toggleBtnRef}
          type="button"
          aria-expanded={advancedOpen}
          aria-controls="advanced-filters-panel"
          onClick={() => setAdvancedOpen((prev) => !prev)}
          className={`inline-flex items-center justify-center gap-1.5 min-h-11 px-4 py-2 rounded-full border text-xs sm:text-sm font-semibold transition-colors shrink-0 ${
            advancedOpen || activeAdvancedCount > 0
              ? "bg-forest-depths border-forest-depths text-pure-white"
              : "bg-surface border-border-strong text-ink hover:bg-brand-soft"
          }`}
        >
          <SlidersIcon size={16} />
          <span>Filter</span>
          {activeAdvancedCount > 0 ? (
            <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-brand text-forest-depths text-[11px] font-mono tabular-nums font-bold">
              {activeAdvancedCount}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          aria-pressed={Boolean(filters.quietNow)}
          onClick={() => onFiltersChange({ quietNow: !filters.quietNow })}
          className={`inline-flex items-center gap-1.5 min-h-11 px-3.5 py-2 rounded-full border text-xs sm:text-sm transition-colors shrink-0 ${
            filters.quietNow
              ? "bg-forest-depths border-forest-depths text-electric-sprout font-bold"
              : "bg-surface border-border-strong text-ink hover:bg-brand-soft font-medium"
          }`}
        >
          <CrowdIcon size={16} />
          <span>Sepi Sekarang</span>
        </button>

        {BUDGET_PRESETS.map((preset) => {
          const active =
            customBudgetText.trim() === "" &&
            (filters.maxBudget ?? null) === preset.value;
          return (
            <button
              key={preset.label}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectBudgetPreset(preset.value)}
              className={`min-h-11 px-3.5 py-2 rounded-full border text-xs sm:text-sm transition-colors shrink-0 ${
                active
                  ? "bg-forest-depths border-forest-depths text-electric-sprout font-bold"
                  : "bg-surface border-border-strong text-ink hover:bg-brand-soft font-medium"
              }`}
            >
              {preset.label}
            </button>
          );
        })}

        {hasActiveFilters ? (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center justify-center min-h-11 px-3.5 py-2 rounded-full border border-border-strong bg-surface text-xs font-semibold text-ink hover:bg-surface-muted transition-colors shrink-0"
          >
            Reset Filter
          </button>
        ) : null}

        <Link
          href="/usul-tempat"
          className="md:hidden inline-flex items-center justify-center gap-1.5 min-h-11 px-3.5 py-2 rounded-full bg-brand text-forest-depths text-xs font-bold hover:bg-brand-hover transition-colors shrink-0"
        >
          <PlusIcon size={15} />
          <span>Usul Tempat</span>
        </Link>
      </div>

      {advancedOpen ? (
        <div
          id="advanced-filters-panel"
          role="region"
          aria-label="Filter lanjutan tempat makan"
          className="bg-surface border border-border rounded-2xl p-4 sm:p-5 shadow-sheet space-y-4 tt-panel-enter"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink">Filter Lanjutan</h2>
            <button
              type="button"
              aria-label="Tutup panel filter"
              onClick={() => {
                setAdvancedOpen(false);
                toggleBtnRef.current?.focus();
              }}
              className="inline-flex items-center justify-center min-h-11 min-w-11 -mr-2 rounded-xl border border-border bg-surface text-ink hover:bg-surface-muted transition-colors"
            >
              <CloseIcon size={17} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="custom-budget"
                className="block text-xs font-semibold text-ink"
              >
                Budget kustom (Rp)
              </label>
              <input
                id="custom-budget"
                type="number"
                inputMode="numeric"
                min={1000}
                step={1000}
                value={customBudgetText}
                onChange={(e) => onCustomBudgetChange(e.target.value)}
                placeholder="Contoh: 12000"
                className="w-full min-h-11 px-3.5 py-2 rounded-xl border border-border-strong bg-surface text-sm font-mono tabular-nums text-ink placeholder:text-ink-muted placeholder:font-sans"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="place-sort"
                className="block text-xs font-semibold text-ink"
              >
                Urutkan
              </label>
              <select
                id="place-sort"
                value={filters.sortBy ?? "vfm"}
                onChange={(e) =>
                  onFiltersChange({ sortBy: e.target.value as PlaceSortBy })
                }
                className="w-full min-h-11 px-3.5 py-2 rounded-xl border border-border-strong bg-surface text-sm text-ink"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="place-zone"
                className="block text-xs font-semibold text-ink"
              >
                Kawasan
              </label>
              <select
                id="place-zone"
                value={filters.zone ?? ""}
                onChange={(e) =>
                  onFiltersChange({
                    zone: e.target.value ? (e.target.value as TembalangZone) : null,
                  })
                }
                className="w-full min-h-11 px-3.5 py-2 rounded-xl border border-border-strong bg-surface text-sm text-ink"
              >
                <option value="">Semua kawasan</option>
                {TEMBALANG_ZONES.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="place-category"
                className="block text-xs font-semibold text-ink"
              >
                Kategori
              </label>
              <select
                id="place-category"
                value={filters.category ?? ""}
                onChange={(e) =>
                  onFiltersChange({
                    category: e.target.value
                      ? (e.target.value as PlaceCategory)
                      : null,
                  })
                }
                className="w-full min-h-11 px-3.5 py-2 rounded-xl border border-border-strong bg-surface text-sm text-ink"
              >
                <option value="">Semua kategori</option>
                {PLACE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="place-distance"
                className="block text-xs font-semibold text-ink"
              >
                Jarak maksimal
              </label>
              <select
                id="place-distance"
                value={
                  filters.maxDistanceMeters != null
                    ? String(filters.maxDistanceMeters)
                    : ""
                }
                onChange={(e) =>
                  onFiltersChange({
                    maxDistanceMeters: e.target.value
                      ? Number(e.target.value)
                      : null,
                  })
                }
                className="w-full min-h-11 px-3.5 py-2 rounded-xl border border-border-strong bg-surface text-sm text-ink"
              >
                {DISTANCE_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="place-min-rating"
                className="block text-xs font-semibold text-ink"
              >
                Rating minimal
              </label>
              <select
                id="place-min-rating"
                value={getRatingSelectValue(filters)}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "portion:4") {
                    onFiltersChange({ minRating: null, minPortionRating: 4 });
                  } else if (val === "avg:4") {
                    onFiltersChange({ minRating: 4, minPortionRating: null });
                  } else if (val === "avg:3.5") {
                    onFiltersChange({ minRating: 3.5, minPortionRating: null });
                  } else {
                    onFiltersChange({ minRating: null, minPortionRating: null });
                  }
                }}
                className="w-full min-h-11 px-3.5 py-2 rounded-xl border border-border-strong bg-surface text-sm text-ink"
              >
                <option value="">Semua rating</option>
                <option value="avg:3.5">Rata-rata &gt;= 3.5</option>
                <option value="avg:4">Rata-rata &gt;= 4.0</option>
                <option value="portion:4">Porsi &gt;= 4.0</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-xl border border-border-strong bg-surface text-sm font-semibold text-ink hover:bg-surface-muted transition-colors"
              >
                Reset Filter
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setAdvancedOpen(false);
                toggleBtnRef.current?.focus();
              }}
              className="inline-flex items-center justify-center min-h-11 px-5 py-2 rounded-xl bg-brand text-forest-depths text-sm font-bold hover:bg-brand-hover transition-colors"
            >
              Terapkan Filter
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
