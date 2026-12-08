"use client";

import { motion } from "motion/react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Heart,
  Info,
  Printer,
  RotateCcw,
} from "lucide-react";

import { CountUp } from "@/components/motion/count-up";
import type { MietspiegelAssessment, MietspiegelVerdict, Verdict } from "@/lib/assess";
import { CITIES } from "@/lib/cities";
import { bezirkSlugForName } from "@/lib/slugs";
import type { CheckResult, SourceLink } from "./actions";
import { EASE, eur, eur2, pct } from "./format";

const DATE = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long", year: "numeric" });

interface Style {
  ring: string;
  bg: string;
  text: string;
  dot: string;
  Icon: typeof CheckCircle2;
}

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
  text: "text-sky-800 dark:text-sky-400",
  dot: "rgb(14 165 233)",
  Icon: Info,
};
const CAUTION: Style = {
  ring: "ring-caution/50",
  bg: "bg-caution/10",
  text: "text-amber-800 dark:text-caution",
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

const MARKET_STYLE: Record<Verdict, Style> = {
  guenstig: POSITIVE,
  marktueblich: NEUTRAL,
  ueber_markt: CAUTION,
  weit_ueber_markt: DANGER,
};

const LEGAL_STYLE: Record<MietspiegelVerdict, Style> = {
  unter_spanne: POSITIVE,
  unter_vergleichsmiete: POSITIVE,
  ortsueblich: NEUTRAL,
  ueber_vergleichsmiete: NEUTRAL,
  ueber_mietpreisbremse: CAUTION,
  ueber_spanne: DANGER,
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
 * The check produces judgements that routinely disagree: asking rents say
 * what landlords currently want, the Mietspiegel says what the law considers
 * customary. Shown as equals they read as a contradiction, so the legally
 * relevant one leads and the others follow as context, with the reason for
 * the gap stated once in plain words.
 */
export function ResultPanel({ result, onReset }: { result: CheckResult; onReset: () => void }) {
  const { market, mietspiegel, paid, district } = result;
  const city = CITIES[result.city];
  const { assessment } = market;

  const lead = mietspiegel ? LEGAL_STYLE[mietspiegel.verdict] : MARKET_STYLE[assessment.verdict];
  const leadLabel = mietspiegel ? mietspiegel.verdictLabel : assessment.verdictLabel;
  const leadText = mietspiegel ? mietspiegel.verdictDescription : assessment.verdictDescription;

  const districtHref =
    result.city === "berlin" ? `/bezirk/${bezirkSlugForName(district.name) ?? ""}` : city.href;
  const sources: SourceLink[] = [market.source, ...(paid ? [paid.source] : [])];

  return (
    <motion.div
      className="grid gap-5"
      variants={stagger}
      initial="hidden"
      animate="show"
      data-testid="check-result"
    >
      {/* Letterhead, on paper only. */}
      <div className="hidden items-baseline justify-between border-b border-foreground pb-3 text-sm print:flex">
        <p>
          <strong>MietCheck Map</strong> · Mietvergleich {city.name}
        </p>
        <p>{DATE.format(new Date(result.checkedAt))} · mietcheck-map.vercel.app</p>
      </div>
      {result.shared && (
        <motion.div
          variants={rise}
          className="flex items-start gap-3 rounded-2xl border border-positive/30 bg-positive/10 px-4 py-3 text-sm"
        >
          <Heart className="mt-0.5 size-4 shrink-0 text-positive" />
          <span>
            <strong>Danke für deinen Beitrag.</strong> Deine Miete wurde anonym zur
            Sichtprüfung gespeichert.
          </span>
        </motion.div>
      )}

      {/* 1 — The answer, with the number it rests on. */}
      <motion.section variants={rise} className={`surface overflow-hidden ring-2 ${lead.ring} print:ring-0`}>
        <div className="px-5 pt-6 sm:px-8 sm:pt-8">
          <h2
            className={`inline-flex items-center gap-2 rounded-full ${lead.bg} px-3 py-1 ${lead.text}`}
          >
            <lead.Icon className="size-4 shrink-0" aria-hidden />
            <span className="text-xs font-semibold tracking-wide uppercase">
              {mietspiegel ? city.mietspiegel.short : "Marktvergleich"} · {leadLabel}
            </span>
          </h2>
          <p className="mt-5 flex items-baseline gap-2">
            <span className="font-mono text-5xl font-medium tracking-tight tabular-nums sm:text-6xl">
              <CountUp value={assessment.pricePerSqm} decimals={2} duration={1.2} /> €
            </span>
            <span className="text-lg text-muted-foreground">/ m²</span>
          </p>
          <p className="mt-3 max-w-xl text-pretty text-muted-foreground">{leadText}</p>
        </div>

        <div className="grid gap-4 px-5 pt-6 pb-6 sm:px-8 sm:pb-8">
          {mietspiegel && <RangeScale mietspiegel={mietspiegel} style={lead} />}

          {mietspiegel?.exceedsRentCap && (
            <div className="rounded-xl border border-caution/40 bg-caution/10 px-4 py-3 text-sm text-pretty">
              <strong className="text-amber-800 dark:text-caution">Mietpreisbremse:</strong> Bei
              einer Neuvermietung sind in {city.name} höchstens 10 % über der Vergleichsmiete
              erlaubt, hier also {eur2(mietspiegel.limit)} / m². Ausnahmen gelten unter anderem
              nach umfassender Modernisierung oder wenn schon der Vormieter mehr gezahlt hat.
              Prüfen lassen kannst du das beim{" "}
              <a
                href={city.advice.url}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2"
              >
                {city.advice.name}
              </a>
              .
            </div>
          )}

          {mietspiegel?.newBuildExempt && mietspiegel.deviation > 0 && (
            <div className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm text-pretty text-muted-foreground">
              <strong className="text-foreground">Neubau:</strong> Wohnungen, die nach dem
              1. Oktober 2014 erstmals genutzt wurden, sind von der Mietpreisbremse ausgenommen.
            </div>
          )}

          {!mietspiegel && (
            <div className="rounded-xl border border-dashed border-border bg-muted/40 px-4 py-3 text-sm text-pretty text-muted-foreground">
              {result.mietspiegelGap ?? (
                <>
                  Mit dem <strong className="text-foreground">Baujahr</strong> vergleichen wir
                  zusätzlich mit dem {city.adjective} {city.mietspiegel.short}, dem rechtlich
                  maßgeblichen Wert jeder Mietpreisbremsen-Prüfung.
                </>
              )}
            </div>
          )}
        </div>
      </motion.section>

      {/* 2 — The yardsticks side by side, and why they differ. */}
      <motion.section variants={rise} className="surface p-5 sm:p-7">
        <h2 className="font-semibold">{paid ? "Drei Maßstäbe" : "Zwei Maßstäbe"}</h2>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">
          {mietspiegel
            ? "Was verlangt wird und was zulässig ist, sind zwei verschiedene Zahlen — genau daran setzt die Mietpreisbremse an."
            : "Angebotsmieten zeigen, was aktuell verlangt wird — nicht, was rechtlich zulässig ist."}
        </p>
        <div className={`mt-5 grid gap-3 ${paid ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          {paid && (
            <Yardstick
              label="Gezahlt"
              sub={paid.sub}
              value={paid.value}
              price={assessment.pricePerSqm}
            />
          )}
          {mietspiegel ? (
            <Yardstick
              label="Ortsüblich"
              sub={`${city.mietspiegel.short}, für diese Wohnung`}
              value={mietspiegel.reference.local}
              price={assessment.pricePerSqm}
            />
          ) : (
            <div className="flex items-center rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
              {result.mietspiegelGap ? "Kein Mietspiegelwert." : "Baujahr angeben für den Mietspiegelwert."}
            </div>
          )}
          <Yardstick
            label={market.label}
            sub={market.sub}
            value={assessment.comparisonMedian}
            price={assessment.pricePerSqm}
          />
        </div>
        {mietspiegel && mietspiegel.monthlyDeviation > 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Gegenüber der Vergleichsmiete zahlst du{" "}
            <strong className="font-mono text-foreground">{eur(mietspiegel.monthlyDeviation)}</strong>{" "}
            mehr im Monat, <span className="font-mono">{eur(mietspiegel.yearlyDeviation)}</span> im Jahr.
          </p>
        ) : assessment.monthlyOverpay > 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Gegenüber dem Markt zahlst du{" "}
            <strong className="font-mono text-foreground">{eur(assessment.monthlyOverpay)}</strong>{" "}
            mehr im Monat, <span className="font-mono">{eur(assessment.yearlyOverpay)}</span> im Jahr.
          </p>
        ) : null}
      </motion.section>

      {/* 3 — The arithmetic, so it can be checked against the publication. */}
      {mietspiegel && <Calculation mietspiegel={mietspiegel} />}

      {/* 4 — What went in, sources included. */}
      <motion.section variants={rise} className="surface p-5 sm:p-7">
        <h2 className="font-semibold">Grundlage</h2>
        <dl className="mt-4 grid gap-3 text-sm">
          <Row
            label="Adresse"
            value={result.address}
            // Only when it adds something: picking a suggestion makes the two identical.
            note={result.displayName !== result.address ? `gefunden als ${result.displayName}` : undefined}
          />
          <Row
            label={city.district.singular}
            value={district.name}
            note={district.part ? `${city.part} ${district.part}` : undefined}
          />
          {result.location && (
            <Row label="Wohnlage" value={result.location.label} note={result.location.note} />
          )}
          <Row
            label="Wohnung"
            value={`${result.sizeSqm.toLocaleString("de-DE")} m² · ${eur(result.monthlyRent)} kalt`}
            note={result.buildingYear != null ? `Baujahr ${result.buildingYear}` : undefined}
          />
        </dl>

        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border/70 pt-4 text-xs text-muted-foreground">
          <span>Quellen:</span>
          {mietspiegel && <span>{mietspiegel.reference.edition}</span>}
          {sources.map((source) =>
            source.url ? (
              <a
                key={source.name}
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-foreground"
              >
                {source.name}
                <ExternalLink className="size-3" aria-hidden />
              </a>
            ) : (
              <span key={source.name}>{source.name}</span>
            ),
          )}
          <Link href="/quellen" className="underline underline-offset-2 hover:text-foreground">
            alle Quellen
          </Link>
        </div>
      </motion.section>

      <p className="hidden text-xs print:block">
        Orientierung nach amtlichen Daten, keine Rechtsberatung. Ausnahmen der Mietpreisbremse wie
        die Miete des Vormieters oder eine umfassende Modernisierung sind nicht berücksichtigt.
      </p>

      <motion.div variants={rise} className="flex flex-wrap gap-3 print:hidden">
        <button
          type="button"
          onClick={onReset}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-transform hover:scale-[1.02]"
        >
          <RotateCcw className="size-4" aria-hidden />
          Neue Prüfung
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-medium transition-colors hover:border-foreground/30"
        >
          <Printer className="size-4" aria-hidden />
          Als PDF speichern
        </button>
        <Link
          href={districtHref}
          className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-medium transition-colors hover:border-foreground/30"
        >
          Mieten in {result.city === "berlin" ? district.name : city.name}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </motion.div>
    </motion.div>
  );
}

/** One comparison figure, with the distance of this flat to it. */
function Yardstick({
  label,
  sub,
  value,
  price,
}: {
  label: string;
  sub: string;
  value: number;
  price: number;
}) {
  const delta = ((price - value) / value) * 100;
  return (
    <div className="rounded-xl border border-border bg-background/50 px-4 py-3.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="eyebrow">{label}</span>
        <span
          className={`font-mono text-xs font-medium tabular-nums ${
            delta > 0 ? "text-amber-800 dark:text-caution" : "text-positive"
          }`}
        >
          {pct(delta)}
        </span>
      </div>
      <div className="mt-1.5 font-mono text-2xl font-medium tabular-nums">{eur2(value)}</div>
      <div className="mt-0.5 text-xs text-pretty text-muted-foreground">{sub}</div>
    </div>
  );
}

/** The Mietspiegel calculation as a receipt. */
function Calculation({ mietspiegel }: { mietspiegel: MietspiegelAssessment }) {
  const { steps, notes, basis, locator, edition } = mietspiegel.reference;
  return (
    <motion.section variants={rise} className="surface p-5 sm:p-7">
      <h2 className="font-semibold">So kommt die Vergleichsmiete zustande</h2>
      <p className="mt-1 text-sm text-pretty text-muted-foreground">
        {edition}, {locator}: {basis}.
      </p>
      <dl className="mt-4 font-mono text-sm">
        {steps.map((step, i) => {
          const total = steps.length > 1 && i === steps.length - 1;
          return (
            <div
              key={`${step.label}-${i}`}
              className={`flex items-baseline justify-between gap-4 py-1.5 ${
                total
                  ? "mt-1.5 border-t-2 border-foreground/80 pt-2.5 font-semibold"
                  : "border-b border-dashed border-border"
              }`}
            >
              <dt className={total ? "" : "text-muted-foreground"}>{step.label}</dt>
              <dd className="shrink-0 tabular-nums">{step.value}</dd>
            </div>
          );
        })}
      </dl>
      {notes.map((note) => (
        <p key={note} className="mt-4 text-xs text-pretty text-muted-foreground">
          Hinweis: {note}
        </p>
      ))}
    </motion.section>
  );
}

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="grid grid-cols-[100px_1fr] gap-3 sm:grid-cols-[140px_1fr]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">
        <span className="font-medium break-words">{value}</span>
        {note && (
          <span className="mt-0.5 block text-xs break-words text-muted-foreground">{note}</span>
        )}
      </dd>
    </div>
  );
}

/**
 * The customary range as a bar: both ends, the comparative rent, the +10 %
 * line the rent cap hangs on, and where this flat sits. The marker slides in
 * from the left so the eye follows it to its position.
 */
function RangeScale({
  mietspiegel,
  style,
}: {
  mietspiegel: MietspiegelAssessment;
  style: Style;
}) {
  const { lower, upper, local } = mietspiegel.reference;
  const { pricePerSqm: price, limit } = mietspiegel;

  // A margin on both sides so a price outside the range still shows where
  // it is instead of being pinned to the edge.
  const pad = (upper - lower) * 0.25;
  const lo = Math.min(lower - pad, price - pad * 0.4);
  const hi = Math.max(upper + pad, price + pad * 0.4);
  const position = (v: number) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));

  return (
    <div className="grid gap-3">
      <div className="relative pt-7 pb-1">
        <div
          role="img"
          aria-label={`Übliche Spanne ${eur2(lower)} bis ${eur2(upper)} pro m², Vergleichsmiete ${eur2(local)}, deine Miete ${eur2(price)}`}
          className="relative h-3 rounded-full bg-foreground/[0.06]"
        >
          <div
            className="absolute inset-y-0 rounded-full bg-gradient-to-r from-positive/40 via-sky-500/35 to-caution/50"
            style={{ left: `${position(lower)}%`, right: `${100 - position(upper)}%` }}
          />
          <div
            className="absolute -top-1 h-5 w-0.5 -translate-x-1/2 rounded-full bg-foreground/60"
            style={{ left: `${position(local)}%` }}
          />
          <div
            className="absolute -top-1 h-5 w-0 -translate-x-1/2 border-l-2 border-dashed border-caution"
            style={{ left: `${position(limit)}%` }}
          />
          <motion.div
            className="absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-card shadow-lg"
            style={{ background: style.dot }}
            initial={{ left: "0%", scale: 0.4 }}
            animate={{ left: `${position(price)}%`, scale: 1 }}
            transition={{ duration: 1.3, ease: EASE, delay: 0.5 }}
          >
            <span className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2 rounded-md bg-foreground px-1.5 py-0.5 font-mono text-[10px] whitespace-nowrap text-background">
              du
            </span>
          </motion.div>
        </div>
      </div>
      {/* A legend instead of labels at the marks: for a rent far above the
          range the marks sit so close together that labels would overlap. */}
      <dl className="grid gap-x-6 gap-y-2 text-xs text-muted-foreground sm:grid-cols-3">
        <LegendItem
          mark={<span className="h-2.5 w-5 rounded-full bg-gradient-to-r from-positive/50 via-sky-500/45 to-caution/60" />}
          label="übliche Spanne"
          value={`${eur2(lower)} – ${eur2(upper)}`}
        />
        <LegendItem
          mark={<span className="h-4 w-0.5 rounded-full bg-foreground/60" />}
          label="Vergleichsmiete"
          value={eur2(local)}
        />
        <LegendItem
          mark={<span className="h-4 w-0 border-l-2 border-dashed border-caution" />}
          label="Vergleichsmiete + 10 %"
          value={eur2(limit)}
        />
      </dl>
    </div>
  );
}

function LegendItem({
  mark,
  label,
  value,
}: {
  mark: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="inline-flex w-5 shrink-0 justify-center" aria-hidden>
        {mark}
      </span>
      <div className="flex flex-1 items-baseline justify-between gap-2 sm:block">
        <dt>{label}</dt>
        <dd className="font-mono text-foreground tabular-nums">{value}</dd>
      </div>
    </div>
  );
}
