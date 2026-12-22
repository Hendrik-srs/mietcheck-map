import type { LayerProps } from "react-map-gl/maplibre";
import type { LayerSpecification } from "maplibre-gl";

/** MapLibre's expression type isn't exported directly; derive it. */
type FillLayerSpecification = Extract<LayerSpecification, { type: "fill" }>;
type ExpressionSpecification = Extract<
  NonNullable<FillLayerSpecification["paint"]>["fill-opacity"],
  unknown[]
>;

import {
  PAID_RENT_DOMAIN,
  RENT_DOMAIN,
  RENT_NO_DATA_COLOR,
  rentStopsOn,
  type RentScale,
} from "@/lib/rent-color";

/**
 * Layer styles for the interactive map.
 *
 * Colours are driven by *feature state*, not by properties: the timeline
 * writes each district's interpolated rent into `feature-state.rent` on
 * every animation frame, and MapLibre recolours on the GPU without the
 * GeoJSON ever being re-uploaded. Hover and selection use the same channel.
 * Before any state is written, the static `rent_median` property is the
 * fallback, so the first frame is already correct.
 *
 * Two levels share one zoom band: below SPLIT_START a state is one filled
 * shape, above SPLIT_END the districts are the map, in between they
 * cross-fade over 0.4 zoom levels — fast enough to read as one gesture.
 */

export const SPLIT_START = 8.0;
export const SPLIT_END = 8.4;
/** Midpoint — decides which layer answers a click. */
export const DISTRICT_ZOOM = (SPLIT_START + SPLIT_END) / 2;
/** Names stay off in the far view; they only add clutter at country scale. */
export const STATE_LABEL_ZOOM = 6;

const RENT: ExpressionSpecification = [
  "coalesce",
  ["feature-state", "rent"],
  ["get", "rent_median"],
];

const ramp = (scale: RentScale) =>
  ["interpolate", ["linear"], ["to-number", RENT], ...rentStopsOn(scale).flat()] as ExpressionSpecification;

/** Regensburg shows paid rents on their own scale, everything else asking rents. */
const rentColor = (noData: string): ExpressionSpecification => [
  "case",
  ["==", RENT, null],
  noData,
  ["==", ["get", "city"], "regensburg"],
  ramp(PAID_RENT_DOMAIN),
  ramp(RENT_DOMAIN),
];

const HOVER: ExpressionSpecification = ["boolean", ["feature-state", "hover"], false];
const SELECTED: ExpressionSpecification = ["boolean", ["feature-state", "selected"], false];

export function stateLayers(isDark: boolean): {
  fill: LayerProps;
  line: LayerProps;
  label: LayerProps;
} {
  const ink = isDark ? "#e9e4d8" : "#334155";
  return {
    fill: {
      id: "states-fill",
      type: "fill",
      paint: {
        "fill-color": rentColor(isDark ? "#3b4256" : "#a8b1c2"),
        // Fades out as the districts take over, so the two never fight.
        "fill-opacity": [
          "interpolate",
          ["linear"],
          ["zoom"],
          4.5,
          ["case", ["==", RENT, null], 0.3, 0.88],
          SPLIT_START,
          ["case", ["==", RENT, null], 0.3, 0.88],
          SPLIT_END,
          0,
        ],
      },
    },
    line: {
      id: "states-line",
      type: "line",
      paint: {
        "line-color": ink,
        "line-width": 0.8,
        "line-opacity": ["interpolate", ["linear"], ["zoom"], 4.5, 0.55, SPLIT_START, 0.55, SPLIT_END, 0],
      },
    },
    /**
     * Drawn from a point source, not the polygons: MapLibre emits one
     * symbol per polygon *part*, so Schleswig-Holstein printed its name once
     * per island. Overlap is allowed because the basemap stacks motorway
     * shields right on top of Berlin — a state's name matters more here.
     */
    label: {
      id: "states-label",
      type: "symbol",
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 12,
        "text-allow-overlap": true,
        "text-padding": 6,
      },
      paint: {
        "text-color": ink,
        "text-halo-color": isDark ? "#121520" : "#ffffff",
        "text-halo-width": 1.5,
        "text-opacity": [
          "interpolate",
          ["linear"],
          ["zoom"],
          STATE_LABEL_ZOOM - 0.5,
          0,
          STATE_LABEL_ZOOM,
          1,
          SPLIT_START,
          1,
          SPLIT_END,
          0,
        ],
      },
    },
  };
}

export function districtLayers(isDark: boolean): {
  fill: LayerProps;
  line: LayerProps;
  label: LayerProps;
} {
  return {
    fill: {
      id: "districts-fill",
      type: "fill",
      paint: {
        "fill-color": rentColor(RENT_NO_DATA_COLOR),
        // Hidden until the split, so the country view shows one shape per
        // state rather than a speck of twelve.
        "fill-opacity": [
          "interpolate",
          ["linear"],
          ["zoom"],
          SPLIT_START,
          0,
          SPLIT_END,
          ["case", HOVER, 0.95, SELECTED, 0.95, 0.8],
        ],
      },
    },
    line: {
      id: "districts-line",
      type: "line",
      paint: {
        "line-color": ["case", SELECTED, isDark ? "#f5f1e8" : "#151a28", HOVER, isDark ? "#f5f1e8" : "#151a28", isDark ? "#121520" : "#ffffff"],
        "line-width": ["case", SELECTED, 3.5, HOVER, 2.5, 1.2],
        "line-opacity": ["interpolate", ["linear"], ["zoom"], SPLIT_START, 0, SPLIT_END, 0.9],
      },
    },
    /**
     * From a dedicated point source (one anchor per district), not the
     * polygons — otherwise a district with an exclave is labelled twice.
     * Second line carries the value for the selected year.
     */
    label: {
      id: "districts-label",
      type: "symbol",
      layout: {
        "text-field": [
          "format",
          ["get", "name"],
          { "font-scale": 1 },
          "\n",
          {},
          ["get", "value"],
          { "font-scale": 0.86 },
        ],
        "text-font": ["Noto Sans Regular"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 9, 11, 10.5, 13],
        "text-line-height": 1.2,
        // Narrow columns: the triple names of Regensburg break after each dash.
        "text-max-width": 7,
        "text-allow-overlap": false,
        // At the zoom a city opens with, twelve names barely fit. Rather than
        // dropping the ones that touch, let them slide a line up, down or to
        // the side.
        "text-variable-anchor-offset": [
          "center", [0, 0],
          "top", [0, 0],
          "bottom", [0, 0],
          "left", [-1.5, 0],
          "right", [1.5, 0],
          "top-left", [-1.5, 0],
          "top-right", [1.5, 0],
          "bottom-left", [-1.5, 0],
          "bottom-right", [1.5, 0],
        ],
        "text-padding": 1,
      },
      paint: {
        "text-color": "#151a28",
        "text-halo-color": "rgba(255,255,255,0.88)",
        "text-halo-width": 1.6,
        "text-opacity": ["interpolate", ["linear"], ["zoom"], SPLIT_END, 0, SPLIT_END + 0.3, 1],
      },
    },
  };
}

/**
 * A covered city that is not a state of its own gets a marker on the country
 * view; Berlin needs none, its state is the coloured shape.
 */
export function cityLayers(isDark: boolean): { dot: LayerProps; label: LayerProps } {
  const fade = (visible: number) =>
    ["interpolate", ["linear"], ["zoom"], SPLIT_START - 0.3, visible, SPLIT_START, 0] as ExpressionSpecification;
  return {
    dot: {
      id: "cities-dot",
      type: "circle",
      paint: {
        "circle-radius": 8,
        "circle-color": isDark ? "#f08a4b" : "#d94f1e",
        "circle-stroke-color": isDark ? "#121520" : "#ffffff",
        "circle-stroke-width": 2.5,
        "circle-opacity": fade(1),
        "circle-stroke-opacity": fade(1),
      },
    },
    label: {
      id: "cities-label",
      type: "symbol",
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 13,
        "text-anchor": "left",
        "text-offset": [1, 0],
        "text-allow-overlap": true,
      },
      paint: {
        "text-color": isDark ? "#f5f1e8" : "#151a28",
        "text-halo-color": isDark ? "#121520" : "#ffffff",
        "text-halo-width": 1.8,
        "text-opacity": fade(1),
      },
    },
  };
}
