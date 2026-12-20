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

interface PillRect {
  x: number;
  width: number;
  href: string;
}

// Persist last measured pill geometry across Next.js App Router mounts so the
// active indicator glides smoothly from the previous tab instead of snapping.
let lastDesktopPill: PillRect | null = null;
let lastMobilePill: PillRect | null = null;

function useSlidingIndicator(
  activeHref: string,
  navKey: string,
  isMobile: boolean
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Map<string, HTMLAnchorElement>>(new Map());
  const cachedRef = isMobile ? lastMobilePill : lastDesktopPill;

  const [pill, setPill] = useState<PillRect | null>(() => cachedRef);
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

      const next: PillRect = {
        x: Math.round((itemRect.left - containerRect.left) * 10) / 10,
        width: Math.round(itemRect.width * 10) / 10,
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
      // Paint from previous tab position first, then transition smoothly to target.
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
    return () => {
      window.removeEventListener("resize", handleResize);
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

  const hasMeasuredPill = pill !== null && pill.width > 0;

  return (
    <nav
      aria-label="Navigasi utama desktop"
      className="hidden md:flex items-center rounded-full bg-surface border border-border p-1"
    >
      <div ref={containerRef} className="relative flex items-center gap-1">
        {hasMeasuredPill && effectiveActiveHref ? (
          <span
            data-testid="desktop-sliding-pill"
            aria-hidden="true"
            className={`absolute top-0 bottom-0 left-0 rounded-full bg-forest-depths pointer-events-none ${
              animate ? "tt-sliding-pill" : ""
            }`}
            style={{
              width: `${pill.width}px`,
              transform: `translate3d(${pill.x}px, 0, 0)`,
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

  const hasMeasuredPill = pill !== null && pill.width > 0;

  return (
    <nav
      aria-label="Navigasi utama seluler"
      className="md:hidden fixed inset-x-0 bottom-0 z-30 bg-surface border-t border-border shadow-sheet pb-[env(safe-area-inset-bottom)]"
    >
      <div
        ref={containerRef}
        className="relative grid grid-cols-4 gap-1 px-2.5 py-1.5"
      >
        {hasMeasuredPill && effectiveActiveHref ? (
          <span
            data-testid="mobile-sliding-pill"
            aria-hidden="true"
            className={`absolute top-1.5 left-0 h-7 rounded-full bg-forest-depths pointer-events-none ${
              animate ? "tt-sliding-pill" : ""
            }`}
            style={{
              width: `${Math.max(48, Math.min(64, pill.width - 16))}px`,
              transform: `translate3d(${
                pill.x +
                (pill.width - Math.max(48, Math.min(64, pill.width - 16))) / 2
              }px, 0, 0)`,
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
              className={`relative z-10 min-h-11 min-w-11 px-1 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-xs transition-colors duration-200 ${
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
