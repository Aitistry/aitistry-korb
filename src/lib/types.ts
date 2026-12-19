export type Scope = "shared" | "private";
export type Urgency = "normal" | "urgent";
export type ShopperState = "in_store" | "at_checkout";

export interface Household {
  id: string;
  name: string;
  invite_code: string;
  created_by: string | null;
  created_at: string;
}

export interface Profile {
  id: string;
  display_name: string;
  color: string;
  household_id: string | null;
}

export interface Item {
  id: string;
  scope: Scope;
  household_id: string | null;
  owner_id: string;
  name: string;
  quantity: string | null;
  category: string;
  urgency: Urgency;
  checked: boolean;
  checked_by: string | null;
  checked_at: string | null;
  deferred: boolean;
  created_at: string;
  /** Herkunft, wenn der Artikel aus einem Angebot übernommen wurde (Datenbank-Update 0003) */
  offer_store?: string | null;
  offer_price?: number | null;
  offer_unit?: string | null;
  offer_until?: string | null;
  /** Notiz zum Artikel, z. B. „nur Bio“ (Datenbank-Update 0004) */
  note?: string | null;
}

export type OfferSource = Pick<Item, "offer_store" | "offer_price" | "offer_unit" | "offer_until">;

export interface CatalogEntry {
  id: string;
  scope: Scope;
  name: string;
  name_key: string;
  category: string;
  last_quantity: string | null;
  use_count: number;
  last_used_at: string;
}

export interface ShopperStatus {
  user_id: string;
  household_id: string;
  state: ShopperState;
  store: string | null;
  started_at: string;
  updated_at: string;
}

export interface Trip {
  id: string;
  scope: Scope;
  household_id: string | null;
  user_id: string;
  store: string | null;
  total_amount: number | null;
  item_count: number;
  completed_at: string;
  trip_items?: TripItem[];
}

export interface TripItem {
  id: string;
  trip_id: string;
  name: string;
  quantity: string | null;
  category: string;
  added_by: string | null;
}

export interface PriceEntry {
  id: string;
  household_id: string;
  name: string;
  name_key: string;
  store: string;
  price: number;
  unit: string | null;
  is_offer: boolean;
  valid_until: string | null;
  recorded_by: string;
  recorded_at: string;
}

/** Ein Status gilt nach 3 Stunden ohne Aktualisierung als abgelaufen (wie in der Datenbank). */
export const STATUS_TTL_MS = 3 * 60 * 60 * 1000;

export function isStatusActive(s: ShopperStatus, now = Date.now()) {
  return now - new Date(s.updated_at).getTime() < STATUS_TTL_MS;
}
