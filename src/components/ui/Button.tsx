import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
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
  ...props
}: ButtonProps) {
  const baseStyles =
    "focus-ring inline-flex items-center justify-center font-semibold transition active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none disabled:active:scale-100";

  const sizeStyles = {
    sm: "px-3 py-1.5 text-xs rounded-full gap-1.5",
    md: "px-5 py-2.5 text-sm rounded-full gap-2",
    lg: "px-7 py-3.5 text-base rounded-full gap-2.5",
  }[size];

  const variantStyles = {
    primary:
      "bg-[var(--color-navy)] text-white hover:bg-[var(--color-navy-light)] shadow-sm",
    secondary:
      "bg-[var(--color-amber-bright)] text-[var(--color-navy)] hover:bg-[var(--color-amber-dark)] font-bold",
    outline:
      "border border-[var(--color-border-strong)] bg-white text-[var(--color-navy)] hover:bg-[var(--color-surface)]",
    ghost:
      "text-[var(--color-navy)] hover:bg-[var(--color-surface)]",
    danger:
      "bg-red-600 text-white hover:bg-red-700 shadow-sm",
  }[variant];

  return (
    <button
      className={cn(baseStyles, sizeStyles, variantStyles, className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
      ) : (
        leftIcon
      )}
      <span>{children}</span>
      {!loading && rightIcon}
    </button>
  );
}

export default Button;

