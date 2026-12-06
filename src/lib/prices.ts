import { normalizeKey } from "./categories";
import { todayIso } from "./format";
import type { PriceEntry } from "./types";

export function isPriceValid(p: PriceEntry, today = todayIso()) {
  return !p.is_offer || !p.valid_until || p.valid_until >= today;
}

export function isActiveOffer(p: PriceEntry, today = todayIso()) {
  return p.is_offer && (!p.valid_until || p.valid_until >= today);
}

/** Pro Artikel (normalisierter Name) die Einträge, neueste zuerst. */
export function groupPrices(prices: PriceEntry[]) {
  const map = new Map<string, PriceEntry[]>();
  for (const p of prices) {
    const key = normalizeKey(p.name);
    const list = map.get(key);
    if (list) list.push(p);
    else map.set(key, [p]);
  }
  for (const list of map.values()) list.sort((a, b) => b.recorded_at.localeCompare(a.recorded_at));
  return map;
}

/** Aktuellster gültiger Preis je Laden, günstigster zuerst. Aktive Angebote haben Vorrang vor Normalpreisen. */
export function latestByStore(entries: PriceEntry[], today = todayIso()) {
  const byStore = new Map<string, PriceEntry>();
  for (const p of entries) {
    if (!isPriceValid(p, today)) continue;
    const store = p.store.trim();
    const cur = byStore.get(store);
    if (!cur) byStore.set(store, p);
    else if (isActiveOffer(p, today) && !isActiveOffer(cur, today)) byStore.set(store, p);
  }
  return [...byStore.values()].sort((a, b) => Number(a.price) - Number(b.price));
}

export interface PriceInsight {
  best: PriceEntry | null;
  offer: PriceEntry | null;
  stores: PriceEntry[];
}

export function insightFor(name: string, grouped: Map<string, PriceEntry[]>, today = todayIso()): PriceInsight {
  const entries = grouped.get(normalizeKey(name)) ?? [];
  const stores = latestByStore(entries, today);
  const offers = stores.filter((p) => isActiveOffer(p, today));
  return { best: stores[0] ?? null, offer: offers[0] ?? null, stores };
}
