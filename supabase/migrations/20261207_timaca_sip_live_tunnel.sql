-- TIMACA Costos (Núcleo SIP): Túnel en Vivo (cloudflared) + Caché Compartida en Supabase
-- Permite que cualquier PC con acceso a SIP (Jessica desde casa, o Alejandra/Daniela desde planta)
-- exponga el túnel SIP efímero de Cloudflare y comparta la sincronización en vivo con todo el equipo.
-- Idempotente: ejecutar una vez en Supabase -> SQL Editor.

-- 1. Registro de túneles cloudflared activos hacia SIP
create table if not exists public.costos_sip_tunnel (
  id text primary key,
  tunnel_url text not null,
  operator_name text not null default '',
  machine_name text not null default '',
  sip_origin text not null default '',
  is_active boolean not null default true,
  last_heartbeat timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_costos_sip_tunnel_active
  on public.costos_sip_tunnel (is_active, last_heartbeat desc);

-- 2. Lotes mensuales sincronizados en vivo desde SIP (persisten aunque el túnel se apague luego)
create table if not exists public.costos_sip_live_batches (
  batch_key text primary key,
  ano integer not null default 2026,
  mes text not null,
  desde text not null,
  hasta text not null,
  synced_at timestamptz not null default now(),
  synced_by text not null default '',
  via_operator text not null default '',
  master_items jsonb not null default '[]'::jsonb,
  consumos_items jsonb not null default '[]'::jsonb,
  compras_items jsonb not null default '[]'::jsonb,
  stats jsonb not null default '{}'::jsonb
);

create index if not exists idx_costos_sip_live_batches_mes
  on public.costos_sip_live_batches (ano, mes, synced_at desc);

alter table public.costos_sip_tunnel enable row level security;
alter table public.costos_sip_live_batches enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.costos_sip_tunnel to anon, authenticated;
grant select, insert, update, delete on public.costos_sip_live_batches to anon, authenticated;

drop policy if exists "costos_sip_tunnel_equipo_timaca" on public.costos_sip_tunnel;
create policy "costos_sip_tunnel_equipo_timaca" on public.costos_sip_tunnel
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "costos_sip_live_batches_equipo_timaca" on public.costos_sip_live_batches;
create policy "costos_sip_live_batches_equipo_timaca" on public.costos_sip_live_batches
  for all to anon, authenticated using (true) with check (true);

do $$
declare tbl text;
begin
  foreach tbl in array array['costos_sip_tunnel', 'costos_sip_live_batches'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    exception when others then
      null;
    end;
  end loop;
end;
$$;
