"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { isSupabaseConfigured } from "@/lib/supabase";
import { AppProvider, useApp } from "./app-context";
import { AuthScreen, Logo, ResetPasswordScreen } from "./auth-screen";
import { HouseholdSetup, JOIN_CODE_KEY } from "./household-setup";
import { MainScreen } from "./main-screen";
import { Snowfall } from "./snowfall";
import { Toasts } from "./ui";

export function App() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    // Einladungslink merken, bis der Nutzer angemeldet ist
    const join = new URLSearchParams(window.location.search).get("join");
    if (join) sessionStorage.setItem(JOIN_CODE_KEY, join.toUpperCase());
  }, []);

  if (!mounted) return <Splash />;
  if (!isSupabaseConfigured()) return <NotConfigured />;
  return (
    <AppProvider>
      <Gate />
      <Toasts />
      <Snowfall />
    </AppProvider>
  );
}

function Gate() {
  const { ready, session, profile, signOut, recovery } = useApp();
  // Über den "Passwort zurücksetzen"-Link gekommen: zuerst neues Passwort festlegen
  if (recovery && session) return <ResetPasswordScreen />;
  if (!ready || (session && !profile)) return <Splash onEscape={session ? signOut : undefined} />;
  if (!session) return <AuthScreen />;
  if (!profile?.household_id) return <HouseholdSetup />;
  return <MainScreen />;
}

function Splash({ onEscape }: { onEscape?: () => void }) {
  // Falls das Profil nicht geladen werden kann: nach einigen Sekunden einen Ausweg anbieten
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4">
      <Logo size={64} />
      <Loader2 className="animate-spin text-stone-400" />
      {slow && onEscape && (
        <button onClick={onEscape} className="text-sm text-stone-500 underline">
          Dauert zu lange? Abmelden
        </button>
      )}
    </div>
  );
}

function NotConfigured() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
      <Logo />
      <h1 className="text-2xl font-extrabold">Fast startklar</h1>
      <p className="text-stone-600">
        Es fehlen die Supabase-Zugangsdaten. Lege eine Datei <code className="rounded bg-stone-200 px-1">.env.local</code> an (Vorlage:{" "}
        <code className="rounded bg-stone-200 px-1">.env.example</code>) und starte den Server neu:
      </p>
      <pre className="overflow-x-auto rounded-2xl bg-ink p-4 text-sm text-stone-100">
        {`NEXT_PUBLIC_SUPABASE_URL=https://xyz.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...`}
      </pre>
      <p className="text-sm text-stone-500">Die Schritt-für-Schritt-Anleitung steht in der README.</p>
    </main>
  );
}
