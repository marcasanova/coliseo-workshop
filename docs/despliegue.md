# Despliegue — Coliseo

> Issue #23. Arquitectura en [arquitectura.md](arquitectura.md).

## 1. Piezas a desplegar

| Pieza | Dónde | Cómo |
|---|---|---|
| Web + API (Next.js) | **Hostinger**, alojamiento Node.js | Build de `apps/web` desde el repo |
| Base de datos, Realtime, Storage | **Supabase** cloud (plan gratuito) | Proyecto nuevo; migraciones con Supabase CLI |
| CSV público | La propia web: `/datos/combates_coliseo.csv` | Se genera con `packages/dataset` y se incluye en `apps/web/public/datos/` |
| Test oculto | Storage **privado** de Supabase | Se genera con la semilla secreta y se sube a mano o con un script |
| Notebook | **Google Drive del taller** | Se sube `Coliseo.ipynb` y se comparte «cualquiera con el enlace: lector» |

## 2. Hostinger (Node.js)

- Node 22 LTS. Comando de build: `pnpm install --frozen-lockfile && pnpm --filter web build`. Arranque: `pnpm --filter web start`.
- Si el monorepo da problemas en Hostinger, usar `output: "standalone"` de Next.js y desplegar solo la carpeta generada.
- Dominio: subdominio del taller (p. ej. `coliseo.<vuestro-dominio>`) con **HTTPS** (certificado de Hostinger).
- **Hacer el primer despliegue pronto (12/12)** con una página mínima, para descubrir problemas del hosting con tiempo.

## 3. Variables de entorno

| Variable | Uso | ¿Pública? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto | sí |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Solo para Realtime en `/arena` | sí |
| `SUPABASE_SERVICE_ROLE_KEY` | Acceso a datos desde el servidor | **no** |
| `SESSION_SECRET` | Firmar las cookies de sesión | **no** |
| `ADMIN_PASSWORD_HASH` | Contraseña del panel de admin | **no** |
| `NOTEBOOK_URL` | Enlace de Colab al notebook del Drive | sí |
| `TEST_OCULTO_RUTA` | Ruta del archivo en el Storage privado | **no** |
| `SEMILLA_TEST_OCULTO` | Solo para generar el test oculto (no en Hostinger) | **no** |

Los secretos se configuran en el panel de Hostinger y en `.env.local` en local. Nunca en el repo.

## 4. Supabase

- Proyecto nuevo en la región UE.
- `supabase db push` para aplicar `supabase/migrations/` (tablas, RLS y publicación Realtime de `torneo_estado`).
- Bucket privado `privado` con `test_oculto.csv`.
- En local: `supabase start` (Docker) para desarrollo y tests de integración.

## 5. Notebook en Drive

1. `python notebook/construir.py` genera `Coliseo.ipynb` con la URL de producción.
2. Subirlo al Drive del taller y compartirlo como lector.
3. Abrirlo en Colab, copiar el enlace y ponerlo en `NOTEBOOK_URL`.
4. Probarlo con una cuenta de Google distinta.

## 6. Antes del taller

- [ ] Web en su URL con HTTPS; el CSV se descarga.
- [ ] El notebook de solución, ejecutado en Colab, envía un modelo a producción.
- [ ] Recorrido completo de un equipo y del admin en producción.
- [ ] `/arena` en el portátil del proyector, a pantalla completa y con la resolución del proyector.
- [ ] Confirmar con la universidad que los alumnos pueden usar Colab con su cuenta y que la Wi-Fi no bloquea Colab ni nuestra web.
- [ ] **Reiniciar** desde el panel de admin tras el ensayo y crear los equipos reales.

## 7. Durante el taller

- Corregir un fallo: arreglo en una rama → PR con CI en verde → merge a `main` → redespliegue en Hostinger (medir cuánto tarda en el ensayo).
- Ver y corregir datos al vuelo desde el panel de Supabase.
