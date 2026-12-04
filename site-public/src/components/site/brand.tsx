import { cn } from "@/lib/utils";

export function Brand({ className }: { className?: string }) {
  return (
    <span className={cn("brand-lockup", className)} dir="ltr">
      <svg
        className="brand-symbol"
        viewBox="0 0 35 40"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M3 35 17.5 5 32 35M9 24h17"
          stroke="currentColor"
          strokeWidth="1.55"
        />
        <path
          d="M17.5 21v7m0 4v5"
          stroke="currentColor"
          strokeWidth="2.5"
          className="brand-line text-brand"
        />
      </svg>
      <span>
        <span className="brand-name">
          <span>AHMED</span>{" "}
          <span className="red-word">RED</span>{" "}
          <span>CARS</span>
        </span>{" "}
        <span className="brand-subtitle">LOCATION AUTOMOBILE · MAROC</span>
      </span>
    </span>
  );
}
