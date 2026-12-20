"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
} from "react";
import type { IconProps } from "@/components/ui/Icons";

export interface SlidingNavItem {
  href: string;
  label: string;
  Icon: ComponentType<IconProps>;
}

interface PillInsets {
  left: number;
  right: number;
  href: string;
}

// Keep last pill insets across renders/remounts as a graceful fallback.
let lastDesktopPill: PillInsets | null = null;
let lastMobilePill: PillInsets | null = null;

function useSlidingIndicator(
  activeHref: string,
  navKey: string,
  isMobile: boolean
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Map<string, HTMLAnchorElement>>(new Map());
  const cachedRef = isMobile ? lastMobilePill : lastDesktopPill;

  const [pill, setPill] = useState<PillInsets | null>(() => cachedRef);
  const [animate, setAnimate] = useState<boolean>(false);

  const setItemRef = useCallback(
    (href: string) => (el: HTMLAnchorElement | null) => {
      if (el) {
        itemRefs.current.set(href, el);
      } else {
        itemRefs.current.delete(href);
      }
    },
    []
  );

  const measureAndMove = useCallback(
    (targetHref: string, allowAnimate: boolean) => {
      const container = containerRef.current;
      const activeEl = itemRefs.current.get(targetHref);
      if (!container || !activeEl) {
        return;
      }

      const containerRect = container.getBoundingClientRect();
      const itemRect = activeEl.getBoundingClientRect();
      if (itemRect.width <= 0 || containerRect.width <= 0) {
        return;
      }

      let left = itemRect.left - containerRect.left;
      let width = itemRect.width;

      if (isMobile) {
        const compactWidth = Math.max(48, Math.min(64, width - 16));
        left = left + (width - compactWidth) / 2;
        width = compactWidth;
      }

      const roundedLeft = Math.max(0, Math.round(left * 10) / 10);
      const roundedRight = Math.max(
        0,
        Math.round((containerRect.width - (left + width)) * 10) / 10
      );

      const next: PillInsets = {
        left: roundedLeft,
        right: roundedRight,
        href: targetHref,
      };

      if (isMobile) {
        lastMobilePill = next;
      } else {
        lastDesktopPill = next;
      }

      setAnimate(allowAnimate);
      setPill(next);
    },
    [isMobile]
  );

  useLayoutEffect(() => {
    const prev = isMobile ? lastMobilePill : lastDesktopPill;
    if (prev && prev.href !== activeHref) {
      const rafId = window.requestAnimationFrame(() => {
        measureAndMove(activeHref, true);
      });
      return () => {
        window.cancelAnimationFrame(rafId);
      };
    }

    measureAndMove(activeHref, Boolean(prev));
  }, [activeHref, navKey, isMobile, measureAndMove]);

  useEffect(() => {
    const handleResize = () => {
      measureAndMove(activeHref, false);
    };
    window.addEventListener("resize", handleResize);

    const container = containerRef.current;
    let observer: ResizeObserver | null = null;
    if (container && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        measureAndMove(activeHref, false);
      });
      observer.observe(container);
    }

    return () => {
      window.removeEventListener("resize", handleResize);
      observer?.disconnect();
    };
  }, [activeHref, measureAndMove]);

  return { containerRef, setItemRef, pill, animate };
}

export interface SlidingNavProps {
  items: readonly SlidingNavItem[];
  currentPath: string;
  isRouteActive: (currentPath: string, href: string) => boolean;
}

export function DesktopSlidingNav({
  items,
  currentPath,
  isRouteActive,
}: SlidingNavProps) {
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const routeActiveHref =
    items.find((item) => isRouteActive(currentPath, item.href))?.href ?? "";
  const effectiveActiveHref = pendingHref ?? routeActiveHref;
  const navKey = items.map((i) => i.href).join("|");

  useEffect(() => {
    if (pendingHref && pendingHref === routeActiveHref) {
      const timer = window.setTimeout(() => setPendingHref(null), 0);
      return () => window.clearTimeout(timer);
    }
  }, [pendingHref, routeActiveHref]);

  const { containerRef, setItemRef, pill, animate } = useSlidingIndicator(
    effectiveActiveHref,
    navKey,
    false
  );

  const hasMeasuredPill = pill !== null;

  return (
    <nav
      aria-label="Navigasi utama desktop"
      className="hidden lg:flex items-center rounded-full bg-surface border border-border p-1 shrink-0"
    >
      <div ref={containerRef} className="relative flex items-center gap-1">
        {hasMeasuredPill && effectiveActiveHref ? (
          <span
            data-testid="desktop-sliding-pill"
            aria-hidden="true"
            className={`absolute inset-0 bg-forest-depths pointer-events-none ${
              animate ? "tt-sliding-pill" : ""
            }`}
            style={{
              clipPath: `inset(0px ${pill.right}px 0px ${pill.left}px round 9999px)`,
            }}
          />
        ) : null}

        {items.map(({ href, label, Icon }) => {
          const isRouteCurrent = isRouteActive(currentPath, href);
          const isVisuallyActive = effectiveActiveHref === href;
          const fallbackActiveClass =
            !hasMeasuredPill && isVisuallyActive
              ? "bg-forest-depths text-pure-white font-semibold"
              : "";

          return (
            <Link
              key={href}
              ref={setItemRef(href)}
              href={href}
              aria-current={isRouteCurrent ? "page" : undefined}
              onClick={() => {
                if (!isRouteCurrent) {
                  setPendingHref(href);
                }
              }}
              className={`relative z-10 inline-flex items-center gap-1.5 min-h-11 px-4 rounded-full text-sm transition-colors duration-200 whitespace-nowrap ${
                hasMeasuredPill
                  ? isVisuallyActive
                    ? "text-pure-white font-semibold"
                    : "text-ink-muted hover:text-ink font-medium"
                  : isVisuallyActive
                    ? fallbackActiveClass
                    : "text-ink-muted hover:text-ink hover:bg-surface-muted font-medium"
              }`}
            >
              <Icon
                size={16}
                className={`transition-colors duration-200 ${
                  isVisuallyActive ? "text-electric-sprout" : ""
                }`}
              />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function MobileSlidingNav({
  items,
  currentPath,
  isRouteActive,
}: SlidingNavProps) {
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const routeActiveHref =
    items.find((item) => isRouteActive(currentPath, item.href))?.href ?? "";
  const effectiveActiveHref = pendingHref ?? routeActiveHref;
  const navKey = items.map((i) => i.href).join("|");

  useEffect(() => {
    if (pendingHref && pendingHref === routeActiveHref) {
      const timer = window.setTimeout(() => setPendingHref(null), 0);
      return () => window.clearTimeout(timer);
    }
  }, [pendingHref, routeActiveHref]);

  const { containerRef, setItemRef, pill, animate } = useSlidingIndicator(
    effectiveActiveHref,
    navKey,
    true
  );

  const hasMeasuredPill = pill !== null;

  return (
    <nav
      aria-label="Navigasi utama seluler"
      className="lg:hidden fixed inset-x-0 bottom-0 z-30 bg-surface border-t border-border shadow-sheet pb-[env(safe-area-inset-bottom)]"
    >
      <div
        ref={containerRef}
        className="relative max-w-lg mx-auto grid grid-cols-4 gap-1 px-2.5 py-1.5"
      >
        {hasMeasuredPill && effectiveActiveHref ? (
          <span
            data-testid="mobile-sliding-pill"
            aria-hidden="true"
            className={`absolute top-1.5 inset-x-0 h-7 bg-forest-depths pointer-events-none ${
              animate ? "tt-sliding-pill" : ""
            }`}
            style={{
              clipPath: `inset(0px ${pill.right}px 0px ${pill.left}px round 9999px)`,
            }}
          />
        ) : null}

        {items.map(({ href, label, Icon }) => {
          const isRouteCurrent = isRouteActive(currentPath, href);
          const isVisuallyActive = effectiveActiveHref === href;

          return (
            <Link
              key={href}
              ref={setItemRef(href)}
              href={href}
              aria-current={isRouteCurrent ? "page" : undefined}
              onClick={() => {
                if (!isRouteCurrent) {
                  setPendingHref(href);
                }
              }}
              className={`relative z-10 min-h-11 min-w-0 px-1 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] sm:text-xs tracking-tight transition-colors duration-200 ${
                isVisuallyActive
                  ? "text-forest-depths font-bold"
                  : "text-ink-muted hover:text-ink font-medium"
              }`}
            >
              <span
                className={`inline-flex items-center justify-center w-12 h-7 rounded-full transition-colors duration-200 ${
                  !hasMeasuredPill && isVisuallyActive
                    ? "bg-forest-depths text-electric-sprout"
                    : isVisuallyActive
                      ? "text-electric-sprout"
                      : ""
                }`}
              >
                <Icon size={18} />
              </span>
              <span className="leading-none">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
