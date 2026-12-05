import { ArrowUpRight, Ban, FileText, RefreshCw, ShieldCheck } from "lucide-react";

import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getAllDataSources, SOURCE_TYPE_LABELS, type DataSource } from "@/lib/data/sources";

export const metadata = {
  title: "Datenquellen",
  description:
    "Alle Datenquellen der MietCheck Map mit Lizenz, Stand und Original-Link. 100 % offizielle, frei zugängliche Veröffentlichungen — kein Scraping.",
};

// The data_sources table only changes when an ingestion run registers one.
export const revalidate = 86400;

const dateFmt = new Intl.DateTimeFormat("de-DE", { year: "numeric", month: "long", day: "numeric" });

function formatDate(s: string | null): string {
  if (!s) return "—";
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s : dateFmt.format(d);
}

function groupByType(sources: DataSource[]) {
  const map = new Map<string, DataSource[]>();
  for (const s of sources) {
    const list = map.get(s.source_type) ?? [];
    list.push(s);
    map.set(s.source_type, list);
  }
  return Array.from(map.entries());
}

const PRINCIPLES = [
  {
    icon: ShieldCheck,
    title: "Nur amtlich oder offen lizenziert",
    text: "Senatsverwaltung, IBB, Geoportal Berlin, Eurostat. Jede Quelle mit Lizenz und Bezugsdatum.",
  },
  {
    icon: Ban,
    title: "Kein Scraping",
    text: "Keine Inseratsportale, keine Daten hinter Logins. Was nicht offen verfügbar ist, fehlt lieber.",
  },
  {
    icon: RefreshCw,
    title: "Automatisch aktuell",
    text: "Monatliche Ingestion per GitHub Actions; ein täglicher Check meldet neue Ausgaben.",
  },
];

export default async function QuellenPage() {
  const sources = await getAllDataSources();
  const groups = groupByType(sources);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pt-12 pb-24 sm:px-6 sm:pt-16">
        <div className="max-w-2xl animate-in fade-in slide-in-from-bottom-4 duration-700 fill-mode-both">
          <p className="eyebrow">Transparenz</p>
          <h1 className="font-display mt-4 text-6xl text-balance sm:text-7xl">
            Woher jede <em className="text-ember-gradient pr-1">Zahl</em> kommt.
          </h1>
          <p className="mt-6 text-lg text-pretty text-muted-foreground">
            {sources.length} Quellen — direkt aus der Datenbank gelistet, nicht
            aus einer Marketing-Liste. Wenn hier etwas fehlt, steht es auch
            nicht auf der Seite.
          </p>
        </div>

        <Stagger className="mt-12 grid gap-4 md:grid-cols-3">
          {PRINCIPLES.map(({ icon: Icon, title, text }) => (
            <StaggerItem key={title} className="surface p-5">
              <Icon className="size-5 text-ember" strokeWidth={1.8} />
              <p className="mt-3 font-semibold">{title}</p>
              <p className="mt-1.5 text-sm text-pretty text-muted-foreground">{text}</p>
            </StaggerItem>
          ))}
        </Stagger>

        {sources.length === 0 ? (
          <div className="surface mt-12 p-6">
            <p className="font-semibold">Noch keine Quellen erfasst</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Sobald die erste Ingestion gelaufen ist, erscheinen hier alle Quellen.
            </p>
          </div>
        ) : (
          <div className="mt-16 grid gap-12">
            {groups.map(([type, items]) => (
              <Reveal key={type}>
                <h2 className="eyebrow mb-4">
                  {SOURCE_TYPE_LABELS[type as keyof typeof SOURCE_TYPE_LABELS] ?? type}
                </h2>
                <div className="grid gap-3 lg:grid-cols-2">
                  {items.map((s) => (
                    <SourceCard key={s.id} source={s} />
                  ))}
                </div>
              </Reveal>
            ))}
          </div>
        )}

        <Reveal className="mt-16 rounded-2xl border border-border bg-muted/40 p-6 text-sm text-muted-foreground">
          <p className="inline-flex items-center gap-2 font-semibold text-foreground">
            <FileText className="size-4" />
            Lizenzen
          </p>
          <p className="mt-2 max-w-3xl text-pretty">
            Open-Data-Lizenzen wie <code className="rounded bg-background px-1 py-0.5 text-foreground">dl-de-zero-2.0</code>{" "}
            und <code className="rounded bg-background px-1 py-0.5 text-foreground">CC BY 4.0</code> sowie amtliche Werke
            nach <code className="rounded bg-background px-1 py-0.5 text-foreground">§ 5 UrhG</code> erlauben die
            freie Nutzung. Namensnennungen stehen an jedem Wert, auf der Karte und hier.
          </p>
        </Reveal>
      </main>

      <SiteFooter />
    </div>
  );
}

function SourceCard({ source }: { source: DataSource }) {
  return (
    <article className="surface flex flex-col p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold leading-snug text-pretty">{source.name}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{source.publisher}</p>
        </div>
        {source.reference_date && (
          <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
            Stand {formatDate(source.reference_date)}
          </span>
        )}
      </div>
      {source.license && (
        <p className="mt-4 text-sm">
          <span className="text-muted-foreground">Lizenz: </span>
          {source.license}
        </p>
      )}
      {source.notes && <p className="mt-2 text-sm text-pretty text-muted-foreground">{source.notes}</p>}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pt-4 text-xs text-muted-foreground">
        <span>Eingelesen: {formatDate(source.fetched_at)}</span>
        {source.source_url && (
          <a
            href={source.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline"
          >
            Originalquelle <ArrowUpRight className="size-3.5" />
          </a>
        )}
      </div>
    </article>
  );
}
