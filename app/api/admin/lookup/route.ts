import { NextResponse } from "next/server";

// Interner Helfer zum Aufbau der Storytime-Bibliothek: sucht Titel in Google Books (deutsche Ausgabe).
// Nur mit Token nutzbar; liest nur Katalogdaten.
const TOKEN = "5fc6dfcf874d06b2aa6b1ec6943b2e93";

type Ask = { title: string; author: string };

async function one(a: Ask) {
  const key = process.env.GOOGLE_BOOKS_API_KEY ? `&key=${process.env.GOOGLE_BOOKS_API_KEY}` : "";
  const last = a.author.trim().split(/\s+/).pop() ?? "";
  const q = `intitle:"${a.title.replace(/"/g, "")}" inauthor:${last}`;
  const res = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&langRestrict=de&printType=books&maxResults=10${key}`, { cache: "no-store" });
  if (!res.ok) return { error: res.status };
  const data: any = await res.json();
  const items: any[] = (data.items ?? []).filter((i: any) => i.volumeInfo?.language === "de");
  return {
    hits: items.slice(0, 5).map((i: any) => {
      const v = i.volumeInfo;
      return {
        gb: i.id,
        title: v.title,
        subtitle: v.subtitle,
        authors: v.authors ?? [],
        year: v.publishedDate ? Number(String(v.publishedDate).slice(0, 4)) || null : null,
        publisher: v.publisher ?? null,
        isbn: (v.industryIdentifiers ?? []).find((x: any) => x.type === "ISBN_13")?.identifier ?? null,
        cover: (v.imageLinks?.thumbnail ?? v.imageLinks?.smallThumbnail ?? "").replace("http://", "https://").replace("&edge=curl", "") || null,
        description: v.description ?? null,
        pages: v.pageCount ?? null,
        categories: v.categories ?? [],
        link: v.infoLink ?? null,
      };
    }),
  };
}

export const maxDuration = 60;

export async function POST(req: Request) {
  if (new URL(req.url).searchParams.get("t") !== TOKEN) return new NextResponse("nope", { status: 404 });
  const asks: Ask[] = ((await req.json()) ?? []).slice(0, 25);
  const out = await Promise.all(asks.map((a) => one(a).catch((e) => ({ error: String(e) }))));
  return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
}
