"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";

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
