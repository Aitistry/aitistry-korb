/**
 * Kleiner Taschenrechner für den Einkauf – ohne eval.
 * Ausdruck als Text mit deutschen Zeichen: "12,50 + 3 × 1,99 − 10 %".
 * Punkt vor Strich. Prozent wie beim Einkaufen: "50 − 20 %" = 40, "200 × 15 %" = 30, "15 %" = 0,15.
 */

export const OPS = ["+", "−", "×", "÷"] as const;
export type Op = (typeof OPS)[number];

const isOp = (c: string): c is Op => (OPS as readonly string[]).includes(c);
const MAX_LEN = 60;

/** Letzte Zahl im Ausdruck (Text nach dem letzten Operator). */
function lastNumber(expr: string) {
  let i = expr.length - 1;
  while (i >= 0 && !isOp(expr[i])) i--;
  return expr.slice(i + 1);
}

/** Taste anwenden und neuen Ausdruck zurückgeben. */
export function press(expr: string, key: string): string {
  if (key === "C") return "";
  if (key === "⌫") return expr.slice(0, -1);
  if (expr.length >= MAX_LEN) return expr;
  const last = expr.at(-1) ?? "";

  if (/^[0-9]$/.test(key)) {
    if (last === "%") return `${expr}×${key}`;
    const num = lastNumber(expr);
    if (num === "0") return expr.slice(0, -1) + key; // keine führende Null
    return expr + key;
  }
  if (key === ",") {
    if (last === "%") return `${expr}×0,`;
    const num = lastNumber(expr);
    if (num.includes(",")) return expr;
    return expr + (num === "" ? "0," : ",");
  }
  if (key === "%") {
    if (!/[0-9,]$/.test(expr)) return expr;
    return expr.replace(/,$/, "") + "%";
  }
  if (isOp(key)) {
    if (expr === "") return key === "−" ? "−" : expr; // Minus am Anfang erlaubt
    if (expr === "−") return expr;
    const base = expr.replace(/,$/, "");
    if (isOp(base.at(-1) ?? "")) return base.slice(0, -1) + key; // Operator austauschen
    return base + key;
  }
  return expr;
}

type Factor = { value: number; percent: boolean };

/** Ergebnis berechnen; null = (noch) kein gültiger Ausdruck, NaN = Fehler (z. B. ÷ 0). */
export function evaluate(expr: string): number | null {
  let s = expr.trim();
  while (s && (isOp(s.at(-1)!) || s.at(-1) === ",")) s = s.slice(0, -1); // halbfertiges Ende ignorieren
  if (!s || s === "−") return null;

  // In Terme (+/−) und Faktoren (×/÷) zerlegen
  const terms: { sign: 1 | -1; factors: Factor[]; ops: Op[] }[] = [];
  let sign: 1 | -1 = 1;
  let i = 0;
  if (s[0] === "−") {
    sign = -1;
    i = 1;
  }
  let current = { sign, factors: [] as Factor[], ops: [] as Op[] };
  while (i < s.length) {
    let j = i;
    while (j < s.length && /[0-9,]/.test(s[j])) j++;
    if (j === i) return null;
    const value = Number(s.slice(i, j).replace(",", "."));
    if (!Number.isFinite(value)) return null;
    let percent = false;
    if (s[j] === "%") {
      percent = true;
      j++;
    }
    current.factors.push({ value, percent });
    if (j >= s.length) break;
    const op = s[j];
    if (!isOp(op)) return null;
    if (op === "+" || op === "−") {
      terms.push(current);
      current = { sign: op === "+" ? 1 : -1, factors: [], ops: [] };
    } else current.ops.push(op);
    i = j + 1;
  }
  terms.push(current);

  let total = 0;
  terms.forEach((t, idx) => {
    let v: number;
    // "50 − 20 %": Prozent vom bisherigen Ergebnis
    if (idx > 0 && t.factors.length === 1 && t.factors[0].percent) v = (total * t.factors[0].value) / 100;
    else {
      v = t.factors[0].percent ? t.factors[0].value / 100 : t.factors[0].value;
      t.ops.forEach((op, k) => {
        const f = t.factors[k + 1];
        const n = f.percent ? f.value / 100 : f.value;
        v = op === "×" ? v * n : n === 0 ? NaN : v / n;
      });
    }
    total += t.sign * v;
  });
  if (!Number.isFinite(total)) return NaN;
  // Rundungsfehler wie 0,1 + 0,2 = 0,30000000000000004 glätten
  return Number(total.toPrecision(12));
}

/** Zahl deutsch anzeigen: 1234,5 → "1.234,5" */
export function formatNumber(n: number): string {
  if (Number.isNaN(n)) return "Fehler";
  return n.toLocaleString("de-DE", { maximumFractionDigits: 10 });
}

/** Ergebnis als neuer Ausdruck (zum Weiterrechnen). */
export function toExpr(n: number): string {
  if (!Number.isFinite(n)) return "";
  const s = String(n).replace(".", ",").replace("-", "−");
  return /e/i.test(s) ? "" : s;
}

/** Ausdruck mit Tausenderpunkten und Abständen hübsch anzeigen. */
export function prettyExpr(expr: string): string {
  return expr
    .replace(/[0-9]+/g, (m, off: number, all: string) => (all[off - 1] === "," ? m : Number(m).toLocaleString("de-DE")))
    .replace(/([+×÷])/g, " $1 ")
    .replace(/(?<!^)−/g, " − ")
    .replace(/%/g, " %");
}
