import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let client: SupabaseClient | null = null;

/** Nach so vielen Sekunden ohne Antwort gilt eine Anfrage als „kein Internet“ (z. B. WLAN ohne Verbindung). */
const REQUEST_TIMEOUT_MS = 10_000;

/** fetch mit Zeitgrenze – sonst wartet die App bei hängendem Netz ewig und kann nichts offline speichern. */
const timedFetch: typeof fetch = (input, init) => {
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, REQUEST_TIMEOUT_MS);
  const outer = init?.signal;
  if (outer) {
    if (outer.aborted) ctrl.abort();
    else outer.addEventListener("abort", () => ctrl.abort(), { once: true });
  }
  return fetch(input, { ...init, signal: ctrl.signal })
    .catch((err) => {
      if (timedOut) throw new TypeError("Failed to fetch (timeout)");
      throw err;
    })
    .finally(() => clearTimeout(timer));
};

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
      // "implicit": Links aus E-Mails (Bestätigung, Passwort zurücksetzen) funktionieren so auch,
      // wenn sie in einem anderen Browser oder auf einem anderen Gerät geöffnet werden.
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit" },
      realtime: { params: { eventsPerSecond: 10 } },
      global: { fetch: timedFetch },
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
  if (/rate limit|only request this after|security purposes/i.test(msg))
    return "Zu viele Versuche – bitte warte ein paar Minuten und versuche es dann erneut.";
  if (/should be different from the old password/i.test(msg)) return "Das neue Passwort muss sich vom alten unterscheiden.";
  if (/Auth session missing|session_not_found/i.test(msg)) return "Der Link ist abgelaufen. Bitte fordere einen neuen an.";
  if (/otp_expired|expired|invalid/i.test(msg) && /link|token|otp/i.test(msg)) return "Der Link ist abgelaufen oder ungültig. Bitte fordere einen neuen an.";
  if (/'note' column|column "?note"?|items\.note|items_note_check/i.test(msg))
    return "Für Notizen fehlt noch das Datenbank-Update (0004_item_note.sql) – bitte einmal im Supabase SQL-Editor ausführen.";
  if (/offer_(store|price|unit|until)/i.test(msg))
    return "Für Angebote im Einkaufswagen fehlt noch das Datenbank-Update (0003_offer_source.sql) – bitte einmal im Supabase SQL-Editor ausführen.";
  return msg;
}

/** Liest Fehler aus einem zurückgekehrten E-Mail-Link (z. B. "#error_code=otp_expired"). */
export function readAuthErrorFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.hash.replace(/^#/, "") || window.location.search);
  const code = params.get("error_code") ?? params.get("error");
  if (!code) return null;
  if (code === "otp_expired") return "Der Link ist abgelaufen oder wurde schon benutzt. Bitte fordere einen neuen an.";
  return params.get("error_description")?.replace(/\+/g, " ") ?? "Der Link hat leider nicht funktioniert.";
}
