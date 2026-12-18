import { getSupabase } from "./supabase";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

export function isPushConfigured() {
  return Boolean(VAPID_PUBLIC_KEY);
}

/** Läuft in der Windows-App (Electron)? Dort gibt es keinen Push-Dienst, aber normale Hinweise. */
export function isDesktopApp() {
  return typeof navigator !== "undefined" && /KorbDesktop|Electron/.test(navigator.userAgent);
}

export function pushSupported() {
  return typeof window !== "undefined" && !isDesktopApp() && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function getPushSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Fragt Berechtigung an und speichert das Push-Abo. Gibt false zurück, wenn nur lokale Hinweise möglich sind. */
export async function enableNotifications(): Promise<"push" | "local" | "denied"> {
  if (typeof window === "undefined" || !("Notification" in window)) return "denied";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "denied";
  if (!pushSupported() || !VAPID_PUBLIC_KEY) return "local";

  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) }));
  const json = sub.toJSON();
  const { error } = await getSupabase().rpc("save_push_subscription", {
    p_endpoint: sub.endpoint,
    p_p256dh: json.keys?.p256dh,
    p_auth: json.keys?.auth,
  });
  if (error) throw error;
  return "push";
}

export async function disableNotifications() {
  const sub = await getPushSubscription();
  if (sub) {
    await getSupabase().from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    await sub.unsubscribe();
  }
}

export type PushEvent =
  | { type: "in_store" }
  | { type: "at_checkout" }
  | { type: "new_item"; itemId: string };

/** Bittet den Server, die anderen Haushaltsmitglieder zu benachrichtigen. Fehler werden ignoriert. */
export async function sendPushEvent(event: PushEvent) {
  if (!VAPID_PUBLIC_KEY) return;
  try {
    const { data } = await getSupabase().auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    await fetch("/api/push", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(event),
      keepalive: true,
    });
  } catch {
    /* Push ist ein Extra – die Echtzeit-Synchronisation läuft unabhängig davon */
  }
}
