-- SIGMA · Etapa 1B: Dataset oficial del Master Unificado (2024 → junio 2026)
-- Migración aditiva: SOLO crea tablas nuevas con prefijo sigma_oficial_*.
-- No altera ni borra tablas, columnas ni registros existentes.
-- Lectura: únicamente usuarios autenticados (authenticated). Sin acceso para anon.
-- Escritura: sin políticas para anon ni authenticated (solo escribe el script de carga con service_role).

create table if not exists public.sigma_oficial_cargas (
  id uuid primary key default gen_random_uuid(),
  archivo text not null,
  hoja text not null default 'Unificada',
  hash_archivo text not null,
  filas_leidas integer not null,
  filas_cargadas integer not null,
  incluye_conciliacion boolean not null default true,
  estado text not null default 'en_proceso' check (estado in ('en_proceso', 'activa', 'reemplazada', 'fallida')),
  notas text,
  cargado_por text,
  cargado_en timestamptz not null default now()
);

create table if not exists public.sigma_oficial_items (
  id bigserial primary key,
  carga_id uuid not null references public.sigma_oficial_cargas(id) on delete cascade,
  anio smallint not null check (anio between 2024 and 2026),
  mes smallint not null check (mes between 1 and 12),
  clasificacion text not null,
  categoria text not null,
  voz_gasto text,
  cuenta_aux text,
  ceco text,
  almacen text,
  fecha date,
  vale text,
  pedido text,
  codigo text,
  descripcion text,
  cantidad numeric(18, 4),
  unidad text,
  precio_final numeric(18, 4),
  precio_usd numeric(18, 4),
  total_usd numeric(18, 4) not null,
  ajuste text,
  es_ajuste boolean not null default false,
  tipo_linea text not null check (tipo_linea in ('Normal', 'Ajuste', 'Ajuste de conciliación')),
  origen text not null check (origen in ('Master', 'Ajuste de conciliación')),
  motivo text,
  semana smallint,
  fecha_hasta date,
  area text,
  actividad text,
  tiempo_total text,
  equipo text,
  posesion text,
  tarifa numeric(18, 4),
  tipo_equipo text,
  cuenta_descripcion text,
  cuenta_tipo_equipo text,
  cuenta_sysman text,
  cuenta_zona text,
  linea_produccion text,
  agrupador_linea_prod text,
  fila_origen integer
);

create table if not exists public.sigma_oficial_mod_hm (
  id bigserial primary key,
  carga_id uuid not null references public.sigma_oficial_cargas(id) on delete cascade,
  anio smallint not null check (anio between 2024 and 2026),
  mes smallint not null check (mes between 1 and 12),
  semana smallint not null default 0,
  clasificacion text not null,
  categoria text not null check (categoria in ('Mano de Obra Directa', 'Horas Máquina')),
  nivel_agrupacion text not null check (nivel_agrupacion in ('cuenta_semana', 'tipo_equipo_semana')),
  cuenta_aux text,
  tipo_equipo text,
  horas numeric(18, 2),
  total_usd numeric(18, 4) not null,
  trabajadores_distintos integer,
  registros integer not null
);

create table if not exists public.sigma_oficial_totales_mes (
  id bigserial primary key,
  carga_id uuid not null references public.sigma_oficial_cargas(id) on delete cascade,
  anio smallint not null check (anio between 2024 and 2026),
  mes smallint not null check (mes between 1 and 12),
  clasificacion text not null,
  categoria text not null,
  tipo_linea text not null check (tipo_linea in ('Normal', 'Ajuste', 'Ajuste de conciliación')),
  total_usd numeric(18, 4) not null,
  filas integer not null
);

create table if not exists public.sigma_oficial_totales_cuenta (
  id bigserial primary key,
  carga_id uuid not null references public.sigma_oficial_cargas(id) on delete cascade,
  anio smallint not null check (anio between 2024 and 2026),
  mes smallint not null check (mes between 1 and 12),
  clasificacion text not null,
  cuenta_aux text not null,
  categoria text not null,
  tipo_linea text not null check (tipo_linea in ('Normal', 'Ajuste', 'Ajuste de conciliación')),
  total_usd numeric(18, 4) not null,
  filas integer not null
);

-- Índices de consulta
create index if not exists idx_sigma_oficial_items_periodo
  on public.sigma_oficial_items (carga_id, anio, mes, clasificacion, categoria);
create index if not exists idx_sigma_oficial_items_cuenta
  on public.sigma_oficial_items (carga_id, cuenta_aux, anio, mes);
create index if not exists idx_sigma_oficial_mod_hm_lookup
  on public.sigma_oficial_mod_hm (carga_id, categoria, nivel_agrupacion, anio, mes);
create index if not exists idx_sigma_oficial_tot_mes_lookup
  on public.sigma_oficial_totales_mes (carga_id, anio, mes, clasificacion);
create index if not exists idx_sigma_oficial_tot_cta_lookup
  on public.sigma_oficial_totales_cuenta (carga_id, anio, mes, cuenta_aux);

-- RLS y permisos: lectura solo para authenticated; sin acceso anon; sin políticas de escritura
do $$
declare
  t text;
  tablas text[] := array[
    'sigma_oficial_cargas',
    'sigma_oficial_items',
    'sigma_oficial_mod_hm',
    'sigma_oficial_totales_mes',
    'sigma_oficial_totales_cuenta'
  ];
begin
  foreach t in array tablas loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, public', t);
    execute format('revoke insert, update, delete, truncate on table public.%I from authenticated', t);
    execute format('grant select on table public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', 'Lectura autenticados ' || t, t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (true)',
      'Lectura autenticados ' || t,
      t
    );
  end loop;
end $$;
