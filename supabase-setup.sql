-- Einmal im Supabase-Dashboard unter "SQL Editor" ausführen.
-- Legt die Tabelle für die Planer-Daten an. Jede Person sieht nur ihre eigenen Daten.

create table if not exists public.planner_state (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.planner_state enable row level security;

drop policy if exists "Eigene Daten lesen" on public.planner_state;
create policy "Eigene Daten lesen" on public.planner_state
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Eigene Daten anlegen" on public.planner_state;
create policy "Eigene Daten anlegen" on public.planner_state
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Eigene Daten ändern" on public.planner_state;
create policy "Eigene Daten ändern" on public.planner_state
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
