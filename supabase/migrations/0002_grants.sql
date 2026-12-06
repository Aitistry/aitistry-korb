-- =====================================================================
-- Korb – Zugriffsrechte für die Data API
-- Neue Supabase-Projekte geben Tabellen nicht mehr automatisch für die
-- Rollen anon/authenticated frei. Diese Datei vergibt die nötigen Rechte
-- ausdrücklich. Wer was sehen darf, regeln weiterhin die RLS-Policies.
-- Im Supabase-Dashboard unter "SQL Editor" ausführen (mehrfach möglich).
-- =====================================================================

grant usage on schema public to anon, authenticated;

-- Lesen & Schreiben unter RLS
grant select, insert, update, delete on public.items              to authenticated;
grant select, insert,         delete on public.prices             to authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- Nur lesen (geschrieben wird über RPC-Funktionen bzw. Trigger)
grant select         on public.households     to authenticated;
grant select         on public.shopper_status to authenticated;
grant select         on public.trips          to authenticated;
grant select         on public.trip_items     to authenticated;
grant select, delete on public.item_catalog   to authenticated;

-- Profile: lesen, aber nur Name und Farbe ändern
grant select on public.profiles to authenticated;
revoke update on public.profiles from authenticated, anon;
grant update (display_name, color) on public.profiles to authenticated;

-- Hilfsfunktionen, die in den RLS-Policies aufgerufen werden
grant execute on function public.my_household_id() to authenticated;
grant execute on function public.checkout_active(uuid) to authenticated;

-- RPC-Funktionen der App
grant execute on function public.create_household(text) to authenticated;
grant execute on function public.join_household(text) to authenticated;
grant execute on function public.leave_household() to authenticated;
grant execute on function public.rename_household(text) to authenticated;
grant execute on function public.set_shopper_status(public.shopper_state, text) to authenticated;
grant execute on function public.complete_trip(public.list_scope, text, numeric) to authenticated;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;
