"use client";
import { useState } from "react";

const PAL = ["#c8673a", "#a4552f", "#8a6a3b", "#b4743e", "#7d5a46", "#9c4f3a", "#b98a4a", "#6f5a3e"];
const tint = (s: string) => PAL[[...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % PAL.length];

export function Cover({ title, src, small }: { title: string; src?: string | null; small?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (src && !broken)
    return <img className={small ? "cover mini" : "cover"} src={src} alt={`Cover von ${title}`} loading="lazy" onError={() => setBroken(true)} />;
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
