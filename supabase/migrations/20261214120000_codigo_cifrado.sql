-- Coliseo: el admin puede volver a ver el código de cada equipo (docs/web.md §4).
--
-- Junto al hash, con el que se sigue entrando, se guarda el código cifrado con el secreto
-- del servidor. Vacío en los equipos creados antes: salen sin código hasta que se les da
-- uno nuevo.
alter table public.equipos add column codigo_cifrado text;
