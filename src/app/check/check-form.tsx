"use client";

import { AnimatePresence, motion } from "motion/react";
import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowRight, Loader2, Sparkles } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CITIES, CITY_IDS, isCityId, type CityId } from "@/lib/cities";
import { parseGermanNumber } from "@/lib/parse-number";
import { useEarlyInput } from "@/lib/use-early-input";
import { runFairnessCheck, type CheckFormState } from "./actions";
import { AddressInput } from "./address-input";
import { CheckProgress } from "./check-progress";
import { FeatureFields } from "./feature-fields";
import { EASE, eur2, pct } from "./format";
import { ResultPanel } from "./result-panel";

const initialState: CheckFormState = { status: "idle" };

/** City-wide asking rent for the live preview while typing. */
export type MarketPreview = Partial<Record<CityId, { value: number; year: number }>>;

interface Prefill {
  address: string;
  picked: { lat: number; lon: number } | null;
  sizeSqm: string;
  monthlyRent: string;
  buildingYear: string;
}

const noSubscription = () => () => {};

/**
 * Owns the city and the "start over" action. useActionState has no reset, so
 * a fresh check — or a different city — is a fresh component instance.
 *
 * `?stadt=regensburg` preselects a city. It is read in the browser, not on
 * the server, so the page itself stays static.
 */
export function CheckExperience({ market }: { market: MarketPreview }) {
  const requested = useSyncExternalStore(
    noSubscription,
    () => new URLSearchParams(window.location.search).get("stadt"),
    () => null,
  );
  const [chosen, setChosen] = useState<CityId | null>(null);
  const [round, setRound] = useState(0);
  const city = chosen ?? (isCityId(requested) ? requested : "berlin");

  return (
    <CheckForm
      key={`${city}-${round}`}
      city={city}
      onCity={setChosen}
      market={market[city] ?? null}
      onReset={() => {
        setRound((r) => r + 1);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }}
    />
  );
}

function CheckForm({
  city: cityId,
  onCity,
  market,
  onReset,
}: {
  city: CityId;
  onCity: (city: CityId) => void;
  market: { value: number; year: number } | null;
  onReset: () => void;
}) {
  const { demo } = CITIES[cityId];
  const [state, formAction, pending] = useActionState(runFairnessCheck, initialState);
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [highlightSubmit, setHighlightSubmit] = useState(false);
  /** The state the demo replaced — its errors belong to the old input. */
  const [staleState, setStaleState] = useState<CheckFormState | null>(null);

  const result = state.status === "success" ? state.result : undefined;

  useEffect(() => {
    if (result) window.scrollTo({ top: 0, behavior: "smooth" });
  }, [result]);

  const fillDemo = () => {
    setPrefill({ ...demo, picked: { lat: demo.lat, lon: demo.lon } });
    setStaleState(state);
    setFormKey((k) => k + 1);
    setHighlightSubmit(true);
    window.setTimeout(() => setHighlightSubmit(false), 2400);
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      {result ? (
        <motion.div
          key="result"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.6, ease: EASE }}
        >
          <ResultPanel result={result} onReset={onReset} />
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
            <CityTabs city={cityId} onCity={onCity} />
            <button
              type="button"
              onClick={fillDemo}
              disabled={pending}
              className="group inline-flex items-center gap-1.5 rounded-full border border-ember/30 bg-ember-soft px-3.5 py-1.5 text-xs font-medium text-ember transition-all hover:border-ember/60 disabled:opacity-60"
            >
              <Sparkles className="size-3.5 transition-transform group-hover:rotate-12" aria-hidden />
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
            city={cityId}
            market={market}
          />

          <AnimatePresence>{pending && <CheckProgress />}</AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Which city's Mietspiegel applies. */
function CityTabs({ city, onCity }: { city: CityId; onCity: (city: CityId) => void }) {
  return (
    <fieldset className="inline-flex rounded-full bg-muted p-1">
      <legend className="sr-only">Stadt</legend>
      {CITY_IDS.map((id) => (
        <label
          key={id}
          className="inline-flex h-8 cursor-pointer items-center rounded-full px-4 text-sm font-medium text-muted-foreground transition-all hover:text-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-sm has-focus-visible:ring-2 has-focus-visible:ring-ember"
        >
          <input
            type="radio"
            name="stadt-auswahl"
            checked={city === id}
            onChange={() => onCity(id)}
            className="sr-only"
          />
          {CITIES[id].name}
        </label>
      ))}
    </fieldset>
  );
}

function FormFields({
  state,
  prefill,
  showErrors,
  formAction,
  pending,
  highlightSubmit,
  city: cityId,
  market,
}: {
  state: CheckFormState;
  prefill: Prefill | null;
  showErrors: boolean;
  formAction: (payload: FormData) => void;
  pending: boolean;
  highlightSubmit: boolean;
  city: CityId;
  market: { value: number; year: number } | null;
}) {
  const city = CITIES[cityId];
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
  const sizeRef = useEarlyInput<HTMLInputElement>(size, setSize);
  const rentRef = useEarlyInput<HTMLInputElement>(rent, setRent);
  const sizeNum = parseGermanNumber(size);
  const rentNum = parseGermanNumber(rent);
  const preview =
    sizeNum > 5 && rentNum > 50 && Number.isFinite(rentNum / sizeNum) ? rentNum / sizeNum : null;
  const vsMarket = preview != null && market ? ((preview - market.value) / market.value) * 100 : null;

  // The button sits at the bottom, the fields above it: without this, a
  // rejected form looks on a phone as if nothing had happened.
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status !== "error" || !showErrors) return;
    const field = formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]");
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [state, showErrors]);

  return (
    <form ref={formRef} action={formAction} className="grid gap-6 px-5 py-6 sm:px-7 sm:py-7">
      <input type="hidden" name="stadt" value={cityId} />
      <div className="grid gap-2">
        <Label htmlFor="address">Adresse in {city.name}</Label>
        <AddressInput
          city={cityId}
          defaultValue={v.address}
          defaultPicked={prefill?.picked ?? null}
          invalid={Boolean(e.address)}
        />
        {e.address ? (
          <p id="address-error" className="text-sm text-destructive">{e.address}</p>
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
              ref={sizeRef}
              id="sizeSqm"
              name="sizeSqm"
              inputMode="decimal"
              autoComplete="off"
              maxLength={12}
              required
              placeholder={city.demo.sizeSqm}
              value={size}
              onChange={(event) => setSize(event.target.value)}
              aria-invalid={Boolean(e.sizeSqm) || undefined}
              aria-describedby={e.sizeSqm ? "sizeSqm-error" : undefined}
              className="h-11 rounded-xl pr-11 text-[15px] tabular-nums"
            />
            <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-muted-foreground">
              m²
            </span>
          </div>
          {e.sizeSqm && (
            <p id="sizeSqm-error" className="text-sm text-destructive">{e.sizeSqm}</p>
          )}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="monthlyRent">Kaltmiete pro Monat</Label>
          <div className="relative">
            <Input
              ref={rentRef}
              id="monthlyRent"
              name="monthlyRent"
              inputMode="decimal"
              autoComplete="off"
              maxLength={12}
              required
              placeholder={city.demo.monthlyRent}
              value={rent}
              onChange={(event) => setRent(event.target.value)}
              aria-invalid={Boolean(e.monthlyRent) || undefined}
              aria-describedby={e.monthlyRent ? "monthlyRent-error" : undefined}
              className="h-11 rounded-xl pr-9 text-[15px] tabular-nums"
            />
            <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-muted-foreground">
              €
            </span>
          </div>
          {e.monthlyRent && (
            <p id="monthlyRent-error" className="text-sm text-destructive">{e.monthlyRent}</p>
          )}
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
              {vsMarket != null && market && (
                <p className="text-xs text-muted-foreground">
                  {city.adjective} Angebots-Ø {market.year}:{" "}
                  <span className="font-mono">{eur2(market.value)}</span>{" "}
                  <span className={vsMarket > 0 ? "text-amber-800 dark:text-caution" : "text-positive"}>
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
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          placeholder={city.demo.buildingYear}
          defaultValue={v.buildingYear}
          aria-invalid={Boolean(e.buildingYear) || undefined}
          aria-describedby={e.buildingYear ? "buildingYear-error" : undefined}
          className="h-11 rounded-xl text-[15px] tabular-nums"
        />
        {e.buildingYear ? (
          <p id="buildingYear-error" className="text-sm text-destructive">{e.buildingYear}</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Damit vergleichen wir mit dem {city.adjective} {city.mietspiegel.short}, der
            rechtlich maßgeblichen Vergleichsmiete. Ungefähr genügt.
          </p>
        )}
      </div>

      <FeatureFields city={cityId} />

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
            aria-invalid={Boolean(e.share) || undefined}
            aria-describedby={e.share ? "share-error" : undefined}
            className="mt-0.5 size-4 shrink-0 rounded border-input accent-[var(--ember)]"
          />
          <span>
            <span className="font-medium">Anonym zur Datenbasis beitragen</span>
            <span className="mt-1 block text-xs text-muted-foreground">
              Gespeichert werden nur {city.district.singular}, Wohnfläche, Kaltmiete und ggf. das
              Baualter — <strong>keine</strong> Adresse, keine E-Mail, keine IP.
              Sichtbar erst nach manueller Prüfung.
            </span>
          </span>
        </label>
        {e.share && (
          <p id="share-error" className="mt-3 border-t border-destructive/20 pt-3 text-sm text-destructive">
            {e.share}
          </p>
        )}
      </div>

      {e._form && (
        <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {e._form}
        </div>
      )}

      <div className="flex flex-col-reverse items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-sm text-xs text-muted-foreground">
          Orientierung nach amtlichen Daten, keine Rechtsberatung.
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
