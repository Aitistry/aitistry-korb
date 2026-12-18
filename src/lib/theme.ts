/** Darstellung: folgt dem System (Windows/Handy) oder fest hell/dunkel. */
export type ThemePref = "system" | "light" | "dark";
export const THEME_KEY = "korb.theme";

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

export function setThemePref(pref: ThemePref) {
  try {
    if (pref === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, pref);
  } catch {}
  applyTheme();
}

export function applyTheme() {
  const pref = getThemePref();
  const dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

/**
 * Läuft vor dem ersten Zeichnen (im <head>), damit die Seite nicht kurz hell aufblitzt,
 * und folgt danach Änderungen der System-Einstellung.
 */
export const THEME_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_KEY)};var m=window.matchMedia("(prefers-color-scheme: dark)");function a(){var p=localStorage.getItem(k);var d=p==="dark"||(p!=="light"&&m.matches);document.documentElement.classList.toggle("dark",d);}a();m.addEventListener("change",a);window.addEventListener("storage",function(e){if(e.key===k)a();});}catch(e){}})();`;
