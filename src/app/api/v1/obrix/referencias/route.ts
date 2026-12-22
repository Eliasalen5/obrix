import * as api from "@/lib/obrix/servidor/api";
import { localActivo } from "@/lib/obrix/dominio/catalogo";
import { lecturaPublica } from "@/lib/obrix/servidor/lectura";

export const dynamic = "force-dynamic";

/** Locales activos y categorías para los filtros del buscador. No expone el mapeo de columnas ni el estado de cada local. */
export async function GET() {
  return lecturaPublica(async () => {
    const [locales, categorias] = await Promise.all([api.obtenerLocales(), api.obtenerCategorias()]);
    return {
      locales: locales.filter(localActivo).map(({ mapeoExcel: _mapeo, estado: _estado, ...local }) => {
        void _mapeo; void _estado;
        return local;
      }),
      categorias,
    };
  });
}
