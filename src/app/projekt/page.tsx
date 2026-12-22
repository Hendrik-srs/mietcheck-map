import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight, Code2 } from "lucide-react";

import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { assessMietspiegel } from "@/lib/assess";
import { CITIES } from "@/lib/cities";
import { traceDistrict } from "@/lib/data/trace";
import { REGENSBURG_GRID } from "@/lib/data/regensburg";
import { getAllDataSources } from "@/lib/data/sources";
import { BERLIN_ROWS, berlinReference } from "@/lib/mietspiegel/berlin";
import { REPO_URL } from "@/lib/site";
import { BeforeAfter, MetricBars } from "./metrics";

export const metadata: Metadata = {
  title: "Das Projekt",
  description:
    "Wie MietCheck Map gebaut ist: der Weg einer Anfrage vom Adressfeld bis zum Urteil, sechs technische Entscheidungen mit ihren Nachteilen, Messwerte und offene Punkte.",
  alternates: { canonical: "/projekt" },
};

export const revalidate = 86400;

const NUM = new Intl.NumberFormat("de-DE");
const EUR2 = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default async function ProjektPage() {
  const { demo } = CITIES.berlin;
  const size = Number(demo.sizeSqm);
  const rent = Number(demo.monthlyRent);
  const year = Number(demo.buildingYear);

  // The trace below is computed, not written down: same lookups, same
  // functions as the check itself, run for its example flat.
  const [place, sources] = await Promise.all([
    traceDistrict("berlin", demo.lon, demo.lat),
    getAllDataSources(),
  ]);
  const reference = berlinReference({ wohnlage: place.wohnlage, baujahr: year, sizeSqm: size, seite: "west" })!;
  const verdict = assessMietspiegel(rent, size, reference, year);

  const steps: TraceStep[] = [
    {
      title: "Eingabe prüfen",
      text: "Das Formular geht an eine Server Action. Zod prüft jedes Feld und versteht deutsche Schreibweisen wie 1.250 oder 62,5.",
      code: `parse({ flaeche: "${demo.sizeSqm}", miete: "${demo.monthlyRent}", baujahr: "${demo.buildingYear}" })`,
      result: `${EUR2.format(rent / size)} € pro m²`,
    },
    {
      title: "Bezirk finden",
      text: "Wer einen Adressvorschlag gewählt hat, schickt Koordinaten mit. PostGIS sucht die Fläche, in der der Punkt liegt, und bevorzugt den feineren Ortsteil.",
      code: `select name from districts\nwhere st_covers(geometry, punkt)\norder by level = 'ortsteil' desc limit 1`,
      result: place.part === place.district ? place.district : `${place.part}, Bezirk ${place.district}`,
    },
    {
      title: "Wohnlage bestimmen",
      text: "Berlin stuft jede Adresse als einfache, mittlere oder gute Wohnlage ein. Gesucht wird der nächste Eintrag unter mehr als 400.000. Ein räumlicher Index erspart es der Datenbank, sie alle zu vergleichen.",
      code: `select wohnlage from berlin_wohnlagen\norder by geom <-> punkt limit 1`,
      result: `Wohnlage „${place.wohnlage}“, ${Math.round(place.distanceM)} m entfernt`,
    },
    {
      title: "Mietspiegel nachschlagen",
      text: `Aus ${BERLIN_ROWS.length} Tabellenzeilen passt genau eine. Dass es für jede Kombination aus Lage, Baujahr und Fläche immer genau eine ist, prüft ein Test.`,
      code: `findBerlinRow("${place.wohnlage}", ${year}, ${size}, "west")`,
      result: `${reference.locator}: ${EUR2.format(reference.lower)} – ${EUR2.format(reference.mean)} – ${EUR2.format(reference.upper)} €`,
    },
    {
      title: "Urteil fällen",
      text: "Liegt die Miete in der Spanne, darüber, oder mehr als 10 % über der Vergleichsmiete? Reine Funktion, ohne Datenbank, vollständig getestet.",
      code: `assessMietspiegel(${rent}, ${size}, zeile, ${year})`,
      result: verdict.verdictLabel,
    },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main id="main" className="flex-1">
        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden">
          <div className="glow -top-80 left-[-18%] size-[960px] [--glow:16%]" aria-hidden />
          <div className="relative mx-auto max-w-6xl px-4 pt-12 pb-20 sm:px-6 sm:pt-16">
            <div className="max-w-3xl animate-rise">
              <p className="eyebrow">Das Projekt</p>
              <h1 className="font-display mt-4 text-6xl text-balance sm:text-7xl">
                Vom amtlichen PDF zur <em className="text-ember-gradient pr-1">Antwort</em>.
              </h1>
              <p className="mt-6 max-w-2xl text-lg text-pretty text-muted-foreground">
                Ob eine Miete zulässig ist, steht in Deutschland im Mietspiegel: einer
                Broschüre voller Tabellen. MietCheck Map macht daraus ein Formular mit vier
                Feldern. Diese Seite zeigt, was dazwischen passiert.
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-12 items-center gap-2.5 rounded-full bg-foreground px-7 text-[15px] font-medium text-background shadow-[0_10px_30px_-10px] shadow-foreground/40"
                >
                  <Code2 className="size-4" aria-hidden />
                  Code auf GitHub
                </a>
                <Link
                  href="/check"
                  className="group inline-flex items-center gap-1.5 text-[15px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  Selbst ausprobieren
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
                </Link>
              </div>
            </div>

            <video
              className="surface mt-14 aspect-[16/10] w-full bg-muted object-cover"
              controls
              muted
              playsInline
              preload="none"
              poster="/demo-poster.jpg"
              aria-label="35 Sekunden langer Rundgang ohne Ton: Zeitreise der Berliner Mieten, Fairness-Check, Karte und Regensburg"
            >
              <source src="/demo.mp4" type="video/mp4" />
            </video>
          </div>
        </section>

        {/* ── Trace ────────────────────────────────────────────────────── */}
        <section className="border-y border-border/70 bg-muted/40">
          <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6 sm:py-28">
            <Reveal className="max-w-2xl">
              <p className="eyebrow">Eine Anfrage, fünf Schritte</p>
              <h2 className="font-display mt-4 text-5xl text-balance sm:text-6xl">
                {demo.address.split(",")[0]}, {size} m², {rent} €.
              </h2>
              <p className="mt-6 text-lg text-pretty text-muted-foreground">
                Das Beispiel aus dem Fairness-Check. Die Ergebnisse rechts sind nicht
                abgetippt, sondern beim Erzeugen dieser Seite mit denselben Funktionen
                berechnet.
              </p>
            </Reveal>
            <Stagger as="ol" className="mt-14 grid gap-4" stagger={0.1}>
              {steps.map((step, i) => (
                <StaggerItem
                  as="li"
                  key={step.title}
                  className="surface grid gap-5 p-5 sm:p-7 lg:grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-8"
                >
                  <span className="font-mono text-sm text-ember tabular-nums">{i + 1}</span>
                  <div>
                    <h3 className="text-lg font-semibold tracking-tight">{step.title}</h3>
                    <p className="mt-2 text-sm text-pretty text-muted-foreground">{step.text}</p>
                  </div>
                  <div className="min-w-0 overflow-hidden rounded-xl border border-border bg-background/60">
                    <pre className="px-4 py-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-muted-foreground">
                      {step.code}
                    </pre>
                    <p className="flex items-start gap-2 border-t border-border bg-card px-4 py-3 text-sm font-medium">
                      <ArrowRight className="mt-0.5 size-4 shrink-0 text-ember" aria-hidden />
                      {step.result}
                    </p>
                  </div>
                </StaggerItem>
              ))}
            </Stagger>
          </div>
        </section>

        {/* ── Decisions ────────────────────────────────────────────────── */}
        <section className="mx-auto max-w-6xl px-4 py-24 sm:px-6 sm:py-28">
          <Reveal className="max-w-2xl">
            <p className="eyebrow">Entscheidungen</p>
            <h2 className="font-display mt-4 text-5xl text-balance sm:text-6xl">
              Sechs Probleme und was sie gekostet haben.
            </h2>
          </Reveal>
          <div className="mt-6 divide-y divide-border">
            <Decision
              title="Ein Tippfehler zieht um"
              price="Wer eine Adresse tippt, die es mehrmals gibt, muss die Postleitzahl ergänzen."
            >
              „Sonnenalle 100“ landete bei Hausnummer 255: Eine Adresssuche liefert immer ihren
              besten Tipp, auch wenn er falsch ist. Jetzt müssen Straße und Hausnummer wirklich
              passen, sonst fragt der Check nach. Mit Postleitzahl braucht er den fremden Dienst gar
              nicht mehr: Die amtliche Liste mit über 400.000 Berliner Adressen liegt für die
              Wohnlage ohnehin schon in der eigenen Datenbank.
            </Decision>
            <Decision
              title="Zwei Städte rechnen verschieden"
              price="Eine neue Stadt braucht Code, nicht nur Daten."
            >
              Berlin veröffentlicht eine Tabelle, Regensburg ein Modell aus Basismiete und
              Prozentwerten. Beide Verfahren sind reine Funktionen mit demselben Ergebnis:
              Spanne, Vergleichsmiete, Rechenschritte. Bewertung und Ergebnisseite wissen nichts
              von der Stadt. Getestet wird gegen die Rechenbeispiele, die in den Broschüren selbst
              abgedruckt sind.
            </Decision>
            <Decision
              title="250 Kilobyte auf jeder Seite"
              price="Ein zusätzlicher Abruf auf der Karte. Ein vom Server gezeichnetes erstes Bild überbrückt ihn."
              aside={
                <BeforeAfter
                  label="Kartendaten für Berlin"
                  before={{ value: 250, text: "250 KB" }}
                  after={{ value: 18, text: "18 KB" }}
                />
              }
            >
              Die Bezirksgrenzen steckten im HTML der Karte. Weil Next.js verlinkte Seiten im
              Hintergrund vorlädt, zahlte jeder Besucher diesen Preis, auch ohne die Karte zu
              öffnen. Jetzt liegen sie auf zehn Meter vereinfacht in einer eigenen Datei, die nur
              die Karte lädt.
            </Decision>
            <Decision
              title="Die Prüfung, die nie anschlug"
              price="Ändert eine Behörde ihre Adressen, wird der Lauf rot, und jemand muss hinsehen. Genau das ist der Sinn."
            >
              Ein täglicher Job sollte neue Mietspiegel melden. Er rief geratene Adressen auf, bekam
              immer „nicht gefunden“ und meldete ein halbes Jahr lang „nichts Neues“, obwohl Berlin
              den Mietspiegel 2026 längst veröffentlicht hatte. Seitdem muss jede Prüfung zuerst die
              Ausgabe finden, die schon in Benutzung ist.
            </Decision>
            <Decision
              title="Kleine Sterne in Safari"
              price="Die Browser-Tests laufen jetzt in drei Engines statt in einer und dauern länger."
            >
              Die Regensburg-Karte besteht aus {NUM.format(REGENSBURG_GRID.cells.length)} Quadraten,
              anfangs gezeichnet als Linien der Länge null mit eckigen Enden. Das ist kurz und
              funktioniert in Chrome und Firefox. Safari machte daraus kleine Sterne, und alle
              Tests blieben grün, weil sie nur Chrome kannten.
            </Decision>
            <Decision
              title="60 Bilder pro Sekunde, 14 Renderings"
              price="Ein Stück Code schreibt an React vorbei ins Dokument und muss von Hand mit ihm im Takt bleiben."
            >
              In der Zeitreise ändern sich zwölf Farben, drei Zahlen und ein Regler in jedem Bild.
              Das alles durch React zu schicken, überfordert Handys. Stattdessen zeichnet eine
              Funktion direkt, und React erfährt nur, wenn ein neues Jahr beginnt. Auf der großen
              Karte übernimmt die Grafikkarte das Umfärben.
            </Decision>
          </div>
        </section>

        {/* ── Measured ─────────────────────────────────────────────────── */}
        <section className="border-y border-border/70 bg-muted/40">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-24 sm:px-6 sm:py-28 lg:grid-cols-2 lg:gap-16">
            <Reveal>
              <p className="eyebrow">Gemessen</p>
              <h2 className="font-display mt-4 text-5xl text-balance sm:text-6xl">
                Schnell ist eine Zahl, kein Gefühl.
              </h2>
              <p className="mt-6 text-lg text-pretty text-muted-foreground">
                Nach jeder Veröffentlichung testen echte Browser die Live-Seite: den Check in beiden
                Städten, die Karte, jede Seite auf Barrierefreiheit in Hell und Dunkel. Danach misst
                Lighthouse. Fällt ein Wert unter sein Minimum, wird der Lauf rot.
              </p>
              <a
                href={`${REPO_URL}/actions/workflows/live.yml`}
                target="_blank"
                rel="noopener noreferrer"
                className="group mt-8 inline-flex items-center gap-1.5 text-sm font-medium"
              >
                Die letzten Läufe ansehen
                <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
              </a>
            </Reveal>
            <Reveal delay={0.1} className="surface p-6 sm:p-8">
              <MetricBars />
            </Reveal>
          </div>
        </section>

        {/* ── Limits, privacy, stack ───────────────────────────────────── */}
        <section className="mx-auto grid max-w-6xl gap-14 px-4 py-24 sm:px-6 sm:py-28 lg:grid-cols-2 lg:gap-16">
          <Reveal>
            <h2 className="font-display text-4xl sm:text-5xl">Was noch fehlt</h2>
            <List
              items={[
                "Nur zwei Städte. Hamburg ist die nächste, sobald die Lizenz der Wohnlagen geklärt ist.",
                "Für Regensburg fehlt eine Zeitreihe je Bezirk. Eine offene Quelle dafür ist uns nicht bekannt.",
                "In drei Regensburger Bezirken gilt für einen kleinen Teil ein anderer Lagewert. Seine Grenze gibt es nur als Bild, deshalb rechnet der Check mit dem höheren Wert und sagt es dazu.",
                "Ausnahmen der Mietpreisbremse wie die Vormiete oder eine umfassende Modernisierung kann das Formular nicht kennen. Das Ergebnis ist eine Orientierung, keine Rechtsberatung.",
              ]}
            />
          </Reveal>
          <Reveal delay={0.1}>
            <h2 className="font-display text-4xl sm:text-5xl">Was mit Daten passiert</h2>
            <List
              items={[
                "Adresse, Fläche und Miete werden für die Antwort gebraucht und nicht gespeichert. Wer freiwillig beiträgt, hinterlässt Bezirk, Fläche, Miete und Baualter, aber keine Adresse.",
                "Die Adresssuche läuft über unseren Server. Der Adressdienst Photon sieht die Suche, nicht den Menschen dahinter. Berliner Adressen mit Postleitzahl schlagen wir beim Prüfen selbst nach.",
                "Auf der Karte lädt der Browser Straßen und Beschriftungen direkt von OpenFreeMap, das dabei wie jeder Webserver die IP-Adresse sieht.",
                "Kein Tracking, keine Cookies. Nur die Wahl zwischen Hell und Dunkel merkt sich der Browser.",
              ]}
            />
          </Reveal>
          <Reveal className="lg:col-span-2">
            <dl className="grid gap-x-10 gap-y-6 border-t border-border pt-10 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Oberfläche", "Next.js 16, React 19, TypeScript, Tailwind CSS, Motion, MapLibre GL. Diagramme sind eigenes SVG."],
                ["Daten", `Supabase mit Postgres und PostGIS. ${sources.length} Quellen, alle amtlich oder offen lizenziert.`],
                ["Betrieb", "Vercel und GitHub Actions: monatlicher Import, tägliche Prüfung auf neue Ausgaben. Laufende Kosten: 0 €."],
                ["Tests", "Vitest für die Rechenregeln, Playwright für Chrome, Firefox und Safari, axe für Barrierefreiheit."],
              ].map(([term, text]) => (
                <div key={term}>
                  <dt className="eyebrow">{term}</dt>
                  <dd className="mt-2.5 text-sm text-pretty">{text}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

interface TraceStep {
  title: string;
  text: string;
  code: string;
  result: string;
}

function Decision({
  title,
  price,
  children,
  aside,
}: {
  title: string;
  /** The downside that was accepted. */
  price: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <Reveal className="grid gap-x-12 gap-y-4 py-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <h3 className="font-display text-3xl text-balance">{title}</h3>
      <div>
        <p className="text-pretty text-muted-foreground">{children}</p>
        {aside && <div className="mt-6">{aside}</div>}
        <p className="mt-5 border-l-2 border-ember pl-4 text-sm text-pretty">
          <span className="font-semibold">Der Preis:</span> {price}
        </p>
      </div>
    </Reveal>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="mt-8 grid gap-4">
      {items.map((item) => (
        <li key={item} className="border-l border-border pl-5 text-sm text-pretty text-muted-foreground">
          {item}
        </li>
      ))}
    </ul>
  );
}
