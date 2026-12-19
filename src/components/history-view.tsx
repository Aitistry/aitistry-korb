"use client";

import { ChevronDown, History, Loader2, Lock, Plus, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { getCategory } from "@/lib/categories";
import { formatDateTime, formatEuro } from "@/lib/format";
import { errorMessage, getSupabase } from "@/lib/supabase";
import type { Trip, TripItem } from "@/lib/types";
import { useApp } from "./app-context";
import { Avatar } from "./ui";

/** Aktueller Monat als Zeitraum: "1.12.2026 bis 31.12.2026" */
function monthRange(now = new Date()) {
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const last = new Date(y, m, 0).getDate();
  return `1.${m}.${y} bis ${last}.${m}.${y}`;
}

export function HistoryView() {
  const { member, memberName, addItem, toast, household } = useApp();
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await getSupabase()
      .from("trips")
      .select("*, trip_items(*)")
      .order("completed_at", { ascending: false })
      .limit(50);
    if (error) {
      toast(errorMessage(error), "error");
      setTrips([]);
    } else setTrips(data as Trip[]);
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load, household?.id]);

  async function readd(trip: Trip, it: TripItem) {
    const row = await addItem({ scope: trip.scope, name: it.name, quantity: it.quantity, category: it.category, urgency: "normal" });
    if (row) toast(`„${it.name}“ wieder auf der ${trip.scope === "shared" ? "Haushaltsliste" : "privaten Liste"}`, "success");
  }

  if (!trips) {
    return (
      <div className="flex justify-center py-16 text-stone-400">
        <Loader2 className="animate-spin" />
      </div>
    );
  }

  if (trips.length === 0) {
    return (
      <div className="flex flex-col items-center px-6 py-14 text-center text-stone-400">
        <History size={44} strokeWidth={1.5} />
        <p className="mt-3 font-semibold text-stone-500">Noch keine Einkäufe</p>
        <p className="mt-1 text-sm">Hake Artikel ab und tippe auf „Einkauf abschließen“ – dann landen sie hier.</p>
      </div>
    );
  }

  const monthTotal = trips
    .filter((t) => t.scope === "shared" && new Date(t.completed_at).getMonth() === new Date().getMonth() && new Date(t.completed_at).getFullYear() === new Date().getFullYear())
    .reduce((sum, t) => sum + Number(t.total_amount ?? 0), 0);

  return (
    <div className="space-y-3">
      {monthTotal > 0 && (
        <div className="rounded-3xl bg-gradient-to-br from-ink to-ink-2 p-4 text-white">
          <p className="text-xs font-semibold text-white/70">Haushalt vom {monthRange()}</p>
          <p className="text-2xl font-extrabold">{formatEuro(monthTotal)}</p>
        </div>
      )}
      {trips.map((t) => {
        const open = openId === t.id;
        return (
          <article key={t.id} className="overflow-hidden rounded-3xl bg-card shadow-sm ring-1 ring-stone-200/60">
            <button onClick={() => setOpenId(open ? null : t.id)} className="flex w-full items-center gap-3 p-4 text-left">
              <Avatar profile={member(t.user_id)} name={memberName(t.user_id)} size={36} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-stone-900">
                  {t.store ?? "Einkauf"} <span className="font-normal text-stone-400">· {t.item_count} Artikel</span>
                </p>
                <p className="flex items-center gap-1 text-xs text-stone-500">
                  {t.scope === "shared" ? <Users size={12} /> : <Lock size={12} />}
                  {memberName(t.user_id)} · {formatDateTime(t.completed_at)}
                </p>
              </div>
              {t.total_amount != null && <span className="font-bold text-stone-900">{formatEuro(t.total_amount)}</span>}
              <ChevronDown size={18} className={`text-stone-400 transition ${open ? "rotate-180" : ""}`} />
            </button>
            {open && (
              <ul className="divide-y divide-stone-100 border-t border-stone-100">
                {(t.trip_items ?? []).map((it) => (
                  <li key={it.id} className="flex items-center gap-3 px-4 py-2">
                    <span>{getCategory(it.category).emoji}</span>
                    <span className="flex-1 text-sm text-stone-700">
                      {it.name}
                      {it.quantity && <span className="ml-1.5 text-stone-400">{it.quantity}</span>}
                      {t.scope === "shared" && it.added_by && <span className="ml-1.5 text-xs text-stone-400">· {memberName(it.added_by)}</span>}
                    </span>
                    <button onClick={() => readd(t, it)} className="flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700" aria-label={`${it.name} wieder hinzufügen`}>
                      <Plus size={12} /> Nochmal
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </article>
        );
      })}
    </div>
  );
}
