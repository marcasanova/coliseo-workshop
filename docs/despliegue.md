# Despliegue — Coliseo

> Issue #23. Arquitectura en [arquitectura.md](arquitectura.md).

## 1. Piezas a desplegar

| Pieza | Dónde | Cómo |
|---|---|---|
| Web + API (Next.js) | **Hostinger**, alojamiento Node.js | Build de `apps/web` desde el repo |
| Base de datos, Realtime, Storage | **Supabase** cloud (plan gratuito) | Proyecto nuevo; migraciones con Supabase CLI |
| CSV público | La propia web: `/datos/combates_coliseo.csv` | Se genera con `packages/dataset` y se incluye en `apps/web/public/datos/` |
| Test oculto | Storage **privado** de Supabase | Se genera con la semilla secreta y se sube a mano o con un script |
| Notebook | **Colab, abierto desde GitHub** (o el Drive del taller) | `Coliseo.ipynb` está en el repo, que es público |

## 2. Hostinger (Node.js)

- Se crea en **Sitios web → Web Apps**, conectada al repo de GitHub, rama `main`.
- Ajustes de compilación: preajuste **Otro**, Node **22.x**, tiempo de ejecución **Node.js**, directorio raíz `/`, gestor de paquetes **pnpm**, comando de compilación `pnpm run build`, directorio de salida vacío y archivo de entrada **`server.js`**.
- Hostinger no ejecuta un comando de arranque: lanza con Node el archivo de entrada. `server.js` (raíz del repo) arranca la web compilada de `apps/web` en el puerto de la variable `PORT`; sin ella, en el 3100. En local, `pnpm start` hace lo mismo.
- La web se compila con **Webpack** (`next build --webpack`), no con Turbopack: los servidores de Hostinger tienen una glibc antigua, el compilador nativo de Next no carga y Turbopack no funciona sin él. Con Webpack, Next usa su compilador en WebAssembly. Para probarlo en local igual que allí: `NEXT_TEST_WASM=1 pnpm build`. `pnpm dev` sigue con Turbopack. Por lo mismo, la configuración es `next.config.mjs` y no `.ts`.
- Las variables `NEXT_PUBLIC_…` se meten en el código del navegador **al compilar**: tienen que estar puestas antes del despliegue, y si cambian hay que redesplegar.
- **Imágenes y letras, sin optimizar en el servidor.** Next no puede usar `sharp` en Hostinger (`allowBuilds: sharp: false`), así que no se usa su optimizador de imágenes. Los fondos (`apps/web/src/app/arte/`) y las letras (`app/fuentes.ts`) los importa el CSS: al compilar salen en `/_next/static/media/` con un hash en el nombre y Next los sirve con `Cache-Control: public, max-age=31536000, immutable`, de modo que el navegador y la CDN de Hostinger los guardan y no los vuelven a pedir. Si una imagen cambia, cambia su hash. Lo que quede en `public/` (solo `datos/`) se sirve sin caché larga.
- Los fondos van en AVIF, WebP y JPG, y el navegador elige con `image-set()`. Para regenerarlos tras cambiar un JPG (sin añadir nada al proyecto; `sips` no escribe AVIF ni WebP), desde `apps/web/src/app/arte/`:

  ```bash
  for f in arena ciudad; do
    pnpm dlx --allow-build=sharp sharp-cli@5 -i $f.jpg -o $f.avif -f avif -q 45 --effort 6
    pnpm dlx --allow-build=sharp sharp-cli@5 -i $f.jpg -o $f.webp -f webp -q 70 --effort 6
  done
  ```
- Si el monorepo da problemas en Hostinger, usar `output: "standalone"` de Next.js y desplegar solo la carpeta generada.
- Dominio: subdominio del taller (p. ej. `coliseo.<vuestro-dominio>`) con **HTTPS** (certificado de Hostinger).
- El despliegue se hace cuando todo funciona en local, **como muy tarde el 14/12**, para que el ensayo del 15/12 sea en producción. Riesgo asumido: los problemas del hosting se descubren tarde.

## 3. Variables de entorno

| Variable | Uso | ¿Pública? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto | sí |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave pública (`sb_publishable_...`). Solo para Realtime en `/arena` | sí |
| `SUPABASE_SECRET_KEY` | Clave secreta (`sb_secret_...`). Acceso a datos desde el servidor | **no** |
| `SESSION_SECRET` | Firmar las cookies de sesión, calcular el hash de los códigos de equipo y cifrarlos para el panel de admin. Mínimo 32 caracteres (`openssl rand -hex 32`). **Si se cambia, los códigos ya repartidos dejan de valer** | **no** |
| `ADMIN_PASSWORD_HASH` | Hash de la contraseña del panel de admin y de la arena. Se genera con `pnpm --filter web hash-admin`, que pide la contraseña (mínimo 10 caracteres) sin enseñarla y escribe la línea para copiar. Sin esta variable no entra nadie como admin | **no** |
| `NOTEBOOK_URL` | Enlace de Colab al notebook ([§5](#5-notebook-en-colab)) | sí |
| `TEST_OCULTO_RUTA` | Ruta del archivo en el Storage privado. Opcional: por defecto `test_oculto.csv` | **no** |
| `SEMILLA_SECRETA` | Solo para generar el test oculto, en la terminal de quien lo genera (no en Hostinger ni en `.env.local`). Un número entero que guarda Marc fuera del repo | **no** |

Los secretos se configuran en el panel de Hostinger y en `.env.local` en local. Nunca en el repo.

## 4. Supabase

- Proyecto nuevo en la región UE.
- `pnpm supabase link <ref-del-proyecto>` y después `pnpm supabase db push --remote` para aplicar `supabase/migrations/` (tablas, RLS, publicación Realtime de `torneo_estado` y bucket `privado`). Sin `--remote`, esta versión de la CLI apunta a la base local. Con `--dry-run` enseña lo que aplicaría sin tocar nada.
- **Hostinger no aplica las migraciones**: solo despliega la web. Si un cambio trae un archivo nuevo en `supabase/migrations/`, hay que hacer `pnpm supabase db push --remote` **antes** del merge a `main`. Si no, la web nueva llama a funciones o tablas que aún no existen y responde «Algo ha fallado en el servidor».
- Bucket privado `privado` con `test_oculto.csv` (cómo se sube: ver «El test oculto», más abajo).
- Las claves son las nuevas de Supabase: **publishable** y **secret**. Las antiguas `anon` y `service_role` no se usan.
- En proyectos nuevos las tablas no son accesibles por la API hasta que una migración les da permiso con `grant`. `supabase/config.jsonc` lo replica en local (`auto_expose_new_tables: false`).

### En local

Hace falta Docker arrancado. La CLI de Supabase es una dependencia del repo (versión fijada), no se instala aparte.

```bash
nvm use                      # Node 22 (.nvmrc)
npm install -g pnpm@12.28.0  # solo la primera vez
pnpm install
pnpm supabase start          # la primera vez descarga ~5,5 GB de imágenes
pnpm supabase status         # URL y claves para apps/web/.env.local (ver .env.example)
pnpm dev                     # web en http://localhost:3100
```

- `pnpm test:integracion` ejecuta los tests de la API contra la Supabase local. **Borran los datos locales** y se niegan a correr si la URL no es `127.0.0.1` o `localhost`.
- `pnpm test:e2e` ejecuta los tests del navegador (Playwright): compila la web, la arranca en el puerto 3210 y recorre las páginas contra la Supabase local. También **borran los datos locales**. La primera vez hay que descargar el navegador: `pnpm --filter web exec playwright install chromium`.
- `pnpm supabase db reset` borra la base local y aplica todas las migraciones.
- `pnpm supabase stop` para el stack sin borrar los datos.
- Studio local: `http://127.0.0.1:54323`.
- El stack local no arranca correo, Edge Functions ni el servidor de logs: no se usan.

### El test oculto

Son 200 combates limpios que los equipos no ven. El servidor pone nota con ellos a cada modelo que llega. No da ningún premio: es una comprobación nuestra y una ayuda para que el equipo elija modelo.

```bash
# 1. Generarlo. La semilla es un número entero que solo conoce Marc: no va en el repo.
SEMILLA_SECRETA=… pnpm --filter dataset generar:oculto   # → packages/dataset/salida/test_oculto.csv (git lo ignora)

# 2. Subirlo a la Supabase local (usa apps/web/.env.local)
pnpm --filter web subir-test-oculto

# 2b. Subirlo a producción, con las claves en un archivo que git ignora (apps/web/.env.produccion.local)
pnpm --filter web subir-test-oculto --env .env.produccion.local --produccion
```

- El comando revisa el archivo antes de subirlo: si está vacío o sucio (por ejemplo, si es el CSV público), no lo sube y dice en qué línea está el problema. Sin `--produccion` solo sube a la Supabase local.
- En producción también se puede subir a mano: panel de Supabase → **Storage** → bucket `privado` → `test_oculto.csv`.
- **El del taller (14/12/2026)** se generó con una semilla al azar que no se guardó en ningún sitio: no se puede volver a generar igual. Si se pierde el archivo, se genera otro distinto y se vuelven a recalcular las notas.
- **Después de subirlo o cambiarlo, pulsar «Recalcular las notas» en el panel de admin.** El servidor guarda el test oculto en memoria y no se entera solo del cambio; además, los modelos que llegaron antes no tienen nota.
- Los tests de integración y los e2e borran el test oculto de la Supabase local.

## 5. Notebook en Colab

`cd notebook && uv run python construir.py` genera `Coliseo.ipynb`, con la URL de producción (`https://coliseo.marccasanova.dev`) en el código de ayuda. Se sube al repo, y un test comprueba que está al día con `construir.py`.

Como el repo es público, Colab lo abre directamente desde GitHub, sin pasar por Drive:

```
https://colab.research.google.com/github/marcasanova/coliseo-workshop/blob/main/notebook/Coliseo.ipynb
```

1. Ese enlace va en `NOTEBOOK_URL` (con `main`: el notebook tiene que estar ya en `main`).
2. Cada alumno lo abre con su cuenta de Google y hace **Archivo → Guardar una copia en Drive** (lo dice la sección 0).
3. Probarlo con una cuenta de Google distinta.

Si se prefiere Drive: subir `Coliseo.ipynb` al Drive del taller, compartirlo como lector y poner su enlace de Colab en `NOTEBOOK_URL`.

## 6. Antes del taller

- [ ] Web en su URL con HTTPS; el CSV se descarga.
- [ ] El notebook de solución, ejecutado en Colab, envía un modelo a producción.
- [ ] Recorrido completo de un equipo y del admin en producción.
- [ ] `/arena` en el portátil del proyector, a pantalla completa y con la resolución del proyector.
- [ ] Confirmar con la universidad que los alumnos pueden usar Colab con su cuenta y que la Wi-Fi no bloquea Colab ni nuestra web.
- [ ] **Reiniciar** desde el panel de admin tras el ensayo y crear los equipos reales.

## 7. Durante el taller

- Corregir un fallo: arreglo en una rama → PR con CI en verde → si hay migraciones nuevas, `pnpm supabase db push --remote` ([§4](#4-supabase)) → merge a `main` → redespliegue en Hostinger (medir cuánto tarda en el ensayo).
- Ver y corregir datos al vuelo desde el panel de Supabase.
