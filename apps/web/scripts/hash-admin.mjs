/**
 * Genera el valor de ADMIN_PASSWORD_HASH a partir de la contraseña de admin.
 *
 *   pnpm --filter web hash-admin
 *
 * La contraseña se pide por teclado: no se ve al escribirla ni queda en el historial de la
 * terminal. Lo que se imprime es el hash, que es lo que se guarda en `.env.local` (en local)
 * o en el panel de Hostinger (en producción). La contraseña no se guarda en ningún sitio.
 */
import { hashDeContrasena } from "../src/servidor/admin.ts";

const MINIMO_DE_LETRAS = 10;

/** Lee una línea del teclado sin enseñarla. Si la entrada no es un teclado, lee su primera línea. */
function pedir(pregunta) {
  const { stdin, stdout } = process;
  stdout.write(pregunta);

  if (!stdin.isTTY) {
    return new Promise((resolver) => {
      let texto = "";
      stdin.setEncoding("utf8");
      stdin.on("data", (trozo) => (texto += trozo));
      stdin.on("end", () => resolver(texto.split(/\r?\n/)[0] ?? ""));
    });
  }

  return new Promise((resolver, rechazar) => {
    let texto = "";
    const terminar = () => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.off("data", alTeclear);
      stdout.write("\n");
    };
    function alTeclear(teclas) {
      for (const tecla of teclas) {
        if (tecla === "\r" || tecla === "\n") {
          terminar();
          resolver(texto);
          return;
        }
        if (tecla === "\u0003") {
          // Ctrl+C
          terminar();
          rechazar(new Error("Cancelado."));
          return;
        }
        texto = tecla === "\u007f" || tecla === "\b" ? texto.slice(0, -1) : texto + tecla;
      }
    }
    stdin.setRawMode(true);
    stdin.setEncoding("utf8");
    stdin.resume();
    stdin.on("data", alTeclear);
  });
}

try {
  const contrasena = await pedir("Contraseña de admin: ");
  if (contrasena.length < MINIMO_DE_LETRAS) {
    throw new Error(`La contraseña tiene que tener al menos ${MINIMO_DE_LETRAS} caracteres.`);
  }
  if (process.stdin.isTTY && (await pedir("Repítela: ")) !== contrasena) {
    throw new Error("Las dos contraseñas no coinciden.");
  }
  console.log("\nCopia esta línea en apps/web/.env.local (o su valor, en el panel de Hostinger):\n");
  console.log(`ADMIN_PASSWORD_HASH=${hashDeContrasena(contrasena)}`);
} catch (error) {
  console.error(`\n❌ ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
}
