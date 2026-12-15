import { NextResponse } from "next/server";

// Hilfe zum Aufbau der Storytime-Bibliothek: prüft verschlagwortete Titel im Katalog
// (Open Library, Deutsche Nationalbibliothek, Google Books) und gibt nur bestätigte deutsche Ausgaben zurück.
// Liest nur öffentliche Katalogdaten und speichert nichts. Die Datenbank ruft das beim Einpflegen auf.

type Seed = { m: "Buch" | "Comic"; title: string; author: string; keywords: string[] };
type Row = {
  id: string; title: string; authors: string[]; year: number | null; medium: string; publisher: string | null;
  isbn: string | null; cover: string | null; description: string | null; link: string | null; keywords: string[]; pages: number | null;
};

const norm = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " und ").replace(/[^a-z0-9]+/g, " ").trim();
const last = (a: string) => a.trim().split(/\s+/).pop() ?? "";
const core = (t: string) => norm(t.split(/ [–-] |: /)[0]);
const matches = (cand: string, want: string) => {
  const c = norm(cand), w = core(want);
  return !!w && (c.includes(w) || (c.length > 3 && w.includes(c)));
};

class Busy extends Error {}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function json(url: string, tries = 2): Promise<any> {
  for (let i = 0; i < tries; i++) {
    const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(12000) }).catch(() => null);
    if (r?.ok) return r.json();
    // 403/429 = Kontingent erschöpft oder zu schnell: später noch einmal versuchen, nicht als "gibt es nicht" werten.
    if (r && r.status !== 429 && r.status !== 403 && r.status < 500) return null;
    await sleep(1500 * (i + 1));
  }
  throw new Busy();
}

async function openLibrary(s: Seed): Promise<Partial<Row> | null> {
  const fields = "key,title,author_name,first_publish_year,cover_i,number_of_pages_median,editions,editions.title,editions.language,editions.isbn,editions.publisher,editions.cover_i";
  const q = `${core(s.title)} ${last(s.author)} language:ger`;
  const d: any = await json(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&fields=${fields}&limit=5&lang=de`);
  for (const w of d?.docs ?? []) {
    if (!(w.author_name ?? []).some((a: string) => norm(a).includes(norm(last(s.author))))) continue;
    const ed = (w.editions?.docs ?? []).find((e: any) => (e.language ?? []).includes("ger"));
    if (!ed || !(matches(ed.title ?? "", s.title) || matches(w.title ?? "", s.title))) continue;
    const cov = ed.cover_i ?? w.cover_i;
    return {
      authors: w.author_name.slice(0, 3),
      year: w.first_publish_year ?? null,
      publisher: ed.publisher?.[0] ?? null,
      isbn: (ed.isbn ?? []).find((x: string) => x.length === 13) ?? ed.isbn?.[0] ?? null,
      cover: cov ? `https://covers.openlibrary.org/b/id/${cov}-L.jpg` : null,
      link: `https://openlibrary.org${w.key}`,
      pages: w.number_of_pages_median ?? null,
    };
  }
  return null;
}

// Deutsche Nationalbibliothek: verzeichnet alle deutschen Ausgaben, kostenlos und ohne Tageslimit.
const xmlText = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

async function dnb(s: Seed): Promise<Partial<Row> | null> {
  const ln = last(s.author);
  // Originaltitel mit Umlauten schicken: Die DNB findet "Gesprache" nicht als "Gespräche".
  const q = `tit="${s.title.split(/ [–-] |: /)[0].replace(/"/g, "").trim()}" and per=${ln}`;
  const url = `https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&recordSchema=oai_dc&maximumRecords=10&query=${encodeURIComponent(q)}`;
  let xml = "";
  for (let i = 0; i < 2 && !xml; i++) {
    const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(12000) }).catch(() => null);
    if (r?.ok) xml = await r.text();
    else if (r && r.status < 500 && r.status !== 429) return null;
    else await sleep(1500 * (i + 1));
  }
  if (!xml) throw new Busy();
  const recs = xml.split("<recordData>").slice(1).map((rec) => {
    const all = (tag: string) => [...rec.matchAll(new RegExp(`<dc:${tag}[^>]*>([^<]*)</dc:${tag}>`, "g"))].map((m) => xmlText(m[1]).trim());
    return { title: all("title")[0] ?? "", creators: all("creator"), publisher: all("publisher")[0] ?? "", date: all("date")[0] ?? "", lang: all("language"), ids: all("identifier"), format: all("format")[0] ?? "", subjects: all("subject") };
  });
  const lnN = norm(ln);
  const hits = recs.filter(
    (r) =>
      r.lang.includes("ger") &&
      r.creators.some((c) => norm(c).includes(lnN)) &&
      matches(r.title.split(" / ")[0], s.title) &&
      !/manga/i.test(`${r.title} ${r.publisher} ${r.subjects.join(" ")}`),
  );
  if (!hits.length) return null;
  // Gedruckte Ausgabe mit ISBN bevorzugen, E-Books und Hörbücher nach hinten.
  const score = (r: (typeof hits)[0]) => (r.ids.some((x) => /^97[89]/.test(x)) ? 2 : 0) - (/e-book|audio|hörbuch|\bcd\b/i.test(`${r.publisher} ${r.format}`) ? 3 : 0);
  // Bei Reihen und Neuauflagen die früheste Ausgabe nehmen (meist Band 1).
  const yr = (r: (typeof hits)[0]) => Number(r.date.match(/\d{4}/)?.[0]) || 9999;
  const r = hits.sort((a, b) => score(b) - score(a) || yr(a) - yr(b))[0];
  const isbn = r.ids.map((x) => x.split(" ")[0].replace(/-/g, "")).find((x) => /^97[89]\d{10}$/.test(x)) ?? null;
  const pub = r.publisher.split(" : ").pop()?.trim() || null;
  return {
    year: Number(r.date.match(/\d{4}/)?.[0]) || null,
    publisher: pub,
    isbn,
    cover: isbn ? `https://portal.dnb.de/opac/mvb/cover?isbn=${isbn}` : null,
    link: isbn ? `https://portal.dnb.de/opac.htm?method=simpleSearch&query=${isbn}` : null,
    pages: Number(r.format.match(/(\d+)\s*Seiten/)?.[1]) || null,
  };
}

// Google Books ignoriert die Sprachauswahl oft; bei Comics findet man die deutsche Ausgabe zuverlässig über den Verlag.
const COMIC_PUBLISHERS = ["Carlsen", "Splitter", '"Cross Cult"', "Panini", "Egmont", "Reprodukt", "avant", '"Schreiber & Leser"', "Ehapa", "Dantes", "Toonfish", "Popcorn", '"Skinless Crow"', "Hinstorff"];

async function gbHits(q: string, s: Seed): Promise<any[]> {
  const key = process.env.GOOGLE_BOOKS_API_KEY ? `&key=${process.env.GOOGLE_BOOKS_API_KEY}` : "";
  const d: any = await json(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&langRestrict=de&printType=books&maxResults=40${key}`);
  const ln = norm(last(s.author));
  return (d?.items ?? [])
    .map((i: any) => ({ id: i.id, v: i.volumeInfo }))
    .filter(
      (h: any) =>
        h.v?.language === "de" &&
        matches(`${h.v.title} ${h.v.subtitle ?? ""}`, s.title) &&
        (!h.v.authors?.length || h.v.authors.some((a: string) => norm(a).includes(ln))) &&
        !/manga/i.test(`${h.v.title} ${h.v.publisher ?? ""} ${(h.v.categories ?? []).join(" ")}`),
    );
}

// Ist das Google-Kontingent erschöpft, nicht bei jedem Titel neu anfragen.
let gbDownUntil = 0;

async function googleBooks(s: Seed): Promise<Partial<Row> | null> {
  if (Date.now() < gbDownUntil) throw new Busy();
  try {
    return await googleBooksInner(s);
  } catch (e) {
    if (e instanceof Busy) gbDownUntil = Date.now() + 10 * 60 * 1000;
    throw e;
  }
}

async function googleBooksInner(s: Seed): Promise<Partial<Row> | null> {
  let hits = await gbHits(`intitle:"${core(s.title)}" inauthor:${last(s.author)}`, s);
  if (!hits.length && s.m === "Comic") {
    // Eine Abfrage nach Titel statt einer pro Verlag (spart das Google-Tageskontingent);
    // dann nur Treffer deutscher Comic-Verlage behalten.
    const pubs = COMIC_PUBLISHERS.map((p) => norm(p.replace(/"/g, "")));
    hits = (await gbHits(`intitle:"${core(s.title)}"`, s)).filter((h: any) => {
      const pub = norm(h.v.publisher ?? "");
      return pubs.some((p) => pub.includes(p));
    });
  }
  if (!hits.length) return null;
  // Bei Reihen den niedrigsten Band nehmen, sonst den Eintrag mit Cover und Klappentext.
  const vol = (h: any) => Number((`${h.v.title} ${h.v.subtitle ?? ""}`.match(/(?:band|bd\.?|vol\.?|teil|#)?\s*(\d{1,3})\b/i) ?? [])[1] ?? 0);
  const score = (h: any) => (h.v.imageLinks ? 4 : 0) + (h.v.description ? 2 : 0) + (h.v.publisher ? 1 : 0) + (s.m === "Comic" ? -Math.min(vol(h), 50) / 10 : 0);
  const v = hits.sort((a: any, b: any) => score(b) - score(a))[0].v;
  return {
    authors: (v.authors ?? [s.author]).slice(0, 3),
    year: v.publishedDate ? Number(String(v.publishedDate).slice(0, 4)) || null : null,
    publisher: v.publisher ?? null,
    isbn: (v.industryIdentifiers ?? []).find((x: any) => x.type === "ISBN_13")?.identifier ?? null,
    cover: (v.imageLinks?.thumbnail ?? v.imageLinks?.smallThumbnail ?? "").replace("http://", "https://").replace("&edge=curl", "") || null,
    description: v.description ?? null,
    link: v.infoLink ?? null,
    pages: v.pageCount ?? null,
  };
}

async function check(s: Seed): Promise<Row | { error: true } | null> {
  let busy = false;
  const ol = await openLibrary(s).catch((e) => ((busy = e instanceof Busy), null));
  const dn = await dnb(s).catch((e) => ((busy = busy || e instanceof Busy), null));
  const gb = await googleBooks(s).catch((e) => ((busy = busy || e instanceof Busy), null));
  if (!ol && !gb && !dn) return busy ? { error: true } : null;
  // Open Library hat das Erscheinungsjahr des Originals und größere Cover, Google Books den Klappentext.
  const keep = (o: Partial<Row> | null) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v != null));
  const f: Partial<Row> = { ...keep(dn), ...keep(gb), ...keep(ol), description: gb?.description ?? null };
  return {
    id: `${core(s.title).slice(0, 60)}|${norm(last(s.author))}`,
    title: s.title,
    medium: s.m,
    keywords: s.keywords,
    authors: f.authors?.length ? f.authors : [s.author],
    year: f.year ?? null,
    publisher: f.publisher ?? null,
    isbn: f.isbn ?? null,
    cover: f.cover ?? null,
    description: f.description ?? null,
    link: f.link ?? null,
    pages: f.pages ?? null,
  };
}

export const maxDuration = 60;

export async function POST(req: Request) {
  const seeds: Seed[] = (((await req.json().catch(() => [])) ?? []) as Seed[]).slice(0, 20);
  // Nicht alle gleichzeitig, sonst bremst Google Books.
  const rows: (Row | { error: true } | null)[] = new Array(seeds.length).fill(null);
  let next = 0;
  await Promise.all(
    Array.from({ length: seeds.some((x) => x.m === "Comic") ? 3 : 6 }, async () => {
      while (next < seeds.length) {
        const i = next++;
        rows[i] = await check(seeds[i]).catch(() => ({ error: true as const }));
      }
    }),
  );
  return NextResponse.json(rows, { headers: { "Cache-Control": "no-store" } });
}

