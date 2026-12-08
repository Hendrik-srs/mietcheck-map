"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";

import { Select } from "@/components/ui/select";
import {
  REGENSBURG_LAGE,
  REGENSBURG_LAST_YEAR,
  REGENSBURG_SIZE,
  regensburgReference,
  type RegensburgFeature,
} from "@/lib/mietspiegel/regensburg";
import { useEarlyInput } from "@/lib/use-early-input";

const EUR2 = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const EUR0 = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });

const DISTRICTS = Object.keys(REGENSBURG_LAGE).sort((a, b) => a.localeCompare(b, "de"));
const FIRST_YEAR = 1900;
const EXTRAS: Array<{ id: RegensburgFeature; label: string }> = [
  { id: "einbaukueche", label: "Einbauküche" },
  { id: "fussbodenheizung", label: "Fußbodenheizung" },
  { id: "rolllaeden", label: "Elektrische Rollläden" },
  { id: "garten", label: "Eigener Garten" },
  { id: "tiefgarage", label: "Tiefgarage inklusive" },
  { id: "aufzug", label: "Aufzug" },
  { id: "hochhaus", label: "Mehr als 4 Geschosse" },
  { id: "supermarkt", label: "Supermarkt über 1 km entfernt" },
];

/** `plot` is the curve's share of the width; the rest holds the axis labels. */
const CHART = { width: 520, plot: 484, height: 190, top: 14, bottom: 24, min: 7, max: 22 };
const xOf = (size: number) =>
  ((size - REGENSBURG_SIZE.min) / (REGENSBURG_SIZE.max - REGENSBURG_SIZE.min)) * CHART.plot;
const yOf = (rent: number) =>
  CHART.top +
  (1 - (rent - CHART.min) / (CHART.max - CHART.min)) * (CHART.height - CHART.top - CHART.bottom);

/**
 * The Mietspiegel as something to play with: move the sliders and the same
 * function the Fairness-Check uses recalculates the comparative rent. The
 * curve shows the one effect a table hides well — small flats cost far more
 * per square metre.
 */
export function MietspiegelLab() {
  const [size, setSize] = useState(60);
  const [year, setYear] = useState(1972);
  const [district, setDistrict] = useState("Westenviertel");
  const [features, setFeatures] = useState<RegensburgFeature[]>([]);

  const districtRef = useEarlyInput<HTMLSelectElement>(district, setDistrict);

  const at = (sizeSqm: number) =>
    regensburgReference({ stadtbezirk: district, baujahr: year, sizeSqm, features })!;
  const current = at(size);

  const points: string[] = [];
  const band: string[] = [];
  for (let s = REGENSBURG_SIZE.min; s <= REGENSBURG_SIZE.max; s += 2) {
    const ref = at(s);
    points.push(`${xOf(s).toFixed(1)},${yOf(ref.local).toFixed(1)}`);
    band.push(`${xOf(s).toFixed(1)},${yOf(ref.upper).toFixed(1)}`);
    band.unshift(`${xOf(s).toFixed(1)},${yOf(ref.lower).toFixed(1)}`);
  }

  return (
    <div className="surface grid overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="grid content-start gap-6 p-6 sm:p-8">
        <Slider
          label="Wohnfläche"
          value={size}
          display={`${size} m²`}
          min={REGENSBURG_SIZE.min}
          max={REGENSBURG_SIZE.max}
          onChange={setSize}
        />
        <Slider
          label="Baujahr"
          value={year}
          display={year <= FIRST_YEAR ? `bis ${FIRST_YEAR}` : String(year)}
          min={FIRST_YEAR}
          max={REGENSBURG_LAST_YEAR}
          onChange={setYear}
        />
        <label className="grid gap-2 text-sm font-medium">
          Stadtbezirk
          <Select ref={districtRef} value={district} onChange={(e) => setDistrict(e.target.value)}>
            {DISTRICTS.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </Select>
        </label>
        <fieldset>
          <legend className="text-sm font-medium">Ausstattung</legend>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {EXTRAS.map(({ id, label }) => (
              <label
                key={id}
                className="inline-flex min-h-8 cursor-pointer items-center rounded-full border border-border bg-card px-3 text-xs transition-colors hover:border-foreground/40 has-checked:border-foreground has-checked:bg-foreground has-checked:text-background has-focus-visible:ring-2 has-focus-visible:ring-ember"
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={features.includes(id)}
                  onChange={(e) =>
                    setFeatures((prev) =>
                      e.target.checked ? [...prev, id] : prev.filter((f) => f !== id),
                    )
                  }
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="border-t border-border bg-muted/40 p-6 sm:p-8 lg:border-t-0 lg:border-l">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div aria-live="polite">
            <p className="eyebrow">Ortsübliche Vergleichsmiete</p>
            <p className="mt-1 font-mono text-5xl font-medium tracking-tight tabular-nums">
              {EUR2.format(current.local)}
              <span className="ml-1.5 text-base font-normal text-muted-foreground">€/m²</span>
            </p>
          </div>
          <p className="font-mono text-sm text-muted-foreground tabular-nums">
            {EUR0.format(current.local * size)} € kalt im Monat
          </p>
        </div>

        <svg
          viewBox={`0 0 ${CHART.width} ${CHART.height}`}
          className="mt-5 h-auto w-full overflow-visible"
          role="img"
          aria-label="Vergleichsmiete je Quadratmeter nach Wohnfläche: hoch bei kleinen Wohnungen, ab etwa 60 Quadratmetern fast gleich"
        >
          {[8, 12, 16, 20].map((v) => (
            <g key={v}>
              <line x1={0} x2={CHART.plot} y1={yOf(v)} y2={yOf(v)} className="stroke-border" strokeDasharray="2 5" />
              <text x={CHART.width} y={yOf(v)} dominantBaseline="middle" textAnchor="end" className="fill-muted-foreground font-mono text-[10px]">
                {v} €
              </text>
            </g>
          ))}
          <polygon points={band.join(" ")} className="fill-ember/15" />
          <polyline points={points.join(" ")} fill="none" className="stroke-ember" strokeWidth={2.5} strokeLinejoin="round" />
          <line
            x1={xOf(size)}
            x2={xOf(size)}
            y1={yOf(current.local)}
            y2={CHART.height - CHART.bottom}
            className="stroke-foreground/40"
            strokeDasharray="3 3"
          />
          <circle cx={xOf(size)} cy={yOf(current.local)} r={6} className="fill-foreground stroke-card" strokeWidth={3} />
          {[20, 60, 100, 140].map((s) => (
            <text key={s} x={xOf(s)} y={CHART.height - 6} textAnchor={s === 20 ? "start" : "middle"} className="fill-muted-foreground font-mono text-[10px]">
              {s} m²
            </text>
          ))}
        </svg>

        <dl className="mt-4 font-mono text-xs">
          {current.steps.map((step, i) => {
            const total = i === current.steps.length - 1;
            return (
              <div
                key={step.label}
                className={`flex justify-between gap-4 py-1 ${
                  total ? "mt-1 border-t-2 border-foreground/80 pt-2 text-sm font-semibold" : "text-muted-foreground"
                }`}
              >
                <dt>{step.label}</dt>
                <dd className="shrink-0 tabular-nums">{step.value}</dd>
              </div>
            );
          })}
        </dl>
        <Link
          href="/check?stadt=regensburg"
          className="group mt-6 inline-flex items-center gap-1.5 text-sm font-medium"
        >
          Mit der eigenen Adresse prüfen
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
        </Link>
      </div>
    </div>
  );
}

function Slider({
  label,
  value,
  display,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const ref = useEarlyInput<HTMLInputElement>(String(value), (v) => onChange(Number(v)));
  return (
    <label className="grid gap-2 text-sm font-medium">
      <span className="flex items-baseline justify-between">
        {label}
        <span className="font-mono text-base tabular-nums">{display}</span>
      </span>
      <input
        ref={ref}
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={display}
        className="range-ember h-6 w-full"
        style={{ ["--progress" as string]: `${((value - min) / (max - min)) * 100}%` }}
      />
    </label>
  );
}
