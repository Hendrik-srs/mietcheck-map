"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";

const NAV_LINKS = [
  { href: "/karte", label: "Karte", short: "Karte" },
  { href: "/check", label: "Fairness-Check", short: "Check" },
  { href: "/bezirke", label: "Bezirke", short: "Bezirke" },
  { href: "/quellen", label: "Quellen", short: "Quellen" },
];

/**
 * Primary navigation. The active pill is one shared element that glides
 * between links (motion `layoutId`), so changing page reads as movement
 * rather than a hard swap.
 */
export function SiteNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Hauptnavigation" className="flex items-center gap-0.5 sm:gap-1">
      {NAV_LINKS.map(({ href, label, short }) => {
        const active =
          pathname === href ||
          pathname.startsWith(`${href}/`) ||
          (href === "/bezirke" && pathname.startsWith("/bezirk/"));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`relative rounded-full px-2.5 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors sm:px-3.5 sm:text-sm ${
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
            } ${href === "/bezirke" ? "hidden min-[420px]:block" : ""}`}
          >
            {active && (
              <motion.span
                layoutId="nav-pill"
                className="absolute inset-0 -z-10 rounded-full bg-foreground/[0.07] ring-1 ring-foreground/10"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
            <span className="hidden sm:inline">{label}</span>
            <span className="sm:hidden">{short}</span>
          </Link>
        );
      })}
    </nav>
  );
}
