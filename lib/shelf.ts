import { supabase } from "./supabase";
import type { Medium, Title } from "./search";

export type Status = "merkliste" | "lese" | "gelesen";

export type Profile = {
  id: string;
  display_name: string | null;
  genres: string[];
  medium: Medium;
  favorite_books: string[];
  yearly_goal: number;
  onboarded: boolean;
};

export type ShelfItem = {
  id: string;
  book_id: string;
  title: string;
  authors: string[];
  cover: string | null;
  medium: string;
  keywords: string[];
  link: string | null;
  status: Status;
  rating: number | null;
  note: string | null;
  finished_at: string | null;
  created_at: string;
};

export const STATUS_LABEL: Record<Status, string> = { merkliste: "Merkliste", lese: "Lese gerade", gelesen: "Gelesen" };

/** Heutiges Datum in der lokalen Zeitzone als YYYY-MM-DD. */
export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export async function loadProfile(uid: string): Promise<Profile | null> {
  const { data } = await supabase.from("profiles").select("*").eq("id", uid).maybeSingle();
  return (data as Profile) ?? null;
}

export async function saveProfile(uid: string, p: Partial<Profile>) {
  return supabase.from("profiles").upsert({ id: uid, ...p }).select().single();
}

export async function loadShelf(): Promise<ShelfItem[]> {
  const { data } = await supabase.from("shelf_items").select("*").order("updated_at", { ascending: false });
  return (data as ShelfItem[]) ?? [];
}

/** Legt einen Titel ins Regal oder ändert seinen Zustand. */
export async function putOnShelf(t: Title | ShelfItem, status: Status, extra: Partial<ShelfItem> = {}) {
  const isShelf = "book_id" in t;
  const row = {
    book_id: isShelf ? t.book_id : t.id,
    title: t.title,
    authors: t.authors,
    cover: (isShelf ? t.cover : t.cover) ?? null,
    medium: t.medium,
    keywords: isShelf ? t.keywords : t.matched,
    link: t.link ?? null,
    status,
    finished_at: status === "gelesen" ? (isShelf && t.finished_at) || today() : null,
    ...extra,
  };
  return supabase.from("shelf_items").upsert(row, { onConflict: "user_id,book_id" }).select().single();
}

export async function removeFromShelf(bookId: string) {
  return supabase.from("shelf_items").delete().eq("book_id", bookId);
}

/** Stichworte für "Vorschläge für dich": Lieblingsgenres und was gut bewertet wurde. */
export function suggestionKeywords(profile: Profile | null, shelf: ShelfItem[]): string[] {
  const score = new Map<string, number>();
  const add = (k: string, n: number) => score.set(k, (score.get(k) ?? 0) + n);
  for (const g of profile?.genres ?? []) add(g, 2);
  for (const s of shelf) {
    if (s.status !== "gelesen" || !s.rating) continue;
    for (const k of s.keywords) add(k, s.rating - 3);
  }
  return [...score.entries()].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k);
}
