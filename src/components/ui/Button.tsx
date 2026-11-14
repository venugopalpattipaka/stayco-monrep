import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Tooltip } from "./Tooltip";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  disabledReason?: string;
  fullWidthOnMobile?: boolean;
}

export function Button({
  className,
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  leftIcon,
  rightIcon,
  children,
  disabledReason,
  fullWidthOnMobile = false,
  title,
  ...props
}: ButtonProps) {
  const baseStyles =
    "focus-ring inline-flex items-center justify-center font-semibold transition active:scale-[0.98] select-none text-center";

  const sizeStyles = {
    sm: "min-h-[36px] px-3 py-1.5 text-xs rounded-full gap-1.5",
    md: "min-h-[40px] sm:min-h-[44px] px-4 py-2 sm:px-5 sm:py-2.5 text-xs sm:text-sm rounded-full gap-2",
    lg: "min-h-[44px] sm:min-h-[48px] px-5 py-2.5 sm:px-7 sm:py-3.5 text-sm sm:text-base rounded-full gap-2.5",
  }[size];

  const variantStyles = {
    primary:
      "bg-[var(--color-navy)] text-white hover:bg-[var(--color-navy-light)] shadow-xs",
    secondary:
      "bg-[var(--color-amber-bright)] text-[var(--color-navy)] hover:bg-[var(--color-amber-dark)] font-bold shadow-xs",
    outline:
      "border border-[var(--color-border-strong)] bg-white text-[var(--color-navy)] hover:bg-[var(--color-surface)]",
    ghost:
      "text-[var(--color-navy)] hover:bg-[var(--color-surface)]",
    danger:
      "bg-red-600 text-white hover:bg-red-700 shadow-xs",
  }[variant];

  const isDisabled = disabled || loading;
  const tooltipText = disabled && disabledReason ? disabledReason : title;

  const buttonElement = (
    <button
      className={cn(
        baseStyles,
        sizeStyles,
        variantStyles,
        fullWidthOnMobile && "w-full sm:w-auto",
        isDisabled && "opacity-50 cursor-not-allowed active:scale-100",
        className,
      )}
      disabled={isDisabled}
      aria-busy={loading ? "true" : undefined}
      title={tooltipText}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
      ) : (
        leftIcon
      )}
      <span className="truncate">{children}</span>
      {!loading && rightIcon}
    </button>
  );

  if (disabled && disabledReason) {
    return (
      <Tooltip content={disabledReason} className={fullWidthOnMobile ? "w-full sm:w-auto" : undefined}>
        {buttonElement}
      </Tooltip>
    );
  }

  return buttonElement;
}

export default Button;
