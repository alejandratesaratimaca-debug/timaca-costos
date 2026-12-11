-- SIGMA · Etapa 11A: Proyectos Internos — Reclasificación NIC 16 y MOD/HH de ECO
-- Migración aditiva: SOLO crea tablas nuevas (sigma_internos_reclasif_nic16, sigma_internos_mod_eco).
-- No altera ni borra tablas, columnas ni registros existentes.
-- Sin datos personales (D17): no guarda nombres de trabajadores, cédulas ni tarifas por persona;
-- solo totales agrupados por periodo, módulo, cuenta y tipo de equipo.
-- Lectura: únicamente usuarios autenticados (authenticated). Sin acceso para anon.
-- Escritura: sin políticas para anon ni authenticated (solo escribe el script de carga con SUPABASE_SERVICE_ROLE_KEY).

create table if not exists public.sigma_internos_reclasif_nic16 (
  id bigserial primary key,
  anio smallint not null check (anio >= 2024),
  mes smallint not null check (mes between 1 and 12),
  cuenta_aux text not null,
  descripcion text,
  tipo_equipo text,
  motivo text,
  origen text not null default 'suite_anterior',
  activo boolean not null default true,
  actualizado_en timestamptz not null default now(),
  constraint uq_sigma_internos_reclasif_nic16 unique (anio, mes, cuenta_aux)
);

create index if not exists idx_sigma_internos_reclasif_periodo
  on public.sigma_internos_reclasif_nic16 (anio, mes, activo);

create table if not exists public.sigma_internos_mod_eco (
  id bigserial primary key,
  anio smallint not null check (anio >= 2026),
  mes smallint not null check (mes between 1 and 12),
  semana smallint not null default 0,
  clasificacion text not null check (clasificacion in (
    'Interno',
    'Mantto Flota (OPEX)',
    'Mantto Infraestructura (OPEX)',
    'Admon'
  )),
  cuenta_aux text not null,
  tipo_equipo text,
  horas numeric(18, 2) not null default 0,
  total_usd numeric(18, 4) not null default 0,
  trabajadores_distintos integer not null default 0,
  registros integer not null default 0,
  fuente text not null default 'eco_horas_hombre',
  actualizado_en timestamptz not null default now()
);

create index if not exists idx_sigma_internos_mod_eco_periodo
  on public.sigma_internos_mod_eco (anio, mes, clasificacion, cuenta_aux);

alter table public.sigma_internos_reclasif_nic16 enable row level security;
alter table public.sigma_internos_mod_eco enable row level security;

grant usage on schema public to authenticated;
grant select on public.sigma_internos_reclasif_nic16 to authenticated;
grant select on public.sigma_internos_mod_eco to authenticated;

drop policy if exists "sigma_internos_reclasif_nic16_select" on public.sigma_internos_reclasif_nic16;
create policy "sigma_internos_reclasif_nic16_select"
  on public.sigma_internos_reclasif_nic16
  for select to authenticated using (true);

drop policy if exists "sigma_internos_mod_eco_select" on public.sigma_internos_mod_eco;
create policy "sigma_internos_mod_eco_select"
  on public.sigma_internos_mod_eco
  for select to authenticated using (true);
