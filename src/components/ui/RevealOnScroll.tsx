"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export interface RevealOnScrollProps {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}

export function RevealOnScroll({
  children,
  className = "",
  delayMs = 0,
}: RevealOnScrollProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(() => {
    if (typeof window === "undefined") {
      return true;
    }
    return typeof IntersectionObserver === "undefined";
  });

  useEffect(() => {
    const node = containerRef.current;
    if (!node || visible) {
      return;
    }

    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion || typeof IntersectionObserver === "undefined") {
      const timer = window.setTimeout(() => setVisible(true), 0);
      return () => window.clearTimeout(timer);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      {
        rootMargin: "0px 0px -32px 0px",
        threshold: 0.04,
      }
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [visible]);

  return (
    <div
      ref={containerRef}
      data-visible={visible ? "true" : "false"}
      className={`tt-reveal ${className}`.trim()}
      style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
    >
      {children}
    </div>
  );
}
