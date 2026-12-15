import { NextResponse } from "next/server";

// Vorübergehend: prüft rohe Google-Books-Antworten. Wird wieder entfernt.
export async function GET(req: Request) {
  const url = new URL(req.url);
  if (url.searchParams.get("t") !== "b578c943e527d789f97ed238") return new NextResponse("nope", { status: 404 });
  const q = url.searchParams.get("q") ?? "";
  const extra = url.searchParams.get("p") ?? "&langRestrict=de&printType=books&maxResults=40";
  const key = process.env.GOOGLE_BOOKS_API_KEY ? `&key=${process.env.GOOGLE_BOOKS_API_KEY}` : "";
  const res = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}${extra}${key}`, { cache: "no-store" });
  const data: any = await res.json().catch(() => null);
  return NextResponse.json({
    status: res.status,
    total: data?.totalItems,
    error: data?.error?.message,
    items: (data?.items ?? []).map((i: any) => [i.volumeInfo?.title, i.volumeInfo?.authors?.[0], i.volumeInfo?.language, (i.volumeInfo?.categories ?? []).join("/"), i.volumeInfo?.publisher, !!i.volumeInfo?.imageLinks]),
  }, { headers: { "Cache-Control": "no-store" } });
}
