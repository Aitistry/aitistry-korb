import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let client: SupabaseClient | null = null;

export function isSupabaseConfigured() {
  return Boolean(url && anonKey);
}

/** Browser-Client (Session liegt im localStorage). Nur in Effekten/Handlern aufrufen. */
export function getSupabase(): SupabaseClient {
  if (!url || !anonKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY fehlen (.env.local).");
  }
  if (!client) {
    client = createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" },
      realtime: { params: { eventsPerSecond: 10 } },
    });
  }
  return client;
}

/** Lesbare deutsche Fehlermeldung aus Supabase-/Postgres-Fehlern. */
export function errorMessage(err: unknown): string {
  if (!err) return "Unbekannter Fehler";
  const msg = typeof err === "object" && err && "message" in err ? String((err as { message: unknown }).message) : String(err);
  if (/Invalid login credentials/i.test(msg)) return "E-Mail oder Passwort ist falsch.";
  if (/Email not confirmed/i.test(msg)) return "Bitte bestätige zuerst deine E-Mail-Adresse.";
  if (/User already registered/i.test(msg)) return "Für diese E-Mail gibt es schon ein Konto.";
  if (/Password should be at least/i.test(msg)) return "Das Passwort muss mindestens 6 Zeichen haben.";
  if (/Failed to fetch|NetworkError/i.test(msg)) return "Keine Verbindung – bitte Internet prüfen.";
  return msg;
}
