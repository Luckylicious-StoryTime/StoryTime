import { createClient } from "@supabase/supabase-js";

// Die URL und der "publishable" Schlüssel sind öffentlich (sie landen ohnehin im Browser).
// Geschützt sind die Daten über Row Level Security in der Datenbank.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://qbzohgxgsnmfcfflslnh.supabase.co";
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_Aj0AxhkMmud4GyTVZb7XNA_zKg6pwuT";

export const supabase = createClient(url, key);
