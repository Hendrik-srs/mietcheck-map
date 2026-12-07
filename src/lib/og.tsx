import { RENT_DOMAIN, RENT_STOPS, rentToColor, type RentScale } from "@/lib/rent-color";
import type { ShapeSet } from "@/lib/svg-shapes";

/**
 * Shared layout for the Open Graph cards (1200×630).
 *
 * Rendered by next/og (Satori), which supports a subset of CSS: every
 * element with more than one child needs `display: flex`. The map is the
 * same server-projected SVG the pages use, so a shared link previews the
 * real data rather than a stock illustration.
 */

const INK = "#121520";
const PAPER = "#f5f1e8";
const MUTED = "#9aa0b4";
const EMBER = "#f08a4b";

export const OG_SIZE = { width: 1200, height: 630 };

export function OgCard({
  eyebrow,
  title,
  accent,
  lines,
  footer,
  shapes,
  values,
  highlightId,
  scale: colorScale = RENT_DOMAIN,
}: {
  eyebrow: string;
  title: string;
  /** Rendered in the ember colour after the title. */
  accent?: string;
  lines: string[];
  footer: string;
  shapes: ShapeSet;
  values: Record<string, number | undefined>;
  highlightId?: string;
  scale?: RentScale;
}) {
  // Berlin is wider than tall, Regensburg nearly square: fit both ways.
  const mapWidth = Math.min(500, (460 * shapes.width) / shapes.height);
  const scale = mapWidth / shapes.width;
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        background: INK,
        color: PAPER,
        padding: "56px 64px",
        fontFamily: "sans-serif",
        position: "relative",
      }}
    >
      {/* glow */}
      <div
        style={{
          position: "absolute",
          right: -120,
          bottom: -200,
          width: 700,
          height: 700,
          borderRadius: 9999,
          background: "radial-gradient(circle, rgba(229,103,45,0.35), rgba(18,21,32,0) 65%)",
          display: "flex",
        }}
      />
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 580 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ display: "flex", flexWrap: "wrap", width: 40, height: 40, gap: 3, padding: 4, borderRadius: 10, background: "#232838" }}>
            {[0, 1, 2, 3, 4, 2, 3, 4, 5].map((i, k) => (
              <div key={k} style={{ width: 8.6, height: 8.6, borderRadius: 2, background: RENT_STOPS[Math.min(i, 4)][1], display: "flex" }} />
            ))}
          </div>
          <div style={{ fontSize: 26, fontWeight: 700, display: "flex" }}>
            MietCheck<span style={{ color: MUTED, fontWeight: 400, marginLeft: 6 }}>Map</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 20, letterSpacing: 3, textTransform: "uppercase", color: MUTED, display: "flex" }}>
            {eyebrow}
          </div>
          <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1.04, letterSpacing: -2, marginTop: 14, display: "flex", flexDirection: "column" }}>
            <span>{title}</span>
            {accent ? <span style={{ color: EMBER }}>{accent}</span> : null}
          </div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 22, gap: 6 }}>
            {lines.map((line) => (
              <div key={line} style={{ fontSize: 28, color: "#d9d4c8", display: "flex" }}>
                {line}
              </div>
            ))}
          </div>
        </div>

        <div style={{ fontSize: 19, color: MUTED, display: "flex" }}>{footer}</div>
      </div>

      <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center" }}>
        <svg width={mapWidth} height={shapes.height * scale} viewBox={`0 0 ${shapes.width} ${shapes.height}`}>
          {shapes.shapes.map((s) => {
            const muted = highlightId != null && s.id !== highlightId;
            return (
              <path
                key={s.id}
                d={s.d}
                fill={muted ? "#2a3042" : rentToColor(values[s.id], colorScale)}
                stroke={INK}
                strokeWidth={2}
                fillRule="evenodd"
              />
            );
          })}
          {highlightId &&
            shapes.shapes
              .filter((s) => s.id === highlightId)
              .map((s) => <path key="hl" d={s.d} fill="none" stroke={PAPER} strokeWidth={3} fillRule="evenodd" />)}
        </svg>
      </div>
    </div>
  );
}
