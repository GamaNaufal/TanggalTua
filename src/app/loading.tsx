import { BowlIcon } from "@/components/ui/Icons";

export default function AppLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen bg-surface-muted text-ink px-4 sm:px-6 py-8"
    >
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="inline-flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-forest-depths text-electric-sprout flex items-center justify-center">
              <BowlIcon size={19} />
            </span>
            <span className="text-base font-bold text-ink">TanggalTua</span>
          </div>
          <span className="text-xs font-medium text-ink-muted">
            Memuat halaman...
          </span>
        </div>

        <div className="rounded-[28px] bg-forest-depths p-6 sm:p-10 space-y-4">
          <div className="h-8 w-3/4 max-w-md rounded-xl bg-moss-shadow tt-skeleton" />
          <div className="h-4 w-2/3 max-w-sm rounded-lg bg-moss-shadow tt-skeleton" />
          <div className="h-12 w-full max-w-xl rounded-full bg-pure-white/20 tt-skeleton" />
        </div>

        <div className="flex gap-2 overflow-hidden" aria-hidden="true">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-11 w-28 rounded-full bg-surface border border-border tt-skeleton shrink-0"
            />
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-hidden="true">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-3xl bg-surface border border-border p-5 space-y-4"
            >
              <div className="space-y-2">
                <div className="h-3 w-36 rounded-md bg-surface-muted tt-skeleton" />
                <div className="h-5 w-2/3 rounded-lg bg-surface-muted tt-skeleton" />
                <div className="h-3 w-1/2 rounded-md bg-surface-muted tt-skeleton" />
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-border">
                <div className="h-6 w-28 rounded-full bg-brand-soft tt-skeleton" />
                <div className="h-6 w-24 rounded-lg bg-surface-muted tt-skeleton" />
              </div>
              <div className="h-11 w-full rounded-full bg-surface-muted tt-skeleton" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
