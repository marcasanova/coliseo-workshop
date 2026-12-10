-- Coliseo: cambio de fase (docs/web.md §5).
--
-- Pasa de la fase p_de a la fase p_a solo si el taller sigue en p_de: si dos peticiones
-- llegan a la vez (doble clic en el panel), solo la primera cambia algo. Devuelve si ha cambiado.
--
-- p_ronda es la ronda que se juega en la fase nueva (null si en ella no hay combates).
-- Si llega p_participantes, apunta en el mismo paso quién juega la ronda
-- p_ronda_participantes, en ese orden. Quién se clasifica lo decide la API con
-- @coliseo/motor; aquí solo se guarda.
create function public.cambiar_fase(
  p_de text,
  p_a text,
  p_ronda integer,
  p_ronda_participantes integer,
  p_participantes uuid[]
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.torneo_estado
    set fase = p_a, ronda = p_ronda, subronda = null, actualizado_en = now()
    where id and fase = p_de;
  if not found then
    return false;
  end if;

  if p_participantes is not null then
    delete from public.torneo_participantes where ronda = p_ronda_participantes;
    insert into public.torneo_participantes (ronda, equipo_id, orden)
      select p_ronda_participantes, equipo.id, equipo.orden::integer
      from unnest(p_participantes) with ordinality as equipo (id, orden);
  end if;
  return true;
end;
$$;

revoke execute on function public.cambiar_fase(text, text, integer, integer, uuid[]) from public, anon, authenticated;
grant execute on function public.cambiar_fase(text, text, integer, integer, uuid[]) to service_role;
