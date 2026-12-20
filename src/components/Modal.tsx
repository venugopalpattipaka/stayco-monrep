import { CloseIcon } from "@/components/icons";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export type ModalProps = {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  size?: "sm" | "md" | "lg" | "xl" | "full";
  fullScreen?: boolean;
  topBar?: ReactNode;
  hideHeader?: boolean;
  compact?: boolean;
  closeOnBackdrop?: boolean;
  disableBodyScroll?: boolean;
  className?: string;
};

export function Modal({
  title,
  description,
  onClose,
  children,
  wide = false,
  size,
  fullScreen = false,
  topBar,
  hideHeader = false,
  compact = false,
  closeOnBackdrop = true,
  disableBodyScroll = false,
  className,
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

  // Size mapping with compact, mobile-friendly max-widths
  const sizeClass = size
    ? {
        sm: "max-w-sm",
        md: "max-w-md",
        lg: "max-w-lg",
        xl: "max-w-2xl lg:max-w-3xl",
        full: "max-w-5xl",
      }[size]
    : wide
      ? "max-w-2xl lg:max-w-3xl"
      : "max-w-md sm:max-w-lg";

  const modalContent = (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[rgba(10,18,35,0.6)] p-2 sm:p-4 backdrop-blur-xs overscroll-contain"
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
        className={cn(
          "w-full bg-white shadow-[0_20px_60px_rgba(10,18,35,0.25)] flex flex-col overflow-hidden transition-all duration-200",
          fullScreen
            ? "fixed inset-0 h-[100dvh] w-full max-w-[100vw] rounded-none overflow-hidden"
            : cn(
                "max-h-[calc(100dvh-1rem)] sm:max-h-[88dvh] rounded-2xl sm:rounded-3xl",
                sizeClass,
              ),
          compact ? "p-3 sm:p-5" : "p-4 sm:p-6",
          className,
        )}
        onClick={(event) => event.stopPropagation()}
      >
        {topBar}
        {!hideHeader && (
          <div
            className={cn(
              "flex shrink-0 items-start justify-between gap-3 border-b border-slate-100/80 pb-3",
              topBar || compact ? "mb-2" : "mb-4",
            )}
          >
            <div className="min-w-0 flex-1 pr-2">
              <h2
                id="modal-title"
                className={cn(
                  "font-display font-bold text-[var(--color-navy)] leading-snug break-words",
                  topBar ? "text-lg sm:text-xl" : compact ? "text-lg sm:text-xl" : "text-xl sm:text-2xl",
                )}
              >
                {title}
              </h2>
              {description ? (
                <p
                  id="modal-description"
                  className="mt-1 text-xs sm:text-sm leading-relaxed text-[var(--color-muted-text)] break-words"
                >
                  {description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="focus-ring flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full border border-[var(--color-border)] text-[var(--color-navy)] transition hover:bg-[var(--color-surface)] active:scale-95 cursor-pointer"
              aria-label="Close dialog"
            >
              <CloseIcon />
            </button>
          </div>
        )}
        <div
          className={cn(
            "flex-1 min-h-0 min-w-0 w-full",
            disableBodyScroll
              ? "flex flex-col overflow-hidden"
              : "overflow-y-auto overflow-x-hidden overscroll-contain pr-1",
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );

  if (typeof document !== "undefined") {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}

export default Modal;
