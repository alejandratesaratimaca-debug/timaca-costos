-- TIMACA Costos (SIGMA + Núcleo SIP + Proyectos Internos):
-- Persistencia compartida en la nube con Supabase para que Alejandra, Daniela y el equipo vean y guarden los mismos cambios.
-- Ejecutar una vez en Supabase (SQL Editor). Es idempotente y se puede volver a correr sin duplicar datos.

-- 1. Reclasificaciones, traslados de rezagadas, abonos/recepciones y ajustes de alertas SIP
create table if not exists public.costos_correcciones (
  record_key text primary key,
  tipo_item text,
  documento text,
  codigo text,
  nueva_cuenta text,
  nuevo_proyecto text,
  nuevo_mes text,
  motivo text,
  usuario text,
  payload jsonb not null default '{}'::jsonb,
  activo boolean not null default true,
  updated_at timestamptz not null default now()
);

create index if not exists idx_costos_correcciones_activo on public.costos_correcciones (activo, updated_at desc);

-- 2. Reclasificaciones CAPEX <-> OPEX por equipo de flota
create table if not exists public.costos_capex_flota (
  cuenta_aux text primary key,
  is_capex boolean not null,
  motivo text,
  ano integer default 2026,
  mes text default 'noviembre',
  usuario text,
  updated_at timestamptz not null default now()
);

-- 3. Asignación de Cuentas Auxiliares en Tabla MDO / ECO
create table if not exists public.costos_mdo_asignaciones (
  item_key text primary key,
  item_id bigint,
  codigo text,
  cuenta_aux text not null,
  datos_descripcion text,
  tipo_costo text,
  tipo_equipo text,
  aplicar_a_todo_equipo boolean not null default false,
  ano integer default 2026,
  mes text default 'noviembre',
  usuario text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_costos_mdo_asignaciones_mes on public.costos_mdo_asignaciones (ano, mes, codigo);

-- 4. Catálogo de Precios Manuales y Decisiones de Precios
create table if not exists public.costos_precios_manuales (
  codigo text primary key,
  precio numeric not null,
  motivo text,
  fecha_texto text,
  estatus text,
  var_pct numeric,
  origen text not null default 'catalogo',
  usuario text,
  activo boolean not null default true,
  updated_at timestamptz not null default now()
);

create index if not exists idx_costos_precios_manuales_activo on public.costos_precios_manuales (activo, origen);

-- Seguridad y permisos:
-- Habilitar RLS y permitir lectura/escritura controlada para sesiones de SIGMA (anon + authenticated),
-- manteniendo aisladas las tablas sensibles (sigma_perfiles y esquema dotacion).
alter table public.costos_correcciones enable row level security;
alter table public.costos_capex_flota enable row level security;
alter table public.costos_mdo_asignaciones enable row level security;
alter table public.costos_precios_manuales enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.costos_correcciones to anon, authenticated;
grant select, insert, update, delete on public.costos_capex_flota to anon, authenticated;
grant select, insert, update, delete on public.costos_mdo_asignaciones to anon, authenticated;
grant select, insert, update, delete on public.costos_precios_manuales to anon, authenticated;

drop policy if exists "costos_correcciones_equipo_timaca" on public.costos_correcciones;
create policy "costos_correcciones_equipo_timaca" on public.costos_correcciones
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "costos_capex_flota_equipo_timaca" on public.costos_capex_flota;
create policy "costos_capex_flota_equipo_timaca" on public.costos_capex_flota
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "costos_mdo_asignaciones_equipo_timaca" on public.costos_mdo_asignaciones;
create policy "costos_mdo_asignaciones_equipo_timaca" on public.costos_mdo_asignaciones
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "costos_precios_manuales_equipo_timaca" on public.costos_precios_manuales;
create policy "costos_precios_manuales_equipo_timaca" on public.costos_precios_manuales
  for all to anon, authenticated using (true) with check (true);

-- Realtime opcional (no falla si la publicación no existe o ya contiene las tablas)
do $$
declare tbl text;
begin
  foreach tbl in array array['costos_correcciones', 'costos_capex_flota', 'costos_mdo_asignaciones', 'costos_precios_manuales'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    exception when others then
      null;
    end;
  end loop;
end;
$$;
