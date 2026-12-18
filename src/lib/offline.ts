import type { CatalogEntry, Household, Item, PriceEntry, Profile } from "./types";

/**
 * Offline-Unterstützung
 * - Schnappschuss: letzter bekannter Stand aller Listen, damit die App auch ohne Internet startet.
 * - Warteschlange: Änderungen am privaten Wagen ohne Verbindung; werden später der Reihe nach hochgeladen.
 */

export type OutboxOp =
  | { id: string; kind: "insert"; row: Record<string, unknown> }
  | { id: string; kind: "update"; itemId: string; patch: Record<string, unknown> }
  | { id: string; kind: "delete"; itemId: string }
  | { id: string; kind: "complete_trip"; store: string | null; total: number | null };

/** Verteilt über Omit auf jede Variante (ein einfaches Omit würde die Varianten vermischen) */
export type NewOutboxOp = OutboxOp extends infer T ? (T extends OutboxOp ? Omit<T, "id"> : never) : never;

export interface Snapshot {
  savedAt: string;
  profile: Profile | null;
  household: Household | null;
  members: Profile[];
  items: Item[];
  catalog: CatalogEntry[];
  prices: PriceEntry[];
}

const snapKey = (uid: string) => `korb.cache.${uid}`;
const outboxKey = (uid: string) => `korb.outbox.${uid}`;

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Speicher voll o. ä. – dann eben ohne Offline-Kopie
  }
}

export const loadSnapshot = (uid: string) => read<Snapshot>(snapKey(uid));
export const saveSnapshot = (uid: string, snap: Snapshot) => write(snapKey(uid), snap);
export const loadOutbox = (uid: string) => read<OutboxOp[]>(outboxKey(uid)) ?? [];
export const saveOutbox = (uid: string, ops: OutboxOp[]) =>
  ops.length ? write(outboxKey(uid), ops) : localStorage.removeItem(outboxKey(uid));

export function clearOfflineData(uid: string) {
  try {
    localStorage.removeItem(snapKey(uid));
    localStorage.removeItem(outboxKey(uid));
  } catch {}
}

/** Fehler, bei denen es sich lohnt, später erneut zu senden (kein Internet, Server kurz weg, Anmeldung abgelaufen). */
export function isNetworkError(err: unknown) {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const msg = typeof err === "object" && err && "message" in err ? String((err as { message: unknown }).message) : String(err ?? "");
  return /Failed to fetch|NetworkError|Load failed|Network request failed|fetch failed|ERR_INTERNET|ERR_NETWORK|timeout/i.test(msg);
}

export function isRetryableError(err: unknown) {
  if (isNetworkError(err)) return true;
  const e = err as { message?: string; code?: string; status?: number } | null;
  return /JWT expired|PGRST301|PGRST303/i.test(`${e?.message ?? ""} ${e?.code ?? ""}`) || e?.status === 401 || (e?.status ?? 0) >= 500;
}

/** Wendet noch nicht hochgeladene Änderungen auf eine (frisch geladene) Liste an. */
export function applyOutbox(items: Item[], ops: OutboxOp[], userId: string): Item[] {
  let list = items;
  for (const op of ops) {
    if (op.kind === "insert") {
      const row = op.row as unknown as Item;
      if (!list.some((x) => x.id === row.id)) list = [...list, row];
    } else if (op.kind === "update") {
      list = list.map((x) => (x.id === op.itemId ? { ...x, ...(op.patch as Partial<Item>) } : x));
    } else if (op.kind === "delete") {
      list = list.filter((x) => x.id !== op.itemId);
    } else if (op.kind === "complete_trip") {
      list = list.filter((x) => !(x.scope === "private" && x.owner_id === userId && x.checked));
    }
  }
  return list;
}

/** Die zuletzt gespeicherte Anmeldung (für den Start ohne Internet, wenn das Token nicht erneuert werden kann). */
export function storedSession(): { user: { id: string; email?: string } } | null {
  try {
    const key = Object.keys(localStorage).find((k) => /^sb-.+-auth-token$/.test(k));
    if (!key) return null;
    const s = JSON.parse(localStorage.getItem(key) ?? "null");
    return s?.user?.id ? s : null;
  } catch {
    return null;
  }
}
