import { atributosFaltantes, categoriaPorId, marcaPorId, resolverMarca, rutaCategoria, validarAtributos } from './catalogo';
import { gtinValido } from './gtin';
import { problemaDeUnidad, tipoPorId } from './tipificar';
import type { Datos, Oferta, Producto, Sugerencia } from './tipos';
import { formatoContenido } from './unidades';

/**
 * Por qué una línea de un local está en la cola de revisión, en palabras claras.
 *
 * - por_que: de dónde sale la propuesta (código de barras, nombre parecido, producto nuevo).
 * - duda: algo que conviene mirar antes de aceptar (otro candidato casi igual, tamaño o marca distintos, tipo supuesto).
 * - falta: datos que no están; se puede aceptar igual, pero el producto queda incompleto o no llega a la Consola.
 * - bloquea: así como está no se puede aceptar; hay que corregirlo.
 *
 * Se calcula en el momento con los datos actuales, así que no hace falta guardar nada nuevo.
 */
export type ClaseRazon = 'por_que' | 'duda' | 'falta' | 'bloquea';

export interface Razon {
  clase: ClaseRazon;
  texto: string;
}

const UMBRAL_EMPAREJAR = 0.5;
const MARGEN_CANDIDATOS = 0.05;
const SIMILITUD_FLOJA = 0.7;

const pct = (x: number) => `${Math.round(x * 100)} %`;

function lista(nombres: string[]): string {
  if (nombres.length <= 1) return nombres.join('');
  return `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
}

/** Lo que el motivo guardado dice sobre la categoría ("el local la puso en …", "el nombre coincide …"). */
function motivoCategoria(motivo: string): string | null {
  const m = /Categoría: (.*?)\.(\s|$)/.exec(motivo);
  return m ? m[1] : null;
}

export function razonesDeRevision(datos: Datos, s: Sugerencia, oferta: Oferta): Razon[] {
  const r: Razon[] = [];
  const p = s.propuesta;
  const nombreDe = (id: number) => datos.productos.find((x) => x.id === id)?.nombre ?? '?';
  const producto: Producto | null = p.productoId ? (datos.productos.find((x) => x.id === p.productoId) ?? null) : null;
  const provisorio = s.tipo === 'producto_nuevo' && producto?.estado === 'provisorio' ? producto : null;
  const candidatos = p.candidatos.filter((c) => c.productoId !== provisorio?.id);

  // --- Por qué se propuso así -------------------------------------------------
  if (provisorio) {
    r.push({
      clase: 'por_que',
      texto: 'El local lo dio de alta como producto nuevo. Antes de que se compare hay que confirmar que no existe ya en el catálogo y que sus datos están bien.',
    });
    if (candidatos[0] && candidatos[0].similitud >= UMBRAL_EMPAREJAR)
      r.push({ clase: 'duda', texto: `Se parece a «${nombreDe(candidatos[0].productoId)}» (${pct(candidatos[0].similitud)}): puede ser el mismo producto cargado dos veces.` });
  } else if (s.tipo === 'emparejamiento' && s.origen === 'gtin' && producto) {
    r.push({ clase: 'por_que', texto: `El código de barras ${oferta.gtin} es el de «${producto.nombre}». Solo falta confirmarlo.` });
  } else if (s.tipo === 'emparejamiento' && producto) {
    const primero = candidatos.find((c) => c.productoId === producto.id) ?? candidatos[0];
    const sim = primero ? pct(primero.similitud) : '';
    const sinCodigo = oferta.gtin ? `Su código de barras (${oferta.gtin}) no está en el catálogo` : 'No trae código de barras';
    r.push({ clase: 'por_que', texto: `El nombre se parece a «${producto.nombre}» del catálogo (${sim}). ${sinCodigo}, así que la coincidencia sale solo del texto.` });
  } else {
    const cerca = candidatos[0];
    r.push({
      clase: 'por_que',
      texto: cerca
        ? `Ningún producto del catálogo se parece lo suficiente: el más cercano, «${nombreDe(cerca.productoId)}», llega a ${pct(cerca.similitud)} y hace falta ${pct(UMBRAL_EMPAREJAR)}. Se propone como producto nuevo.`
        : 'No hay en el catálogo nada parecido. Se propone como producto nuevo.',
    });
  }

  // --- Dudas ------------------------------------------------------------------
  if (s.tipo === 'emparejamiento' && producto && s.origen === 'texto') {
    const [a, b] = candidatos;
    if (a && b && a.similitud - b.similitud < MARGEN_CANDIDATOS)
      r.push({ clase: 'duda', texto: `Hay otro candidato casi igual: «${nombreDe(b.productoId)}» (${pct(b.similitud)}). Fijate cuál de los dos es.` });
    else if (a && a.similitud < SIMILITUD_FLOJA)
      r.push({ clase: 'duda', texto: `El parecido es justo (${pct(a.similitud)}): mirá que sean el mismo producto.` });
  }
  if (s.tipo === 'emparejamiento' && producto) {
    if (producto.contenido !== oferta.cantidad || producto.unidadCodigo !== oferta.unidadCodigo)
      r.push({
        clase: 'duda',
        texto: `El local dice ${formatoContenido(oferta.cantidad, oferta.unidadCodigo)} y el producto del catálogo es de ${formatoContenido(producto.contenido, producto.unidadCodigo)}.`,
      });
    const marcaLocal = resolverMarca(datos, oferta.marcaTexto);
    if (marcaLocal && producto.marcaId && marcaLocal.id !== producto.marcaId)
      r.push({ clase: 'duda', texto: `El local dice marca «${oferta.marcaTexto}» y el producto del catálogo es ${marcaPorId(datos, producto.marcaId)?.nombre ?? 'de otra marca'}.` });
  }
  // Al aceptar un producto nuevo (también el provisorio) se usan los datos de la propuesta
  const tipoId = s.tipo === 'emparejamiento' ? (producto?.tipoId ?? p.tipoId) : p.tipoId;
  const tipoSupuesto = !(s.tipo === 'emparejamiento' && producto?.tipoId) && p.tipoConfianza && p.tipoConfianza !== 'alta';
  const tipo = tipoPorId(datos, tipoId);
  if (tipo && tipoSupuesto)
    r.push({ clase: 'duda', texto: `El tipo de la Consola «${tipo.nombre}» es una suposición del normalizador (confianza ${p.tipoConfianza}). Confirmalo o cambialo.` });
  if (s.tipo === 'producto_nuevo' && !provisorio && p.categoriaId && p.tipoConfianza !== 'alta') {
    const de = motivoCategoria(s.motivo);
    if (de && !de.startsWith('la del tipo'))
      r.push({ clase: 'duda', texto: `La categoría «${rutaCategoria(datos, p.categoriaId)}» se eligió porque ${de}. Revisá que sea la correcta.` });
  }

  // --- Datos que faltan ---------------------------------------------------------
  const categoriaId = s.tipo === 'producto_nuevo' ? p.categoriaId : null;
  const atributos = p.atributos;
  if (categoriaId) {
    const faltan = atributosFaltantes(datos, categoriaId, atributos);
    if (faltan.length)
      r.push({
        clase: 'falta',
        texto: `Falta ${lista(faltan)}: el local no lo cargó y no se pudo leer del nombre. Se puede aceptar igual y queda marcado como incompleto.`,
      });
  }
  if (!tipoId)
    r.push({ clase: 'falta', texto: 'No tiene tipo de la Consola: aunque lo aceptes, no le llega a la Consola hasta que le elijas uno con Corregir.' });
  else if (tipo && !tipo.activo) r.push({ clase: 'falta', texto: `El tipo «${tipo.nombre}» está desactivado: no le llega a la Consola mientras siga así.` });
  if (!(oferta.precio > 0)) r.push({ clase: 'falta', texto: 'El precio está en 0: en la Consola va a aparecer con aviso.' });

  // --- Lo que impide aceptarlo así ----------------------------------------------
  if (s.tipo === 'producto_nuevo' && !provisorio) {
    if (!p.categoriaId)
      r.push({ clase: 'bloquea', texto: 'No se encontró una categoría probable. Elegila con Corregir para poder aceptarlo.' });
    if (!p.nombre) r.push({ clase: 'bloquea', texto: 'Falta el nombre del producto. Completalo con Corregir.' });
    const cat = categoriaPorId(datos, p.categoriaId);
    if (cat && cat.nivel !== 3) r.push({ clase: 'bloquea', texto: `La categoría «${cat.nombre}» es muy general: elegí una del último nivel con Corregir.` });
    if (!(p.cantidad > 0)) r.push({ clase: 'bloquea', texto: 'El contenido es 0: cargá cuánto trae (por ejemplo 1 u o 20 L) con Corregir.' });
    if (oferta.gtin && !gtinValido(oferta.gtin))
      r.push({ clase: 'bloquea', texto: `El código de barras ${oferta.gtin} no es válido (el dígito de control no coincide). Borralo o corregilo con Corregir.` });
  }
  if (categoriaId) for (const e of validarAtributos(datos, categoriaId, atributos)) r.push({ clase: 'bloquea', texto: `Dato mal cargado: ${e}` });
  if (tipoId && tipo) {
    // Un emparejamiento con un producto que ya tiene tipo no cambia nada del producto
    const usaTipo = s.tipo === 'producto_nuevo' || !producto?.tipoId;
    const cant = s.tipo === 'producto_nuevo' ? p.cantidad : (producto?.contenido ?? p.cantidad);
    const uni = s.tipo === 'producto_nuevo' ? p.unidadCodigo : (producto?.unidadCodigo ?? p.unidadCodigo);
    const nombre = s.tipo === 'producto_nuevo' ? (p.nombre ?? oferta.nombreOriginal) : (producto?.nombre ?? oferta.nombreOriginal);
    const problema = usaTipo ? problemaDeUnidad(datos, tipoId, cant, uni, nombre) : null;
    if (problema) r.push({ clase: 'bloquea', texto: `No se puede usar el tipo «${tipo.nombre}»: ${problema}. Cambiá el tipo o la presentación con Corregir.` });
  }
  if (s.tipo === 'emparejamiento' && !producto) r.push({ clase: 'bloquea', texto: 'El producto propuesto ya no existe. Elegí otro con Corregir.' });
  return r;
}

/** Si alguna razón impide aceptar la propuesta tal como está. */
export function seBloquea(razones: Razon[]): boolean {
  return razones.some((x) => x.clase === 'bloquea');
}
