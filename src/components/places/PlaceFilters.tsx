"use client";

import Link from "next/link";
import {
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
import type { GpsStatus } from "./placePresentation";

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
  { label: "Skor VfM Tertinggi", value: "vfm" },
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

export function PlaceFilters({
  filters,
  customBudgetText,
  hasActiveFilters,
  gpsStatus,
  gpsMessage,
  onFiltersChange,
  onCustomBudgetChange,
  onSelectBudgetPreset,
  onRequestGps,
  onResetGps,
  onResetFilters,
}: PlaceFiltersProps) {
  return (
    <section
      aria-label="Filter dan pencarian tempat makan"
      className="bg-surface border border-border rounded-xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-sm font-bold text-ink">
          <SlidersIcon size={17} className="text-brand-ink" />
          <span>Filter Cepat</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center justify-center min-h-11 px-3.5 py-2 rounded-lg border border-border-strong bg-surface text-xs font-semibold text-ink hover:bg-surface-muted transition-colors"
            >
              Reset Filter
            </button>
          ) : null}

          <Link
            href="/usul-tempat"
            className="md:hidden inline-flex items-center justify-center gap-1.5 min-h-11 px-3.5 py-2 rounded-lg bg-brand-ink text-white text-xs font-semibold hover:bg-brand-ink-hover transition-colors"
          >
            <PlusIcon size={15} />
            <span>Usulkan Tempat Makan</span>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-6 space-y-1.5">
          <label
            htmlFor="place-search"
            className="block text-xs font-semibold text-ink"
          >
            Cari tempat atau menu
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted">
              <SearchIcon size={17} />
            </span>
            <input
              id="place-search"
              type="search"
              value={filters.search ?? ""}
              onChange={(e) => onFiltersChange({ search: e.target.value })}
              placeholder="Cari warung, menu, atau kawasan..."
              className="w-full min-h-11 pl-10 pr-3.5 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink placeholder:text-ink-muted"
            />
          </div>
        </div>

        <div className="md:col-span-3 space-y-1.5">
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
            className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm font-mono tabular-nums text-ink placeholder:text-ink-muted placeholder:font-sans"
          />
        </div>

        <div className="md:col-span-3 space-y-1.5">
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
            className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold text-ink">
          Budget maksimal dan kondisi warung
        </p>
        <div className="flex flex-wrap items-center gap-2">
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
                className={`min-h-11 px-3.5 py-2 rounded-full border text-xs sm:text-sm transition-colors ${
                  active
                    ? "bg-brand-soft border-brand-ink text-status-sepi font-semibold"
                    : "bg-surface border-border-strong text-ink hover:bg-surface-muted font-medium"
                }`}
              >
                {preset.label}
              </button>
            );
          })}

          <button
            type="button"
            aria-pressed={Boolean(filters.quietNow)}
            onClick={() => onFiltersChange({ quietNow: !filters.quietNow })}
            className={`inline-flex items-center gap-1.5 min-h-11 px-3.5 py-2 rounded-full border text-xs sm:text-sm transition-colors ${
              filters.quietNow
                ? "bg-brand-soft border-brand-ink text-status-sepi font-semibold"
                : "bg-surface border-border-strong text-ink hover:bg-surface-muted font-medium"
            }`}
          >
            <CrowdIcon size={16} />
            <span>Sepi Sekarang</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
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
            className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink"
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
            className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink"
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
            className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink"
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
            className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink"
          >
            <option value="">Semua rating</option>
            <option value="avg:3.5">Rata-rata &gt;= 3.5</option>
            <option value="avg:4">Rata-rata &gt;= 4.0</option>
            <option value="portion:4">Porsi &gt;= 4.0</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
        <p className="text-xs text-ink-muted leading-relaxed">{gpsMessage}</p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={gpsStatus === "requesting"}
            onClick={onRequestGps}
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

          {gpsStatus === "gps" ? (
            <button
              type="button"
              onClick={onResetGps}
              className="inline-flex items-center justify-center min-h-11 px-3 py-2 rounded-lg border border-border-strong bg-surface text-xs font-medium text-ink hover:bg-surface-muted transition-colors"
            >
              Pakai Bundaran Undip
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
