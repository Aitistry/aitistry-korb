"use client";

import type { RealtimePostgresChangesPayload, Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { guessCategory, normalizeKey } from "@/lib/categories";
import { playChime, showLocalNotification, vibrate } from "@/lib/feedback";
import { getPushSubscription, sendPushEvent } from "@/lib/push";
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
}

type ItemPatch = Partial<Pick<Item, "name" | "quantity" | "category" | "urgency" | "deferred" | "offer_store" | "offer_price" | "offer_unit" | "offer_until">>;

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
}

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

  // Status-Ablauf neu berechnen
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  // ---------- Auth ----------
  useEffect(() => {
    const sb = getSupabase();
    sb.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (!data.session) setReady(true);
    });
    const { data: sub } = sb.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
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
    setItems((itemsRes.data ?? []) as Item[]);
    setCatalog((catalogRes.data ?? []) as CatalogEntry[]);
    setHousehold((householdRes.data ?? null) as Household | null);
    setMembers((membersRes.data ?? []) as Profile[]);
    setStatuses((statusRes.data ?? []) as ShopperStatus[]);
    setPrices((pricesRes.data ?? []) as PriceEntry[]);
  }, []);

  const refreshAll = useCallback(async () => {
    if (!userId) return;
    try {
      const p = await loadProfile();
      await loadHouseholdData(p?.household_id ?? null);
    } catch (err) {
      fail(err);
    } finally {
      setReady(true);
    }
  }, [userId, loadProfile, loadHouseholdData, fail]);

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
    setRecovery(false);
    await getSupabase().auth.signOut();
  }, []);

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
      const { error } = await getSupabase().rpc("join_household", { p_code: code });
      if (error) return fail(error);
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
      const id = crypto.randomUUID();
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
      };
      setItems((list) => upsertById(list, optimistic));

      const { data, error } = await getSupabase()
        .from("items")
        .insert({
          id,
          scope: optimistic.scope,
          household_id: optimistic.household_id,
          owner_id: userId,
          name: optimistic.name,
          quantity: optimistic.quantity,
          category: optimistic.category,
          urgency: optimistic.urgency,
          // Nur mitschicken, wenn gesetzt – so klappt alles andere auch ohne Datenbank-Update 0003
          ...(input.offer ?? {}),
        })
        .select()
        .single();

      if (error) {
        setItems((list) => list.filter((x) => x.id !== id));
        fail(error);
        return null;
      }
      const row = data as Item;
      setItems((list) => upsertById(list, row));

      // Katalog lokal mitlernen (Server macht das per Trigger)
      setCatalog((list) => {
        const key = normalizeKey(row.name);
        const existing = list.find((c) => c.scope === row.scope && normalizeKey(c.name) === key);
        const entry: CatalogEntry = existing
          ? { ...existing, use_count: existing.use_count + 1, category: row.category, last_quantity: row.quantity ?? existing.last_quantity, last_used_at: row.created_at }
          : { id: `local-${row.id}`, scope: row.scope, name: row.name, name_key: key, category: row.category, last_quantity: row.quantity, use_count: 1, last_used_at: row.created_at };
        return [entry, ...list.filter((c) => c !== existing)];
      });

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
    [userId, householdId, checkoutLock, otherStatuses, memberName, toast, fail],
  );

  const updateItem = useCallback<AppContextValue["updateItem"]>(
    async (id, patch) => {
      const before = items.find((x) => x.id === id);
      if (!before) return;
      setItems((list) => list.map((x) => (x.id === id ? { ...x, ...patch } : x)));
      const { data, error } = await getSupabase().from("items").update(patch).eq("id", id).select().single();
      if (error) {
        setItems((list) => list.map((x) => (x.id === id ? before : x)));
        return fail(error);
      }
      setItems((list) => upsertById(list, data as Item));
      if (patch.category && patch.category !== before.category) {
        setCatalog((list) =>
          list.map((c) => (c.scope === before.scope && normalizeKey(c.name) === normalizeKey(before.name) ? { ...c, category: patch.category! } : c)),
        );
      }
    },
    [items, fail],
  );

  const toggleItem = useCallback(
    async (id: string) => {
      const before = items.find((x) => x.id === id);
      if (!before || !userId) return;
      const checked = !before.checked;
      setItems((list) =>
        list.map((x) => (x.id === id ? { ...x, checked, checked_by: checked ? userId : null, checked_at: checked ? new Date().toISOString() : null } : x)),
      );
      if (checked) vibrate(15);
      const { error } = await getSupabase().from("items").update({ checked }).eq("id", id);
      if (error) {
        setItems((list) => list.map((x) => (x.id === id ? before : x)));
        fail(error);
      }
    },
    [items, userId, fail],
  );

  const deleteItem = useCallback(
    async (id: string) => {
      const before = items.find((x) => x.id === id);
      setItems((list) => list.filter((x) => x.id !== id));
      const { error } = await getSupabase().from("items").delete().eq("id", id);
      if (error) {
        if (before) setItems((list) => upsertById(list, before));
        fail(error);
      }
    },
    [items, fail],
  );

  // ---------- Aktionen: Einkaufsstatus ----------
  const setShopperStatus = useCallback(
    async (state: ShopperState | null, store?: string | null) => {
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
    [userId, householdId, loadHouseholdData, fail],
  );

  const completeTrip = useCallback(
    async (scope: Scope, store: string | null, total: number | null) => {
      const { error } = await getSupabase().rpc("complete_trip", { p_scope: scope, p_store: store, p_total: total });
      if (error) {
        fail(error);
        return false;
      }
      await loadHouseholdData(householdId);
      toast("Einkauf abgeschlossen und im Verlauf gespeichert ✓", "success");
      return true;
    },
    [householdId, loadHouseholdData, fail, toast],
  );

  // ---------- Aktionen: Preise ----------
  const addPrice = useCallback<AppContextValue["addPrice"]>(
    async (p) => {
      if (!householdId || !userId) return false;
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
    [householdId, userId, fail, toast],
  );

  const deletePrice = useCallback(
    async (id: string) => {
      setPrices((list) => list.filter((x) => x.id !== id));
      const { error } = await getSupabase().from("prices").delete().eq("id", id);
      if (error) fail(error);
    },
    [fail],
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
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
