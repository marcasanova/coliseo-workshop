-- Coliseo: modelo activo, forja y sparring (docs/web.md §7).
--
-- Misma seguridad que el resto: RLS activado, sin acceso para el navegador y permisos
-- explícitos solo para el servidor (service_role).
--
-- Las reglas del juego (qué armas hay, cuántos puntos se reparten) no se repiten aquí:
-- las valida la API con @coliseo/motor.

-- Modelo activo -----------------------------------------------------------------------------

-- El modelo con el que lucha el gladiador del equipo. La clave ajena lleva también el
-- equipo: la base de datos no deja activar un modelo de otro equipo.
alter table public.modelos
  add constraint modelos_equipo_id_id_key unique (equipo_id, id);

alter table public.equipos
  add column modelo_activo_id uuid,
  add constraint equipos_modelo_activo_fkey
    foreign key (id, modelo_activo_id)
    references public.modelos (equipo_id, id)
    on delete set null (modelo_activo_id);

-- Forja: una por equipo -----------------------------------------------------------------------

create table public.forjas (
  equipo_id uuid primary key references public.equipos (id) on delete cascade,
  nombre_gladiador text not null check (char_length(nombre_gladiador) between 1 and 30),
  -- Colores en formato #rrggbb.
  color_1 text not null check (color_1 ~ '^#[0-9a-f]{6}$'),
  color_2 text not null check (color_2 ~ '^#[0-9a-f]{6}$'),
  grito text not null default '' check (char_length(grito) <= 80),
  arma text not null,
  armadura text not null,
  puntos_fuerza integer not null check (puntos_fuerza >= 0),
  puntos_velocidad integer not null check (puntos_velocidad >= 0),
  puntos_defensa integer not null check (puntos_defensa >= 0),
  actualizado_en timestamptz not null default now()
);

-- Sparring: un registro por combate de prueba ---------------------------------------------------

create table public.sparring (
  id uuid primary key default gen_random_uuid(),
  equipo_id uuid not null references public.equipos (id) on delete cascade,
  modelo_id uuid not null,
  bot text not null check (bot in ('facil', 'medio', 'dificil', 'leon')),
  -- Con la misma semilla, el mismo gladiador y el mismo modelo, el combate se repite igual.
  semilla integer not null,
  -- Desde el punto de vista del equipo.
  resultado text not null check (resultado in ('victoria', 'derrota', 'empate')),
  vida_final integer not null check (vida_final >= 0),
  turnos integer not null check (turnos >= 1),
  -- Turnos en los que el gladiador hizo la acción que ganaba a la del bot.
  aciertos integer not null check (aciertos between 0 and turnos),
  creado_en timestamptz not null default now(),
  foreign key (equipo_id, modelo_id) references public.modelos (equipo_id, id) on delete cascade
);

-- Las medallas se sacan de aquí: victorias de un equipo contra cada bot.
create index sparring_equipo_bot_idx on public.sparring (equipo_id, bot);

-- Seguridad -------------------------------------------------------------------------------

alter table public.forjas enable row level security;
alter table public.sparring enable row level security;

revoke all on public.forjas, public.sparring from anon, authenticated;

grant select, insert, update, delete on public.forjas, public.sparring to service_role;

-- El primer modelo de un equipo queda como activo ---------------------------------------------

-- Igual que antes, y además: si el equipo todavía no tiene modelo activo, lo es el que
-- acaba de enviar. Así un equipo que no entra a la biblioteca también tiene con qué luchar.
create or replace function public.insertar_modelo(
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

  update public.equipos
    set modelo_activo_id = v_modelo.id
    where id = p_equipo_id and modelo_activo_id is null;

  return v_modelo;
end;
$$;
