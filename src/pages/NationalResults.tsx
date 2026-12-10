import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Trophy } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { FloatingWhatsApp } from "@/components/FloatingWhatsApp";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  categories, fetchNationalResults, refreshInterval, standingColumns,
  type NationalCategory, type NationalMatch, type NationalView,
} from "@/lib/nationalResults";

function MatchCalendar({ rows }: { rows: NationalMatch[] }) {
  const groups: { stage: string; round: string; matches: NationalMatch[] }[] = [];
  for (const row of rows) {
    const last = groups[groups.length - 1];
    if (last && last.stage === row.stage && last.round === row.round) {
      last.matches.push(row);
    } else {
      groups.push({ stage: row.stage, round: row.round, matches: [row] });
    }
  }

  return (
    <div className="space-y-8">
      {groups.map(({ stage, round, matches }, groupIndex) => (
        <section key={groupIndex} className="space-y-3">
          {(groupIndex === 0 || stage !== groups[groupIndex - 1].stage) && (
            <h2 className="text-2xl font-bold text-secondary">{stage}</h2>
          )}
          {round && <h3 className="font-semibold">{round}</h3>}
          <ul className="divide-y rounded-lg border bg-card">
            {matches.map((game, index) => (
              <li key={index} className="grid gap-2 px-4 py-4 sm:grid-cols-[1fr_2fr_auto] sm:items-center sm:gap-5">
                <div className="space-y-1 text-sm">
                  <p className="font-medium tabular-nums">{game.date} · {game.time}</p>
                  <p className="text-muted-foreground">{game.venue}</p>
                </div>
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-sm font-semibold sm:text-base">
                  <span className="text-right">{game.home}</span>
                  <span className="rounded bg-muted px-2 py-1 text-center tabular-nums">{game.score}</span>
                  <span>{game.away}</span>
                </div>
                <Badge variant="outline" className="justify-self-start">{game.status}</Badge>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Standings({ rows, category }: { rows: string[][]; category: NationalCategory }) {
  return (
    <div className="overflow-x-auto rounded-lg border bg-card" tabIndex={0} role="region" aria-label="Tabla de posiciones">
      <table className="w-full text-sm tabular-nums">
        <caption className="sr-only">Posiciones de la categoría {categories[category]}</caption>
        <thead className="bg-muted">
          <tr>
            {standingColumns.map((title) => (
              <th key={title} scope="col" className="px-3 py-3 text-center font-semibold">{title}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row, index) => (
            <tr key={index}>
              {row.map((cell, i) => i === 1 ? (
                <th key={i} scope="row" className="whitespace-nowrap px-3 py-3 text-left font-semibold">{cell}</th>
              ) : (
                <td key={i} className="px-3 py-3 text-center">{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const captureDate = new Intl.DateTimeFormat("es-MX", {
  year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short",
});

function ResultsPanel({ category, view }: { category: NationalCategory; view: NationalView }) {
  const { data, dataUpdatedAt, isError, isPending } = useQuery({
    queryKey: ["fase-nacional-2026", category, view],
    queryFn: ({ signal }) => fetchNationalResults(category, view, signal),
    refetchInterval: refreshInterval,
    retry: false,
    networkMode: "always",
    gcTime: Infinity,
  });

  if (isPending) return <p role="status">Cargando resultados…</p>;
  if (!data) return <p role="status">No se pudo cargar la información oficial de {categories[category]}.</p>;

  // Checking the observation time also detects a stopped job serving the same file on each poll.
  const captureIsOld = Math.max(Date.now(), dataUpdatedAt) - Date.parse(data.capturedAt) > 2 * refreshInterval;
  const delayed = isError || data.status === "error" || captureIsOld;
  return (
    <div className="space-y-5">
      <div role="status" className="space-y-1 text-sm">
        {delayed && <p className="font-medium">No se pudo actualizar la información oficial. Se muestra la última captura disponible.</p>}
        <p className="text-muted-foreground">
          Última captura del registro oficial · <time dateTime={data.capturedAt}>{captureDate.format(new Date(data.capturedAt))}</time>
        </p>
      </div>
      {data.rows.length === 0 ? (
        <p className="rounded-lg border bg-card p-6">
          {data.view === "calendar" ? "Aún no hay partidos publicados" : "Aún no hay posiciones publicadas"}
        </p>
      ) : data.view === "calendar" ? (
        <MatchCalendar rows={data.rows} />
      ) : (
        <Standings rows={data.rows} category={category} />
      )}
    </div>
  );
}

export default function NationalResults() {
  const [category, setCategory] = useState<NationalCategory>("juvenil");
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="container mx-auto max-w-5xl px-4 pb-16 pt-28">
        <h1 className="mb-8 text-3xl font-extrabold text-secondary md:text-5xl">Fase Nacional 2026</h1>
        <Tabs defaultValue="calendar">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <label className="grid gap-1.5 text-sm font-semibold">
              Categoría
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value as NationalCategory)}
                className="h-10 rounded-md border border-input bg-background px-3 text-base font-normal focus-visible:ring-2 focus-visible:ring-ring"
              >
                {Object.entries(categories).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <TabsList aria-label="Resultados de la Fase Nacional">
              <TabsTrigger value="calendar" className="gap-2"><CalendarDays size={16} />Calendario</TabsTrigger>
              <TabsTrigger value="standings" className="gap-2"><Trophy size={16} />Posiciones</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="calendar"><ResultsPanel category={category} view="calendar" /></TabsContent>
          <TabsContent value="standings"><ResultsPanel category={category} view="standings" /></TabsContent>
        </Tabs>
      </main>
      <FloatingWhatsApp />
      <Footer />
    </div>
  );
}
