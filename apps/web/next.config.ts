import type { NextConfig } from "next";

// Sin Cache Components: todas las páginas dependen de la sesión y de la fase
// del torneo, así que se renderizan en cada petición.
const nextConfig: NextConfig = {};

export default nextConfig;
