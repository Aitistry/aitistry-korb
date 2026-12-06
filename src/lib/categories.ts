export interface Category {
  id: string;
  label: string;
  emoji: string;
  /** Tailwind-Klassen für Chips */
  tone: string;
}

/** Reihenfolge = typischer Laufweg durch den Supermarkt. */
export const CATEGORIES: Category[] = [
  { id: "obst_gemuese", label: "Obst & Gemüse", emoji: "🥦", tone: "bg-lime-100 text-lime-800" },
  { id: "backwaren", label: "Backwaren", emoji: "🥖", tone: "bg-amber-100 text-amber-800" },
  { id: "kuehlregal", label: "Kühlregal", emoji: "🧀", tone: "bg-sky-100 text-sky-800" },
  { id: "tiefkuehl", label: "Tiefkühl", emoji: "🧊", tone: "bg-cyan-100 text-cyan-800" },
  { id: "vorrat", label: "Vorrat & Konserven", emoji: "🥫", tone: "bg-orange-100 text-orange-800" },
  { id: "suesses", label: "Süßes & Snacks", emoji: "🍫", tone: "bg-pink-100 text-pink-800" },
  { id: "getraenke", label: "Getränke", emoji: "🥤", tone: "bg-blue-100 text-blue-800" },
  { id: "haushalt", label: "Haushalt & Drogerie", emoji: "🧻", tone: "bg-violet-100 text-violet-800" },
  { id: "sonstiges", label: "Sonstiges", emoji: "🛍️", tone: "bg-stone-200 text-stone-700" },
];

const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

export function getCategory(id: string): Category {
  return BY_ID.get(id) ?? BY_ID.get("sonstiges")!;
}

export function categoryOrder(id: string) {
  const i = CATEGORIES.findIndex((c) => c.id === id);
  return i === -1 ? CATEGORIES.length : i;
}

/** Schlagwörter (klein, ohne Umlaute). Treffer = Wortanfang oder Teilwort. */
const KEYWORDS: Record<string, string[]> = {
  obst_gemuese: [
    "apfel", "aepfel", "banane", "birne", "orange", "mandarine", "zitrone", "limette", "traube", "erdbeer",
    "himbeer", "heidelbeer", "blaubeer", "beere", "kiwi", "mango", "ananas", "melone", "pfirsich", "nektarine",
    "pflaume", "kirsch", "avocado", "tomate", "gurke", "paprika", "zucchini", "aubergine", "karotte", "moehre",
    "kartoffel", "zwiebel", "knoblauch", "lauch", "porree", "salat", "rucola", "spinat", "brokkoli", "blumenkohl",
    "kohl", "kohlrabi", "sellerie", "pilz", "champignon", "ingwer", "kraeuter", "petersilie", "basilikum",
    "schnittlauch", "radieschen", "spargel", "mais", "fenchel", "kuerbis", "suesskartoffel", "obst", "gemuese",
  ],
  backwaren: [
    "brot", "broetchen", "semmel", "toast", "baguette", "croissant", "brezel", "laugen", "kuchen", "wraps",
    "tortilla", "knaeckebrot", "zwieback", "ciabatta", "fladenbrot",
  ],
  kuehlregal: [
    "milch", "butter", "kaese", "joghurt", "jogurt", "quark", "sahne", "schmand", "creme fraiche", "frischkaese",
    "mozzarella", "feta", "gouda", "parmesan", "eier", "ei ", "wurst", "schinken", "salami", "aufschnitt",
    "hack", "fleisch", "haehnchen", "huhn", "pute", "steak", "schnitzel", "lachs", "fisch", "garnelen", "tofu",
    "margarine", "pudding", "skyr", "buttermilch", "kefir", "speck", "bacon", "wiener", "wuerstchen", "hummus",
    "pesto", "teig", "hefe",
  ],
  tiefkuehl: ["tk ", "tk-", "tiefkuehl", "pizza", "pommes", "eis", "eiswuerfel", "fischstaebchen", "spinat tk", "gefrier"],
  vorrat: [
    "nudeln", "pasta", "spaghetti", "reis", "mehl", "zucker", "salz", "pfeffer", "gewuerz", "oel", "olivenoel",
    "essig", "senf", "ketchup", "mayo", "dose", "konserve", "bohnen", "linsen", "kichererbsen", "tomatenmark",
    "passierte", "sosse", "sauce", "bruehe", "muesli", "haferflocken", "cornflakes", "marmelade", "honig",
    "nutella", "erdnussbutter", "kaffee", "tee", "kakao", "backpulver", "vanillezucker", "thunfisch", "suppe",
  ],
  suesses: [
    "schokolade", "schoko", "chips", "gummibaerchen", "keks", "cookies", "bonbon", "kaugummi", "nuesse",
    "erdnuesse", "popcorn", "riegel", "salzstangen", "cracker", "praline", "suessigkeit",
  ],
  getraenke: [
    "wasser", "sprudel", "saft", "cola", "limo", "bier", "wein", "sekt", "prosecco", "spezi", "eistee", "mate",
    "schorle", "energy", "smoothie", "hafermilch", "sojamilch", "mandelmilch", "getraenk", "kiste",
  ],
  haushalt: [
    "klopapier", "toilettenpapier", "kuechenrolle", "kuechenpapier", "taschentuch", "spuelmittel", "spueli",
    "spuelmaschine", "tabs", "waschmittel", "weichspueler", "muellbeutel", "muelltueten", "alufolie",
    "frischhaltefolie", "backpapier", "schwamm", "putzmittel", "reiniger", "shampoo", "duschgel", "seife",
    "zahnpasta", "zahnbuerste", "deo", "creme", "rasierer", "binden", "tampons", "windeln", "feuchttuecher",
    "wattepads", "batterien", "gluehbirne", "kerzen", "servietten", "pflaster", "sonnencreme", "spuelschwamm",
    "katzenfutter", "hundefutter", "katzenstreu",
  ],
};

export function normalizeKey(s: string) {
  return s
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .trim();
}

/** Errät die Abteilung anhand von Schlagwörtern. Mehr Zeichen = spezifischer → gewinnt. */
export function guessCategory(name: string): string {
  const key = ` ${normalizeKey(name)} `;
  let best: { id: string; len: number } | null = null;
  for (const [id, words] of Object.entries(KEYWORDS)) {
    for (const w of words) {
      if (key.includes(w) && (!best || w.length > best.len)) {
        best = { id, len: w.length };
      }
    }
  }
  return best?.id ?? "sonstiges";
}

/** Häufige Artikel für die Auto-Vervollständigung, bevor der Haushalt eigene Daten hat. */
export const STARTER_SUGGESTIONS = [
  "Milch", "Klopapier", "Brot", "Eier", "Butter", "Bananen", "Äpfel", "Tomaten", "Gurke", "Käse",
  "Joghurt", "Nudeln", "Reis", "Kaffee", "Wasser", "Zwiebeln", "Kartoffeln", "Küchenrolle", "Spülmittel",
  "Waschmittel", "Müllbeutel", "Zahnpasta", "Duschgel", "Haferflocken", "Brötchen", "Salat", "Paprika",
  "Hackfleisch", "Schokolade", "Chips", "Apfelsaft", "Bier", "Mehl", "Zucker", "Olivenöl", "Sahne",
];
