-- Coliseo: equipos, modelos y estado del torneo (docs/web.md §7).
--
-- Seguridad (docs/web.md §4): RLS activado en todas las tablas y permisos explícitos.
-- Solo el servidor (rol service_role, con la clave secreta) lee y escribe. El navegador
-- (rol anon, con la clave pública) solo puede leer torneo_estado, que es lo que escucha
-- el proyector por Realtime.

-- Equipos ---------------------------------------------------------------------------------

create table public.equipos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique check (char_length(btrim(nombre)) between 1 and 40),
  -- Del código de equipo solo se guarda su hash (docs/contratos.md §5).
  codigo_hash text not null unique,
  creado_en timestamptz not null default now()
);

-- Modelos ---------------------------------------------------------------------------------

create table public.modelos (
  id uuid primary key default gen_random_uuid(),
  equipo_id uuid not null references public.equipos (id) on delete cascade,
  -- Secuencial por equipo: #1, #2, #3…
  numero integer not null check (numero >= 1),
  nombre text not null check (char_length(nombre) between 1 and 80),
  algoritmo text not null check (algoritmo in ('arbol', 'bosque', 'boosting')),
  json jsonb not null,
  tamano_bytes integer not null check (tamano_bytes > 0),
  -- Acierto que midió el notebook (0–1), tal como lo envía el alumno.
  acierto_notebook double precision,
  -- Acierto en el test oculto (0–1), calculado por el servidor.
  nota_test_oculto double precision,
  creado_en timestamptz not null default now(),
  unique (equipo_id, numero)
);

-- Estado del torneo: una sola fila ----------------------------------------------------------

create table public.torneo_estado (
  id boolean primary key default true check (id),
  fase text not null default 'preparacion' check (
    fase in (
      'preparacion', 'entrenamiento', 'mercado_cerrado',
      'ronda_1', 'bonus_1', 'ronda_2', 'bonus_2', 'final', 'premios'
    )
  ),
  ronda integer check (ronda between 1 and 3),
  subronda integer check (subronda >= 1),
  actualizado_en timestamptz not null default now()
);

insert into public.torneo_estado default values;

-- Seguridad -------------------------------------------------------------------------------

alter table public.equipos enable row level security;
alter table public.modelos enable row level security;
alter table public.torneo_estado enable row level security;

revoke all on public.equipos, public.modelos, public.torneo_estado from anon, authenticated;

grant select, insert, update, delete
  on public.equipos, public.modelos, public.torneo_estado
  to service_role;

grant select on public.torneo_estado to anon;

create policy "El proyector puede leer el estado del torneo"
  on public.torneo_estado
  for select
  to anon
  using (true);

-- El proyector se entera de los cambios por Realtime.
alter publication supabase_realtime add table public.torneo_estado;

-- Guardar un modelo con el siguiente número del equipo ---------------------------------------

-- El número se calcula dentro de la base de datos, con la fila del equipo bloqueada,
-- para que dos envíos simultáneos del mismo equipo no repitan número.
-- Si el nombre llega vacío se usa el de por defecto, donde «{numero}» se sustituye
-- por el número asignado.
create function public.insertar_modelo(
  p_equipo_id uuid,
  p_nombre text,
  p_nombre_por_defecto text,
  p_algoritmo text,
  p_json jsonb,
  p_tamano_bytes integer,
  p_acierto_notebook double precision,
  p_nota_test_oculto double precision
)
returns public.modelos
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_numero integer;
  v_modelo public.modelos;
begin
  perform 1 from public.equipos where id = p_equipo_id for update;
  if not found then
    raise exception 'El equipo no existe' using errcode = 'P0002';
  end if;

  select coalesce(max(numero), 0) + 1
    into v_numero
    from public.modelos
    where equipo_id = p_equipo_id;

  insert into public.modelos (
    equipo_id, numero, nombre, algoritmo, json, tamano_bytes, acierto_notebook, nota_test_oculto
  )
  values (
    p_equipo_id,
    v_numero,
    coalesce(
      nullif(btrim(p_nombre), ''),
      replace(p_nombre_por_defecto, '{numero}', v_numero::text)
    ),
    p_algoritmo,
    p_json,
    p_tamano_bytes,
    p_acierto_notebook,
    p_nota_test_oculto
  )
  returning * into v_modelo;

  return v_modelo;
end;
$$;

revoke execute on function public.insertar_modelo(uuid, text, text, text, jsonb, integer, double precision, double precision)
  from public, anon, authenticated;
grant execute on function public.insertar_modelo(uuid, text, text, text, jsonb, integer, double precision, double precision)
  to service_role;

-- Almacén privado: aquí va test_oculto.csv -----------------------------------------------------

insert into storage.buckets (id, name, public)
values ('privado', 'privado', false)
on conflict (id) do nothing;
