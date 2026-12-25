"use client";

import { Calculator, CloudOff, History, Home, Lock, RefreshCw, Settings, Tag } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useApp } from "./app-context";
import { seasonGreeting } from "@/lib/season";
import { CalculatorSheet } from "./calculator-sheet";
import { HistoryView } from "./history-view";
import { ItemList } from "./item-list";
import { OffersView } from "./offers-view";
import { QuickAdd } from "./quick-add";
import { SettingsSheet } from "./settings-sheet";
import { ShopperBanners, ShopperControls } from "./shopper-status";
import { Avatar } from "./ui";

type Tab = "shared" | "private" | "offers" | "history";
const TAB_KEY = "korb.tab";

/** Großer Bildschirm (Windows-App, PC-Browser, Tablet quer): Seitenleiste statt Leiste unten. */
const DESKTOP_QUERY = "(min-width: 1024px)";
function useIsDesktop() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(DESKTOP_QUERY);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => false,
  );
}

export function MainScreen() {
  const { household, members, items, otherStatuses, online, pendingCount, lastSync, refreshAll } = useApp();
  const [tab, setTab] = useState<Tab>("shared");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [greeting, setGreeting] = useState<string | null>(null);
  useEffect(() => setGreeting(seasonGreeting()), []);
  const desktop = useIsDesktop();

  useEffect(() => {
    const saved = localStorage.getItem(TAB_KEY) as Tab | null;
    const fromUrl = new URLSearchParams(window.location.search).get("tab") as Tab | null;
    const initial = fromUrl ?? saved;
    if (initial && ["shared", "private", "offers", "history"].includes(initial)) setTab(initial);
  }, []);

  function switchTab(t: Tab) {
    setTab(t);
    localStorage.setItem(TAB_KEY, t);
    window.scrollTo({ top: 0 });
  }

  const openCount = (scope: "shared" | "private") => items.filter((i) => i.scope === scope && !i.checked && !i.deferred).length;

  const tabs: { id: Tab; label: string; icon: typeof Home; badge?: number }[] = [
    { id: "shared", label: "Haushalt", icon: Home, badge: openCount("shared") },
    { id: "private", label: "Privat", icon: Lock, badge: openCount("private") },
    { id: "offers", label: "Angebote", icon: Tag },
    { id: "history", label: "Verlauf", icon: History },
  ];

  const title = { shared: household?.name ?? "Haushalt", private: "Mein Einkaufswagen", offers: "Angebote & Preise", history: "Einkaufsverlauf" }[tab];
  const subtitle = {
    shared: "Gemeinsame Liste · live für alle",
    private: "Nur für dich sichtbar",
    offers: "Preisvergleich für eure Liste",
    history: "Abgeschlossene Einkäufe",
  }[tab];

  const navButton = (t: (typeof tabs)[number], variant: "bottom" | "side") => {
    const { id, label, icon: Icon, badge } = t;
    const active = tab === id;
    const live = id === "shared" && otherStatuses.some((s) => s.state === "in_store");
    if (variant === "side") {
      return (
        <button
          key={id}
          onClick={() => switchTab(id)}
          className={`relative flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm font-semibold transition ${
            active ? "bg-emerald-100 text-emerald-800" : "text-stone-600 hover:bg-stone-100"
          }`}
        >
          <Icon size={20} strokeWidth={active ? 2.4 : 2} />
          <span className="flex-1">{label}</span>
          {live && <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-500" title="Jemand ist gerade im Laden" />}
          {!!badge && <span className="min-w-[22px] rounded-full bg-ink px-1.5 text-center text-xs leading-[22px] text-white">{badge}</span>}
        </button>
      );
    }
    return (
      <button key={id} onClick={() => switchTab(id)} className={`relative flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold transition ${active ? "text-emerald-700" : "text-stone-400"}`}>
        <span className={`relative rounded-full px-4 py-1 transition ${active ? "bg-emerald-100" : ""}`}>
          <Icon size={22} strokeWidth={active ? 2.4 : 2} />
          {!!badge && (
            <span className="absolute -right-0.5 -top-1 min-w-[18px] rounded-full bg-ink px-1 text-center text-[10px] leading-[18px] text-white">{badge}</span>
          )}
          {live && <span className="absolute -left-0.5 -top-0.5 h-2.5 w-2.5 animate-ping rounded-full bg-emerald-500" />}
        </span>
        {label}
      </button>
    );
  };

  return (
    <div className="min-h-dvh lg:pl-64">
      {desktop && (
        <aside className="fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-stone-200/70 bg-card px-4 py-6">
          <div className="mb-6 flex items-center gap-3 px-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-192.png" alt="" width={36} height={36} className="rounded-xl" />
            <div className="min-w-0">
              <p className="text-lg font-extrabold leading-tight tracking-tight text-stone-900">Korb</p>
              <p className="truncate text-xs text-stone-500">{household?.name}</p>
            </div>
          </div>
          <nav className="space-y-1">
            {tabs.map((t) => navButton(t, "side"))}
            <button
              onClick={() => setCalcOpen(true)}
              className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm font-semibold text-stone-600 transition hover:bg-stone-100"
            >
              <Calculator size={20} /> <span className="flex-1">Rechner</span>
            </button>
          </nav>
          <div className="mt-auto space-y-3">
            <div className="flex flex-wrap gap-1.5 px-2">
              {members.map((m) => (
                <span key={m.id} className="inline-flex items-center gap-1.5 rounded-full bg-stone-100 py-0.5 pl-0.5 pr-2.5 text-xs font-medium text-stone-700">
                  <Avatar profile={m} size={22} /> {m.display_name}
                </span>
              ))}
            </div>
            <button onClick={() => setSettingsOpen(true)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold text-stone-600 hover:bg-stone-100">
              <Settings size={20} /> Einstellungen
            </button>
          </div>
        </aside>
      )}

      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col lg:max-w-5xl lg:px-6">
        <header className="sticky top-0 z-20 bg-stone-50/85 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-lg lg:pt-6">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-2xl font-extrabold tracking-tight text-stone-900 lg:text-3xl">{title}</h1>
              <p className="text-xs text-stone-500 lg:text-sm">
                {subtitle}
                {greeting && (
                  <span className="ml-2 inline-block rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700" data-testid="season-greeting">
                    {greeting}
                  </span>
                )}
              </p>
            </div>
            {!desktop && (
              <button onClick={() => setSettingsOpen(true)} className="flex items-center" aria-label="Einstellungen">
                <span className="flex -space-x-2">
                  {members.slice(0, 4).map((m) => (
                    <Avatar key={m.id} profile={m} size={30} ring />
                  ))}
                </span>
                <span className="ml-1 rounded-full p-2 text-stone-500 hover:bg-stone-200/60">
                  <Settings size={20} />
                </span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 space-y-4 px-4 pb-32 pt-1 lg:pb-12">
          {!online && (
            <div className="flex items-start gap-3 rounded-2xl bg-stone-200/70 px-4 py-3 text-sm text-stone-700" role="status">
              <CloudOff size={18} className="mt-0.5 shrink-0" />
              <span className="flex-1">
                <b>Offline.</b> Dein privater Wagen funktioniert weiter{pendingCount > 0 && ` (${pendingCount} ${pendingCount === 1 ? "Änderung wartet" : "Änderungen warten"})`}.
                {" "}Die Haushaltsliste zeigt den Stand von {lastSync ? new Date(lastSync).toLocaleString("de-DE", { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "zuletzt"}.
              </span>
              <button onClick={() => void refreshAll()} className="rounded-full p-1 text-stone-500 hover:bg-stone-300/60" aria-label="Erneut verbinden">
                <RefreshCw size={16} />
              </button>
            </div>
          )}
          {online && pendingCount > 0 && (
            <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800" role="status">
              <RefreshCw size={16} className="animate-spin" /> Offline-Änderungen werden hochgeladen …
            </div>
          )}
          {otherStatuses.length > 0 && tab !== "shared" && <ShopperBanners />}

          {tab === "shared" &&
            (desktop ? (
              <>
                <ShopperBanners />
                <div className="grid grid-cols-[minmax(0,1fr)_20rem] items-start gap-6">
                  <div className="space-y-4">
                    <QuickAdd scope="shared" />
                    <ItemList scope="shared" />
                  </div>
                  <div className="sticky top-28 space-y-4">
                    <ShopperControls />
                  </div>
                </div>
              </>
            ) : (
              <>
                <ShopperBanners />
                <ShopperControls />
                <QuickAdd scope="shared" />
                <ItemList scope="shared" />
              </>
            ))}
          {tab === "private" && (
            <div className="space-y-4 lg:max-w-2xl">
              <QuickAdd scope="private" />
              <ItemList scope="private" />
            </div>
          )}
          {tab === "offers" && <OffersView />}
          {tab === "history" && (
            <div className="lg:max-w-3xl">
              <HistoryView />
            </div>
          )}
        </main>
      </div>

      {!desktop && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200/70 bg-card/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg">
          <div className="mx-auto grid max-w-md grid-cols-5">
            {tabs.map((t) => navButton(t, "bottom"))}
            <button onClick={() => setCalcOpen(true)} className="relative flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold text-stone-400 transition">
              <span className="relative rounded-full px-4 py-1">
                <Calculator size={22} strokeWidth={2} />
              </span>
              Rechner
            </button>
          </div>
        </nav>
      )}

      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <CalculatorSheet open={calcOpen} onClose={() => setCalcOpen(false)} />
    </div>
  );
}
