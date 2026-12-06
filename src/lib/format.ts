const rtf = new Intl.RelativeTimeFormat("de", { numeric: "auto" });

export function timeAgo(iso: string, now = Date.now()) {
  const diff = (new Date(iso).getTime() - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return "gerade eben";
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 7 * 86400) return rtf.format(Math.round(diff / 86400), "day");
  return new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
}

export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const eur = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
export function formatEuro(v: number | null | undefined) {
  return v == null ? "–" : eur.format(Number(v));
}

/** "2,49" / "2.49" → 2.49 */
export function parseEuro(s: string): number | null {
  const v = Number(s.replace(/[€\s]/g, "").replace(",", "."));
  return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function todayIso() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/** "gerade eben" / "seit 12 Min." / "seit 1 Std. 5 Min." */
export function sinceLabel(iso: string, now = Date.now()) {
  const min = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (min < 1) return "gerade eben";
  if (min < 60) return `seit ${min} Min.`;
  const h = Math.floor(min / 60);
  return `seit ${h} Std.${min % 60 ? ` ${min % 60} Min.` : ""}`;
}
