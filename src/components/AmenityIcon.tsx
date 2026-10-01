const paths: Record<string, string> = {
  pool: "M3 18q3-3 6 0t6 0t6 0M3 22q3-3 6 0t6 0t6 0M7 15V5a2 2 0 0 1 4 0M15 15V5a2 2 0 0 1 4 0M7 8h8M7 12h8",
  wifi: "M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0M8 16a6 6 0 0 1 8 0M12 20h.01",
  parking: "M4 3h16v18H4zM10 17V7h3a3 3 0 0 1 0 6h-3",
  kitchen: "M5 3v6q0 3 3 3V3M8 12v9M17 21V3q-4 3-4 10h4",
  ac: "M12 2v20M3 7l18 10M3 17L21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1-1-4M18 19l-1-4 4-1M3 14l4 1-1 4M18 5l-1 4 4 1",
  bonfire: "M12 2c1 6 7 7 7 13a7 7 0 0 1-14 0c0-3 2-5 4-7 0 4 2 5 3 5 2-3 1-6 0-11Z",
  garden: "M12 22V12M12 16C4 16 3 10 3 5c7 0 9 4 9 11ZM12 12c0-7 4-9 9-9 0 7-3 9-9 9Z",
};

export default function AmenityIcon({ name }: { name: string }) {
  const key = name.toLowerCase().replace(/[\s-]/g, "");
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[key === "airconditioning" ? "ac" : key] ?? "m5 12 4 4L19 6"} />
    </svg>
  );
}
