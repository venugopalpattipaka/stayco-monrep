import type { ReactNode } from "react";

type FormFieldProps = {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
};

export function FormField({ id, label, hint, children }: FormFieldProps) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium text-[var(--color-navy)]">
        {label}
      </label>
      {children}
      {hint ? <p className="text-xs text-[var(--color-muted-text)]">{hint}</p> : null}
    </div>
  );
}
