import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // /ofertas/ferreteria/local/x/pagina/2 lo atiende la página /ofertas, que recibe el camino en `ruta`.
  // Con una carpeta [[...filtros]] Next volvería a montar la pantalla en cada filtro (se cerraría el panel
  // de filtros del celular y se perdería el lugar en la fila de comercios).
  async rewrites() {
    return [{ source: "/ofertas/:ruta(.+)", destination: "/ofertas?ruta=:ruta" }];
  },
};

export default nextConfig;
