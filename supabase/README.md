# Datenbank (Supabase)

Projekt `storytime` (Frankfurt). Tabellen:

- `profiles`: Name, Lieblingsgenres, Bücher/Comics, Lieblingsbücher, Jahresziel, ob die Einrichtung fertig ist. Wird bei der Registrierung automatisch angelegt.
- `shelf_items`: das Regal. Zustand `merkliste`, `lese` oder `gelesen`, dazu Sterne (1–5), Notiz und Datum.

Jede Person sieht und ändert nur ihre eigenen Zeilen (Row Level Security). Für die Community werden später öffentliche Leserechte ergänzt.
