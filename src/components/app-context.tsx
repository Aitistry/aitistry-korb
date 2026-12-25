"use client";

import type { RealtimePostgresChangesPayload, Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { guessCategory, normalizeKey } from "@/lib/categories";
import { playChime, showLocalNotification, vibrate } from "@/lib/feedback";
import { getPushSubscription, sendPushEvent } from "@/lib/push";
import {
  applyOutbox,
  clearOfflineData,
  isNetworkError,
  isRetryableError,
  loadOutbox,
  loadSnapshot,
  saveOutbox,
  saveSnapshot,
  storedSession,
  type NewOutboxOp,
  type OutboxOp,
} from "@/lib/offline";
import { errorMessage, getSupabase, readAuthErrorFromUrl } from "@/lib/supabase";
import {
  isStatusActive,
  type CatalogEntry,
  type Household,
  type Item,
  type OfferSource,
  type PriceEntry,
  type Profile,
  type Scope,
  type ShopperState,
  type ShopperStatus,
  type Urgency,
} from "@/lib/types";

export interface Toast {
  id: number;
  text: string;
  tone: "info" | "success" | "warning" | "error";
}

export interface NewItemInput {
  scope: Scope;
  name: string;
  quantity: string | null;
  category: string;
  urgency: Urgency;
  /** Optional: aus einem Angebot übernommen */
  offer?: OfferSource | null;
  /** Optional: Notiz, z. B. „nur Bio“ */
  note?: string | null;
}

type ItemPatch = Partial<Pick<Item, "name" | "quantity" | "category" | "urgency" | "deferred" | "offer_store" | "offer_price" | "offer_unit" | "offer_until" | "note">>;

interface AppContextValue {
  ready: boolean;
  session: Session | null;
  userId: string | null;
  profile: Profile | null;
  household: Household | null;
  members: Profile[];
  items: Item[];
  statuses: ShopperStatus[];
  catalog: CatalogEntry[];
  prices: PriceEntry[];
  toasts: Toast[];
  /** Nutzer kommt über einen "Passwort zurücksetzen"-Link → neues Passwort abfragen */
  recovery: boolean;
  /** Fehler aus einem E-Mail-Link (z. B. abgelaufen) */
  authNotice: string | null;
  /** Mein aktiver Status (falls ich gerade einkaufe) */
  myStatus: ShopperStatus | null;
  /** Aktive Status der anderen Mitglieder */
  otherStatuses: ShopperStatus[];
  /** Jemand (auch ich) steht an der Kasse → neue geteilte Artikel werden vorgemerkt */
  checkoutLock: ShopperStatus | null;
  pushActive: boolean;
  setPushActive: (v: boolean) => void;
  memberName: (id: string | null) => string;
  member: (id: string | null) => Profile | undefined;
  toast: (text: string, tone?: Toast["tone"]) => void;
  dismissToast: (id: number) => void;
  refreshAll: () => Promise<void>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<boolean>;
  changePassword: (password: string) => Promise<boolean>;
  finishRecovery: () => void;
  updateProfile: (patch: Partial<Pick<Profile, "display_name" | "color">>) => Promise<void>;
  createHousehold: (name: string) => Promise<void>;
  joinHousehold: (code: string) => Promise<void>;
  leaveHousehold: () => Promise<void>;
  renameHousehold: (name: string) => Promise<void>;
  addItem: (input: NewItemInput) => Promise<Item | null>;
  updateItem: (id: string, patch: ItemPatch) => Promise<void>;
  toggleItem: (id: string) => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  setShopperStatus: (state: ShopperState | null, store?: string | null) => Promise<void>;
  completeTrip: (scope: Scope, store: string | null, total: number | null) => Promise<boolean>;
  categoryFor: (name: string) => string;
  addPrice: (p: Omit<PriceEntry, "id" | "household_id" | "name_key" | "recorded_by" | "recorded_at">) => Promise<boolean>;
  deletePrice: (id: string) => Promise<void>;
  /** Verbindung zum Server vorhanden */
  online: boolean;
  /** Offline gemachte Änderungen, die noch hochgeladen werden */
  pendingCount: number;
  /** Zeitpunkt des letzten erfolgreichen Abgleichs (für "Stand von …") */
  lastSync: string | null;
}

const SHARED_OFFLINE = "Keine Verbindung – die Haushaltsliste braucht Internet. Dein privater Wagen funktioniert auch offline.";

const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp außerhalb von <AppProvider>");
  return ctx;
}

function upsertById<T extends { id: string }>(list: T[], row: T) {
  const i = list.findIndex((x) => x.id === row.id);
  if (i === -1) return [...list, row];
  const next = list.slice();
  next[i] = row;
  return next;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [household, setHousehold] = useState<Household | null>(null);
  const [members, setMembers] = useState<Profile[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [statuses, setStatuses] = useState<ShopperStatus[]>([]);
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [prices, setPrices] = useState<PriceEntry[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [pushActive, setPushActive] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  // Vor dem Start des Supabase-Clients lesen, der den Link-Teil der Adresse auswertet
  const [recovery, setRecovery] = useState(() => typeof window !== "undefined" && /type=recovery/.test(window.location.hash));
  const [authNotice] = useState(() => readAuthErrorFromUrl());
  const [online, setOnlineState] = useState(true);
  const [outbox, setOutbox] = useState<OutboxOp[]>([]);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const onlineRef = useRef(true);
  const outboxRef = useRef<OutboxOp[]>([]);

  const userId = session?.user.id ?? null;
  const householdId = profile?.household_id ?? null;

  // ---------- Toasts ----------
  const toastSeq = useRef(0);
  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (text: string, tone: Toast["tone"] = "info") => {
      const id = ++toastSeq.current;
      setToasts((t) => [...t.slice(-2), { id, text, tone }]);
      setTimeout(() => dismissToast(id), tone === "warning" || tone === "error" ? 6000 : 3500);
    },
    [dismissToast],
  );
  const fail = useCallback((err: unknown) => toast(errorMessage(err), "error"), [toast]);

  // ---------- Offline ----------
  /** Gerade keine Verbindung (gemeldet vom Gerät oder durch einen fehlgeschlagenen Aufruf) */
  const isOffline = () => !onlineRef.current || (typeof navigator !== "undefined" && navigator.onLine === false);
  const setOnline = useCallback((v: boolean) => {
    onlineRef.current = v;
    setOnlineState(v);
  }, []);

  useEffect(() => {
    setOnline(navigator.onLine);
    const off = () => setOnline(false);
    window.addEventListener("offline", off);
    return () => window.removeEventListener("offline", off);
  }, [setOnline]);

  const writeOutbox = useCallback(
    (uid: string, ops: OutboxOp[]) => {
      outboxRef.current = ops;
      setOutbox(ops);
      saveOutbox(uid, ops);
    },
    [],
  );

  // Status-Ablauf neu berechnen
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  // ---------- Auth ----------
  useEffect(() => {
    const sb = getSupabase();
    // Ohne Internet kann ein abgelaufenes Token nicht erneuert werden. Die Anmeldung bleibt aber gespeichert –
    // dann mit ihr offline weiterarbeiten; sobald wieder Internet da ist, erneuert Supabase das Token selbst.
    const offlineSession = () => storedSession() as unknown as Session | null;
    // Schnellstart: gespeicherte Anmeldung sofort verwenden, statt auf die Token-Erneuerung zu warten
    // (die kann ohne Internet bis zu 30 Sekunden dauern). Ist sie ungültig, meldet Supabase gleich SIGNED_OUT.
    const early = offlineSession();
    if (early) setSession((cur) => cur ?? early);
    sb.auth.getSession().then(({ data, error }) => {
      const fallback = !data.session && error && isNetworkError(error) ? offlineSession() : null;
      setSession(data.session ?? fallback);
      if (!data.session && !fallback) setReady(true);
    });
    const { data: sub } = sb.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      if (!s && event !== "SIGNED_OUT" && storedSession()) return; // offline: gespeicherte Anmeldung behalten
      setSession(s);
      if (!s) {
        setProfile(null);
        setHousehold(null);
        setMembers([]);
        setItems([]);
        setStatuses([]);
        setCatalog([]);
        setPrices([]);
        setReady(true);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    getPushSubscription()
      .then((s) => setPushActive(Boolean(s)))
      .catch(() => setPushActive(false));
  }, []);

  // ---------- Laden ----------
  const loadProfile = useCallback(async () => {
    if (!userId) return null;
    const { data, error } = await getSupabase().from("profiles").select("*").eq("id", userId).maybeSingle();
    if (error) throw error;
    setProfile(data as Profile | null);
    return data as Profile | null;
  }, [userId]);

  const loadHouseholdData = useCallback(async (hid: string | null) => {
    const sb = getSupabase();
    const [itemsRes, catalogRes, householdRes, membersRes, statusRes, pricesRes] = await Promise.all([
      sb.from("items").select("*").order("created_at"),
      sb.from("item_catalog").select("*").order("use_count", { ascending: false }).limit(500),
      hid ? sb.from("households").select("*").eq("id", hid).maybeSingle() : Promise.resolve({ data: null, error: null }),
      hid ? sb.from("profiles").select("*").eq("household_id", hid) : Promise.resolve({ data: [], error: null }),
      hid ? sb.from("shopper_status").select("*").eq("household_id", hid) : Promise.resolve({ data: [], error: null }),
      hid
        ? sb.from("prices").select("*").eq("household_id", hid).order("recorded_at", { ascending: false }).limit(1000)
        : Promise.resolve({ data: [], error: null }),
    ]);
    const firstError = [itemsRes, catalogRes, householdRes, membersRes, statusRes, pricesRes].find((r) => r.error)?.error;
    if (firstError) throw firstError;
    setItems(applyOutbox((itemsRes.data ?? []) as Item[], outboxRef.current, live.current.userId ?? ""));
    setCatalog((catalogRes.data ?? []) as CatalogEntry[]);
    setHousehold((householdRes.data ?? null) as Household | null);
    setMembers((membersRes.data ?? []) as Profile[]);
    setStatuses((statusRes.data ?? []) as ShopperStatus[]);
    setPrices((pricesRes.data ?? []) as PriceEntry[]);
    setLastSync(new Date().toISOString());
  }, []);

  /** Führt eine Änderung am Server aus (sofort oder beim Nachholen aus der Warteschlange). */
  const execOp = useCallback(async (op: NewOutboxOp | OutboxOp) => {
    const sb = getSupabase();
    if (op.kind === "insert") {
      const { error } = await sb.from("items").insert(op.row);
      // Schon angekommen (Verbindung brach erst bei der Antwort ab) → zählt als erledigt
      return error && error.code !== "23505" ? error : null;
    }
    if (op.kind === "update") return (await sb.from("items").update(op.patch).eq("id", op.itemId)).error;
    if (op.kind === "delete") return (await sb.from("items").delete().eq("id", op.itemId)).error;
    return (await sb.rpc("complete_trip", { p_scope: "private", p_store: op.store, p_total: op.total })).error;
  }, []);

  const flushing = useRef(false);
  /** Änderungen, die gerade direkt hochgeladen werden (liegen schon sicher in der Warteschlange). */
  const inflight = useRef(new Set<string>());
  const [, setInflightTick] = useState(0);
  /** Lädt offline gemachte Änderungen der Reihe nach hoch. true = alles erledigt. */
  const flushOutbox = useCallback(async () => {
    if (!userId || flushing.current) return outboxRef.current.length === 0;
    if (!outboxRef.current.length) return true;
    if (!navigator.onLine) return false;
    flushing.current = true;
    try {
      // Erst die Anmeldung erneuern, sonst würde ein abgelaufenes Token jede Änderung ablehnen
      const { data } = await getSupabase().auth.getSession();
      if (!data.session) return false;
      let done = 0;
      while (outboxRef.current.length) {
        const op = outboxRef.current[0];
        if (inflight.current.has(op.id)) return false; // wird gerade direkt hochgeladen
        const error = await execOp(op);
        if (error && isRetryableError(error)) {
          if (isNetworkError(error)) setOnline(false);
          return false;
        }
        if (error) toast(`Eine Offline-Änderung konnte nicht übernommen werden: ${errorMessage(error)}`, "error");
        writeOutbox(userId, outboxRef.current.filter((x) => x.id !== op.id));
        done++;
      }
      setOnline(true);
      if (done) toast(`Offline-Änderungen übernommen ✓ (${done})`, "success");
      return true;
    } finally {
      flushing.current = false;
    }
  }, [userId, execOp, setOnline, toast, writeOutbox]);

  const refreshAll = useCallback(async () => {
    if (!userId) return;
    if (!navigator.onLine) {
      setOnline(false);
      setReady(true);
      return;
    }
    try {
      await flushOutbox();
      const p = await loadProfile();
      await loadHouseholdData(p?.household_id ?? null);
      setOnline(true);
    } catch (err) {
      // Ohne Internet still bleiben – die App zeigt dann den gespeicherten Stand und einen Offline-Hinweis
      if (isNetworkError(err)) setOnline(false);
      else fail(err);
    } finally {
      setReady(true);
    }
  }, [userId, flushOutbox, loadProfile, loadHouseholdData, fail, setOnline]);

  // Gespeicherten Stand sofort anzeigen (schneller Start, auch ohne Internet)
  useEffect(() => {
    if (!userId) return;
    const ops = loadOutbox(userId);
    outboxRef.current = ops;
    setOutbox(ops);
    const snap = loadSnapshot(userId);
    if (snap) {
      setProfile((p) => p ?? snap.profile);
      setHousehold((h) => h ?? snap.household);
      setMembers((m) => (m.length ? m : snap.members));
      setItems((list) => (list.length ? list : applyOutbox(snap.items, ops, userId)));
      setCatalog((c) => (c.length ? c : snap.catalog));
      setPrices((pr) => (pr.length ? pr : snap.prices));
      setLastSync(snap.savedAt);
      setReady(true);
    }
  }, [userId]);

  // Stand laufend sichern (nach einem erfolgreichen Abgleich und bei jeder lokalen Änderung)
  useEffect(() => {
    if (!userId || !lastSync || !profile) return;
    const t = setTimeout(() => saveSnapshot(userId, { savedAt: lastSync, profile, household, members, items, catalog, prices }), 400);
    return () => clearTimeout(t);
  }, [userId, lastSync, profile, household, members, items, catalog, prices]);

  // Solange etwas wartet: regelmäßig versuchen (das "online"-Ereignis kommt nicht auf jedem Gerät zuverlässig)
  useEffect(() => {
    if (!userId || !outbox.length) return;
    const t = setInterval(() => {
      if (navigator.onLine) void refreshAll();
    }, 20_000);
    return () => clearInterval(t);
  }, [userId, outbox.length, refreshAll]);

  /** Für Aktionen, die Internet brauchen: ohne Verbindung sofort Bescheid geben statt lange zu warten. */
  const needsOnline = useCallback(
    (text = SHARED_OFFLINE) => {
      if (!isOffline()) return false;
      toast(text, "error");
      return true;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [toast],
  );

  /**
   * Private Änderung: erst sicher auf dem Gerät speichern, dann hochladen.
   * So geht nichts verloren – auch nicht, wenn das Netz hängt und die App geschlossen wird.
   * "done" = auf dem Server, "queued" = wartet auf Internet, sonst ein echter Fehler.
   */
  const sendPrivate = useCallback(
    async (op: NewOutboxOp): Promise<"done" | "queued" | { error: unknown }> => {
      if (!userId) return "queued";
      const full = { ...op, id: crypto.randomUUID() } as OutboxOp;
      const direct = !isOffline() && !flushing.current && outboxRef.current.length === 0;
      if (direct) inflight.current.add(full.id);
      writeOutbox(userId, [...outboxRef.current, full]);
      if (!direct) {
        // Ältere Änderungen warten noch: der Reihe nach hochladen
        if (!isOffline()) void flushOutbox();
        return "queued";
      }
      let error: unknown = null;
      try {
        error = await execOp(full);
      } catch (err) {
        error = err;
      } finally {
        inflight.current.delete(full.id);
        setInflightTick((n) => n + 1);
      }
      if (error && isRetryableError(error)) {
        if (isNetworkError(error)) setOnline(false);
        return "queued";
      }
      writeOutbox(userId, outboxRef.current.filter((x) => x.id !== full.id));
      return error ? { error } : "done";
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId, writeOutbox, execOp, flushOutbox, setOnline],
  );


  useEffect(() => {
    if (userId) void refreshAll();
  }, [userId, refreshAll]);

  // Beim Zurückkehren in die App / nach Offline-Phase alles neu laden (Realtime kann Events verpassen)
  useEffect(() => {
    if (!userId) return;
    const onVisible = () => document.visibilityState === "visible" && void refreshAll();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", refreshAll);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", refreshAll);
    };
  }, [userId, refreshAll]);

  // ---------- Abgeleitete Werte ----------
  const activeStatuses = useMemo(() => statuses.filter((s) => isStatusActive(s, now)), [statuses, now]);
  const myStatus = useMemo(() => activeStatuses.find((s) => s.user_id === userId) ?? null, [activeStatuses, userId]);
  const otherStatuses = useMemo(() => activeStatuses.filter((s) => s.user_id !== userId), [activeStatuses, userId]);
  const checkoutLock = useMemo(() => activeStatuses.find((s) => s.state === "at_checkout") ?? null, [activeStatuses]);

  const membersById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const member = useCallback((id: string | null) => (id ? membersById.get(id) : undefined), [membersById]);
  const memberName = useCallback(
    (id: string | null) => {
      if (!id) return "Unbekannt";
      if (id === userId) return "Du";
      return membersById.get(id)?.display_name ?? "Mitglied";
    },
    [membersById, userId],
  );

  // Refs für Realtime-Callbacks (ohne Neuabonnieren)
  const live = useRef({ userId, myStatus, pushActive, membersById, items, statuses });
  useEffect(() => {
    live.current = { userId, myStatus, pushActive, membersById, items, statuses };
  });

  // ---------- Realtime ----------
  useEffect(() => {
    if (!userId) return;
    const sb = getSupabase();
    const nameOf = (id: string) => live.current.membersById.get(id)?.display_name ?? "Jemand";

    // Neues Mitglied, dessen Profil wir noch nicht kennen → Mitgliederliste nachladen (gebündelt)
    let memberTimer: ReturnType<typeof setTimeout> | null = null;
    const ensureMember = (id: string, hid: string | null) => {
      if (!hid || live.current.membersById.has(id) || memberTimer) return;
      memberTimer = setTimeout(async () => {
        memberTimer = null;
        const { data } = await sb.from("profiles").select("*").eq("household_id", hid);
        if (data) setMembers(data as Profile[]);
      }, 300);
    };

    const onItem = (payload: RealtimePostgresChangesPayload<Item>) => {
      if (payload.eventType === "DELETE") {
        const id = (payload.old as Partial<Item>).id;
        if (id) setItems((list) => list.filter((x) => x.id !== id));
        return;
      }
      const row = payload.new as Item;
      ensureMember(row.owner_id, row.household_id);
      const { myStatus: st, userId: me, pushActive: hasPush, items: known } = live.current;
      const isNew = !known.some((x) => x.id === row.id);
      // Signal für den Einkäufer im Laden: neuer Artikel von jemand anderem
      if (isNew && payload.eventType === "INSERT" && row.scope === "shared" && row.owner_id !== me && !row.deferred && st?.state === "in_store") {
        playChime();
        vibrate([200, 80, 200]);
        if (document.hidden && !hasPush) {
          void showLocalNotification("Neu auf der Liste", `${nameOf(row.owner_id)}: ${row.quantity ? row.quantity + " " : ""}${row.name}`, "new-item");
        }
      }
      setItems((list) => upsertById(list, row));
    };

    const onStatus = (payload: RealtimePostgresChangesPayload<ShopperStatus>) => {
      if (payload.eventType === "DELETE") {
        const uid = (payload.old as Partial<ShopperStatus>).user_id;
        if (uid) setStatuses((list) => list.filter((s) => s.user_id !== uid));
        return;
      }
      const row = payload.new as ShopperStatus;
      ensureMember(row.user_id, row.household_id);
      const { userId: me, pushActive: hasPush, statuses: known } = live.current;
      const prev = known.find((s) => s.user_id === row.user_id);
      if (row.user_id !== me && prev?.state !== row.state) {
        const who = nameOf(row.user_id);
        const where = row.store ? ` bei ${row.store}` : "";
        const [title, body] =
          row.state === "in_store"
            ? [`🛒 ${who} ist jetzt${where} im Laden`, "Jetzt noch schnell etwas eintragen!"]
            : [`🔒 ${who} steht an der Kasse`, "Neue Artikel werden für den nächsten Einkauf vorgemerkt."];
        vibrate(row.state === "in_store" ? [150, 80, 150, 80, 150] : 300);
        if (document.hidden && !hasPush) void showLocalNotification(title, body, "shopper-status");
      }
      setStatuses((list) => [...list.filter((s) => s.user_id !== row.user_id), row]);
    };

    const onPrice = (payload: RealtimePostgresChangesPayload<PriceEntry>) => {
      if (payload.eventType === "DELETE") {
        const id = (payload.old as Partial<PriceEntry>).id;
        if (id) setPrices((list) => list.filter((x) => x.id !== id));
      } else {
        const row = payload.new as PriceEntry;
        setPrices((list) => [row, ...list.filter((x) => x.id !== row.id)]);
      }
    };

    let firstSubscribe = true;
    const channel = sb
      .channel(`korb-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "items" }, onItem)
      .on("postgres_changes", { event: "*", schema: "public", table: "shopper_status" }, onStatus)
      .on("postgres_changes", { event: "*", schema: "public", table: "prices" }, onPrice)
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => void refreshAll())
      .subscribe((status) => {
        // Nach einem Reconnect verpasste Änderungen nachladen
        if (status === "SUBSCRIBED") {
          if (!firstSubscribe) void refreshAll();
          firstSubscribe = false;
        }
      });

    return () => {
      if (memberTimer) clearTimeout(memberTimer);
      void sb.removeChannel(channel);
    };
  }, [userId, householdId, refreshAll]);

  // ---------- Aktionen: Konto & Haushalt ----------
  const signOut = useCallback(async () => {
    if (outboxRef.current.length && !confirm("Es gibt noch Offline-Änderungen, die nicht hochgeladen sind. Beim Abmelden gehen sie verloren. Trotzdem abmelden?")) return;
    setRecovery(false);
    if (userId) clearOfflineData(userId);
    outboxRef.current = [];
    setOutbox([]);
    await getSupabase().auth.signOut();
  }, [userId]);

  const requestPasswordReset = useCallback(
    async (email: string) => {
      const { error } = await getSupabase().auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
      if (error) {
        fail(error);
        return false;
      }
      return true;
    },
    [fail],
  );

  const changePassword = useCallback(
    async (password: string) => {
      const { error } = await getSupabase().auth.updateUser({ password });
      if (error) {
        fail(error);
        return false;
      }
      toast("Passwort geändert ✓", "success");
      return true;
    },
    [fail, toast],
  );

  const finishRecovery = useCallback(() => {
    setRecovery(false);
    // Link-Reste (#access_token…) aus der Adresse entfernen
    if (window.location.href.includes("#")) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }, []);

  const updateProfile = useCallback<AppContextValue["updateProfile"]>(
    async (patch) => {
      if (!userId) return;
      const { data, error } = await getSupabase().from("profiles").update(patch).eq("id", userId).select().single();
      if (error) return fail(error);
      setProfile(data as Profile);
      setMembers((m) => upsertById(m, data as Profile));
    },
    [userId, fail],
  );

  const createHousehold = useCallback(
    async (name: string) => {
      const { error } = await getSupabase().rpc("create_household", { p_name: name });
      if (error) return fail(error);
      await refreshAll();
    },
    [fail, refreshAll],
  );

  const joinHousehold = useCallback(
    async (code: string) => {
      const { data, error } = await getSupabase().rpc("join_household", { p_code: code });
      if (error) return fail(error);
      // Seit dem Sicherheits-Update 0005 meldet die Datenbank einen falschen Code mit "leer" statt mit einem Fehler
      if (!data || !(data as { id?: string | null }).id) return toast("Diesen Einladungscode gibt es nicht. Bitte prüfe ihn noch einmal.", "error");
      await refreshAll();
      toast("Willkommen im Haushalt! 🎉", "success");
    },
    [fail, refreshAll, toast],
  );

  const leaveHousehold = useCallback(async () => {
    const { error } = await getSupabase().rpc("leave_household");
    if (error) return fail(error);
    await refreshAll();
  }, [fail, refreshAll]);

  const renameHousehold = useCallback(
    async (name: string) => {
      const { error } = await getSupabase().rpc("rename_household", { p_name: name });
      if (error) return fail(error);
      setHousehold((h) => (h ? { ...h, name } : h));
    },
    [fail],
  );

  // ---------- Aktionen: Items ----------
  const catalogByKey = useMemo(() => {
    const m = new Map<string, CatalogEntry>();
    for (const c of catalog) if (!m.has(normalizeKey(c.name))) m.set(normalizeKey(c.name), c);
    return m;
  }, [catalog]);

  const categoryFor = useCallback(
    (name: string) => catalogByKey.get(normalizeKey(name))?.category ?? guessCategory(name),
    [catalogByKey],
  );

  const addItem = useCallback<AppContextValue["addItem"]>(
    async (input) => {
      if (!userId) return null;
      if (input.scope === "shared" && !householdId) {
        toast("Du bist in keinem Haushalt.", "error");
        return null;
      }
      if (input.scope === "shared" && needsOnline()) return null;
      const id = crypto.randomUUID();
      const note = input.note?.trim().slice(0, 300) || null;
      const optimistic: Item = {
        id,
        scope: input.scope,
        household_id: input.scope === "shared" ? householdId : null,
        owner_id: userId,
        name: input.name.trim(),
        quantity: input.quantity?.trim() || null,
        category: input.category,
        urgency: input.urgency,
        checked: false,
        checked_by: null,
        checked_at: null,
        deferred: input.scope === "shared" && Boolean(checkoutLock),
        created_at: new Date().toISOString(),
        ...(input.offer ?? {}),
        ...(note ? { note } : {}),
      };
      setItems((list) => upsertById(list, optimistic));

      // Katalog lokal mitlernen (Server macht das per Trigger)
      const learn = (row: Item) =>
        setCatalog((list) => {
          const key = normalizeKey(row.name);
          const existing = list.find((c) => c.scope === row.scope && normalizeKey(c.name) === key);
          const entry: CatalogEntry = existing
            ? { ...existing, use_count: existing.use_count + 1, category: row.category, last_quantity: row.quantity ?? existing.last_quantity, last_used_at: row.created_at }
            : { id: `local-${row.id}`, scope: row.scope, name: row.name, name_key: key, category: row.category, last_quantity: row.quantity, use_count: 1, last_used_at: row.created_at };
          return [entry, ...list.filter((c) => c !== existing)];
        });

      const insertRow = {
        id,
        scope: optimistic.scope,
        household_id: optimistic.household_id,
        owner_id: userId,
        name: optimistic.name,
        quantity: optimistic.quantity,
        category: optimistic.category,
        urgency: optimistic.urgency,
        // Privat: Zeitpunkt vom Gerät behalten (auch wenn erst später hochgeladen). Geteilt: Server-Zeit (für das NEU-Abzeichen)
        ...(input.scope === "private" ? { created_at: optimistic.created_at } : {}),
        // Nur mitschicken, wenn gesetzt – so klappt alles andere auch ohne Datenbank-Update 0003
        ...(input.offer ?? {}),
        ...(note ? { note } : {}),
      };

      // Privat: erst auf dem Gerät sichern, dann hochladen (klappt auch ohne Internet)
      if (input.scope === "private") {
        const r = await sendPrivate({ kind: "insert", row: insertRow });
        if (typeof r === "object") {
          setItems((list) => list.filter((x) => x.id !== id));
          fail(r.error);
          return null;
        }
        learn(optimistic);
        return optimistic;
      }

      const { data, error } = await getSupabase().from("items").insert(insertRow).select().single();

      if (error) {
        setItems((list) => list.filter((x) => x.id !== id));
        if (isNetworkError(error)) {
          setOnline(false);
          toast(SHARED_OFFLINE, "error");
        } else fail(error);
        return null;
      }
      const row = data as Item;
      setItems((list) => upsertById(list, row));
      learn(row);

      if (row.scope === "shared" && row.deferred) {
        const who = checkoutLock && checkoutLock.user_id !== userId ? memberName(checkoutLock.user_id) : "Jemand";
        toast(
          checkoutLock?.user_id === userId
            ? `„${row.name}“ ist für den nächsten Einkauf vorgemerkt.`
            : `Zu spät – ${who} steht schon an der Kasse. „${row.name}“ ist für den nächsten Einkauf vorgemerkt.`,
          "warning",
        );
      } else if (row.scope === "shared" && otherStatuses.some((s) => s.state === "in_store")) {
        void sendPushEvent({ type: "new_item", itemId: row.id });
      }
      return row;
    },
    [userId, householdId, checkoutLock, otherStatuses, memberName, toast, fail, sendPrivate, setOnline, needsOnline],
  );

  const updateItem = useCallback<AppContextValue["updateItem"]>(
    async (id, patch) => {
      const before = items.find((x) => x.id === id);
      if (!before) return;
      if (before.scope === "shared" && needsOnline()) return;
      setItems((list) => list.map((x) => (x.id === id ? { ...x, ...patch } : x)));
      const learnCategory = () => {
        if (patch.category && patch.category !== before.category) {
          setCatalog((list) =>
            list.map((c) => (c.scope === before.scope && normalizeKey(c.name) === normalizeKey(before.name) ? { ...c, category: patch.category! } : c)),
          );
        }
      };
      const priv = before.scope === "private";
      if (priv) {
        const r = await sendPrivate({ kind: "update", itemId: id, patch });
        if (typeof r === "object") {
          setItems((list) => list.map((x) => (x.id === id ? before : x)));
          return fail(r.error);
        }
        return learnCategory();
      }
      const { data, error } = await getSupabase().from("items").update(patch).eq("id", id).select().single();
      if (error) {
        setItems((list) => list.map((x) => (x.id === id ? before : x)));
        if (isNetworkError(error)) {
          setOnline(false);
          return toast(SHARED_OFFLINE, "error");
        }
        return fail(error);
      }
      setItems((list) => upsertById(list, data as Item));
      learnCategory();
    },
    [items, fail, sendPrivate, setOnline, toast, needsOnline],
  );

  const toggleItem = useCallback(
    async (id: string) => {
      const before = items.find((x) => x.id === id);
      if (!before || !userId) return;
      if (before.scope === "shared" && needsOnline()) return;
      const checked = !before.checked;
      setItems((list) =>
        list.map((x) => (x.id === id ? { ...x, checked, checked_by: checked ? userId : null, checked_at: checked ? new Date().toISOString() : null } : x)),
      );
      if (checked) vibrate(15);
      const priv = before.scope === "private";
      if (priv) {
        const r = await sendPrivate({ kind: "update", itemId: id, patch: { checked } });
        if (typeof r === "object") {
          setItems((list) => list.map((x) => (x.id === id ? before : x)));
          fail(r.error);
        }
        return;
      }
      const { error } = await getSupabase().from("items").update({ checked }).eq("id", id);
      if (error) {
        setItems((list) => list.map((x) => (x.id === id ? before : x)));
        if (isNetworkError(error)) {
          setOnline(false);
          toast(SHARED_OFFLINE, "error");
        } else fail(error);
      }
    },
    [items, userId, fail, sendPrivate, setOnline, toast, needsOnline],
  );

  const deleteItem = useCallback(
    async (id: string) => {
      const before = items.find((x) => x.id === id);
      if (before?.scope === "shared" && needsOnline()) return;
      setItems((list) => list.filter((x) => x.id !== id));
      const priv = before?.scope === "private";
      if (priv) {
        const r = await sendPrivate({ kind: "delete", itemId: id });
        if (typeof r === "object") {
          if (before) setItems((list) => upsertById(list, before));
          fail(r.error);
        }
        return;
      }
      const { error } = await getSupabase().from("items").delete().eq("id", id);
      if (error) {
        if (before) setItems((list) => upsertById(list, before));
        if (isNetworkError(error)) {
          setOnline(false);
          toast(SHARED_OFFLINE, "error");
        } else fail(error);
      }
    },
    [items, fail, sendPrivate, setOnline, toast, needsOnline],
  );

  // ---------- Aktionen: Einkaufsstatus ----------
  const setShopperStatus = useCallback(
    async (state: ShopperState | null, store?: string | null) => {
      if (needsOnline("Keine Verbindung – der Laden-Status braucht Internet, damit die anderen ihn sehen.")) return;
      const { data, error } = await getSupabase().rpc("set_shopper_status", { p_state: state, p_store: store ?? null });
      if (error) return fail(error);
      if (state === null) {
        setStatuses((list) => list.filter((s) => s.user_id !== userId));
        if (householdId) await loadHouseholdData(householdId).catch(fail);
      } else {
        const row = data as ShopperStatus;
        setStatuses((list) => [...list.filter((s) => s.user_id !== row.user_id), row]);
        void sendPushEvent({ type: state });
        if (state === "in_store") {
          // Vorgemerkte Artikel wurden ggf. freigegeben
          if (householdId) void loadHouseholdData(householdId).catch(fail);
        }
      }
    },
    [userId, householdId, loadHouseholdData, fail, needsOnline],
  );

  const completeTrip = useCallback(
    async (scope: Scope, store: string | null, total: number | null) => {
      if (scope === "private") {
        const r = await sendPrivate({ kind: "complete_trip", store, total });
        if (typeof r === "object") {
          fail(r.error);
          return false;
        }
        if (r === "queued") {
          setItems((list) => list.filter((x) => !(x.scope === "private" && x.checked)));
          toast("Einkauf abgeschlossen ✓ – wird im Verlauf gespeichert, sobald du wieder online bist.", "success");
          return true;
        }
        await loadHouseholdData(householdId).catch(() => {});
        toast("Einkauf abgeschlossen und im Verlauf gespeichert ✓", "success");
        return true;
      }
      if (needsOnline()) return false;
      const { error } = await getSupabase().rpc("complete_trip", { p_scope: scope, p_store: store, p_total: total });
      if (error) {
        if (isNetworkError(error)) {
          setOnline(false);
          toast(SHARED_OFFLINE, "error");
        } else fail(error);
        return false;
      }
      await loadHouseholdData(householdId);
      toast("Einkauf abgeschlossen und im Verlauf gespeichert ✓", "success");
      return true;
    },
    [householdId, loadHouseholdData, fail, toast, sendPrivate, setOnline, needsOnline],
  );

  // ---------- Aktionen: Preise ----------
  const addPrice = useCallback<AppContextValue["addPrice"]>(
    async (p) => {
      if (!householdId || !userId) return false;
      if (needsOnline("Keine Verbindung – Preise und Angebote brauchen Internet.")) return false;
      const { data, error } = await getSupabase()
        .from("prices")
        .insert({ ...p, household_id: householdId, recorded_by: userId })
        .select()
        .single();
      if (error) {
        fail(error);
        return false;
      }
      setPrices((list) => [data as PriceEntry, ...list.filter((x) => x.id !== (data as PriceEntry).id)]);
      toast(p.is_offer ? "Angebot gespeichert 🔥" : "Preis gespeichert", "success");
      return true;
    },
    [householdId, userId, fail, toast, needsOnline],
  );

  const deletePrice = useCallback(
    async (id: string) => {
      if (needsOnline("Keine Verbindung – Preise und Angebote brauchen Internet.")) return;
      setPrices((list) => list.filter((x) => x.id !== id));
      const { error } = await getSupabase().from("prices").delete().eq("id", id);
      if (error) fail(error);
    },
    [fail, needsOnline],
  );

  const value: AppContextValue = {
    ready,
    session,
    userId,
    profile,
    household,
    members,
    items,
    statuses,
    catalog,
    prices,
    toasts,
    recovery,
    authNotice,
    myStatus,
    otherStatuses,
    checkoutLock,
    pushActive,
    setPushActive,
    memberName,
    member,
    toast,
    dismissToast,
    refreshAll,
    signOut,
    requestPasswordReset,
    changePassword,
    finishRecovery,
    updateProfile,
    createHousehold,
    joinHousehold,
    leaveHousehold,
    renameHousehold,
    addItem,
    updateItem,
    toggleItem,
    deleteItem,
    setShopperStatus,
    completeTrip,
    categoryFor,
    addPrice,
    deletePrice,
    online,
    pendingCount: outbox.filter((op) => !inflight.current.has(op.id)).length,
    lastSync,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
