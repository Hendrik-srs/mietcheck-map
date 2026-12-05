"use client";

import { useSyncExternalStore } from "react";

/**
 * Subscribes to a CSS media query. Server snapshot is `false`, so layouts
 * keyed on it render their mobile variant first and upgrade after
 * hydration — never the other way round.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
