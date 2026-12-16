import * as api from "@/lib/obrix/servidor/api";
import { lecturaPublica } from "@/lib/obrix/servidor/lectura";

export const dynamic = "force-dynamic";

/** Locales y categorías para los filtros del buscador. No expone el mapeo de columnas de cada local. */
export async function GET() {
  return lecturaPublica(async () => {
    const [locales, categorias] = await Promise.all([api.obtenerLocales(), api.obtenerCategorias()]);
    return {
      locales: locales.map(({ mapeoExcel: _mapeo, ...local }) => {
        void _mapeo;
        return local;
      }),
      categorias,
    };
  });
}
