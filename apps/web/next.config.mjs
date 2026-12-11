// En JavaScript y no en TypeScript: así el servidor de producción arranca sin tener que
// compilar este archivo (el alojamiento no puede cargar el compilador nativo de Next).

// Sin Cache Components: todas las páginas dependen de la sesión y de la fase
// del torneo, así que se renderizan en cada petición.
/** @type {import("next").NextConfig} */
const nextConfig = {};

export default nextConfig;
