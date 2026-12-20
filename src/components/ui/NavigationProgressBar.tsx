"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export function NavigationProgressBar() {
  const pathname = usePathname();
  const prevPathRef = useRef<string | null>(pathname);
  const [navTick, setNavTick] = useState(0);

  useEffect(() => {
    if (prevPathRef.current === pathname) {
      return;
    }
    prevPathRef.current = pathname;

    const frameTimer = window.setTimeout(() => {
      setNavTick((n) => n + 1);
    }, 0);

    return () => {
      window.clearTimeout(frameTimer);
    };
  }, [pathname]);

  if (navTick === 0) {
    return null;
  }

  return (
    <div
      key={navTick}
      data-testid="navigation-progress-bar"
      aria-hidden="true"
      className="fixed top-0 inset-x-0 z-[90] h-[3px] pointer-events-none"
    >
      <div className="h-full w-full bg-electric-sprout tt-nav-bar" />
    </div>
  );
}
