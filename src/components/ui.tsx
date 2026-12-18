"use client";

import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { initials } from "@/lib/format";
import type { Profile } from "@/lib/types";
import { useApp } from "./app-context";

export function Avatar({ profile, name, size = 28, ring = false }: { profile?: Profile; name?: string; size?: number; ring?: boolean }) {
  const label = profile?.display_name ?? name ?? "?";
  return (
    <span
      title={label}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${ring ? "ring-2 ring-card" : ""}`}
      style={{ width: size, height: size, fontSize: size * 0.4, background: profile?.color ?? "#a8a29e" }}
    >
      {initials(label)}
    </span>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Schließen" className="animate-fade-in absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="animate-slide-up relative max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-card px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl sm:rounded-3xl">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-stone-200 sm:hidden" />
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-stone-900">{title}</h2>
          <button onClick={onClose} className="rounded-full p-2 text-stone-500 hover:bg-stone-100" aria-label="Schließen">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Toasts() {
  const { toasts, dismissToast } = useApp();
  const tones = {
    info: "bg-ink text-white",
    success: "bg-emerald-600 text-white",
    warning: "bg-amber-400 text-amber-950",
    error: "bg-red-600 text-white",
  } as const;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:left-64">
      {toasts.map((t) => (
        <button
          key={t.id}
          onClick={() => dismissToast(t.id)}
          className={`animate-slide-up pointer-events-auto w-full max-w-md rounded-2xl px-4 py-3 text-left text-sm font-medium shadow-lg ${tones[t.tone]}`}
        >
          {t.text}
        </button>
      ))}
    </div>
  );
}

/** Formularfeld. `group` für Felder mit Buttons (Chips): ein <label> würde sonst Taps auf den ersten Button umleiten. */
export function Field({ label, children, hint, group = false }: { label: string; children: ReactNode; hint?: string; group?: boolean }) {
  const Tag = group ? "div" : "label";
  return (
    <Tag className="block" {...(group ? { role: "group", "aria-label": label } : {})}>
      <span className="mb-1.5 block text-sm font-medium text-stone-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-stone-400">{hint}</span>}
    </Tag>
  );
}

export const inputClass =
  "w-full rounded-2xl border border-stone-200 bg-card px-4 py-3 text-base text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15";

export const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 font-semibold text-white shadow-sm shadow-emerald-600/20 transition active:scale-[0.98] hover:bg-emerald-700 disabled:opacity-50";

export const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-card px-5 py-3 font-semibold text-stone-700 transition active:scale-[0.98] hover:bg-stone-50 disabled:opacity-50";

export function Chip({ active, onClick, children, className = "" }: { active?: boolean; onClick?: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition active:scale-95 ${
        active ? "border-emerald-600 bg-emerald-600 text-white" : "border-stone-200 bg-card text-stone-700 hover:bg-stone-50"
      } ${className}`}
    >
      {children}
    </button>
  );
}
