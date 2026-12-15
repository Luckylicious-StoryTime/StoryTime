"use client";
import { useState } from "react";
import { GROUPS } from "@/lib/keywords";
import type { Medium } from "@/lib/search";
import type { Profile } from "@/lib/shelf";

const MEDIA: { k: Medium; label: string }[] = [
  { k: "buecher", label: "Bücher" },
  { k: "comics", label: "Comics und Graphic Novels" },
  { k: "alle", label: "Beides" },
];

export function Onboarding({ profile, onDone }: { profile: Profile; onDone: (p: Partial<Profile>) => void }) {
  const [step, setStep] = useState(0);
  const [genres, setGenres] = useState<string[]>(profile.genres);
  const [medium, setMedium] = useState<Medium>(profile.medium);
  const [favs, setFavs] = useState<string[]>([...profile.favorite_books, "", "", ""].slice(0, 3));
  const [goal, setGoal] = useState(profile.yearly_goal || 12);
  const [name, setName] = useState(profile.display_name ?? "");
  const last = 3;

  const finish = () =>
    onDone({ display_name: name.trim() || null, genres, medium, favorite_books: favs.map((f) => f.trim()).filter(Boolean), yearly_goal: Math.max(0, Math.min(1000, Number(goal) || 0)), onboarded: true });

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Einrichtung">
      <div className="panel solo">
        <p className="by">Schritt {step + 1} von {last + 1}</p>
        {step === 0 && (
          <>
            <h2>Schön, dass du da bist</h2>
            <label htmlFor="nm">Wie sollen wir dich nennen?</label>
            <input id="nm" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Dein Name" />
            <label>Was liest du?</label>
            <div className="seg" role="group">
              {MEDIA.map((m) => (
                <button key={m.k} type="button" aria-pressed={medium === m.k} onClick={() => setMedium(m.k)}>{m.label}</button>
              ))}
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <h2>Welche Genres magst du?</h2>
            <p className="by">Wähle so viele du willst. Daraus entstehen deine ersten Vorschläge.</p>
            <div className="chips">
              {GROUPS[0].items.map((k) => (
                <button key={k.de} type="button" className="chip" aria-pressed={genres.includes(k.de)} onClick={() => setGenres(genres.includes(k.de) ? genres.filter((g) => g !== k.de) : [...genres, k.de])}>
                  {k.de}
                </button>
              ))}
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <h2>Drei Lieblingsbücher</h2>
            <p className="by">Titel und gern den Autor. Du kannst das auch überspringen.</p>
            {favs.map((f, i) => (
              <input key={i} className="field" style={{ marginTop: 10 }} value={f} placeholder={`Lieblingsbuch ${i + 1}`} aria-label={`Lieblingsbuch ${i + 1}`}
                onChange={(e) => setFavs(favs.map((x, j) => (j === i ? e.target.value : x)))} />
            ))}
          </>
        )}
        {step === 3 && (
          <>
            <h2>Dein Leseziel für {new Date().getFullYear()}</h2>
            <label htmlFor="gl">Wie viele Bücher möchtest du dieses Jahr lesen?</label>
            <input id="gl" className="field" type="number" inputMode="numeric" min={0} max={1000} value={goal} onChange={(e) => setGoal(Number(e.target.value))} />
            <p className="by">0 heißt: kein Ziel.</p>
          </>
        )}
        <div className="acts">
          {step > 0 && <button className="btn" type="button" onClick={() => setStep(step - 1)}>Zurück</button>}
          {step < last ? (
            <button className="btn main" type="button" onClick={() => setStep(step + 1)}>Weiter</button>
          ) : (
            <button className="btn main" type="button" onClick={finish}>Fertig</button>
          )}
        </div>
      </div>
    </div>
  );
}
