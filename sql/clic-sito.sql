-- Clic e percorsi sul sito Anna e Andre (sito-sicilia, src/servizi/segna.ts), in forma anonima.
-- Da eseguire una volta sola: Supabase → SQL Editor → incolla tutto → Run. Si può rieseguire senza danni.
-- Il sito può solo aggiungere righe, passando da conta_clic. Le leggono solo le guide, dall'app escursioni.
-- Niente nomi, indirizzi o testi scritti dalle persone. Le righe più vecchie di un anno si cancellano da sole.

create table if not exists public.site_clicks (
  id      bigint generated always as identity primary key,
  quando  timestamptz not null default now(),
  visita  uuid not null,                 -- numero a caso di un'apertura di pagina
  pagina  text not null check (length(pagina) <= 80),
  lingua  text not null check (length(lingua) <= 5),
  schermo text not null check (schermo in ('telefono', 'tablet', 'computer')),
  da      text not null check (length(da) <= 60),
  tipo    text not null check (tipo in ('visita', 'clic', 'vuoto', 'insiste', 'trascina', 'contatto', 'modulo', 'tempo')),
  nome    text not null check (length(nome) <= 80),
  valore  numeric check (valore between 0 and 86400),
  dopo    integer not null check (dopo between 0 and 604800) -- secondi dall'apertura della pagina
);
create index if not exists site_clicks_quando on public.site_clicks (quando);

alter table public.site_clicks enable row level security;
revoke all on public.site_clicks from anon, authenticated;
grant select on public.site_clicks to authenticated;
drop policy if exists "le guide leggono i clic" on public.site_clicks;
create policy "le guide leggono i clic" on public.site_clicks
  for select to authenticated using ((select auth.jwt() ->> 'email') = 'escursioni@example.com');

-- Unica porta per il sito: al massimo 100 segni per volta e 50.000 al giorno, così nessuno può riempire il database.
create or replace function public.conta_clic(visita uuid, pagina text, lingua text, schermo text, da text, segni jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(segni) is distinct from 'array' or jsonb_array_length(segni) > 100 then
    raise exception 'segni non validi';
  end if;
  if (select count(*) from public.site_clicks c where c.quando > now() - interval '1 day') + jsonb_array_length(segni) > 50000 then
    raise exception 'limite del giorno raggiunto';
  end if;
  insert into public.site_clicks (visita, pagina, lingua, schermo, da, tipo, nome, valore, dopo)
  select conta_clic.visita, conta_clic.pagina, conta_clic.lingua, conta_clic.schermo, conta_clic.da, s.tipo, s.nome, s.valore, s.dopo
  from jsonb_to_recordset(segni) as s(tipo text, nome text, valore numeric, dopo integer);
  delete from public.site_clicks c where c.quando < now() - interval '1 year';
end $$;
revoke all on function public.conta_clic(uuid, text, text, text, text, jsonb) from public;
grant execute on function public.conta_clic(uuid, text, text, text, text, jsonb) to anon, authenticated;

-- Il riassunto che mostra l'app. schermo_scelto vuoto = tutti. Vale il permesso di chi chiama: senza accesso torna vuoto.
create or replace function public.riassunto_clic(giorni integer default 30, schermo_scelto text default '') returns jsonb
language sql stable security invoker set search_path = '' as $$
with r as materialized (
  select * from public.site_clicks c
  where c.quando > now() - make_interval(days => giorni) and (schermo_scelto = '' or c.schermo = schermo_scelto)
),
v as (
  select visita, min(pagina) pagina, min(schermo) schermo, min(lingua) lingua, min(da) da,
    min(dopo) filter (where tipo in ('clic', 'contatto', 'trascina')) primo,
    bool_or(tipo in ('clic', 'contatto', 'trascina')) tocca,
    bool_or(nome like 'Scheda del tour%') scheda,
    bool_or(tipo = 'modulo' and nome = 'aperto') modulo,
    bool_or(tipo = 'contatto' and nome like 'Modulo%') inviato,
    bool_or(tipo = 'contatto') contatto
  from r group by visita
),
conta as (
  select tipo, nome, count(*) volte, count(distinct visita) visite from r where tipo in ('clic', 'vuoto', 'insiste', 'trascina', 'contatto', 'modulo') group by tipo, nome
),
posti as (select *, row_number() over (partition by tipo order by visite desc, volte desc, nome) n from conta),
sosta as (select nome, visita, sum(valore) secondi from r where tipo = 'tempo' group by nome, visita)
select jsonb_build_object(
  'visite', (select count(*) from v),
  'tocca', (select count(*) from v where tocca),
  'scheda', (select count(*) from v where scheda),
  'modulo', (select count(*) from v where modulo),
  'inviato', (select count(*) from v where inviato),
  'contatto', (select count(*) from v where contatto),
  'primo', (select percentile_cont(0.5) within group (order by primo) from v),
  'schermi', (select coalesce(jsonb_object_agg(schermo, n), '{}') from (select schermo, count(*) n from v group by schermo) x),
  'lingue', (select coalesce(jsonb_object_agg(lingua, n), '{}') from (select lingua, count(*) n from v group by lingua) x),
  'da', (select coalesce(jsonb_agg(x), '[]') from (select da nome, count(*) visite from v group by da order by 2 desc, 1 limit 8) x),
  'pagine', (select coalesce(jsonb_agg(x), '[]') from (select pagina nome, count(*) visite from v group by pagina order by 2 desc, 1 limit 10) x),
  'sezioni', (select coalesce(jsonb_agg(x), '[]') from (select nome, count(*) visite, round(percentile_cont(0.5) within group (order by secondi)) secondi from sosta group by nome order by 2 desc, 1) x),
  'segni', (select coalesce(jsonb_object_agg(tipo, righe), '{}') from (select tipo, jsonb_agg(jsonb_build_object('nome', nome, 'volte', volte, 'visite', visite) order by n) righe from posti where n <= 25 group by tipo) x)
) $$;
revoke all on function public.riassunto_clic(integer, text) from public, anon;
grant execute on function public.riassunto_clic(integer, text) to authenticated;

notify pgrst, 'reload schema';
