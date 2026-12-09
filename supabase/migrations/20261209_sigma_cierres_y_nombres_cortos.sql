-- TIMACA Costos (SIGMA · Etapa 1):
-- Migración aditiva para:
--   1. Fecha y estado de cierre por mes (D14: un mes pasa a Cerrado al cargar su Master aprobado).
--   2. Nombre corto por cuenta auxiliar (CONTEXTO.md §3).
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

-- Semilla inicial D11/D14: enero a junio 2026 cerrados (Master aprobado), julio a diciembre 2026 preliminares
insert into public.costos_cierres_mes (anio, mes, estado, observacion)
values
  (2026, 1, 'cerrado', 'Master Unificado aprobado por gerencia (D11/D14)'),
  (2026, 2, 'cerrado', 'Master Unificado aprobado por gerencia (D11/D14)'),
  (2026, 3, 'cerrado', 'Master Unificado aprobado por gerencia (D11/D14)'),
  (2026, 4, 'cerrado', 'Master Unificado aprobado por gerencia (D11/D14)'),
  (2026, 5, 'cerrado', 'Master Unificado aprobado por gerencia (D11/D14)'),
  (2026, 6, 'cerrado', 'Master Unificado aprobado por gerencia (D11/D14)'),
  (2026, 7, 'preliminar', 'Preliminar (uso interno) hasta carga de Master aprobado'),
  (2026, 8, 'preliminar', 'Preliminar (uso interno) hasta carga de Master aprobado'),
  (2026, 9, 'preliminar', 'Preliminar (uso interno) hasta carga de Master aprobado'),
  (2026, 10, 'preliminar', 'Preliminar (uso interno) hasta carga de Master aprobado'),
  (2026, 11, 'preliminar', 'Pendiente de carga'),
  (2026, 12, 'preliminar', 'Pendiente de carga')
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

-- Seguridad y permisos (mismo esquema que costos_cloud_sync)
alter table public.costos_cierres_mes enable row level security;
alter table public.costos_cuentas_nombre_corto enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert, update on public.costos_cierres_mes to anon, authenticated;
grant select, insert, update, delete on public.costos_cuentas_nombre_corto to anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'costos_cierres_mes' and policyname = 'sigma_cierres_mes_all'
  ) then
    create policy sigma_cierres_mes_all on public.costos_cierres_mes
      for all to anon, authenticated using (true) with check (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'costos_cuentas_nombre_corto' and policyname = 'sigma_cuentas_nombre_corto_all'
  ) then
    create policy sigma_cuentas_nombre_corto_all on public.costos_cuentas_nombre_corto
      for all to anon, authenticated using (true) with check (true);
  end if;
end $$;
