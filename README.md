# Storytime

Lesevorschläge für Bücher, Comics und Graphic Novels nach Stichworten, zum Beispiel „Horror, Kleinstadt“.
Gesucht wird in den offenen Katalogen von **Open Library** und **Google Books**, nur Titel mit deutscher Ausgabe, mit Covern.

## So funktioniert die Suche

1. Man wählt Bücher, Comics oder beides und tippt Stichworte an (rund 70 in sechs Gruppen) oder gibt eigene ein.
2. Open Library wird über englische Schlagworte durchsucht (`lib/keywords.ts` ordnet sie zu), Google Books über den deutschen Text.
3. Doppelte Titel werden zusammengeführt. Sortiert wird danach, wie viele Stichworte passen.
4. Antworten der Kataloge werden einen Tag lang zwischengespeichert.

Eine KI ist bewusst noch nicht eingebaut. Sie kann später als Zusatz dazukommen.

## Konto und Regal

Anmeldung mit E-Mail und Passwort über Supabase (siehe `supabase/README.md`). Nach der ersten Anmeldung fragt ein Einrichtungsassistent nach Name, Bücher/Comics, Lieblingsgenres, drei Lieblingsbüchern und Jahresziel. Das Regal kennt Merkliste, Lese gerade und Gelesen mit Sternen und Notiz. „Vorschläge für dich“ entstehen aus den Lieblingsgenres und gut bewerteten Büchern.

## Lokal starten

```bash
npm install
npm run dev
```

## Online stellen (Vercel)

1. Bei [vercel.com](https://vercel.com) mit GitHub anmelden.
2. „Add New → Project“, dieses Repository auswählen, „Deploy“.
3. Empfohlen: unter „Settings → Environment Variables“ `GOOGLE_BOOKS_API_KEY` eintragen (kostenloser Schlüssel aus der Google Cloud Console, Books API). Ohne Schlüssel ist das Tageslimit von Google Books sehr klein.

Auf dem iPhone die Seite in Safari öffnen und „Zum Home-Bildschirm“ wählen.
