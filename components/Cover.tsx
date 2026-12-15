"use client";
import { useState } from "react";

const PAL = ["#c8673a", "#a4552f", "#8a6a3b", "#b4743e", "#7d5a46", "#9c4f3a", "#b98a4a", "#6f5a3e"];
const tint = (s: string) => PAL[[...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % PAL.length];

/** Weitere Cover-Quellen über die ISBN: Buchhandels-Cover der DNB (MVB) und Open Library. */
function candidates(src?: string | null, isbn?: string | null): string[] {
  const list = [src];
  if (isbn) {
    list.push(`https://portal.dnb.de/opac/mvb/cover?isbn=${isbn}`);
    list.push(`https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`);
  }
  return [...new Set(list.filter((x): x is string => !!x))];
}

export function Cover({ title, src, isbn, small }: { title: string; src?: string | null; isbn?: string | null; small?: boolean }) {
  const urls = candidates(src, isbn);
  const [i, setI] = useState(0);
  if (i < urls.length)
    return (
      <img
        className={small ? "cover mini" : "cover"}
        src={urls[i]}
        alt={`Cover von ${title}`}
        loading="lazy"
        onError={() => setI((n) => n + 1)}
        // Manche Dienste liefern statt eines Fehlers ein winziges Platzhalterbild.
        onLoad={(e) => e.currentTarget.naturalWidth < 20 && setI((n) => n + 1)}
      />
    );
  return (
    <div className={small ? "cover mini fake" : "cover fake"} style={{ background: tint(title) }}>
      {!small && <span>{title}</span>}
    </div>
  );
}

export function Stars({ value, onChange }: { value: number; onChange?: (n: number) => void }) {
  if (!onChange) return <span className="starline" aria-label={`${value} von 5 Sternen`}>{"★".repeat(value)}{"☆".repeat(5 - value)}</span>;
  return (
    <span className="stars" role="radiogroup" aria-label="Bewertung">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} Sterne`} className={n <= value ? "on" : ""} onClick={() => onChange(n)}>
          ★
        </button>
      ))}
    </span>
  );
}
