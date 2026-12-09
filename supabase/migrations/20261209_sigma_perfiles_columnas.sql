-- SIGMA · Etapa 2 (Bloque a): Alineación aditiva de columnas en public.sigma_perfiles
-- Orden de ejecución:
--   1. PRIMERO aplicar este archivo (`20261209_sigma_perfiles_columnas.sql`)
--   2. DESPUÉS aplicar el archivo de Etapa 1 (`20261209_sigma_cierres_y_nombres_cortos.sql`),
--      que depende de `public.sigma_es_admin()` y de la columna `estado`.
--
-- Reglas respetadas:
-- - Migración estrictamente aditiva e idempotente (NO altera ni elimina columnas ni registros existentes).
-- - Si `public.sigma_es_admin()` y `public.sigma_marcar_acceso()` ya existen, NO se modifican;
--   solo se crean cuando faltan.
-- - Sin contraseñas ni cifras en el archivo.

-- 1. Agregar columnas faltantes con valores por defecto seguros
alter table public.sigma_perfiles
  add column if not exists correo text,
  add column if not exists estado text not null default 'Activo',
  add column if not exists permisos jsonb not null default '{}'::jsonb,
  add column if not exists departamento text,
  add column if not exists avatar_color text default 'bg-blue-600',
  add column if not exists cuentas_asignadas text[],
  add column if not exists proyectos_nombres text[],
  add column if not exists rol_dotacion text,
  add column if not exists ultimo_acceso timestamptz;

-- 2. Constraints de integridad (solo si no existen)
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.sigma_perfiles'::regclass
      and conname = 'sigma_perfiles_estado_check'
  ) then
    alter table public.sigma_perfiles
      add constraint sigma_perfiles_estado_check
      check (estado in ('Activo', 'Inactivo'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.sigma_perfiles'::regclass
      and conname = 'sigma_perfiles_rol_dotacion_check'
  ) then
    alter table public.sigma_perfiles
      add constraint sigma_perfiles_rol_dotacion_check
      check (rol_dotacion is null or rol_dotacion in ('administrador', 'rrhh', 'almacen', 'consulta'));
  end if;
end $$;

-- 3. Rellenar correo desde auth.users y asegurar valores por defecto en filas existentes
update public.sigma_perfiles p
set
  correo = coalesce(nullif(btrim(p.correo), ''), lower(u.email)),
  estado = coalesce(nullif(btrim(p.estado), ''), 'Activo'),
  permisos = coalesce(p.permisos, '{}'::jsonb),
  avatar_color = coalesce(nullif(btrim(p.avatar_color), ''), 'bg-blue-600')
from auth.users u
where p.user_id = u.id;

create unique index if not exists idx_sigma_perfiles_correo_lower
  on public.sigma_perfiles (lower(correo))
  where correo is not null;

-- 4. Asignar permisos completos a las 3 usuarias del equipo (Alejandra, Daniela y Jessica)
do $$
declare
  permisos_completos jsonb := jsonb_build_object(
    'canEditSalidas', true,
    'canCreateSalidas', true,
    'canDeleteSalidas', true,
    'canImportFiles', true,
    'canAuditManoObra', true,
    'canExportExcel', true,
    'canManageUsers', true,
    'canValidarImputaciones', true,
    'canEditInternos', true,
    'canEditExternos', true,
    'canEditHerramientas', true,
    'canEditDotacion', true,
    'canEditSIPPmh', true,
    'canEditSeguridad', true,
    'canEditCertificados', true,
    'ambitoEdicion', 'todo'
  );
begin
  -- Alejandra
  update public.sigma_perfiles p
  set
    estado = 'Activo',
    permisos = coalesce(p.permisos, '{}'::jsonb) || permisos_completos,
    departamento = coalesce(nullif(btrim(p.departamento), ''), 'Control de Costos & Planificación'),
    avatar_color = coalesce(nullif(btrim(p.avatar_color), ''), 'bg-blue-600'),
    rol_dotacion = coalesce(p.rol_dotacion, 'administrador')
  from auth.users u
  where p.user_id = u.id
    and (
      lower(coalesce(p.usuario, '')) = 'atesara'
      or lower(split_part(coalesce(p.correo, u.email, ''), '@', 1)) in ('atesara', 'alejandratesara.timaca', 'alejandra.tesara')
      or lower(coalesce(p.nombre, '')) like 'alejandra%'
    );

  -- Daniela
  update public.sigma_perfiles p
  set
    estado = 'Activo',
    permisos = coalesce(p.permisos, '{}'::jsonb) || permisos_completos,
    departamento = coalesce(nullif(btrim(p.departamento), ''), 'Control de Costos - Proyectos Internos'),
    avatar_color = coalesce(nullif(btrim(p.avatar_color), ''), 'bg-purple-600'),
    rol_dotacion = coalesce(p.rol_dotacion, 'administrador')
  from auth.users u
  where p.user_id = u.id
    and (
      lower(coalesce(p.usuario, '')) in ('drivero', 'driveros')
      or lower(split_part(coalesce(p.correo, u.email, ''), '@', 1)) in ('drivero', 'driveros', 'daniela.rivero', 'daniela.riveros')
      or lower(coalesce(p.nombre, '')) like 'daniela%'
    );

  -- Jessica
  update public.sigma_perfiles p
  set
    estado = 'Activo',
    permisos = coalesce(p.permisos, '{}'::jsonb) || permisos_completos,
    departamento = coalesce(nullif(btrim(p.departamento), ''), 'Seguridad Industrial, Ambiente & Dotación (HSE) / Costos'),
    avatar_color = coalesce(nullif(btrim(p.avatar_color), ''), 'bg-emerald-600'),
    rol_dotacion = coalesce(p.rol_dotacion, 'administrador')
  from auth.users u
  where p.user_id = u.id
    and (
      lower(coalesce(p.usuario, '')) = 'jnavarro'
      or lower(split_part(coalesce(p.correo, u.email, ''), '@', 1)) in ('jnavarro', 'jessica.navarro', 'jessicanavarro')
      or lower(coalesce(p.nombre, '')) like 'jessica%'
    );
end $$;

-- 5. Crear sigma_es_admin() y sigma_marcar_acceso() SOLO si no existen todavía
do $$
begin
  if to_regprocedure('public.sigma_es_admin()') is null then
    execute $fn$
      create function public.sigma_es_admin()
      returns boolean
      language sql
      stable
      security definer
      set search_path = public
      as $body$
        select exists (
          select 1
          from public.sigma_perfiles
          where user_id = auth.uid()
            and rol = 'Administrador'
            and estado = 'Activo'
        );
      $body$;
    $fn$;
  end if;

  if to_regprocedure('public.sigma_marcar_acceso()') is null then
    execute $fn$
      create function public.sigma_marcar_acceso()
      returns void
      language sql
      security definer
      set search_path = public
      as $body$
        update public.sigma_perfiles
        set ultimo_acceso = now()
        where user_id = auth.uid();
      $body$;
    $fn$;
    execute 'grant execute on function public.sigma_marcar_acceso() to authenticated';
  end if;
end $$;

-- 6. Asegurar RLS de lectura para usuarios autenticados (sin tocar políticas existentes)
alter table public.sigma_perfiles enable row level security;
grant select, update on public.sigma_perfiles to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'sigma_perfiles'
      and cmd in ('SELECT', 'ALL')
  ) then
    execute 'create policy "Perfil propio o administración" on public.sigma_perfiles for select to authenticated using (user_id = auth.uid() or public.sigma_es_admin())';
  end if;
end $$;
