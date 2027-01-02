-- Nachtrag für eine bestehende Tabelle `profiles` (Supabase, SQL Editor):
-- erlaubt der App, Profile über die Seite „Profilverwaltung“ zu löschen.
-- Es gibt weiterhin keine Zugangskontrolle: Jeder, der die App öffnet, kann jedes Profil löschen.

grant delete on public.profiles to anon;
create policy "Erprobung: alle löschen" on public.profiles for delete to anon using (true);
