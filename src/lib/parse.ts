/** Einheiten: Kurzform-ID, Anzeige (Einzahl/Mehrzahl) und alle Schreibweisen, die erkannt werden. */
export interface UnitDef {
  id: string;
  one: string;
  many: string;
  /** Kompakt ohne Leerzeichen-Pluralisierung (g, kg, ml, l …) */
  compact?: boolean;
  aliases: string[];
}

export const UNIT_DEFS: UnitDef[] = [
  { id: "g", one: "g", many: "g", compact: true, aliases: ["g", "gr", "gramm"] },
  { id: "kg", one: "kg", many: "kg", compact: true, aliases: ["kg", "kilo", "kilogramm"] },
  { id: "ml", one: "ml", many: "ml", compact: true, aliases: ["ml", "milliliter"] },
  { id: "cl", one: "cl", many: "cl", compact: true, aliases: ["cl"] },
  { id: "l", one: "l", many: "l", compact: true, aliases: ["l", "ltr", "liter"] },
  { id: "stueck", one: "Stück", many: "Stück", aliases: ["stk", "st", "stück", "stücke", "stueck"] },
  { id: "packung", one: "Packung", many: "Packungen", aliases: ["packung", "packungen", "pck", "pkg", "pack", "pkt", "päckchen", "packerl"] },
  { id: "paket", one: "Paket", many: "Pakete", aliases: ["paket", "pakete"] },
  { id: "flasche", one: "Flasche", many: "Flaschen", aliases: ["flasche", "flaschen", "fl"] },
  { id: "dose", one: "Dose", many: "Dosen", aliases: ["dose", "dosen"] },
  { id: "glas", one: "Glas", many: "Gläser", aliases: ["glas", "gläser", "glaeser"] },
  { id: "becher", one: "Becher", many: "Becher", aliases: ["becher"] },
  { id: "tube", one: "Tube", many: "Tuben", aliases: ["tube", "tuben"] },
  { id: "beutel", one: "Beutel", many: "Beutel", aliases: ["beutel", "tüte", "tüten", "tuete", "tueten"] },
  { id: "netz", one: "Netz", many: "Netze", aliases: ["netz", "netze"] },
  { id: "bund", one: "Bund", many: "Bund", aliases: ["bund", "bünde"] },
  { id: "schale", one: "Schale", many: "Schalen", aliases: ["schale", "schalen"] },
  { id: "kiste", one: "Kiste", many: "Kisten", aliases: ["kiste", "kisten", "kasten", "kästen"] },
  { id: "sixpack", one: "Sixpack", many: "Sixpacks", aliases: ["sixpack", "sixpacks", "six-pack", "träger"] },
  { id: "rolle", one: "Rolle", many: "Rollen", aliases: ["rolle", "rollen"] },
  { id: "tafel", one: "Tafel", many: "Tafeln", aliases: ["tafel", "tafeln"] },
  { id: "riegel", one: "Riegel", many: "Riegel", aliases: ["riegel"] },
  { id: "scheibe", one: "Scheibe", many: "Scheiben", aliases: ["scheibe", "scheiben"] },
  { id: "laib", one: "Laib", many: "Laibe", aliases: ["laib", "laibe"] },
  { id: "kopf", one: "Kopf", many: "Köpfe", aliases: ["kopf", "köpfe"] },
  { id: "knolle", one: "Knolle", many: "Knollen", aliases: ["knolle", "knollen"] },
  { id: "zehe", one: "Zehe", many: "Zehen", aliases: ["zehe", "zehen"] },
  { id: "stange", one: "Stange", many: "Stangen", aliases: ["stange", "stangen"] },
  { id: "wuerfel", one: "Würfel", many: "Würfel", aliases: ["würfel", "wuerfel"] },
  { id: "schachtel", one: "Schachtel", many: "Schachteln", aliases: ["schachtel", "schachteln", "karton", "kartons", "box", "boxen"] },
  { id: "sack", one: "Sack", many: "Säcke", aliases: ["sack", "säcke"] },
  { id: "eimer", one: "Eimer", many: "Eimer", aliases: ["eimer"] },
  { id: "kanister", one: "Kanister", many: "Kanister", aliases: ["kanister"] },
  { id: "portion", one: "Portion", many: "Portionen", aliases: ["portion", "portionen"] },
  { id: "paar", one: "Paar", many: "Paar", aliases: ["paar"] },
  { id: "dutzend", one: "Dutzend", many: "Dutzend", aliases: ["dutzend"] },
];

/** Einheiten, die in der Mengen-Auswahl als Knöpfe erscheinen (Reihenfolge = Häufigkeit). */
export const PICKER_UNITS = [
  "g", "kg", "ml", "l", "packung", "flasche", "dose", "glas", "becher", "stueck", "beutel", "netz", "bund",
  "schale", "kiste", "sixpack", "rolle", "tafel", "tube", "scheibe", "kopf", "zehe", "wuerfel", "schachtel",
];

const UNIT_BY_ALIAS = new Map<string, UnitDef>();
for (const u of UNIT_DEFS) for (const a of u.aliases) UNIT_BY_ALIAS.set(a, u);
const UNIT_BY_ID = new Map(UNIT_DEFS.map((u) => [u.id, u]));

export function getUnit(id: string | null | undefined) {
  return id ? UNIT_BY_ID.get(id) : undefined;
}

const WORD_NUMBERS: Record<string, string> = {
  ein: "1", eine: "1", einen: "1", eins: "1", zwei: "2", drei: "3", vier: "4", fünf: "5", fuenf: "5",
  sechs: "6", sieben: "7", acht: "8", neun: "9", zehn: "10", elf: "11", zwölf: "12", zwoelf: "12",
  halbe: "0,5", halbes: "0,5", halben: "0,5", "½": "0,5", "¼": "0,25",
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Längere Schreibweisen zuerst, damit "kg" nicht als "k" + "g" endet
const ALL_ALIASES = [...UNIT_BY_ALIAS.keys(), "x", "×"].sort((a, b) => b.length - a.length);
const NUM = String.raw`(\d+(?:[.,]\d+)?|\d+\s*\/\s*\d+|½|¼|${Object.keys(WORD_NUMBERS).filter((w) => /^[a-zäöü]+$/.test(w)).sort((a, b) => b.length - a.length).join("|")})`;
const UNIT = `(${ALL_ALIASES.map(escape).join("|")})`;

// "2x Milch", "2 x Milch", "500g Hack", "1 Packung Klopapier", "3 Bananen", "zwei Flaschen Wasser"
const LEADING = new RegExp(`^${NUM}\\s*(?:${UNIT}\\.?)?\\s+(.+)$`, "i");
// "Milch 2x", "Milch x2", "Hack 500g", "Klopapier 1 Packung", "Milch (2)"
const TRAILING = new RegExp(`^(.+?)\\s+\\(?(?:x\\s*)?${NUM}\\s*(?:${UNIT}\\.?)?\\)?$`, "i");

function normalizeAmount(num: string): string {
  const w = WORD_NUMBERS[num.toLowerCase()];
  if (w) return w;
  const frac = num.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac && Number(frac[2]) > 0) return String(Math.round((Number(frac[1]) / Number(frac[2])) * 100) / 100).replace(".", ",");
  return num.replace(".", ",");
}

function amountValue(amount: string) {
  return Number(amount.replace(",", "."));
}

/** Formatiert Menge + Einheit hübsch: "2x", "500 g", "1 Packung", "3 Flaschen". */
export function formatQuantity(amount: string, unitId: string | null): string {
  const a = amount.trim() || "1";
  const u = getUnit(unitId);
  if (!u) return `${a}x`;
  if (u.compact) return `${a} ${u.one}`;
  return `${a} ${amountValue(a) === 1 ? u.one : u.many}`;
}

/** Liest eine gespeicherte Menge ("2 Packungen", "500 g", "3x") zurück in Zahl + Einheit. */
export function parseQuantity(q: string | null | undefined): { amount: string; unit: string | null } | null {
  if (!q) return null;
  const m = q.trim().match(new RegExp(`^${NUM}\\s*(?:${UNIT}\\.?)?$`, "i"));
  if (!m) return null;
  const unit = m[2] ? UNIT_BY_ALIAS.get(m[2].toLowerCase())?.id ?? null : null;
  return { amount: normalizeAmount(m[1]), unit };
}

function toQuantity(num: string, unit?: string) {
  const amount = normalizeAmount(num);
  if (!unit || unit === "×" || unit.toLowerCase() === "x") return `${amount}x`;
  return formatQuantity(amount, UNIT_BY_ALIAS.get(unit.toLowerCase())?.id ?? null);
}

/** Zerlegt eine Schnelleingabe in Name und Menge. */
export function parseQuickInput(raw: string): { name: string; quantity: string | null } {
  const text = raw.trim().replace(/\s+/g, " ");
  if (!text) return { name: "", quantity: null };

  const lead = text.match(LEADING);
  if (lead) {
    const [, num, unit, rest] = lead;
    return { name: capitalize(rest), quantity: toQuantity(num, unit) };
  }
  const trail = text.match(TRAILING);
  if (trail) {
    const [, rest, num, unit] = trail;
    return { name: capitalize(rest), quantity: toQuantity(num, unit) };
  }
  return { name: capitalize(text), quantity: null };
}

/** Schrittweite für +/- je nach Einheit. */
export function stepFor(unitId: string | null) {
  if (unitId === "g" || unitId === "ml") return 50;
  if (unitId === "kg" || unitId === "l") return 0.5;
  return 1;
}

export function stepAmount(amount: string, unitId: string | null, dir: 1 | -1): string {
  const step = stepFor(unitId);
  const cur = amountValue(amount) || 0;
  let next = Math.round((cur + dir * step) * 100) / 100;
  if (next <= 0) next = step;
  return String(next).replace(".", ",");
}

/** Sinnvolle Startmenge, wenn man eine Einheit antippt. */
export function defaultAmountFor(unitId: string | null) {
  if (unitId === "g" || unitId === "ml") return "500";
  return "1";
}

function capitalize(s: string) {
  const t = s.trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
