-- Korb: Herkunft eines Angebots am Artikel speichern
-- ("Lidl · 1,99 € · bis Fr 20.12." direkt im Einkaufswagen anzeigen)
-- Kann gefahrlos mehrfach ausgeführt werden.

alter table public.items add column if not exists offer_store text;
alter table public.items add column if not exists offer_price numeric(10, 2);
alter table public.items add column if not exists offer_unit  text;
alter table public.items add column if not exists offer_until date;

alter table public.items drop constraint if exists items_offer_check;
alter table public.items add constraint items_offer_check check (
  (offer_store is null or char_length(btrim(offer_store)) between 1 and 40) and
  (offer_price is null or offer_price >= 0) and
  (offer_unit  is null or char_length(offer_unit) <= 30)
);

-- Damit die App die neuen Spalten sofort kennt
notify pgrst, 'reload schema';
