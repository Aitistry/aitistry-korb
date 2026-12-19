"use client";

import { Flame, Lock, Plus, Scale, StickyNote } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { builtinCatalog } from "@/lib/catalog-data";
import { CATEGORIES, STARTER_SUGGESTIONS, getCategory, normalizeKey } from "@/lib/categories";
import { unlockAudio } from "@/lib/feedback";
import { parseQuickInput } from "@/lib/parse";
import type { Scope, Urgency } from "@/lib/types";
import { useApp } from "./app-context";
import { QuantityPicker } from "./quantity-picker";

const POPULAR = new Map(STARTER_SUGGESTIONS.map((n, i) => [normalizeKey(n), STARTER_SUGGESTIONS.length - i]));

interface Suggestion {
  name: string;
  quantity: string | null;
  category: string;
  count: number;
  onList: boolean;
  /** Je kleiner, desto gebräuchlicher (eingebauter Katalog) */
  rank: number;
}

export function QuickAdd({ scope }: { scope: Scope }) {
  const { addItem, catalog, items, categoryFor, checkoutLock, memberName, userId, online } = useApp();
  const [text, setText] = useState("");
  const [urgency, setUrgency] = useState<Urgency>("normal");
  const [categoryOverride, setCategoryOverride] = useState<string | null>(null);
  const [showCategories, setShowCategories] = useState(false);
  // undefined = Menge aus dem Text übernehmen; sonst über die Mengen-Auswahl gesetzt
  const [qtyOverride, setQtyOverride] = useState<string | null | undefined>(undefined);
  const [showQty, setShowQty] = useState(false);
  const [note, setNote] = useState("");
  const [showNote, setShowNote] = useState(false);
  const noteRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const [highlight, setHighlight] = useState(0);
  // Nach dem Hinzufügen keine "Häufig gekauft"-Liste über die Einkaufsliste legen
  const [justAdded, setJustAdded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => parseQuickInput(text), [text]);
  const quantity = qtyOverride !== undefined ? qtyOverride : parsed.quantity;
  const category = categoryOverride ?? (parsed.name ? categoryFor(parsed.name) : "sonstiges");
  const cat = getCategory(category);

  const openNames = useMemo(
    () => new Set(items.filter((i) => i.scope === scope && !i.checked).map((i) => normalizeKey(i.name))),
    [items, scope],
  );

  const suggestions = useMemo<Suggestion[]>(() => {
    const q = normalizeKey(parsed.name);
    const merged = new Map<string, Suggestion>();
    // Eigene Liste zuerst, dann die andere, dann der eingebaute Katalog (über 1000 Artikel)
    const ordered = [...catalog].sort((a, b) => (a.scope === scope ? 0 : 1) - (b.scope === scope ? 0 : 1) || b.use_count - a.use_count);
    for (const c of ordered) {
      const key = normalizeKey(c.name);
      if (!merged.has(key)) merged.set(key, { name: c.name, quantity: c.last_quantity, category: c.category, count: c.use_count, onList: openNames.has(key), rank: 0 });
    }
    if (!q) {
      // Ohne Eingabe nur Artikel aus derselben Liste vorschlagen (private Artikel nicht auf der Haushaltsliste)
      const sameScope = new Set(catalog.filter((c) => c.scope === scope).map((c) => normalizeKey(c.name)));
      return [...merged.values()].filter((s) => !s.onList && s.count > 0 && sameScope.has(normalizeKey(s.name))).slice(0, 6);
    }
    for (const item of builtinCatalog()) {
      const key = normalizeKey(item.name);
      if (!merged.has(key)) merged.set(key, { name: item.name, quantity: null, category: item.category, count: 0, onList: openNames.has(key), rank: item.rank + 1 });
    }
    // Treffer am Anfang > am Wortanfang ("Rote Linsen" bei "lin") > irgendwo ("Hafermilch" bei "milch")
    const quality = (key: string) => {
      if (key.startsWith(q)) return 3;
      if (key.split(/[\s-]+/).some((w) => w.startsWith(q))) return 2;
      return 1;
    };
    const scored: { s: Suggestion; quality: number; key: string }[] = [];
    for (const s of merged.values()) {
      const key = normalizeKey(s.name);
      if (key === q || !key.includes(q)) continue;
      scored.push({ s, quality: quality(key), key });
    }
    return scored
      .sort(
        (a, b) =>
          b.quality - a.quality ||
          b.s.count - a.s.count ||
          (POPULAR.get(b.key) ?? 0) - (POPULAR.get(a.key) ?? 0) ||
          a.key.length - b.key.length ||
          a.s.rank - b.s.rank,
      )
      .slice(0, 8)
      .map((x) => x.s);
  }, [catalog, scope, parsed.name, openNames]);

  // Die Haushaltsliste braucht Internet (alle sollen es live sehen); der private Wagen geht auch offline
  const sharedOffline = scope === "shared" && !online;
  const locked = scope === "shared" && checkoutLock;
  const lockedByOther = locked && checkoutLock.user_id !== userId;

  async function submit(nameOverride?: Suggestion) {
    const name = nameOverride?.name ?? parsed.name;
    if (!name) return;
    const finalQuantity = nameOverride ? (quantity ?? nameOverride.quantity) : quantity;
    const finalCategory = nameOverride ? categoryOverride ?? nameOverride.category : category;
    setText("");
    setUrgency("normal");
    setCategoryOverride(null);
    setShowCategories(false);
    setQtyOverride(undefined);
    setShowQty(false);
    setNote("");
    setShowNote(false);
    setHighlight(0);
    setJustAdded(true);
    inputRef.current?.focus();
    await addItem({ scope, name, quantity: finalQuantity, category: finalCategory, urgency, note: note.trim() || null });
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

  // Während Menge oder Abteilung gewählt wird, keine Vorschläge darüberlegen
  const showSuggestions = focused && suggestions.length > 0 && !(justAdded && !text) && !showQty && !showCategories && !showNote;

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

      <form onSubmit={onSubmit} className="rounded-3xl bg-card p-2 shadow-sm ring-1 ring-stone-200/70 focus-within:ring-2 focus-within:ring-emerald-500">
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setHighlight(0);
              setJustAdded(false);
              if (!e.target.value) {
                setCategoryOverride(null);
                setQtyOverride(undefined);
                setShowQty(false);
                setNote("");
                setShowNote(false);
              }
            }}
            onFocus={() => {
              setFocused(true);
              setJustAdded(false);
            }}
            onBlur={() => setTimeout(() => setFocused(false), 150)}
            onKeyDown={onKeyDown}
            placeholder={sharedOffline ? "Offline – Haushaltsliste nur ansehen" : scope === "shared" ? "Was fehlt? z. B. „2x Milch“" : "Für mich besorgen …"}
            disabled={sharedOffline}
            className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-base outline-none placeholder:text-stone-400"
            enterKeyHint="done"
            autoComplete="off"
            aria-label="Artikel hinzufügen"
          />
          <button
            type="submit"
            disabled={!parsed.name || sharedOffline}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white transition active:scale-95 disabled:bg-stone-200 disabled:text-stone-400"
            aria-label="Hinzufügen"
          >
            <Plus size={22} strokeWidth={2.5} />
          </button>
        </div>

        {parsed.name && (
          <div className="flex flex-wrap items-center gap-1.5 px-2 pb-1 pt-2">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setShowQty((v) => !v);
                setShowCategories(false);
              }}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${quantity ? "bg-stone-800 text-white" : "bg-stone-100 text-stone-600"}`}
            >
              <Scale size={12} /> {quantity ? `Menge: ${quantity}` : "Menge?"} ▾
            </button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => {
                setShowCategories((v) => !v);
                setShowQty(false);
              }} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${cat.tone}`}>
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
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const next = !showNote;
                setShowNote(next);
                setShowQty(false);
                setShowCategories(false);
                if (next) setTimeout(() => noteRef.current?.focus(), 0);
              }}
              className={`inline-flex max-w-[14rem] items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                note.trim() ? "bg-amber-100 text-amber-900" : "bg-stone-100 text-stone-600"
              }`}
            >
              <StickyNote size={12} className="shrink-0" /> <span className="truncate">{note.trim() ? note.trim() : "Notiz?"}</span>
            </button>
          </div>
        )}

        {showNote && parsed.name && (
          <div className="px-2 pb-2 pt-1">
            <input
              ref={noteRef}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={300}
              aria-label="Notiz zum Artikel"
              placeholder="Notiz, z. B. nur Bio, die große Packung …"
              className="w-full rounded-2xl bg-stone-100 px-3 py-2 text-sm text-stone-900 outline-none placeholder:text-stone-400 focus:ring-2 focus:ring-amber-400"
            />
          </div>
        )}

        {showQty && parsed.name && (
          <div className="px-2 pb-2 pt-1">
            <QuantityPicker value={quantity} onChange={(q) => setQtyOverride(q)} showValue={false} />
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
        <div className="animate-fade-in absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-2xl bg-card shadow-xl ring-1 ring-stone-200">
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
