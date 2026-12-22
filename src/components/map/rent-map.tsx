"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";

import { CITY_IDS, isCityId, type CityId } from "@/lib/cities";
import type { CityMapData } from "@/lib/data/city-map";

// MapLibre touches `window` at import time — defer to client-only render.
const MapInner = dynamic(() => import("./rent-map-inner"), { ssr: false });

/** Map data per city, filled in as the files arrive. */
export type CityMaps = Partial<Record<CityId, CityMapData>>;

/**
 * Loads the map library and the city data side by side, underneath a
 * server-rendered opening picture. The picture shows Germany exactly where
 * MapLibre will draw it, so when the real map is ready it simply replaces
 * the drawing and starts moving.
 */
export function RentMap({ poster }: { poster: ReactNode }) {
  const webgl = useSyncExternalStore(noSubscription, supportsWebGL, () => true);
  const [maps, setMaps] = useState<CityMaps>({});
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [posterGone, setPosterGone] = useState(false);
  const onReady = useCallback(() => setReady(true), []);

  useEffect(() => {
    const controller = new AbortController();
    for (const city of CITY_IDS) {
      fetch(`/api/karte/${city}`, { signal: controller.signal })
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json() as Promise<CityMapData>;
        })
        .then((data) => setMaps((prev) => ({ ...prev, [city]: data })))
        .catch((error) => {
          if (controller.signal.aborted) return;
          console.error("[karte]", city, error);
          setFailed(true);
        });
    }
    return () => controller.abort();
  }, []);

  if (!webgl) {
    return (
      <>
        <div className="absolute inset-0 opacity-40" aria-hidden>
          {poster}
        </div>
        <div className="surface absolute top-1/2 left-1/2 z-10 w-[min(26rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 p-6">
          <p className="font-semibold">Dieser Browser kann die Karte nicht zeichnen.</p>
          <p className="mt-2 text-sm text-pretty text-muted-foreground">
            Sie braucht WebGL, und das ist hier abgeschaltet oder nicht vorhanden. Alle Werte
            gibt es auch ohne Karte:
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Link href="/bezirke" className="inline-flex h-10 items-center rounded-full bg-foreground px-5 text-sm font-medium text-background">
              Berlin
            </Link>
            <Link href="/regensburg" className="inline-flex h-10 items-center rounded-full bg-foreground px-5 text-sm font-medium text-background">
              Regensburg
            </Link>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <div
        className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}
      >
        <MapInner maps={maps} onReady={onReady} initialCity={requestedCity} />
      </div>
      {!posterGone && (
        <div
          className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-0" : ""}`}
          onTransitionEnd={() => setPosterGone(true)}
          data-leaving={ready || undefined}
          data-testid="map-poster"
          aria-hidden
        >
          {poster}
        </div>
      )}
      {failed && (
        <p
          role="alert"
          className="glass-strong absolute top-20 left-1/2 z-30 w-max max-w-[90%] -translate-x-1/2 rounded-full border border-border px-4 py-2 text-sm shadow-md"
        >
          Ein Teil der Mietdaten ließ sich nicht laden. Bitte die Seite neu laden.
        </p>
      )}
    </>
  );
}

const noSubscription = () => () => {};

let webglSupport: boolean | undefined;

/** Asked once: every probe creates a graphics context. */
function supportsWebGL(): boolean {
  if (webglSupport === undefined) {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    webglSupport = gl != null;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return webglSupport;
}

/** `?stadt=regensburg` opens the map on that city. */
function requestedCity(): CityId {
  const stadt = new URLSearchParams(window.location.search).get("stadt");
  return isCityId(stadt) ? stadt : "berlin";
}
