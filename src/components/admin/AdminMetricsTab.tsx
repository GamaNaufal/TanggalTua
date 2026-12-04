"use client";

import { ChartBarIcon, CheckIcon } from "@/components/ui/Icons";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/StateFeedback";
import type { TrialMetrics } from "@/lib/domain/types";

export interface AdminMetricsTabProps {
  metrics: TrialMetrics | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

interface MetricCardSpec {
  id: string;
  title: string;
  value: number;
  target: number;
  scopeBadge: string;
  excludesSeed: boolean;
  description: string;
}

export function AdminMetricsTab({
  metrics,
  loading,
  error,
  onRetry,
}: AdminMetricsTabProps) {
  if (loading) {
    return (
      <LoadingState
        message="Memuat metrik uji coba..."
        description="Menghitung capaian tempat makan aktif, entri harga, ulasan, dan kontributor non-seed."
      />
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={onRetry} />;
  }

  if (!metrics) {
    return (
      <EmptyState
        title="Data metrik belum tersedia"
        description="Belum ada ringkasan metrik uji coba yang dapat ditampilkan."
        actionLabel="Muat Ulang Metrik"
        onAction={onRetry}
        icon={<ChartBarIcon size={22} />}
      />
    );
  }

  const cards: MetricCardSpec[] = [
    {
      id: "active-places",
      title: "Tempat Makan Aktif",
      value: metrics.activePlaces,
      target: 30,
      scopeBadge: "Termasuk Data Seed",
      excludesSeed: false,
      description:
        "Menghitung seluruh tempat makan berstatus aktif, termasuk data awal (isSeed) dan usulan komunitas yang telah disetujui.",
    },
    {
      id: "non-seed-prices",
      title: "Entri Harga Komunitas (Non-Seed)",
      value: metrics.nonSeedPriceEntries,
      target: 300,
      scopeBadge: "Non-Seed (Mengecualikan Seed)",
      excludesSeed: true,
      description:
        "Menghitung entri harga berstatus aktif dari kontributor nyata dengan mengecualikan data awal (isSeed).",
    },
    {
      id: "non-seed-reviews",
      title: "Ulasan Mahasiswa (Non-Seed)",
      value: metrics.nonSeedReviews,
      target: 100,
      scopeBadge: "Non-Seed (Mengecualikan Seed)",
      excludesSeed: true,
      description:
        "Menghitung ulasan berstatus aktif dari kontributor nyata dengan mengecualikan ulasan awal (isSeed).",
    },
    {
      id: "non-seed-users",
      title: "Kontributor Aktif (Non-Seed)",
      value: metrics.nonSeedActiveUsers,
      target: 30,
      scopeBadge: "Non-Seed (Mengecualikan Seed)",
      excludesSeed: true,
      description:
        "Menghitung akun unik tidak ditangguhkan yang mengirim harga, ulasan, kepadatan, atau usulan tempat non-seed.",
    },
  ];

  return (
    <section aria-label="Ringkasan Metrik Uji Coba KPI" className="space-y-4">
      <div className="bg-surface border border-border rounded-xl p-4 sm:p-5 space-y-1.5">
        <h2 className="text-base font-bold text-ink">
          Capaian Target Uji Coba Kampus (PRD KPI)
        </h2>
        <p className="text-xs text-ink-muted leading-relaxed">
          Pemantauan langsung terhadap target uji coba: 30 tempat makan aktif, 300 entri harga non-seed, 100 ulasan non-seed, dan 30 kontributor aktif non-seed. Baris awal (isSeed) secara eksplisit dikecualikan dari tiga metrik kontribusi agar progres komunitas terukur jujur.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {cards.map((card) => {
          const percent = Math.min(
            100,
            Math.round((card.value / card.target) * 100)
          );
          const reached = card.value >= card.target;
          const remaining = Math.max(0, card.target - card.value);

          return (
            <article
              key={card.id}
              className="bg-surface border border-border rounded-xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-ink">{card.title}</h3>
                  <span
                    className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${
                      card.excludesSeed
                        ? "bg-brand-soft text-status-sepi"
                        : "bg-surface-muted border border-border text-ink-muted"
                    }`}
                  >
                    {card.scopeBadge}
                  </span>
                </div>

                <div className="text-right">
                  <p className="text-xl font-bold font-mono tabular-nums text-ink">
                    {card.value} / {card.target}
                  </p>
                  <p className="text-xs font-mono tabular-nums font-semibold text-ink-muted">
                    {percent}%
                  </p>
                </div>
              </div>

              <div
                role="progressbar"
                aria-label={card.title}
                aria-valuemin={0}
                aria-valuemax={card.target}
                aria-valuenow={Math.min(card.value, card.target)}
                className="h-3 w-full rounded-sm bg-surface-muted border border-border overflow-hidden"
              >
                <div
                  className="h-full bg-brand-ink transition-[width] duration-150"
                  style={{ width: `${percent}%` }}
                />
              </div>

              <div className="flex items-center gap-1.5 text-xs font-semibold">
                {reached ? (
                  <span className="inline-flex items-center gap-1 text-status-sepi">
                    <CheckIcon size={14} />
                    <span>Target uji coba tercapai</span>
                  </span>
                ) : (
                  <span className="text-ink-muted font-mono tabular-nums">
                    Kurang {remaining} lagi menuju target {card.target}
                  </span>
                )}
              </div>

              <p className="text-xs text-ink-muted leading-relaxed">
                {card.description}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
