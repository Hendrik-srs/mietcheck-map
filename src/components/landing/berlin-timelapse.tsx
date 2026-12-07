"use client";

import { motion, useInView, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Pause, Play, RotateCcw } from "lucide-react";

import { rentGradientCss, rentPosition, rentToColor } from "@/lib/rent-color";
import { changePct, valueAt } from "@/lib/timeline";
import type { DistrictShape } from "@/lib/svg-shapes";

/**
 * Berlin's rent history as one animated map.
 *
 * Plays 2012 → 2025 once when it scrolls into view: every district morphs
 * along the shared colour ramp while the year and the city mean tick up.
 * The scrubber takes over the moment someone touches it.
 *
 * Time runs on a linear clock `u`, but the displayed year is eased with a
 * smoothstep per year — the map lingers on each whole year long enough to
 * read the number, then glides to the next. Values between years are
 * linearly interpolated (`valueAt`), so colours morph instead of snapping.
 *
 * While it plays, React renders once per *year*, not once per frame: `paint`
 * writes fills, figures and slider straight to the DOM. The same happens on
 * the big map with MapLibre feature state — sixty component updates a second
 * are too many for a phone.
 */

const SECONDS_PER_YEAR = 0.62;
const AUTOPLAY_DELAY_MS = 1100;

const EUR2 = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function smoothstep(x: number) {
  return x * x * (3 - 2 * x);
}

/** Linear clock → displayed (eased) year. */
function easeYear(u: number) {
  const base = Math.floor(u);
  return base + smoothstep(u - base);
}

export interface BerlinTimelapseProps {
  width: number;
  height: number;
  shapes: DistrictShape[];
  /** districtId → year → median €/m² */
  series: Record<string, Record<number, number>>;
  years: number[];
  cityMean: Record<number, number>;
  /** Server-rendered inset (Germany locator), drawn in the map corner. */
  inset?: ReactNode;
}

export function BerlinTimelapse({
  width,
  height,
  shapes,
  series,
  years,
  cityMean,
  inset,
}: BerlinTimelapseProps) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const firstYear = years[0];
  const lastYear = years[years.length - 1];

  /** The whole year on display: drives labels, ranking and the tooltip. */
  const [year, setYear] = useState(firstYear);
  const [playing, setPlaying] = useState(false);
  const [atEnd, setAtEnd] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  /** Set once the visitor uses the controls; autoplay then stays off. */
  const [touched, setTouched] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const inView = useInView(rootRef, { once: true, amount: 0.35 });

  /** Linear clock, in fractional years. */
  const clock = useRef(firstYear);
  const paths = useRef(new Map<string, SVGPathElement>());
  const yearEl = useRef<HTMLParagraphElement>(null);
  const meanEl = useRef<HTMLSpanElement>(null);
  const changeEl = useRef<HTMLParagraphElement>(null);
  const sliderEl = useRef<HTMLInputElement>(null);
  const markerEl = useRef<HTMLDivElement>(null);

  /** Draws the moment `t` (fractional year) without going through React. */
  const paint = useCallback(
    (t: number) => {
      for (const [id, path] of paths.current) {
        path.setAttribute("fill", rentToColor(series[id] ? valueAt(series[id], t) : null));
      }
      const mean = valueAt(cityMean, t);
      const change = changePct(cityMean[firstYear], mean ?? undefined) ?? 0;
      if (yearEl.current) yearEl.current.textContent = String(Math.round(t));
      if (meanEl.current) meanEl.current.textContent = mean != null ? EUR2.format(mean) : "—";
      if (changeEl.current) {
        changeEl.current.textContent = `+${Math.round(change)} % seit ${firstYear}`;
        changeEl.current.style.opacity = change > 0.5 ? "1" : "0";
      }
      if (sliderEl.current) {
        sliderEl.current.value = String(t);
        const progress = ((t - firstYear) / (lastYear - firstYear)) * 100;
        sliderEl.current.style.setProperty("--progress", `${progress}%`);
      }
      if (markerEl.current && mean != null) {
        markerEl.current.style.left = `${rentPosition(mean) * 100}%`;
      }
    },
    [series, cityMean, firstYear, lastYear],
  );

  /** Moves the clock; React only hears about it when the year changes. */
  const seek = useCallback(
    (value: number, eased = false) => {
      clock.current = value;
      const t = eased ? easeYear(value) : value;
      paint(t);
      setYear(Math.round(t));
      setAtEnd(value >= lastYear);
    },
    [paint, lastYear],
  );

  // React re-applies its own props when it renders, so repaint right after —
  // before the browser draws — to keep the in-between colours.
  useLayoutEffect(() => {
    paint(playing ? easeYear(clock.current) : clock.current);
  });

  // Plays once, the first time the card is properly on screen. With reduced
  // motion it jumps to the last year instead.
  useEffect(() => {
    if (!inView || touched) return;
    const timer = window.setTimeout(
      () => (reduce ? seek(lastYear) : setPlaying(true)),
      reduce ? 0 : AUTOPLAY_DELAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [inView, reduce, touched, seek, lastYear]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      // Clamped so a backgrounded tab doesn't jump years on return, but
      // loose enough that a slow device still keeps real time.
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      const next = Math.min(lastYear, clock.current + dt / SECONDS_PER_YEAR);
      seek(next, true);
      if (next >= lastYear) setPlaying(false);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, lastYear, seek]);

  const values = Object.fromEntries(shapes.map((s) => [s.id, series[s.id]?.[year] ?? null]));
  const rankOf = (id: string) => {
    const value = values[id];
    if (value == null) return null;
    return 1 + Object.values(values).filter((v) => v != null && v > value).length;
  };

  const hoveredShape = hovered ? shapes.find((s) => s.id === hovered) : null;

  const togglePlay = () => {
    setTouched(true);
    if (playing) {
      setPlaying(false);
      seek(Math.round(easeYear(clock.current)));
      return;
    }
    if (atEnd) seek(firstYear);
    setPlaying(true);
  };

  const open = (shape: DistrictShape) => {
    if (shape.slug) router.push(`/bezirk/${shape.slug}`);
  };

  return (
    <div ref={rootRef} className="surface relative overflow-hidden p-5 sm:p-7">
      {/* Header: the year and what it means. */}
      <div className="relative z-10 flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          {inset && <div className="mt-0.5 hidden w-12 shrink-0 sm:block">{inset}</div>}
          <div>
            <p className="eyebrow whitespace-nowrap">
              <span className="hidden sm:inline">Angebotsmiete · </span>Berlin
            </p>
            <p
              ref={yearEl}
              className="mt-1 font-mono text-5xl font-medium tracking-tighter tabular-nums sm:text-6xl"
            >
              {firstYear}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="eyebrow whitespace-nowrap">Ø der Bezirke</p>
          <p className="mt-1 font-mono text-2xl font-medium whitespace-nowrap tabular-nums sm:text-3xl">
            <span ref={meanEl}>{EUR2.format(cityMean[firstYear])}</span>
            <span className="ml-1 text-sm font-normal text-muted-foreground">€/m²</span>
          </p>
          <p
            ref={changeEl}
            className="mt-0.5 font-mono text-sm whitespace-nowrap text-ember tabular-nums opacity-0 transition-opacity"
          >
            +0 % seit {firstYear}
          </p>
        </div>
      </div>

      {/* The map. */}
      <div className="relative -mx-2 mt-2 sm:mx-0">
        <svg
          viewBox={`0 0 ${width} ${height.toFixed(1)}`}
          className="h-auto w-full overflow-visible"
          role="group"
          aria-label={`Karte der zwölf Berliner Bezirke, eingefärbt nach Angebotsmiete im Jahr ${year}`}
          onMouseLeave={() => setHovered(null)}
        >
          {shapes.map((shape, i) => {
            const value = values[shape.id];
            const dim = hovered != null && hovered !== shape.id;
            return (
              <motion.path
                key={shape.id}
                ref={(el) => {
                  if (el) paths.current.set(shape.id, el);
                  return () => void paths.current.delete(shape.id);
                }}
                d={shape.d}
                fill={rentToColor(series[shape.id]?.[firstYear])}
                fillRule="evenodd"
                stroke="var(--card)"
                strokeWidth={hovered === shape.id ? 2.5 : 1.25}
                strokeLinejoin="round"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={inView ? { opacity: dim ? 0.45 : 1, scale: 1 } : undefined}
                transition={{
                  opacity: { duration: dim || hovered ? 0.25 : 0.7, delay: hovered ? 0 : i * 0.045 },
                  scale: { duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: i * 0.045 },
                }}
                style={{ transformBox: "fill-box", transformOrigin: "center" }}
                className="cursor-pointer outline-none focus-visible:stroke-foreground"
                tabIndex={0}
                role="link"
                aria-label={`${shape.name}: ${value != null ? EUR2.format(value) : "keine Daten"} €/m² im Jahr ${year}. Zur Bezirksseite.`}
                onMouseEnter={() => setHovered(shape.id)}
                onFocus={() => setHovered(shape.id)}
                onBlur={() => setHovered(null)}
                onClick={() => open(shape)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") open(shape);
                }}
              />
            );
          })}
        </svg>

        {/* Tooltip, pinned to the district's label anchor. */}
        {hoveredShape && (
          <div
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-[calc(100%+10px)]"
            style={{
              left: `${(hoveredShape.labelX / width) * 100}%`,
              top: `${(hoveredShape.labelY / height) * 100}%`,
            }}
          >
            <div className="glass min-w-40 rounded-xl border border-border px-3 py-2 shadow-lg">
              <p className="text-sm font-semibold whitespace-nowrap">{hoveredShape.name}</p>
              <p className="mt-0.5 flex items-baseline gap-1.5 font-mono text-xs tabular-nums text-muted-foreground">
                <span className="text-base font-medium text-foreground">
                  {values[hoveredShape.id] != null ? EUR2.format(values[hoveredShape.id]!) : "—"}
                </span>
                €/m² · Platz {rankOf(hoveredShape.id) ?? "–"} von {shapes.length}
              </p>
              <p className="mt-1 inline-flex items-center gap-0.5 text-[11px] text-ember">
                Bezirksseite öffnen <ArrowUpRight className="size-3" />
              </p>
            </div>
          </div>
        )}

      </div>

      {/* Controls. */}
      <div className="mt-4 flex items-center gap-3 sm:gap-4">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? "Pausieren" : atEnd ? "Erneut abspielen" : "Abspielen"}
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground text-background shadow-md transition-transform hover:scale-105 active:scale-95"
        >
          {playing ? (
            <Pause className="size-4" />
          ) : atEnd ? (
            <RotateCcw className="size-4" />
          ) : (
            <Play className="size-4 translate-x-px" />
          )}
        </button>
        <div className="min-w-0 flex-1">
          <input
            ref={sliderEl}
            type="range"
            min={firstYear}
            max={lastYear}
            step={0.01}
            defaultValue={firstYear}
            onChange={(event) => {
              setTouched(true);
              setPlaying(false);
              seek(Number(event.target.value));
            }}
            onPointerUp={() => seek(Math.round(clock.current))}
            onKeyDown={(event) => {
              // Whole years per key press; the fine step is for dragging.
              const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
              if (!step) return;
              event.preventDefault();
              setTouched(true);
              setPlaying(false);
              seek(Math.min(lastYear, Math.max(firstYear, Math.round(clock.current) + step)));
            }}
            aria-label="Jahr wählen"
            aria-valuetext={String(year)}
            className="range-ember h-4 w-full"
          />
          <div className="mt-1 flex justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
            {years
              .filter((y, i) => i === years.length - 1 || ((y - years[0]) % 3 === 0 && years[years.length - 1] - y > 1))
              .map((y) => (
                <span key={y}>{y}</span>
              ))}
          </div>
        </div>
      </div>

      {/* Legend with the city mean riding along the ramp. */}
      <div className="mt-5 border-t border-border/70 pt-4">
        <div className="relative">
          <div className="h-2 rounded-full" style={{ background: rentGradientCss() }} aria-hidden />
          <div
            ref={markerEl}
            className="absolute -top-1 h-4 w-1 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-card"
            style={{ left: `${rentPosition(cityMean[firstYear]) * 100}%` }}
            aria-hidden
          />
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground">
          <span>6 €</span>
          <span>Median-Angebotsmiete, € / m² nettokalt</span>
          <span>21 €</span>
        </div>
      </div>
    </div>
  );
}
