-- Uscite pubblicate sul sito Anna e Andre (sito-sicilia).
-- Da eseguire una volta sola: Supabase → SQL Editor → incolla tutto → Run. Si può rieseguire senza danni.
-- Il sito legge SOLO questa tabella, mai le esperienze: niente punto d'incontro, parcheggio, tracce o note private.

create table if not exists public.site_events (
  outing_id   uuid primary key,          -- l'uscita del calendario da cui nasce
  day         date not null,
  name        text not null,
  description text not null default '',
  start_time  text not null default '',
  duration    text not null default '',
  level       text not null default '',
  price       numeric check (price >= 0),
  spots       integer check (spots >= 0), -- vuoto = non mostrato, 0 = completo
  photo       text not null default ''
);

-- Vero se l'uscita è ancora in calendario: togliendola da lì sparisce subito anche dal sito.
create or replace function public.outing_scheduled(outing uuid, on_day date) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.outings o where o.id = outing and o.day = on_day) $$;
revoke all on function public.outing_scheduled(uuid, date) from public;
grant execute on function public.outing_scheduled(uuid, date) to anon, authenticated;

alter table public.site_events enable row level security;
revoke all on public.site_events from anon, authenticated;
grant select on public.site_events to anon;
grant select, insert, update, delete on public.site_events to authenticated;

drop policy if exists "il sito legge le uscite in calendario" on public.site_events;
create policy "il sito legge le uscite in calendario" on public.site_events
  for select to anon using (day >= current_date - 1 and public.outing_scheduled(outing_id, day));

drop policy if exists "le guide gestiscono le uscite" on public.site_events;
create policy "le guide gestiscono le uscite" on public.site_events
  for all to authenticated
  using ((select auth.jwt() ->> 'email') = 'escursioni@example.com')
  with check ((select auth.jwt() ->> 'email') = 'escursioni@example.com');

-- Foto delle uscite: chiunque può vederle, solo le guide le caricano.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-photos', 'site-photos', true, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "le guide caricano le foto del sito" on storage.objects;
create policy "le guide caricano le foto del sito" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'site-photos' and (select auth.jwt() ->> 'email') = 'escursioni@example.com');

notify pgrst, 'reload schema';
