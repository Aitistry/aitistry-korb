import { createClient } from "@supabase/supabase-js";
import { sendNotification } from "web-push";

/**
 * POST /api/push – benachrichtigt andere Haushaltsmitglieder per Web-Push.
 * Der Text wird hier aus der Datenbank gebaut (nicht vom Client übernommen),
 * damit niemand beliebige Nachrichten an andere schicken kann.
 */

type Body = { type: "in_store" } | { type: "at_checkout" } | { type: "new_item"; itemId: string };

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const VAPID_PUBLIC = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const VAPID_PRIVATE = process.env.VAPID_PRIVATE_KEY;
const VAPID_SUBJECT = process.env.VAPID_SUBJECT ?? "mailto:admin@example.com";

export async function POST(request: Request) {
  if (!SUPABASE_URL || !ANON_KEY || !SERVICE_KEY || !VAPID_PUBLIC || !VAPID_PRIVATE) {
    return Response.json({ sent: 0, reason: "push-not-configured" }, { status: 501 });
  }

  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "unauthorized" }, { status: 401 });

  // Absender über seinen JWT prüfen
  const userClient = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
  const { data: userData, error: userError } = await userClient.auth.getUser(token);
  if (userError || !userData.user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const senderId = userData.user.id;

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return Response.json({ error: "bad-request" }, { status: 400 });
  }

  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const { data: sender } = await admin.from("profiles").select("display_name, household_id").eq("id", senderId).single();
  if (!sender?.household_id) return Response.json({ sent: 0 });
  const householdId = sender.household_id as string;
  const who = sender.display_name as string;

  let recipients: string[] = [];
  let payload: { title: string; body: string; tag: string; url: string };

  if (body.type === "in_store" || body.type === "at_checkout") {
    const { data: status } = await admin.from("shopper_status").select("state, store").eq("user_id", senderId).maybeSingle();
    if (!status || status.state !== body.type) return Response.json({ sent: 0 });
    const where = status.store ? ` bei ${status.store}` : "";
    payload =
      body.type === "in_store"
        ? { title: `🛒 ${who} ist jetzt${where} im Laden`, body: "Jetzt noch schnell etwas eintragen!", tag: "shopper-status", url: "/?tab=shared" }
        : { title: `🔒 ${who} steht an der Kasse`, body: "Neue Artikel werden für den nächsten Einkauf vorgemerkt.", tag: "shopper-status", url: "/?tab=shared" };
    const { data: members } = await admin.from("profiles").select("id").eq("household_id", householdId).neq("id", senderId);
    recipients = (members ?? []).map((m) => m.id as string);
  } else if (body.type === "new_item" && typeof body.itemId === "string") {
    const { data: item } = await admin
      .from("items")
      .select("name, quantity, owner_id, household_id, scope, deferred")
      .eq("id", body.itemId)
      .maybeSingle();
    if (!item || item.scope !== "shared" || item.household_id !== householdId || item.owner_id !== senderId || item.deferred) {
      return Response.json({ sent: 0 });
    }
    // Nur an Mitglieder, die gerade im Laden sind
    const since = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
    const { data: shoppers } = await admin
      .from("shopper_status")
      .select("user_id")
      .eq("household_id", householdId)
      .eq("state", "in_store")
      .gt("updated_at", since)
      .neq("user_id", senderId);
    recipients = (shoppers ?? []).map((s) => s.user_id as string);
    payload = { title: "🆕 Neu auf der Liste", body: `${who}: ${item.quantity ? item.quantity + " " : ""}${item.name}`, tag: `item-${body.itemId}`, url: "/?tab=shared" };
  } else {
    return Response.json({ error: "bad-request" }, { status: 400 });
  }

  if (recipients.length === 0) return Response.json({ sent: 0 });

  const { data: subs } = await admin.from("push_subscriptions").select("id, endpoint, p256dh, auth").in("user_id", recipients);
  const vapidDetails = { subject: VAPID_SUBJECT, publicKey: VAPID_PUBLIC, privateKey: VAPID_PRIVATE };

  const results = await Promise.allSettled(
    (subs ?? []).map((s) =>
      sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 600, urgency: "high", vapidDetails }),
    ),
  );

  // Abgelaufene Abos aufräumen
  const expired = (subs ?? []).filter((_, i) => {
    const r = results[i];
    return r.status === "rejected" && [404, 410].includes((r.reason as { statusCode?: number })?.statusCode ?? 0);
  });
  if (expired.length) await admin.from("push_subscriptions").delete().in("id", expired.map((s) => s.id));

  return Response.json({ sent: results.filter((r) => r.status === "fulfilled").length });
}
