"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import Link from "next/link";
import { animate, AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Layer,
  Map,
  Source,
  type MapLayerMouseEvent,
  type MapRef,
} from "react-map-gl/maplibre";
import type maplibregl from "maplibre-gl";
import type { FeatureCollection, Geometry, Point } from "geojson";

import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { CITIES, CITY_IDS, inBounds, type CityId } from "@/lib/cities";
import germanyStates from "@/lib/data/germany-states.json";
import { ringsOf } from "@/lib/geo-projection";
import { valueAt } from "@/lib/timeline";
import { useMediaQuery } from "@/lib/use-media-query";
import { useIsDarkTheme } from "@/lib/use-theme";
import { cityLayers, DISTRICT_ZOOM, districtLayers, stateLayers } from "./map-layers";
import {
  DetailPanel,
  DistrictDetails,
  EUR2,
  HoverTooltip,
  RankingPanel,
  RankingToggle,
  RegionSwitcher,
  SnapshotBar,
  StateDetails,
  TimelineBar,
  type Region,
} from "./map-panels";
import { BERLIN_STATE_ID, GERMANY_VIEW } from "./map-view";
import type { CityMaps } from "./rent-map";
import { useBasemap } from "./use-basemap";

/**
 * The one interactive map.
 *
 * Federal states for national context, the districts of each covered city
 * for the data — plus a timeline where a city has one. Moving the timeline
 * doesn't touch the GeoJSON: each district's rent for the (fractional) year
 * is written into MapLibre feature state on every animation frame, so
 * colours morph smoothly between years at GPU cost only. Ranking, tooltip
 * and detail panel read the same per-year series, so every surface on
 * screen shows the same moment.
 */

const REGIONS: Region[] = [
  ...CITY_IDS.map((id) => ({ id, name: CITIES[id].name, pending: false })),
  { id: "hamburg", name: "Hamburg", pending: true },
  { id: "muenchen", name: "München", pending: true },
  { id: "koeln", name: "Köln", pending: true },
];

const PLAY_STEP_MS = 1100;
const TWEEN_S = 0.75;

/** Enter the map at the latest this long after the style is there. */
const ARRIVE_AFTER_MS = 3500;

/** Required by the tile provider and the OpenStreetMap licence. */
const CREDITS = [
  { name: "OpenFreeMap", url: "https://openfreemap.org" },
  { name: "OpenMapTiles", url: "https://www.openmaptiles.org/" },
  { name: "OpenStreetMap", url: "https://www.openstreetmap.org/copyright" },
];

interface StateProperties {
  id: string;
  name: string;
  labelLon: number | null;
  labelLat: number | null;
}

/** GeoJSON sources this component owns, as opposed to the basemap's. */
const OUR_SOURCE_IDS = new Set(["states", "state-labels", "districts", "district-labels", "cities"]);

/** Cities that need a marker on the country view (Berlin is its own state). */
const CITY_POINTS: FeatureCollection<Point, { id: string; name: string }> = {
  type: "FeatureCollection",
  features: CITY_IDS.filter((id) => id !== "berlin").map((id) => ({
    type: "Feature",
    geometry: { type: "Point", coordinates: [CITIES[id].center.lon, CITIES[id].center.lat] },
    properties: { id, name: CITIES[id].name },
  })),
};

/**
 * Turns off the basemap's own state names, which sit in the same zoom
 * range as ours. The layer id differs per style (`label_state` in
 * positron, `place_state` in dark), so match by pattern.
 */
function hideBasemapStateLabels(map: maplibregl.Map): void {
  try {
    for (const layer of map.getStyle()?.layers ?? []) {
      if (layer.type !== "symbol") continue;
      const source = "source" in layer ? layer.source : undefined;
      if (typeof source === "string" && OUR_SOURCE_IDS.has(source)) continue;
      if (/state/i.test(layer.id)) map.setLayoutProperty(layer.id, "visibility", "none");
    }
  } catch {
    // Style not ready yet; onStyleData fires again once it is.
  }
}

function boundsOf(geometry: Geometry): [[number, number], [number, number]] {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const ring of ringsOf(geometry)) {
    for (const [lon, lat] of ring) {
      if (lon < minLon) minLon = lon;
      if (lat < minLat) minLat = lat;
      if (lon > maxLon) maxLon = lon;
      if (lat > maxLat) maxLat = lat;
    }
  }
  return [
    [minLon, minLat],
    [maxLon, maxLat],
  ];
}

type Selection = { kind: "district"; id: string } | { kind: "state"; id: string; name: string } | null;

export default function RentMapInner({
  maps,
  onReady,
  initialCity,
}: {
  maps: CityMaps;
  onReady: () => void;
  initialCity: () => CityId;
}) {
  const mapRef = useRef<MapRef>(null);
  const isDark = useIsDarkTheme();
  const basemap = useBasemap(isDark);
  const desktop = useMediaQuery("(min-width: 1024px)");

  // ── Data ───────────────────────────────────────────────────────────────
  const districts = useMemo(
    () => CITY_IDS.flatMap((city) => (maps[city]?.districts ?? []).map((d) => ({ ...d, city }))),
    [maps],
  );
  const byId = useMemo(() => new globalThis.Map(districts.map((d) => [d.id, d])), [districts]);

  /** Only Berlin has a history; other cities show their single year. */
  const berlinYears = useMemo(() => maps.berlin?.years ?? [], [maps.berlin]);
  const firstYear = berlinYears[0] ?? 2012;
  const lastYear = berlinYears[berlinYears.length - 1] ?? 2025;

  const districtShapes = useMemo<FeatureCollection<Geometry>>(
    () => ({
      type: "FeatureCollection",
      features: districts.map((d) => ({
        type: "Feature",
        geometry: d.geometry,
        properties: {
          id: d.id,
          city: d.city,
          // First paint, before any feature state is written.
          rent_median: d.values[Math.max(...Object.keys(d.values).map(Number))] ?? null,
        },
      })),
    }),
    [districts],
  );

  // ── View state ─────────────────────────────────────────────────────────
  const [city, setCity] = useState<CityId>(initialCity);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  // Only the threshold is state: following the zoom itself would re-render
  // every panel on every frame of a camera flight.
  const [showDistricts, setShowDistricts] = useState(false);
  const [overview, setOverview] = useState(true);
  const [hovered, setHovered] = useState<string | null>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [selection, setSelection] = useState<Selection>(null);
  const [rankingOpen, setRankingOpen] = useState(true);

  const berlinYear = selectedYear ?? lastYear;
  const cityYears = maps[city]?.years ?? [];
  const hasTimeline = cityYears.length > 1;
  const year = hasTimeline ? berlinYear : (cityYears[0] ?? lastYear);
  const selectedId = selection?.kind === "district" ? selection.id : null;

  // Refs mirror state for the imperative feature-state writer.
  const tRef = useRef<number | null>(null);
  const hoveredRef = useRef<string | null>(null);
  const selectedRef = useRef<string | null>(null);

  /** Writes rent/hover/selected into MapLibre feature state. */
  const applyFeatureState = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map || !map.isStyleLoaded()) return;
    const t = tRef.current;
    try {
      if (map.getSource("districts")) {
        for (const d of districts) {
          map.setFeatureState(
            { source: "districts", id: d.id },
            {
              rent: d.city === "berlin" && t != null ? valueAt(d.values, t) : undefined,
              hover: d.id === hoveredRef.current,
              selected: d.id === selectedRef.current,
            },
          );
        }
      }
      if (map.getSource("states") && maps.berlin && t != null) {
        map.setFeatureState(
          { source: "states", id: BERLIN_STATE_ID },
          { rent: valueAt(maps.berlin.mean, t) },
        );
      }
    } catch {
      // Source mid-reload after a style swap; onSourceData re-applies.
    }
  }, [districts, maps.berlin]);

  // Tween the fractional year whenever the integer year changes.
  useEffect(() => {
    if (berlinYears.length === 0) return;
    const controls = animate(tRef.current ?? berlinYear, berlinYear, {
      duration: TWEEN_S,
      ease: [0.45, 0, 0.2, 1],
      onUpdate: (v) => {
        tRef.current = v;
        applyFeatureState();
      },
    });
    return () => controls.stop();
  }, [berlinYear, berlinYears.length, applyFeatureState]);

  useEffect(() => {
    hoveredRef.current = hovered;
    selectedRef.current = selectedId;
    applyFeatureState();
  }, [hovered, selectedId, applyFeatureState]);

  // ── Camera ────────────────────────────────────────────────────────────
  const flyToCity = useCallback((id: CityId) => {
    const { center, zoom } = CITIES[id];
    setCity(id);
    setOverview(false);
    mapRef.current?.flyTo({ center: [center.lon, center.lat], zoom, duration: 1800, essential: true });
  }, []);

  const flyToGermany = useCallback(() => {
    setOverview(true);
    setSelection(null);
    mapRef.current?.flyTo({ ...GERMANY_VIEW, duration: 1600, essential: true });
  }, []);

  const focusDistrict = useCallback(
    (id: string) => {
      const district = byId.get(id);
      if (!district) return;
      setSelection({ kind: "district", id });
      mapRef.current?.fitBounds(boundsOf(district.geometry), {
        padding: desktop
          ? { top: 100, bottom: 160, left: rankingOpen ? 340 : 80, right: 420 }
          : { top: 90, bottom: 380, left: 30, right: 30 },
        duration: 1200,
        maxZoom: district.city === "berlin" ? 11.2 : 13,
        essential: true,
      });
    },
    [byId, desktop, rankingOpen],
  );

  /** Panels follow the city on screen, also when someone pans there. */
  const followCamera = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    const { lat, lng } = map.getCenter();
    const here = CITY_IDS.find((id) => inBounds(id, lat, lng));
    if (map.getZoom() >= DISTRICT_ZOOM && here) {
      setCity(here);
      setOverview(false);
    }
  }, []);

  /**
   * Hands over from the still picture and flies in: a short, deliberate move
   * from the country view into the city shows both levels in the first two
   * seconds. MapLibre's `load` waits for every tile on screen, so on a slow
   * line the timer gets there first.
   */
  const arrived = useRef(false);
  const arrive = useCallback(() => {
    if (arrived.current) return;
    arrived.current = true;
    onReady();
    window.setTimeout(() => {
      if (!selectedRef.current) flyToCity(initialCity());
    }, 900);
  }, [onReady, flyToCity, initialCity]);

  const hasBasemap = basemap != null;
  useEffect(() => {
    if (!hasBasemap) return;
    const timer = window.setTimeout(arrive, ARRIVE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [hasBasemap, arrive]);

  // Playback: one year per step. "Playing" ends by itself at the last year
  // — derived, so no effect has to flip it back.
  const isPlaying = playing && hasTimeline && berlinYear < lastYear;
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(
      () => setSelectedYear((y) => Math.min(lastYear, (y ?? lastYear) + 1)),
      PLAY_STEP_MS,
    );
    return () => window.clearInterval(timer);
  }, [isPlaying, lastYear]);

  const togglePlay = () => {
    if (isPlaying) return setPlaying(false);
    if (berlinYear >= lastYear) setSelectedYear(firstYear);
    // Playback only reads as a story when the districts are visible.
    if (!showDistricts) flyToCity("berlin");
    setPlaying(true);
  };

  // ── Derived per-year values ───────────────────────────────────────────
  const ranking = useMemo(
    () =>
      districts
        .filter((d) => d.city === city && d.values[year] != null)
        .map((d) => ({ id: d.id, name: d.name, value: d.values[year] }))
        .sort((a, b) => b.value - a.value),
    [districts, city, year],
  );
  const rankOf = (id: string) => {
    const index = ranking.findIndex((d) => d.id === id);
    return index < 0 ? null : index + 1;
  };

  const statesData = useMemo(() => {
    const source = germanyStates as FeatureCollection<Geometry, StateProperties>;
    return {
      type: "FeatureCollection" as const,
      features: source.features.map((f) => ({
        ...f,
        properties: {
          ...f.properties,
          rent_median: f.properties.id === BERLIN_STATE_ID ? (maps.berlin?.mean[lastYear] ?? null) : null,
        },
      })),
    };
  }, [maps.berlin, lastYear]);

  const stateLabelPoints = useMemo<FeatureCollection<Point, { name: string }>>(
    () => ({
      type: "FeatureCollection",
      features: statesData.features.flatMap((f) => {
        const { labelLon, labelLat, name } = f.properties;
        if (labelLon == null || labelLat == null) return [];
        return [
          {
            type: "Feature" as const,
            geometry: { type: "Point" as const, coordinates: [labelLon, labelLat] },
            properties: { name },
          },
        ];
      }),
    }),
    [statesData],
  );

  // Labels carry the value of the selected year as a second line.
  const labelPoints = useMemo<FeatureCollection<Point, { name: string; value: string }>>(
    () => ({
      type: "FeatureCollection",
      features: districts.map((d) => {
        const value = d.city === "berlin" ? d.values[berlinYear] : Object.values(d.values)[0];
        return {
          type: "Feature",
          geometry: { type: "Point", coordinates: d.label },
          properties: {
            // Long double names break after the dash instead of running on.
            name: d.name.replaceAll("–", "–​"),
            value: value != null ? `${EUR2.format(value)} €` : "",
          },
        };
      }),
    }),
    [districts, berlinYear],
  );

  const sLayers = useMemo(() => stateLayers(isDark), [isDark]);
  const dLayers = useMemo(() => districtLayers(isDark), [isDark]);
  const cLayers = useMemo(() => cityLayers(isDark), [isDark]);

  // ── Pointer ───────────────────────────────────────────────────────────
  const onMouseMove = (event: MapLayerMouseEvent) => {
    const feature = event.features?.[0];
    if (!feature || feature.layer?.id !== "districts-fill") {
      setHovered(null);
      setPointer(null);
      return;
    }
    setHovered(String(feature.properties?.id ?? ""));
    setPointer({ x: event.point.x, y: event.point.y });
  };

  const onClick = (event: MapLayerMouseEvent) => {
    const feature = event.features?.[0];
    if (!feature) return;
    const id = String(feature.properties?.id ?? "");
    if (feature.layer?.id === "districts-fill") {
      const district = byId.get(id);
      if (district) setCity(district.city);
      setSelection({ kind: "district", id });
    } else if (feature.layer?.id === "cities-dot") {
      const target = CITY_IDS.find((c) => c === id);
      if (target) flyToCity(target);
    } else {
      setSelection({ kind: "state", id, name: String(feature.properties?.name ?? "Unbekannt") });
    }
  };

  const closeDetail = useCallback(() => setSelection(null), []);

  const selectedDistrict = selectedId ? byId.get(selectedId) : undefined;
  const hoveredDistrict = hovered ? byId.get(hovered) : undefined;

  // Text on the map needs the basemap's fonts.
  const canLabel = Boolean(basemap?.glyphs);

  if (!basemap) return null;

  return (
    <>
      <Map
        ref={mapRef}
        // Opens on the country view, matching the server-drawn first frame.
        initialViewState={{
          longitude: GERMANY_VIEW.center[0],
          latitude: GERMANY_VIEW.center[1],
          zoom: GERMANY_VIEW.zoom,
        }}
        minZoom={4.5}
        maxZoom={16}
        style={{ width: "100%", height: "100%" }}
        mapStyle={basemap}
        // Only the layer you can actually see and aim at is clickable.
        interactiveLayerIds={showDistricts ? ["districts-fill"] : ["cities-dot", "states-fill"]}
        onClick={onClick}
        onMouseMove={onMouseMove}
        onMouseLeave={() => {
          setHovered(null);
          setPointer(null);
        }}
        onZoom={(event) => setShowDistricts(event.viewState.zoom >= DISTRICT_ZOOM)}
        onMoveEnd={followCamera}
        onLoad={(event) => {
          hideBasemapStateLabels(event.target);
          applyFeatureState();
          arrive();
        }}
        // A style swap (light/dark) rebuilds all layers, so re-apply.
        onStyleData={(event) => hideBasemapStateLabels(event.target)}
        onSourceData={(event) => {
          if (event.isSourceLoaded && (event.sourceId === "districts" || event.sourceId === "states")) {
            applyFeatureState();
          }
        }}
        cursor={hovered || !showDistricts ? "pointer" : "grab"}
        // Credited in our own line below: the built-in control opens on top
        // of the timeline on phones.
        attributionControl={false}
      >
        <Source id="states" type="geojson" data={statesData} promoteId="id">
          <Layer {...sLayers.fill} />
          <Layer {...sLayers.line} />
        </Source>
        {canLabel && (
          <Source id="state-labels" type="geojson" data={stateLabelPoints}>
            <Layer {...sLayers.label} />
          </Source>
        )}
        <Source id="districts" type="geojson" data={districtShapes} promoteId="id">
          <Layer {...dLayers.fill} />
          <Layer {...dLayers.line} />
        </Source>
        {canLabel && (
          <Source id="district-labels" type="geojson" data={labelPoints}>
            <Layer {...dLayers.label} />
          </Source>
        )}
        <Source id="cities" type="geojson" data={CITY_POINTS}>
          <Layer {...cLayers.dot} />
          {canLabel && <Layer {...cLayers.label} />}
        </Source>
      </Map>

      {/* ── Top bar ─────────────────────────────────────────────────── */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 sm:p-4">
        <Link
          href="/"
          className="glass pointer-events-auto inline-flex h-10 items-center gap-2 rounded-full border border-border pr-1.5 pl-1.5 text-sm font-semibold shadow-md sm:pr-4"
          aria-label="MietCheck, zur Startseite"
        >
          <Logo className="size-7" />
          <span className="hidden sm:inline">MietCheck</span>
        </Link>
        <RegionSwitcher
          regions={REGIONS}
          active={overview ? "" : city}
          onSelect={(id) => {
            const target = CITY_IDS.find((c) => c === id);
            if (!target) return;
            setSelection(null);
            flyToCity(target);
          }}
          onOverview={flyToGermany}
        />
        <div className="glass pointer-events-auto flex h-10 items-center gap-0.5 rounded-full border border-border px-1 shadow-md">
          <Link
            href={city === "berlin" ? "/check" : `/check?stadt=${city}`}
            className="hidden rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground sm:inline"
          >
            Miete prüfen
          </Link>
          <ThemeToggle className="size-8" />
        </div>
      </div>

      {/* ── Ranking ─────────────────────────────────────────────────── */}
      <AnimatePresence>
        {rankingOpen && showDistricts && desktop && ranking.length > 0 && (
          <motion.div
            key={city}
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute top-20 bottom-32 left-4 z-10 flex w-72 flex-col"
          >
            <RankingPanel
              city={city}
              ranking={ranking}
              year={year}
              hovered={hovered}
              selected={selectedId}
              onHover={setHovered}
              onSelect={focusDistrict}
              onClose={() => setRankingOpen(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>
      {showDistricts && desktop && !rankingOpen && (
        <div className="absolute top-20 left-4 z-10">
          <RankingToggle onClick={() => setRankingOpen(true)} />
        </div>
      )}

      {/* ── Tooltip ─────────────────────────────────────────────────── */}
      {hoveredDistrict && pointer && (
        <HoverTooltip
          x={pointer.x}
          y={pointer.y}
          name={hoveredDistrict.name}
          value={hoveredDistrict.values[year] ?? null}
          rank={rankOf(hoveredDistrict.id)}
          total={ranking.length}
          year={year}
        />
      )}

      {/* ── Bottom bar ──────────────────────────────────────────────── */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 p-3 sm:p-4">
        <div className="w-full max-w-2xl">
          {hasTimeline ? (
            <TimelineBar
              years={berlinYears}
              year={berlinYear}
              playing={isPlaying}
              mean={maps.berlin?.mean[berlinYear] ?? null}
              onYear={(y) => {
                setPlaying(false);
                setSelectedYear(y);
              }}
              onTogglePlay={togglePlay}
            />
          ) : (
            maps[city] && <SnapshotBar city={city} year={year} mean={maps[city].mean[year] ?? null} />
          )}
        </div>
        <p className="pointer-events-auto rounded-full bg-background/80 px-2.5 py-0.5 text-center text-[10px] text-muted-foreground sm:text-[11px]">
          <span className="hidden lg:inline">
            Mieten: IBB, Zensus 2022 · Grenzen: Geoportal Berlin, Stadt Regensburg, Eurostat GISCO ·{" "}
          </span>
          Karte:{" "}
          {CREDITS.map(({ name, url }, i) => (
            <span key={name}>
              {i > 0 && ", "}
              <a href={url} target="_blank" rel="noopener noreferrer" className="hover:text-foreground hover:underline">
                © {name}
              </a>
            </span>
          ))}
        </p>
      </div>

      {/* ── Details ─────────────────────────────────────────────────── */}
      <DetailPanel
        open={selection !== null}
        onClose={closeDetail}
        panelKey={selection?.id ?? "none"}
      >
        {selectedDistrict && maps[selectedDistrict.city] && (
          <DistrictDetails
            city={selectedDistrict.city}
            district={selectedDistrict}
            year={year}
            rank={rankOf(selectedDistrict.id)}
            total={ranking.length}
            source={maps[selectedDistrict.city]!.source}
          />
        )}
        {selection?.kind === "state" && (
          <StateDetails
            name={selection.name}
            rentMean={selection.id === BERLIN_STATE_ID ? (maps.berlin?.mean[berlinYear] ?? null) : null}
            districtCount={maps.berlin?.districts.length ?? 12}
            year={berlinYear}
            // Bavaria has one covered city; offer the way there.
            city={selection.name === "Bayern" ? "regensburg" : "berlin"}
            onZoomIn={(target) => {
              setSelection(null);
              flyToCity(target);
            }}
          />
        )}
      </DetailPanel>
    </>
  );
}
