// Importación por archivo. El navegador lee el Excel/CSV y manda las filas tal cual; acá se
// validan DE NUEVO (nunca se confía en lo que el navegador dice que está bien) y recién
// después se importa.
import { validarFilas } from "../dominio/importacion";
import type { Id, Importacion, MapeoColumnas } from "../dominio/tipos";
import { ErrorDeDatos, confirmarImportacion } from "./api";
import { obtenerDatos } from "./contexto";

const OBLIGATORIAS: Array<[keyof MapeoColumnas, string]> = [
  ["codigo_local", "el código del local"],
  ["nombre", "el nombre"],
  ["precio", "el precio"],
];

export async function importarArchivo(
  localId: Id,
  archivoNombre: string,
  mapeo: MapeoColumnas,
  filas: Record<string, string>[],
): Promise<Importacion> {
  for (const [campo, etiqueta] of OBLIGATORIAS) {
    if (!mapeo[campo]) throw new ErrorDeDatos(`Falta indicar la columna con ${etiqueta}.`);
  }
  const d = obtenerDatos();
  if (!d.locales.some((l) => l.id === localId)) throw new ErrorDeDatos("El local no existe.");

  const validadas = validarFilas(
    filas,
    mapeo,
    d.ofertas.filter((o) => o.localId === localId),
  );
  if (!validadas.some((f) => f.valores)) {
    throw new ErrorDeDatos("Ninguna fila se puede importar: revisá los errores del archivo.");
  }
  return confirmarImportacion(localId, archivoNombre, mapeo, validadas);
}

/** La oferta tiene que ser del local: evita tocar ofertas de otro comercio con solo cambiar el id. */
export function ofertaDelLocal(localId: Id, ofertaId: Id): void {
  const oferta = obtenerDatos().ofertas.find((o) => o.id === ofertaId);
  if (!oferta || oferta.localId !== localId) throw new ErrorDeDatos("La oferta ya no existe.");
}

export function importacionDelLocal(localId: Id, importacionId: Id): void {
  const imp = obtenerDatos().importaciones.find((i) => i.id === importacionId);
  if (!imp || imp.localId !== localId) throw new ErrorDeDatos("La importación no existe.");
}
