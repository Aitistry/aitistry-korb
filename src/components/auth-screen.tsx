"use client";

import { Loader2, Mail } from "lucide-react";
import { useState, type FormEvent } from "react";
import { errorMessage, getSupabase } from "@/lib/supabase";
import { Field, inputClass, primaryButton } from "./ui";

export function Logo({ size = 56 }: { size?: number }) {
  return (
    <div
      className="flex items-center justify-center rounded-[28%] bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-600/30"
      style={{ width: size, height: size, fontSize: size * 0.5 }}
    >
      🛒
    </div>
  );
}

export function AuthScreen() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmSent, setConfirmSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const sb = getSupabase();
    try {
      if (mode === "login") {
        const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else {
        const { data, error } = await sb.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: name.trim() }, emailRedirectTo: window.location.origin + window.location.search },
        });
        if (error) throw error;
        if (!data.session) setConfirmSent(true);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (confirmSent) {
    return (
      <Shell>
        <div className="rounded-3xl bg-white p-6 text-center shadow-sm">
          <Mail className="mx-auto mb-3 text-emerald-600" size={40} />
          <h2 className="mb-2 text-xl font-bold">Fast geschafft!</h2>
          <p className="text-stone-600">
            Wir haben dir eine E-Mail an <b>{email}</b> geschickt. Tippe auf den Link darin, um dein Konto zu bestätigen.
          </p>
          <button className="mt-5 text-sm font-semibold text-emerald-700" onClick={() => { setConfirmSent(false); setMode("login"); }}>
            Zurück zur Anmeldung
          </button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <form onSubmit={submit} className="space-y-4 rounded-3xl bg-white p-6 shadow-sm">
        <div className="grid grid-cols-2 rounded-2xl bg-stone-100 p-1 text-sm font-semibold">
          {(["login", "register"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-xl py-2 transition ${mode === m ? "bg-white text-stone-900 shadow-sm" : "text-stone-500"}`}
            >
              {m === "login" ? "Anmelden" : "Registrieren"}
            </button>
          ))}
        </div>

        {mode === "register" && (
          <Field label="Dein Name" hint="So sehen dich die anderen im Haushalt.">
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} placeholder="z. B. Lukas" autoComplete="given-name" />
          </Field>
        )}
        <Field label="E-Mail">
          <input className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="du@beispiel.de" />
        </Field>
        <Field label="Passwort">
          <input
            className={inputClass}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            placeholder="mind. 6 Zeichen"
          />
        </Field>

        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <button className={`${primaryButton} w-full`} disabled={busy}>
          {busy && <Loader2 className="animate-spin" size={18} />}
          {mode === "login" ? "Anmelden" : "Konto erstellen"}
        </button>
      </form>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8 flex flex-col items-center text-center">
        <Logo />
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-stone-900">Korb</h1>
        <p className="mt-1 text-stone-500">Der gemeinsame Einkaufswagen für euren Haushalt.</p>
      </div>
      {children}
    </main>
  );
}
