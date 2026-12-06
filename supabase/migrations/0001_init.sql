-- =====================================================================
-- Korb – geteilter Haushalts-Einkaufswagen
-- Schema, Row Level Security, Trigger, RPC-Funktionen, Realtime
-- Im Supabase-Dashboard unter "SQL Editor" komplett ausführen.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Typen
-- ---------------------------------------------------------------------
do $$ begin
  create type public.list_scope as enum ('shared', 'private');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.item_urgency as enum ('normal', 'urgent');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.shopper_state as enum ('in_store', 'at_checkout');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------
create table if not exists public.households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  invite_code text not null unique default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 6)),
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  color        text not null default '#10b981' check (color ~ '^#[0-9a-fA-F]{6}$'),
  household_id uuid references public.households (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists profiles_household_idx on public.profiles (household_id);

create table if not exists public.items (
  id           uuid primary key default gen_random_uuid(),
  scope        public.list_scope not null,
  household_id uuid references public.households (id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 120),
  quantity     text check (quantity is null or char_length(quantity) <= 40),
  category     text not null default 'sonstiges',
  urgency      public.item_urgency not null default 'normal',
  checked      boolean not null default false,
  checked_by   uuid references auth.users (id) on delete set null,
  checked_at   timestamptz,
  deferred     boolean not null default false,
  created_at   timestamptz not null default now(),
  constraint items_scope_household check (
    (scope = 'shared' and household_id is not null) or
    (scope = 'private' and household_id is null)
  )
);
create index if not exists items_household_idx on public.items (household_id) where scope = 'shared';
create index if not exists items_owner_private_idx on public.items (owner_id) where scope = 'private';

create table if not exists public.item_catalog (
  id            uuid primary key default gen_random_uuid(),
  scope         public.list_scope not null,
  owner_key     uuid not null, -- household_id (shared) bzw. user_id (private)
  name          text not null,
  name_key      text generated always as (lower(btrim(name))) stored,
  category      text not null,
  last_quantity text,
  use_count     integer not null default 1,
  last_used_at  timestamptz not null default now(),
  unique (scope, owner_key, name_key)
);

create table if not exists public.shopper_status (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  state        public.shopper_state not null,
  store        text check (store is null or char_length(store) <= 40),
  started_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists shopper_status_household_idx on public.shopper_status (household_id);

create table if not exists public.trips (
  id           uuid primary key default gen_random_uuid(),
  scope        public.list_scope not null,
  household_id uuid references public.households (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  store        text,
  total_amount numeric(10, 2) check (total_amount is null or total_amount >= 0),
  item_count   integer not null default 0,
  completed_at timestamptz not null default now()
);
create index if not exists trips_household_idx on public.trips (household_id, completed_at desc);
create index if not exists trips_user_idx on public.trips (user_id, completed_at desc);

create table if not exists public.trip_items (
  id       uuid primary key default gen_random_uuid(),
  trip_id  uuid not null references public.trips (id) on delete cascade,
  name     text not null,
  quantity text,
  category text not null,
  added_by uuid references auth.users (id) on delete set null
);
create index if not exists trip_items_trip_idx on public.trip_items (trip_id);

create table if not exists public.prices (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 120),
  name_key     text generated always as (lower(btrim(name))) stored,
  store        text not null check (char_length(btrim(store)) between 1 and 40),
  price        numeric(10, 2) not null check (price >= 0),
  unit         text check (unit is null or char_length(unit) <= 30),
  is_offer     boolean not null default false,
  valid_until  date,
  recorded_by  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recorded_at  timestamptz not null default now()
);
create index if not exists prices_lookup_idx on public.prices (household_id, name_key, recorded_at desc);

create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- ---------------------------------------------------------------------
-- Hilfsfunktionen
-- ---------------------------------------------------------------------
create or replace function public.my_household_id()
returns uuid
language sql stable security definer set search_path = public
as $$
  select household_id from public.profiles where id = auth.uid()
$$;

-- Ein Status gilt nach 3 Stunden ohne Aktualisierung als abgelaufen.
create or replace function public.checkout_active(p_household uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.shopper_status
    where household_id = p_household
      and state = 'at_checkout'
      and updated_at > now() - interval '3 hours'
  )
$$;

create or replace function public.release_deferred(p_household uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_household is not null and not public.checkout_active(p_household) then
    update public.items set deferred = false
    where household_id = p_household and scope = 'shared' and deferred;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Trigger
-- ---------------------------------------------------------------------

-- Profil beim Registrieren anlegen
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  palette text[] := array['#10b981','#3b82f6','#f59e0b','#ef4444','#8b5cf6','#ec4899','#14b8a6','#f97316'];
begin
  insert into public.profiles (id, display_name, color)
  values (
    new.id,
    left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1), 'Ich'), 40),
    palette[1 + floor(random() * array_length(palette, 1))::int]
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Kassensperre: neue geteilte Artikel werden vorgemerkt, solange jemand an der Kasse steht
create or replace function public.items_apply_checkout_lock()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.scope = 'shared' then
    new.deferred := public.checkout_active(new.household_id);
  else
    new.deferred := false;
  end if;
  new.checked := false;
  new.checked_by := null;
  new.checked_at := null;
  new.created_at := now();
  return new;
end $$;

drop trigger if exists items_checkout_lock on public.items;
create trigger items_checkout_lock
  before insert on public.items
  for each row execute function public.items_apply_checkout_lock();

-- Abhaken: wer & wann wird serverseitig gesetzt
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
  end if;
  -- Besitzer, Liste und Haushalt sind nach dem Anlegen unveränderlich
  new.owner_id := old.owner_id;
  new.scope := old.scope;
  new.household_id := old.household_id;
  new.created_at := old.created_at;
  return new;
end $$;

drop trigger if exists items_check_tracking on public.items;
create trigger items_check_tracking
  before update on public.items
  for each row execute function public.items_track_check();

-- Katalog für die Auto-Vervollständigung lernen
create or replace function public.items_learn_catalog()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.item_catalog (scope, owner_key, name, category, last_quantity)
    values (new.scope, coalesce(new.household_id, new.owner_id), btrim(new.name), new.category, new.quantity)
    on conflict (scope, owner_key, name_key) do update
      set use_count     = public.item_catalog.use_count + 1,
          last_used_at  = now(),
          name          = excluded.name,
          category      = excluded.category,
          last_quantity = coalesce(excluded.last_quantity, public.item_catalog.last_quantity);
  elsif new.category is distinct from old.category then
    update public.item_catalog
      set category = new.category
    where scope = new.scope
      and owner_key = coalesce(new.household_id, new.owner_id)
      and name_key = lower(btrim(new.name));
  end if;
  return null;
end $$;

drop trigger if exists items_catalog_learning on public.items;
create trigger items_catalog_learning
  after insert or update of category on public.items
  for each row execute function public.items_learn_catalog();

-- ---------------------------------------------------------------------
-- RPC-Funktionen
-- ---------------------------------------------------------------------
create or replace function public.create_household(p_name text)
returns public.households
language plpgsql security definer set search_path = public
as $$
declare
  h public.households;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  delete from public.shopper_status where user_id = auth.uid();
  insert into public.households (name, created_by) values (btrim(p_name), auth.uid()) returning * into h;
  update public.profiles set household_id = h.id where id = auth.uid();
  return h;
end $$;

create or replace function public.join_household(p_code text)
returns public.households
language plpgsql security definer set search_path = public
as $$
declare
  h public.households;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  select * into h from public.households where invite_code = upper(btrim(p_code));
  if not found then raise exception 'Einladungscode nicht gefunden'; end if;
  delete from public.shopper_status where user_id = auth.uid();
  update public.profiles set household_id = h.id where id = auth.uid();
  return h;
end $$;

create or replace function public.leave_household()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  hid uuid := public.my_household_id();
begin
  delete from public.shopper_status where user_id = auth.uid();
  update public.profiles set household_id = null where id = auth.uid();
  perform public.release_deferred(hid);
end $$;

create or replace function public.rename_household(p_name text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update public.households set name = btrim(p_name) where id = public.my_household_id();
end $$;

-- p_state = null beendet den Status
create or replace function public.set_shopper_status(p_state public.shopper_state, p_store text default null)
returns public.shopper_status
language plpgsql security definer set search_path = public
as $$
declare
  hid uuid := public.my_household_id();
  s public.shopper_status;
begin
  if hid is null then raise exception 'Kein Haushalt'; end if;

  if p_state is null then
    delete from public.shopper_status where user_id = auth.uid();
    perform public.release_deferred(hid);
    return null;
  end if;

  insert into public.shopper_status as cur (user_id, household_id, state, store)
  values (auth.uid(), hid, p_state, nullif(btrim(p_store), ''))
  on conflict (user_id) do update
    set state      = excluded.state,
        household_id = excluded.household_id,
        store      = coalesce(excluded.store, cur.store),
        -- "Im Laden" startet einen neuen Einkauf; "An der Kasse" behält den Startzeitpunkt
        started_at = case
                       when cur.updated_at < now() - interval '3 hours' then now()
                       when excluded.state = 'in_store' and cur.state = 'at_checkout' then now()
                       else cur.started_at
                     end,
        updated_at = now()
  returning * into s;

  if p_state = 'in_store' then
    perform public.release_deferred(hid);
  end if;
  return s;
end $$;

-- Abgehakte Artikel in die Historie verschieben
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
    coalesce(nullif(btrim(p_store), ''), (select store from public.shopper_status where user_id = auth.uid())),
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

-- Push-Abo speichern (ein Gerät kann den Nutzer wechseln → alten Eintrag ersetzen)
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth);
end $$;

revoke all on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;
revoke all on function public.create_household(text) from public, anon;
revoke all on function public.join_household(text) from public, anon;
revoke all on function public.leave_household() from public, anon;
revoke all on function public.rename_household(text) from public, anon;
revoke all on function public.set_shopper_status(public.shopper_state, text) from public, anon;
revoke all on function public.complete_trip(public.list_scope, text, numeric) from public, anon;
revoke all on function public.release_deferred(uuid) from public, anon, authenticated;
grant execute on function public.create_household(text) to authenticated;
grant execute on function public.join_household(text) to authenticated;
grant execute on function public.leave_household() to authenticated;
grant execute on function public.rename_household(text) to authenticated;
grant execute on function public.set_shopper_status(public.shopper_state, text) to authenticated;
grant execute on function public.complete_trip(public.list_scope, text, numeric) to authenticated;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.households         enable row level security;
alter table public.profiles           enable row level security;
alter table public.items              enable row level security;
alter table public.item_catalog       enable row level security;
alter table public.shopper_status     enable row level security;
alter table public.trips              enable row level security;
alter table public.trip_items         enable row level security;
alter table public.prices             enable row level security;
alter table public.push_subscriptions enable row level security;

-- households
drop policy if exists households_select on public.households;
create policy households_select on public.households
  for select to authenticated using (id = public.my_household_id());

-- profiles
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or (household_id is not null and household_id = public.my_household_id()));

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

revoke update on public.profiles from authenticated, anon;
grant update (display_name, color) on public.profiles to authenticated;

-- items
drop policy if exists items_select on public.items;
create policy items_select on public.items
  for select to authenticated
  using (
    (scope = 'private' and owner_id = auth.uid()) or
    (scope = 'shared' and household_id = public.my_household_id())
  );

drop policy if exists items_insert on public.items;
create policy items_insert on public.items
  for insert to authenticated
  with check (
    owner_id = auth.uid() and (
      (scope = 'private' and household_id is null) or
      (scope = 'shared' and household_id = public.my_household_id())
    )
  );

drop policy if exists items_update on public.items;
create policy items_update on public.items
  for update to authenticated
  using (
    (scope = 'private' and owner_id = auth.uid()) or
    (scope = 'shared' and household_id = public.my_household_id())
  )
  with check (
    (scope = 'private' and owner_id = auth.uid()) or
    (scope = 'shared' and household_id = public.my_household_id())
  );

drop policy if exists items_delete on public.items;
create policy items_delete on public.items
  for delete to authenticated
  using (
    (scope = 'private' and owner_id = auth.uid()) or
    (scope = 'shared' and household_id = public.my_household_id())
  );

-- item_catalog (nur lesen & löschen; geschrieben wird per Trigger)
drop policy if exists catalog_select on public.item_catalog;
create policy catalog_select on public.item_catalog
  for select to authenticated
  using (
    (scope = 'private' and owner_key = auth.uid()) or
    (scope = 'shared' and owner_key = public.my_household_id())
  );

drop policy if exists catalog_delete on public.item_catalog;
create policy catalog_delete on public.item_catalog
  for delete to authenticated
  using (
    (scope = 'private' and owner_key = auth.uid()) or
    (scope = 'shared' and owner_key = public.my_household_id())
  );

-- shopper_status (schreiben nur per RPC)
drop policy if exists shopper_status_select on public.shopper_status;
create policy shopper_status_select on public.shopper_status
  for select to authenticated using (household_id = public.my_household_id());

-- trips (schreiben nur per RPC)
drop policy if exists trips_select on public.trips;
create policy trips_select on public.trips
  for select to authenticated
  using (
    (scope = 'private' and user_id = auth.uid()) or
    (scope = 'shared' and household_id = public.my_household_id())
  );

drop policy if exists trip_items_select on public.trip_items;
create policy trip_items_select on public.trip_items
  for select to authenticated
  using (exists (select 1 from public.trips t where t.id = trip_id));

-- prices
drop policy if exists prices_select on public.prices;
create policy prices_select on public.prices
  for select to authenticated using (household_id = public.my_household_id());

drop policy if exists prices_insert on public.prices;
create policy prices_insert on public.prices
  for insert to authenticated
  with check (household_id = public.my_household_id() and recorded_by = auth.uid());

drop policy if exists prices_delete on public.prices;
create policy prices_delete on public.prices
  for delete to authenticated using (household_id = public.my_household_id());

-- push_subscriptions
drop policy if exists push_select on public.push_subscriptions;
create policy push_select on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());

drop policy if exists push_insert on public.push_subscriptions;
create policy push_insert on public.push_subscriptions
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists push_update on public.push_subscriptions;
create policy push_update on public.push_subscriptions
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists push_delete on public.push_subscriptions;
create policy push_delete on public.push_subscriptions
  for delete to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['items', 'shopper_status', 'profiles', 'prices'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
