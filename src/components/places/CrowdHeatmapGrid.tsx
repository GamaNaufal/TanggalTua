import { ClockIcon, CrowdIcon } from "@/components/ui/Icons";
import { CROWD_CONFIG } from "@/lib/domain/constants";
import type { HeatmapCell } from "@/lib/domain/types";

export interface CrowdHeatmapGridProps {
  cells: HeatmapCell[];
  quietestHours: number[];
  title?: string;
  description?: string;
}

const HEATMAP_DAYS = [
  { dayOfWeek: 1, short: "Sen", full: "Senin" },
  { dayOfWeek: 2, short: "Sel", full: "Selasa" },
  { dayOfWeek: 3, short: "Rab", full: "Rabu" },
  { dayOfWeek: 4, short: "Kam", full: "Kamis" },
  { dayOfWeek: 5, short: "Jum", full: "Jumat" },
  { dayOfWeek: 6, short: "Sab", full: "Sabtu" },
  { dayOfWeek: 0, short: "Min", full: "Minggu" },
] as const;

const HEATMAP_HOURS = Array.from(
  { length: CROWD_CONFIG.hoursRange.end - CROWD_CONFIG.hoursRange.start + 1 },
  (_, index) => CROWD_CONFIG.hoursRange.start + index
);

interface HeatmapCellPresentation {
  code: string;
  label: string;
  className: string;
}

function getCellPresentation(cell: HeatmapCell | undefined): HeatmapCellPresentation {
  if (!cell || cell.avgLevel === null || cell.sampleCount === 0) {
    return {
      code: "-",
      label: "Belum ada data",
      className: "bg-surface-muted border-border text-ink-muted",
    };
  }

  const rounded = Math.round(cell.avgLevel * 100) / 100;
  if (rounded < CROWD_CONFIG.sepiMax) {
    return {
      code: "S",
      label: `Sepi (rata-rata ${rounded.toFixed(1)} dari ${cell.sampleCount} laporan)`,
      className: "bg-status-sepi-bg border-status-sepi/40 text-status-sepi font-semibold",
    };
  }

  if (rounded <= CROWD_CONFIG.sedangMax) {
    return {
      code: "Sd",
      label: `Sedang (rata-rata ${rounded.toFixed(1)} dari ${cell.sampleCount} laporan)`,
      className: "bg-status-sedang-bg border-status-sedang/40 text-status-sedang font-semibold",
    };
  }

  return {
    code: "R",
    label: `Ramai (rata-rata ${rounded.toFixed(1)} dari ${cell.sampleCount} laporan)`,
    className: "bg-status-ramai-bg border-status-ramai/40 text-status-ramai font-semibold",
  };
}

function formatHour(hour: number): string {
  return String(hour).padStart(2, "0");
}

export function CrowdHeatmapGrid({
  cells,
  quietestHours,
  title = "Pola Kepadatan per Jam (WIB)",
  description = "Ringkasan laporan kepadatan berdasarkan hari dan jam operasional (06:00 - 23:00 WIB).",
}: CrowdHeatmapGridProps) {
  const cellMap = new Map<string, HeatmapCell>();
  let totalSamples = 0;
  for (const cell of cells) {
    cellMap.set(`${cell.dayOfWeek}:${cell.hour}`, cell);
    totalSamples += cell.sampleCount;
  }

  const hasData = totalSamples > 0 && quietestHours.length > 0;

  return (
    <section
      aria-label={title}
      className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h2 className="text-[clamp(1.125rem,1.05rem+0.35vw,1.375rem)] font-bold text-ink flex items-center gap-2">
            <CrowdIcon size={20} className="text-brand-ink" />
            <span>{title}</span>
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
            {description}
          </p>
        </div>

        <ul
          aria-label="Legenda kepadatan heatmap"
          className="flex flex-wrap items-center gap-2 text-xs"
        >
          <li className="inline-flex items-center gap-1.5 rounded-md border border-status-sepi/40 bg-status-sepi-bg px-2 py-1 text-status-sepi font-semibold">
            <span className="font-mono">S</span>
            <span>Sepi</span>
          </li>
          <li className="inline-flex items-center gap-1.5 rounded-md border border-status-sedang/40 bg-status-sedang-bg px-2 py-1 text-status-sedang font-semibold">
            <span className="font-mono">Sd</span>
            <span>Sedang</span>
          </li>
          <li className="inline-flex items-center gap-1.5 rounded-md border border-status-ramai/40 bg-status-ramai-bg px-2 py-1 text-status-ramai font-semibold">
            <span className="font-mono">R</span>
            <span>Ramai</span>
          </li>
          <li className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-muted px-2 py-1 text-ink-muted font-medium">
            <span className="font-mono">-</span>
            <span>Kosong</span>
          </li>
        </ul>
      </div>

      {hasData ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface-muted px-3 py-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
            <ClockIcon size={15} className="text-status-sepi" />
            <span>Jam Paling Sepi:</span>
          </span>
          {quietestHours.map((hour) => (
            <span
              key={hour}
              className="inline-flex items-center rounded-md border border-status-sepi/30 bg-status-sepi-bg px-2.5 py-1 text-xs font-mono tabular-nums font-semibold text-status-sepi"
            >
              {formatHour(hour)}:00 WIB
            </span>
          ))}
        </div>
      ) : (
        <p className="rounded-lg border border-border bg-surface-muted px-3 py-2.5 text-xs text-ink-muted">
          Belum cukup data kepadatan untuk menampilkan rekomendasi jam paling sepi.
        </p>
      )}

      <p className="sm:hidden text-[11px] font-medium text-ink-muted">
        Geser tabel ke samping untuk melihat semua jam (06:00 - 23:00 WIB).
      </p>

      <div className="overflow-x-auto pb-1 -mx-1 px-1">
        <table className="w-full border-separate border-spacing-1 text-center">
          <caption className="sr-only">
            Tabel pola kepadatan per hari dan jam 06:00 sampai 23:00 WIB
          </caption>
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-20 bg-surface border-r border-border px-2 py-1 text-left text-xs font-semibold text-ink-muted min-w-[2.75rem]"
              >
                Hari
              </th>
              {HEATMAP_HOURS.map((hour) => (
                <th
                  key={hour}
                  scope="col"
                  className="px-1 py-1 text-[11px] font-mono tabular-nums font-medium text-ink-muted min-w-[2rem]"
                >
                  {formatHour(hour)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {HEATMAP_DAYS.map((day) => (
              <tr key={day.dayOfWeek}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-surface border-r border-border px-2 py-1 text-left text-xs font-semibold text-ink whitespace-nowrap"
                >
                  {day.short}
                </th>
                {HEATMAP_HOURS.map((hour) => {
                  const cell = cellMap.get(`${day.dayOfWeek}:${hour}`);
                  const meta = getCellPresentation(cell);
                  const hourStr = `${formatHour(hour)}:00`;
                  const cellTitle = `${day.full} pukul ${hourStr} WIB: ${meta.label}`;
                  return (
                    <td key={hour} className="p-0">
                      <div
                        data-testid="heatmap-cell"
                        title={cellTitle}
                        aria-label={cellTitle}
                        className={`h-7 min-w-[2rem] rounded-sm border flex items-center justify-center text-[11px] font-mono tabular-nums select-none ${meta.className}`}
                      >
                        {meta.code}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
