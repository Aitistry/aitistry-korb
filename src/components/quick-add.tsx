"use client";

import { Flame, Lock, Plus } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { CATEGORIES, STARTER_SUGGESTIONS, getCategory, normalizeKey } from "@/lib/categories";
import { unlockAudio } from "@/lib/feedback";
import { parseQuickInput } from "@/lib/parse";
import type { Scope, Urgency } from "@/lib/types";
import { useApp } from "./app-context";

interface Suggestion {
  name: string;
  quantity: string | null;
  category: string;
  count: number;
  onList: boolean;
}

export function QuickAdd({ scope }: { scope: Scope }) {
  const { addItem, catalog, items, categoryFor, checkoutLock, memberName, userId } = useApp();
  const [text, setText] = useState("");
  const [urgency, setUrgency] = useState<Urgency>("normal");
  const [categoryOverride, setCategoryOverride] = useState<string | null>(null);
  const [showCategories, setShowCategories] = useState(false);
  const [focused, setFocused] = useState(false);
  const [highlight, setHighlight] = useState(0);
  // Nach dem Hinzufügen keine "Häufig gekauft"-Liste über die Einkaufsliste legen
  const [justAdded, setJustAdded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => parseQuickInput(text), [text]);
  const category = categoryOverride ?? (parsed.name ? categoryFor(parsed.name) : "sonstiges");
  const cat = getCategory(category);

  const openNames = useMemo(
    () => new Set(items.filter((i) => i.scope === scope && !i.checked).map((i) => normalizeKey(i.name))),
    [items, scope],
  );

  const suggestions = useMemo<Suggestion[]>(() => {
    const q = normalizeKey(parsed.name);
    const merged = new Map<string, Suggestion>();
    // Eigene Liste zuerst, dann die andere, dann Startvorschläge
    const ordered = [...catalog].sort((a, b) => (a.scope === scope ? 0 : 1) - (b.scope === scope ? 0 : 1) || b.use_count - a.use_count);
    for (const c of ordered) {
      const key = normalizeKey(c.name);
      if (!merged.has(key)) merged.set(key, { name: c.name, quantity: c.last_quantity, category: c.category, count: c.use_count, onList: openNames.has(key) });
    }
    for (const name of STARTER_SUGGESTIONS) {
      const key = normalizeKey(name);
      if (!merged.has(key)) merged.set(key, { name, quantity: null, category: categoryFor(name), count: 0, onList: openNames.has(key) });
    }
    const all = [...merged.values()];
    if (!q) {
      // Ohne Eingabe nur Artikel aus derselben Liste vorschlagen (private Artikel nicht auf der Haushaltsliste)
      const sameScope = new Set(catalog.filter((c) => c.scope === scope).map((c) => normalizeKey(c.name)));
      return all.filter((s) => !s.onList && s.count > 0 && sameScope.has(normalizeKey(s.name))).slice(0, 6);
    }
    return all
      .filter((s) => normalizeKey(s.name).includes(q) && normalizeKey(s.name) !== q)
      .sort((a, b) => Number(normalizeKey(b.name).startsWith(q)) - Number(normalizeKey(a.name).startsWith(q)) || b.count - a.count)
      .slice(0, 6);
  }, [catalog, scope, parsed.name, openNames, categoryFor]);

  const locked = scope === "shared" && checkoutLock;
  const lockedByOther = locked && checkoutLock.user_id !== userId;

  async function submit(nameOverride?: Suggestion) {
    const name = nameOverride?.name ?? parsed.name;
    if (!name) return;
    const quantity = nameOverride ? (parsed.quantity ?? nameOverride.quantity) : parsed.quantity;
    const finalCategory = nameOverride ? categoryOverride ?? nameOverride.category : category;
    setText("");
    setUrgency("normal");
    setCategoryOverride(null);
    setShowCategories(false);
    setHighlight(0);
    setJustAdded(true);
    inputRef.current?.focus();
    await addItem({ scope, name, quantity, category: finalCategory, urgency });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    unlockAudio();
    const pick = focused && highlight > 0 ? suggestions[highlight - 1] : undefined;
    void submit(pick);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!suggestions.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, suggestions.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === "Escape") {
      setFocused(false);
    }
  }

  const showSuggestions = focused && suggestions.length > 0 && !(justAdded && !text);

  return (
    <div className="relative">
      {locked && (
        <div className="mb-2 flex items-start gap-2 rounded-2xl bg-red-50 px-3 py-2 text-sm text-red-800">
          <Lock size={16} className="mt-0.5 shrink-0" />
          <span>
            {lockedByOther ? (
              <>
                <b>Zu spät – {memberName(checkoutLock.user_id)} steht schon an der Kasse.</b> Neue Artikel werden für den nächsten Einkauf vorgemerkt.
              </>
            ) : (
              <>Du stehst an der Kasse – neue Artikel werden für den nächsten Einkauf vorgemerkt.</>
            )}
          </span>
        </div>
      )}

      <form onSubmit={onSubmit} className="rounded-3xl bg-white p-2 shadow-sm ring-1 ring-stone-200/70 focus-within:ring-2 focus-within:ring-emerald-500">
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setHighlight(0);
              setJustAdded(false);
              if (!e.target.value) setCategoryOverride(null);
            }}
            onFocus={() => {
              setFocused(true);
              setJustAdded(false);
            }}
            onBlur={() => setTimeout(() => setFocused(false), 150)}
            onKeyDown={onKeyDown}
            placeholder={scope === "shared" ? "Was fehlt? z. B. „2x Milch“" : "Für mich besorgen …"}
            className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-base outline-none placeholder:text-stone-400"
            enterKeyHint="done"
            autoComplete="off"
            aria-label="Artikel hinzufügen"
          />
          <button
            type="submit"
            disabled={!parsed.name}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white transition active:scale-95 disabled:bg-stone-200 disabled:text-stone-400"
            aria-label="Hinzufügen"
          >
            <Plus size={22} strokeWidth={2.5} />
          </button>
        </div>

        {parsed.name && (
          <div className="flex flex-wrap items-center gap-1.5 px-2 pb-1 pt-2">
            {parsed.quantity && <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-700">Menge: {parsed.quantity}</span>}
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setShowCategories((v) => !v)} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${cat.tone}`}>
              {cat.emoji} {cat.label} ▾
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setUrgency((u) => (u === "urgent" ? "normal" : "urgent"))}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                urgency === "urgent" ? "bg-red-600 text-white" : "bg-stone-100 text-stone-600"
              }`}
            >
              <Flame size={12} /> {urgency === "urgent" ? "Dringend / leer" : "Dringend?"}
            </button>
          </div>
        )}

        {showCategories && parsed.name && (
          <div className="flex flex-wrap gap-1.5 px-2 pb-2 pt-1">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setCategoryOverride(c.id);
                  setShowCategories(false);
                }}
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${c.id === category ? "ring-2 ring-stone-900" : ""} ${c.tone}`}
              >
                {c.emoji} {c.label}
              </button>
            ))}
          </div>
        )}
      </form>

      {showSuggestions && (
        <div className="animate-fade-in absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-stone-200">
          {!text && <div className="px-4 pt-3 text-xs font-semibold uppercase tracking-wide text-stone-400">Häufig gekauft</div>}
          <ul className="py-1">
            {suggestions.map((s, i) => {
              const c = getCategory(s.category);
              return (
                <li key={s.name}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      unlockAudio();
                      void submit(s);
                    }}
                    className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition ${highlight === i + 1 ? "bg-emerald-50" : "hover:bg-stone-50"}`}
                  >
                    <span className="text-lg">{c.emoji}</span>
                    <span className="flex-1 font-medium text-stone-800">
                      {s.name}
                      {s.quantity && <span className="ml-2 text-sm font-normal text-stone-400">{s.quantity}</span>}
                    </span>
                    {s.onList ? <span className="text-xs text-amber-600">schon auf der Liste</span> : <Plus size={16} className="text-stone-400" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
