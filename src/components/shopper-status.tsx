"use client";

import { Loader2, Lock, LogOut, MapPin, Pencil, ShoppingCart, Store as StoreIcon, X } from "lucide-react";
import { useEffect, useState } from "react";
import { unlockAudio } from "@/lib/feedback";
import { sinceLabel } from "@/lib/format";
import { LOCATE_MESSAGES, LocateFailure, detectStore, locationEnabled } from "@/lib/locate";
import { isDesktopApp } from "@/lib/push";
import { STORES } from "@/lib/stores";
import type { Profile, ShopperStatus } from "@/lib/types";
import { useApp } from "./app-context";
import { CompleteTripSheet } from "./complete-trip-sheet";
import { Avatar, Chip, Sheet, inputClass, primaryButton } from "./ui";

const LAST_STORE_KEY = "korb.lastStore";

/** Unübersehbares Live-Banner für alle anderen Haushaltsmitglieder. */
export function ShopperBanners() {
  const { otherStatuses, member, memberName } = useApp();
  const [dismissed, setDismissed] = useState<Record<string, string>>({});
  const visible = otherStatuses.filter((s) => dismissed[s.user_id] !== `${s.state}:${s.started_at}`);
  if (visible.length === 0) return null;

  return (
    <div className="space-y-2">
      {visible.map((s) => (
        <Banner key={s.user_id} status={s} name={memberName(s.user_id)} profile={member(s.user_id)} onDismiss={() => setDismissed((d) => ({ ...d, [s.user_id]: `${s.state}:${s.started_at}` }))} />
      ))}
    </div>
  );
}

function Banner({ status, name, profile, onDismiss }: { status: ShopperStatus; name: string; profile: Profile | undefined; onDismiss: () => void }) {
  const inStore = status.state === "in_store";
  const where = status.store ? ` bei ${status.store}` : " im Laden";
  return (
    <div
      className={`animate-slide-down relative overflow-hidden rounded-3xl p-4 pr-10 text-white shadow-lg ${
        inStore ? "bg-gradient-to-r from-emerald-500 to-teal-500 shadow-emerald-500/30" : "bg-gradient-to-r from-rose-500 to-red-600 shadow-red-500/30"
      }`}
      role="status"
    >
      <div className="flex items-center gap-3">
        <div className="relative">
          <Avatar profile={profile} name={name} size={40} ring />
          <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-card opacity-75" />
            <span className="relative inline-flex h-4 w-4 items-center justify-center rounded-full bg-card text-[9px]">{inStore ? "🛒" : "🔒"}</span>
          </span>
        </div>
        <div className="min-w-0">
          {inStore ? (
            <p className="font-bold leading-snug">
              🛒 {name} ist gerade{where} – jetzt noch schnell etwas eintragen!
            </p>
          ) : (
            <p className="font-bold leading-snug">
              🔒 {name} steht{where} an der Kasse – neue Artikel werden für den nächsten Einkauf vorgemerkt.
            </p>
          )}
          <p className="mt-0.5 text-xs text-white/80">{sinceLabel(status.started_at)}</p>
        </div>
      </div>
      <button onClick={onDismiss} className="absolute right-2 top-2 rounded-full p-1.5 text-white/80 hover:bg-white/15" aria-label="Banner ausblenden">
        <X size={16} />
      </button>
    </div>
  );
}

/** Steuerung für den Einkäufer: Im Laden → An der Kasse → Abschließen. */
export function ShopperControls() {
  const { myStatus, setShopperStatus, items, toast, online } = useApp();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const checkedCount = items.filter((i) => i.scope === "shared" && i.checked).length;

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    await fn();
    setBusy(false);
  }

  /** Mit eingeschaltetem Standort: Laden selbst erkennen, sonst (oder wenn das nicht klappt) auswählen lassen. */
  async function startShopping() {
    unlockAudio();
    if (!online || isDesktopApp() || !locationEnabled()) return setPickerOpen(true);
    setLocating(true);
    try {
      const found = await detectStore();
      localStorage.setItem(LAST_STORE_KEY, found.name);
      await setShopperStatus("in_store", found.name);
      toast(`📍 Du bist bei ${found.name}. Falsch? Tippe auf „Laden ändern“.`, "success");
    } catch (err) {
      const reason = err instanceof LocateFailure ? err.reason : "unavailable";
      toast(`${LOCATE_MESSAGES[reason]} Bitte wähle den Laden aus.`, "warning");
      setPickerOpen(true);
    } finally {
      setLocating(false);
    }
  }

  if (!myStatus) {
    return (
      <>
        <button
          onClick={startShopping}
          disabled={locating}
          className="group flex w-full items-center gap-3 rounded-3xl bg-ink p-4 text-left text-white shadow-lg shadow-stone-900/20 transition active:scale-[0.99]"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500 text-xl">🛒</span>
          <span className="flex-1">
            <span className="block font-bold">{locating ? "Suche deinen Laden …" : "Ich bin jetzt im Laden"}</span>
            <span className="block text-sm text-white/70">{locating ? "Einen Moment, der Standort wird bestimmt" : "Alle im Haushalt bekommen sofort Bescheid"}</span>
          </span>
          {locating ? <Loader2 className="animate-spin text-white/70" size={20} /> : <MapPin className="text-white/60 transition group-hover:text-white" size={20} />}
        </button>
        <StorePicker open={pickerOpen} onClose={() => setPickerOpen(false)} onPick={(store) => run(() => setShopperStatus("in_store", store))} />
      </>
    );
  }

  const atCheckout = myStatus.state === "at_checkout";
  return (
    <div className={`rounded-3xl p-4 ring-2 ${atCheckout ? "bg-red-50 ring-red-200" : "bg-emerald-50 ring-emerald-200"}`}>
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 items-center justify-center rounded-2xl text-lg ${atCheckout ? "bg-red-500" : "bg-emerald-500"}`}>
          {atCheckout ? "🔒" : "🛒"}
        </span>
        <div className="min-w-0 flex-1">
          <p className={`font-bold ${atCheckout ? "text-red-900" : "text-emerald-900"}`}>
            {atCheckout ? `Du stehst${myStatus.store ? ` bei ${myStatus.store}` : ""} an der Kasse` : `Du bist ${myStatus.store ? `bei ${myStatus.store}` : "im Laden"}`}
          </p>
          <p className={`text-xs ${atCheckout ? "text-red-700" : "text-emerald-700"}`}>
            {atCheckout ? "Liste ist für neue Einträge gesperrt" : `Neue Einträge der anderen werden mit NEU markiert · ${sinceLabel(myStatus.started_at)}`}
          </p>
        </div>
        <button
          onClick={() => setChangeOpen(true)}
          className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${atCheckout ? "text-red-800 hover:bg-red-100" : "text-emerald-800 hover:bg-emerald-100"}`}
        >
          <Pencil size={12} /> Laden ändern
        </button>
      </div>
      <StorePicker
        open={changeOpen}
        onClose={() => setChangeOpen(false)}
        onPick={(store) => store && run(() => setShopperStatus(myStatus.state, store))}
        current={myStatus.store}
      />
      <div className="mt-3 grid grid-cols-2 gap-2">
        {atCheckout ? (
          <button disabled={busy} onClick={() => run(() => setShopperStatus("in_store"))} className="flex items-center justify-center gap-1.5 rounded-2xl bg-card px-3 py-2.5 text-sm font-semibold text-stone-700 ring-1 ring-stone-200">
            <StoreIcon size={16} /> Zurück in den Laden
          </button>
        ) : (
          <button disabled={busy} onClick={() => run(() => setShopperStatus("at_checkout"))} className="flex items-center justify-center gap-1.5 rounded-2xl bg-red-600 px-3 py-2.5 text-sm font-semibold text-white">
            <Lock size={16} /> An der Kasse
          </button>
        )}
        {checkedCount > 0 ? (
          <button disabled={busy} onClick={() => setCompleteOpen(true)} className="flex items-center justify-center gap-1.5 rounded-2xl bg-ink px-3 py-2.5 text-sm font-semibold text-white">
            <ShoppingCart size={16} /> Abschließen
          </button>
        ) : (
          <button disabled={busy} onClick={() => run(() => setShopperStatus(null))} className="flex items-center justify-center gap-1.5 rounded-2xl bg-card px-3 py-2.5 text-sm font-semibold text-stone-700 ring-1 ring-stone-200">
            <LogOut size={16} /> Beenden
          </button>
        )}
      </div>
      <CompleteTripSheet open={completeOpen} onClose={() => setCompleteOpen(false)} scope="shared" count={checkedCount} />
    </div>
  );
}

function StorePicker({ open, onClose, onPick, current }: { open: boolean; onClose: () => void; onPick: (store: string | null) => void; current?: string | null }) {
  const [custom, setCustom] = useState("");
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => {
    if (open) setLast(current ?? localStorage.getItem(LAST_STORE_KEY));
  }, [open, current]);

  function pick(store: string | null) {
    if (store) localStorage.setItem(LAST_STORE_KEY, store);
    onClose();
    onPick(store);
  }

  return (
    <Sheet open={open} onClose={onClose} title="In welchem Laden bist du?">
      <div className="grid grid-cols-3 gap-2">
        {STORES.map((s) => (
          <button
            key={s.name}
            onClick={() => pick(s.name)}
            className={`flex flex-col items-center gap-1 rounded-2xl border px-2 py-3 text-sm font-semibold transition active:scale-95 ${
              last === s.name ? "border-emerald-500 bg-emerald-50 text-emerald-800" : "border-stone-200 text-stone-700 hover:bg-stone-50"
            }`}
          >
            <span className="text-xl">{s.emoji}</span>
            {s.name}
          </button>
        ))}
      </div>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (custom.trim()) pick(custom.trim());
        }}
      >
        <input className={inputClass} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Anderer Laden …" maxLength={40} />
        <button className={primaryButton} disabled={!custom.trim()}>
          Los
        </button>
      </form>
      {current === undefined && (
        <div className="mt-3 flex justify-center">
          <Chip onClick={() => pick(null)}>Ohne Laden-Angabe starten</Chip>
        </div>
      )}
    </Sheet>
  );
}
