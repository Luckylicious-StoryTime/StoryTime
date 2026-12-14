import { FORM_ONLY, toKeyword, type Keyword } from "./keywords";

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
};

const DAY = 60 * 60 * 24;
const COMIC_OL = ['"graphic novels"', '"comic books, strips, etc."', '"comics & graphic novels"'];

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

/** Open Library: Suche über englische Schlagworte, nur Werke mit deutscher Ausgabe. */
async function openLibrary(keys: Keyword[], medium: Medium): Promise<Title[]> {
  const subjects = keys.filter((k) => k.ol).map((k) => `subject:"${k.ol}"`);
  if (!subjects.length) return [];
  let q = `(${subjects.join(" OR ")}) AND language:ger`;
  if (medium === "comics") q += ` AND (${COMIC_OL.map((s) => `subject:${s}`).join(" OR ")})`;
  const fields = "key,title,author_name,first_publish_year,cover_i,subject,number_of_pages_median,editions,editions.title,editions.cover_i,editions.language";
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&fields=${fields}&limit=60&lang=de`;
  const data = await getJson(url);
  const docs: any[] = data?.docs ?? [];
  return docs.map((d) => {
    const subj: string[] = (d.subject ?? []).map((s: string) => s.toLowerCase());
    const ed = d.editions?.docs?.find((e: any) => (e.language ?? []).includes("ger")) ?? d.editions?.docs?.[0];
    const coverId = ed?.cover_i ?? d.cover_i;
    const comic = subj.some((s) => isComicText(s));
    return {
      id: `ol:${d.key}`,
      title: ed?.title ?? d.title,
      authors: d.author_name ?? [],
      year: d.first_publish_year,
      cover: coverId ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg` : undefined,
      medium: comic ? "Comic" : "Buch",
      pages: d.number_of_pages_median,
      link: `https://openlibrary.org${d.key}`,
      sources: ["Open Library"],
      matched: keys.filter((k) => k.ol && subj.some((s) => s.includes(k.ol!))).map((k) => k.de),
    } satisfies Title;
  });
}

/** Google Books: Suche im deutschen Text (Titel, Klappentext), nur deutsche Ausgaben. */
async function googleBooks(keys: Keyword[], medium: Medium): Promise<Title[]> {
  const words = keys.filter((k) => !FORM_ONLY.has(k.de.toLowerCase())).map((k) => k.de);
  if (!words.length) return [];
  let q = words.join(" ");
  if (medium === "comics") q += " subject:comics";
  const key = process.env.GOOGLE_BOOKS_API_KEY ? `&key=${process.env.GOOGLE_BOOKS_API_KEY}` : "";
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&langRestrict=de&printType=books&maxResults=40${key}`;
  const data = await getJson(url);
  const items: any[] = data?.items ?? [];
  return items
    .filter((i) => i.volumeInfo?.language === "de")
    .map((i) => {
      const v = i.volumeInfo;
      const text = [v.title, v.subtitle, v.description, ...(v.categories ?? [])].join(" ").toLowerCase();
      const img: string | undefined = v.imageLinks?.thumbnail ?? v.imageLinks?.smallThumbnail;
      const isbn = (v.industryIdentifiers ?? []).find((x: any) => x.type === "ISBN_13")?.identifier;
      return {
        id: `gb:${i.id}`,
        title: v.subtitle && v.title.length < 4 ? `${v.title}: ${v.subtitle}` : v.title,
        authors: v.authors ?? [],
        year: v.publishedDate ? Number(String(v.publishedDate).slice(0, 4)) || undefined : undefined,
        cover: img ? img.replace("http://", "https://").replace("&edge=curl", "") : undefined,
        medium: isComicText((v.categories ?? []).join(" ")) ? "Comic" : "Buch",
        description: v.description,
        pages: v.pageCount,
        publisher: v.publisher,
        isbn,
        link: v.infoLink ?? `https://books.google.de/books?id=${i.id}`,
        sources: ["Google Books"],
        matched: keys.filter((k) => text.includes(k.de.toLowerCase())).map((k) => k.de),
      } satisfies Title;
    });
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

export async function search(words: string[], medium: Medium): Promise<Title[]> {
  const keys = words.map(toKeyword).filter((k) => k.de);
  if (!keys.length) return [];
  const [ol, gb] = await Promise.all([openLibrary(keys, medium), googleBooks(keys, medium)]);
  return merge([gb, ol])
    .filter((t) => (medium === "buecher" ? t.medium === "Buch" : medium === "comics" ? t.medium === "Comic" : true))
    .filter((t) => formFilter(t, keys))
    .map((t) => ({ t, s: t.matched.length * 2 + (t.cover ? 1 : 0) + (t.sources.length > 1 ? 1 : 0) + (t.description ? 0.5 : 0) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 40)
    .map((x) => x.t);
}
