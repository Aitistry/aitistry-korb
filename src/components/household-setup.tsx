"use client";

import { Home, Loader2, LogOut, Users } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useApp } from "./app-context";
import { Logo } from "./auth-screen";
import { inputClass, primaryButton, secondaryButton } from "./ui";

export const JOIN_CODE_KEY = "korb.join";

export function HouseholdSetup() {
  const { profile, createHousehold, joinHousehold, signOut } = useApp();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"create" | "join" | null>(null);

  // Einladungslink (?join=CODE) vorbelegen
  useEffect(() => {
    const stored = sessionStorage.getItem(JOIN_CODE_KEY);
    if (stored) setCode(stored);
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setBusy("create");
    await createHousehold(name.trim() || `Haushalt ${profile?.display_name ?? ""}`.trim());
    setBusy(null);
  }

  async function onJoin(e: FormEvent) {
    e.preventDefault();
    setBusy("join");
    await joinHousehold(code.trim());
    sessionStorage.removeItem(JOIN_CODE_KEY);
    setBusy(null);
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-5 px-5 py-10">
      <div className="flex flex-col items-center text-center">
        <Logo size={48} />
        <h1 className="mt-4 text-2xl font-extrabold text-stone-900">Hallo {profile?.display_name}! 👋</h1>
        <p className="mt-1 text-stone-500">Gründe einen Haushalt oder tritt einem bei, um gemeinsam einzukaufen.</p>
      </div>

      <form onSubmit={onJoin} className={`space-y-3 rounded-3xl bg-white p-5 shadow-sm ${code ? "ring-2 ring-emerald-500" : ""}`}>
        <div className="flex items-center gap-2 font-bold text-stone-900">
          <Users size={20} className="text-emerald-600" /> Mit Einladungscode beitreten
        </div>
        <input
          className={`${inputClass} text-center font-mono text-xl tracking-[0.4em] uppercase`}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="ABC123"
          maxLength={6}
          required
          autoCapitalize="characters"
        />
        <button className={`${primaryButton} w-full`} disabled={busy !== null || code.trim().length < 6}>
          {busy === "join" && <Loader2 className="animate-spin" size={18} />} Beitreten
        </button>
      </form>

      <div className="text-center text-sm text-stone-400">oder</div>

      <form onSubmit={onCreate} className="space-y-3 rounded-3xl bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2 font-bold text-stone-900">
          <Home size={20} className="text-emerald-600" /> Neuen Haushalt gründen
        </div>
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Familie Müller / WG Bergstraße" maxLength={60} />
        <button className={`${secondaryButton} w-full`} disabled={busy !== null}>
          {busy === "create" && <Loader2 className="animate-spin" size={18} />} Haushalt gründen
        </button>
      </form>

      <button onClick={signOut} className="mx-auto flex items-center gap-1.5 text-sm text-stone-500">
        <LogOut size={14} /> Abmelden
      </button>
    </main>
  );
}
