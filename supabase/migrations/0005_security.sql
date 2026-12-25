-- Korb: Sicherheits-Update
-- Kann gefahrlos mehrfach ausgeführt werden. Bestehende Daten bleiben unverändert.
--
-- 1. Einladungscodes können nicht mehr massenhaft durchprobiert werden
--    (höchstens 5 falsche Versuche pro Person in 15 Minuten, 300 insgesamt pro Stunde).
-- 2. "Abgehakt von" kann nicht mehr vorgetäuscht werden.
-- 3. Längenbegrenzungen gegen übergroße Einträge (Abteilung, Laden im Verlauf).

-- ---------------------------------------------------------------------
-- 1. Einladungscode: Versuche begrenzen
-- ---------------------------------------------------------------------
create table if not exists public.join_attempts (
  user_id      uuid not null references auth.users (id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index if not exists join_attempts_user_idx on public.join_attempts (user_id, attempted_at desc);
create index if not exists join_attempts_time_idx on public.join_attempts (attempted_at desc);

-- Nur die Datenbank-Funktion selbst darf hier lesen und schreiben
alter table public.join_attempts enable row level security;
revoke all on public.join_attempts from public, anon, authenticated;

create or replace function public.join_household(p_code text)
returns public.households
language plpgsql security definer set search_path = public
as $$
declare
  h public.households;
  mine integer;
  everyone integer;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;

  delete from public.join_attempts where attempted_at < now() - interval '1 day';
  select count(*) into mine from public.join_attempts
    where user_id = auth.uid() and attempted_at > now() - interval '15 minutes';
  select count(*) into everyone from public.join_attempts
    where attempted_at > now() - interval '1 hour';
  if mine >= 5 or everyone >= 300 then
    raise exception 'Zu viele falsche Einladungscodes – bitte warte 15 Minuten und versuche es dann erneut.';
  end if;

  select * into h from public.households where invite_code = upper(btrim(coalesce(p_code, '')));
  if not found then
    -- Kein Fehler auslösen: sonst würde der Fehlversuch nicht gespeichert
    insert into public.join_attempts (user_id) values (auth.uid());
    return null;
  end if;

  delete from public.shopper_status where user_id = auth.uid();
  update public.profiles set household_id = h.id where id = auth.uid();
  return h;
end $$;

revoke all on function public.join_household(text) from public, anon;
grant execute on function public.join_household(text) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Abhaken: wer & wann setzt nur der Server
-- ---------------------------------------------------------------------
create or replace function public.items_track_check()
returns trigger
language plpgsql
as $$
begin
  if new.checked is distinct from old.checked then
    if new.checked then
      new.checked_by := auth.uid();
      new.checked_at := now();
    else
      new.checked_by := null;
      new.checked_at := null;
    end if;
  else
    new.checked_by := old.checked_by;
    new.checked_at := old.checked_at;
  end if;
  -- Besitzer, Liste und Haushalt sind nach dem Anlegen unveränderlich
  new.owner_id := old.owner_id;
  new.scope := old.scope;
  new.household_id := old.household_id;
  new.created_at := old.created_at;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 3. Längenbegrenzungen
-- ---------------------------------------------------------------------
alter table public.items drop constraint if exists items_category_len;
alter table public.items add constraint items_category_len check (char_length(category) <= 40) not valid;

alter table public.trips drop constraint if exists trips_store_len;
alter table public.trips add constraint trips_store_len check (store is null or char_length(store) <= 40) not valid;

create or replace function public.complete_trip(
  p_scope public.list_scope,
  p_store text default null,
  p_total numeric default null
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  hid uuid := public.my_household_id();
  t_id uuid;
  n integer;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  if p_scope = 'shared' and hid is null then raise exception 'Kein Haushalt'; end if;
  if p_total is not null and (p_total < 0 or p_total > 99999) then raise exception 'Ungültiger Betrag'; end if;

  select count(*) into n from public.items i
  where i.checked
    and ((p_scope = 'shared' and i.scope = 'shared' and i.household_id = hid)
      or (p_scope = 'private' and i.scope = 'private' and i.owner_id = auth.uid()));

  if n = 0 then raise exception 'Keine abgehakten Artikel'; end if;

  insert into public.trips (scope, household_id, user_id, store, total_amount, item_count)
  values (
    p_scope,
    case when p_scope = 'shared' then hid end,
    auth.uid(),
    left(coalesce(nullif(btrim(p_store), ''), (select store from public.shopper_status where user_id = auth.uid())), 40),
    p_total,
    n
  )
  returning id into t_id;

  with done as (
    delete from public.items i
    where i.checked
      and ((p_scope = 'shared' and i.scope = 'shared' and i.household_id = hid)
        or (p_scope = 'private' and i.scope = 'private' and i.owner_id = auth.uid()))
    returning i.name, i.quantity, i.category, i.owner_id
  )
  insert into public.trip_items (trip_id, name, quantity, category, added_by)
  select t_id, name, quantity, category, owner_id from done;

  if p_scope = 'shared' then
    delete from public.shopper_status where user_id = auth.uid();
    perform public.release_deferred(hid);
  end if;

  return t_id;
end $$;

revoke all on function public.complete_trip(public.list_scope, text, numeric) from public, anon;
grant execute on function public.complete_trip(public.list_scope, text, numeric) to authenticated;

notify pgrst, 'reload schema';
