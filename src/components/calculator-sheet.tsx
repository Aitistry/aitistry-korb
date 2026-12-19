"use client";

import { Delete } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { evaluate, formatNumber, prettyExpr, press, toExpr } from "@/lib/calc";
import { Sheet } from "./ui";

const HISTORY_KEY = "korb.calc.history";

interface Entry {
  expr: string;
  result: number;
}

const KEYS: { k: string; label?: string; kind: "num" | "op" | "fn" | "eq"; wide?: boolean }[] = [
  { k: "C", kind: "fn" },
  { k: "⌫", kind: "fn" },
  { k: "%", kind: "fn" },
  { k: "÷", kind: "op" },
  { k: "7", kind: "num" },
  { k: "8", kind: "num" },
  { k: "9", kind: "num" },
  { k: "×", kind: "op" },
  { k: "4", kind: "num" },
  { k: "5", kind: "num" },
  { k: "6", kind: "num" },
  { k: "−", kind: "op" },
  { k: "1", kind: "num" },
  { k: "2", kind: "num" },
  { k: "3", kind: "num" },
  { k: "+", kind: "op" },
  { k: "0", kind: "num", wide: true },
  { k: ",", kind: "num" },
  { k: "=", kind: "eq" },
];

const KEY_NAMES: Record<string, string> = { C: "Alles löschen", "⌫": "Letzte Eingabe löschen", "÷": "geteilt", "×": "mal", "−": "minus", "+": "plus", "=": "ist gleich", "%": "Prozent", ",": "Komma" };

/** Tastatur (am PC) → Rechner-Taste */
function mapKey(e: KeyboardEvent): string | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (/^[0-9]$/.test(e.key)) return e.key;
  const map: Record<string, string> = { ",": ",", ".": ",", "+": "+", "-": "−", "*": "×", x: "×", X: "×", "/": "÷", ":": "÷", "%": "%", Enter: "=", "=": "=", Backspace: "⌫", Delete: "C" };
  return map[e.key] ?? null;
}

function loadHistory(): Entry[] {
  try {
    const v = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
    return Array.isArray(v) ? v.slice(0, 6) : [];
  } catch {
    return [];
  }
}

/** Taschenrechner fürs Einkaufen. Bleibt beim Schließen erhalten, damit man weiterrechnen kann. */
export function CalculatorSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [expr, setExpr] = useState("");
  // Nach "=": die Rechnung darüber anzeigen; eine Zahl startet neu, ein Rechenzeichen rechnet weiter
  const [done, setDone] = useState<Entry | null>(null);
  const [history, setHistory] = useState<Entry[]>([]);

  useEffect(() => {
    if (open) setHistory(loadHistory());
  }, [open]);

  const onKey = useCallback(
    (key: string) => {
      if (key === "=") {
        const result = evaluate(expr);
        if (result === null || Number.isNaN(result)) {
          if (Number.isNaN(result)) setDone({ expr, result: NaN });
          return;
        }
        const entry = { expr, result };
        setDone(entry);
        setExpr(toExpr(result));
        if (/[+−×÷%]/.test(expr.replace(/^−/, ""))) {
          setHistory((h) => {
            const next = [entry, ...h.filter((x) => x.expr !== expr)].slice(0, 6);
            localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
            return next;
          });
        }
        return;
      }
      setExpr((e) => {
        const start = done && /^[0-9,]$/.test(key) ? "" : done && Number.isNaN(done.result) ? "" : e;
        return press(start, key);
      });
      setDone(null);
    },
    [expr, done],
  );

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA)$/.test(target.tagName)) return;
      const k = mapKey(e);
      if (!k) return;
      e.preventDefault();
      onKey(k);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onKey]);

  const preview = done ? null : evaluate(expr);
  const showPreview = preview !== null && /[+−×÷%]/.test(expr.replace(/^−/, ""));
  const error = done && Number.isNaN(done.result);

  return (
    <Sheet open={open} onClose={onClose} title="Taschenrechner">
      <div className="space-y-3">
        <div className="rounded-3xl bg-stone-100 px-4 pb-3 pt-2 text-right" aria-live="polite">
          <p className="min-h-[1.5rem] truncate text-sm text-stone-500">
            {done ? `${prettyExpr(done.expr)} =` : showPreview ? `= ${formatNumber(preview)}` : "\u00a0"}
          </p>
          <p className={`truncate font-bold tabular-nums tracking-tight text-stone-900 ${expr.length > 14 ? "text-2xl" : "text-4xl"}`} data-testid="calc-display">
            {error ? "Fehler" : expr ? prettyExpr(expr) : "0"}
          </p>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {KEYS.map(({ k, kind, wide }) => (
            <button
              key={k}
              type="button"
              onClick={() => onKey(k)}
              aria-label={KEY_NAMES[k] ?? k}
              className={`flex h-14 items-center justify-center rounded-2xl text-xl font-semibold transition active:scale-95 ${wide ? "col-span-2" : ""} ${
                kind === "eq"
                  ? "bg-emerald-600 text-white"
                  : kind === "op"
                    ? "bg-emerald-100 text-emerald-800"
                    : kind === "fn"
                      ? "bg-stone-200 text-stone-700"
                      : "bg-stone-100 text-stone-900"
              }`}
            >
              {k === "⌫" ? <Delete size={22} /> : k}
            </button>
          ))}
        </div>

        {history.length > 0 && (
          <div>
            <div className="mb-1.5 flex items-center justify-between px-1">
              <p className="text-xs font-bold uppercase tracking-wide text-stone-400">Zuletzt gerechnet</p>
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem(HISTORY_KEY);
                  setHistory([]);
                }}
                className="text-xs font-semibold text-stone-400 hover:text-stone-600"
              >
                Leeren
              </button>
            </div>
            <ul className="divide-y divide-stone-100 overflow-hidden rounded-2xl ring-1 ring-stone-200/70">
              {history.map((h) => (
                <li key={h.expr}>
                  <button
                    type="button"
                    onClick={() => {
                      setExpr(toExpr(h.result));
                      setDone(h);
                    }}
                    className="flex w-full items-baseline gap-2 px-3 py-2 text-left hover:bg-stone-50"
                    title="Mit diesem Ergebnis weiterrechnen"
                  >
                    <span className="min-w-0 flex-1 truncate text-sm text-stone-500">{prettyExpr(h.expr)} =</span>
                    <span className="font-semibold tabular-nums text-stone-900">{formatNumber(h.result)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Sheet>
  );
}
