"use client";

import { ExternalLink, Plus, Tag, Trash2, TrendingDown } from "lucide-react";
import { useMemo, useState } from "react";
import { getCategory, normalizeKey } from "@/lib/categories";
import { formatEuro, parseEuro, timeAgo, todayIso } from "@/lib/format";
import { groupPrices, insightFor, isActiveOffer, latestByStore } from "@/lib/prices";
import { STORES } from "@/lib/stores";
import { useApp } from "./app-context";
import { Chip, Field, Sheet, inputClass, primaryButton } from "./ui";

export function OffersView() {
  const { items, prices, memberName, deletePrice, catalog } = useApp();
  const [addOpen, setAddOpen] = useState(false);
  const [addPreset, setAddPreset] = useState<string>("");
  const [detail, setDetail] = useState<string | null>(null);
  const today = todayIso();

  const grouped = useMemo(() => groupPrices(prices), [prices]);

  // Artikel auf meinen offenen Listen
  const wanted = useMemo(() => {
    const seen = new Map<string, { name: string; category: string }>();
    for (const it of items) {
      if (it.checked) continue;
      const key = normalizeKey(it.name);
      if (!seen.has(key)) seen.set(key, { name: it.name, category: it.category });
    }
    return [...seen.values()];
  }, [items]);

  const listInsights = wanted.map((w) => ({ ...w, insight: insightFor(w.name, grouped, today) }));
  const withOffer = listInsights.filter((w) => w.insight.offer);

  // Ersparnis-Tipp: Welcher Laden ist für die aktuelle Liste am günstigsten?
  const storeRanking = useMemo(() => {
    const totals = new Map<string, { sum: number; count: number }>();
    for (const w of listInsights) {
      for (const p of w.insight.stores) {
        const t = totals.get(p.store) ?? { sum: 0, count: 0 };
        t.sum += Number(p.price);
        t.count += 1;
        totals.set(p.store, t);
      }
    }
    return [...totals.entries()].sort((a, b) => b[1].count - a[1].count || a[1].sum - b[1].sum).slice(0, 3);
  }, [listInsights]);

  const activeOffers = prices.filter((p) => isActiveOffer(p, today));
  const otherOffers = activeOffers.filter((p) => !wanted.some((w) => normalizeKey(w.name) === normalizeKey(p.name)));

  function openAdd(name = "") {
    setAddPreset(name);
    setAddOpen(true);
  }

  return (
    <div className="space-y-6">
      <button onClick={() => openAdd()} className={`${primaryButton} w-full`}>
        <Plus size={18} /> Preis oder Angebot eintragen
      </button>

      {withOffer.length > 0 && (
        <section>
          <SectionTitle icon="🔥">Angebote für deine Liste</SectionTitle>
          <ul className="space-y-2">
            {withOffer.map(({ name, insight }) => (
              <li key={name}>
                <button onClick={() => setDetail(name)} className="flex w-full items-center gap-3 rounded-3xl bg-gradient-to-r from-orange-50 to-amber-50 p-4 text-left ring-1 ring-orange-200">
                  <span className="text-2xl">🔥</span>
                  <span className="flex-1">
                    <span className="block font-semibold text-stone-900">{name}</span>
                    <span className="block text-sm text-orange-800">
                      {insight.offer!.store}: <b>{formatEuro(insight.offer!.price)}</b>
                      {insight.offer!.unit && ` / ${insight.offer!.unit}`}
                      {insight.offer!.valid_until && ` · bis ${new Date(insight.offer!.valid_until).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" })}`}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {storeRanking.length > 0 && (
        <section>
          <SectionTitle icon="💡">Wo lohnt sich der Einkauf?</SectionTitle>
          <div className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-stone-200/60">
            <ul className="space-y-2">
              {storeRanking.map(([store, t], i) => (
                <li key={store} className="flex items-center gap-3">
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${i === 0 ? "bg-emerald-600 text-white" : "bg-stone-100 text-stone-600"}`}>{i + 1}</span>
                  <span className="flex-1 font-semibold">{store}</span>
                  <span className="text-sm text-stone-500">
                    {t.count} {t.count === 1 ? "Preis" : "Preise"} bekannt · Ø {formatEuro(t.sum / t.count)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-stone-400">Basierend auf den Preisen, die ihr für Artikel auf der aktuellen Liste eingetragen habt.</p>
          </div>
        </section>
      )}

      <section>
        <SectionTitle icon="📊">Preisvergleich für deine Liste</SectionTitle>
        {listInsights.length === 0 ? (
          <p className="px-1 text-sm text-stone-400">Deine Listen sind leer.</p>
        ) : (
          <ul className="divide-y divide-stone-100 overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-stone-200/60">
            {listInsights.map(({ name, category, insight }) => (
              <li key={name}>
                <button onClick={() => (insight.best ? setDetail(name) : openAdd(name))} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                  <span>{getCategory(category).emoji}</span>
                  <span className="flex-1 font-medium text-stone-800">{name}</span>
                  {insight.best ? (
                    <span className="flex items-center gap-1.5 text-sm">
                      <TrendingDown size={14} className="text-emerald-600" />
                      <b>{formatEuro(insight.best.price)}</b>
                      <span className="text-stone-500">{insight.best.store}</span>
                      {insight.stores.length > 1 && <span className="text-xs text-stone-400">+{insight.stores.length - 1}</span>}
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-emerald-700">+ Preis eintragen</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {otherOffers.length > 0 && (
        <section>
          <SectionTitle icon="🏷️">Weitere aktuelle Angebote</SectionTitle>
          <ul className="divide-y divide-stone-100 overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-stone-200/60">
            {otherOffers.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                <Tag size={16} className="text-orange-500" />
                <span className="flex-1">
                  <span className="font-medium">{p.name}</span>
                  <span className="block text-xs text-stone-500">
                    {p.store} · {memberName(p.recorded_by)}
                    {p.valid_until && ` · bis ${new Date(p.valid_until).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })}`}
                  </span>
                </span>
                <b>{formatEuro(p.price)}</b>
                <button onClick={() => deletePrice(p.id)} className="p-1.5 text-stone-300 hover:text-red-500" aria-label="Angebot löschen">
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <SectionTitle icon="📰">Prospekte der Läden</SectionTitle>
        <div className="grid grid-cols-3 gap-2">
          {STORES.filter((s) => s.url).map((s) => (
            <a key={s.name} href={s.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-1 rounded-2xl bg-white px-2 py-3 text-sm font-semibold text-stone-700 shadow-sm ring-1 ring-stone-200/60">
              {s.name} <ExternalLink size={12} className="text-stone-400" />
            </a>
          ))}
        </div>
      </section>

      <AddPriceSheet open={addOpen} onClose={() => setAddOpen(false)} preset={addPreset} suggestions={catalog.map((c) => c.name)} />
      <PriceDetailSheet name={detail} onClose={() => setDetail(null)} onAdd={(n) => { setDetail(null); openAdd(n); }} />
    </div>
  );
}

function SectionTitle({ icon, children }: { icon: string; children: React.ReactNode }) {
  return (
    <h3 className="mb-2 flex items-center gap-2 px-1 text-xs font-bold uppercase tracking-wide text-stone-500">
      <span className="text-base">{icon}</span> {children}
    </h3>
  );
}

function AddPriceSheet({ open, onClose, preset, suggestions }: { open: boolean; onClose: () => void; preset: string; suggestions: string[] }) {
  return (
    <Sheet open={open} onClose={onClose} title="Preis / Angebot eintragen">
      {open && <AddPriceForm preset={preset} onClose={onClose} suggestions={suggestions} />}
    </Sheet>
  );
}

function AddPriceForm({ preset, onClose, suggestions }: { preset: string; onClose: () => void; suggestions: string[] }) {
  const { addPrice, myStatus } = useApp();
  const [name, setName] = useState(preset);
  const [store, setStore] = useState(myStatus?.store ?? "");
  const [price, setPrice] = useState("");
  const [unit, setUnit] = useState("");
  const [isOffer, setIsOffer] = useState(false);
  const [validUntil, setValidUntil] = useState("");
  const parsedPrice = parseEuro(price);

  async function save() {
    if (!name.trim() || !store.trim() || parsedPrice == null) return;
    const ok = await addPrice({
      name: name.trim(),
      store: store.trim(),
      price: parsedPrice,
      unit: unit.trim() || null,
      is_offer: isOffer,
      valid_until: isOffer && validUntil ? validUntil : null,
    });
    if (ok) onClose();
  }

  return (
    <div className="space-y-4">
      <Field label="Artikel">
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} list="price-names" placeholder="z. B. Butter" maxLength={120} />
        <datalist id="price-names">
          {[...new Set(suggestions)].slice(0, 100).map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </Field>
      <Field label="Laden" group>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {STORES.slice(0, 9).map((s) => (
            <Chip key={s.name} active={store === s.name} onClick={() => setStore(s.name)}>
              {s.name}
            </Chip>
          ))}
        </div>
        <input className={inputClass} value={store} onChange={(e) => setStore(e.target.value)} placeholder="Anderer Laden" maxLength={40} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Preis (€)">
          <input className={inputClass} value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="1,99" />
        </Field>
        <Field label="Einheit">
          <input className={inputClass} value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="250 g, 1 l …" maxLength={30} />
        </Field>
      </div>
      <Chip active={isOffer} onClick={() => setIsOffer((v) => !v)} className={isOffer ? "!border-orange-500 !bg-orange-500" : ""}>
        🔥 Das ist ein Angebot
      </Chip>
      {isOffer && (
        <Field label="Gültig bis">
          <input className={inputClass} type="date" value={validUntil} min={todayIso()} onChange={(e) => setValidUntil(e.target.value)} />
        </Field>
      )}
      <button onClick={save} disabled={!name.trim() || !store.trim() || parsedPrice == null} className={`${primaryButton} w-full`}>
        Speichern
      </button>
    </div>
  );
}

function PriceDetailSheet({ name, onClose, onAdd }: { name: string | null; onClose: () => void; onAdd: (name: string) => void }) {
  const { prices, memberName, deletePrice } = useApp();
  const entries = useMemo(() => (name ? (groupPrices(prices).get(normalizeKey(name)) ?? []) : []), [prices, name]);
  const stores = latestByStore(entries);
  const cheapest = stores[0];

  return (
    <Sheet open={!!name} onClose={onClose} title={name ? `Preise: ${name}` : ""}>
      {name && (
        <div className="space-y-4">
          <ul className="space-y-2">
            {stores.map((p) => (
              <li key={p.id} className={`flex items-center gap-3 rounded-2xl p-3 ${p === cheapest ? "bg-emerald-50 ring-2 ring-emerald-500" : "bg-stone-50"}`}>
                <span className="flex-1">
                  <span className="font-semibold">{p.store}</span>
                  {p === cheapest && stores.length > 1 && <span className="ml-2 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">GÜNSTIGSTER</span>}
                  {isActiveOffer(p) && <span className="ml-2 rounded-md bg-orange-500 px-1.5 py-0.5 text-[10px] font-bold text-white">ANGEBOT</span>}
                  <span className="block text-xs text-stone-500">
                    {p.unit && `${p.unit} · `}
                    {timeAgo(p.recorded_at)} von {memberName(p.recorded_by)}
                  </span>
                </span>
                <b className="text-lg">{formatEuro(p.price)}</b>
              </li>
            ))}
          </ul>

          {entries.length > stores.length && (
            <details className="text-sm">
              <summary className="cursor-pointer font-semibold text-stone-500">Alle Einträge ({entries.length})</summary>
              <ul className="mt-2 divide-y divide-stone-100">
                {entries.map((p) => (
                  <li key={p.id} className="flex items-center gap-2 py-2">
                    <span className="flex-1 text-stone-600">
                      {p.store} · {new Date(p.recorded_at).toLocaleDateString("de-DE")}
                      {p.is_offer && " · Angebot"}
                    </span>
                    <span>{formatEuro(p.price)}</span>
                    <button onClick={() => deletePrice(p.id)} className="p-1 text-stone-300 hover:text-red-500" aria-label="Eintrag löschen">
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}

          <button onClick={() => onAdd(name)} className={`${primaryButton} w-full`}>
            <Plus size={18} /> Neuen Preis eintragen
          </button>
        </div>
      )}
    </Sheet>
  );
}
