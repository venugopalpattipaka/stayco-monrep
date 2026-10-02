import type { ReactNode } from "react";

type FormFieldProps = {
  id: string;
  label: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
};

export function FormField({ id, label, hint, required, children }: FormFieldProps) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium text-[var(--color-navy)]">
        {label}
        {required ? <span aria-hidden="true" className="ml-1 text-red-700">*</span> : null}
      </label>
      {children}
      {hint ? <p className="text-xs text-[var(--color-muted-text)]">{hint}</p> : null}
    </div>
  );
}
