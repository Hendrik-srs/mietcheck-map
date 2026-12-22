import { Database, FileSpreadsheet, Globe2, MonitorSmartphone, Workflow } from "lucide-react";

import { Stagger, StaggerItem } from "@/components/motion/reveal";

/**
 * How a number gets from an official PDF onto the screen. Every claim here
 * is something the repository actually does — this section doubles as the
 * technical summary for anyone reading the code.
 */

const STAGES = [
  {
    icon: FileSpreadsheet,
    title: "Offizielle Quellen",
    lines: ["IBB-Marktbericht (XLSX)", "Mietspiegel 2026 (PDF → JSON)", "Zensus 2022 (100-m-Gitter)", "Geoportale (WFS)"],
  },
  {
    icon: Workflow,
    title: "Ingestion",
    lines: ["TypeScript-Pipelines, idempotent", "GitHub Actions, monatlich", "Täglicher Check auf neue Ausgaben"],
  },
  {
    icon: Database,
    title: "PostGIS",
    lines: ["Punkt-in-Polygon (ST_Covers)", "KNN-Suche über 400 k Adressen", "Row Level Security"],
  },
  {
    icon: Globe2,
    title: "Next.js 16",
    lines: ["Statisch + ISR, kein DB-Hit pro Besuch", "Server Actions mit Zod", "Kartendaten 18 KB statt 250 KB"],
  },
  {
    icon: MonitorSmartphone,
    title: "Oberfläche",
    lines: ["MapLibre GL + eigene SVG-Karten", "Adress-Type-ahead über eigenen Proxy", "Barrierearm, Hell/Dunkel"],
  },
];

export function Pipeline() {
  return (
    <div className="relative">
      <Stagger className="relative grid gap-4 sm:grid-cols-2 lg:grid-cols-5 lg:gap-5" stagger={0.12}>
        {STAGES.map(({ icon: Icon, title, lines }, i) => (
          <StaggerItem key={title} className="relative">
            {/* Connector to the next stage: data flowing left to right. */}
            {i < STAGES.length - 1 && (
              <svg
                className="pointer-events-none absolute top-7 left-[4.25rem] -right-3 hidden h-px overflow-visible lg:block"
                preserveAspectRatio="none"
                aria-hidden
              >
                <line x1="0" y1="0" x2="100%" y2="0" className="stroke-border" strokeWidth="2" />
                <line
                  x1="0"
                  y1="0"
                  x2="100%"
                  y2="0"
                  stroke="var(--ember)"
                  strokeWidth="2"
                  strokeDasharray="4 20"
                  className="animate-flow motion-reduce:animate-none"
                />
              </svg>
            )}
            <div className="flex items-center gap-3 lg:flex-col lg:items-start">
              <span className="relative inline-flex size-14 shrink-0 items-center justify-center rounded-2xl border border-border bg-card shadow-sm">
                <Icon className="size-6 text-ember" strokeWidth={1.6} />
                <span className="absolute -top-2 -right-2 inline-flex size-5 items-center justify-center rounded-full bg-foreground font-mono text-[10px] text-background">
                  {i + 1}
                </span>
              </span>
              <p className="font-semibold lg:mt-4">{title}</p>
            </div>
            <ul className="mt-3 grid gap-1.5 border-l border-border pl-4 lg:border-l-0 lg:pl-0">
              {lines.map((line) => (
                <li key={line} className="font-mono text-[12px] leading-snug text-muted-foreground">
                  {line}
                </li>
              ))}
            </ul>
          </StaggerItem>
        ))}
      </Stagger>
    </div>
  );
}
