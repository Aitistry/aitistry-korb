"use client";

import { Minus, Plus, X } from "lucide-react";
import { useState } from "react";
import { PICKER_UNITS, defaultAmountFor, formatQuantity, getUnit, parseQuantity, stepAmount } from "@/lib/parse";

/**
 * Mengen-Auswahl: − / Zahl / + und Einheiten zum Antippen.
 * Arbeitet direkt mit dem Mengen-Text ("2x", "500 g", "3 Flaschen"); freie Texte bleiben möglich.
 */
export function QuantityPicker({
  value,
  onChange,
  allowClear = true,
  showValue = true,
}: {
  value: string | null;
  onChange: (quantity: string | null) => void;
  allowClear?: boolean;
  /** Ergebnis ("2 Packungen") neben den Knöpfen zeigen */
  showValue?: boolean;
}) {
  const parsed = parseQuantity(value) ?? (value ? null : { amount: "1", unit: null });
  const amount = parsed?.amount ?? "1";
  const unit = parsed?.unit ?? null;
  const custom = value && !parseQuantity(value);

  // Während des Tippens ("1," → "1,5") den Rohtext halten
  const [draft, setDraft] = useState<string | null>(null);
  const set = (a: string, u: string | null) => {
    setDraft(null);
    onChange(formatQuantity(a, u));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => set(stepAmount(amount, unit, -1), unit)}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-100 text-stone-700 active:scale-95"
          aria-label="Weniger"
        >
          <Minus size={18} />
        </button>
        <input
          value={draft ?? (custom ? "" : amount)}
          onChange={(e) => {
            const v = e.target.value.replace(/[^\d.,]/g, "");
            setDraft(v);
            if (/^\d+([.,]\d+)?$/.test(v) && Number(v.replace(",", ".")) > 0) onChange(formatQuantity(v.replace(".", ","), unit));
          }}
          onBlur={() => setDraft(null)}
          inputMode="decimal"
          className="h-10 w-20 rounded-2xl border border-stone-200 bg-white text-center text-base font-semibold outline-none focus:border-emerald-500"
          aria-label="Menge"
        />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => set(stepAmount(amount, unit, 1), unit)}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-100 text-stone-700 active:scale-95"
          aria-label="Mehr"
        >
          <Plus size={18} />
        </button>
        <span className="ml-1 min-w-0 flex-1 truncate text-sm font-semibold text-emerald-700">{showValue ? (value ?? "") : ""}</span>
        {allowClear && value && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onChange(null)}
            className="flex items-center gap-1 rounded-full px-2 py-1 text-xs text-stone-500 hover:bg-stone-100"
          >
            <X size={14} /> Keine Menge
          </button>
        )}
      </div>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Einheit">
        <UnitChip active={!!value && !custom && unit === null} onClick={() => set(unit === null ? amount : "1", null)}>
          Stück (x)
        </UnitChip>
        {PICKER_UNITS.filter((id) => id !== "stueck").map((id) => (
          <UnitChip key={id} active={!custom && unit === id} onClick={() => set(unit === id ? amount : defaultAmountFor(id), id)}>
            {getUnit(id)!.one}
          </UnitChip>
        ))}
      </div>
    </div>
  );
}

function UnitChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium transition active:scale-95 ${
        active ? "border-emerald-600 bg-emerald-600 text-white" : "border-stone-200 bg-white text-stone-700"
      }`}
    >
      {children}
    </button>
  );
}
