import { STORES } from "./stores";

/**
 * Laden automatisch erkennen (freiwillig, standardmäßig aus).
 * Der Standort bleibt auf dem Gerät: Er wird nicht gespeichert und nicht an den Haushalt geschickt.
 * Nur für die Suche nach Geschäften in der Nähe geht eine Anfrage an OpenStreetMap (Overpass).
 */

export const LOCATION_KEY = "korb.locateStore";

export function locationEnabled() {
  return typeof localStorage !== "undefined" && localStorage.getItem(LOCATION_KEY) === "on";
}

export function setLocationEnabled(on: boolean) {
  if (on) localStorage.setItem(LOCATION_KEY, "on");
  else localStorage.removeItem(LOCATION_KEY);
}

export function locationSupported() {
  return typeof navigator !== "undefined" && "geolocation" in navigator;
}

export type LocateError = "denied" | "unavailable" | "inaccurate" | "none" | "network";

export class LocateFailure extends Error {
  reason: LocateError;
  constructor(reason: LocateError) {
    super(reason);
    this.reason = reason;
  }
}

export const LOCATE_MESSAGES: Record<LocateError, string> = {
  denied: "Korb darf deinen Standort nicht verwenden. Erlaube es in den Einstellungen deines Handys oder Browsers.",
  unavailable: "Dein Standort konnte gerade nicht bestimmt werden.",
  inaccurate: "Dein Standort ist gerade zu ungenau, um den Laden zu erkennen.",
  none: "In deiner Nähe wurde kein Laden gefunden.",
  network: "Die Ladensuche ist gerade nicht erreichbar.",
};

/** Aktuellen Standort einmalig abfragen. */
export function getPosition(timeout = 12_000): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!locationSupported()) return reject(new LocateFailure("unavailable"));
    navigator.geolocation.getCurrentPosition(resolve, (err) => reject(new LocateFailure(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable")), {
      enableHighAccuracy: true,
      timeout,
      maximumAge: 60_000,
    });
  });
}

/** Entfernung in Metern (Haversine). */
export function distanceM(lat1: number, lon1: number, lat2: number, lon2: number) {
  const r = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

/** OSM-Name/Marke → Name aus unserer Ladenliste ("ALDI SÜD" → "Aldi", "Netto Marken-Discount" → "Netto"). */
export function matchStore(label: string): string | null {
  const l = ` ${norm(label).replace(/[^a-z0-9]+/g, " ")} `;
  if (/ e (center|neukauf|aktiv)/.test(l) || / marktkauf /.test(l)) return "Edeka";
  for (const s of STORES) {
    if (!s.url) continue;
    if (l.includes(` ${norm(s.name)} `)) return s.name;
  }
  return null;
}

export interface FoundStore {
  /** Anzeigename, z. B. "Globus" oder der Name aus OpenStreetMap */
  name: string;
  distance: number;
  known: boolean;
}

interface OverpassElement {
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

/** Nächstgelegener Laden aus einer Overpass-Antwort. */
export function pickStore(elements: OverpassElement[], lat: number, lon: number, maxDistance: number): FoundStore | null {
  let best: (FoundStore & { score: number }) | null = null;
  for (const el of elements) {
    const p = el.center ?? (el.lat != null && el.lon != null ? { lat: el.lat, lon: el.lon } : null);
    const tags = el.tags ?? {};
    const label = tags.brand || tags.name || (tags.amenity === "marketplace" ? "Wochenmarkt" : "");
    if (!p || !label) continue;
    const distance = distanceM(lat, lon, p.lat, p.lon);
    if (distance > maxDistance) continue;
    const known = tags.amenity === "marketplace" ? "Wochenmarkt" : matchStore(`${tags.brand ?? ""} ${tags.name ?? ""}`);
    // Bekannte Ketten leicht bevorzugen (Parkplatz, ungenaue Ortung)
    const score = distance - (known ? 60 : 0);
    if (!best || score < best.score) best = { name: (known ?? label).slice(0, 40), distance, known: !!known, score };
  }
  return best && { name: best.name, distance: best.distance, known: best.known };
}

const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];

async function queryOverpass(lat: number, lon: number, radius: number): Promise<OverpassElement[]> {
  const shops = "supermarket|convenience|chemist|department_store|general|wholesale|greengrocer|butcher|bakery|beverages|organic|discount";
  const q = `[out:json][timeout:8];(nwr(around:${radius},${lat.toFixed(5)},${lon.toFixed(5)})[shop~"^(${shops})$"];nwr(around:${radius},${lat.toFixed(5)},${lon.toFixed(5)})[amenity=marketplace];);out center tags 60;`;
  for (const url of OVERPASS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9_000);
    try {
      const res = await fetch(url, { method: "POST", body: new URLSearchParams({ data: q }), signal: ctrl.signal });
      if (!res.ok) continue;
      const json = (await res.json()) as { elements?: OverpassElement[] };
      return json.elements ?? [];
    } catch {
      // nächsten Server versuchen
    } finally {
      clearTimeout(timer);
    }
  }
  throw new LocateFailure("network");
}

/** Standort bestimmen und den Laden finden, in dem man gerade ist. */
export async function detectStore(): Promise<FoundStore> {
  const pos = await getPosition();
  const { latitude: lat, longitude: lon, accuracy } = pos.coords;
  if (accuracy > 600) throw new LocateFailure("inaccurate");
  const radius = Math.round(Math.min(400, Math.max(200, accuracy + 120)));
  const elements = await queryOverpass(lat, lon, radius);
  const found = pickStore(elements, lat, lon, radius);
  if (!found) throw new LocateFailure("none");
  return found;
}
