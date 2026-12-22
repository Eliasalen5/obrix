import { atributosDeCategoria, categoriaPorId, descendientes, expandirSinonimos, marcaPorId, textoBusqueda } from './catalogo';
import { normalizarTexto, PALABRAS_VACIAS } from './normalizar';
import { similitudPalabra } from './trigramas';
import { unidadBaseDe } from './unidades';
import type { Atributo, Datos, Id, Oferta, Producto } from './tipos';

export interface FiltrosBusqueda {
  texto?: string;
  categoriaId?: Id | null;
  marcaIds?: Id[];
  localIds?: Id[];
  precioMin?: number | null;
  precioMax?: number | null;
  /** clave de atributo -> valores elegidos (como texto) */
  atributos?: Record<string, string[]>;
}

export interface ResultadoProducto {
  producto: Producto;
  marca: string | null;
  categoria: string;
  ofertas: Oferta[]; // del producto, ordenadas por precio
  precioMin: number;
  precioUnidadBaseMin: number;
  unidadBase: string;
  cantidadLocales: number;
  puntaje: number;
  coincidePorSinonimo: boolean;
}

export const ORDENES = ['relevancia', 'precio', 'precio_unidad', 'locales'] as const;
export type Orden = (typeof ORDENES)[number];

/** `buscar` ya devuelve por relevancia; los demás órdenes se aplican después. */
export function ordenarResultados(resultados: ResultadoProducto[], orden: Orden): ResultadoProducto[] {
  const r = [...resultados];
  if (orden === 'precio') r.sort((a, b) => a.precioMin - b.precioMin);
  if (orden === 'precio_unidad') r.sort((a, b) => a.unidadBase.localeCompare(b.unidadBase) || a.precioUnidadBaseMin - b.precioUnidadBaseMin);
  if (orden === 'locales') r.sort((a, b) => b.cantidadLocales - a.cantidadLocales || a.precioMin - b.precioMin);
  return r;
}

export interface Faceta {
  valor: string;
  etiqueta: string;
  cantidad: number;
}

export interface FacetaAtributo {
  atributo: Atributo;
  valores: Faceta[];
}

export interface RespuestaBusqueda {
  resultados: ResultadoProducto[];
  consultaExpandida: string | null;
  facetas: {
    categorias: Faceta[];
    marcas: Faceta[];
    locales: Faceta[];
    atributos: FacetaAtributo[];
  };
}

const UMBRAL_PALABRA = 0.45;

/** Puntaje de una consulta contra el texto de un producto (0 si alguna palabra no aparece). */
export function puntajeConsulta(consulta: string, texto: string, nombreNormalizado: string): number {
  const palabras = consulta.split(' ').filter((p) => p && !PALABRAS_VACIAS.has(p));
  if (palabras.length === 0) return 0;
  const palabrasTexto = texto.split(' ');
  let suma = 0;
  for (const p of palabras) {
    let s: number;
    if (palabrasTexto.includes(p)) s = 1;
    else if (/^\d/.test(p))
      s = 0; // los números tienen que coincidir exacto: "8" no es "6"
    else if (p.length >= 3 && palabrasTexto.some((w) => w.startsWith(p))) s = 0.9;
    else s = similitudPalabra(p, texto);
    if (s < UMBRAL_PALABRA) return 0;
    suma += s;
  }
  let puntaje = suma / palabras.length;
  if (nombreNormalizado.includes(consulta))
    puntaje += 0.5; // frase exacta en el nombre
  else if (palabras.every((p) => nombreNormalizado.split(' ').includes(p))) puntaje += 0.25;
  return puntaje;
}

function valorComoTexto(valor: unknown): string {
  if (typeof valor === 'boolean') return valor ? 'true' : 'false';
  return String(valor);
}

function etiquetaValor(atributo: Atributo, valor: string): string {
  if (atributo.tipo === 'booleano') return valor === 'true' ? 'Sí' : 'No';
  if (atributo.tipo === 'numero') {
    const n = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(Number(valor));
    return atributo.unidad ? `${n} ${atributo.unidad}` : n;
  }
  return valor;
}

export function ofertasDeProducto(datos: Datos, productoId: Id): Oferta[] {
  return datos.ofertas.filter((o) => o.productoId === productoId).sort((a, b) => a.precio - b.precio);
}

export function buscar(datos: Datos, filtros: FiltrosBusqueda): RespuestaBusqueda {
  const texto = (filtros.texto ?? '').trim();
  const consultaNormal = normalizarTexto(texto);
  const consultaSinonimos = texto ? expandirSinonimos(texto, datos.sinonimos) : '';
  const consultas = [consultaNormal];
  if (consultaSinonimos && consultaSinonimos !== consultaNormal) consultas.push(consultaSinonimos);

  const categoriasPermitidas = filtros.categoriaId ? descendientes(datos, filtros.categoriaId) : null;
  const ofertasPorProducto = new Map<Id, Oferta[]>();
  for (const o of datos.ofertas) {
    if (o.productoId == null) continue;
    const lista = ofertasPorProducto.get(o.productoId) ?? [];
    lista.push(o);
    ofertasPorProducto.set(o.productoId, lista);
  }

  // 1) Coincidencia por texto (sin filtros todavía, para poder armar las facetas)
  const porTexto: Array<{ producto: Producto; puntaje: number; sinonimo: boolean; ofertas: Oferta[] }> = [];
  for (const producto of datos.productos) {
    const ofertas = (ofertasPorProducto.get(producto.id) ?? []).sort((a, b) => a.precio - b.precio);
    if (ofertas.length === 0) continue;
    let puntaje = 1;
    let sinonimo = false;
    if (consultaNormal) {
      const tb = textoBusqueda(datos, producto);
      const nombre = normalizarTexto(producto.nombre);
      const directo = puntajeConsulta(consultas[0], tb, nombre);
      const expandido = consultas[1] ? puntajeConsulta(consultas[1], tb, nombre) * 0.95 : 0;
      puntaje = Math.max(directo, expandido);
      sinonimo = expandido > directo;
      if (puntaje === 0) continue;
    }
    porTexto.push({ producto, puntaje, sinonimo, ofertas });
  }

  // 2) Filtros. Cada faceta se cuenta con todos los filtros menos el suyo.
  const filtroAtributos = filtros.atributos ?? {};
  const pasa = (item: (typeof porTexto)[number], omitir: 'categoria' | 'marca' | 'local' | `atr:${string}` | null): boolean => {
    const { producto, ofertas } = item;
    if (omitir !== 'categoria' && categoriasPermitidas && !categoriasPermitidas.has(producto.categoriaId)) return false;
    if (omitir !== 'marca' && filtros.marcaIds?.length && !filtros.marcaIds.includes(producto.marcaId ?? -1)) return false;
    const ofertasLocal =
      omitir !== 'local' && filtros.localIds?.length ? ofertas.filter((o) => filtros.localIds!.includes(o.localId)) : ofertas;
    if (ofertasLocal.length === 0) return false;
    const min = Math.min(...ofertasLocal.map((o) => o.precio));
    if (filtros.precioMin != null && min < filtros.precioMin) return false;
    if (filtros.precioMax != null && min > filtros.precioMax) return false;
    for (const [clave, valores] of Object.entries(filtroAtributos)) {
      if (!valores.length || omitir === `atr:${clave}`) continue;
      const v = producto.atributos[clave];
      if (v === undefined || !valores.includes(valorComoTexto(v))) return false;
    }
    return true;
  };

  const resultados: ResultadoProducto[] = porTexto
    .filter((i) => pasa(i, null))
    .map(({ producto, puntaje, sinonimo, ofertas }) => {
      const visibles = filtros.localIds?.length ? ofertas.filter((o) => filtros.localIds!.includes(o.localId)) : ofertas;
      return {
        producto,
        marca: marcaPorId(datos, producto.marcaId)?.nombre ?? null,
        categoria: categoriaPorId(datos, producto.categoriaId)?.nombre ?? '',
        ofertas: visibles,
        precioMin: Math.min(...visibles.map((o) => o.precio)),
        precioUnidadBaseMin: Math.min(...visibles.map((o) => o.precioUnidadBase)),
        unidadBase: unidadBaseDe(producto.unidadCodigo).simbolo,
        cantidadLocales: new Set(visibles.map((o) => o.localId)).size,
        puntaje,
        coincidePorSinonimo: sinonimo,
      };
    })
    .sort((a, b) => {
      // Aprobados antes que provisorios; después puntaje; después precio
      const ea = a.producto.estado === 'aprobado' ? 0 : 1;
      const eb = b.producto.estado === 'aprobado' ? 0 : 1;
      if (ea !== eb) return ea - eb;
      if (Math.abs(b.puntaje - a.puntaje) > 0.001) return b.puntaje - a.puntaje;
      return a.precioMin - b.precioMin;
    });

  // 3) Facetas
  const contar = <K extends string | number>(items: typeof porTexto, clave: (i: (typeof porTexto)[number]) => K[]) => {
    const conteo = new Map<K, number>();
    for (const i of items) for (const k of new Set(clave(i))) conteo.set(k, (conteo.get(k) ?? 0) + 1);
    return conteo;
  };

  // Categorías: se muestran los hijos de la categoría elegida (o los rubros si no hay ninguna)
  const sinCategoria = porTexto.filter((i) => pasa(i, 'categoria'));
  const nivelHijos = filtros.categoriaId
    ? datos.categorias.filter((c) => c.padreId === filtros.categoriaId)
    : datos.categorias.filter((c) => c.padreId === null);
  const facetaCategorias: Faceta[] = nivelHijos
    .map((c) => {
      const ids = descendientes(datos, c.id);
      const cantidad = sinCategoria.filter((i) => ids.has(i.producto.categoriaId)).length;
      return { valor: String(c.id), etiqueta: c.nombre, cantidad };
    })
    .filter((f) => f.cantidad > 0);

  const conteoMarcas = contar(
    porTexto.filter((i) => pasa(i, 'marca')),
    (i) => (i.producto.marcaId ? [i.producto.marcaId] : []),
  );
  const facetaMarcas: Faceta[] = [...conteoMarcas.entries()]
    .map(([id, cantidad]) => ({ valor: String(id), etiqueta: marcaPorId(datos, id)?.nombre ?? '', cantidad }))
    .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta));

  const conteoLocales = contar(
    porTexto.filter((i) => pasa(i, 'local')),
    (i) => i.ofertas.map((o) => o.localId),
  );
  const facetaLocales: Faceta[] = datos.locales
    .map((l) => ({ valor: String(l.id), etiqueta: l.nombre, cantidad: conteoLocales.get(l.id) ?? 0 }))
    .filter((f) => f.cantidad > 0);

  // Atributos filtrables: solo con una categoría elegida, para no llenar la pantalla
  const facetaAtributos: FacetaAtributo[] = [];
  if (filtros.categoriaId) {
    for (const atributo of atributosDeCategoria(datos, filtros.categoriaId).filter((a) => a.filtrable)) {
      const conteo = contar(
        porTexto.filter((i) => pasa(i, `atr:${atributo.clave}`)),
        (i) => {
          const v = i.producto.atributos[atributo.clave];
          return v === undefined || v === '' ? [] : [valorComoTexto(v)];
        },
      );
      if (conteo.size === 0) continue;
      const valores = [...conteo.entries()]
        .map(([valor, cantidad]) => ({ valor, etiqueta: etiquetaValor(atributo, valor), cantidad }))
        .sort((a, b) => (atributo.tipo === 'numero' ? Number(a.valor) - Number(b.valor) : a.etiqueta.localeCompare(b.etiqueta)));
      facetaAtributos.push({ atributo, valores });
    }
  }

  return {
    resultados,
    consultaExpandida: consultas.length > 1 ? consultaSinonimos : null,
    facetas: { categorias: facetaCategorias, marcas: facetaMarcas, locales: facetaLocales, atributos: facetaAtributos },
  };
}

/** Productos aprobados de la misma categoría con los mismos atributos clave, por precio por unidad base. */
export function alternativas(datos: Datos, productoId: Id): ResultadoProducto[] {
  const base = datos.productos.find((p) => p.id === productoId);
  if (!base) return [];
  const claves = atributosDeCategoria(datos, base.categoriaId)
    .filter((a) => a.claveComparacion)
    .map((a) => a.clave)
    // Solo los que describen el producto, no el tamaño (el tamaño se compara por unidad base)
    .filter((c) => base.atributos[c] !== undefined);
  const dimension = unidadBaseDe(base.unidadCodigo).codigo;
  return datos.productos
    .filter(
      (p) =>
        p.estado === 'aprobado' &&
        p.categoriaId === base.categoriaId &&
        unidadBaseDe(p.unidadCodigo).codigo === dimension &&
        claves.every((c) => valorComoTexto(p.atributos[c]) === valorComoTexto(base.atributos[c])),
    )
    .map((p) => {
      const ofertas = ofertasDeProducto(datos, p.id);
      return {
        producto: p,
        marca: marcaPorId(datos, p.marcaId)?.nombre ?? null,
        categoria: categoriaPorId(datos, p.categoriaId)?.nombre ?? '',
        ofertas,
        precioMin: ofertas.length ? Math.min(...ofertas.map((o) => o.precio)) : 0,
        precioUnidadBaseMin: ofertas.length ? Math.min(...ofertas.map((o) => o.precioUnidadBase)) : 0,
        unidadBase: unidadBaseDe(p.unidadCodigo).simbolo,
        cantidadLocales: new Set(ofertas.map((o) => o.localId)).size,
        puntaje: 1,
        coincidePorSinonimo: false,
      };
    })
    .filter((r) => r.ofertas.length > 0)
    .sort((a, b) => a.precioUnidadBaseMin - b.precioUnidadBaseMin);
}

export function clavesComparacion(datos: Datos, productoId: Id): Atributo[] {
  const base = datos.productos.find((p) => p.id === productoId);
  if (!base) return [];
  return atributosDeCategoria(datos, base.categoriaId).filter((a) => a.claveComparacion && base.atributos[a.clave] !== undefined);
}
