"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { GROUPS } from "@/lib/keywords";
import type { Medium, Title } from "@/lib/search";
import { supabase } from "@/lib/supabase";
import {
  STATUS_LABEL,
  loadProfile,
  loadShelf,
  putOnShelf,
  removeFromShelf,
  saveProfile,
  suggestionKeywords,
  type Profile,
  type ShelfItem,
  type Status,
} from "@/lib/shelf";
import { Cover, Stars } from "@/components/Cover";
import { Detail } from "@/components/Detail";
import { Auth } from "@/components/Auth";
import { Onboarding } from "@/components/Onboarding";

type Tab = "start" | "suche" | "regal";

const MEDIA: { k: Medium; label: string }[] = [
  { k: "buecher", label: "Bücher" },
  { k: "comics", label: "Comics und Graphic Novels" },
  { k: "alle", label: "Beides" },
];

async function fetchTitles(words: string[], m: Medium): Promise<Title[]> {
  const res = await fetch(`/api/search?q=${encodeURIComponent(words.join(","))}&m=${m}`);
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()).results;
}

function ResultGrid({ items, onOpen, shelfIds }: { items: Title[]; onOpen: (t: Title) => void; shelfIds: Map<string, Status> }) {
  return (
    <div className="grid">
      {items.map((t) => (
        <button type="button" className="card" key={t.id} onClick={() => onOpen(t)}>
          <Cover title={t.title} src={t.cover} isbn={t.isbn} />
          <div className="ci">
            <b className="tt">{t.title}</b>
            <span className="by">{t.authors.slice(0, 2).join(", ")}{t.year ? ` · ${t.year}` : ""}</span>
            {t.reason ? <span className="why">{t.reason}</span> : t.matched.length > 0 && <span className="why">Passt zu: {t.matched.join(", ")}</span>}
            <span className="tag">{shelfIds.get(t.id) ? STATUS_LABEL[shelfIds.get(t.id)!] : t.medium}</span>
          </div>
        </button>
      ))}
    </div>
  );
}

function Skeleton({ n = 8 }: { n?: number }) {
  return (
    <div className="grid">
      {Array.from({ length: n }, (_, i) => (
        <div className="card sk" key={i}>
          <div className="cover fake" />
          <div className="ci"><span /><span /></div>
        </div>
      ))}
    </div>
  );
}

export default function Home() {
  const [tab, setTab] = useState<Tab>("start");
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [shelf, setShelf] = useState<ShelfItem[]>([]);
  const [showAuth, setShowAuth] = useState(false);

  // Suche
  const [medium, setMedium] = useState<Medium>("alle");
  const [sel, setSel] = useState<string[]>(["Horror", "Kleinstadt"]);
  const [text, setText] = useState("Horror, Kleinstadt");
  const [more, setMore] = useState(false);
  const [results, setResults] = useState<Title[] | null>(null);
  const [shown, setShown] = useState(24);
  const [lastQuery, setLastQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Vorschläge für dich
  const [forYou, setForYou] = useState<Title[] | null>(null);

  const [open, setOpen] = useState<Title | ShelfItem | null>(null);
  const [regalTab, setRegalTab] = useState<Status>("lese");

  const uid = session?.user.id;

  // Anmeldung beobachten
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // Profil und Regal laden, alte Merkliste aus dem Browser übernehmen
  useEffect(() => {
    if (!uid) {
      setProfile(null);
      setShelf([]);
      return;
    }
    (async () => {
      try {
        const old: Title[] = JSON.parse(localStorage.getItem("storytime-merkliste") ?? "[]");
        for (const t of old) await putOnShelf(t, "merkliste");
        localStorage.removeItem("storytime-merkliste");
      } catch {}
      const [p, s] = await Promise.all([loadProfile(uid), loadShelf()]);
      setProfile(p);
      setShelf(s);
      if (p?.medium) setMedium(p.medium);
    })();
  }, [uid]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);

  const shelfIds = useMemo(() => new Map(shelf.map((s) => [s.book_id, s.status])), [shelf]);
  const itemFor = (b: Title | ShelfItem) => shelf.find((s) => s.book_id === ("book_id" in b ? b.book_id : b.id));

  // Vorschläge für dich: aus Lieblingsgenres und gut bewerteten Büchern
  const keys = useMemo(() => suggestionKeywords(profile, shelf), [profile, shelf]);
  const keyStr = keys.join(",");
  const prefMedium = profile?.medium ?? "alle";
  useEffect(() => {
    if (!keyStr) {
      setForYou(null);
      return;
    }
    let live = true;
    setForYou(null);
    fetchTitles(keyStr.split(","), prefMedium)
      .then((r) => live && setForYou(r))
      .catch(() => live && setForYou([]));
    return () => {
      live = false;
    };
  }, [keyStr, prefMedium]);

  const run = useCallback(
    async (words: string[], m: Medium = medium) => {
      if (!words.length) return;
      setTab("suche");
      setBusy(true);
      setError("");
      setLastQuery(words.join(", "));
      try {
        setShown(24);
        setResults(await fetchTitles(words, m));
      } catch {
        setError("Die Kataloge haben gerade nicht geantwortet. Bitte gleich noch einmal versuchen.");
        setResults([]);
      } finally {
        setBusy(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [medium],
  );

  const toggle = (w: string) => {
    const next = sel.includes(w) ? sel.filter((s) => s !== w) : [...sel, w];
    setSel(next);
    setText(next.join(", "));
  };
  const words = text.split(",").map((w) => w.trim()).filter(Boolean);

  async function setStatus(b: Title | ShelfItem, s: Status, extra: Partial<ShelfItem> = {}) {
    const { data, error } = await putOnShelf(b, s, extra);
    if (error || !data) return;
    const row = data as ShelfItem;
    setShelf((prev) => [row, ...prev.filter((x) => x.book_id !== row.book_id)]);
  }
  async function remove(b: Title | ShelfItem) {
    const id = "book_id" in b ? b.book_id : b.id;
    await removeFromShelf(id);
    setShelf((prev) => prev.filter((x) => x.book_id !== id));
    setOpen(null);
  }

  const year = new Date().getFullYear();
  const readThisYear = shelf.filter((s) => s.status === "gelesen" && s.finished_at?.startsWith(String(year)));
  const reading = shelf.filter((s) => s.status === "lese");
  const forYouClean = (forYou ?? []).filter((t) => !shelfIds.has(t.id)).slice(0, 10);
  const readYears = [...new Set(shelf.filter((x) => x.status === "gelesen").map((x) => (x.finished_at ?? "").slice(0, 4) || "Ohne Datum"))].sort((a, b) => b.localeCompare(a));

  return (
    <>
      <nav>
        <b>
          Story<i>time</i>
        </b>
        <div className="tabs">
          <button type="button" aria-current={tab === "start" ? "page" : undefined} onClick={() => setTab("start")}>Start</button>
          <button type="button" aria-current={tab === "suche" ? "page" : undefined} onClick={() => setTab("suche")}>Suche</button>
          <button type="button" aria-current={tab === "regal" ? "page" : undefined} onClick={() => setTab("regal")}>
            Regal{shelf.length > 0 && <span>{shelf.length}</span>}
          </button>
          {session ? (
            <button type="button" onClick={() => supabase.auth.signOut()}>Abmelden</button>
          ) : (
            <button type="button" onClick={() => setShowAuth(true)}>Anmelden</button>
          )}
        </div>
      </nav>

      {tab === "suche" && (
        <header className="band hero">
          <div className="wrap">
            <h1>Worauf hast du heute Lust?</h1>
            <p>Wähle Stichworte oder tippe eigene ein. Es kommen nur Titel, die zu allen Stichworten passen und die es auf Deutsch gibt.</p>
            <div className="seg" role="group" aria-label="Was suchst du?">
              {MEDIA.map((x) => (
                <button key={x.k} type="button" aria-pressed={medium === x.k} onClick={() => setMedium(x.k)}>{x.label}</button>
              ))}
            </div>
            <form className="search" onSubmit={(e) => { e.preventDefault(); run(words); }}>
              <input id="q" type="search" autoComplete="off" value={text}
                onChange={(e) => { setText(e.target.value); setSel(e.target.value.split(",").map((w) => w.trim()).filter(Boolean)); }}
                placeholder="z. B. Horror, Kleinstadt" aria-label="Stichworte, mit Komma getrennt" />
              {text && (
                <button type="button" className="clear" aria-label="Alle Stichworte löschen" onClick={() => { setText(""); setSel([]); document.getElementById("q")?.focus(); }}>×</button>
              )}
              <button className="go" type="submit" disabled={busy}>{busy ? "Suche läuft …" : "Vorschläge finden"}</button>
            </form>
            <div className="chips">
              {GROUPS.filter((_, i) => i < 2 || more).map((g) => (
                <div className="grp" key={g.name}>
                  <span>{g.name}</span>
                  {g.items.map((k) => (
                    <button key={k.de} type="button" className="chip" aria-pressed={sel.includes(k.de)} onClick={() => toggle(k.de)}>{k.de}</button>
                  ))}
                </div>
              ))}
              <button type="button" className="more" onClick={() => setMore(!more)}>
                {more ? "Weniger Stichworte" : "Mehr Stichworte: Schauplatz, Zeit, Thema, Form"}
              </button>
            </div>
          </div>
        </header>
      )}

      {tab === "start" && (
        <header className="band hero">
          <div className="wrap">
            <h1>{session ? `Hallo${profile?.display_name ? ` ${profile.display_name}` : ""}, schön dass du da bist.` : "Was liest du als Nächstes?"}</h1>
            <p>{session ? "Dein Lesestoff, dein Jahresziel und neue Ideen, die zu dir passen." : "Storytime findet Bücher und Comics nach Stichworten und merkt sich, was dir gefällt. Mit Konto hast du dein Regal auf iPhone und PC."}</p>
            <div className="acts">
              <button className="btn main" type="button" onClick={() => setTab("suche")}>Stöbern</button>
              {!session && <button className="btn" type="button" onClick={() => setShowAuth(true)}>Anmelden oder Konto erstellen</button>}
            </div>
          </div>
        </header>
      )}

      <main className="band">
        <div className="wrap">
          {tab === "start" && (
            <>
              {session && (
                <section className="two">
                  <div>
                    <h2>Lese ich gerade</h2>
                    <div className="list" style={{ marginTop: 12 }}>
                      {reading.length ? reading.map((r) => (
                        <div className="now" key={r.id}>
                          <Cover title={r.title} src={r.cover} isbn={"isbn" in r ? (r as any).isbn : undefined} />
                          <div style={{ flex: 1 }}>
                            <b>{r.title}</b>
                            <div className="by">{r.authors.join(", ")}</div>
                            <div className="acts">
                              <button className="btn main" type="button" onClick={async () => { await setStatus(r, "gelesen"); setOpen(r); }}>Fertig gelesen</button>
                              <button className="btn" type="button" onClick={() => setOpen(r)}>Details</button>
                            </div>
                          </div>
                        </div>
                      )) : <p className="empty">Gerade kein Buch offen. Leg eins aus der Suche oder deiner Merkliste auf „Lese gerade“.</p>}
                    </div>
                  </div>
                  <div className="goal">
                    <h2>Jahresziel {year}</h2>
                    {profile?.yearly_goal ? (
                      <>
                        <div className="track"><div className="fill" style={{ width: `${Math.min(100, (readThisYear.length / profile.yearly_goal) * 100)}%` }} /></div>
                        <p><b>{readThisYear.length}</b> von {profile.yearly_goal} Büchern</p>
                      </>
                    ) : (
                      <p><b>{readThisYear.length}</b> Bücher gelesen</p>
                    )}
                    <button className="more" type="button" onClick={() => profile && setProfile({ ...profile, onboarded: false })}>Ziel und Vorlieben ändern</button>
                  </div>
                </section>
              )}

              <section>
                <div className="bar">
                  <h2>{session ? "Vorschläge für dich" : "So funktioniert es"}</h2>
                  {session && keys.length > 0 && <span className="by">Aus: {keys.join(", ")}</span>}
                </div>
                {!session ? (
                  <p className="empty">Melde dich an und erzähl Storytime, was du gern liest. Dann stehen hier Vorschläge, die mit jeder Bewertung besser werden.</p>
                ) : !keys.length ? (
                  <p className="empty">Wähle Lieblingsgenres oder bewerte ein gelesenes Buch, dann erscheinen hier Vorschläge.</p>
                ) : forYou === null ? (
                  <Skeleton n={6} />
                ) : forYouClean.length ? (
                  <ResultGrid items={forYouClean} onOpen={setOpen} shelfIds={shelfIds} />
                ) : (
                  <p className="empty">Gerade nichts Neues gefunden.</p>
                )}
              </section>

              {session && (
                <section>
                  <h2>Neues aus der Community</h2>
                  <p className="empty" style={{ marginTop: 12 }}>Hier erscheinen bald neue Leselisten und Bewertungen aus deinen Genres.</p>
                </section>
              )}
            </>
          )}

          {tab === "suche" && (
            busy ? <Skeleton /> : results === null ? (
              <p className="empty">Wähle Stichworte und tippe auf „Vorschläge finden“.</p>
            ) : (
              <>
                <div className="bar"><h2>{results.length} Vorschläge für „{lastQuery}“</h2></div>
                <p className="note">{error || `${results.filter((t) => t.fit !== "teilweise").length} passen zu allen Stichworten, darunter folgen Titel, die zu einem Teil passen. Nur Titel mit deutscher Ausgabe.`}</p>
                {results.length ? (
                  <>
                    {results.slice(0, shown).some((t) => t.fit !== "teilweise") && (
                      <ResultGrid items={results.slice(0, shown).filter((t) => t.fit !== "teilweise")} onOpen={setOpen} shelfIds={shelfIds} />
                    )}
                    {results.slice(0, shown).some((t) => t.fit === "teilweise") && (
                      <>
                        <div className="bar"><h2>Passt teilweise</h2></div>
                        <ResultGrid items={results.slice(0, shown).filter((t) => t.fit === "teilweise")} onOpen={setOpen} shelfIds={shelfIds} />
                      </>
                    )}
                    {shown < results.length && (
                      <button className="more" type="button" onClick={() => setShown((n) => n + 24)}>Mehr laden ({results.length - shown} weitere)</button>
                    )}
                  </>
                ) : !error && (
                  <p className="empty">{medium === "comics" ? "Keine Comics gefunden. Comics kommen aus Google Books, dafür fehlt noch der Google-Books-Schlüssel." : "Nichts gefunden. Versuch weniger oder andere Stichworte."}</p>
                )}
              </>
            )
          )}

          {tab === "regal" && (
            !session ? (
              <div className="empty">
                Melde dich an, um dein Regal zu sehen.{" "}
                <button className="more" type="button" onClick={() => setShowAuth(true)}>Anmelden</button>
              </div>
            ) : (
              <>
                <div className="bar">
                  <h2>Mein Regal</h2>
                  <div className="seg" role="group" aria-label="Regal">
                    {(["lese", "merkliste", "gelesen"] as Status[]).map((s) => (
                      <button key={s} type="button" aria-pressed={regalTab === s} onClick={() => setRegalTab(s)}>
                        {STATUS_LABEL[s]} ({shelf.filter((x) => x.status === s).length})
                      </button>
                    ))}
                  </div>
                </div>
                {regalTab !== "gelesen" ? (
                  <ShelfList items={shelf.filter((x) => x.status === regalTab)} onOpen={setOpen} />
                ) : readYears.length ? (
                  readYears.map((y) => {
                    const its = shelf.filter((x) => x.status === "gelesen" && ((x.finished_at ?? "").slice(0, 4) || "Ohne Datum") === y);
                    return (
                      <section key={y}>
                        <h2>{y} · {its.length} {its.length === 1 ? "Buch" : "Bücher"}</h2>
                        <div style={{ marginTop: 12 }}><ShelfList items={its} onOpen={setOpen} /></div>
                      </section>
                    );
                  })
                ) : (
                  <p className="empty">Noch nichts als gelesen markiert.</p>
                )}
              </>
            )
          )}
        </div>
      </main>

      <footer className="band">
        <div className="wrap">Daten von Open Library und Google Books.</div>
      </footer>

      {open && (
        <Detail
          book={open}
          item={itemFor(open)}
          loggedIn={!!session}
          onStatus={(s, extra) => setStatus(open, s, extra)}
          onRemove={() => remove(open)}
          onSuggest={(k) => {
            setOpen(null);
            const w = k.length ? k.slice(0, 3) : keys;
            setSel(w);
            setText(w.join(", "));
            run(w);
          }}
          onLogin={() => { setOpen(null); setShowAuth(true); }}
          onClose={() => setOpen(null)}
        />
      )}
      {showAuth && <Auth onClose={() => setShowAuth(false)} />}
      {session && profile && !profile.onboarded && (
        <Onboarding
          profile={profile}
          onDone={async (p) => {
            const { data } = await saveProfile(profile.id, p);
            setProfile((data as Profile) ?? { ...profile, ...p });
            if (p.medium) setMedium(p.medium);
          }}
        />
      )}
    </>
  );
}

function ShelfList({ items, onOpen }: { items: ShelfItem[]; onOpen: (s: ShelfItem) => void }) {
  if (!items.length) return <p className="empty">Hier ist noch nichts. Such dir etwas aus und leg es ins Regal.</p>;
  return (
    <div className="list">
      {items.map((s) => (
        <button type="button" className="row" key={s.id} onClick={() => onOpen(s)} style={{ textAlign: "left" }}>
          <Cover title={s.title} src={s.cover} isbn={"isbn" in s ? (s as any).isbn : undefined} small />
          <div className="t">
            <b>{s.title}</b>
            <span className="by">{s.authors.join(", ")} · {s.medium}</span>
            {s.rating ? <div><Stars value={s.rating} /></div> : null}
            {s.note && <span className="by">„{s.note}“</span>}
          </div>
        </button>
      ))}
    </div>
  );
}
