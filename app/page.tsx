"use client";

import { useEffect, useMemo, useState } from "react";
import { GROUPS } from "@/lib/keywords";
import type { Medium, Title } from "@/lib/search";

const MEDIA: { k: Medium; label: string }[] = [
  { k: "buecher", label: "Bücher" },
  { k: "comics", label: "Comics und Graphic Novels" },
  { k: "alle", label: "Beides" },
];

const PAL = ["#5b1a2b", "#a3261f", "#2f3b2a", "#3d2a5c", "#a85a1c", "#1f4a4a", "#7a5a12", "#24406b"];
const tint = (s: string) => PAL[[...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % PAL.length];

function loadList(): Title[] {
  try {
    return JSON.parse(localStorage.getItem("storytime-merkliste") ?? "[]");
  } catch {
    return [];
  }
}

function Cover({ t, small }: { t: Title; small?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (t.cover && !broken)
    return <img className={small ? "cover mini" : "cover"} src={t.cover} alt={`Cover von ${t.title}`} loading="lazy" onError={() => setBroken(true)} />;
  return (
    <div className={small ? "cover mini fake" : "cover fake"} style={{ background: tint(t.title) }}>
      {!small && <span>{t.title}</span>}
    </div>
  );
}

export default function Home() {
  const [medium, setMedium] = useState<Medium>("alle");
  const [sel, setSel] = useState<string[]>(["Horror", "Kleinstadt"]);
  const [text, setText] = useState("Horror, Kleinstadt");
  const [more, setMore] = useState(false);
  const [results, setResults] = useState<Title[] | null>(null);
  const [lastQuery, setLastQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<Title | null>(null);
  const [list, setList] = useState<Title[]>([]);
  const [view, setView] = useState<"suche" | "merkliste">("suche");

  useEffect(() => setList(loadList()), []);
  useEffect(() => {
    try {
      localStorage.setItem("storytime-merkliste", JSON.stringify(list));
    } catch {}
  }, [list]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);

  const toggle = (w: string) => {
    const next = sel.includes(w) ? sel.filter((s) => s !== w) : [...sel, w];
    setSel(next);
    setText(next.join(", "));
  };

  async function run(words: string[], m = medium) {
    if (!words.length) return;
    setBusy(true);
    setError("");
    setView("suche");
    setLastQuery(words.join(", "));
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(words.join(","))}&m=${m}`);
      if (!res.ok) throw new Error(String(res.status));
      setResults((await res.json()).results);
    } catch {
      setError("Die Kataloge haben gerade nicht geantwortet. Bitte gleich noch einmal versuchen.");
      setResults([]);
    } finally {
      setBusy(false);
      document.getElementById("ergebnisse")?.scrollIntoView({ behavior: "smooth" });
    }
  }

  const words = useMemo(() => text.split(",").map((w) => w.trim()).filter(Boolean), [text]);
  const onList = (t: Title) => list.some((x) => x.id === t.id);
  const flip = (t: Title) => setList(onList(t) ? list.filter((x) => x.id !== t.id) : [...list, t]);

  return (
    <>
      <nav>
        <b>
          Story<i>time</i>
        </b>
        <button type="button" className="navbtn" onClick={() => setView(view === "merkliste" ? "suche" : "merkliste")}>
          {view === "merkliste" ? "Zur Suche" : "Merkliste"} <span>{list.length}</span>
        </button>
      </nav>

      <header className="band hero">
        <div className="wrap">
          <h1>Worauf hast du heute Lust zu lesen?</h1>
          <p>Wähle Stichworte oder tippe eigene ein. Storytime durchsucht Open Library und Google Books nach Titeln, die es auf Deutsch gibt.</p>

          <div className="seg hseg" role="group" aria-label="Was suchst du?">
            {MEDIA.map((x) => (
              <button key={x.k} type="button" aria-pressed={medium === x.k} onClick={() => setMedium(x.k)}>
                {x.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(words);
            }}
          >
            <input id="q" type="search" autoComplete="off" value={text} onChange={(e) => {
              setText(e.target.value);
              setSel(e.target.value.split(",").map((w) => w.trim()).filter(Boolean));
            }} placeholder="z. B. Horror, Kleinstadt" aria-label="Stichworte, mit Komma getrennt" />
            <button className="go" type="submit" disabled={busy}>
              {busy ? "Suche läuft …" : "Vorschläge finden"}
            </button>
          </form>

          <div className="chips">
            {GROUPS.filter((_, i) => i < 2 || more).map((g) => (
              <div className="grp" key={g.name}>
                <span>{g.name}</span>
                {g.items.map((k) => (
                  <button key={k.de} type="button" className="chip" aria-pressed={sel.includes(k.de)} onClick={() => toggle(k.de)}>
                    {k.de}
                  </button>
                ))}
              </div>
            ))}
            <button type="button" className="more" onClick={() => setMore(!more)}>
              {more ? "Weniger Stichworte" : "Mehr Stichworte: Schauplatz, Zeit, Thema, Form"}
            </button>
          </div>
        </div>
      </header>

      <main className="band" id="ergebnisse">
        <div className="wrap">
          {view === "merkliste" ? (
            <>
              <div className="bar">
                <h2>Deine Merkliste</h2>
              </div>
              {list.length ? (
                <div className="list">
                  {list.map((t) => (
                    <div className="row" key={t.id}>
                      <Cover t={t} small />
                      <div className="t">
                        <b>{t.title}</b>
                        <span className="by">{t.authors.join(", ")} · {t.medium}</span>
                      </div>
                      <button className="btn" type="button" onClick={() => setOpen(t)}>Ansehen</button>
                      <button className="btn" type="button" onClick={() => flip(t)}>Entfernen</button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="empty">Noch nichts gemerkt. Öffne einen Vorschlag und tippe auf „Auf die Merkliste“.</p>
              )}
            </>
          ) : busy ? (
            <div className="grid">
              {Array.from({ length: 8 }, (_, i) => (
                <div className="card sk" key={i}>
                  <div className="cover fake" />
                  <div className="ci"><span /><span /></div>
                </div>
              ))}
            </div>
          ) : results === null ? (
            <p className="empty">Wähle Stichworte und tippe auf „Vorschläge finden“.</p>
          ) : (
            <>
              <div className="bar">
                <h2>{results.length} Vorschläge für „{lastQuery}“</h2>
              </div>
              <p className="note">{error || "Sortiert danach, wie viele deiner Stichworte passen. Nur Titel mit deutscher Ausgabe."}</p>
              {results.length ? (
                <div className="grid">
                  {results.map((t) => (
                    <button type="button" className="card" key={t.id} onClick={() => setOpen(t)}>
                      <Cover t={t} />
                      <div className="ci">
                        <b className="tt">{t.title}</b>
                        <span className="by">{t.authors.slice(0, 2).join(", ")}{t.year ? ` · ${t.year}` : ""}</span>
                        {t.matched.length > 0 && <span className="why">Passt zu: {t.matched.join(", ")}</span>}
                        <span className="tag">{t.medium}</span>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                !error && <p className="empty">{medium === "comics" ? "Keine Comics gefunden. Comics kommen aus Google Books, und dafür fehlt noch der kostenlose Google-Books-Schlüssel." : "Nichts gefunden. Versuch weniger oder andere Stichworte."}</p>
              )}
            </>
          )}
        </div>
      </main>

      <footer className="band">
        <div className="wrap">Daten von Open Library und Google Books. Die Merkliste bleibt nur in diesem Browser.</div>
      </footer>

      {open && (
        <div id="detail" role="dialog" aria-modal="true" aria-label={open.title} onClick={(e) => e.target === e.currentTarget && setOpen(null)}>
          <div className="panel">
            <Cover t={open} />
            <div className="pb">
              <button className="x" type="button" aria-label="Schließen" onClick={() => setOpen(null)}>×</button>
              <h2>{open.title}</h2>
              <div className="by">{open.authors.join(", ")}{open.year ? ` · ${open.year}` : ""}</div>
              <div className="meta">
                {[open.medium, open.publisher, open.pages ? `${open.pages} Seiten` : "", open.isbn ? `ISBN ${open.isbn}` : "", ...open.matched]
                  .filter(Boolean)
                  .map((v) => <span key={v}>{v}</span>)}
              </div>
              {open.description ? <p className="desc">{open.description}</p> : <p className="by">Kein Klappentext im Katalog.</p>}
              <p className="by">Quelle: {open.sources.join(" und ")} · <a href={open.link} target="_blank" rel="noopener noreferrer">Im Katalog ansehen</a></p>
              <div className="acts">
                <button className="btn main" type="button" onClick={() => flip(open)}>
                  {onList(open) ? "Von der Merkliste nehmen" : "Auf die Merkliste"}
                </button>
                {open.matched.length > 0 && (
                  <button className="btn" type="button" onClick={() => {
                    setOpen(null);
                    setSel(open.matched);
                    setText(open.matched.join(", "));
                    run(open.matched);
                  }}>Mehr wie dieses</button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
