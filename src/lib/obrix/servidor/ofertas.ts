// Datos de las páginas públicas "Comercios y ofertas" y detalle de producto. Se arman en el servidor
// y llevan solo lo que se muestra: nada del mapeo de columnas, del estado ni de los códigos del local.
import { crearIndice, leerUrl, rutaDeCategoria, type Indice, type OpcionCategoria, type Vista } from "@/lib/ofertas/url";
import type { OfertasQuery } from "@/lib/validators/ofertas";
import { alternativas, buscar, ofertasDeProducto, ordenarResultados, type Faceta, type ResultadoProducto } from "../dominio/busqueda";
import { ancestros, atributosDeCategoria, datosVisibles, formatoValorAtributo, marcaPorId } from "../dominio/catalogo";
import { formatoContenido, formatoPrecioUnidad } from "../dominio/unidades";
import type { Datos, EstadoProducto, Id, Local, Oferta } from "../dominio/tipos";
import { obtenerDatos } from "./contexto";

export const PRODUCTOS_POR_PAGINA = 24;
const MAX_ALTERNATIVAS = 4;

export interface Comercio {
  id: Id;
  nombre: string;
  direccion: string;
  zona: string;
  telefono: string;
  /** Productos distintos que publica */
  productos: number;
  /** Rubros en los que más publica, del mayor al menor */
  rubros: Array<{ nombre: string; slug: string }>;
}

export interface Precio {
  precio: number;
  /** Solo si bajó */
  precioAnterior: number | null;
  /** null si es lo mismo que el precio (se vende de a 1) */
  porUnidad: string | null;
  stock: boolean | null;
}

export interface TarjetaProducto extends Precio {
  id: Id;
  nombre: string;
  estado: EstadoProducto;
  marca: string | null;
  categoria: string;
  contenido: string;
  /** El comercio con el mejor precio */
  local: { nombre: string; zona: string };
  otrosLocales: number;
}

export interface FiltroAtributo {
  clave: string;
  nombre: string;
  valores: Faceta[];
}

export interface DatosOfertas {
  vista: Vista;
  indice: Indice;
  comercios: Comercio[];
  productos: TarjetaProducto[];
  total: number;
  paginas: number;
  tambienBuscado: string | null;
  facetas: { categorias: Faceta[]; marcas: Faceta[]; locales: Faceta[]; atributos: FiltroAtributo[] };
}

export interface DetalleProducto {
  id: Id;
  nombre: string;
  estado: EstadoProducto;
  marca: string | null;
  contenido: string;
  gtin: string | null;
  ruta: OpcionCategoria[];
  indice: Indice;
  caracteristicas: Array<{ nombre: string; valor: string }>;
  ofertas: Array<Precio & {
    id: Id;
    publicadoComo: string;
    contenido: string;
    actualizado: string;
    local: Pick<Comercio, "id" | "nombre" | "direccion" | "zona" | "telefono">;
  }>;
  alternativas: TarjetaProducto[];
}

const precioDe = (o: Oferta): Precio => ({
  precio: o.precio,
  precioAnterior: o.precioAnterior !== null && o.precioAnterior > o.precio ? o.precioAnterior : null,
  porUnidad: Math.abs(o.precioUnidadBase - o.precio) < 0.01 ? null : formatoPrecioUnidad(o.precioUnidadBase, o.unidadCodigo),
  stock: o.stock,
});

const datosDeLocal = ({ id, nombre, direccion, zona, telefono }: Local) => ({ id, nombre, direccion, zona, telefono });

function tarjeta(datos: Datos, r: ResultadoProducto): TarjetaProducto {
  const mejor = r.ofertas[0];
  const local = datos.locales.find((l) => l.id === mejor.localId)!;
  return {
    id: r.producto.id,
    nombre: r.producto.nombre,
    estado: r.producto.estado,
    marca: r.marca,
    categoria: r.categoria,
    contenido: formatoContenido(r.producto.contenido, r.producto.unidadCodigo),
    ...precioDe(mejor),
    local: { nombre: local.nombre, zona: local.zona },
    otrosLocales: r.cantidadLocales - 1,
  };
}

function comerciosDe(datos: Datos, indice: Indice): Comercio[] {
  const rubroDeProducto = new Map(datos.productos.map((p) => [p.id, ancestros(datos, p.categoriaId)[0]?.id]));
  return datos.locales
    .map((local) => {
      const productos = new Set(
        datos.ofertas.filter((o) => o.localId === local.id && o.productoId !== null && rubroDeProducto.has(o.productoId)).map((o) => o.productoId!),
      );
      const conteo = new Map<Id, number>();
      for (const p of productos) {
        const rubro = rubroDeProducto.get(p);
        if (rubro !== undefined) conteo.set(rubro, (conteo.get(rubro) ?? 0) + 1);
      }
      const rubros = [...conteo.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([id]) => indice.categorias.find((c) => c.id === id)!)
        .map(({ nombre, slug }) => ({ nombre, slug }));
      return { ...datosDeLocal(local), productos: productos.size, rubros };
    })
    .filter((c) => c.productos > 0);
}

/** Corre dentro de leerObrix(). `completa` en false: la dirección tenía algo que ya no existe. */
export async function explorarOfertas(segmentos: string[], query: OfertasQuery): Promise<{ datos: DatosOfertas; completa: boolean }> {
  const d = datosVisibles(obtenerDatos());
  const indice = crearIndice(d);
  const { vista, completa } = leerUrl(segmentos, query, indice);

  // Las características dependen de la categoría: las que no son de la elegida no filtran
  const propios = vista.categoriaId ? atributosDeCategoria(d, vista.categoriaId).filter((a) => a.filtrable).map((a) => a.clave) : [];
  vista.atributos = Object.fromEntries(Object.entries(vista.atributos).filter(([clave]) => propios.includes(clave)));

  const r = buscar(d, vista);
  const paginas = Math.max(1, Math.ceil(r.resultados.length / PRODUCTOS_POR_PAGINA));
  const ultima = Math.min(vista.pagina, paginas);
  const enRango = ultima === vista.pagina;
  vista.pagina = ultima;
  const desde = (ultima - 1) * PRODUCTOS_POR_PAGINA;

  return {
    completa: completa && enRango,
    datos: {
      vista,
      indice,
      comercios: comerciosDe(d, indice),
      productos: ordenarResultados(r.resultados, vista.orden).slice(desde, desde + PRODUCTOS_POR_PAGINA).map((x) => tarjeta(d, x)),
      total: r.resultados.length,
      paginas,
      tambienBuscado: r.consultaExpandida,
      facetas: {
        ...r.facetas,
        atributos: r.facetas.atributos.map(({ atributo, valores }) => ({ clave: atributo.clave, nombre: atributo.nombre, valores })),
      },
    },
  };
}

/** Corre dentro de leerObrix(). null si el producto no existe. */
export async function detalleDeProducto(id: Id): Promise<DetalleProducto | null> {
  const d = datosVisibles(obtenerDatos());
  const producto = d.productos.find((p) => p.id === id);
  if (!producto) return null;
  const indice = crearIndice(d);
  return {
    id,
    nombre: producto.nombre,
    estado: producto.estado,
    marca: marcaPorId(d, producto.marcaId)?.nombre ?? null,
    contenido: formatoContenido(producto.contenido, producto.unidadCodigo),
    gtin: producto.gtin,
    ruta: rutaDeCategoria(indice, producto.categoriaId),
    indice,
    caracteristicas: atributosDeCategoria(d, producto.categoriaId)
      .map((a) => ({ nombre: a.nombre, valor: formatoValorAtributo(a, producto.atributos[a.clave]) }))
      .filter((c) => c.valor !== "—"),
    ofertas: ofertasDeProducto(d, id).map((o) => ({
      id: o.id,
      ...precioDe(o),
      publicadoComo: o.nombreOriginal,
      contenido: formatoContenido(o.cantidad, o.unidadCodigo),
      actualizado: o.actualizadoAt,
      local: datosDeLocal(d.locales.find((l) => l.id === o.localId)!),
    })),
    alternativas: alternativas(d, id).filter((r) => r.producto.id !== id).slice(0, MAX_ALTERNATIVAS).map((r) => tarjeta(d, r)),
  };
}
