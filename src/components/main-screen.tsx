"use client";

import { History, Home, Lock, Settings, Tag } from "lucide-react";
import { useEffect, useState } from "react";
import { useApp } from "./app-context";
import { HistoryView } from "./history-view";
import { ItemList } from "./item-list";
import { OffersView } from "./offers-view";
import { QuickAdd } from "./quick-add";
import { SettingsSheet } from "./settings-sheet";
import { ShopperBanners, ShopperControls } from "./shopper-status";
import { Avatar } from "./ui";

type Tab = "shared" | "private" | "offers" | "history";
const TAB_KEY = "korb.tab";

export function MainScreen() {
  const { household, members, items, otherStatuses } = useApp();
  const [tab, setTab] = useState<Tab>("shared");
  const [settingsOpen, setSettingsOpen] = useState(false);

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

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col">
      <header className="sticky top-0 z-20 bg-stone-50/85 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-lg">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-extrabold tracking-tight text-stone-900">{title}</h1>
            <p className="text-xs text-stone-500">{subtitle}</p>
          </div>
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
        </div>
      </header>

      <main className="flex-1 space-y-4 px-4 pb-32 pt-1">
        {otherStatuses.length > 0 && tab !== "shared" && <ShopperBanners />}

        {tab === "shared" && (
          <>
            <ShopperBanners />
            <ShopperControls />
            <QuickAdd scope="shared" />
            <ItemList scope="shared" />
          </>
        )}
        {tab === "private" && (
          <>
            <QuickAdd scope="private" />
            <ItemList scope="private" />
          </>
        )}
        {tab === "offers" && <OffersView />}
        {tab === "history" && <HistoryView />}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200/70 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg">
        <div className="mx-auto grid max-w-md grid-cols-4">
          {tabs.map(({ id, label, icon: Icon, badge }) => {
            const active = tab === id;
            const live = id === "shared" && otherStatuses.some((s) => s.state === "in_store");
            return (
              <button key={id} onClick={() => switchTab(id)} className={`relative flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold transition ${active ? "text-emerald-700" : "text-stone-400"}`}>
                <span className={`relative rounded-full px-4 py-1 transition ${active ? "bg-emerald-100" : ""}`}>
                  <Icon size={22} strokeWidth={active ? 2.4 : 2} />
                  {!!badge && (
                    <span className="absolute -right-0.5 -top-1 min-w-[18px] rounded-full bg-stone-900 px-1 text-center text-[10px] leading-[18px] text-white">{badge}</span>
                  )}
                  {live && <span className="absolute -left-0.5 -top-0.5 h-2.5 w-2.5 animate-ping rounded-full bg-emerald-500" />}
                </span>
                {label}
              </button>
            );
          })}
        </div>
      </nav>

      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
