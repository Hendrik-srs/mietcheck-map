"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";

/** `from`: narrowest screen the link fits on; the footer always has all. */
const NAV_LINKS = [
  { href: "/karte", label: "Karte", short: "Karte", from: "" },
  { href: "/check", label: "Fairness-Check", short: "Check", from: "" },
  { href: "/bezirke", label: "Berlin", short: "Berlin", from: "" },
  { href: "/regensburg", label: "Regensburg", short: "Regensburg", from: "" },
  { href: "/quellen", label: "Quellen", short: "Quellen", from: "hidden md:block" },
  { href: "/projekt", label: "Projekt", short: "Projekt", from: "hidden md:block" },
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
      {NAV_LINKS.map(({ href, label, short, from }) => {
        const active =
          pathname === href ||
          pathname.startsWith(`${href}/`) ||
          (href === "/bezirke" && pathname.startsWith("/bezirk/"));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`relative rounded-full px-1.5 py-1.5 text-xs font-medium min-[360px]:px-2 min-[360px]:text-[13px] min-[400px]:px-2.5 whitespace-nowrap transition-colors sm:px-3.5 sm:text-sm ${
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
            } ${from}`}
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
