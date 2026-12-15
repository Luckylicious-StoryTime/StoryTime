import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Keyword } from "./keywords";
import { gbItems, gbTitle, type Medium, type Title } from "./search";

// Günstigstes aktuelles Modell: etwa 0,1 Cent pro Suche. Ergebnisse cached Vercel einen Tag pro Suchanfrage.
const MODEL = "claude-haiku-5-5";

const Answer = z.object({
  keep: z
    .array(z.object({ nr: z.number().int(), reason: z.string() }))
    .describe("Passende Katalogtitel, bester zuerst. Unpassende weglassen."),
  extra: z
    .array(
      z.object({
        title: z.string().describe("Deutscher Titel, unter dem das Werk in Deutschland erschienen ist"),
        author: z.string(),
        medium: z.enum(["Buch", "Comic"]),
        reason: z.string(),
      }),
    )
    .describe("Weitere gute Vorschläge, die in der Liste fehlen"),
});

const SYSTEM = `Du bist die Empfehlungshilfe der Lese-App „Storytime“. Leser suchen per Stichworten nach Büchern, Comics und Graphic Novels auf Deutsch (keine Manga, keine Kinder- und Jugendbücher, keine Sachbücher).

Du bekommst die Stichworte und eine nummerierte Liste von Katalogtreffern. Deine Aufgabe:
1. keep: Wähle die Treffer, die wirklich zu den Stichworten passen, und sortiere sie: am besten passende zuerst, bei ähnlicher Passung neuere und beliebte Titel vor alten. Lass weg, was nur am Rand passt, ein Sachbuch, Manga, Kinderbuch oder offensichtlich falsch eingeordnet ist (z. B. ein Roman bei der Suche nach Comics). Höchstens 30.
2. extra: Ergänze bis zu 12 bekannte, gut bewertete Titel, die sehr gut passen und in der Liste fehlen, bevorzugt aus den letzten 15 Jahren. Nur Werke, die es sicher auf Deutsch gibt, mit dem deutschen Titel. Erfinde nichts; im Zweifel weglassen.
reason: ein kurzer deutscher Halbsatz (max. 12 Wörter), warum der Titel passt, ohne Spoiler.`;

function mediumText(m: Medium) {
  return m === "comics" ? "nur Comics und Graphic Novels" : m === "buecher" ? "nur Bücher (keine Comics)" : "Bücher und Comics gemischt";
}

const lastName = (a: string) => a.trim().split(/\s+/).pop() ?? a;

/** Sucht einen KI-Vorschlag im Katalog, damit nur echte deutsche Ausgaben mit Daten und Cover erscheinen. */
async function verify(e: z.infer<typeof Answer>["extra"][number], keys: Keyword[]): Promise<Title | null> {
  const items = await gbItems(`intitle:"${e.title.replace(/"/g, "")}" inauthor:${lastName(e.author)}`);
  const hit = items.find((i) => i.volumeInfo?.imageLinks) ?? items[0];
  if (!hit) return null;
  const t = gbTitle(hit, keys, e.medium === "Comic");
  return { ...t, medium: e.medium, reason: e.reason };
}

export async function aiRefine(keys: Keyword[], medium: Medium, found: Title[]): Promise<Title[] | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const client = new Anthropic({ timeout: 25_000, maxRetries: 1 });
  const list = found
    .map((t, i) => `${i}. ${t.title} – ${t.authors.slice(0, 2).join(", ") || "?"} (${t.year ?? "?"}, ${t.medium}${t.publisher ? `, ${t.publisher}` : ""})${t.description ? `: ${t.description.replace(/\s+/g, " ").slice(0, 160)}` : ""}`)
    .join("\n");
  const res = await client.messages.parse({
    model: MODEL,
    max_tokens: 6000,
    system: SYSTEM,
    output_config: { effort: "low", format: zodOutputFormat(Answer) },
    messages: [
      {
        role: "user",
        content: `Stichworte: ${keys.map((k) => k.de).join(", ")}\nGewünscht: ${mediumText(medium)}\n\nKatalogtreffer:\n${list || "(keine)"}`,
      },
    ],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) return null;
  const { keep, extra } = res.parsed_output;

  const kept = keep
    .filter((k) => found[k.nr])
    .map((k) => ({ ...found[k.nr], reason: k.reason }));
  const known = new Set(kept.map((t) => t.title.toLowerCase()));
  const verified = (await Promise.all(extra.slice(0, 12).map((e) => verify(e, keys).catch(() => null))))
    .filter((t): t is Title => !!t && !known.has(t.title.toLowerCase()))
    .filter((t) => (medium === "comics" ? t.medium === "Comic" : medium === "buecher" ? t.medium === "Buch" : true));

  // Abwechselnd: zwei Katalogtreffer, ein KI-Vorschlag.
  const out: Title[] = [];
  const seen = new Set<string>();
  let v = 0;
  kept.forEach((t, i) => {
    out.push(t);
    if (i % 2 === 1 && v < verified.length) out.push(verified[v++]);
  });
  out.push(...verified.slice(v));
  return out.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
}
