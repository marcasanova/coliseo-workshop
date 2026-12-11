/**
 * Punto de entrada para el alojamiento (docs/despliegue.md §2).
 *
 * Hostinger no ejecuta un comando de arranque: pide un archivo y lo lanza con Node. Este
 * arranca la web ya compilada de apps/web (`pnpm build`) en el puerto que diga `PORT`
 * (sin ella, el 3100). En local hace lo mismo `pnpm start`.
 */
const { createServer } = require("node:http");
const { createRequire } = require("node:module");
const path = require("node:path");

process.env.NODE_ENV ??= "production";

const carpetaDeLaWeb = path.join(__dirname, "apps", "web");
// `next` está instalado en apps/web, no en la raíz del monorepo.
const next = createRequire(path.join(carpetaDeLaWeb, "package.json"))("next");

const puerto = process.env.PORT || 3100;
const app = next({ dev: false, dir: carpetaDeLaWeb });
const atender = app.getRequestHandler();

app
  .prepare()
  .then(() => {
    createServer((peticion, respuesta) => atender(peticion, respuesta)).listen(puerto, () => {
      console.log(`Coliseo en marcha en el puerto ${puerto}`);
    });
  })
  .catch((error) => {
    console.error("La web no ha podido arrancar:", error);
    process.exit(1);
  });
