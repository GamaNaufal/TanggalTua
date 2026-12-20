"use client";

import { useEffect, useState } from "react";
import { BowlIcon } from "@/components/ui/Icons";

const SPLASH_STORAGE_KEY = "tanggaltua_splash_seen";
const SPLASH_HOLD_MS = 760;
const SPLASH_EXIT_MS = 320;

export function PageSplash() {
  const [phase, setPhase] = useState<"hidden" | "visible" | "exiting">("hidden");

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      return;
    }

    try {
      if (window.sessionStorage.getItem(SPLASH_STORAGE_KEY) === "1") {
        return;
      }
      window.sessionStorage.setItem(SPLASH_STORAGE_KEY, "1");
    } catch {
      // sessionStorage can be blocked in strict privacy contexts; still run once.
    }

    let exitTimer: number | null = null;
    let hideTimer: number | null = null;

    const startTimer = window.setTimeout(() => {
      setPhase("visible");
      exitTimer = window.setTimeout(() => {
        setPhase("exiting");
        hideTimer = window.setTimeout(() => {
          setPhase("hidden");
        }, SPLASH_EXIT_MS);
      }, SPLASH_HOLD_MS);
    }, 0);

    return () => {
      window.clearTimeout(startTimer);
      if (exitTimer !== null) window.clearTimeout(exitTimer);
      if (hideTimer !== null) window.clearTimeout(hideTimer);
    };
  }, []);

  if (phase === "hidden") {
    return null;
  }

  return (
    <div
      data-testid="page-splash"
      aria-hidden="true"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-forest-depths px-6 transition-all duration-300 ease-out pointer-events-none ${
        phase === "exiting"
          ? "opacity-0 -translate-y-2"
          : "opacity-100 translate-y-0"
      }`}
    >
      <div className="flex flex-col items-center gap-5 w-full max-w-xs">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 rounded-2xl bg-electric-sprout text-forest-depths flex items-center justify-center">
            <BowlIcon size={26} />
          </span>
          <div className="flex flex-col leading-tight">
            <span className="text-2xl font-bold tracking-tight text-pure-white">
              TanggalTua
            </span>
            <span className="text-xs font-medium text-mist-green">
              Makan hemat di Undip Tembalang
            </span>
          </div>
        </div>

        <div className="w-full h-1.5 rounded-full bg-moss-shadow overflow-hidden">
          <div className="h-full w-full rounded-full bg-electric-sprout tt-splash-bar" />
        </div>

        <p className="text-xs font-medium text-mist-green">
          Menyiapkan harga dan kepadatan terbaru...
        </p>
      </div>
    </div>
  );
}
