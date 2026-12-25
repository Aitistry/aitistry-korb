# 🛒 Korb – der geteilte Haushalts-Einkaufswagen

Mobile-first PWA für Familien, Paare und WGs: eine gemeinsame Einkaufsliste in Echtzeit, ein privater
Einkaufswagen pro Person, ein „Bin im Laden“-Live-Status mit Kassensperre und ein Preis- und Angebotsvergleich.

**Stack:** Next.js 16 (App Router) · React 19 · Tailwind CSS 4 · Supabase (Postgres, Auth, Realtime) · Web Push

Den Architektur- und Datenbankplan findest du in [`docs/ARCHITEKTUR.md`](docs/ARCHITEKTUR.md).

## Funktionen

| Bereich | Was die App kann |
|---|---|
| **Haushaltsliste** | Echtzeit-Sync für alle Mitglieder · Namens-Avatar + Zeitstempel je Artikel · Dringlichkeit „Dringend / leer“ |
| **Privater Wagen** | Nur für dich sichtbar – per Row Level Security in der Datenbank abgesichert |
| **Schnelleingabe** | „2x Milch“, „500 g Hack“, „Klopapier 1 Packung“ werden in Name + Menge zerlegt · Auto-Vervollständigung lernt eure häufigsten Artikel |
| **Laden-Sortierung** | Automatische Abteilungen (Obst & Gemüse → Backwaren → Kühlregal → … → Haushalt & Drogerie). Korrekturen werden gemerkt. |
| **Abhaken & Verlauf** | Ein Tipp hakt ab (wandert nach „Erledigt“) · „Einkauf abschließen“ archiviert alles mit Laden und Betrag · „Nochmal“ aus dem Verlauf |
| **Bin im Laden** | Laden wählen → Live-Banner bei allen anderen + Push · neue Artikel erscheinen beim Einkäufer mit **NEU**-Badge, Signalton und Vibration |
| **Kassensperre** | „An der Kasse“ → neue Einträge werden serverseitig als „für den nächsten Einkauf vorgemerkt“ gespeichert, mit Hinweis „Zu spät – … steht schon an der Kasse“ |
| **Angebote & Preise** | Preise/Angebote je Laden eintragen · günstigster Laden pro Artikel · 🔥-Chip in der Liste · Laden-Ranking für die aktuelle Liste · Prospekt-Links |
| **PWA** | Installierbar, Offline-Start der App-Shell, Web-Push (Android, Desktop, iOS ab 16.4 als installierte App) |

## Einrichtung (ca. 10 Minuten)

### 1. Supabase-Projekt anlegen (kostenlos)

1. Auf <https://supabase.com> ein neues Projekt erstellen.
2. **SQL Editor** öffnen, den kompletten Inhalt von [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) einfügen und ausführen.
   Das Skript legt Tabellen, Sicherheitsregeln (RLS), Trigger, Funktionen und die Realtime-Freigabe an. Es kann gefahrlos mehrfach laufen.
   Danach genauso [`supabase/migrations/0002_grants.sql`](supabase/migrations/0002_grants.sql) ausführen – es gibt die Tabellen für die App frei
   (neue Supabase-Projekte machen das nicht mehr automatisch; ohne diesen Schritt erscheint „permission denied for table …“).
   Dann [`supabase/migrations/0003_offer_source.sql`](supabase/migrations/0003_offer_source.sql) – damit merkt sich ein Artikel,
   aus welchem Angebot (Laden, Preis, gültig bis) er übernommen wurde.
   Dann [`supabase/migrations/0004_item_note.sql`](supabase/migrations/0004_item_note.sql) – Notizen an Artikeln („nur Bio“).
   Zum Schluss [`supabase/migrations/0005_security.sql`](supabase/migrations/0005_security.sql) – Sicherheits-Update
   (Einladungscodes nicht durchprobierbar, „abgehakt von“ fälschungssicher, Längenbegrenzungen).
3. **Authentication → URL Configuration:** *Site URL* auf deine App-Adresse setzen (lokal `http://localhost:3000`, später z. B. `https://korb.vercel.app`) und dieselbe Adresse unter *Redirect URLs* eintragen.
4. Optional **Authentication → Providers → Email → „Confirm email“** ausschalten, wenn ihr euch ohne Bestätigungsmail registrieren wollt.

### 2. Umgebungsvariablen

```bash
cp .env.example .env.local
```

Unter **Project Settings → API** findest du die Werte für `NEXT_PUBLIC_SUPABASE_URL` und `NEXT_PUBLIC_SUPABASE_ANON_KEY` (bzw. den „publishable key“).

### 3. Starten

```bash
npm install
```

```bash
npm run dev
```

Öffne <http://localhost:3000>, registriere dich, gründe einen Haushalt und teile den Einladungscode (oder den Einladungslink unter ⚙️ → „Einladen“).

### 4. Optional: Push-Benachrichtigungen bei geschlossener App

Ohne diesen Schritt funktionieren Banner, Ton und Vibration trotzdem, solange die App geöffnet ist (auch im Hintergrund-Tab).

```bash
npx web-push generate-vapid-keys
```

In `.env.local` eintragen:

- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` = Public Key
- `VAPID_PRIVATE_KEY` = Private Key
- `VAPID_SUBJECT` = `mailto:deine@adresse.de`
- `SUPABASE_SERVICE_ROLE_KEY` = *Project Settings → API → service_role* (**geheim**, nur auf dem Server)

Danach in der App unter ⚙️ → „Benachrichtigungen einschalten“ tippen. Push funktioniert nur über HTTPS (oder `localhost`).

### 5. Veröffentlichen (z. B. Vercel, kostenlos)

1. Projekt in ein Git-Repository pushen und bei <https://vercel.com> importieren.
2. Dieselben Umgebungsvariablen in Vercel eintragen.
3. Die Vercel-URL in Supabase als *Site URL* / *Redirect URL* hinterlegen.
4. Auf dem Handy die Seite öffnen → „Zum Startbildschirm hinzufügen“.

## Lokale Entwicklung mit Supabase-CLI (optional)

Mit Docker kannst du das komplette Backend lokal betreiben. Die Migration wird automatisch eingespielt:

```bash
npx supabase start -x studio,imgproxy,storage-api,edge-runtime,logflare,vector,postgres-meta,supavisor
```

`npx supabase status` zeigt dann die lokale API-URL und den anon key für `.env.local`.

## Windows-App

Im Ordner [`desktop/`](desktop/) liegt eine Windows-App (Electron), die Korb in einem eigenen Fenster zeigt –
mit Startmenü-Eintrag, Desktop-Verknüpfung, Windows-Hinweisen und gemerkter Fenstergröße. Inhalte und Updates
kommen weiter von der Website; offline startet sie aus dem Zwischenspeicher.

Installationsdatei bauen (unter Linux mit `nsis`, unter Windows mit installiertem NSIS):

```bash
cd desktop && npm install && npm run dist   # → desktop/dist/Korb-Setup-1.0.1.exe
```

Die Datei ist nicht signiert: Windows zeigt beim ersten Start „Der Computer wurde durch Windows geschützt“ →
**Weitere Informationen → Trotzdem ausführen**.

## Projektstruktur

```
supabase/migrations/0001_init.sql   Datenbank: Schema, RLS, Trigger, RPC, Realtime
supabase/migrations/0002_grants.sql Tabellen-Rechte für neue Supabase-Projekte
supabase/migrations/0003_offer_source.sql  Angebots-Herkunft am Artikel
supabase/migrations/0004_item_note.sql     Notizen an Artikeln
supabase/migrations/0005_security.sql      Sicherheits-Update
src/lib/catalog-data.ts             Eingebauter Artikelkatalog (über 1000 Artikel mit Abteilung)
src/lib/parse.ts                    Mengen & Einheiten („2 Flaschen“, „500 g“, „1 Netz“)
src/app/                            Layout, Manifest, Startseite, /api/push
src/components/app-context.tsx      Zustand, Echtzeit-Abos, alle Aktionen
src/components/                     Oberflächen (Liste, Schnelleingabe, Banner, Verlauf, Angebote, Einstellungen)
src/lib/                            Supabase-Client, Typen, Mengen-Parser, Kategorien, Preise, Ton/Vibration, Push
public/sw.js                        Service Worker (Offline-Shell, Push)
```

## Anpassen

- **Abteilungen & Schlagwörter:** `src/lib/categories.ts`. Die Reihenfolge der Liste entspricht dem Laufweg im Laden.
- **Läden & Prospekt-Links:** `src/lib/stores.ts`
- **Ablaufzeit eines vergessenen „Im Laden“-Status:** 3 Stunden (`STATUS_TTL_MS` in `src/lib/types.ts` und `checkout_active()` in der Migration)

## Grenzen

- Für Prospektangebote gibt es keine offizielle, kostenlose API der Supermärkte. Der Angebots-Finder arbeitet deshalb mit
  den Preisen und Angeboten, die euer Haushalt einträgt, plus Links zu den Prospekten. Eine externe Datenquelle kann später
  per Server-Job Zeilen mit `is_offer = true` in die Tabelle `prices` schreiben; die Oberfläche zeigt sie dann automatisch an.
- iOS spielt Töne erst nach der ersten Berührung der App ab. Die Vibration gibt es auf iPhones im Browser nicht.
