import { BowlIcon } from "@/components/ui/Icons";

export default function AppLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-[60vh] bg-surface-muted text-ink flex items-center justify-center px-4 py-16"
    >
      <div className="inline-flex items-center gap-3 rounded-full bg-surface border border-border px-5 py-3 shadow-card-hover">
        <span className="w-8 h-8 rounded-full bg-forest-depths text-electric-sprout flex items-center justify-center shrink-0">
          <BowlIcon size={16} />
        </span>
        <span className="text-sm font-semibold text-ink">
          Memuat halaman...
        </span>
      </div>
    </div>
  );
}
