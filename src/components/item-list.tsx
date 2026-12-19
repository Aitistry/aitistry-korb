"use client";

import { Check, ChevronDown, Clock, Flame, MoreHorizontal, ShoppingBag, StickyNote, Tag, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { CATEGORIES, categoryOrder, getCategory } from "@/lib/categories";
import { formatEuro, timeAgo, todayIso } from "@/lib/format";
import { groupPrices, insightFor } from "@/lib/prices";
import type { Item, Scope } from "@/lib/types";
import { useApp } from "./app-context";
import { CompleteTripSheet } from "./complete-trip-sheet";
import { QuantityPicker } from "./quantity-picker";
import { Avatar, Chip, Field, Sheet, inputClass, primaryButton } from "./ui";

export function ItemList({ scope }: { scope: Scope }) {
  const { items, myStatus, userId, prices } = useApp();
  const [showDone, setShowDone] = useState(true);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);

  const mine = useMemo(() => items.filter((i) => i.scope === scope), [items, scope]);
  const open = mine.filter((i) => !i.checked && !i.deferred);
  const deferred = mine.filter((i) => !i.checked && i.deferred);
  const done = mine.filter((i) => i.checked).sort((a, b) => (b.checked_at ?? "").localeCompare(a.checked_at ?? ""));

  const groups = useMemo(() => {
    const sorted = [...open].sort(
      (a, b) =>
        categoryOrder(a.category) - categoryOrder(b.category) ||
        Number(b.urgency === "urgent") - Number(a.urgency === "urgent") ||
        a.created_at.localeCompare(b.created_at),
    );
    const map = new Map<string, Item[]>();
    for (const it of sorted) {
      const key = getCategory(it.category).id;
      map.set(key, [...(map.get(key) ?? []), it]);
    }
    return [...map.entries()];
  }, [open]);

  const grouped = useMemo(() => groupPrices(prices), [prices]);

  // "NEU" = von jemand anderem hinzugefügt, nachdem ich den Laden betreten habe
  const isFresh = (it: Item) =>
    scope === "shared" && !!myStatus && it.owner_id !== userId && it.created_at > myStatus.started_at;

  if (mine.length === 0) {
    return (
      <div className="flex flex-col items-center px-6 py-14 text-center text-stone-400">
        <ShoppingBag size={44} strokeWidth={1.5} />
        <p className="mt-3 font-semibold text-stone-500">{scope === "shared" ? "Die Haushaltsliste ist leer" : "Dein privater Wagen ist leer"}</p>
        <p className="mt-1 text-sm">{scope === "shared" ? "Alles, was du einträgst, sehen alle im Haushalt sofort." : "Nur du siehst diese Liste."}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {open.length === 0 && done.length > 0 && (
        <div className="rounded-3xl bg-emerald-50 px-4 py-5 text-center text-emerald-800">
          <p className="text-2xl">🎉</p>
          <p className="font-semibold">Alles im Wagen!</p>
        </div>
      )}

      {groups.map(([catId, list]) => {
        const cat = getCategory(catId);
        return (
          <section key={catId}>
            <h3 className="mb-1.5 flex items-center gap-2 px-1 text-xs font-bold uppercase tracking-wide text-stone-500">
              <span className="text-base">{cat.emoji}</span> {cat.label}
              <span className="font-medium text-stone-400">{list.length}</span>
            </h3>
            <ul className="divide-y divide-stone-100 overflow-hidden rounded-3xl bg-card shadow-sm ring-1 ring-stone-200/60">
              {list.map((it) => (
                <ItemRow key={it.id} item={it} fresh={isFresh(it)} insight={insightFor(it.name, grouped)} onEdit={() => setEditing(it)} />
              ))}
            </ul>
          </section>
        );
      })}

      {deferred.length > 0 && (
        <section>
          <h3 className="mb-1.5 flex items-center gap-2 px-1 text-xs font-bold uppercase tracking-wide text-amber-700">
            <Clock size={14} /> Vorgemerkt für den nächsten Einkauf <span className="font-medium">{deferred.length}</span>
          </h3>
          <ul className="divide-y divide-amber-100 overflow-hidden rounded-3xl bg-amber-50/70 ring-1 ring-amber-200/70">
            {deferred.map((it) => (
              <ItemRow key={it.id} item={it} fresh={false} insight={null} onEdit={() => setEditing(it)} />
            ))}
          </ul>
        </section>
      )}

      {done.length > 0 && (
        <section>
          <button onClick={() => setShowDone((v) => !v)} className="mb-1.5 flex w-full items-center gap-2 px-1 text-xs font-bold uppercase tracking-wide text-stone-500">
            <Check size={14} /> Erledigt <span className="font-medium text-stone-400">{done.length}</span>
            <ChevronDown size={14} className={`ml-auto transition ${showDone ? "rotate-180" : ""}`} />
          </button>
          {showDone && (
            <ul className="divide-y divide-stone-100 overflow-hidden rounded-3xl bg-card/60 ring-1 ring-stone-200/60">
              {done.map((it) => (
                <ItemRow key={it.id} item={it} fresh={false} insight={null} onEdit={() => setEditing(it)} />
              ))}
            </ul>
          )}
          <button onClick={() => setCompleteOpen(true)} className={`${primaryButton} mt-3 w-full`}>
            <ShoppingBag size={18} /> Einkauf abschließen ({done.length})
          </button>
        </section>
      )}

      <CompleteTripSheet open={completeOpen} onClose={() => setCompleteOpen(false)} scope={scope} count={done.length} />
      <EditItemSheet item={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function ItemRow({
  item,
  fresh,
  insight,
  onEdit,
}: {
  item: Item;
  fresh: boolean;
  insight: ReturnType<typeof insightFor> | null;
  onEdit: () => void;
}) {
  const { toggleItem, member, memberName, userId } = useApp();
  const shared = item.scope === "shared";
  // Eigene Angebots-Herkunft (aus dem Angebots-Finder übernommen) hat Vorrang vor dem allgemeinen Preis-Hinweis
  const offer = item.offer_store ? null : insight?.offer;

  return (
    <li className={`flex items-center gap-3 py-2.5 pl-3 pr-2 transition ${fresh ? "animate-fresh bg-amber-50" : ""}`}>
      <button
        onClick={() => toggleItem(item.id)}
        aria-label={item.checked ? `${item.name} wieder öffnen` : `${item.name} abhaken`}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition active:scale-90 ${
          item.checked ? "border-emerald-500 bg-emerald-500 text-white" : item.urgency === "urgent" ? "border-red-400" : "border-stone-300"
        }`}
      >
        {item.checked && <Check size={18} strokeWidth={3} />}
      </button>

      <button onClick={() => toggleItem(item.id)} className="min-w-0 flex-1 text-left">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`text-[15px] font-semibold ${item.checked ? "text-stone-400 line-through" : "text-stone-900"}`}>{item.name}</span>
          {item.quantity && <span className={`text-sm ${item.checked ? "text-stone-300" : "text-stone-500"}`}>{item.quantity}</span>}
          {fresh && <span className="animate-pulse rounded-md bg-amber-400 px-1.5 py-0.5 text-[10px] font-black tracking-wider text-amber-950">NEU</span>}
          {item.urgency === "urgent" && !item.checked && (
            <span className="inline-flex items-center gap-0.5 rounded-md bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
              <Flame size={10} /> DRINGEND
            </span>
          )}
          {item.offer_store && <OfferBadge item={item} dim={item.checked} />}
          {offer && !item.checked && (
            <span className="rounded-md bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-700">
              🔥 {offer.store} {formatEuro(offer.price)}
            </span>
          )}
        </div>
        {item.note && (
          <p className={`mt-0.5 flex items-start gap-1 text-[13px] ${item.checked ? "text-stone-400" : "text-stone-600"}`}>
            <StickyNote size={12} className="mt-[3px] shrink-0 text-amber-500" aria-label="Notiz" />
            <span className="line-clamp-2 break-words">{item.note}</span>
          </p>
        )}
        {(shared || item.checked) && (
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-stone-400">
            {shared && (
              <>
                <Avatar profile={member(item.owner_id)} name={memberName(item.owner_id)} size={16} />
                <span>
                  {item.owner_id === userId ? "Du" : memberName(item.owner_id)} · {timeAgo(item.created_at)}
                </span>
              </>
            )}
            {item.checked && item.checked_by && shared && <span>· ✓ {memberName(item.checked_by)}</span>}
          </div>
        )}
      </button>

      <button onClick={onEdit} className="rounded-full p-2 text-stone-400 hover:bg-stone-100" aria-label={`${item.name} bearbeiten`}>
        <MoreHorizontal size={18} />
      </button>
    </li>
  );
}

function offerDate(d: string) {
  return new Date(`${d}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });
}

/** "🏷️ Angebot · Lidl 1,99 € / 250 g · bis Fr., 20.12." */
export function OfferBadge({ item, dim = false }: { item: Item; dim?: boolean }) {
  const expired = !!item.offer_until && item.offer_until < todayIso();
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
        dim || expired ? "bg-stone-100 text-stone-500" : "bg-orange-100 text-orange-800"
      }`}
    >
      <Tag size={11} /> Angebot · {item.offer_store}
      {item.offer_price != null && ` ${formatEuro(Number(item.offer_price))}`}
      {item.offer_unit && ` / ${item.offer_unit}`}
      {item.offer_until && (expired ? " · abgelaufen" : ` · bis ${offerDate(item.offer_until)}`)}
    </span>
  );
}

function EditItemSheet({ item, onClose }: { item: Item | null; onClose: () => void }) {
  return (
    <Sheet open={!!item} onClose={onClose} title="Artikel bearbeiten">
      {item && <EditItemForm key={item.id} item={item} onClose={onClose} />}
    </Sheet>
  );
}

function EditItemForm({ item, onClose }: { item: Item; onClose: () => void }) {
  const { updateItem, deleteItem, checkoutLock } = useApp();
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(item.quantity ?? "");
  const [category, setCategory] = useState(getCategory(item.category).id);
  const [urgent, setUrgent] = useState(item.urgency === "urgent");
  const [dropOffer, setDropOffer] = useState(false);
  const [note, setNote] = useState(item.note ?? "");

  async function save() {
    if (!name.trim()) return;
    onClose();
    await updateItem(item.id, {
      name: name.trim(),
      quantity: quantity.trim() || null,
      category,
      urgency: urgent ? "urgent" : "normal",
      // Nur mitschicken, wenn geändert – so klappt alles andere auch ohne Datenbank-Update 0004
      ...(note.trim() !== (item.note ?? "") ? { note: note.trim() || null } : {}),
      ...(dropOffer ? { offer_store: null, offer_price: null, offer_unit: null, offer_until: null } : {}),
    });
  }

  return (
    <div className="space-y-4">
      <Field label="Artikel">
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
      </Field>
      <Field label="Menge" group>
        <QuantityPicker value={quantity || null} onChange={(q) => setQuantity(q ?? "")} />
      </Field>
      <Field label="Notiz" hint={item.scope === "shared" ? "Sehen alle im Haushalt." : undefined}>
        <textarea
          className={`${inputClass} min-h-[72px] resize-y`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={300}
          rows={2}
          placeholder="z. B. nur Bio, die große Packung, Marke egal …"
        />
      </Field>
      {item.offer_store && (
        <div className="flex items-center gap-2 rounded-2xl bg-orange-50 p-3">
          <span className="flex-1 text-sm text-orange-900">
            <b>Aus einem Angebot:</b> <OfferBadge item={item} />
          </span>
          <button
            type="button"
            onClick={() => setDropOffer((v) => !v)}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${dropOffer ? "bg-red-600 text-white" : "text-stone-500 hover:bg-orange-100"}`}
          >
            <X size={12} /> {dropOffer ? "Wird entfernt" : "Entfernen"}
          </button>
        </div>
      )}
      <Field label="Abteilung" hint="Wird für diesen Artikel gemerkt." group>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <Chip key={c.id} active={c.id === category} onClick={() => setCategory(c.id)}>
              {c.emoji} {c.label}
            </Chip>
          ))}
        </div>
      </Field>
      <Chip active={urgent} onClick={() => setUrgent((u) => !u)} className={urgent ? "!border-red-600 !bg-red-600" : ""}>
        <Flame size={14} /> Dringend / leer
      </Chip>

      {item.deferred && !checkoutLock && (
        <button
          onClick={() => {
            onClose();
            void updateItem(item.id, { deferred: false });
          }}
          className="w-full rounded-2xl bg-amber-100 px-4 py-3 text-sm font-semibold text-amber-900"
        >
          In die aktuelle Liste übernehmen
        </button>
      )}

      <div className="flex gap-3 pt-2">
        <button
          onClick={() => {
            onClose();
            void deleteItem(item.id);
          }}
          className="flex items-center gap-2 rounded-2xl px-4 py-3 font-semibold text-red-600 hover:bg-red-50"
        >
          <Trash2 size={18} /> Löschen
        </button>
        <button onClick={save} className={`${primaryButton} flex-1`}>
          Speichern
        </button>
      </div>
    </div>
  );
}
