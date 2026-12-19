-- Korb: Notiz zu einem Artikel ("nur Bio", "die große Packung", "Marke egal")
-- Kann gefahrlos mehrfach ausgeführt werden. Bestehende Artikel bleiben unverändert.

alter table public.items add column if not exists note text;

alter table public.items drop constraint if exists items_note_check;
alter table public.items add constraint items_note_check check (note is null or char_length(note) <= 300);

-- Damit die App die neue Spalte sofort kennt
notify pgrst, 'reload schema';
