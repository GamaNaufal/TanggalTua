"use client";

import Link from "next/link";
import { useState } from "react";
import {
  formatRupiah,
  getVfmBadgePresentation,
} from "@/components/places/placePresentation";
import { BowlIcon } from "@/components/ui/Icons";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/StateFeedback";
import type { BudgetRecommendation } from "@/lib/domain/types";

export const DASHBOARD_BUDGET_PRESETS: readonly {
  label: string;
  value: number;
}[] = [
  { label: "Rp 10rb", value: 10000 },
  { label: "Rp 12rb", value: 12000 },
  { label: "Rp 15rb", value: 15000 },
  { label: "Rp 20rb", value: 20000 },
] as const;

export interface BestUnderBudgetProps {
  maxBudget: number;
  items: BudgetRecommendation[] | null;
  loading: boolean;
  error: string | null;
  onMaxBudgetChange: (nextBudget: number) => void;
  onRetry?: () => void;
}

export function BestUnderBudget({
  maxBudget,
  items,
  loading,
  error,
  onMaxBudgetChange,
  onRetry,
}: BestUnderBudgetProps) {
  const [customBudgetText, setCustomBudgetText] = useState("");

  function handleSelectPreset(value: number) {
    setCustomBudgetText("");
    onMaxBudgetChange(value);
  }

  function handleCustomInputChange(raw: string) {
    setCustomBudgetText(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed >= 1000) {
      onMaxBudgetChange(Math.round(parsed));
    }
  }

  function handleResetDefaultBudget() {
    setCustomBudgetText("");
    onMaxBudgetChange(15000);
  }

  return (
    <section
      aria-labelledby="best-budget-heading"
      className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <h2
            id="best-budget-heading"
            className="text-[clamp(1.125rem,1.05rem+0.35vw,1.375rem)] font-bold text-ink flex items-center gap-2"
          >
            <BowlIcon size={20} className="text-brand-ink" />
            <span>Makan Terbaik di Bawah Rp {maxBudget.toLocaleString("id-ID")}</span>
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
            Kombinasi menu utama dan tempat makan mana yang paling worth it di
            bawah batas budget ini?
          </p>
        </div>

        {loading && items !== null ? (
          <span
            role="status"
            aria-live="polite"
            className="text-xs font-medium text-ink-muted"
          >
            Memperbarui...
          </span>
        ) : null}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 rounded-lg border border-border bg-surface-muted p-3.5">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-ink">
            Pilih batas budget cepat
          </p>
          <div
            role="group"
            aria-label="Preset budget dashboard"
            className="flex flex-wrap gap-2"
          >
            {DASHBOARD_BUDGET_PRESETS.map((preset) => {
              const active =
                customBudgetText.trim() === "" && maxBudget === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectPreset(preset.value)}
                  className={`min-h-11 px-3.5 py-2 rounded-full border text-xs sm:text-sm font-mono tabular-nums transition-colors ${
                    active
                      ? "bg-forest-depths border-forest-depths text-electric-sprout font-bold"
                      : "bg-surface border-border-strong text-ink hover:bg-brand-soft font-medium"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="sm:w-52 space-y-1.5">
          <label
            htmlFor="dashboard-custom-budget"
            className="block text-xs font-semibold text-ink"
          >
            Budget kustom (Rp)
          </label>
          <input
            id="dashboard-custom-budget"
            type="number"
            inputMode="numeric"
            min={1000}
            step={500}
            value={customBudgetText}
            onChange={(e) => handleCustomInputChange(e.target.value)}
            placeholder="Contoh: 13000"
            className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm font-mono tabular-nums text-ink placeholder:text-ink-muted placeholder:font-sans"
          />
        </div>
      </div>

      {loading && items === null ? (
        <LoadingState
          minHeightClass="min-h-44"
          message="Menyusun rekomendasi makan terbaik..."
          description="Mengurutkan menu utama yang sesuai batas budget berdasarkan skor Worth It."
        />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : !items || items.length === 0 ? (
        <EmptyState
          title={`Belum ada menu utama di bawah ${formatRupiah(maxBudget)}`}
          description="Belum ada rekomendasi menu utama atau paket hemat yang cocok dengan budget dan kawasan ini. Naikkan batas budget atau pilih semua kawasan."
          actionLabel="Kembalikan ke Rp 15.000"
          onAction={handleResetDefaultBudget}
          icon={<BowlIcon size={22} />}
        />
      ) : (
        <ol
          aria-label="Rekomendasi makan terbaik sesuai budget"
          className="grid grid-cols-1 md:grid-cols-2 gap-3"
        >
          {items.map((item, index) => {
            const vfm = getVfmBadgePresentation(item.vfmScore, item.reviewCount);
            return (
              <li
                key={`${item.placeId}-${item.menuItemId}`}
                className="rounded-2xl border border-border bg-surface p-3.5 sm:p-4 flex flex-col justify-between gap-3 hover:border-pale-fern hover:shadow-card-hover transition-all"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 min-w-0">
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs font-medium text-ink-muted">
                      <span className="font-mono tabular-nums font-bold text-ink mr-1.5">
                        #{index + 1}
                      </span>
                      <span>
                        {item.category} · {item.zone}
                      </span>
                    </p>
                    <h3 className="text-sm sm:text-base font-bold text-ink leading-snug break-words">
                      {item.menuName}
                    </h3>
                    <p className="text-xs font-medium text-ink-muted break-words">
                      {item.placeName}
                    </p>
                  </div>

                  <div className="shrink-0 flex flex-row flex-wrap items-center sm:flex-col sm:items-end gap-2 sm:gap-1">
                    <span className="text-base font-bold font-mono tabular-nums text-ink">
                      {formatRupiah(item.price)}
                    </span>
                    {vfm.status === "scored" ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-bold ${
                          vfm.isHigh
                            ? "bg-brand text-forest-depths"
                            : "bg-brand-soft text-status-sepi"
                        }`}
                      >
                        <span>Worth It</span>
                        <span className="font-mono tabular-nums font-bold">
                          {vfm.score}/100
                        </span>
                      </span>
                    ) : (
                      <span
                        className={`inline-flex items-center rounded-md border border-border bg-surface-muted px-2 py-0.5 text-xs font-medium text-ink-muted ${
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

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
                  <span className="text-xs font-mono tabular-nums text-ink-muted">
                    {item.reviewCount} ulasan aktif
                  </span>
                  <Link
                    href={`/tempat/${item.placeId}`}
                    className="inline-flex items-center justify-center min-h-11 px-3.5 py-2 rounded-xl bg-brand-soft text-forest-depths text-xs sm:text-sm font-bold hover:bg-brand transition-colors"
                  >
                    Lihat Detail
                  </Link>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
