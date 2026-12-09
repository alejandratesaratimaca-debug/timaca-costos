-- TIMACA Costos (SIGMA · Etapa 1):
-- Migración aditiva (NO aplicar sin aprobación final).
--   1. Fecha y estado de cierre por mes (D11, D14):
--      - 2024 (ene–dic), 2025 (ene–dic) y 2026 (ene–jun): 'cerrado' (Master oficial aprobado).
--      - 2026 (jul–dic): 'preliminar' (uso interno hasta carga de Master aprobado).
--   2. Nombre corto por cuenta auxiliar (CONTEXTO.md §3).
-- Seguridad (RLS): lectura solo para usuarios autenticados; escritura solo para rol Administrador (public.sigma_es_admin()).
-- No altera ninguna tabla ni columna existente. Idempotente.

-- 1. Cierres mensuales (D14)
create table if not exists public.costos_cierres_mes (
  anio integer not null,
  mes integer not null check (mes between 1 and 12),
  estado text not null default 'preliminar' check (estado in ('cerrado', 'preliminar')),
  fecha_cierre timestamptz,
  cerrado_por text,
  observacion text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (anio, mes)
);

-- Semilla inicial D11/D14: 2024, 2025 y ene–jun 2026 cerrados; jul–dic 2026 preliminares
insert into public.costos_cierres_mes (anio, mes, estado, observacion)
select a.anio, m.mes, 'cerrado', 'Master Unificado oficial aprobado por gerencia (D11/D14)'
from (values (2024), (2025)) as a(anio)
cross join generate_series(1, 12) as m(mes)
on conflict (anio, mes) do nothing;

insert into public.costos_cierres_mes (anio, mes, estado, observacion)
select 2026, m.mes, 'cerrado', 'Master Unificado oficial aprobado por gerencia (D11/D14)'
from generate_series(1, 6) as m(mes)
on conflict (anio, mes) do nothing;

insert into public.costos_cierres_mes (anio, mes, estado, observacion)
select 2026, m.mes, 'preliminar',
  case when m.mes >= 11 then 'Pendiente de carga'
       else 'Preliminar (uso interno) hasta carga de Master aprobado'
  end
from generate_series(7, 12) as m(mes)
on conflict (anio, mes) do nothing;

-- 2. Nombre corto por cuenta auxiliar (CONTEXTO.md §3)
create table if not exists public.costos_cuentas_nombre_corto (
  codigo_cuenta text primary key,
  nombre_corto text not null,
  updated_by text,
  updated_at timestamptz not null default now()
);

-- Semilla de ejemplos base de CONTEXTO.md §3 (idempotente)
insert into public.costos_cuentas_nombre_corto (codigo_cuenta, nombre_corto, updated_by)
values
  ('TTE-C-0706', 'Línea 1 Pellas', 'SIGMA'),
  ('TTE-C-0671', 'Línea 2 PMH', 'SIGMA'),
  ('TTE-C-0694', 'Caldera – Briquetas', 'SIGMA')
on conflict (codigo_cuenta) do nothing;

-- 3. Seguridad y RLS: lectura solo usuarios autenticados, escritura solo Administrador
alter table public.costos_cierres_mes enable row level security;
alter table public.costos_cuentas_nombre_corto enable row level security;

revoke all on public.costos_cierres_mes from anon;
revoke all on public.costos_cuentas_nombre_corto from anon;
grant select, insert, update, delete on public.costos_cierres_mes to authenticated;
grant select, insert, update, delete on public.costos_cuentas_nombre_corto to authenticated;

drop policy if exists sigma_cierres_mes_all on public.costos_cierres_mes;
drop policy if exists "Cierres lectura autenticados" on public.costos_cierres_mes;
drop policy if exists "Cierres escritura solo admin" on public.costos_cierres_mes;
drop policy if exists "Cierres edicion solo admin" on public.costos_cierres_mes;
drop policy if exists "Cierres borrado solo admin" on public.costos_cierres_mes;

create policy "Cierres lectura autenticados" on public.costos_cierres_mes
  for select to authenticated using (true);
create policy "Cierres escritura solo admin" on public.costos_cierres_mes
  for insert to authenticated with check (public.sigma_es_admin());
create policy "Cierres edicion solo admin" on public.costos_cierres_mes
  for update to authenticated using (public.sigma_es_admin()) with check (public.sigma_es_admin());
create policy "Cierres borrado solo admin" on public.costos_cierres_mes
  for delete to authenticated using (public.sigma_es_admin());

drop policy if exists sigma_cuentas_nombre_corto_all on public.costos_cuentas_nombre_corto;
drop policy if exists "Nombre corto lectura autenticados" on public.costos_cuentas_nombre_corto;
drop policy if exists "Nombre corto escritura solo admin" on public.costos_cuentas_nombre_corto;
drop policy if exists "Nombre corto edicion solo admin" on public.costos_cuentas_nombre_corto;
drop policy if exists "Nombre corto borrado solo admin" on public.costos_cuentas_nombre_corto;

create policy "Nombre corto lectura autenticados" on public.costos_cuentas_nombre_corto
  for select to authenticated using (true);
create policy "Nombre corto escritura solo admin" on public.costos_cuentas_nombre_corto
  for insert to authenticated with check (public.sigma_es_admin());
create policy "Nombre corto edicion solo admin" on public.costos_cuentas_nombre_corto
  for update to authenticated using (public.sigma_es_admin()) with check (public.sigma_es_admin());
create policy "Nombre corto borrado solo admin" on public.costos_cuentas_nombre_corto
  for delete to authenticated using (public.sigma_es_admin());
