import { CloseIcon } from "@/components/icons";
import { useEffect, useRef, type ReactNode } from "react";

type ModalProps = {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  fullScreen?: boolean;
  topBar?: ReactNode;
  hideHeader?: boolean;
  compact?: boolean;
  closeOnBackdrop?: boolean;
};

export function Modal({
  title,
  description,
  onClose,
  children,
  wide = false,
  fullScreen = false,
  topBar,
  hideHeader = false,
  compact = false,
  closeOnBackdrop = true,
}: ModalProps) {
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.focus();
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const elements = Array.from(
        dialog.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
        ) ?? [],
      ).filter((item) => !item.closest("fieldset:disabled"));
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (!first) {
        event.preventDefault();
        return;
      }
      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === dialog.current)
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", trapFocus);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", trapFocus);
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(10,18,35,0.6)] p-4 backdrop-blur-sm"
      role="presentation"
      onClick={() => {
        if (closeOnBackdrop) onClose();
      }}
    >
      <div
        role="dialog"
        ref={dialog}
        tabIndex={-1}
        aria-modal="true"
        aria-labelledby="modal-title"
        aria-describedby={description ? "modal-description" : undefined}
        className={`${fullScreen ? "fixed inset-0 flex h-[100dvh] flex-col overflow-hidden" : `max-h-[90vh] overflow-y-auto ${wide ? "max-w-6xl" : "max-w-2xl"} rounded-[24px]`} w-full bg-white shadow-[0_30px_100px_rgba(10,18,35,0.3)] ${compact ? "p-3 sm:p-4" : "p-4 sm:p-5"}`}
        onClick={(event) => event.stopPropagation()}
      >
        {topBar}
        {!hideHeader && (
          <div
            className={`${topBar || compact ? "mb-3" : "mb-6"} flex shrink-0 items-start justify-between gap-4`}
          >
            <div>
              <h2
                id="modal-title"
                className={`font-display ${topBar ? "text-xl sm:text-2xl" : compact ? "text-2xl sm:text-3xl" : "text-3xl"} text-[var(--color-navy)]`}
              >
                {title}
              </h2>
              {description ? (
                <p
                  id="modal-description"
                  className="mt-2 max-w-xl text-sm leading-7 text-[var(--color-muted-text)]"
                >
                  {description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="focus-ring rounded-full border border-[var(--color-border)] p-2 text-[var(--color-navy)] transition hover:bg-[var(--color-surface)]"
              aria-label="Close dialog"
            >
              <CloseIcon />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
