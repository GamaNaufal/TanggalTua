"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
  );
  return candidates.filter((el) => {
    if (
      el.hasAttribute("disabled") ||
      Boolean((el as HTMLButtonElement).disabled) ||
      Boolean(el.closest("fieldset[disabled]")) ||
      el.hasAttribute("hidden") ||
      el.tabIndex < 0
    ) {
      return false;
    }
    const hiddenAncestor = el.closest("[hidden], [aria-hidden='true'], [inert]");
    if (hiddenAncestor && container.contains(hiddenAncestor)) {
      return false;
    }
    const style = window.getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden";
  });
}

export interface ModalDialogProps {
  ariaLabel?: string;
  ariaLabelledBy?: string;
  maxWidthClass?: string;
  closeDisabled?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
  children: ReactNode;
}

export function ModalDialog({
  ariaLabel,
  ariaLabelledBy,
  maxWidthClass = "sm:max-w-lg",
  closeDisabled = false,
  initialFocusRef,
  onClose,
  children,
}: ModalDialogProps) {
  const onCloseRef = useRef(onClose);
  const closeDisabledRef = useRef(closeDisabled);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    closeDisabledRef.current = closeDisabled;
  }, [closeDisabled]);

  useEffect(() => {
    const previousFocus =
      typeof document !== "undefined"
        ? (document.activeElement as HTMLElement | null)
        : null;

    if (initialFocusRef?.current) {
      initialFocusRef.current.focus();
    } else {
      panelRef.current?.focus();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !closeDisabledRef.current) {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key === "Tab") {
        const panel = panelRef.current;
        if (!panel) {
          return;
        }

        const focusables = getFocusableElements(panel);
        if (focusables.length === 0) {
          event.preventDefault();
          panel.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (!active || !panel.contains(active) || active === panel) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
          return;
        }

        if (event.shiftKey) {
          if (active === first || !focusables.includes(active)) {
            event.preventDefault();
            last.focus();
          }
          return;
        }

        if (active === last || !focusables.includes(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (
        previousFocus &&
        previousFocus.isConnected &&
        typeof previousFocus.focus === "function"
      ) {
        previousFocus.focus();
      }
    };
    // Focus capture/restore runs strictly once per dialog mount/unmount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        aria-hidden="true"
        onClick={() => {
          if (!closeDisabledRef.current) {
            onCloseRef.current();
          }
        }}
        className="fixed inset-0 bg-ink/40"
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={`relative z-10 w-full ${maxWidthClass} max-h-[90vh] flex flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl border border-border bg-surface shadow-sheet`}
      >
        {children}
      </div>
    </div>
  );
}
