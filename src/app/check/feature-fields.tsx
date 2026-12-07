"use client";

import { useState } from "react";
import { Check, ChevronDown, Minus, Plus } from "lucide-react";

import type { CityId } from "@/lib/cities";
import { BERLIN_FEATURE_GROUPS } from "@/lib/mietspiegel/berlin";
import {
  REGENSBURG_FEATURES,
  REGENSBURG_FLOORS,
  type FeatureGroup,
} from "@/lib/mietspiegel/regensburg";

/**
 * Optional details that move the comparative rent.
 *
 * Each city's Mietspiegel asks different questions, so the fields differ;
 * both stay folded away until wanted, because three inputs are enough for a
 * first answer. State is kept here rather than in the DOM: React resets
 * uncontrolled fields after a form action, and losing ten ticks to a typo in
 * the address would be maddening.
 */
export function FeatureFields({ city }: { city: CityId }) {
  return (
    <details className="group rounded-xl border border-border bg-muted/30 open:bg-transparent">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm [&::-webkit-details-marker]:hidden">
        <span>
          <span className="font-medium">Ausstattung angeben</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            Optional. Macht die Vergleichsmiete genauer, sobald ein Baujahr eingetragen ist.
          </span>
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-border/70 px-4 py-4">
        {city === "berlin" ? <BerlinGroups /> : <RegensburgFeatures />}
      </div>
    </details>
  );
}

type Level = -1 | 0 | 1;

const LEVELS: Array<{ value: Level; label: string; Icon: typeof Plus | null }> = [
  { value: -1, label: "eher schlechter", Icon: Minus },
  { value: 0, label: "normal", Icon: null },
  { value: 1, label: "eher besser", Icon: Plus },
];

function BerlinGroups() {
  const [levels, setLevels] = useState<Record<string, Level>>({});
  return (
    <div className="grid gap-4">
      <p className="text-xs text-pretty text-muted-foreground">
        Die fünf Merkmalgruppen der amtlichen Orientierungshilfe. Wähle „besser“ oder
        „schlechter“, wenn solche Merkmale überwiegen; jede Gruppe zählt 20 % der Spanne.
      </p>
      {BERLIN_FEATURE_GROUPS.map((group) => {
        const level = levels[group.id] ?? 0;
        return (
          <fieldset key={group.id} className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
            <legend className="sr-only">{group.label}</legend>
            <div className="min-w-0" aria-hidden>
              <p className="text-sm font-medium">{group.label}</p>
              <p className="text-xs text-pretty text-muted-foreground">
                {level < 0 ? group.minus : group.plus}
              </p>
            </div>
            <div className="inline-flex w-fit rounded-full border border-border bg-card p-0.5">
              {LEVELS.map(({ value, label, Icon }) => (
                <label
                  key={value}
                  className="inline-flex h-8 min-w-10 cursor-pointer items-center justify-center rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground has-checked:bg-foreground has-checked:text-background has-focus-visible:ring-2 has-focus-visible:ring-ember"
                >
                  <input
                    type="radio"
                    name={`gruppe_${group.id}`}
                    value={value}
                    checked={level === value}
                    onChange={() => setLevels((prev) => ({ ...prev, [group.id]: value }))}
                    className="sr-only"
                  />
                  {Icon ? <Icon className="size-3.5" aria-hidden /> : "normal"}
                  {Icon && <span className="sr-only">{label}</span>}
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

const GROUP_LABEL: Record<FeatureGroup, string> = {
  wohnung: "Wohnung",
  bad: "Bad",
  haus: "Haus und Umgebung",
};

function RegensburgFeatures() {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [floor, setFloor] = useState<string>("mittel");
  const [measures, setMeasures] = useState("0");

  const toggle = (id: string) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const selectClass =
    "h-10 w-full rounded-xl border border-input bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ember";

  return (
    <div className="grid gap-5">
      {(Object.keys(GROUP_LABEL) as FeatureGroup[]).map((group) => (
        <fieldset key={group}>
          <legend className="text-sm font-medium">{GROUP_LABEL[group]}</legend>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {REGENSBURG_FEATURES.filter((f) => f.group === group).map((feature) => (
              <label
                key={feature.id}
                className="group/chip inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs transition-colors hover:border-foreground/40 has-checked:border-foreground has-checked:bg-foreground has-checked:text-background has-focus-visible:ring-2 has-focus-visible:ring-ember"
              >
                <input
                  type="checkbox"
                  name="merkmal"
                  value={feature.id}
                  checked={chosen.has(feature.id)}
                  onChange={() => toggle(feature.id)}
                  className="sr-only"
                />
                <Check className="hidden size-3 group-has-checked/chip:block" aria-hidden />
                {feature.label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-medium">
          Bodenbelag
          <select
            name="boden"
            value={floor}
            onChange={(e) => setFloor(e.target.value)}
            className={`${selectClass} font-normal`}
          >
            {REGENSBURG_FLOORS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Seit 2020 modernisiert
          <select
            name="modernisierungen"
            value={measures}
            onChange={(e) => setMeasures(e.target.value)}
            className={`${selectClass} font-normal`}
          >
            <option value="0">nichts davon</option>
            <option value="1">eins von Bad, Elektrik, Boden</option>
            <option value="2">zwei davon</option>
            <option value="3">alle drei</option>
          </select>
        </label>
      </div>
    </div>
  );
}
