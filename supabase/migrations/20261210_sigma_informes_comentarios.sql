-- TIMACA Costos (SIGMA · Etapa 8):
-- Migración aditiva (NO ejecutar sin revisión/aprobación).
--   sigma_informes_comentarios: almacena los comentarios editables por mes y lámina
--   de los Informes de Gestión (PPTX) (§10.1 punto 3).
--   RLS: SELECT, INSERT y UPDATE para authenticated; sin acceso anon.
-- No altera ninguna tabla ni columna existente. Idempotente.

create table if not exists public.sigma_informes_comentarios (
  id uuid primary key default gen_random_uuid(),
  anio integer not null check (anio >= 2024 and anio <= 2100),
  mes integer not null check (mes >= 1 and mes <= 12),
  tipo_informe text not null default 'externos' check (tipo_informe in ('externos', 'internos')),
  clave_lamina text not null,
  comentario text not null default '',
  es_automatico boolean not null default false,
  usuario text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_sigma_informes_comentarios_clave unique (anio, mes, tipo_informe, clave_lamina)
);

create index if not exists idx_sigma_informes_comentarios_periodo
  on public.sigma_informes_comentarios (anio, mes, tipo_informe);

alter table public.sigma_informes_comentarios enable row level security;

revoke all on table public.sigma_informes_comentarios from anon;
revoke all on table public.sigma_informes_comentarios from authenticated;
grant select, insert, update on table public.sigma_informes_comentarios to authenticated;

drop policy if exists "sigma_informes_comentarios_select" on public.sigma_informes_comentarios;
create policy "sigma_informes_comentarios_select"
  on public.sigma_informes_comentarios
  for select
  to authenticated
  using (true);

drop policy if exists "sigma_informes_comentarios_insert" on public.sigma_informes_comentarios;
create policy "sigma_informes_comentarios_insert"
  on public.sigma_informes_comentarios
  for insert
  to authenticated
  with check (true);

drop policy if exists "sigma_informes_comentarios_update" on public.sigma_informes_comentarios;
create policy "sigma_informes_comentarios_update"
  on public.sigma_informes_comentarios
  for update
  to authenticated
  using (true)
  with check (true);
