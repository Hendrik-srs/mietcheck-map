"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ListOrdered,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  X,
} from "lucide-react";

import { RentHistoryChart } from "@/components/map/rent-history-chart";
import { CITIES, type CityId } from "@/lib/cities";
import type { CityMapData, MapDistrict } from "@/lib/data/city-map";
import { REGENSBURG_LAGE } from "@/lib/mietspiegel/regensburg";
import { signedPct } from "@/lib/mietspiegel/types";
import {
  PAID_RENT_DOMAIN,
  RENT_DOMAIN,
  rentGradientCss,
  rentPosition,
  rentToColor,
  type RentScale,
} from "@/lib/rent-color";
import { bezirkSlugForName } from "@/lib/slugs";
import { useMediaQuery } from "@/lib/use-media-query";

const EASE = [0.16, 1, 0.3, 1] as const;
export const EUR2 = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const NUM = new Intl.NumberFormat("de-DE");

/**
 * The cities show different things: Berlin has advertised rents, Regensburg
 * what sitting tenants pay. Every panel takes its wording and colour scale
 * from here, so a number is never shown without saying which of the two it is.
 */
const METRIC: Record<
  CityId,
  { title: string; basis: string; explain: string; scale: RentScale; rankingMax: number }
> = {
  berlin: {
    title: "Median-Angebotsmiete",
    basis: "Online-Inserate",
    explain: "Median neu inserierter Wohnungen. Liegt meist über dem, was in laufenden Verträgen gezahlt wird.",
    scale: RENT_DOMAIN,
    rankingMax: 22,
  },
  regensburg: {
    title: "Gezahlte Nettokaltmiete",
    basis: "vermietete Wohnungen",
    explain: "Durchschnitt aller laufenden Mietverträge am Zensus-Stichtag 15. Mai 2022. Neue Verträge liegen darüber.",
    scale: PAID_RENT_DOMAIN,
    rankingMax: 12,
  },
};

// ─── Timeline ─────────────────────────────────────────────────────────────

export function TimelineBar({
  years,
  year,
  playing,
  onYear,
  onTogglePlay,
  mean,
}: {
  years: number[];
  year: number;
  playing: boolean;
  onYear: (year: number) => void;
  onTogglePlay: () => void;
  mean: number | null;
}) {
  const first = years[0];
  const last = years[years.length - 1];
  const progress = ((year - first) / (last - first)) * 100;
  const atEnd = year >= last;

  return (
    <div className="glass-strong pointer-events-auto flex w-full items-center gap-3 rounded-2xl border border-border p-2.5 pr-4 shadow-xl sm:gap-4 sm:p-3 sm:pr-5">
      <button
        type="button"
        onClick={onTogglePlay}
        aria-label={playing ? "Zeitreise pausieren" : atEnd ? "Zeitreise ab 2012 abspielen" : "Zeitreise abspielen"}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-foreground text-background transition-transform hover:scale-105 active:scale-95"
      >
        {playing ? <Pause className="size-4" /> : atEnd ? <RotateCcw className="size-4" /> : <Play className="size-4 translate-x-px" />}
      </button>
      <div className="w-[4.2rem] shrink-0">
        <p className="eyebrow text-[10px]">Jahr</p>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p
            key={year}
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -12, opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="font-mono text-2xl leading-none font-medium tabular-nums"
          >
            {year}
          </motion.p>
        </AnimatePresence>
      </div>
      <div className="min-w-0 flex-1">
        <input
          type="range"
          min={first}
          max={last}
          step={1}
          value={year}
          onChange={(event) => onYear(Number(event.target.value))}
          aria-label="Jahr der Mietdaten"
          className="range-ember h-4 w-full"
          style={{ ["--progress" as string]: `${progress}%` }}
        />
        <div className="mt-0.5 flex justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
          {years
            .filter((y, i) => i === years.length - 1 || ((y - years[0]) % 3 === 0 && years[years.length - 1] - y > 1))
            .map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => onYear(y)}
                className={`-mx-1 -mb-1 inline-flex h-6 min-w-8 items-center justify-center transition-colors hover:text-foreground ${y === year ? "text-foreground" : ""}`}
              >
                {y}
              </button>
            ))}
        </div>
      </div>
      <div className="hidden w-32 shrink-0 md:block">
        <p className="eyebrow text-[10px]">Ø Berlin</p>
        <p className="font-mono text-lg leading-tight font-medium tabular-nums">
          {mean != null ? EUR2.format(mean) : "—"}
          <span className="ml-1 text-xs font-normal text-muted-foreground">€/m²</span>
        </p>
        <div className="relative mt-1 h-1.5 rounded-full" style={{ background: rentGradientCss() }}>
          {mean != null && (
            <motion.span
              className="absolute -top-1 h-3.5 w-1 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-background"
              animate={{ left: `${rentPosition(mean) * 100}%` }}
              transition={{ duration: 0.7, ease: EASE }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/** Stands in for the timeline where a city has a single year of data. */
export function SnapshotBar({
  city,
  year,
  mean,
}: {
  city: CityId;
  year: number;
  mean: number | null;
}) {
  const { title, scale } = METRIC[city];
  return (
    <div className="glass-strong pointer-events-auto flex w-full items-center gap-5 rounded-2xl border border-border px-5 py-3.5 shadow-xl">
      <div className="shrink-0">
        <p className="eyebrow text-[10px]">Stand</p>
        <p className="mt-1 font-mono text-2xl leading-none font-medium tabular-nums">{year}</p>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3 text-xs">
          <span className="truncate font-medium">{title}</span>
          <span className="shrink-0 font-mono tabular-nums">
            Ø {mean != null ? EUR2.format(mean) : "—"} <span className="text-muted-foreground">€/m²</span>
          </span>
        </div>
        <div className="relative mt-2 h-2 rounded-full" style={{ background: rentGradientCss() }}>
          {mean != null && (
            <span
              className="absolute -top-1 h-4 w-1 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-background"
              style={{ left: `${rentPosition(mean, scale) * 100}%` }}
            />
          )}
        </div>
        <div className="mt-1 flex justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
          <span>{scale.min} €</span>
          <span>{scale.max} €</span>
        </div>
      </div>
      <Link
        href={CITIES[city].href}
        className="hidden h-10 shrink-0 items-center gap-1.5 rounded-xl bg-foreground px-4 text-sm font-medium text-background sm:inline-flex"
      >
        Zur Stadtseite
        <ArrowRight className="size-4" />
      </Link>
    </div>
  );
}

// ─── Ranking ──────────────────────────────────────────────────────────────

export interface RankingEntry {
  id: string;
  name: string;
  value: number;
}

/**
 * Districts ordered by rent in the selected year. Rows carry `layout`, so
 * when the timeline plays they physically overtake each other — a small
 * bar-chart race that makes rank changes visible instead of just listed.
 */
export function RankingPanel({
  city,
  ranking,
  year,
  hovered,
  selected,
  onHover,
  onSelect,
  onClose,
}: {
  city: CityId;
  ranking: RankingEntry[];
  year: number;
  hovered: string | null;
  selected: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  onClose?: () => void;
}) {
  const { title, scale, rankingMax } = METRIC[city];
  return (
    <div className="glass-strong pointer-events-auto flex max-h-full flex-col overflow-hidden rounded-2xl border border-border shadow-xl">
      <div className="flex items-center justify-between gap-2 border-b border-border/70 px-4 py-3">
        <div>
          <p className="text-sm font-semibold">Ranking {year}</p>
          <p className="text-[11px] text-muted-foreground">{title}, € / m²</p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Ranking schließen"
            className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      <ol className="overflow-y-auto p-1.5" onMouseLeave={() => onHover(null)}>
        {ranking.map((d, i) => {
          const active = hovered === d.id || selected === d.id;
          return (
            <motion.li key={d.id} layout transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <button
                type="button"
                onMouseEnter={() => onHover(d.id)}
                onFocus={() => onHover(d.id)}
                onClick={() => onSelect(d.id)}
                className={`grid w-full grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1 rounded-xl px-2.5 py-2 text-left text-[13px] transition-colors ${
                  selected === d.id ? "bg-ember-soft" : active ? "bg-foreground/[0.06]" : ""
                }`}
              >
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">{i + 1}</span>
                <span className={`truncate ${active ? "font-semibold" : "font-medium"}`}>{d.name}</span>
                <span className="font-mono tabular-nums">{EUR2.format(d.value)}</span>
                <span className="col-span-2 col-start-2 h-1.5 overflow-hidden rounded-full bg-foreground/[0.06]">
                  <motion.span
                    className="block h-full rounded-full"
                    animate={{
                      width: `${(d.value / rankingMax) * 100}%`,
                      backgroundColor: rentToColor(d.value, scale),
                    }}
                    initial={false}
                    transition={{ duration: 0.7, ease: EASE }}
                  />
                </span>
              </button>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}

export function RankingToggle({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="glass-strong pointer-events-auto inline-flex h-10 items-center gap-2 rounded-full border border-border px-4 text-sm font-medium shadow-md"
    >
      <ListOrdered className="size-4" />
      Ranking
    </button>
  );
}

// ─── Region switcher ──────────────────────────────────────────────────────

export interface Region {
  id: string;
  name: string;
  pending: boolean;
}

export function RegionSwitcher({
  regions,
  active,
  onSelect,
  onOverview,
}: {
  regions: Region[];
  active: string;
  onSelect: (id: string) => void;
  onOverview: () => void;
}) {
  const [open, setOpen] = useState(false);
  const current = regions.find((r) => r.id === active);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="pointer-events-auto relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="glass flex h-10 items-center gap-2 rounded-full border border-border px-4 text-sm font-medium shadow-md transition-colors hover:border-foreground/25"
      >
        {current ? current.name : "Deutschland"}
        <ChevronDown className={`size-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            className="glass-strong absolute top-12 left-1/2 w-56 -translate-x-1/2 overflow-hidden rounded-2xl border border-border p-1 shadow-xl"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onOverview();
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors hover:bg-foreground/[0.06]"
            >
              <Maximize2 className="size-3.5 text-muted-foreground" />
              Ganz Deutschland
            </button>
            <div className="mx-2 my-1 h-px bg-border" />
            {regions.map((region) => (
              <button
                key={region.id}
                type="button"
                role="menuitem"
                disabled={region.pending}
                onClick={() => {
                  onSelect(region.id);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors hover:bg-foreground/[0.06] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
              >
                <span className="flex items-center gap-2">
                  {region.id === active ? <Check className="size-3.5 text-ember" /> : <span className="w-3.5" />}
                  {region.name}
                </span>
                {region.pending && <span className="text-xs text-muted-foreground">geplant</span>}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Tooltip ──────────────────────────────────────────────────────────────

export function HoverTooltip({
  x,
  y,
  name,
  value,
  rank,
  total,
  year,
}: {
  x: number;
  y: number;
  name: string;
  value: number | null;
  rank: number | null;
  total: number;
  year: number;
}) {
  return (
    <div
      className="pointer-events-none absolute z-20 hidden md:block"
      style={{ left: x + 16, top: y + 16 }}
    >
      <div className="glass-strong min-w-44 rounded-xl border border-border px-3 py-2 shadow-xl">
        <p className="text-sm font-semibold">{name}</p>
        <p className="mt-0.5 font-mono text-xs text-muted-foreground tabular-nums">
          <span className="text-base font-medium text-foreground">{value != null ? EUR2.format(value) : "—"}</span>{" "}
          €/m² · {year}
        </p>
        {rank != null && (
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Platz {rank} von {total} · Klick für Details
          </p>
        )}
      </div>
    </div>
  );
}

// ─── Detail panel ─────────────────────────────────────────────────────────

/**
 * Non-modal detail panel. A modal sheet blocked the map behind an overlay;
 * this one floats beside it on desktop and docks to the bottom on phones,
 * so clicking another district simply swaps the content.
 */
export function DetailPanel({
  open,
  onClose,
  children,
  panelKey,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  panelKey: string;
}) {
  const desktop = useMediaQuery("(min-width: 768px)");

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open &&
        (desktop ? (
          <motion.aside
            key="desktop"
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 40 }}
            transition={{ duration: 0.45, ease: EASE }}
            className="glass-strong pointer-events-auto absolute top-20 right-4 bottom-32 z-30 flex w-[23rem] flex-col overflow-hidden rounded-2xl border border-border shadow-2xl"
            aria-label="Details"
          >
            <CloseButton onClose={onClose} />
            <AnimatePresence mode="wait">
              <motion.div
                key={panelKey}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
                className="min-h-0 flex-1 overflow-y-auto"
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </motion.aside>
        ) : (
          <motion.aside
            key="mobile"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ duration: 0.45, ease: EASE }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 100 || info.velocity.y > 600) onClose();
            }}
            className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 flex max-h-[72vh] flex-col overflow-hidden rounded-t-3xl border-t border-border bg-popover shadow-2xl"
            aria-label="Details"
          >
            <div className="flex justify-center pt-2.5 pb-1">
              <span className="h-1.5 w-10 rounded-full bg-foreground/20" />
            </div>
            <CloseButton onClose={onClose} />
            <div className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">{children}</div>
          </motion.aside>
        ))}
    </AnimatePresence>
  );
}

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label="Details schließen"
      className="absolute top-3 right-3 z-10 inline-flex size-8 items-center justify-center rounded-full bg-foreground/[0.06] text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
    >
      <X className="size-4" />
    </button>
  );
}

export function DistrictDetails({
  city,
  district,
  year,
  rank,
  total,
  source,
}: {
  city: CityId;
  district: MapDistrict;
  year: number;
  rank: number | null;
  total: number;
  source: CityMapData["source"];
}) {
  const { name, district: noun } = CITIES[city];
  const { title, basis, explain, scale } = METRIC[city];
  const years = Object.keys(district.values).map(Number);
  const firstYear = Math.min(...years);
  const value = district.values[year] ?? null;
  const change =
    value != null && years.length > 1
      ? ((value - district.values[firstYear]) / district.values[firstYear]) * 100
      : null;
  const slug = city === "berlin" ? bezirkSlugForName(district.name) : null;

  return (
    <div className="p-5">
      <p className="eyebrow">
        {noun.singular} · {name}
      </p>
      <h2 className={`font-display mt-1 pr-8 break-words ${district.name.length > 24 ? "text-3xl" : "text-4xl"}`}>
        {district.name.replaceAll("–", "–\u200b")}
      </h2>

      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <div className="col-span-2 rounded-2xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">
            {title} {year}
          </p>
          <p className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono text-4xl font-medium tracking-tight tabular-nums">
              {value != null ? EUR2.format(value) : "—"}
            </span>
            <span className="text-sm text-muted-foreground">€ / m²</span>
          </p>
          <div className="mt-3 h-1.5 rounded-full" style={{ background: rentGradientCss() }}>
            {value != null && (
              <motion.span
                className="relative -top-1 block h-3.5 w-1 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-card"
                initial={false}
                animate={{ left: `${rentPosition(value, scale) * 100}%` }}
                transition={{ duration: 0.6, ease: EASE }}
              />
            )}
          </div>
          {district.samples[year] != null && (
            <p className="mt-3 text-[11px] text-muted-foreground">
              Basis: {NUM.format(district.samples[year])} {basis}
            </p>
          )}
        </div>
        <Stat label="Rang" value={rank != null ? `${rank} / ${total}` : "—"} />
        {city === "regensburg" ? (
          <Stat label="Lage im Mietspiegel" value={signedPct(REGENSBURG_LAGE[district.name]?.pct ?? 0)} />
        ) : (
          <Stat
            label={`seit ${firstYear}`}
            value={change != null ? `${change > 0 ? "+" : ""}${Math.round(change)} %` : "—"}
            tone={change != null && change > 0 ? "ember" : undefined}
          />
        )}
      </div>

      {years.length > 1 && (
        <div className="mt-5 rounded-2xl border border-border bg-card p-4">
          <RentHistoryChart values={district.values} highlightYear={year} />
        </div>
      )}

      <Link
        href={slug ? `/bezirk/${slug}` : `/check?stadt=${city}`}
        className="group mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-foreground text-sm font-medium text-background transition-all hover:gap-3"
      >
        {slug ? `Alles zu ${district.name}` : "Eigene Miete prüfen"}
        <ArrowRight className="size-4" />
      </Link>

      <p className="mt-4 text-[11px] text-pretty text-muted-foreground">
        {explain} Quelle:{" "}
        {source.url ? (
          <a
            href={source.url}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 hover:text-foreground"
          >
            {source.name}
            <ArrowUpRight className="inline size-3" aria-hidden />
          </a>
        ) : (
          source.name
        )}
      </p>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "ember" }) {
  return (
    <div className="rounded-2xl border border-border bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`mt-0.5 font-mono text-xl font-medium tabular-nums ${tone === "ember" ? "text-ember" : ""}`}>
        {value}
      </p>
    </div>
  );
}

export function StateDetails({
  name,
  rentMean,
  districtCount,
  year,
  city,
  onZoomIn,
}: {
  name: string;
  rentMean: number | null;
  districtCount: number;
  year: number;
  /** Covered city in this state, or the one to fall back to. */
  city: CityId;
  onZoomIn: (city: CityId) => void;
}) {
  return (
    <div className="p-5">
      <p className="eyebrow">Bundesland</p>
      <h2 className="font-display mt-1 pr-8 text-4xl">{name}</h2>
      {rentMean != null ? (
        <>
          <div className="mt-5 rounded-2xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">Ø der {districtCount} Bezirks-Mediane, {year}</p>
            <p className="mt-1 flex items-baseline gap-1.5">
              <span className="font-mono text-4xl font-medium tabular-nums">{EUR2.format(rentMean)}</span>
              <span className="text-sm text-muted-foreground">€ / m²</span>
            </p>
            <p className="mt-2 text-[11px] text-muted-foreground">Angebotsmieten laut IBB Wohnungsmarktbericht</p>
          </div>
          <button
            type="button"
            onClick={() => onZoomIn("berlin")}
            className="group mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-foreground text-sm font-medium text-background transition-all hover:gap-3"
          >
            In die Bezirke zoomen
            <ArrowRight className="size-4" />
          </button>
          <p className="mt-4 text-[11px] text-pretty text-muted-foreground">
            Der Wert mittelt die Bezirks-Mediane und dient der groben
            Einordnung. Für eine konkrete Wohnung zählt der Mietspiegel.
          </p>
        </>
      ) : (
        <div className="mt-5 rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">
          {city === "regensburg" ? (
            <>
              <p className="font-medium text-foreground">Daten für Regensburg.</p>
              <p className="mt-1 text-pretty">
                Für ganz {name} gibt es hier keinen Wert, aber für die 18 Stadtbezirke
                von Regensburg.
              </p>
              <button
                type="button"
                onClick={() => onZoomIn("regensburg")}
                className="group mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-foreground text-sm font-medium text-background transition-all hover:gap-3"
              >
                Nach Regensburg
                <ArrowRight className="size-4" />
              </button>
            </>
          ) : (
            <>
              <p className="font-medium text-foreground">Noch keine Daten.</p>
              <p className="mt-1 text-pretty">
                Für {name} sind noch keine Mietwerte eingelesen. Abgedeckt sind bisher
                Berlin und Regensburg.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
