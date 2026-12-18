let ctx: AudioContext | null = null;

/** Kurzer Zwei-Ton-Signalton (ohne Audiodatei). */
export function playChime() {
  if (typeof window === "undefined") return;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
    const now = ctx.currentTime;
    [880, 1320].forEach((freq, i) => {
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const t = now + i * 0.16;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(gain).connect(ctx!.destination);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  } catch {
    /* Audio nicht verfügbar */
  }
}

/** Audio muss nach einer Nutzer-Geste freigeschaltet werden (iOS/Chrome-Autoplay-Regeln). */
export function unlockAudio() {
  if (typeof window === "undefined") return;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    /* ignorieren */
  }
}

export function vibrate(pattern: number | number[] = [120, 60, 120]) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch {
      /* ignorieren */
    }
  }
}

/** Lokale Benachrichtigung über den Service Worker (wenn die App im Hintergrund offen ist). */
export async function showLocalNotification(title: string, body: string, tag?: string) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    // Windows-App: Hinweise direkt über Windows (Service-Worker-Hinweise gibt es dort nicht)
    const desktop = /KorbDesktop|Electron/.test(navigator.userAgent);
    const reg = desktop ? null : await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(title, { body, tag, icon: "/icons/icon-192.png", badge: "/icons/badge-96.png" });
    else new Notification(title, { body, tag, icon: "/icons/icon-192.png" });
  } catch {
    /* ignorieren */
  }
}
