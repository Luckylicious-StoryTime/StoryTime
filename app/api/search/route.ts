import { NextResponse } from "next/server";
import { search, type Medium } from "@/lib/search";

export const maxDuration = 45;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const words = (url.searchParams.get("q") ?? "")
    .split(",")
    .map((w) => w.trim())
    .filter(Boolean)
    .slice(0, 8);
  const m = url.searchParams.get("m");
  const medium: Medium = m === "buecher" || m === "comics" ? m : "alle";
  if (!words.length) return NextResponse.json({ results: [] });
  const results = await search(words, medium);
  return NextResponse.json(
    { results },
    { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } },
  );
}
