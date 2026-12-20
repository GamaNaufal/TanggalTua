import { BowlIcon } from "@/components/ui/Icons";

export default function AppLoading() {
  return (
    <main
      id="main-content"
      role="status"
      aria-live="polite"
      className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-10 flex items-center justify-center min-h-[55vh]"
    >
      <div className="inline-flex items-center gap-3 rounded-full bg-surface border border-border px-5 py-3 shadow-card-hover">
        <span className="w-8 h-8 rounded-full bg-forest-depths text-electric-sprout flex items-center justify-center shrink-0">
          <BowlIcon size={16} />
        </span>
        <span className="text-sm font-semibold text-ink">
          Memuat halaman...
        </span>
      </div>
    </main>
  );
}
