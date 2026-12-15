"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase";

export function Auth({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
      if (error) setMsg(error.message.includes("Invalid") ? "E-Mail oder Passwort stimmt nicht." : error.message.includes("confirm") ? "Bitte bestätige zuerst deine E-Mail-Adresse über den Link in deinem Postfach." : error.message);
      else onClose();
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password: pw, options: { emailRedirectTo: window.location.origin } });
      if (error) setMsg(error.message.includes("Password") ? "Das Passwort muss mindestens 6 Zeichen haben." : error.message);
      else if (data.session) onClose();
      else setMsg("Fast geschafft: Wir haben dir eine E-Mail geschickt. Bestätige den Link darin und melde dich dann hier an.");
    }
    setBusy(false);
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Anmelden" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="panel solo">
        <button className="x" type="button" aria-label="Schließen" onClick={onClose}>×</button>
        <h2>{mode === "login" ? "Willkommen zurück" : "Konto erstellen"}</h2>
        <p className="by">Mit Konto sind Regal, Merkliste und Jahresziel auf iPhone und PC gleich.</p>
        <form onSubmit={submit}>
          <label htmlFor="em">E-Mail</label>
          <input id="em" className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <label htmlFor="pw">Passwort</label>
          <input id="pw" className="field" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} />
          {msg && <p className={msg.startsWith("Fast") ? "ok" : "err"} role="status">{msg}</p>}
          <div className="acts">
            <button className="btn main" type="submit" disabled={busy}>{mode === "login" ? "Anmelden" : "Registrieren"}</button>
            <button className="btn" type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setMsg(""); }}>
              {mode === "login" ? "Neu hier? Konto erstellen" : "Ich habe schon ein Konto"}
            </button>
          </div>
        </form>
        <p className="by">„Mit Apple anmelden“ kommt mit der Apple-App.</p>
      </div>
    </div>
  );
}
