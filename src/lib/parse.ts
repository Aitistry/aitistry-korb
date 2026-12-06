const UNITS = [
  "x", "×", "stk", "stück", "st", "g", "gr", "kg", "ml", "l", "liter", "pck", "pkg", "packung", "packungen",
  "pack", "flasche", "flaschen", "fl", "dose", "dosen", "kiste", "kisten", "bund", "becher", "glas", "gläser",
  "netz", "tüte", "tüten", "beutel", "rolle", "rollen", "tafel", "tafeln", "kasten", "sack", "schale",
];

const NUM = String.raw`(\d+(?:[.,]\d+)?|ein|eine|einen|zwei|drei|vier|fünf|sechs)`;
const UNIT = `(${UNITS.map((u) => u.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`;

const WORD_NUMBERS: Record<string, string> = {
  ein: "1", eine: "1", einen: "1", zwei: "2", drei: "3", vier: "4", fünf: "5", sechs: "6",
};

// "2x Milch", "2 x Milch", "500g Hack", "1 Packung Klopapier", "3 Bananen"
const LEADING = new RegExp(`^${NUM}\\s*(?:${UNIT}\\.?)?\\s+(.+)$`, "i");
// "Milch 2x", "Milch x2", "Hack 500g", "Klopapier 1 Packung", "Milch (2)"
const TRAILING = new RegExp(`^(.+?)\\s+\\(?(?:x\\s*)?${NUM}\\s*(?:${UNIT}\\.?)?\\)?$`, "i");

function formatQty(num: string, unit?: string) {
  const n = WORD_NUMBERS[num.toLowerCase()] ?? num.replace(".", ",");
  if (!unit || unit === "×" || unit.toLowerCase() === "x") return `${n}x`;
  const u = unit.toLowerCase();
  const compact = ["g", "gr", "kg", "ml", "l"].includes(u);
  const pretty = u === "gr" ? "g" : compact ? u : unit.charAt(0).toUpperCase() + unit.slice(1).toLowerCase();
  return `${n} ${pretty}`;
}

/** Zerlegt eine Schnelleingabe in Name und Menge. */
export function parseQuickInput(raw: string): { name: string; quantity: string | null } {
  const text = raw.trim().replace(/\s+/g, " ");
  if (!text) return { name: "", quantity: null };

  const lead = text.match(LEADING);
  if (lead) {
    const [, num, unit, rest] = lead;
    return { name: capitalize(rest), quantity: formatQty(num, unit) };
  }
  const trail = text.match(TRAILING);
  if (trail) {
    const [, rest, num, unit] = trail;
    return { name: capitalize(rest), quantity: formatQty(num, unit) };
  }
  return { name: capitalize(text), quantity: null };
}

function capitalize(s: string) {
  const t = s.trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
