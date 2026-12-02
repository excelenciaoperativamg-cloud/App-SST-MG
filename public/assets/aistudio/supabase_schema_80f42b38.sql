-- MG MOVILIDAD SEGURA - esquema inicial Supabase
-- Ejecutar completo en Supabase > SQL Editor > New query.
-- No usa service_role en el navegador. RLS limita acceso a usuarios autenticados con perfil activo.

create extension if not exists pgcrypto;

create table if not exists public.mg_perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text,
  rol text not null default 'consulta' check (rol in ('admin','pesv','consulta')),
  sedes_permitidas text[] not null default '{}',
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.mg_trabajadores (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  cedula text not null unique,
  area text not null,
  sede text not null check (sede in ('HA','SC','MG')),
  tipo_usuario text not null default 'Trabajador',
  estado text not null default 'Activo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.mg_vehiculos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('Carro','Motocicleta','Motocicleta eléctrica','Patineta eléctrica','Bicicleta')),
  placa text,
  tarjeta_propiedad text,
  codigo_interno text unique,
  trabajador_id uuid not null references public.mg_trabajadores(id),
  cedula_responsable text not null,
  area text not null,
  sede text not null check (sede in ('HA','SC','MG')),
  foto_path text,
  created_at timestamptz not null default now(),
  unique (placa),
  unique (tarjeta_propiedad)
);

create table if not exists public.mg_comparendos (
  id uuid primary key default gen_random_uuid(),
  consecutivo text not null unique,
  trabajador_id uuid not null references public.mg_trabajadores(id),
  vehiculo_id uuid not null references public.mg_vehiculos(id),
  sede text not null check (sede in ('HA','SC','MG')),
  fecha date not null default current_date,
  hora time,
  lugar text,
  observaciones text,
  respuestas jsonb not null default '{}'::jsonb,
  hallazgos text[] not null default '{}',
  estado_seguimiento text not null default 'Pendiente',
  created_at timestamptz not null default now()
);

create table if not exists public.mg_documentos (
  id uuid primary key default gen_random_uuid(),
  vehiculo_id uuid not null references public.mg_vehiculos(id),
  sede text not null check (sede in ('HA','SC','MG')),
  nombre_documento text not null,
  numero_documento text,
  fecha_expedicion date,
  fecha_vencimiento date,
  archivo_path text not null,
  created_at timestamptz not null default now()
);


-- Validar que el vehículo y el comparendo correspondan a la sede del trabajador/vehículo.
create or replace function public.mg_validar_sede_vehiculo()
returns trigger language plpgsql set search_path=public as $$
declare sede_trabajador text;
begin
  select sede into sede_trabajador from public.mg_trabajadores where id=new.trabajador_id;
  if sede_trabajador is null or sede_trabajador <> new.sede then
    raise exception 'La sede del vehículo debe coincidir con la sede del trabajador responsable.';
  end if;
  return new;
end $$;
drop trigger if exists mg_vehiculo_sede_check on public.mg_vehiculos;
create trigger mg_vehiculo_sede_check before insert or update on public.mg_vehiculos
for each row execute function public.mg_validar_sede_vehiculo();

create or replace function public.mg_validar_sede_comparendo()
returns trigger language plpgsql set search_path=public as $$
declare sede_trabajador text; sede_vehiculo text;
begin
  select sede into sede_trabajador from public.mg_trabajadores where id=new.trabajador_id;
  select sede into sede_vehiculo from public.mg_vehiculos where id=new.vehiculo_id;
  if sede_trabajador is null or sede_vehiculo is null or sede_trabajador <> new.sede or sede_vehiculo <> new.sede then
    raise exception 'El trabajador, vehículo y comparendo deben pertenecer a la misma sede.';
  end if;
  return new;
end $$;
drop trigger if exists mg_comparendo_sede_check on public.mg_comparendos;
create trigger mg_comparendo_sede_check before insert or update on public.mg_comparendos
for each row execute function public.mg_validar_sede_comparendo();

create index if not exists mg_vehiculos_trabajador_idx on public.mg_vehiculos(trabajador_id);
create index if not exists mg_comparendos_trabajador_idx on public.mg_comparendos(trabajador_id);
create index if not exists mg_comparendos_sede_fecha_idx on public.mg_comparendos(sede,fecha);
create index if not exists mg_documentos_vehiculo_idx on public.mg_documentos(vehiculo_id);
create index if not exists mg_documentos_vencimiento_idx on public.mg_documentos(fecha_vencimiento);

-- Mantener actualizaciones sincronizadas por Realtime.
alter table public.mg_trabajadores replica identity full;
alter table public.mg_vehiculos replica identity full;
alter table public.mg_comparendos replica identity full;
alter table public.mg_documentos replica identity full;

do $$ begin
  alter publication supabase_realtime add table public.mg_trabajadores;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.mg_vehiculos;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.mg_comparendos;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.mg_documentos;
exception when duplicate_object then null; when undefined_object then null; end $$;

alter table public.mg_perfiles enable row level security;
alter table public.mg_trabajadores enable row level security;
alter table public.mg_vehiculos enable row level security;
alter table public.mg_comparendos enable row level security;
alter table public.mg_documentos enable row level security;

create or replace function public.mg_usuario_activo()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.mg_perfiles p where p.id=auth.uid() and p.activo=true); $$;

create or replace function public.mg_puede_ver_sede(s text)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.mg_perfiles p where p.id=auth.uid() and p.activo=true and (p.rol='admin' or s=any(p.sedes_permitidas))); $$;

create or replace function public.mg_es_editor()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.mg_perfiles p where p.id=auth.uid() and p.activo=true and p.rol in ('admin','pesv')); $$;

grant execute on function public.mg_usuario_activo() to authenticated;
grant execute on function public.mg_puede_ver_sede(text) to authenticated;
grant execute on function public.mg_es_editor() to authenticated;

drop policy if exists mg_perfiles_self_read on public.mg_perfiles;
create policy mg_perfiles_self_read on public.mg_perfiles for select to authenticated using (id=auth.uid());

do $$ declare t text; begin
  foreach t in array array['mg_trabajadores','mg_vehiculos','mg_comparendos','mg_documentos'] loop
    execute format('drop policy if exists %I on public.%I',t||'_read',t);
    execute format('create policy %I on public.%I for select to authenticated using (public.mg_puede_ver_sede(sede))',t||'_read',t);
    execute format('drop policy if exists %I on public.%I',t||'_insert',t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.mg_es_editor() and public.mg_puede_ver_sede(sede))',t||'_insert',t);
    execute format('drop policy if exists %I on public.%I',t||'_update',t);
    execute format('create policy %I on public.%I for update to authenticated using (public.mg_es_editor() and public.mg_puede_ver_sede(sede)) with check (public.mg_es_editor() and public.mg_puede_ver_sede(sede))',t||'_update',t);
    execute format('drop policy if exists %I on public.%I',t||'_delete',t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.mg_es_editor() and public.mg_puede_ver_sede(sede))',t||'_delete',t);
  end loop;
end $$;

-- Almacenamiento privado para documentos y fotografías.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('mg-archivos','mg-archivos',false,15728640,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false;

drop policy if exists mg_storage_select on storage.objects;
create policy mg_storage_select on storage.objects for select to authenticated
using (bucket_id='mg-archivos' and public.mg_usuario_activo() and public.mg_puede_ver_sede(split_part(name,'/',2)));
drop policy if exists mg_storage_insert on storage.objects;
create policy mg_storage_insert on storage.objects for insert to authenticated
with check (bucket_id='mg-archivos' and public.mg_usuario_activo() and public.mg_puede_ver_sede(split_part(name,'/',2)));
drop policy if exists mg_storage_update on storage.objects;
create policy mg_storage_update on storage.objects for update to authenticated
using (bucket_id='mg-archivos' and public.mg_usuario_activo() and public.mg_puede_ver_sede(split_part(name,'/',2)))
with check (bucket_id='mg-archivos' and public.mg_usuario_activo() and public.mg_puede_ver_sede(split_part(name,'/',2)));
drop policy if exists mg_storage_delete on storage.objects;
create policy mg_storage_delete on storage.objects for delete to authenticated
using (bucket_id='mg-archivos' and public.mg_usuario_activo() and public.mg_puede_ver_sede(split_part(name,'/',2)));

-- IMPORTANTE: después de crear el primer usuario en Authentication > Users,
-- inserta su perfil como administrador con este SQL, sustituyendo el UUID:
-- insert into public.mg_perfiles(id,nombre,rol,sedes_permitidas,activo)
-- values ('UUID_DEL_USUARIO','Administrador MG','admin',array['HA','SC','MG'],true);
