// Direcciones de "Comercios y ofertas". Todo lo que se ve en la pantalla está en la dirección,
// así se puede compartir, guardar y volver atrás:
//
//   /ofertas/pintureria/pinturas/latex-interior          categoría (rubro/familia/categoría)
//   /ofertas/ferreteria/local/casa-sur,el-tornillo       uno o más comercios
//   /ofertas/ferreteria/marca/bosch/pagina/2             marca y página
//   ?q=taladro&orden=precio&precio=1000-5000&f_color=Blanco   búsqueda, orden, precio y características
//
// `armarUrl` escribe siempre en el mismo orden: una misma vista tiene una sola dirección.
import { sinTildes } from "@/lib/obrix/dominio/normalizar";
import type { Orden } from "@/lib/obrix/dominio/busqueda";
import type { Categoria, Id } from "@/lib/obrix/dominio/tipos";
import type { OfertasQuery } from "@/lib/validators/ofertas";

export const RUTA_OFERTAS = "/ofertas";
export const PREFIJO_ATRIBUTO = "f_";

/** Palabras con significado propio en la dirección: ninguna categoría puede usarlas. */
const RESERVADAS = ["local", "marca", "pagina"] as const;
type Reservada = (typeof RESERVADAS)[number];
const esReservada = (s: string): s is Reservada => (RESERVADAS as readonly string[]).includes(s);

export interface Opcion {
  id: Id;
  nombre: string;
  slug: string;
}
export interface OpcionCategoria extends Opcion {
  padreId: Id | null;
}
/** Lo necesario para pasar de ids a direcciones y al revés. */
export interface Indice {
  categorias: OpcionCategoria[];
  locales: Opcion[];
  marcas: Opcion[];
}

/** Todo lo que define una vista de la pantalla. */
export interface Vista {
  texto: string;
  categoriaId: Id | null;
  localIds: Id[];
  marcaIds: Id[];
  precioMin: number | null;
  precioMax: number | null;
  atributos: Record<string, string[]>;
  orden: Orden;
  pagina: number;
}

export const VISTA_INICIAL: Vista = {
  texto: "",
  categoriaId: null,
  localIds: [],
  marcaIds: [],
  precioMin: null,
  precioMax: null,
  atributos: {},
  orden: "relevancia",
  pagina: 1,
};

/** "Pinturería Color Sur" → "pintureria-color-sur" */
export function slug(texto: string): string {
  return sinTildes(texto.toLowerCase())
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Si dos se escriben igual, el más nuevo lleva su id: "casa-sur" y "casa-sur-12". */
function conSlug<T extends { id: Id; nombre: string }>(items: T[], usados = new Set<string>()): Array<T & { slug: string }> {
  return [...items]
    .sort((a, b) => a.id - b.id)
    .map((x) => {
      const base = slug(x.nombre);
      const propio = base && !usados.has(base) ? base : [base, x.id].filter(Boolean).join("-");
      usados.add(propio);
      return { ...x, slug: propio };
    });
}

const elegir = ({ id, nombre }: { id: Id; nombre: string }) => ({ id, nombre });

export function crearIndice(datos: {
  categorias: Pick<Categoria, "id" | "nombre" | "padreId">[];
  locales: { id: Id; nombre: string }[];
  marcas: { id: Id; nombre: string }[];
}): Indice {
  const porPadre = new Map<Id | null, OpcionCategoria[]>();
  for (const { id, nombre, padreId } of datos.categorias) {
    porPadre.set(padreId, [...(porPadre.get(padreId) ?? []), { id, nombre, padreId, slug: "" }]);
  }
  return {
    // Dos categorías pueden llamarse igual si cuelgan de padres distintos
    categorias: [...porPadre.values()].flatMap((hermanas) => conSlug(hermanas, new Set(RESERVADAS))),
    locales: conSlug(datos.locales.map(elegir)),
    marcas: conSlug(datos.marcas.map(elegir)),
  };
}

/** De la raíz a la categoría: [rubro, familia, categoría]. */
export function rutaDeCategoria(indice: Indice, id: Id | null): OpcionCategoria[] {
  const ruta: OpcionCategoria[] = [];
  let actual = indice.categorias.find((c) => c.id === id);
  while (actual) {
    ruta.unshift(actual);
    const padre = actual.padreId;
    actual = padre === null ? undefined : indice.categorias.find((c) => c.id === padre);
  }
  return ruta;
}

function decodificar(segmento: string): string {
  try {
    return decodeURIComponent(segmento);
  } catch {
    return segmento;
  }
}

/**
 * Lee la dirección. Lo que no se reconoce (un comercio que ya no está, una categoría que cambió de
 * nombre) se saltea y `completa` da false: la página lleva entonces a la dirección que sí vale.
 */
export function leerUrl(segmentos: string[], query: OfertasQuery, indice: Indice): { vista: Vista; completa: boolean } {
  const vista: Vista = { ...VISTA_INICIAL, ...query, localIds: [], marcaIds: [] };
  let completa = true;
  const partes = segmentos.map(decodificar);

  let i = 0;
  let padre: Id | null = null;
  for (; i < partes.length && !esReservada(partes[i]); i++) {
    const c = completa ? indice.categorias.find((x) => x.padreId === padre && x.slug === partes[i]) : undefined;
    if (c) padre = c.id;
    else completa = false;
  }
  vista.categoriaId = padre;

  for (; i < partes.length; i += 2) {
    const clave = partes[i];
    const valores = (partes[i + 1] ?? "").split(",").filter(Boolean);
    if (clave === "local" || clave === "marca") {
      const opciones = clave === "local" ? indice.locales : indice.marcas;
      const ids = valores.map((v) => opciones.find((o) => o.slug === v)?.id).filter((id) => id !== undefined);
      if (!ids.length || ids.length < valores.length) completa = false;
      vista[clave === "local" ? "localIds" : "marcaIds"] = [...new Set(ids)];
    } else if (clave === "pagina" && /^[1-9]\d{0,4}$/.test(valores[0] ?? "")) {
      vista.pagina = Number(valores[0]);
    } else {
      completa = false;
    }
  }
  return { vista, completa };
}

export function armarUrl(vista: Vista, indice: Indice): string {
  const slugs = (opciones: Opcion[], ids: Id[]) =>
    opciones.filter((o) => ids.includes(o.id)).map((o) => o.slug).sort().join(",");
  const partes = rutaDeCategoria(indice, vista.categoriaId).map((c) => c.slug);
  const locales = slugs(indice.locales, vista.localIds);
  const marcas = slugs(indice.marcas, vista.marcaIds);
  if (locales) partes.push("local", locales);
  if (marcas) partes.push("marca", marcas);
  if (vista.pagina > 1) partes.push("pagina", String(vista.pagina));

  const q = new URLSearchParams();
  if (vista.texto) q.set("q", vista.texto);
  if (vista.orden !== "relevancia") q.set("orden", vista.orden);
  if (vista.precioMin !== null || vista.precioMax !== null) q.set("precio", `${vista.precioMin ?? ""}-${vista.precioMax ?? ""}`);
  for (const clave of Object.keys(vista.atributos).sort()) {
    for (const valor of [...vista.atributos[clave]].sort()) q.append(PREFIJO_ATRIBUTO + clave, valor);
  }
  const qs = q.toString();
  return [RUTA_OFERTAS, ...partes].join("/") + (qs ? `?${qs}` : "");
}

/** Dirección de la vista con cambios. Cambiar un filtro vuelve a la página 1. */
export function conCambios(vista: Vista, cambios: Partial<Vista>, indice: Indice): string {
  return armarUrl({ ...vista, pagina: 1, ...cambios }, indice);
}

export const alternar = <T,>(lista: T[], valor: T): T[] =>
  lista.includes(valor) ? lista.filter((x) => x !== valor) : [...lista, valor];

/** Páginas a mostrar, con null donde va "…": 1 … 4 5 6 … 12 */
export function paginasVisibles(actual: number, total: number): Array<number | null> {
  const visibles = [...new Set([1, actual - 1, actual, actual + 1, total])].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  return visibles.flatMap((n, i) => {
    const salto = i ? n - visibles[i - 1] : 1;
    return salto === 1 ? [n] : salto === 2 ? [n - 1, n] : [null, n];
  });
}
