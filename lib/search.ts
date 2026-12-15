import { FORM_ONLY, toKeyword, type Keyword } from "./keywords";
import { supabase } from "./supabase";

export type Medium = "alle" | "buecher" | "comics";

export type Title = {
  id: string;
  title: string;
  authors: string[];
  year?: number;
  cover?: string;
  medium: "Buch" | "Comic";
  description?: string;
  pages?: number;
  publisher?: string;
  isbn?: string;
  link: string;
  sources: string[];
  matched: string[];
  /** Kurze Begründung der KI, warum der Titel passt. */
  reason?: string;
  /** "genau" = passt zu allen Stichworten, "teilweise" = nur zu einem Teil. */
  fit?: "genau" | "teilweise";
};

const DAY = 60 * 60 * 24;

const norm = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const lastName = (a?: string) => norm(a ?? "").split(" ").pop() ?? "";
const keyOf = (t: Title) => `${norm(t.title).slice(0, 40)}|${lastName(t.authors[0])}`;
const isComicText = (s: string) => /comic|graphic novel|manga/i.test(s);

async function getJson(url: string): Promise<any | null> {
  try {
    const res = await fetch(url, { next: { revalidate: DAY }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

const olTerms = (k: Keyword) => (k.ol ? k.ol.split("|") : []);
const olClause = (k: Keyword) => `(${olTerms(k).map((t) => `subject:"${t}"`).join(" OR ")})`;

/** Open Library: Suche über englische Schlagworte, nur Werke mit deutscher Ausgabe.
 *  Erst Titel, die zu allen Stichworten passen, danach solche, die zu einzelnen passen. */
const wantsYoung = (keys: Keyword[]) => keys.some((k) => k.de === "Jugendbuch" || k.de === "Kinderbuch");

async function openLibrary(keys: Keyword[], medium: Medium): Promise<Title[]> {
  const young = wantsYoung(keys);
  const withOl = keys.filter((k) => k.ol);
  if (!withOl.length) return [];
  const fields = "key,title,author_name,first_publish_year,cover_i,subject,number_of_pages_median,editions,editions.title,editions.cover_i,editions.language";
  const query = (q: string, limit: number) =>
    getJson(`https://openlibrary.org/search.json?q=${encodeURIComponent(`${q} AND language:ger`)}&fields=${fields}&limit=${limit}&lang=de`);
  const and = withOl.map(olClause).join(" AND ");
  const or = withOl.map(olClause).join(" OR ");
  const recent = "first_publish_year:[2005 TO 9999]";
  const [allNew, all, anyNew, any] = await Promise.all([
    withOl.length > 1 ? query(`${and} AND ${recent}`, 40) : Promise.resolve(null),
    withOl.length > 1 ? query(and, 30) : Promise.resolve(null),
    query(`(${or}) AND ${recent}`, 60),
    query(or, 40),
  ]);
  const docs: any[] = [allNew, all, anyNew, any].flatMap((r) => r?.docs ?? []);
  return docs
    // Manga und Kinder-/Jugendbücher gehören nicht zu Storytime.
    .filter((d) => !(d.subject ?? []).some((s: string) => (young ? /manga/i : /manga|juvenile|children's|young adult/i).test(s)))
    .map((d) => {
    const subj: string[] = (d.subject ?? []).map((s: string) => s.toLowerCase());
    const ed = d.editions?.docs?.find((e: any) => (e.language ?? []).includes("ger")) ?? d.editions?.docs?.[0];
    const coverId = ed?.cover_i ?? d.cover_i;
    return {
      id: `ol:${d.key}`,
      title: cleanTitle(ed?.title ?? d.title),
      authors: d.author_name ?? [],
      year: d.first_publish_year,
      cover: coverId ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg` : undefined,
      medium: "Buch",
      pages: d.number_of_pages_median,
      link: `https://openlibrary.org${d.key}`,
      sources: ["Open Library"],
      matched: keys.filter((k) => olTerms(k).some((t) => subj.some((s) => s.includes(t)))).map((k) => k.de),
    } satisfies Title;
  });
}

/** Entfernt Zusätze wie ". Roman." oder ". Sonderausgabe." am Ende von Katalogtiteln. */
function cleanTitle(t: string): string {
  return t
    .replace(/[.:,]?\s*(roman|sonderausgabe|erzählung(en)?|thriller|meistererzählungen|taschenbuch)\.?\s*$/i, "")
    .replace(/\.\s*$/, "")
    .trim();
}

/** Deutsche Comic-Verlage. Google Books verschlagwortet Comics kaum, über den Verlag findet man sie zuverlässig. */
const COMIC_PUBLISHERS = ["Splitter", '"Cross Cult"', "Egmont", "Reprodukt", "avant-verlag", '"Schreiber & Leser"', '"Panini Comics"'];

function gbUrl(q: string): string {
  const key = process.env.GOOGLE_BOOKS_API_KEY ? `&key=${process.env.GOOGLE_BOOKS_API_KEY}` : "";
  return `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&langRestrict=de&printType=books&maxResults=40${key}`;
}

export function gbTitle(i: any, keys: Keyword[], comic: boolean): Title {
  const v = i.volumeInfo;
  const cats = (v.categories ?? []).join(" ");
  const text = [v.title, v.subtitle, v.description, cats].join(" ").toLowerCase();
  const img: string | undefined = v.imageLinks?.thumbnail ?? v.imageLinks?.smallThumbnail;
  const isbn = (v.industryIdentifiers ?? []).find((x: any) => x.type === "ISBN_13")?.identifier;
  // Bei Comic-Verlagen gilt alles als Comic, außer der Katalog nennt es ausdrücklich Roman/Belletristik.
  // Comic-Verlage wie Cross Cult machen auch Romane: ohne Kategorie zählt es nur als Comic, wenn der Text danach klingt.
  const comicHints = /comic|graphic novel|zeichn|illustr|album|band \d|#\d|sammelband|paperback/i.test(text);
  const novelHints = /\broman\b|romane|romantasy|fantasy-epos|erzählt |bestseller-autorin|erstauflage mit|farbschnitt/i.test(text);
  const isComic = isComicText(cats) || (comic && !cats && (comicHints || ((v.pageCount ?? 0) < 400 && !novelHints)));
  return {
    id: `gb:${i.id}`,
    title: cleanTitle(v.subtitle && v.title.length < 4 ? `${v.title}: ${v.subtitle}` : v.title),
    authors: v.authors ?? [],
    year: v.publishedDate ? Number(String(v.publishedDate).slice(0, 4)) || undefined : undefined,
    cover: img ? img.replace("http://", "https://").replace("&edge=curl", "") : undefined,
    medium: isComic ? "Comic" : "Buch",
    description: v.description,
    pages: v.pageCount,
    publisher: v.publisher,
    isbn,
    link: v.infoLink ?? `https://books.google.de/books?id=${i.id}`,
    sources: ["Google Books"],
    matched: keys.filter((k) => text.includes(k.de.toLowerCase())).map((k) => k.de),
  };
}

const isManga = (i: any) => {
  const v = i.volumeInfo ?? {};
  return /manga/i.test([v.title, v.publisher, ...(v.categories ?? [])].join(" "));
};

/** Haus- und Seminararbeiten, Sachbücher über Film/Literatur usw. sind keine Lesevorschläge. */
const isAcademic = (i: any, young = false) => {
  const v = i.volumeInfo ?? {};
  return (
    /grin verlag|diplomica|studienarbeit|transcript verlag|springer/i.test(v.publisher ?? "") ||
    new RegExp(`^(social science|literary criticism|performing arts|education|philosophy|psychology|language arts${young ? "" : "|juvenile|young adult"})`, "i").test((v.categories ?? []).join(" "))
  );
};

export async function gbItems(q: string, young = false): Promise<any[]> {
  const data = await getJson(gbUrl(q));
  return (data?.items ?? []).filter((i: any) => i.volumeInfo?.language === "de" && !isManga(i) && !isAcademic(i, young));
}

/** Google Books: Suche im deutschen Text (Titel, Klappentext), nur deutsche Ausgaben. */
async function googleBooks(keys: Keyword[], medium: Medium): Promise<Title[]> {
  const words = keys.filter((k) => !FORM_ONLY.has(k.de.toLowerCase())).map((k) => k.de);
  if (!words.length) return [];
  const out: Title[] = [];
  if (medium !== "comics") {
    out.push(...(await gbItems(words.join(" "), wantsYoung(keys))).map((i) => gbTitle(i, keys, false)));
  }
  if (medium !== "buecher") {
    const comics = (q: string) =>
      Promise.all(COMIC_PUBLISHERS.map((p) => gbItems(`${q} inpublisher:${p}`, wantsYoung(keys)))).then((r) => r.flat());
    let items = await comics(words.join(" "));
    // Passt nichts zu allen Stichworten zusammen, suchen wir jedes einzeln.
    if (items.length < 10 && words.length > 1) {
      items = items.concat((await Promise.all(words.map(comics))).flat());
    }
    out.push(...items.map((i) => gbTitle(i, keys, true)));
  }
  return out;
}

function merge(lists: Title[][]): Title[] {
  const out = new Map<string, Title>();
  for (const t of lists.flat()) {
    if (!t.title) continue;
    const k = keyOf(t);
    const prev = out.get(k);
    if (!prev) {
      out.set(k, { ...t });
      continue;
    }
    // Google Books hat meist den deutschen Titel und Klappentext, Open Library die besseren Schlagworte.
    const gb = t.sources.includes("Google Books") ? t : prev;
    out.set(k, {
      ...prev,
      title: gb.title,
      description: prev.description ?? t.description,
      // Open-Library-Cover sind größer als die Vorschaubilder von Google Books.
      cover: (gb === t ? prev.cover : t.cover) ?? gb.cover,
      publisher: prev.publisher ?? t.publisher,
      isbn: prev.isbn ?? t.isbn,
      pages: prev.pages ?? t.pages,
      year: Math.min(prev.year ?? 9999, t.year ?? 9999) === 9999 ? undefined : Math.min(prev.year ?? 9999, t.year ?? 9999),
      medium: prev.medium === "Comic" || t.medium === "Comic" ? "Comic" : "Buch",
      sources: [...new Set([...prev.sources, ...t.sources])],
      matched: [...new Set([...prev.matched, ...t.matched])],
    });
  }
  return [...out.values()];
}

function formFilter(t: Title, keys: Keyword[]): boolean {
  const has = (s: string) => keys.some((k) => k.de.toLowerCase() === s);
  const thisYear = new Date().getFullYear();
  if (has("kurz") && t.pages && t.pages > 250) return false;
  if (has("dick und episch") && t.pages && t.pages < 450) return false;
  if (has("klassiker") && t.year && t.year > 1990) return false;
  if (has("neu erschienen") && (!t.year || t.year < thisYear - 2)) return false;
  return true;
}

/** Höchstens n Titel pro Autor, damit die Liste abwechslungsreich bleibt. */
function perAuthor(n: number) {
  const seen = new Map<string, number>();
  return (t: Title) => {
    const a = lastName(t.authors[0]) || "?";
    const c = (seen.get(a) ?? 0) + 1;
    seen.set(a, c);
    return c <= n;
  };
}

/** Neuere Titel nach oben, sehr alte nach unten – außer man sucht ausdrücklich Klassiker. */
function recency(t: Title, keys: Keyword[]): number {
  if (keys.some((k) => k.de.toLowerCase() === "klassiker") || !t.year) return 0;
  if (t.year >= 2018) return 3;
  if (t.year >= 2010) return 2;
  if (t.year >= 2000) return 1;
  if (t.year < 1980) return -2;
  return 0;
}

async function catalogSearch(keys: Keyword[], medium: Medium): Promise<Title[]> {
  // Open Library verschlagwortet Comics unzuverlässig (Romane mit Comic-Adaption tragen dasselbe Schlagwort).
  // Comics kommen deshalb nur aus Google Books.
  const [ol, gb] = await Promise.all([medium === "comics" ? [] : openLibrary(keys, medium), googleBooks(keys, medium)]);
  return merge([gb, ol])
    .filter((t) => (medium === "buecher" ? t.medium === "Buch" : medium === "comics" ? t.medium === "Comic" : true))
    .filter((t) => formFilter(t, keys))
    .filter((t) => t.matched.length > 0)
    .map((t) => ({ t, s: t.matched.length * 2 + (t.cover ? 1 : 0) + (t.sources.length > 1 ? 1 : 0) + (t.description ? 0.5 : 0) + recency(t, keys) }))
    .sort((a, b) => b.s - a.s)
    .map((x) => x.t)
    .filter(perAuthor(3));
}

/** Eigene Storytime-Bibliothek: von Claude verschlagwortet, jeder Titel im Katalog als deutsche Ausgabe geprüft. */
async function library(keys: Keyword[], medium: Medium): Promise<Title[]> {
  const { data, error } = await supabase.rpc("search_catalog", { words: keys.map((k) => k.de), want: medium, lim: 500 });
  if (error || !data) return [];
  return (data as any[]).map((r) => ({
    id: `st:${r.id}`,
    title: r.title,
    authors: r.authors ?? [],
    year: r.year ?? undefined,
    cover: r.cover ?? undefined,
    medium: r.medium,
    description: r.description ?? undefined,
    pages: r.pages ?? undefined,
    publisher: r.publisher ?? undefined,
    isbn: r.isbn ?? undefined,
    link: r.link ?? (r.isbn ? `https://books.google.de/books?vid=ISBN${r.isbn}` : ""),
    sources: ["Storytime"],
    matched: keys.filter((k) => (r.keywords ?? []).includes(k.de)).map((k) => k.de),
  }));
}

export async function search(words: string[], medium: Medium): Promise<Title[]> {
  const keys = words.map(toKeyword).filter((k) => k.de);
  if (!keys.length) return [];
  // Zuerst Titel, die zu ALLEN Stichworten passen, danach Titel, die nur zu einem Teil passen
  // (sortiert nach Anzahl der Treffer). So gibt es auch bei seltenen Kombinationen genug Vorschläge.
  // "Neu erschienen" und "Geheimtipp" stehen nicht als Stichwort am Titel, sie wirken über das Jahr bzw. gar nicht.
  const need = keys.filter((k) => !["neu erschienen", "geheimtipp"].includes(k.de.toLowerCase())).length;
  const own = (await library(keys, medium).catch(() => [] as Title[])).filter((t) => formFilter(t, keys));
  let exact = own.filter((t) => t.matched.length >= need);
  if (exact.length < 24) {
    const seen = new Set(own.map((t) => keyOf(t)));
    const more = (await catalogSearch(keys, medium).catch(() => [] as Title[])).filter(
      (t) => !seen.has(keyOf(t)) && t.matched.length === keys.filter((k) => !FORM_ONLY.has(k.de.toLowerCase())).length,
    );
    exact = exact.concat(more);
  }
  const partial = own
    .filter((t) => t.matched.length < need && t.matched.length > 0)
    .sort((a, b) => b.matched.length - a.matched.length);
  return [
    ...exact.filter(perAuthor(4)).map((t) => ({ ...t, fit: "genau" as const })),
    ...partial.filter(perAuthor(3)).map((t) => ({ ...t, fit: "teilweise" as const })),
  ].slice(0, 300);
}
