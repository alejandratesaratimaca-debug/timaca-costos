-- TIMACA Costos (SIGMA · Etapa 7):
-- Migración aditiva (NO aplicar sin revisión de Jessica).
--   1. sigma_precios_sip_bitacora: bitácora inmutable de sincronización y ajustes de precios SIP.
--      - Solo SELECT e INSERT para authenticated (sin UPDATE ni DELETE; sin acceso anon).
--      - Regla fija P2 / D19: aplica_desde >= 2026-07-01 (no recalcula meses cerrados 2024–jun 2026).
--      - Una reversión se registra como una nueva fila (tipo_evento = 'reversion').
--   2. sigma_tasas_bcv: tasas de cambio BCV por fecha para conversión de OC en Bs sin monto USD.
-- No altera ninguna tabla ni columna existente. Idempotente.

-- 1. Bitácora inmutable de precios SIP
create table if not exists public.sigma_precios_sip_bitacora (
  id uuid primary key default gen_random_uuid(),
  codigo text not null,
  descripcion text,
  precio_anterior numeric not null default 0,
  precio_nuevo numeric not null check (precio_nuevo >= 0),
  orden_compra text,
  fecha_oc text,
  proveedor text,
  aplica_desde date not null default date '2026-07-01' check (aplica_desde >= date '2026-07-01'),
  tipo_evento text not null default 'sincronizacion' check (tipo_evento in ('sincronizacion', 'ajuste_manual', 'reversion')),
  motivo text,
  usuario text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_sigma_precios_sip_bitacora_codigo
  on public.sigma_precios_sip_bitacora (codigo, created_at desc);

create index if not exists idx_sigma_precios_sip_bitacora_created
  on public.sigma_precios_sip_bitacora (created_at desc);

alter table public.sigma_precios_sip_bitacora enable row level security;

revoke all on table public.sigma_precios_sip_bitacora from anon;
revoke all on table public.sigma_precios_sip_bitacora from authenticated;
grant select, insert on table public.sigma_precios_sip_bitacora to authenticated;

drop policy if exists "sigma_precios_sip_bitacora_select" on public.sigma_precios_sip_bitacora;
create policy "sigma_precios_sip_bitacora_select"
  on public.sigma_precios_sip_bitacora
  for select
  to authenticated
  using (true);

drop policy if exists "sigma_precios_sip_bitacora_insert" on public.sigma_precios_sip_bitacora;
create policy "sigma_precios_sip_bitacora_insert"
  on public.sigma_precios_sip_bitacora
  for insert
  to authenticated
  with check (aplica_desde >= date '2026-07-01');

-- 2. Tasas BCV por fecha (para OC en bolívares sin monto USD registrado)
create table if not exists public.sigma_tasas_bcv (
  fecha date primary key,
  tasa_bcv numeric not null check (tasa_bcv > 0),
  fuente text not null default 'excel',
  usuario text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.sigma_tasas_bcv enable row level security;

revoke all on table public.sigma_tasas_bcv from anon;
revoke all on table public.sigma_tasas_bcv from authenticated;
grant select, insert, update on table public.sigma_tasas_bcv to authenticated;

drop policy if exists "sigma_tasas_bcv_select" on public.sigma_tasas_bcv;
create policy "sigma_tasas_bcv_select"
  on public.sigma_tasas_bcv
  for select
  to authenticated
  using (true);

drop policy if exists "sigma_tasas_bcv_insert" on public.sigma_tasas_bcv;
create policy "sigma_tasas_bcv_insert"
  on public.sigma_tasas_bcv
  for insert
  to authenticated
  with check (tasa_bcv > 0);

drop policy if exists "sigma_tasas_bcv_update" on public.sigma_tasas_bcv;
create policy "sigma_tasas_bcv_update"
  on public.sigma_tasas_bcv
  for update
  to authenticated
  using (true)
  with check (tasa_bcv > 0);
