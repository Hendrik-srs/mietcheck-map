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
import germanyStates from "@/lib/data/germany-states.json";
import type { DistrictProperties, DistrictsFeatureCollection } from "@/lib/data/districts";
import { dropSliverParts, largestRingCenter, ringsOf } from "@/lib/geo-projection";
import { valueAt } from "@/lib/timeline";
import { useIsDarkTheme } from "@/lib/use-theme";
import { useMediaQuery } from "@/lib/use-media-query";
import { DISTRICT_ZOOM, districtLayers, stateLayers } from "./map-layers";
import {
  DetailPanel,
  DistrictDetails,
  EUR2,
  HoverTooltip,
  RankingPanel,
  RankingToggle,
  RegionSwitcher,
  StateDetails,
  TimelineBar,
  type Region,
} from "./map-panels";

/**
 * The one interactive map.
 *
 * Two layers of geography — federal states for national context, Berlin's
 * districts for the data — plus a timeline. Moving the timeline doesn't
 * touch the GeoJSON: each district's rent for the (fractional) year is
 * written into MapLibre feature state on every animation frame, so colours
 * morph smoothly between years at GPU cost only. The ranking panel, the
 * tooltip and the detail panel read the same per-year series, so every
 * surface on screen shows the same moment.
 */

const REGIONS: Region[] = [
  { id: "berlin", name: "Berlin", pending: false, center: [13.405, 52.52], zoom: 9.4 },
  { id: "hamburg", name: "Hamburg", pending: true, center: [9.993, 53.551], zoom: 9.6 },
  { id: "muenchen", name: "München", pending: true, center: [11.576, 48.137], zoom: 9.8 },
  { id: "koeln", name: "Köln", pending: true, center: [6.96, 50.937], zoom: 9.8 },
];

const GERMANY_VIEW = { center: [10.45, 51.16] as [number, number], zoom: 4.9 };
const BERLIN_STATE_ID = "DE3";
const PLAY_STEP_MS = 1100;
const TWEEN_S = 0.75;

const BASEMAP = {
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
} as const;

interface StateProperties {
  id: string;
  name: string;
  labelLon: number | null;
  labelLat: number | null;
}

// MapLibre flattens nested properties to JSON strings for the vector-tile
// model. Reconstruct the typed shape on the client.
function parseDistrictProperties(raw: Record<string, unknown> | null | undefined): DistrictProperties {
  const props = raw ?? {};
  let history: DistrictProperties["rent_history"] = [];
  const rawHistory = props.rent_history;
  if (typeof rawHistory === "string") {
    try {
      history = JSON.parse(rawHistory);
    } catch {
      history = [];
    }
  } else if (Array.isArray(rawHistory)) {
    history = rawHistory as DistrictProperties["rent_history"];
  }
  const num = (v: unknown) => (typeof v === "number" ? v : null);
  const str = (v: unknown) => (typeof v === "string" ? v : null);
  return {
    id: String(props.id ?? ""),
    name: String(props.name ?? "Unbekannter Bezirk"),
    level: (props.level as DistrictProperties["level"]) ?? "bezirk",
    label_lon: num(props.label_lon),
    label_lat: num(props.label_lat),
    rent_median: num(props.rent_median),
    rent_sample_size: num(props.rent_sample_size),
    rent_period_start: str(props.rent_period_start),
    rent_period_end: str(props.rent_period_end),
    rent_metric: str(props.rent_metric),
    rent_source_id: str(props.rent_source_id),
    rent_source_name: str(props.rent_source_name),
    rent_source_publisher: str(props.rent_source_publisher),
    rent_source_url: str(props.rent_source_url),
    rent_history: history,
  };
}

/** GeoJSON sources this component owns, as opposed to the basemap's. */
const OUR_SOURCE_IDS = new Set(["states", "state-labels", "districts", "district-labels"]);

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

type Selection =
  | { kind: "district"; id: string }
  | { kind: "state"; name: string; hasData: boolean }
  | null;

export default function BerlinMapInner({ districts }: { districts: DistrictsFeatureCollection }) {
  const mapRef = useRef<MapRef>(null);
  const isDark = useIsDarkTheme();
  const desktop = useMediaQuery("(min-width: 1024px)");

  // ── Data derived once ──────────────────────────────────────────────────
  const cleaned = useMemo<DistrictsFeatureCollection>(
    () => ({
      ...districts,
      features: districts.features.map((f) => ({ ...f, geometry: dropSliverParts(f.geometry) })),
    }),
    [districts],
  );

  const byId = useMemo(
    () => new globalThis.Map(cleaned.features.map((f) => [String(f.properties.id), f])),
    [cleaned],
  );

  /** districtId → year → median */
  const series = useMemo(() => {
    const out: Record<string, Record<number, number>> = {};
    for (const f of cleaned.features) {
      const values: Record<number, number> = {};
      for (const p of f.properties.rent_history ?? []) {
        values[Number(p.period_end.slice(0, 4))] = Number(p.value_median);
      }
      out[String(f.properties.id)] = values;
    }
    return out;
  }, [cleaned]);

  const years = useMemo(() => {
    const set = new Set<number>();
    for (const values of Object.values(series)) for (const y of Object.keys(values)) set.add(Number(y));
    return [...set].sort((a, b) => a - b);
  }, [series]);
  const firstYear = years[0] ?? 2025;
  const lastYear = years[years.length - 1] ?? 2025;

  const cityMean = useMemo(() => {
    const out: Record<number, number> = {};
    for (const y of years) {
      const vals = Object.values(series)
        .map((s) => s[y])
        .filter((v): v is number => typeof v === "number");
      if (vals.length) out[y] = vals.reduce((a, b) => a + b, 0) / vals.length;
    }
    return out;
  }, [series, years]);

  // ── View state ─────────────────────────────────────────────────────────
  const [year, setYear] = useState(lastYear);
  const [playing, setPlaying] = useState(false);
  const [zoom, setZoom] = useState(GERMANY_VIEW.zoom);
  const [hovered, setHovered] = useState<string | null>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [selection, setSelection] = useState<Selection>(null);
  const [activeRegion, setActiveRegion] = useState("");
  const [rankingOpen, setRankingOpen] = useState(true);
  const showDistricts = zoom >= DISTRICT_ZOOM;
  const selectedId = selection?.kind === "district" ? selection.id : null;

  // Refs mirror state for the imperative feature-state writer.
  const tRef = useRef(lastYear);
  const hoveredRef = useRef<string | null>(null);
  const selectedRef = useRef<string | null>(null);

  /** Writes rent/hover/selected into MapLibre feature state. */
  const applyFeatureState = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map || !map.isStyleLoaded()) return;
    try {
      if (map.getSource("districts")) {
        for (const id of byId.keys()) {
          map.setFeatureState(
            { source: "districts", id },
            {
              rent: valueAt(series[id] ?? {}, tRef.current),
              hover: id === hoveredRef.current,
              selected: id === selectedRef.current,
            },
          );
        }
      }
      if (map.getSource("states")) {
        map.setFeatureState(
          { source: "states", id: BERLIN_STATE_ID },
          { rent: valueAt(cityMean, tRef.current) },
        );
      }
    } catch {
      // Source mid-reload after a style swap; onSourceData re-applies.
    }
  }, [byId, series, cityMean]);

  // Tween the fractional year whenever the integer year changes.
  useEffect(() => {
    const controls = animate(tRef.current, year, {
      duration: TWEEN_S,
      ease: [0.45, 0, 0.2, 1],
      onUpdate: (v) => {
        tRef.current = v;
        applyFeatureState();
      },
    });
    return () => controls.stop();
  }, [year, applyFeatureState]);

  useEffect(() => {
    hoveredRef.current = hovered;
    selectedRef.current = selectedId;
    applyFeatureState();
  }, [hovered, selectedId, applyFeatureState]);

  const flyTo = useCallback((center: [number, number], zoomTo: number) => {
    mapRef.current?.flyTo({ center, zoom: zoomTo, duration: 1600, essential: true });
  }, []);

  // Playback: one year per step. "Playing" ends by itself at the last year
  // — derived, so no effect has to flip it back.
  const isPlaying = playing && year < lastYear;
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(
      () => setYear((y) => Math.min(lastYear, y + 1)),
      PLAY_STEP_MS,
    );
    return () => window.clearInterval(timer);
  }, [isPlaying, lastYear]);

  const togglePlay = () => {
    if (isPlaying) return setPlaying(false);
    if (year >= lastYear) setYear(firstYear);
    // Playback only reads as a story when the districts are visible.
    if (!showDistricts) flyTo(REGIONS[0].center, REGIONS[0].zoom);
    setPlaying(true);
  };

  // ── Derived per-year values ───────────────────────────────────────────
  const ranking = useMemo(
    () =>
      cleaned.features
        .map((f) => ({
          id: String(f.properties.id),
          name: f.properties.name,
          value: series[String(f.properties.id)]?.[year],
        }))
        .filter((d): d is { id: string; name: string; value: number } => typeof d.value === "number")
        .sort((a, b) => b.value - a.value),
    [cleaned, series, year],
  );
  const rankOf = useMemo(() => new globalThis.Map(ranking.map((d, i) => [d.id, i + 1])), [ranking]);

  const statesData = useMemo(() => {
    const source = germanyStates as FeatureCollection<Geometry, StateProperties>;
    return {
      type: "FeatureCollection" as const,
      features: source.features.map((f) => ({
        ...f,
        properties: {
          ...f.properties,
          rent_median: f.properties.id === BERLIN_STATE_ID ? (cityMean[lastYear] ?? null) : null,
        },
      })),
    };
  }, [cityMean, lastYear]);

  const stateLabelPoints = useMemo<FeatureCollection<Point, { name: string }>>(
    () => ({
      type: "FeatureCollection",
      features: statesData.features.flatMap((f) => {
        const { labelLon, labelLat, name } = f.properties;
        if (labelLon == null || labelLat == null) return [];
        return [{ type: "Feature" as const, geometry: { type: "Point" as const, coordinates: [labelLon, labelLat] }, properties: { name } }];
      }),
    }),
    [statesData],
  );

  // Labels carry the value of the selected year as a second line.
  const labelPoints = useMemo<FeatureCollection<Point, { name: string; value: string }>>(
    () => ({
      type: "FeatureCollection",
      features: cleaned.features.flatMap((f) => {
        const { label_lon: lon, label_lat: lat, name } = f.properties;
        const coordinates = lon != null && lat != null ? [lon, lat] : largestRingCenter(f.geometry);
        if (!coordinates) return [];
        const v = series[String(f.properties.id)]?.[year];
        return [
          {
            type: "Feature" as const,
            geometry: { type: "Point" as const, coordinates },
            properties: { name, value: v != null ? `${EUR2.format(v)} €` : "" },
          },
        ];
      }),
    }),
    [cleaned, series, year],
  );

  const sLayers = useMemo(() => stateLayers(isDark), [isDark]);
  const dLayers = useMemo(() => districtLayers(isDark), [isDark]);

  // ── Camera ────────────────────────────────────────────────────────────
  const focusDistrict = useCallback(
    (id: string) => {
      const feature = byId.get(id);
      if (!feature) return;
      setSelection({ kind: "district", id });
      mapRef.current?.fitBounds(boundsOf(feature.geometry), {
        padding: desktop
          ? { top: 100, bottom: 160, left: rankingOpen ? 340 : 80, right: 420 }
          : { top: 90, bottom: 380, left: 30, right: 30 },
        duration: 1200,
        maxZoom: 11.2,
        essential: true,
      });
    },
    [byId, desktop, rankingOpen],
  );

  // ── Pointer ───────────────────────────────────────────────────────────
  const onMouseMove = useCallback(
    (event: MapLayerMouseEvent) => {
      const feature = event.features?.[0];
      if (!feature || !showDistricts || feature.layer?.id !== "districts-fill") {
        setHovered(null);
        setPointer(null);
        return;
      }
      setHovered(String(feature.properties?.id ?? ""));
      setPointer({ x: event.point.x, y: event.point.y });
    },
    [showDistricts],
  );

  const onClick = useCallback(
    (event: MapLayerMouseEvent) => {
      const feature = event.features?.[0];
      if (!feature) return;
      if (feature.layer?.id === "districts-fill") {
        setSelection({ kind: "district", id: String(feature.properties?.id ?? "") });
        return;
      }
      const props = feature.properties ?? {};
      setSelection({
        kind: "state",
        name: String(props.name ?? "Unbekannt"),
        hasData: props.id === BERLIN_STATE_ID,
      });
    },
    [],
  );

  const closeDetail = useCallback(() => setSelection(null), []);

  const selectedDistrict = selectedId ? byId.get(selectedId) : undefined;
  const hoveredFeature = hovered ? byId.get(hovered) : undefined;

  return (
    <>
      <Map
        ref={mapRef}
        // Opens on the country view, matching the landing page's framing:
        // national context first, then the split into districts.
        initialViewState={{
          longitude: GERMANY_VIEW.center[0],
          latitude: GERMANY_VIEW.center[1],
          zoom: GERMANY_VIEW.zoom,
        }}
        minZoom={4.5}
        maxZoom={16}
        style={{ width: "100%", height: "100%" }}
        mapStyle={isDark ? BASEMAP.dark : BASEMAP.light}
        // Only the layer you can actually see and aim at is clickable.
        interactiveLayerIds={[showDistricts ? "districts-fill" : "states-fill"]}
        onClick={onClick}
        onMouseMove={onMouseMove}
        onMouseLeave={() => {
          setHovered(null);
          setPointer(null);
        }}
        onZoom={(event) => setZoom(event.viewState.zoom)}
        onLoad={(event) => {
          setZoom(event.target.getZoom());
          hideBasemapStateLabels(event.target);
          applyFeatureState();
          // Fly in on arrival: a short, deliberate move from the country
          // view into Berlin shows both levels in the first two seconds.
          window.setTimeout(() => {
            if (!selectedRef.current) flyTo(REGIONS[0].center, REGIONS[0].zoom);
            setActiveRegion("berlin");
          }, 900);
        }}
        // A style swap (light/dark) rebuilds all layers, so re-apply.
        onStyleData={(event) => hideBasemapStateLabels(event.target)}
        onSourceData={(event) => {
          if (event.isSourceLoaded && (event.sourceId === "districts" || event.sourceId === "states")) {
            applyFeatureState();
          }
        }}
        cursor={hovered || !showDistricts ? "pointer" : "grab"}
        attributionControl={{ compact: true }}
      >
        <Source id="states" type="geojson" data={statesData} promoteId="id">
          <Layer {...sLayers.fill} />
          <Layer {...sLayers.line} />
        </Source>
        <Source id="state-labels" type="geojson" data={stateLabelPoints}>
          <Layer {...sLayers.label} />
        </Source>
        <Source id="districts" type="geojson" data={cleaned} promoteId="id">
          <Layer {...dLayers.fill} />
          <Layer {...dLayers.line} />
        </Source>
        <Source id="district-labels" type="geojson" data={labelPoints}>
          <Layer {...dLayers.label} />
        </Source>
      </Map>

      {/* ── Top bar ─────────────────────────────────────────────────── */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 sm:p-4">
        <Link
          href="/"
          className="glass pointer-events-auto inline-flex h-10 items-center gap-2 rounded-full border border-border pr-4 pl-1.5 text-sm font-semibold shadow-md"
          aria-label="Zur Startseite"
        >
          <Logo className="size-7" />
          <span className="hidden sm:inline">MietCheck</span>
        </Link>
        <RegionSwitcher
          regions={REGIONS}
          active={activeRegion}
          onSelect={(region) => {
            setActiveRegion(region.id);
            flyTo(region.center, region.zoom);
          }}
          onOverview={() => {
            setActiveRegion("");
            setSelection(null);
            flyTo(GERMANY_VIEW.center, GERMANY_VIEW.zoom);
          }}
        />
        <div className="glass pointer-events-auto flex h-10 items-center gap-0.5 rounded-full border border-border px-1 shadow-md">
          <Link
            href="/check"
            className="hidden rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground sm:inline"
          >
            Miete prüfen
          </Link>
          <ThemeToggle className="size-8" />
        </div>
      </div>

      {/* ── Ranking ─────────────────────────────────────────────────── */}
      <AnimatePresence>
        {rankingOpen && showDistricts && desktop && (
          <motion.div
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute top-20 bottom-32 left-4 z-10 flex w-72 flex-col"
          >
            <RankingPanel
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
      {hoveredFeature && pointer && (
        <HoverTooltip
          x={pointer.x}
          y={pointer.y}
          name={hoveredFeature.properties.name}
          value={series[hovered!]?.[year] ?? null}
          rank={rankOf.get(hovered!) ?? null}
          total={ranking.length}
          year={year}
        />
      )}

      {/* ── Hint while still on the country view ────────────────────── */}
      <AnimatePresence>
        {!showDistricts && (
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="glass pointer-events-none absolute bottom-32 left-1/2 z-10 -translate-x-1/2 rounded-full border border-border px-4 py-2 text-xs whitespace-nowrap text-muted-foreground shadow-md"
          >
            Hineinzoomen — Berlin teilt sich in seine 12 Bezirke
          </motion.p>
        )}
      </AnimatePresence>

      {/* ── Timeline ────────────────────────────────────────────────── */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 p-3 sm:p-4">
        <div className="w-full max-w-2xl">
          <TimelineBar
            years={years}
            year={year}
            playing={isPlaying}
            mean={cityMean[year] ?? null}
            onYear={(y) => {
              setPlaying(false);
              setYear(y);
            }}
            onTogglePlay={togglePlay}
          />
        </div>
        <p className="pointer-events-auto hidden text-[10px] text-muted-foreground/80 sm:block">
          Geometrie: Geoportal Berlin, Eurostat GISCO · Mieten: IBB Wohnungsmarktbericht · Karte ©
          OpenFreeMap, OpenStreetMap
        </p>
      </div>

      {/* ── Details ─────────────────────────────────────────────────── */}
      <DetailPanel
        open={selection !== null}
        onClose={closeDetail}
        panelKey={selection?.kind === "district" ? selection.id : (selection?.name ?? "none")}
      >
        {selection?.kind === "district" && selectedDistrict && (
          <DistrictDetails
            district={parseDistrictProperties(selectedDistrict.properties as unknown as Record<string, unknown>)}
            year={year}
            firstYear={firstYear}
            value={series[selection.id]?.[year] ?? null}
            firstValue={series[selection.id]?.[firstYear] ?? null}
            rank={rankOf.get(selection.id) ?? null}
            total={ranking.length}
          />
        )}
        {selection?.kind === "state" && (
          <StateDetails
            name={selection.name}
            rentMean={selection.hasData ? (cityMean[year] ?? null) : null}
            districtCount={ranking.length}
            year={year}
            onZoomIn={() => {
              setSelection(null);
              setActiveRegion("berlin");
              flyTo(REGIONS[0].center, REGIONS[0].zoom);
            }}
          />
        )}
      </DetailPanel>
    </>
  );
}
