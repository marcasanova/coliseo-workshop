-- Coliseo: torneo (docs/web.md §7 y docs/torneo.md).
--
-- Misma seguridad que el resto: RLS activado, sin acceso para el navegador y permisos
-- explícitos solo para el servidor (service_role). Las reglas del torneo no están aquí:
-- las aplica la API con @coliseo/motor.

-- Gladiadores congelados ------------------------------------------------------------------------

-- Copia de la forja y del modelo de cada equipo al cerrar el mercado. El torneo se juega
-- con esta copia: lo que el equipo toque después no cambia nada.
create table public.gladiadores_congelados (
  equipo_id uuid primary key references public.equipos (id) on delete cascade,
  nombre text not null,
  color_1 text not null,
  color_2 text not null,
  grito text not null default '',
  arma text not null,
  armadura text not null,
  puntos_fuerza integer not null check (puntos_fuerza >= 0),
  puntos_velocidad integer not null check (puntos_velocidad >= 0),
  puntos_defensa integer not null check (puntos_defensa >= 0),
  -- El modelo se copia entero. modelo_id es solo informativo (null si es el de por defecto).
  modelo_id uuid references public.modelos (id) on delete set null,
  modelo_numero integer,
  modelo_nombre text not null,
  modelo_json jsonb not null,
  -- El equipo no había forjado o no había enviado ningún modelo: se le asignó uno.
  forja_por_defecto boolean not null default false,
  modelo_por_defecto boolean not null default false,
  creado_en timestamptz not null default now()
);

-- Quién juega cada ronda --------------------------------------------------------------------------

create table public.torneo_participantes (
  ronda integer not null check (ronda between 1 and 3),
  equipo_id uuid not null references public.equipos (id) on delete cascade,
  -- Orden de entrada en la ronda: decide el orden entre empatados cuando no hay nada en juego.
  orden integer not null check (orden >= 1),
  primary key (ronda, equipo_id),
  unique (ronda, orden)
);

-- Puntos extra por pasar de ronda -------------------------------------------------------------------

create table public.torneo_bonus (
  equipo_id uuid not null references public.equipos (id) on delete cascade,
  fase text not null check (fase in ('bonus_1', 'bonus_2')),
  fuerza integer not null check (fuerza >= 0),
  velocidad integer not null check (velocidad >= 0),
  defensa integer not null check (defensa >= 0),
  -- El equipo no los repartió a tiempo y se repartieron solos.
  automatico boolean not null default false,
  actualizado_en timestamptz not null default now(),
  primary key (equipo_id, fase)
);

-- Combates del torneo -----------------------------------------------------------------------------

create table public.torneo_combates (
  id uuid primary key default gen_random_uuid(),
  ronda integer not null check (ronda between 1 and 3),
  es_desempate boolean not null default false,
  -- Número de subronda; en los desempates, número de tanda.
  subronda integer not null check (subronda >= 1),
  -- Posición del combate dentro de la subronda.
  orden integer not null check (orden >= 1),
  equipo_a uuid not null references public.equipos (id) on delete cascade,
  -- null = el león.
  equipo_b uuid references public.equipos (id) on delete cascade,
  -- Con la semilla, la vida inicial y los gladiadores congelados, el combate se repite idéntico.
  semilla integer not null,
  vida_inicial integer not null check (vida_inicial > 0),
  resultado text not null check (resultado in ('a', 'b', 'empate')),
  vida_a integer not null check (vida_a >= 0),
  vida_b integer not null check (vida_b >= 0),
  turnos integer not null check (turnos >= 1),
  registro jsonb not null,
  creado_en timestamptz not null default now(),
  -- Si se lanza dos veces la misma subronda (doble clic), la segunda falla.
  unique (ronda, es_desempate, subronda, orden)
);

-- Seguridad -------------------------------------------------------------------------------

alter table public.gladiadores_congelados enable row level security;
alter table public.torneo_participantes enable row level security;
alter table public.torneo_bonus enable row level security;
alter table public.torneo_combates enable row level security;

revoke all
  on public.gladiadores_congelados, public.torneo_participantes, public.torneo_bonus, public.torneo_combates
  from anon, authenticated;

grant select, insert, update, delete
  on public.gladiadores_congelados, public.torneo_participantes, public.torneo_bonus, public.torneo_combates
  to service_role;

-- Cerrar el mercado ---------------------------------------------------------------------------------

-- Pasa de «entrenamiento» a «mercado_cerrado» y congela una copia del gladiador de cada
-- equipo, todo a la vez. Al equipo que no ha forjado se le da la forja por defecto (con el
-- nombre del equipo) y al que no ha enviado ningún modelo, el modelo por defecto. Los dos
-- llegan como parámetros: los define la API, no la base de datos.
-- Devuelve cuántos gladiadores ha congelado.
create function public.cerrar_mercado(
  p_modelo_por_defecto jsonb,
  p_nombre_modelo_por_defecto text,
  p_forja_por_defecto jsonb
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_cuantos integer;
begin
  update public.torneo_estado
    set fase = 'mercado_cerrado', ronda = null, subronda = null, actualizado_en = now()
    where id and fase = 'entrenamiento';
  if not found then
    raise exception 'Solo se puede cerrar el mercado durante el entrenamiento' using errcode = 'P0001';
  end if;

  delete from public.gladiadores_congelados where true;

  insert into public.gladiadores_congelados (
    equipo_id, nombre, color_1, color_2, grito, arma, armadura,
    puntos_fuerza, puntos_velocidad, puntos_defensa,
    modelo_id, modelo_numero, modelo_nombre, modelo_json,
    forja_por_defecto, modelo_por_defecto
  )
  select
    e.id,
    coalesce(f.nombre_gladiador, left(btrim(e.nombre), 30)),
    coalesce(f.color_1, p_forja_por_defecto ->> 'color1'),
    coalesce(f.color_2, p_forja_por_defecto ->> 'color2'),
    coalesce(f.grito, ''),
    coalesce(f.arma, p_forja_por_defecto ->> 'arma'),
    coalesce(f.armadura, p_forja_por_defecto ->> 'armadura'),
    coalesce(f.puntos_fuerza, (p_forja_por_defecto -> 'puntos' ->> 'fuerza')::integer),
    coalesce(f.puntos_velocidad, (p_forja_por_defecto -> 'puntos' ->> 'velocidad')::integer),
    coalesce(f.puntos_defensa, (p_forja_por_defecto -> 'puntos' ->> 'defensa')::integer),
    m.id,
    m.numero,
    coalesce(m.nombre, p_nombre_modelo_por_defecto),
    coalesce(m.json, p_modelo_por_defecto),
    f.equipo_id is null,
    m.id is null
  from public.equipos e
  left join public.forjas f on f.equipo_id = e.id
  -- El modelo activo; si por lo que sea no hay activo, el último enviado.
  left join lateral (
    select mo.id, mo.numero, mo.nombre, mo.json
    from public.modelos mo
    where mo.equipo_id = e.id
    order by (mo.id = e.modelo_activo_id) desc nulls last, mo.numero desc
    limit 1
  ) m on true;

  get diagnostics v_cuantos = row_count;
  return v_cuantos;
end;
$$;

-- Reiniciar el taller -------------------------------------------------------------------------------

-- Borra el torneo, el sparring, las forjas y los modelos, y vuelve a la fase de preparación.
-- Con p_conservar_equipos = false borra también los equipos (y sus códigos).
create function public.reiniciar_taller(p_conservar_equipos boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.torneo_combates where true;
  delete from public.torneo_participantes where true;
  delete from public.torneo_bonus where true;
  delete from public.gladiadores_congelados where true;
  delete from public.sparring where true;
  delete from public.forjas where true;
  delete from public.modelos where true;
  if not p_conservar_equipos then
    delete from public.equipos where true;
  end if;
  update public.torneo_estado
    set fase = 'preparacion', ronda = null, subronda = null, actualizado_en = now()
    where id;
end;
$$;

revoke execute on function public.cerrar_mercado(jsonb, text, jsonb) from public, anon, authenticated;
grant execute on function public.cerrar_mercado(jsonb, text, jsonb) to service_role;

revoke execute on function public.reiniciar_taller(boolean) from public, anon, authenticated;
grant execute on function public.reiniciar_taller(boolean) to service_role;
