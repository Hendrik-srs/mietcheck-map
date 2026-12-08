"use client";

import { useEffect, useState } from "react";
import type { StyleSpecification } from "maplibre-gl";

const STYLES = {
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
} as const;

/** Longer than that and people stare at a still picture. */
const TIMEOUT_MS = 4000;

/**
 * Bare canvas for when the tile server can't be reached — a company firewall
 * is enough. Our own outlines, colours and panels don't need it; only street
 * names and labels are missing.
 */
const bare = (isDark: boolean): StyleSpecification => ({
  version: 8,
  sources: {},
  layers: [
    { id: "background", type: "background", paint: { "background-color": isDark ? "#0c0c0c" : "#f2f3f0" } },
  ],
});

/**
 * The basemap style, fetched by us instead of by MapLibre: a style that
 * fails to load inside MapLibre leaves the map empty for good.
 */
export function useBasemap(isDark: boolean): StyleSpecification | null {
  const [loaded, setLoaded] = useState<{ isDark: boolean; style: StyleSpecification } | null>(null);

  useEffect(() => {
    let current = true;
    fetch(isDark ? STYLES.dark : STYLES.light, { signal: AbortSignal.timeout(TIMEOUT_MS) })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<StyleSpecification>;
      })
      .catch((error) => {
        console.warn("[karte] basemap unavailable, drawing without it:", error);
        return bare(isDark);
      })
      .then((style) => {
        if (current) setLoaded({ isDark, style });
      });
    return () => {
      current = false;
    };
  }, [isDark]);

  // While the other theme's style loads, keep showing the current one.
  return loaded?.style ?? null;
}
