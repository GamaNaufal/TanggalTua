import Link from "next/link";
import type { ReactNode } from "react";
import { AlertIcon, BowlIcon, RefreshIcon } from "./Icons";

export interface LoadingStateProps {
  message?: string;
  description?: string;
  minHeightClass?: string;
  className?: string;
}

export function LoadingState({
  message = "Memuat data...",
  description,
  minHeightClass = "min-h-44",
  className = "",
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`bg-surface border border-border rounded-xl p-6 flex flex-col items-center justify-center text-center gap-3 ${minHeightClass} ${className}`.trim()}
    >
      <div className="w-11 h-11 rounded-lg bg-brand-soft text-status-sepi flex items-center justify-center">
        <RefreshIcon size={20} className="motion-safe:animate-spin" />
      </div>
      <div className="space-y-1 max-w-md">
        <p className="text-sm font-semibold text-ink">{message}</p>
        {description ? (
          <p className="text-xs text-ink-muted leading-relaxed">{description}</p>
        ) : null}
      </div>
      <div className="w-full max-w-xs space-y-2 pt-1" aria-hidden="true">
        <div className="h-2.5 w-3/4 mx-auto rounded-sm bg-surface-muted border border-border" />
        <div className="h-2.5 w-1/2 mx-auto rounded-sm bg-surface-muted border border-border" />
      </div>
    </div>
  );
}

export interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  actionHref?: string;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  icon?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  actionHref,
  secondaryActionLabel,
  onSecondaryAction,
  icon,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={`bg-surface border border-border rounded-xl p-6 text-center flex flex-col items-center justify-center gap-3 min-h-44 ${className}`.trim()}
    >
      <div className="w-12 h-12 rounded-lg bg-surface-muted border border-border text-ink-muted flex items-center justify-center">
        {icon ?? <BowlIcon size={22} />}
      </div>
      <div className="space-y-1 max-w-md">
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        <p className="text-sm text-ink-muted leading-relaxed">{description}</p>
      </div>
      {(actionLabel && (actionHref || onAction)) ||
      (secondaryActionLabel && onSecondaryAction) ? (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {actionLabel && actionHref ? (
            <Link
              href={actionHref}
              className="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-lg bg-brand-ink text-white text-sm font-semibold hover:bg-brand-ink-hover active:bg-brand-ink-hover transition-colors"
            >
              {actionLabel}
            </Link>
          ) : actionLabel && onAction ? (
            <button
              type="button"
              onClick={onAction}
              className="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-lg bg-brand-ink text-white text-sm font-semibold hover:bg-brand-ink-hover active:bg-brand-ink-hover transition-colors"
            >
              {actionLabel}
            </button>
          ) : null}
          {secondaryActionLabel && onSecondaryAction ? (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-lg bg-surface border border-border-strong text-ink text-sm font-medium hover:bg-surface-muted transition-colors"
            >
              {secondaryActionLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
  secondaryHref?: string;
  secondaryLabel?: string;
  className?: string;
}

export function ErrorState({
  title = "Gagal memuat data",
  message,
  retryLabel = "Coba Lagi",
  onRetry,
  secondaryHref,
  secondaryLabel,
  className = "",
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={`bg-surface border border-status-ramai/30 rounded-xl p-6 flex flex-col items-center justify-center text-center gap-3 min-h-44 ${className}`.trim()}
    >
      <div className="w-11 h-11 rounded-lg bg-status-ramai-bg text-status-ramai flex items-center justify-center">
        <AlertIcon size={22} />
      </div>
      <div className="space-y-1 max-w-md">
        <h2 className="text-base font-semibold text-status-ramai">{title}</h2>
        <p className="text-sm text-ink leading-relaxed">{message}</p>
      </div>
      {onRetry || (secondaryHref && secondaryLabel) ? (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center justify-center gap-2 min-h-11 px-4 py-2 rounded-lg bg-brand-ink text-white text-sm font-semibold hover:bg-brand-ink-hover active:bg-brand-ink-hover transition-colors"
            >
              <RefreshIcon size={16} />
              <span>{retryLabel}</span>
            </button>
          ) : null}
          {secondaryHref && secondaryLabel ? (
            <Link
              href={secondaryHref}
              className="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-lg bg-surface border border-border-strong text-ink text-sm font-medium hover:bg-surface-muted transition-colors"
            >
              {secondaryLabel}
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
