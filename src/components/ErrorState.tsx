type ErrorStateProps = {
  title: string;
  description: string;
  onRetry?: () => void;
};

export function ErrorState({ title, description, onRetry }: ErrorStateProps) {
  return (
    <div
      className="rounded-[24px] border border-[var(--color-error-soft)] bg-[var(--color-error-bg)] p-6 text-center"
      role="alert"
    >
      <h2 className="font-display text-3xl text-[var(--color-navy)]">{title}</h2>
      <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-[var(--color-muted-text)]">
        {description}
      </p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="focus-ring mt-6 inline-flex rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-medium text-white transition hover:bg-[var(--color-navy-light)]"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}
