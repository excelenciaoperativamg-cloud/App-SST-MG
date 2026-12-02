-- MG MOVILIDAD SEGURA - actualización de códigos, QR público y comparendos públicos
-- Ejecutar una sola vez en Supabase > SQL Editor > New query.
-- No desactiva RLS ni expone tablas completas.

alter table public.mg_vehiculos add column if not exists soat_vencimiento date;
alter table public.mg_vehiculos add column if not exists tecnomecanica_vencimiento date;
alter table public.mg_vehiculos add column if not exists licencia_vencimiento date;

-- Código consecutivo único por clase de vehículo sin placa.
create or replace function public.mg_siguiente_codigo_vehiculo(p_tipo text)
returns text
language plpgsql
security definer
set search_path=public
as $$
declare v_prefix text; v_next integer;
begin
  if not public.mg_es_editor() then raise exception 'No tienes permiso para generar códigos.'; end if;
  v_prefix := case p_tipo
    when 'Bicicleta' then 'MG-BIC'
    when 'Motocicleta eléctrica' then 'MG-ME'
    when 'Patineta eléctrica' then 'MG-PE'
    else null end;
  if v_prefix is null then raise exception 'Tipo de vehículo no válido para código interno.'; end if;
  perform pg_advisory_xact_lock(hashtext(v_prefix));
  select coalesce(max(substring(codigo_interno from length(v_prefix)+2)::integer),0)+1
    into v_next
    from public.mg_vehiculos
    where codigo_interno ~ ('^' || v_prefix || '-[0-9]+$');
  return v_prefix || '-' || lpad(v_next::text,3,'0');
end;
$$;
revoke all on function public.mg_siguiente_codigo_vehiculo(text) from public, anon;
grant execute on function public.mg_siguiente_codigo_vehiculo(text) to authenticated;

-- Consulta pública: solo devuelve campos autorizados. No devuelve cédula,
-- licencia, teléfono, documentos adjuntos ni datos personales sensibles.
create or replace function public.mg_consultar_vehiculo_publico(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path=public
as $$
  select jsonb_build_object(
    'id',v.id,
    'tipo',v.tipo,
    'identificacion',coalesce(nullif(v.placa,''),v.codigo_interno),
    'responsable',w.nombre,
    'area',v.area,
    'sede',v.sede,
    'soat_vencimiento',v.soat_vencimiento,
    'tecnomecanica_vencimiento',v.tecnomecanica_vencimiento
  )
  from public.mg_vehiculos v
  join public.mg_trabajadores w on w.id=v.trabajador_id
  where v.id=p_id;
$$;
revoke all on function public.mg_consultar_vehiculo_publico(uuid) from public;
grant execute on function public.mg_consultar_vehiculo_publico(uuid) to anon, authenticated;

-- Registro público de comparendo desde el QR. La función obtiene trabajador y
-- sede desde el vehículo; el visitante no puede elegir ni falsificar esos datos.
create or replace function public.mg_registrar_comparendo_publico(
  p_vehiculo_id uuid,
  p_fecha date,
  p_hora time,
  p_lugar text,
  p_observaciones text,
  p_respuestas jsonb,
  p_hallazgos text[]
)
returns text
language plpgsql
security definer
set search_path=public
as $$
declare v public.mg_vehiculos%rowtype; v_consecutivo text;
begin
  if p_vehiculo_id is null or p_fecha is null or p_hora is null then
    raise exception 'Faltan datos obligatorios del comparendo.';
  end if;
  if coalesce(array_length(p_hallazgos,1),0)<1 or coalesce(array_length(p_hallazgos,1),0)>12 then
    raise exception 'Debe registrar al menos un incumplimiento.';
  end if;
  if length(coalesce(p_lugar,''))>250 or length(coalesce(p_observaciones,''))>3000 then
    raise exception 'El texto supera la longitud permitida.';
  end if;
  if p_fecha > current_date then
    raise exception 'La fecha del comparendo no puede ser futura.';
  end if;
  if jsonb_typeof(coalesce(p_respuestas,'{}'::jsonb)) <> 'object' then
    raise exception 'Las respuestas del formulario no tienen un formato válido.';
  end if;
  if exists (
    select 1 from jsonb_each_text(coalesce(p_respuestas,'{}'::jsonb)) r
    where r.value not in ('No aplica','Cumple','No cumple')
  ) then
    raise exception 'Se encontró una respuesta no válida.';
  end if;
  if exists (
    select 1 from unnest(p_hallazgos) h
    where not (coalesce(p_respuestas,'{}'::jsonb) ? h)
       or coalesce(p_respuestas,'{}'::jsonb)->>h <> 'No cumple'
  ) then
    raise exception 'Los hallazgos deben coincidir con respuestas marcadas como No cumple.';
  end if;
  select * into v from public.mg_vehiculos where id=p_vehiculo_id;
  if not found then raise exception 'No se encontró el vehículo.'; end if;
  if exists (
    select 1 from public.mg_comparendos c
    where c.vehiculo_id=p_vehiculo_id
      and c.created_at > now() - interval '60 seconds'
  ) then
    raise exception 'Ya se registró un comparendo para este vehículo hace menos de un minuto. Espera antes de volver a enviar.';
  end if;
  v_consecutivo := 'MG-PUB-' || to_char(clock_timestamp(),'YYYYMMDDHH24MISS') || '-' || upper(substr(md5(random()::text || clock_timestamp()::text || pg_backend_pid()::text),1,6));
  insert into public.mg_comparendos(
    consecutivo,trabajador_id,vehiculo_id,sede,fecha,hora,lugar,observaciones,respuestas,hallazgos,estado_seguimiento
  ) values (
    v_consecutivo,v.trabajador_id,v.id,v.sede,p_fecha,p_hora,
    nullif(trim(p_lugar),''),nullif(trim(p_observaciones),''),coalesce(p_respuestas,'{}'::jsonb),p_hallazgos,'Pendiente'
  );
  return v_consecutivo;
end;
$$;
revoke all on function public.mg_registrar_comparendo_publico(uuid,date,time,text,text,jsonb,text[]) from public;
grant execute on function public.mg_registrar_comparendo_publico(uuid,date,time,text,text,jsonb,text[]) to anon, authenticated;

-- Mantener las políticas existentes. No se conceden SELECT/INSERT públicos
-- directos sobre las tablas mg_trabajadores, mg_vehiculos o mg_comparendos.


-- Buscador público del QR general: solo expone identificación y tipo de vehículo.
-- No devuelve nombre, cédula, sede ni otros datos personales.
create or replace function public.mg_buscar_vehiculo_comparendo_publico(p_busqueda text)
returns jsonb
language plpgsql
stable
security definer
set search_path=public
as $$
declare v_q text; v_result jsonb;
begin
  v_q := regexp_replace(upper(trim(coalesce(p_busqueda,''))), '[%_\\]', '', 'g');
  if length(v_q) < 3 then
    raise exception 'Escribe al menos 3 caracteres para buscar.';
  end if;
  select coalesce(jsonb_agg(x.item), '[]'::jsonb) into v_result
  from (
    select jsonb_build_object(
      'id',v.id,
      'tipo',v.tipo,
      'identificacion',coalesce(nullif(v.placa,''),v.codigo_interno)
    ) as item
    from public.mg_vehiculos v
    where upper(coalesce(v.placa,'')) like '%' || v_q || '%'
       or upper(coalesce(v.codigo_interno,'')) like '%' || v_q || '%'
    order by coalesce(nullif(v.placa,''),v.codigo_interno)
    limit 10
  ) x;
  return v_result;
end;
$$;
revoke all on function public.mg_buscar_vehiculo_comparendo_publico(text) from public;
grant execute on function public.mg_buscar_vehiculo_comparendo_publico(text) to anon, authenticated;

-- Eliminación definitiva protegida: solo editores y únicamente si no hay historial.
create or replace function public.mg_eliminar_trabajador_sin_historial(p_trabajador_id uuid)
returns void
language plpgsql
security definer
set search_path=public
as $$
declare v_sede text;
begin
  if not public.mg_es_editor() then
    raise exception 'No tienes permiso para eliminar trabajadores.';
  end if;
  select sede into v_sede from public.mg_trabajadores where id=p_trabajador_id;
  if not found then raise exception 'No se encontró el trabajador.'; end if;
  if not public.mg_puede_ver_sede(v_sede) then
    raise exception 'No tienes permiso para administrar esta sede.';
  end if;
  if exists(select 1 from public.mg_vehiculos where trabajador_id=p_trabajador_id)
     or exists(select 1 from public.mg_comparendos where trabajador_id=p_trabajador_id) then
    raise exception 'El trabajador tiene vehículos o comparendos asociados. Debe desactivarse para conservar el historial.';
  end if;
  delete from public.mg_trabajadores where id=p_trabajador_id;
end;
$$;
revoke all on function public.mg_eliminar_trabajador_sin_historial(uuid) from public, anon;
grant execute on function public.mg_eliminar_trabajador_sin_historial(uuid) to authenticated;
