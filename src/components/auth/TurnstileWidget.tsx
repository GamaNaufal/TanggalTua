"use client";

import { useEffect, useRef, useState } from "react";

const TURNSTILE_SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileRenderOptions {
  sitekey: string;
  theme?: "light" | "dark" | "auto";
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => void;
  "timeout-callback"?: () => void;
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export interface TurnstileWidgetProps {
  siteKey: string;
  onTokenChange: (token: string | null) => void;
  resetSignal: number;
}

export function TurnstileWidget({
  siteKey,
  onTokenChange,
  resetSignal,
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenChangeRef = useRef(onTokenChange);
  const prevResetSignalRef = useRef(resetSignal);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    onTokenChangeRef.current = onTokenChange;
  }, [onTokenChange]);

  useEffect(() => {
    let disposed = false;
    let scriptElement: HTMLScriptElement | null = null;

    function renderWidget() {
      if (disposed || !containerRef.current || !window.turnstile) {
        return;
      }
      if (widgetIdRef.current !== null) {
        return;
      }
      setLoadError(false);
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        theme: "light",
        callback: (token) => {
          if (!disposed) {
            onTokenChangeRef.current(token);
          }
        },
        "expired-callback": () => {
          if (!disposed) {
            onTokenChangeRef.current(null);
          }
        },
        "error-callback": () => {
          if (!disposed) {
            onTokenChangeRef.current(null);
          }
        },
        "timeout-callback": () => {
          if (!disposed) {
            onTokenChangeRef.current(null);
          }
        },
      });
    }

    function handleLoad() {
      renderWidget();
    }

    function handleError() {
      scriptElement?.remove();
      scriptElement = null;
      if (!disposed) {
        setLoadError(true);
        onTokenChangeRef.current(null);
      }
    }

    if (window.turnstile) {
      renderWidget();
    } else {
      scriptElement = document.querySelector<HTMLScriptElement>(
        `script[src="${TURNSTILE_SCRIPT_SRC}"]`
      );
      if (!scriptElement) {
        scriptElement = document.createElement("script");
        scriptElement.src = TURNSTILE_SCRIPT_SRC;
        scriptElement.async = true;
        scriptElement.defer = true;
        document.head.appendChild(scriptElement);
      }
      scriptElement.addEventListener("load", handleLoad);
      scriptElement.addEventListener("error", handleError);
    }

    return () => {
      disposed = true;
      if (scriptElement) {
        scriptElement.removeEventListener("load", handleLoad);
        scriptElement.removeEventListener("error", handleError);
      }
      if (widgetIdRef.current !== null && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
      }
      widgetIdRef.current = null;
    };
  }, [siteKey]);

  useEffect(() => {
    if (prevResetSignalRef.current === resetSignal) {
      return;
    }
    prevResetSignalRef.current = resetSignal;
    onTokenChangeRef.current(null);
    if (widgetIdRef.current !== null && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
    }
  }, [resetSignal]);

  return (
    <div role="group" aria-label="Verifikasi keamanan" className="space-y-1.5">
      <div
        ref={containerRef}
        data-testid="turnstile-widget"
        className="min-h-[65px] w-full flex items-center"
      />
      {loadError ? (
        <p role="alert" className="text-xs font-medium text-status-ramai">
          Verifikasi keamanan gagal dimuat. Muat ulang halaman lalu coba lagi.
        </p>
      ) : null}
    </div>
  );
}
