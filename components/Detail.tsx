"use client";
import { useEffect, useState } from "react";
import { Cover, Stars } from "./Cover";
import type { Title } from "@/lib/search";
import { STATUS_LABEL, type ShelfItem, type Status } from "@/lib/shelf";

type Props = {
  book: Title | ShelfItem;
  item?: ShelfItem;
  loggedIn: boolean;
  onStatus: (s: Status, extra?: Partial<ShelfItem>) => Promise<void>;
  onRemove: () => Promise<void>;
  onSuggest: (keywords: string[]) => void;
  onLogin: () => void;
  onClose: () => void;
};

export function Detail({ book, item, loggedIn, onStatus, onRemove, onSuggest, onLogin, onClose }: Props) {
  const full = "sources" in book ? book : null;
  const keywords = item?.keywords?.length ? item.keywords : full?.matched ?? [];
  const [rating, setRating] = useState(item?.rating ?? 0);
  const [note, setNote] = useState(item?.note ?? "");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setRating(item?.rating ?? 0);
    setNote(item?.note ?? "");
  }, [item?.id, item?.rating, item?.note]);

  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    await f();
    setBusy(false);
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={book.title} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="panel">
        <Cover title={book.title} src={book.cover} isbn={"isbn" in book ? (book as any).isbn : undefined} />
        <div className="pb">
          <button className="x" type="button" aria-label="Schließen" onClick={onClose}>×</button>
          <h2>{book.title}</h2>
          <div className="by">{book.authors.join(", ")}{full?.year ? ` · ${full.year}` : ""}</div>
          <div className="meta">
            {[book.medium, full?.publisher, full?.pages ? `${full.pages} Seiten` : "", full?.isbn ? `ISBN ${full.isbn}` : "", ...keywords]
              .filter(Boolean)
              .map((v) => <span key={v as string}>{v}</span>)}
          </div>
          {full?.reason && <p className="why"><b>Warum es passt:</b> {full.reason}</p>}
          {full?.description ? <p className="desc">{full.description}</p> : full ? <p className="by">Kein Klappentext im Katalog.</p> : null}
          {book.link && <p className="by"><a href={book.link} target="_blank" rel="noopener noreferrer">Im Katalog ansehen</a></p>}

          {loggedIn ? (
            <>
              <div className="seg" role="group" aria-label="In meinem Regal" style={{ marginTop: 8 }}>
                {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
                  <button key={s} type="button" aria-pressed={item?.status === s} disabled={busy} onClick={() => run(() => onStatus(s))}>
                    {STATUS_LABEL[s]}
                  </button>
                ))}
              </div>
              {item?.status === "lese" && (
                <div className="acts"><button className="btn main" type="button" disabled={busy} onClick={() => run(() => onStatus("gelesen"))}>Fertig gelesen</button></div>
              )}
              {item?.status === "gelesen" && (
                <div>
                  <label>Wie fandest du es?</label>
                  <Stars value={rating} onChange={(n) => { setRating(n); setSaved(false); }} />
                  <label htmlFor="nt">Kurze Notiz</label>
                  <textarea id="nt" rows={3} maxLength={500} value={note} onChange={(e) => { setNote(e.target.value); setSaved(false); }} placeholder="Was hat dir gefallen?" />
                  <div className="acts">
                    <button className="btn main" type="button" disabled={busy || !rating} onClick={() => run(async () => { await onStatus("gelesen", { rating, note: note.trim() || null }); setSaved(true); })}>
                      {saved ? "Gespeichert" : "Bewertung speichern"}
                    </button>
                    <button className="btn" type="button" onClick={() => onSuggest(keywords)} >Neue Vorschläge</button>
                  </div>
                </div>
              )}
              {item && (
                <div className="acts"><button className="more" type="button" disabled={busy} onClick={() => run(onRemove)}>Aus dem Regal nehmen</button></div>
              )}
            </>
          ) : (
            <div className="acts">
              <button className="btn main" type="button" onClick={onLogin}>Anmelden, um es ins Regal zu legen</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
