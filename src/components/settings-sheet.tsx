"use client";

import { Bell, BellOff, Check, Copy, Download, KeyRound, Loader2, LogOut, MapPin, Monitor, Moon, Share2, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { LOCATE_MESSAGES, LocateFailure, getPosition, locationEnabled, locationSupported, setLocationEnabled } from "@/lib/locate";
import { disableNotifications, enableNotifications, isDesktopApp, isPushConfigured } from "@/lib/push";
import { errorMessage } from "@/lib/supabase";
import { isWinterSeason, setSnowEnabled, snowEnabled } from "@/lib/season";
import { getThemePref, setThemePref, type ThemePref } from "@/lib/theme";
import { useApp } from "./app-context";
import { Avatar, Field, Sheet, inputClass, primaryButton, secondaryButton } from "./ui";

const COLORS = ["#10b981", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316", "#57534e"];

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function SettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Einstellungen">
      {open && <SettingsContent onClose={onClose} />}
    </Sheet>
  );
}

function SettingsContent({ onClose }: { onClose: () => void }) {
  const { profile, household, members, updateProfile, renameHousehold, leaveHousehold, signOut, pushActive, setPushActive, toast, userId } = useApp();
  const [name, setName] = useState(profile?.display_name ?? "");
  const [householdName, setHouseholdName] = useState(household?.name ?? "");
  const [copied, setCopied] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [standalone, setStandalone] = useState(false);

  useEffect(() => {
    setPermission("Notification" in window ? Notification.permission : "unsupported");
    setStandalone(window.matchMedia("(display-mode: standalone)").matches);
    setInstallEvent((window as unknown as { __korbInstall?: BeforeInstallPromptEvent }).__korbInstall ?? null);
  }, []);

  const inviteLink = household ? `${typeof window !== "undefined" ? window.location.origin : ""}/?join=${household.invite_code}` : "";

  async function share() {
    if (!household) return;
    const text = `Komm in unseren Haushalt „${household.name}“ bei Korb! Code: ${household.invite_code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Korb – Einladung", text, url: inviteLink });
        return;
      } catch {
        /* abgebrochen → kopieren */
      }
    }
    await navigator.clipboard.writeText(`${text}\n${inviteLink}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function toggleNotifications() {
    try {
      if (pushActive) {
        await disableNotifications();
        setPushActive(false);
        toast("Push-Benachrichtigungen deaktiviert");
        return;
      }
      const result = await enableNotifications();
      setPermission("Notification" in window ? Notification.permission : "unsupported");
      if (result === "push") {
        setPushActive(true);
        toast("Push aktiv – du wirst auch bei geschlossener App benachrichtigt 🔔", "success");
      } else if (result === "local") {
        toast("Hinweise aktiv, solange die App geöffnet ist.", "success");
      } else {
        toast("Benachrichtigungen wurden im Browser blockiert.", "warning");
      }
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  }

  const isIos = typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500">Profil</h3>
        <Field label="Dein Name">
          <input
            className={inputClass}
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name.trim() !== profile?.display_name && updateProfile({ display_name: name.trim() })}
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          {COLORS.map((c) => (
            <button
              key={c}
              onClick={() => updateProfile({ color: c })}
              className="flex h-9 w-9 items-center justify-center rounded-full text-white"
              style={{ background: c }}
              aria-label={`Farbe ${c}`}
            >
              {profile?.color === c && <Check size={18} strokeWidth={3} />}
            </button>
          ))}
        </div>
      </section>

      {household && (
        <section className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500">Haushalt</h3>
          <Field label="Name">
            <input
              className={inputClass}
              value={householdName}
              maxLength={60}
              onChange={(e) => setHouseholdName(e.target.value)}
              onBlur={() => householdName.trim() && householdName.trim() !== household.name && renameHousehold(householdName.trim())}
            />
          </Field>
          <div className="rounded-3xl bg-emerald-50 p-4">
            <p className="text-sm text-emerald-900">Einladungscode</p>
            <div className="mt-1 flex items-center gap-3">
              <span className="flex-1 font-mono text-3xl font-bold tracking-[0.3em] text-emerald-900">{household.invite_code}</span>
              <button onClick={share} className="flex items-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white">
                {copied ? <Copy size={16} /> : <Share2 size={16} />} {copied ? "Kopiert" : "Einladen"}
              </button>
            </div>
          </div>
          <ul className="space-y-2">
            {members.map((m) => (
              <li key={m.id} className="flex items-center gap-3">
                <Avatar profile={m} size={32} />
                <span className="font-medium">
                  {m.display_name}
                  {m.id === userId && <span className="text-stone-400"> (du)</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ChangePassword />

      <ThemeSwitch />

      <LocationSwitch />

      <section className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500">Benachrichtigungen & App</h3>
        <button onClick={toggleNotifications} className={`${secondaryButton} w-full justify-start`} disabled={permission === "unsupported"}>
          {pushActive ? <BellOff size={18} /> : <Bell size={18} />}
          {permission === "unsupported"
            ? "Benachrichtigungen nicht unterstützt"
            : pushActive
              ? "Push-Benachrichtigungen ausschalten"
              : permission === "granted" && !isPushConfigured()
                ? "Hinweise sind aktiv (solange die App offen ist)"
                : "Benachrichtigungen einschalten"}
        </button>
        {isIos && !standalone && (
          <p className="rounded-2xl bg-stone-100 p-3 text-sm text-stone-600">
            <b>iPhone:</b> Tippe in Safari auf <b>Teilen → Zum Home-Bildschirm</b>. Benachrichtigungen funktionieren auf iOS nur in der installierten App.
          </p>
        )}
        {installEvent && !standalone && (
          <button
            onClick={async () => {
              await installEvent.prompt();
              setInstallEvent(null);
            }}
            className={`${secondaryButton} w-full justify-start`}
          >
            <Download size={18} /> App auf dem Startbildschirm installieren
          </button>
        )}
      </section>

      <section className="flex flex-col gap-2 border-t border-stone-100 pt-4">
        {household && (
          <button
            onClick={async () => {
              if (!confirm(`Haushalt „${household.name}“ wirklich verlassen? Die gemeinsame Liste ist danach für dich nicht mehr sichtbar.`)) return;
              onClose();
              await leaveHousehold();
            }}
            className="rounded-2xl px-4 py-3 text-left font-semibold text-red-600 hover:bg-red-50"
          >
            Haushalt verlassen
          </button>
        )}
        <button onClick={signOut} className="flex items-center gap-2 rounded-2xl px-4 py-3 text-left font-semibold text-stone-600 hover:bg-stone-50">
          <LogOut size={18} /> Abmelden
        </button>
      </section>
    </div>
  );
}

function ThemeSwitch() {
  const [pref, setPref] = useState<ThemePref>("system");
  const [winter, setWinter] = useState(false);
  const [snow, setSnow] = useState(true);
  useEffect(() => {
    setPref(getThemePref());
    setWinter(isWinterSeason());
    setSnow(snowEnabled());
  }, []);
  const options: { id: ThemePref; label: string; icon: typeof Sun }[] = [
    { id: "system", label: "Automatisch", icon: Monitor },
    { id: "light", label: "Hell", icon: Sun },
    { id: "dark", label: "Dunkel", icon: Moon },
  ];
  return (
    <section className="space-y-3">
      <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500">Darstellung</h3>
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-stone-100 p-1" role="radiogroup" aria-label="Darstellung">
        {options.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="radio"
            aria-checked={pref === id}
            onClick={() => {
              setPref(id);
              setThemePref(id);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-sm font-semibold transition ${
              pref === id ? "bg-card text-stone-900 shadow-sm" : "text-stone-500"
            }`}
          >
            <Icon size={16} className="shrink-0" /> {label}
          </button>
        ))}
      </div>
      {pref === "system" && <p className="text-xs text-stone-400">Folgt der Einstellung von Windows bzw. deinem Handy.</p>}
      {winter && (
        <button
          role="switch"
          aria-checked={snow}
          onClick={() => {
            setSnow(!snow);
            setSnowEnabled(!snow);
          }}
          className="flex w-full items-center gap-3 rounded-2xl bg-stone-100 p-3 text-left"
        >
          <span className="text-lg">❄️</span>
          <span className="flex-1">
            <span className="block font-semibold text-stone-900">Schneeflocken</span>
            <span className="block text-xs text-stone-500">Winter-Deko bis 1. Februar</span>
          </span>
          <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${snow ? "bg-emerald-600" : "bg-stone-300"}`}>
            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${snow ? "left-6" : "left-1"}`} />
          </span>
        </button>
      )}
    </section>
  );
}

/** Laden automatisch erkennen – standardmäßig aus, jede Person entscheidet auf ihrem Gerät selbst. */
function LocationSwitch() {
  const { toast } = useApp();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [available, setAvailable] = useState(true);
  useEffect(() => {
    setOn(locationEnabled());
    // Am PC (Windows-App) ergibt das keinen Sinn – dort geht niemand damit einkaufen
    setAvailable(locationSupported() && !isDesktopApp());
  }, []);
  if (!available) return null;

  async function toggle() {
    if (on) {
      setLocationEnabled(false);
      setOn(false);
      return;
    }
    setBusy(true);
    try {
      // Fragt beim ersten Mal nach der Erlaubnis
      await getPosition();
      setLocationEnabled(true);
      setOn(true);
      toast("Standort an – beim Einkaufen erkennt Korb jetzt den Laden.", "success");
    } catch (err) {
      const reason = err instanceof LocateFailure ? err.reason : "unavailable";
      if (reason === "denied") toast(LOCATE_MESSAGES.denied, "error");
      else {
        // Erlaubnis da, nur gerade kein Signal (z. B. drinnen) – trotzdem einschalten
        setLocationEnabled(true);
        setOn(true);
        toast("Standort an. Gerade gibt es kein Signal – beim Einkaufen versucht Korb es erneut.", "success");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3">
      <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500">Standort</h3>
      <button
        role="switch"
        aria-checked={on}
        onClick={toggle}
        disabled={busy}
        className="flex w-full items-center gap-3 rounded-2xl bg-stone-100 p-3 text-left"
      >
        <MapPin size={20} className={`shrink-0 ${on ? "text-emerald-600" : "text-stone-400"}`} />
        <span className="flex-1">
          <span className="block font-semibold text-stone-900">Laden automatisch erkennen</span>
          <span className="block text-xs text-stone-500">Bei „Ich bin jetzt im Laden“ steht dann dabei, in welchem Laden du bist.</span>
        </span>
        {busy ? (
          <Loader2 size={20} className="animate-spin text-stone-400" />
        ) : (
          <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-emerald-600" : "bg-stone-300"}`}>
            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-1"}`} />
          </span>
        )}
      </button>
      <p className="text-xs text-stone-400">
        Dein Standort wird nur in diesem Moment auf deinem Gerät verwendet und nirgends gespeichert. Der Haushalt sieht nur den Namen des Ladens. Für die
        Suche nach Läden in der Nähe fragt Korb kurz bei OpenStreetMap nach.
      </p>
    </section>
  );
}

function ChangePassword() {
  const { changePassword, session } = useApp();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const mismatch = repeat.length > 0 && password !== repeat;

  async function save() {
    if (password.length < 6 || password !== repeat) return;
    setBusy(true);
    const ok = await changePassword(password);
    setBusy(false);
    if (ok) {
      setPassword("");
      setRepeat("");
      setOpen(false);
    }
  }

  return (
    <section className="space-y-3">
      <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500">Konto</h3>
      {session?.user.email && <p className="text-sm text-stone-500">Angemeldet als {session.user.email}</p>}
      {!open ? (
        <button onClick={() => setOpen(true)} className={`${secondaryButton} w-full justify-start`}>
          <KeyRound size={18} /> Passwort ändern
        </button>
      ) : (
        <div className="space-y-3 rounded-3xl bg-stone-50 p-4">
          <Field label="Neues Passwort">
            <input className={inputClass} type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} autoComplete="new-password" placeholder="mind. 6 Zeichen" />
          </Field>
          <Field label="Passwort wiederholen">
            <input className={inputClass} type="password" value={repeat} onChange={(e) => setRepeat(e.target.value)} minLength={6} autoComplete="new-password" />
          </Field>
          {mismatch && <p className="text-sm text-red-600">Die Passwörter stimmen nicht überein.</p>}
          <div className="flex gap-2">
            <button onClick={() => setOpen(false)} className={`${secondaryButton} flex-1`}>
              Abbrechen
            </button>
            <button onClick={save} disabled={busy || password.length < 6 || password !== repeat} className={`${primaryButton} flex-1`}>
              Speichern
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
