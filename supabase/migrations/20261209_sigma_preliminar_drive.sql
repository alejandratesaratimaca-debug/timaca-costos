-- SIGMA · Etapa 2B: Dataset preliminar desde Google Drive y SIP en vivo (julio 2026 en adelante)
-- Migración aditiva: SOLO crea tablas nuevas con prefijo sigma_preliminar_*.
-- No altera ni borra tablas, columnas ni registros existentes.
-- Sin datos personales: MOD se almacena agregada por cuenta x semana con conteo de trabajadores distintos.
-- Lectura: únicamente usuarios autenticados (authenticated). Sin acceso para anon.
-- Escritura: sin políticas para anon ni authenticated (solo escribe el backend con SUPABASE_SERVICE_ROLE_KEY).

create table if not exists public.sigma_preliminar_cargas (
  id uuid primary key default gen_random_uuid(),
  origen text not null default 'manual_ui' check (origen in ('apps_script', 'manual_ui', 'api')),
  estado text not null default 'en_proceso' check (estado in ('en_proceso', 'activa', 'parcial', 'fallida')),
  archivos_procesados integer not null default 0,
  archivos_omitidos integer not null default 0,
  filas_cargadas integer not null default 0,
  alertas_count integer not null default 0,
  solicitado_por text,
  notas text,
  iniciado_en timestamptz not null default now(),
  finalizado_en timestamptz
);

create table if not exists public.sigma_preliminar_archivos (
  drive_file_id text primary key,
  fuente text not null check (fuente in ('drive', 'sip_live')),
  categoria text not null check (categoria in (
    'Materiales Directos',
    'Servicios Directos',
    'Mano de Obra Directa',
    'Horas Máquina',
    'Costos Indirectos'
  )),
  carpeta text,
  nombre text not null,
  fecha_modificacion text,
  filas integer not null default 0,
  estado text not null default 'ok' check (estado in ('ok', 'con_alertas', 'error', 'pendiente')),
  alertas jsonb not null default '[]'::jsonb,
  ultima_carga_id uuid references public.sigma_preliminar_cargas(id) on delete set null,
  actualizado_en timestamptz not null default now()
);

create table if not exists public.sigma_preliminar_items (
  id bigserial primary key,
  drive_file_id text not null references public.sigma_preliminar_archivos(drive_file_id) on delete cascade,
  anio smallint not null check (anio >= 2026),
  mes smallint not null check (mes between 1 and 12),
  clasificacion text not null,
  categoria text not null check (categoria in (
    'Materiales Directos',
    'Servicios Directos',
    'Horas Máquina',
    'Costos Indirectos'
  )),
  voz_gasto text,
  cuenta_aux text not null,
  fecha date,
  vale text,
  pedido text,
  codigo text,
  descripcion text,
  cantidad numeric(18, 4),
  unidad text,
  precio_usd numeric(18, 4),
  total_usd numeric(18, 4) not null,
  es_ajuste boolean not null default false,
  tipo_linea text not null default 'Normal' check (tipo_linea in ('Normal', 'Ajuste')),
  equipo text,
  codigo_equipo text,
  tipo_equipo text,
  zona text,
  tarifa numeric(18, 4),
  fuente text not null
);

create table if not exists public.sigma_preliminar_mod (
  id bigserial primary key,
  drive_file_id text not null references public.sigma_preliminar_archivos(drive_file_id) on delete cascade,
  anio smallint not null check (anio >= 2026),
  mes smallint not null check (mes between 1 and 12),
  semana smallint not null default 0,
  clasificacion text not null,
  cuenta_aux text not null,
  horas numeric(18, 2) not null default 0,
  total_usd numeric(18, 4) not null,
  trabajadores_distintos integer not null default 0,
  registros integer not null default 0,
  fuente text not null
);

create table if not exists public.sigma_preliminar_alertas (
  id bigserial primary key,
  carga_id uuid references public.sigma_preliminar_cargas(id) on delete set null,
  drive_file_id text references public.sigma_preliminar_archivos(drive_file_id) on delete cascade,
  anio smallint,
  mes smallint,
  categoria text,
  tipo_alerta text not null check (tipo_alerta in (
    'fecha_invalida',
    'sin_fecha',
    'sin_cuenta_aux',
    'archivo_faltante',
    'sip_faltante',
    'zona_faltante',
    'tarifa_diferencia',
    'nombre_anomalo',
    'archivo_historico_ignorado',
    'error_archivo'
  )),
  severidad text not null default 'warning' check (severidad in ('info', 'warning', 'error')),
  mensaje text not null,
  detalle jsonb not null default '{}'::jsonb,
  resuelta boolean not null default false,
  creada_en timestamptz not null default now()
);

-- Índices de consulta
create index if not exists idx_sigma_preliminar_items_periodo
  on public.sigma_preliminar_items (anio, mes, clasificacion, categoria);
create index if not exists idx_sigma_preliminar_items_file
  on public.sigma_preliminar_items (drive_file_id);
create index if not exists idx_sigma_preliminar_items_cuenta
  on public.sigma_preliminar_items (anio, mes, cuenta_aux);

create index if not exists idx_sigma_preliminar_mod_periodo
  on public.sigma_preliminar_mod (anio, mes, clasificacion);
create index if not exists idx_sigma_preliminar_mod_file
  on public.sigma_preliminar_mod (drive_file_id);

create index if not exists idx_sigma_preliminar_alertas_estado
  on public.sigma_preliminar_alertas (resuelta, anio, mes, categoria);

-- RLS y permisos: lectura solo para authenticated; sin acceso anon; sin políticas de escritura
do $$
declare
  t text;
begin
  foreach t in array array[
    'sigma_preliminar_cargas',
    'sigma_preliminar_archivos',
    'sigma_preliminar_items',
    'sigma_preliminar_mod',
    'sigma_preliminar_alertas'
  ] loop
    execute format('alter table public.%I enable row level security;', t);
    execute format('revoke all on table public.%I from anon;', t);
    execute format('grant select on table public.%I to authenticated;', t);
    execute format('drop policy if exists %I on public.%I;', 'sigma_auth_read_' || t, t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (true);',
      'sigma_auth_read_' || t,
      t
    );
  end loop;
end $$;
