"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AreaPriceChart } from "@/components/dashboard/AreaPriceChart";
import { BestUnderBudget } from "@/components/dashboard/BestUnderBudget";
import { PriceTrendChart } from "@/components/dashboard/PriceTrendChart";
import { CrowdHeatmapGrid } from "@/components/places/CrowdHeatmapGrid";
import { AppShell } from "@/components/shell/AppShell";
import { PlusIcon, SlidersIcon } from "@/components/ui/Icons";
import { RevealOnScroll } from "@/components/ui/RevealOnScroll";
import { ErrorState, LoadingState } from "@/components/ui/StateFeedback";
import { TEMBALANG_ZONES } from "@/lib/domain/constants";
import type {
  AreaPriceStat,
  BudgetRecommendation,
  HeatmapCell,
  TembalangZone,
} from "@/lib/domain/types";
import {
  repositories,
  type AnalyticsTimeRange,
  type PriceTrendsResult,
} from "@/lib/repositories";

const PERIOD_OPTIONS: readonly { value: AnalyticsTimeRange; label: string }[] = [
  { value: "30d", label: "30 Hari" },
  { value: "90d", label: "90 Hari" },
  { value: "all", label: "Semua" },
] as const;

export default function DashboardPage() {
  const [range, setRange] = useState<AnalyticsTimeRange>("90d");
  const [selectedZone, setSelectedZone] = useState<TembalangZone | null>(null);
  const [maxBudget, setMaxBudget] = useState<number>(15000);

  const [areaStats, setAreaStats] = useState<AreaPriceStat[]>([]);
  const [areaLoading, setAreaLoading] = useState<boolean>(true);
  const [areaError, setAreaError] = useState<string | null>(null);
  const [areaTick, setAreaTick] = useState<number>(0);

  const [heatmap, setHeatmap] = useState<{
    cells: HeatmapCell[];
    quietestHours: number[];
  } | null>(null);
  const [heatmapLoading, setHeatmapLoading] = useState<boolean>(true);
  const [heatmapError, setHeatmapError] = useState<string | null>(null);
  const [heatmapTick, setHeatmapTick] = useState<number>(0);

  const [trends, setTrends] = useState<PriceTrendsResult | null>(null);
  const [trendsLoading, setTrendsLoading] = useState<boolean>(true);
  const [trendsError, setTrendsError] = useState<string | null>(null);
  const [trendsTick, setTrendsTick] = useState<number>(0);

  const [budgetItems, setBudgetItems] = useState<BudgetRecommendation[] | null>(
    null
  );
  const [budgetLoading, setBudgetLoading] = useState<boolean>(true);
  const [budgetError, setBudgetError] = useState<string | null>(null);
  const [budgetTick, setBudgetTick] = useState<number>(0);

  useEffect(() => {
    let active = true;

    async function loadAreaStats() {
      setAreaLoading(true);
      setAreaError(null);
      try {
        const data = await repositories.analytics.getAreaPriceStats({
          range,
          zone: selectedZone,
        });
        if (active) {
          setAreaStats(data);
        }
      } catch (err) {
        if (active) {
          setAreaError(
            err instanceof Error
              ? err.message
              : "Gagal memuat statistik rata-rata harga per kawasan."
          );
        }
      } finally {
        if (active) {
          setAreaLoading(false);
        }
      }
    }

    void loadAreaStats();
    return () => {
      active = false;
    };
  }, [range, selectedZone, areaTick]);

  useEffect(() => {
    let active = true;

    async function loadHeatmap() {
      setHeatmapLoading(true);
      setHeatmapError(null);
      try {
        const data = await repositories.analytics.getGlobalHeatmap({
          range,
          zone: selectedZone,
        });
        if (active) {
          setHeatmap(data);
        }
      } catch (err) {
        if (active) {
          setHeatmapError(
            err instanceof Error
              ? err.message
              : "Gagal memuat heatmap jam ramai Tembalang."
          );
        }
      } finally {
        if (active) {
          setHeatmapLoading(false);
        }
      }
    }

    void loadHeatmap();
    return () => {
      active = false;
    };
  }, [range, selectedZone, heatmapTick]);

  useEffect(() => {
    let active = true;

    async function loadPriceTrends() {
      setTrendsLoading(true);
      setTrendsError(null);
      try {
        const data = await repositories.analytics.getPriceTrends(
          range,
          selectedZone
        );
        if (active) {
          setTrends(data);
        }
      } catch (err) {
        if (active) {
          setTrendsError(
            err instanceof Error
              ? err.message
              : "Gagal memuat tren kenaikan harga menu."
          );
        }
      } finally {
        if (active) {
          setTrendsLoading(false);
        }
      }
    }

    void loadPriceTrends();
    return () => {
      active = false;
    };
  }, [range, selectedZone, trendsTick]);

  useEffect(() => {
    let active = true;

    async function loadBestUnderBudget() {
      setBudgetLoading(true);
      setBudgetError(null);
      try {
        const data = await repositories.analytics.getBestUnderBudget(
          maxBudget,
          {
            zone: selectedZone,
            limit: 10,
          }
        );
        if (active) {
          setBudgetItems(data);
        }
      } catch (err) {
        if (active) {
          setBudgetError(
            err instanceof Error
              ? err.message
              : "Gagal memuat rekomendasi makan sesuai budget."
          );
        }
      } finally {
        if (active) {
          setBudgetLoading(false);
        }
      }
    }

    void loadBestUnderBudget();
    return () => {
      active = false;
    };
  }, [maxBudget, selectedZone, budgetTick]);

  const hasCustomFilter = range !== "90d" || selectedZone !== null;

  function handleResetDashboardFilters() {
    setRange("90d");
    setSelectedZone(null);
  }

  return (
    <AppShell maxWidth="default">
      <div className="space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <h1 className="text-[clamp(1.5rem,1.2rem+1.1vw,2.125rem)] font-bold tracking-[-0.025em] text-ink leading-tight">
              Dashboard Analitik{" "}
              <span className="font-serif italic font-normal text-brand-ink tracking-normal">
                Kuliner Tembalang
              </span>
            </h1>
            <p className="text-sm text-ink-muted leading-relaxed max-w-2xl">
              Pantau perbandingan harga antar kawasan, jam makan paling sepi,
              tren perubahan harga menu, dan pilihan hemat terbaik sekitar Undip
              tanpa perlu masuk akun.
            </p>
          </div>

          <Link
            href="/usul-tempat"
            className="inline-flex items-center justify-center gap-1.5 min-h-11 px-5 py-2.5 rounded-full bg-brand text-forest-depths text-sm font-bold hover:bg-brand-hover transition-colors shrink-0"
          >
            <PlusIcon size={16} />
            <span>Usulkan Tempat Makan</span>
          </Link>
        </header>

        <section
          aria-label="Filter dashboard analitik"
          className="bg-surface border border-border rounded-3xl p-4 sm:p-6 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-ink">
              <SlidersIcon size={17} className="text-brand-ink" />
              <span>Filter Periode &amp; Kawasan</span>
            </div>

            {hasCustomFilter ? (
              <button
                type="button"
                onClick={handleResetDashboardFilters}
                className="inline-flex items-center justify-center min-h-11 px-3.5 py-2 rounded-lg border border-border-strong bg-surface text-xs font-semibold text-ink hover:bg-surface-muted transition-colors"
              >
                Reset Filter
              </button>
            ) : null}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-ink">Rentang waktu data</p>
              <div
                role="group"
                aria-label="Filter rentang waktu"
                className="flex flex-wrap gap-2"
              >
                {PERIOD_OPTIONS.map((opt) => {
                  const active = range === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setRange(opt.value)}
                      className={`min-h-11 px-4 py-2 rounded-full border text-xs sm:text-sm transition-colors ${
                        active
                          ? "bg-forest-depths border-forest-depths text-electric-sprout font-bold"
                          : "bg-surface border-border-strong text-ink hover:bg-brand-soft font-medium"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sm:w-64 space-y-1.5">
              <label
                htmlFor="dashboard-zone-filter"
                className="block text-xs font-semibold text-ink"
              >
                Kawasan Tembalang
              </label>
              <select
                id="dashboard-zone-filter"
                value={selectedZone ?? ""}
                onChange={(e) =>
                  setSelectedZone(
                    e.target.value ? (e.target.value as TembalangZone) : null
                  )
                }
                className="w-full min-h-11 px-3.5 py-2 rounded-xl border border-border-strong bg-surface text-sm text-ink"
              >
                <option value="">Semua</option>
                {TEMBALANG_ZONES.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        <RevealOnScroll>
          <AreaPriceChart
            stats={areaStats}
            loading={areaLoading}
            error={areaError}
            selectedZone={selectedZone}
            onRetry={() => setAreaTick((n) => n + 1)}
            onResetFilters={handleResetDashboardFilters}
          />
        </RevealOnScroll>

        <RevealOnScroll delayMs={50}>
          {heatmapLoading && heatmap === null ? (
            <LoadingState
              minHeightClass="min-h-60"
              message="Memuat heatmap jam ramai seluruh Tembalang..."
              description="Mengagregasi laporan kepadatan per hari dan jam operasional (06:00 - 23:00 WIB)."
            />
          ) : heatmapError ? (
            <ErrorState
              message={heatmapError}
              onRetry={() => setHeatmapTick((n) => n + 1)}
            />
          ) : heatmap ? (
            <CrowdHeatmapGrid
              cells={heatmap.cells}
              quietestHours={heatmap.quietestHours}
              title="Heatmap Jam Ramai Seluruh Tembalang"
              description="Jam berapa warung sekitar Undip Tembalang paling sepi dan paling ramai sepanjang minggu (06:00 - 23:00 WIB)?"
            />
          ) : null}
        </RevealOnScroll>

        <RevealOnScroll delayMs={60}>
          <PriceTrendChart
            trends={trends}
            loading={trendsLoading}
            error={trendsError}
            onRetry={() => setTrendsTick((n) => n + 1)}
            onResetFilters={handleResetDashboardFilters}
          />
        </RevealOnScroll>

        <RevealOnScroll delayMs={60}>
          <BestUnderBudget
            maxBudget={maxBudget}
            items={budgetItems}
            loading={budgetLoading}
            error={budgetError}
            onMaxBudgetChange={setMaxBudget}
            onRetry={() => setBudgetTick((n) => n + 1)}
          />
        </RevealOnScroll>
      </div>
    </AppShell>
  );
}
