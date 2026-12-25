/**
 * Weihnachts-/Winter-Theme: Schneeflocken und ein Gruß im Kopfbereich.
 * Läuft vom 1. Dezember 2026 bis einschließlich 1. Februar 2027 (danach von selbst aus).
 */

const START = new Date(2026, 11, 1); // 1.12.2026, 0:00 Uhr Ortszeit
const END = new Date(2027, 1, 2); // 2.2.2027, 0:00 Uhr → der 1. Februar zählt noch dazu

export const SNOW_KEY = "korb.snow";
export const SNOW_EVENT = "korb-snow-change";

export function isWinterSeason(now = new Date()) {
  return now >= START && now < END;
}

/** Schnee ist im Zeitraum an, außer man hat ihn in den Einstellungen ausgeschaltet. */
export function snowEnabled() {
  return typeof localStorage !== "undefined" && localStorage.getItem(SNOW_KEY) !== "off";
}

export function setSnowEnabled(on: boolean) {
  if (on) localStorage.removeItem(SNOW_KEY);
  else localStorage.setItem(SNOW_KEY, "off");
  window.dispatchEvent(new Event(SNOW_EVENT));
}

/** Passender Gruß zum Datum, oder null außerhalb des Zeitraums. */
export function seasonGreeting(now = new Date()): string | null {
  if (!isWinterSeason(now)) return null;
  const m = now.getMonth(); // 11 = Dezember, 0 = Januar
  const d = now.getDate();
  if (m === 11 && d < 24) return "🎄 Schöne Adventszeit";
  if (m === 11 && d <= 26) return "🎄 Frohe Weihnachten";
  if (m === 11 && d <= 30) return "🎄 Schöne Feiertage";
  if (m === 11 && d === 31) return "🎆 Guten Rutsch";
  if (m === 0 && d <= 6) return "🎆 Frohes neues Jahr";
  return "❄️ Schöne Winterzeit";
}
