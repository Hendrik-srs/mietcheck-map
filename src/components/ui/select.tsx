import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";

/**
 * The native select, dressed like the other fields. Keeps what browsers do
 * best — keyboard, type-ahead, the wheel on phones — and replaces only the
 * closed state, which every browser draws differently.
 */
export function Select({ className = "", children, ...props }: ComponentProps<"select">) {
  return (
    <span className="relative block">
      <select
        {...props}
        className={`h-11 w-full cursor-pointer appearance-none truncate rounded-xl border border-input bg-card pr-10 pl-3.5 text-[15px] font-normal transition-colors outline-none hover:border-foreground/30 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 ${className}`}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
    </span>
  );
}
