type IconProps = {
  className?: string;
};

export function LogoMark() {
  return (
    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--color-navy)] text-[var(--color-cream)] shadow-[0_12px_28px_rgba(27,46,75,0.18)]">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
        <path
          d="M4 11.5L12 5L20 11.5V19H14.5V14H9.5V19H4V11.5Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

export function SearchIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="6" stroke="currentColor" strokeWidth="1.8" />
      <path d="M16 16L21 21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function BedIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path d="M3 12H21V18H3V12Z" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M3 12V9.5C3 8.67 3.67 8 4.5 8H9.5C10.33 8 11 8.67 11 9.5V12"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M11 12V10.5C11 9.67 11.67 9 12.5 9H18C19.1 9 20 9.9 20 11V12"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path d="M5 18V20M19 18V20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function BathIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M4 13H20V15C20 17.21 18.21 19 16 19H8C5.79 19 4 17.21 4 15V13Z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M8 13V7.5C8 6.12 9.12 5 10.5 5C11.88 5 13 6.12 13 7.5V8"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path d="M13 8H15.5C16.33 8 17 8.67 17 9.5V10" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

export function GuestsIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="9" cy="8" r="3" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="17" cy="10" r="2" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M4 19C4 16.79 6.24 15 9 15C11.76 15 14 16.79 14 19"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M14.5 18.5C14.7 17.1 16.11 16 17.8 16C19.48 16 20.9 17.1 21 18.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CloseIcon({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M6 6L18 18M18 6L6 18"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
