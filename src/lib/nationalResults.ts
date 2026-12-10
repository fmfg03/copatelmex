import { z } from "zod";

export const categories = {
  juvenil: "Juvenil",
  femenil: "Femenil",
  varonil: "Varonil",
} as const;

export type NationalCategory = keyof typeof categories;
export type NationalView = "calendar" | "standings";
export const refreshInterval = 5 * 60 * 1000;
export const standingColumns = [
  "Pos", "Equipo", "JJ", "JG", "JE", "JP", "GF", "GC", "TA", "TR", "DIF", "PTS",
] as const;

const match = z.object({
  stage: z.string(),
  round: z.string(),
  date: z.string(),
  time: z.string(),
  venue: z.string(),
  home: z.string(),
  away: z.string(),
  score: z.string(),
  status: z.string(),
});

export type NationalMatch = z.infer<typeof match>;

const timestamp = z.string().datetime({ offset: true });
const metadata = z.object({
  category: z.enum(["juvenil", "femenil", "varonil"]),
  status: z.enum(["ok", "error"]),
  attemptedAt: timestamp,
  capturedAt: timestamp.nullable(),
});
const snapshot = z.discriminatedUnion("view", [
  metadata.extend({ view: z.literal("calendar"), rows: z.array(match) }),
  metadata.extend({
    view: z.literal("standings"),
    rows: z.array(z.array(z.string()).length(standingColumns.length)),
  }),
]);

export async function fetchNationalResults(category: NationalCategory, view: NationalView, signal: AbortSignal) {
  const response = await fetch(`/datos/fase-nacional-2026/${category}-${view}.json`, {
    cache: "no-store",
    signal,
  });
  if (!response.ok) throw new Error("No se pudo consultar la captura.");

  const data = snapshot.parse(await response.json());
  if (data.category !== category || data.view !== view || !data.capturedAt) {
    throw new Error("No se encontró una captura válida para esta selección.");
  }
  return data;
}
