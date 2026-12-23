export interface Store {
  name: string;
  emoji: string;
  /** Startseite des Ladens; dort sind die aktuellen Prospekte verlinkt. */
  url: string;
}

/** Häufige Läden in Deutschland/Österreich. Frei erweiterbar. */
export const STORES: Store[] = [
  { name: "Lidl", emoji: "🟡", url: "https://www.lidl.de" },
  { name: "Aldi", emoji: "🔵", url: "https://www.aldi-sued.de" },
  { name: "Rewe", emoji: "🔴", url: "https://www.rewe.de" },
  { name: "Edeka", emoji: "🟨", url: "https://www.edeka.de" },
  { name: "Kaufland", emoji: "🟥", url: "https://www.kaufland.de" },
  { name: "Globus", emoji: "🌐", url: "https://www.globus.de" },
  { name: "Penny", emoji: "🟠", url: "https://www.penny.de" },
  { name: "Netto", emoji: "🟡", url: "https://www.netto-online.de" },
  { name: "dm", emoji: "🧴", url: "https://www.dm.de" },
  { name: "Rossmann", emoji: "🧴", url: "https://www.rossmann.de" },
  { name: "Wochenmarkt", emoji: "🧺", url: "" },
];
