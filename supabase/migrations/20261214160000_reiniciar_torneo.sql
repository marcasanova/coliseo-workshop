-- Coliseo: reiniciar solo el torneo (docs/web.md §6).
--
-- Borra los combates, quién juega cada ronda y los puntos extra, y vuelve a
-- «mercado_cerrado». Se quedan los equipos, los modelos, las forjas, el sparring
-- y los gladiadores congelados, así que se puede volver a jugar el mismo torneo.
-- Si el mercado no se ha cerrado, no hay gladiadores congelados y no hace nada.

create function public.reiniciar_torneo()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (select 1 from public.gladiadores_congelados) then
    raise exception 'No hay gladiadores congelados: el mercado no se ha cerrado'
      using errcode = 'P0001';
  end if;

  delete from public.torneo_combates where true;
  delete from public.torneo_participantes where true;
  delete from public.torneo_bonus where true;

  update public.torneo_estado
    set fase = 'mercado_cerrado', ronda = null, subronda = null, actualizado_en = now()
    where id;
end;
$$;

revoke execute on function public.reiniciar_torneo() from public, anon, authenticated;
grant execute on function public.reiniciar_torneo() to service_role;
