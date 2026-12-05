"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Heart,
  Info,
  Loader2,
  RotateCcw,
  Sparkles,
} from "lucide-react";

import { CountUp } from "@/components/motion/count-up";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AddressSuggestion } from "@/app/api/adress-vorschlaege/route";
import type { Verdict } from "@/lib/data/fairness";
import type { MietspiegelVerdict } from "@/lib/data/mietspiegel";
import { bezirkSlugForName } from "@/lib/slugs";
import { AddressInput } from "./address-input";
import { CheckProgress } from "./check-progress";
import { runFairnessCheck, type CheckFormState } from "./actions";

const initialState: CheckFormState = { status: "idle" };
const EASE = [0.16, 1, 0.3, 1] as const;

const eur = (value: number) =>
  new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(value);

const eur2 = (value: number) =>
  new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

const pct = (value: number) =>
  `${value > 0 ? "+" : ""}${value.toLocaleString("de-DE", {
    maximumFractionDigits: 1,
  })} %`;

/**
 * A worked example so anyone can try the check without knowing a Berlin
 * address — the one-click path for a first visit.
 */
const DEMO = {
  address: "Sonnenallee 100, 12045 Berlin",
  sizeSqm: "62",
  monthlyRent: "850",
  buildingYear: "1965",
};

interface Prefill {
  address: string;
  picked: { lat: number; lon: number } | null;
  sizeSqm: string;
  monthlyRent: string;
  buildingYear: string;
}

/**
 * Wrapper that owns the "start over" action. useActionState has no reset,
 * so a fresh check is a fresh component instance.
 */
export function CheckExperience({
  marketMean,
  marketYear,
}: {
  marketMean: number | null;
  marketYear: number | null;
}) {
  const [round, setRound] = useState(0);
  return (
    <CheckForm
      key={round}
      marketMean={marketMean}
      marketYear={marketYear}
      onReset={() => {
        setRound((r) => r + 1);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }}
    />
  );
}

function CheckForm({
  marketMean,
  marketYear,
  onReset,
}: {
  marketMean: number | null;
  marketYear: number | null;
  onReset: () => void;
}) {
  const [state, formAction, pending] = useActionState(runFairnessCheck, initialState);
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [demoLoading, setDemoLoading] = useState(false);
  const [highlightSubmit, setHighlightSubmit] = useState(false);
  /** The state the demo replaced — its errors belong to the old input. */
  const [staleState, setStaleState] = useState<CheckFormState | null>(null);

  const success = state.status === "success" && state.result;

  useEffect(() => {
    if (success) window.scrollTo({ top: 0, behavior: "smooth" });
  }, [success]);

  const fillDemo = async () => {
    setDemoLoading(true);
    let picked: Prefill["picked"] = null;
    let address = DEMO.address;
    try {
      const res = await fetch(`/api/adress-vorschlaege?q=${encodeURIComponent(DEMO.address)}`);
      const body = (await res.json()) as { suggestions: AddressSuggestion[] };
      const hit = body.suggestions.find((s) => s.kind === "address" && s.lat != null);
      if (hit && hit.lat != null && hit.lon != null) {
        picked = { lat: hit.lat, lon: hit.lon };
        address = hit.label;
      }
    } catch {
      // The server geocodes the text instead.
    }
    setPrefill({ ...DEMO, address, picked });
    setStaleState(state);
    setFormKey((k) => k + 1);
    setDemoLoading(false);
    setHighlightSubmit(true);
    window.setTimeout(() => setHighlightSubmit(false), 2400);
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      {success ? (
        <motion.div
          key="result"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.6, ease: EASE }}
        >
          <ResultPanel state={state} onReset={onReset} />
        </motion.div>
      ) : (
        <motion.div
          key="form"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16, filter: "blur(4px)" }}
          transition={{ duration: 0.45, ease: EASE }}
          className="surface relative overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-5 py-4 sm:px-7">
            <div>
              <p className="font-semibold">Deine Wohnung</p>
              <p className="text-xs text-muted-foreground">Drei Angaben genügen, das Baujahr macht es genauer.</p>
            </div>
            <button
              type="button"
              onClick={fillDemo}
              disabled={demoLoading || pending}
              className="group inline-flex items-center gap-1.5 rounded-full border border-ember/30 bg-ember-soft px-3.5 py-1.5 text-xs font-medium text-ember transition-all hover:border-ember/60 disabled:opacity-60"
            >
              {demoLoading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Sparkles className="size-3.5 transition-transform group-hover:rotate-12" />
              )}
              Beispiel ausfüllen
            </button>
          </div>

          <FormFields
            key={formKey}
            state={state}
            prefill={prefill}
            showErrors={state !== staleState}
            formAction={formAction}
            pending={pending}
            highlightSubmit={highlightSubmit}
            marketMean={marketMean}
            marketYear={marketYear}
          />

          <AnimatePresence>{pending && <CheckProgress />}</AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function FormFields({
  state,
  prefill,
  showErrors,
  formAction,
  pending,
  highlightSubmit,
  marketMean,
  marketYear,
}: {
  state: CheckFormState;
  prefill: Prefill | null;
  showErrors: boolean;
  formAction: (payload: FormData) => void;
  pending: boolean;
  highlightSubmit: boolean;
  marketMean: number | null;
  marketYear: number | null;
}) {
  const v = prefill
    ? { ...prefill, share: false }
    : (state.values ?? {
        address: "",
        sizeSqm: "",
        monthlyRent: "",
        buildingYear: "",
        share: false,
      });
  const e = showErrors ? (state.errors ?? {}) : {};

  // Size and rent are controlled so the price per m² can be previewed live.
  const [size, setSize] = useState(v.sizeSqm);
  const [rent, setRent] = useState(v.monthlyRent);
  const sizeNum = Number(size.replace(",", "."));
  const rentNum = Number(rent.replace(",", "."));
  const preview =
    sizeNum > 5 && rentNum > 50 && Number.isFinite(rentNum / sizeNum) ? rentNum / sizeNum : null;
  const vsMarket = preview != null && marketMean ? ((preview - marketMean) / marketMean) * 100 : null;

  return (
    <form action={formAction} className="grid gap-6 px-5 py-6 sm:px-7 sm:py-7">
      <div className="grid gap-2">
        <Label htmlFor="address">Adresse in Berlin</Label>
        <AddressInput
          defaultValue={v.address}
          defaultPicked={prefill?.picked ?? null}
          invalid={Boolean(e.address)}
        />
        {e.address ? (
          <p className="text-sm text-destructive">{e.address}</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Tippen und aus den Vorschlägen wählen. Die Adresse wird nur für den
            Vergleich verwendet und nicht gespeichert.
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-2">
          <Label htmlFor="sizeSqm">Wohnfläche</Label>
          <div className="relative">
            <Input
              id="sizeSqm"
              name="sizeSqm"
              type="number"
              inputMode="decimal"
              min="6"
              max="999"
              step="0.5"
              required
              placeholder="62"
              value={size}
              onChange={(event) => setSize(event.target.value)}
              aria-invalid={Boolean(e.sizeSqm) || undefined}
              className="h-11 rounded-xl pr-11 text-[15px] tabular-nums"
            />
            <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-muted-foreground">
              m²
            </span>
          </div>
          {e.sizeSqm && <p className="text-sm text-destructive">{e.sizeSqm}</p>}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="monthlyRent">Kaltmiete pro Monat</Label>
          <div className="relative">
            <Input
              id="monthlyRent"
              name="monthlyRent"
              type="number"
              inputMode="decimal"
              min="51"
              max="19999"
              step="1"
              required
              placeholder="850"
              value={rent}
              onChange={(event) => setRent(event.target.value)}
              aria-invalid={Boolean(e.monthlyRent) || undefined}
              className="h-11 rounded-xl pr-9 text-[15px] tabular-nums"
            />
            <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-muted-foreground">
              €
            </span>
          </div>
          {e.monthlyRent && <p className="text-sm text-destructive">{e.monthlyRent}</p>}
        </div>
      </div>

      {/* Live preview — instant feedback before anything is submitted. */}
      <AnimatePresence initial={false}>
        {preview != null && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.35, ease: EASE }}
            className="-mt-2 overflow-hidden"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-xl bg-muted/60 px-4 py-3">
              <p className="text-sm">
                <span className="text-muted-foreground">Das sind </span>
                <span className="font-mono text-base font-semibold tabular-nums">
                  {eur2(preview)}
                </span>
                <span className="text-muted-foreground"> pro m²</span>
              </p>
              {vsMarket != null && marketYear && (
                <p className="text-xs text-muted-foreground">
                  Berliner Angebots-Ø {marketYear}:{" "}
                  <span className="font-mono">{eur2(marketMean!)}</span>{" "}
                  <span className={vsMarket > 0 ? "text-caution" : "text-positive"}>
                    ({pct(vsMarket)})
                  </span>
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid gap-2">
        <Label htmlFor="buildingYear">
          Baujahr <span className="font-normal text-muted-foreground">(optional, empfohlen)</span>
        </Label>
        <Input
          id="buildingYear"
          name="buildingYear"
          type="number"
          inputMode="numeric"
          min="1800"
          max="2099"
          step="1"
          placeholder="1965"
          defaultValue={v.buildingYear}
          aria-invalid={Boolean(e.buildingYear) || undefined}
          className="h-11 rounded-xl text-[15px] tabular-nums"
        />
        {e.buildingYear ? (
          <p className="text-sm text-destructive">{e.buildingYear}</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Mit Baujahr prüfen wir zusätzlich gegen den Berliner Mietspiegel 2024 —
            die rechtlich maßgebliche Vergleichsmiete.
          </p>
        )}
      </div>

      <div
        className={`rounded-xl border p-4 transition-colors ${
          e.share ? "border-destructive/50 bg-destructive/5" : "border-border bg-muted/30"
        }`}
      >
        <label htmlFor="share" className="flex cursor-pointer items-start gap-3 text-sm">
          <input
            type="checkbox"
            id="share"
            name="share"
            defaultChecked={v.share}
            className="mt-0.5 size-4 shrink-0 rounded border-input accent-[var(--ember)]"
          />
          <span>
            <span className="font-medium">Anonym zur Datenbasis beitragen</span>
            <span className="mt-1 block text-xs text-muted-foreground">
              Gespeichert werden nur Bezirk, Wohnfläche, Kaltmiete und ggf. das
              Baualter — <strong>keine</strong> Adresse, keine E-Mail, keine IP.
              Sichtbar erst nach manueller Prüfung.
            </span>
          </span>
        </label>
        {e.share && (
          <p className="mt-3 border-t border-destructive/20 pt-3 text-sm text-destructive">{e.share}</p>
        )}
      </div>

      {e._form && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {e._form}
        </div>
      )}

      <div className="flex flex-col-reverse items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-sm text-xs text-muted-foreground">
          Ersetzt keine Rechtsberatung. Sondermerkmale wie Ausstattung oder
          Modernisierung fließen nicht ein.
        </p>
        <button
          type="submit"
          disabled={pending}
          className={`group relative inline-flex h-12 w-full shrink-0 items-center justify-center gap-2 overflow-hidden rounded-full bg-foreground px-7 text-[15px] font-medium text-background shadow-lg shadow-foreground/20 transition-all hover:gap-3 disabled:opacity-70 sm:w-auto ${
            highlightSubmit ? "ring-4 ring-ember/40" : ""
          }`}
        >
          {highlightSubmit && (
            <span className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-background/25 to-transparent" />
          )}
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          {pending ? "Wird geprüft …" : "Miete prüfen"}
          {!pending && <ArrowRight className="size-4" />}
        </button>
      </div>
    </form>
  );
}

// ─── Result ────────────────────────────────────────────────────────────────

type Style = { ring: string; bg: string; text: string; dot: string; Icon: typeof CheckCircle2 };

const POSITIVE: Style = {
  ring: "ring-positive/40",
  bg: "bg-positive/10",
  text: "text-positive",
  dot: "var(--positive)",
  Icon: CheckCircle2,
};
const NEUTRAL: Style = {
  ring: "ring-sky-500/40",
  bg: "bg-sky-500/10",
  text: "text-sky-700 dark:text-sky-400",
  dot: "rgb(14 165 233)",
  Icon: Info,
};
const CAUTION: Style = {
  ring: "ring-caution/50",
  bg: "bg-caution/10",
  text: "text-amber-700 dark:text-caution",
  dot: "var(--caution)",
  Icon: AlertTriangle,
};
const DANGER: Style = {
  ring: "ring-destructive/40",
  bg: "bg-destructive/10",
  text: "text-destructive",
  dot: "var(--destructive)",
  Icon: AlertCircle,
};

const verdictStyle: Record<Verdict, Style> = {
  guenstig: POSITIVE,
  marktueblich: NEUTRAL,
  ueber_markt: CAUTION,
  weit_ueber_markt: DANGER,
};

const mietspiegelStyle: Record<MietspiegelVerdict, Style> = {
  unter_spanne: POSITIVE,
  in_spanne_unten: POSITIVE,
  in_spanne_mitte: NEUTRAL,
  in_spanne_oben: NEUTRAL,
  ueber_mietpreisbremse: CAUTION,
  ueber_spanne: DANGER,
};

const wohnlageLabels: Record<"einfach" | "mittel" | "gut", string> = {
  einfach: "einfach",
  mittel: "mittel",
  gut: "gut",
};

const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.12, delayChildren: 0.1 } },
};
const rise = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE } },
};

/**
 * Result view.
 *
 * The check produces two judgements that routinely disagree: the market
 * median says what landlords currently ask, the Mietspiegel says what the
 * law considers reasonable. A flat can sit below the market and still be
 * over the legal limit — showing both as equals read as a contradiction,
 * so the legally relevant one leads and the market figure follows as
 * context, with the reason for the gap stated once in plain words.
 */
function ResultPanel({ state, onReset }: { state: CheckFormState; onReset: () => void }) {
  if (!state.result) return null;
  const {
    address,
    displayName,
    sizeSqm,
    monthlyRent,
    buildingYear,
    district,
    assessment,
    mietspiegel,
    shared,
  } = state.result;

  const marketStyle = verdictStyle[assessment.verdict];
  const legalStyle = mietspiegel ? mietspiegelStyle[mietspiegel.verdict] : null;
  // The Mietspiegel answers "may they charge this?", which is the question
  // worth acting on. Without a building year we only have the market view.
  const lead = mietspiegel && legalStyle ? legalStyle : marketStyle;
  const leadLabel = mietspiegel ? mietspiegel.verdictLabel : assessment.verdictLabel;
  const leadText = mietspiegel ? mietspiegel.verdictDescription : assessment.verdictDescription;
  const slug = bezirkSlugForName(district.parentDistrictName);

  return (
    <motion.div className="grid gap-5" variants={stagger} initial="hidden" animate="show">
      {shared && (
        <motion.div
          variants={rise}
          className="flex items-start gap-3 rounded-2xl border border-positive/30 bg-positive/10 px-4 py-3 text-sm"
        >
          <Heart className="mt-0.5 size-4 shrink-0 text-positive" />
          <span>
            <strong>Danke für deinen Beitrag.</strong> Deine Miete wurde anonym
            zur Sichtprüfung gespeichert.
          </span>
        </motion.div>
      )}

      {/* 1 — The answer, with the number it rests on. */}
      <motion.section variants={rise} className={`surface overflow-hidden ring-2 ${lead.ring}`}>
        <div className="px-5 pt-6 sm:px-8 sm:pt-8">
          <div className={`inline-flex items-center gap-2 rounded-full ${lead.bg} px-3 py-1 ${lead.text}`}>
            <lead.Icon className="size-4" />
            <span className="text-xs font-semibold tracking-wide uppercase">
              {mietspiegel ? "Mietspiegel 2024" : "Marktvergleich"} · {leadLabel}
            </span>
          </div>
          <p className="mt-5 flex items-baseline gap-2">
            <span className="font-mono text-5xl font-medium tracking-tight tabular-nums sm:text-6xl">
              <CountUp value={assessment.pricePerSqm} decimals={2} duration={1.2} /> €
            </span>
            <span className="text-lg text-muted-foreground">/ m²</span>
          </p>
          <p className="mt-3 max-w-xl text-pretty text-muted-foreground">{leadText}</p>
        </div>

        <div className="grid gap-4 px-5 pt-6 pb-6 sm:px-8 sm:pb-8">
          {mietspiegel && <MietspiegelScale mietspiegel={mietspiegel} style={lead} />}

          {mietspiegel?.potentialMietpreisbremseViolation && (
            <div className="rounded-xl border border-caution/40 bg-caution/10 px-4 py-3 text-sm text-pretty">
              <strong className="text-amber-700 dark:text-caution">Mietpreisbremse:</strong> Deine
              Miete liegt über dem Mittelwert + 10 % ({eur2(mietspiegel.mietpreisbremseLimitEurPerSqm)}{" "}
              / m²). Berlin ist Mietpreisbremsen-Gebiet — je nach Ausstattung und
              Ausnahmen kann das ein Verstoß sein. Prüfen lassen beim{" "}
              <a
                href="https://www.berliner-mieterverein.de/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2"
              >
                Berliner Mieterverein
              </a>{" "}
              oder einer Fachanwaltskanzlei für Mietrecht.
            </div>
          )}

          {!mietspiegel && (
            <div className="rounded-xl border border-dashed border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
              Mit dem <strong className="text-foreground">Baujahr</strong> prüfen
              wir zusätzlich gegen den Mietspiegel 2024 — den rechtlich
              maßgeblichen Wert jeder Mietpreisbremsen-Prüfung.
            </div>
          )}
        </div>
      </motion.section>

      {/* 2 — Both yardsticks side by side, and why they differ. */}
      <motion.section variants={rise} className="surface p-5 sm:p-7">
        <p className="font-semibold">Zwei Maßstäbe</p>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">
          {mietspiegel
            ? "Was verlangt wird und was zulässig ist, sind zwei verschiedene Zahlen — genau daran setzt die Mietpreisbremse an."
            : "Angebotsmieten zeigen, was aktuell verlangt wird — nicht, was rechtlich zulässig ist."}
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <Yardstick
            label="Markt heute"
            sub={`Angebotsmieten ${district.parentDistrictName}`}
            value={eur2(assessment.comparisonMedian)}
            delta={pct(assessment.deviationPct)}
            deltaTone={assessment.deviationPct > 0 ? "over" : "under"}
          />
          {mietspiegel ? (
            <Yardstick
              label="Rechtlich üblich"
              sub={`Mietspiegel 2024 · ${mietspiegel.row.baualterLabel}`}
              value={eur2(mietspiegel.row.valueMedianEurPerSqm)}
              delta={`${mietspiegel.deviationFromMedianEurPerSqm > 0 ? "+" : "−"}${eur2(
                Math.abs(mietspiegel.deviationFromMedianEurPerSqm),
              )} / m²`}
              deltaTone={mietspiegel.deviationFromMedianEurPerSqm > 0 ? "over" : "under"}
            />
          ) : (
            <div className="flex items-center rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
              Baujahr angeben, um den Mietspiegel-Wert zu sehen.
            </div>
          )}
        </div>
        {mietspiegel && mietspiegel.monthlyDeviationFromMedian > 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Gegenüber dem Mietspiegel-Mittelwert zahlst du{" "}
            <strong className="font-mono text-foreground">
              {eur(mietspiegel.monthlyDeviationFromMedian)}
            </strong>{" "}
            mehr im Monat — <span className="font-mono">{eur(mietspiegel.yearlyDeviationFromMedian)}</span> im Jahr.
          </p>
        ) : assessment.monthlyOverpay > 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Gegenüber dem Marktmedian zahlst du{" "}
            <strong className="font-mono text-foreground">{eur(assessment.monthlyOverpay)}</strong>{" "}
            mehr im Monat, <span className="font-mono">{eur(assessment.yearlyOverpay)}</span> im Jahr.
          </p>
        ) : null}
      </motion.section>

      {/* 3 — What the answer was computed from, sources included. */}
      <motion.section variants={rise} className="surface p-5 sm:p-7">
        <p className="font-semibold">Grundlage</p>
        <div className="mt-4 grid gap-3 text-sm">
          <Row
            label="Adresse"
            value={address}
            // Only when it adds something: picking a suggestion makes the two
            // identical, and the raw geocoder string is noise next to a clean
            // address the user already recognises.
            note={displayName !== address ? displayName : undefined}
          />
          <Row
            label="Bezirk"
            value={district.parentDistrictName}
            note={district.districtLevel === "ortsteil" ? `Ortsteil ${district.districtName}` : undefined}
          />
          {district.wohnlage && (
            <Row
              label="Wohnlage"
              value={wohnlageLabels[district.wohnlage]}
              note={
                district.wohnlageDistanceM != null && district.wohnlageDistanceM > 50
                  ? `nächste klassifizierte Adresse ${Math.round(district.wohnlageDistanceM)} m entfernt`
                  : "amtlich klassifiziert, Mietspiegel 2024"
              }
            />
          )}
          <Row
            label="Wohnung"
            value={`${sizeSqm.toLocaleString("de-DE")} m² · ${eur(monthlyRent)} kalt`}
            note={buildingYear != null ? `Baujahr ${buildingYear}` : undefined}
          />
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border/70 pt-4 text-xs text-muted-foreground">
          <span>Quellen:</span>
          {district.rentSourceUrl && district.rentSourceName && (
            <a
              href={district.rentSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-foreground"
            >
              {district.rentSourceName}
              <ExternalLink className="size-3" />
            </a>
          )}
          {mietspiegel && <span>Berliner Mietspiegel 2024</span>}
          <Link href="/quellen" className="hover:text-foreground">
            alle Quellen
          </Link>
        </div>
      </motion.section>

      <motion.div variants={rise} className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onReset}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-transform hover:scale-[1.02]"
        >
          <RotateCcw className="size-4" />
          Neue Prüfung
        </button>
        {slug && (
          <Link
            href={`/bezirk/${slug}`}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-medium transition-colors hover:border-foreground/30"
          >
            Mieten in {district.parentDistrictName}
            <ArrowRight className="size-4" />
          </Link>
        )}
        <Link
          href="/karte"
          className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Zur Karte
        </Link>
      </motion.div>
    </motion.div>
  );
}

/** One of the two comparison figures, shown as a compact stat. */
function Yardstick({
  label,
  sub,
  value,
  delta,
  deltaTone,
}: {
  label: string;
  sub: string;
  value: string;
  delta: string;
  deltaTone: "over" | "under";
}) {
  return (
    <div className="rounded-xl border border-border bg-background/50 px-4 py-3.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="eyebrow">{label}</span>
        <span
          className={`font-mono text-xs font-medium tabular-nums ${
            deltaTone === "over" ? "text-amber-700 dark:text-caution" : "text-positive"
          }`}
        >
          {delta}
        </span>
      </div>
      <div className="mt-1.5 font-mono text-2xl font-medium tabular-nums">{value}</div>
      <div className="mt-0.5 text-xs text-muted-foreground">{sub}</div>
    </div>
  );
}

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="grid grid-cols-[100px_1fr] gap-3 sm:grid-cols-[140px_1fr]">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0">
        <span className="font-medium break-words">{value}</span>
        {note && <span className="mt-0.5 block text-xs break-words text-muted-foreground">{note}</span>}
      </span>
    </div>
  );
}

/**
 * The Mietspiegel range as a bar: lower bound, mean, the +10 % line the
 * Mietpreisbremse hangs on, and where this flat sits. The marker slides in
 * from the left so the eye follows it to its position.
 */
function MietspiegelScale({
  mietspiegel,
  style,
}: {
  mietspiegel: NonNullable<NonNullable<CheckFormState["result"]>["mietspiegel"]>;
  style: Style;
}) {
  const r = mietspiegel.row;
  const lower = r.valueLowerEurPerSqm;
  const median = r.valueMedianEurPerSqm;
  const upper = r.valueUpperEurPerSqm;
  const userPrice = mietspiegel.pricePerSqm;
  const limit = mietspiegel.mietpreisbremseLimitEurPerSqm;

  // A margin on both sides so a price outside the range still shows where
  // it is instead of being pinned to the edge.
  const pad = (upper - lower) * 0.25;
  const lo = Math.min(lower - pad, userPrice - pad * 0.4);
  const hi = Math.max(upper + pad, userPrice + pad * 0.4);
  const position = (value: number) => Math.max(0, Math.min(100, ((value - lo) / (hi - lo)) * 100));

  return (
    <div className="grid gap-3">
      <div className="relative pt-7 pb-1">
        <div className="relative h-3 rounded-full bg-foreground/[0.06]">
          <div
            className="absolute inset-y-0 rounded-full bg-gradient-to-r from-positive/40 via-sky-500/35 to-caution/50"
            style={{ left: `${position(lower)}%`, right: `${100 - position(upper)}%` }}
          />
          <div
            className="absolute -top-1 h-5 w-0.5 -translate-x-1/2 rounded-full bg-foreground/60"
            style={{ left: `${position(median)}%` }}
            aria-hidden
          />
          <div
            className="absolute -top-1 h-5 w-0 -translate-x-1/2 border-l-2 border-dashed border-caution"
            style={{ left: `${position(limit)}%` }}
            aria-hidden
          />
          <motion.div
            className="absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-card shadow-lg"
            style={{ background: style.dot }}
            initial={{ left: "0%", scale: 0.4 }}
            animate={{ left: `${position(userPrice)}%`, scale: 1 }}
            transition={{ duration: 1.3, ease: EASE, delay: 0.5 }}
            aria-label={`Deine Miete: ${eur2(userPrice)} pro m²`}
          >
            <span className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2 rounded-md bg-foreground px-1.5 py-0.5 font-mono text-[10px] whitespace-nowrap text-background">
              du
            </span>
          </motion.div>
        </div>
      </div>
      <div className="grid grid-cols-3 text-xs text-muted-foreground">
        <span>
          <span className="block font-mono text-foreground">{eur2(lower)}</span>untere Spanne
        </span>
        <span className="text-center">
          <span className="block font-mono text-foreground">{eur2(median)}</span>Mittelwert
        </span>
        <span className="text-right">
          <span className="block font-mono text-foreground">{eur2(upper)}</span>obere Spanne
        </span>
      </div>

      <p className={`mt-1 rounded-xl ${style.bg} px-4 py-3 text-sm text-pretty`}>
        Vergleichsmiete für {r.sizeSqmLabel}, Baujahr {r.baualterLabel}
        {r.westOst ? ` (${r.westOst === "ost" ? "Ost" : "West"})` : ""}, Wohnlage{" "}
        {wohnlageLabels[r.wohnlage]}: <strong className="font-mono whitespace-nowrap">{eur2(median)} / m²</strong>
        {mietspiegel.deviationFromMedianEurPerSqm > 0 ? (
          <>
            {" "}— du zahlst <strong className="font-mono whitespace-nowrap">+{eur2(mietspiegel.deviationFromMedianEurPerSqm)} / m²</strong>{" "}
            darüber.
          </>
        ) : (
          <>
            {" "}— du zahlst{" "}
            <strong className="font-mono whitespace-nowrap">{eur2(Math.abs(mietspiegel.deviationFromMedianEurPerSqm))} / m²</strong>{" "}
            darunter.
          </>
        )}
      </p>
    </div>
  );
}
