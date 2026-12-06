# Architektur- & Datenbankplan – „Korb“ (geteilter Haushalts-Einkaufswagen)

## 1. Überblick

```
┌──────────────────────────── Browser / installierte PWA ───────────────────────────┐
│  Next.js (App Router, React 19, Tailwind 4) – reine Client-App                    │
│                                                                                    │
│  AppProvider (React Context)                                                       │
│   ├─ Session (Supabase Auth, E-Mail + Passwort)                                    │
│   ├─ Profil, Haushalt, Mitglieder                                                  │
│   ├─ Items (geteilt + privat)  ◄── Realtime: postgres_changes auf `items`           │
│   ├─ Shopper-Status            ◄── Realtime: postgres_changes auf `shopper_status` │
│   ├─ Katalog (Auto-Vervollständigung)                                              │
│   └─ Aktionen → Supabase (Tabellen-CRUD unter RLS + RPC-Funktionen)                │
│                                                                                    │
│  Service Worker (public/sw.js): App-Shell-Cache, Web-Push-Empfang, Klick → App     │
└───────────────┬───────────────────────────────────────────────┬────────────────────┘
                │ supabase-js (REST + WebSocket)                │ POST /api/push (JWT)
┌───────────────▼────────────────────────┐   ┌──────────────────▼──────────────────────┐
│ Supabase (Free Tier)                   │   │ Next.js Route Handler (Server)          │
│  • Postgres + Row Level Security       │◄──│  prüft JWT, liest Push-Abos mit         │
│  • Auth                                │   │  Service-Role-Key, versendet Web-Push   │
│  • Realtime (Publication)              │   │  (VAPID, Bibliothek `web-push`)         │
│  • RPC-Funktionen (security definer)   │   └─────────────────────────────────────────┘
└────────────────────────────────────────┘
```

**Warum so?**

- **Client-zentriert:** Echtzeit-Listen leben im Browser. Server-Rendering bringt hier wenig, also
  läuft die App als Client-Komponente; Next.js liefert Shell, Manifest und genau einen Server-Endpunkt
  (Push-Versand, weil der den geheimen VAPID-Schlüssel braucht).
- **Sicherheit in der Datenbank:** Jede Zugriffsregel steht als RLS-Policy in Postgres. Die private
  Liste ist damit *serverseitig* privat und nicht nur in der Oberfläche ausgeblendet.
- **Geschäftslogik als RPC/Trigger:** Kassensperre, „Einkauf abschließen“ und Haushalt beitreten laufen
  atomar in der Datenbank, sodass zwei Handys sich nicht in die Quere kommen.

## 2. Datenmodell

| Tabelle | Zweck | Wichtige Spalten |
|---|---|---|
| `households` | Ein Haushalt | `name`, `invite_code` (6 Zeichen, zum Beitreten) |
| `profiles` | 1:1 zu `auth.users` | `display_name`, `color` (Avatar), `household_id` |
| `items` | Alle Listeneinträge | `scope` (`shared`/`private`), `household_id`, `owner_id` (= hinzugefügt von), `name`, `quantity`, `category`, `urgency` (`normal`/`urgent`), `checked`, `checked_by`, `checked_at`, `deferred`, `created_at` |
| `item_catalog` | Gedächtnis für Auto-Vervollständigung | `scope`, `owner_key` (Haushalt bzw. Nutzer), `name`, `category`, `last_quantity`, `use_count`, `last_used_at` |
| `shopper_status` | „Bin im Laden“ / „An der Kasse“ | `user_id` (PK), `household_id`, `state` (`in_store`/`at_checkout`), `store`, `started_at`, `updated_at` |
| `trips` | Einkaufshistorie (Kopf) | `scope`, `household_id`, `user_id`, `store`, `total_amount`, `item_count`, `completed_at` |
| `trip_items` | Gekaufte Artikel je Einkauf | `trip_id`, `name`, `quantity`, `category`, `added_by` |
| `prices` | Preise & Angebote (Angebots-Finder) | `household_id`, `name`, `store`, `price`, `unit`, `is_offer`, `valid_until`, `recorded_by` |
| `push_subscriptions` | Web-Push-Abos je Gerät | `user_id`, `endpoint`, `p256dh`, `auth` |

Beziehungen: `households 1─n profiles`, `households 1─n items (shared)`, `auth.users 1─n items (private)`,
`trips 1─n trip_items`.

### Row Level Security (Kurzfassung)

- Hilfsfunktion `my_household_id()` (security definer) liefert den Haushalt des eingeloggten Nutzers.
- `items`: sichtbar/änderbar, wenn `scope='private' AND owner_id = auth.uid()` **oder**
  `scope='shared' AND household_id = my_household_id()`.
- `profiles`: eigenes Profil + Profile im selben Haushalt lesbar; nur `display_name`/`color` änderbar.
- `shopper_status`, `prices`, geteilte `trips`: nur innerhalb des eigenen Haushalts.
- Haushalt anlegen/beitreten/verlassen, Status setzen, Einkauf abschließen: nur über RPC.

### Trigger & RPC

| Name | Art | Funktion |
|---|---|---|
| `handle_new_user` | Trigger auf `auth.users` | legt Profil mit Name & Farbe an |
| `items_apply_checkout_lock` | BEFORE INSERT auf `items` | Steht jemand im Haushalt an der Kasse, wird ein neuer geteilter Artikel als `deferred` („für nächsten Einkauf vorgemerkt“) gespeichert. |
| `items_learn_catalog` | AFTER INSERT/UPDATE | pflegt `item_catalog` (Häufigkeit, zuletzt genutzte Menge, gelernte Kategorie) |
| `create_household`, `join_household`, `leave_household` | RPC | Haushaltsverwaltung |
| `set_shopper_status(state, store)` | RPC | Status setzen/beenden; hebt Vormerkungen auf, sobald niemand mehr an der Kasse steht |
| `complete_trip(scope, store, total)` | RPC | verschiebt abgehakte Items in `trips`/`trip_items`, löscht sie aus der Liste, beendet den Status |

## 3. Echtzeit-Fluss „Bin im Laden“

1. Anna tippt **„Ich bin jetzt im Laden“** und wählt „Rewe“ → `set_shopper_status('in_store','Rewe')`.
2. Realtime schickt die Zeile an alle Haushaltsmitglieder → oben erscheint das Banner
   „🛒 Anna ist gerade bei Rewe – jetzt noch schnell etwas eintragen!“.
3. Gleichzeitig ruft Annas Client `POST /api/push {type:'in_store'}` auf → der Server schickt Web-Push
   an die Geräte der anderen (auch bei geschlossener App).
4. Ben trägt „Backpapier“ ein → Realtime-INSERT bei Anna: Artikel bekommt **NEU**-Badge
   (`created_at > started_at`, nicht von Anna), Anna hört einen Signalton und das Handy vibriert.
   Zusätzlich Push an Anna, falls ihre App im Hintergrund ist.
5. Anna tippt **„An der Kasse“** → `state='at_checkout'`. Trägt Ben jetzt etwas ein, sieht er
   „Zu spät – Anna steht schon an der Kasse, Artikel wird für den nächsten Einkauf vorgemerkt“;
   der Trigger speichert den Artikel als `deferred`.
6. Anna tippt **„Einkauf abschließen“** → `complete_trip` archiviert alles Abgehakte, beendet ihren
   Status und gibt vorgemerkte Artikel wieder für die normale Liste frei.

Ein Status, der länger als 3 Stunden nicht aktualisiert wurde, gilt als abgelaufen (vergessenes
„Bin im Laden“ blockiert nichts dauerhaft).

## 4. Schnelleingabe & Sortierung

- Parser (`src/lib/parse.ts`) erkennt Mengen: „2x Milch“, „Milch 2x“, „500 g Hack“, „1 Packung Klopapier“.
- Kategorie-Erkennung: erst gelernte Kategorie aus `item_catalog`, sonst Schlagwortliste
  (`src/lib/categories.ts`). Die Kategorie ist per Tipp änderbar – die Änderung wird gelernt.
- Die Liste ist nach Laden-Laufweg sortiert: Obst & Gemüse → Backwaren → Kühlregal → Tiefkühl →
  Vorrat → Süßes & Snacks → Getränke → Haushalt & Drogerie → Sonstiges; innerhalb: dringend zuerst.

## 5. Angebots-Finder & Preisvergleich

Es gibt keine offizielle, kostenlose API der Supermärkte für Prospektangebote. Die App setzt deshalb
auf **haushaltseigene Preisdaten**:

- Preise und Angebote (mit „gültig bis“) lassen sich je Artikel und Laden eintragen.
- Für jeden Artikel auf der Liste zeigt der Angebots-Tab den günstigsten bekannten Laden und aktive
  Angebote; in der Liste selbst erscheint ein kleines 🔥-Angebots-Chip.
- Schnell-Links zu den Prospekten der Läden.

Erweiterungspunkt: Eine externe Angebotsquelle (z. B. ein lizenzierter Prospekt-Datendienst) kann
später über einen Server-Endpunkt Zeilen mit `is_offer = true` in `prices` schreiben – die Oberfläche
muss dafür nicht geändert werden.

## 6. PWA

- `src/app/manifest.ts` (Name, Icons, `display: standalone`, Theme-Farbe).
- `public/sw.js`: Cache der App-Shell (Offline-Start), `push`-Event → Benachrichtigung,
  `notificationclick` → App fokussieren.
- iOS: Web-Push funktioniert erst, wenn die App zum Home-Bildschirm hinzugefügt wurde (iOS 16.4+).

## 7. Projektstruktur

```
supabase/migrations/0001_init.sql   Schema, RLS, Trigger, RPC, Realtime
src/app/layout.tsx                  Metadaten, Viewport, SW-Registrierung
src/app/manifest.ts                 Web-App-Manifest
src/app/page.tsx                    Einstieg → <App/>
src/app/api/push/route.ts           Web-Push-Versand
src/components/app-context.tsx      Zustand, Realtime, Aktionen
src/components/*.tsx                Oberflächen (Liste, Schnelleingabe, Banner, Verlauf, Angebote …)
src/lib/*.ts                        Supabase-Client, Typen, Parser, Kategorien, Ton/Vibration, Push
public/sw.js, public/icons/*        Service Worker & Icons
```
