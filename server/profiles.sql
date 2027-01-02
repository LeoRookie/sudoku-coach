-- Zentrale Profiltabelle für Sudoku-Coach (Supabase, SQL Editor).
-- Stand der Erprobung: Jeder, der die App öffnet, darf alle Profile lesen, anlegen, ändern und löschen.
-- Es gibt keine Zugangskontrolle. Gelöscht wird über die Seite „Profilverwaltung“ der App.
-- Eine Tabelle aus der Zeit vor der Profilverwaltung bekommt das Löschrecht mit `profiles-loeschen.sql`.

create table public.profiles (
  id         text primary key check (id ~ '^P-[A-Z2-9]{4}$'),
  name       text not null check (char_length(name) between 1 and 30),
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Namen sind eindeutig, Groß- und Kleinschreibung zählt dabei nicht.
create unique index profiles_name_unique on public.profiles (lower(name));

-- Neue Tabellen sind nicht automatisch über die REST-Schnittstelle erreichbar.
grant select, insert, update, delete on public.profiles to anon;

alter table public.profiles enable row level security;
create policy "Erprobung: alle lesen" on public.profiles for select to anon using (true);
create policy "Erprobung: alle anlegen" on public.profiles for insert to anon with check (true);
create policy "Erprobung: alle ändern" on public.profiles for update to anon using (true) with check (true);
create policy "Erprobung: alle löschen" on public.profiles for delete to anon using (true);
