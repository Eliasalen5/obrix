import { atributosDeCategoria, marcaPorId, resolverMarca } from './catalogo';
import { normalizarTexto } from './normalizar';
import { completarConTipo, proponerTipo, tipoPorId, type PropuestaTipo } from './tipificar';
import { similitud, similitudPalabra } from './trigramas';
import { cantidadEnBase, unidadBaseDe } from './unidades';
import type { Atributos, Candidato, Datos, Id, Oferta, OrigenSugerencia, Producto, PropuestaSugerencia, TipoSugerencia } from './tipos';

// Emparejamiento y clasificación: el sistema propone y una persona decide.
// Orden de pasos (se detiene en el primero que da respuesta):
//   1. mismo local y código ya revisado -> se reutiliza (lo hace la importación, no pasa por acá)
//   2. mismo GTIN -> confianza alta
//   3. similitud de texto (trigramas + marca + contenido) -> 3 candidatos
//   4. IA -> queda para cuando haya backend (ver Clasificador más abajo); hoy se usan reglas
// En todos los pasos se propone además el tipo de la Consola con el normalizador del motor.
// Si el tipo sale con confianza alta, solo se comparan productos de ese tipo (o todavía sin tipo).
// Todas las propuestas esperan en la cola de revisión.

export interface PropuestaCalculada {
  tipo: TipoSugerencia;
  origen: OrigenSugerencia;
  propuesta: PropuestaSugerencia;
  confianza: number;
  motivo: string;
}

/**
 * Punto de extensión para la IA. Una implementación con un modelo recibiría el nombre,
 * la marca, la presentación, el árbol de categorías y los candidatos, y devolvería lo mismo.
 * Para usarla hace falta un backend que guarde la clave de la API.
 */
export interface Clasificador {
  proponer(oferta: Oferta, datos: Datos, candidatos: Candidato[]): PropuestaCalculada;
}

const UMBRAL_EMPAREJAR = 0.5;

function textosDeProducto(datos: Datos, p: Producto): string[] {
  const marca = marcaPorId(datos, p.marcaId)?.nombre ?? '';
  return [`${p.nombre} ${marca}`, ...p.textosAlternativos].map(normalizarTexto);
}

/** Similitud entre una oferta y un producto del catálogo, de 0 a 1. */
export function similitudOfertaProducto(datos: Datos, oferta: Oferta, producto: Producto): number {
  const textoOferta = normalizarTexto(`${oferta.nombreOriginal} ${oferta.marcaTexto ?? ''}`);
  let s = Math.max(...textosDeProducto(datos, producto).map((t) => similitud(textoOferta, t)));

  // Marca: si la oferta trae una marca reconocida, tiene que coincidir
  const marcaOferta = resolverMarca(datos, oferta.marcaTexto) ?? resolverMarca(datos, oferta.nombreOriginal);
  if (marcaOferta && producto.marcaId) s += marcaOferta.id === producto.marcaId ? 0.1 : -0.25;
  // Una marca que el catálogo no conoce no puede ser la del producto
  else if (!marcaOferta && oferta.marcaTexto && producto.marcaId) s -= 0.15;

  // Contenido: misma dimensión y misma cantidad en la unidad base
  const mismaDimension = unidadBaseDe(oferta.unidadCodigo).codigo === unidadBaseDe(producto.unidadCodigo).codigo;
  const mismoContenido =
    mismaDimension &&
    Math.abs(cantidadEnBase(oferta.cantidad, oferta.unidadCodigo) - cantidadEnBase(producto.contenido, producto.unidadCodigo)) < 1e-9;
  s += mismoContenido ? 0.15 : -0.2;

  // Números del nombre (8 mm, 2.5 mm2...) que no aparecen en el producto restan
  const numerosOferta = textoOferta.match(/\d+(?:\.\d+)?/g) ?? [];
  const textoProducto = textosDeProducto(datos, producto).join(' ');
  const faltantes = numerosOferta.filter((n) => !new RegExp(`(^|[^\\d.])${n.replace('.', '\\.')}([^\\d.]|$)`).test(textoProducto));
  s -= 0.35 * faltantes.length;

  // Medidas tipo "12 x 18 x 33" o "45 x 45": si las dos tienen y no coinciden, son otro producto
  const medidas = (t: string) => t.match(/\d+(?:\.\d+)?(?:\s*x\s*\d+(?:\.\d+)?)+/g) ?? [];
  const medidasOferta = medidas(textoOferta);
  const medidasProducto = textosDeProducto(datos, producto).flatMap(medidas);
  if (medidasOferta.length && medidasProducto.length && !medidasOferta.some((m) => medidasProducto.includes(m))) s -= 0.5;

  return Math.max(0, Math.min(1, s));
}

export function mejoresCandidatos(datos: Datos, oferta: Oferta, cantidad = 3, tipoSeguro: string | null = null): Candidato[] {
  return datos.productos
    .filter((p) => !tipoSeguro || !p.tipoId || p.tipoId === tipoSeguro)
    .map((p) => ({ productoId: p.id, similitud: Number(similitudOfertaProducto(datos, oferta, p).toFixed(3)) }))
    .filter((c) => c.similitud > 0.15)
    .sort((a, b) => b.similitud - a.similitud)
    .slice(0, cantidad);
}

/** Propone una categoría para un producto nuevo a partir de la pista del local y del nombre. */
export function proponerCategoria(datos: Datos, oferta: Oferta, candidatos: Candidato[]): { categoriaId: Id | null; motivo: string } {
  const hojas = datos.categorias.filter((c) => c.nivel === 3);
  const nombre = normalizarTexto(oferta.nombreOriginal);
  const pista = normalizarTexto(oferta.categoriaTexto);

  // a) La categoría que escribió el local
  if (pista) {
    const conPista = hojas.map((c) => ({ c, s: similitud(pista, normalizarTexto(c.nombre)) })).sort((a, b) => b.s - a.s)[0];
    if (conPista && conPista.s >= 0.4) return { categoriaId: conPista.c.id, motivo: `el local la puso en "${oferta.categoriaTexto}"` };
  }

  // b) Palabras del nombre que coinciden con el nombre de una categoría (en singular)
  const singular = (t: string) => t.replace(/(es|s)$/, '');
  const palabras = nombre.split(' ').map(singular);
  const sinonimos = datos.sinonimos.map((s) => ({ termino: normalizarTexto(s.termino), equivale: normalizarTexto(s.equivaleA) }));
  const nombreExpandido = palabras
    .map(
      (p) =>
        sinonimos
          .find((s) => singular(s.termino) === p)
          ?.equivale.split(' ')
          .map(singular)
          .join(' ') ?? p,
    )
    .join(' ');
  let mejor: { id: Id; s: number } | null = null;
  for (const c of hojas) {
    const nombreCat = normalizarTexto(c.nombre).split(' ').map(singular).join(' ');
    const s = similitudPalabra(nombreCat.split(' ')[0], nombreExpandido) * (nombreExpandido.includes(nombreCat) ? 1.2 : 1);
    if (!mejor || s > mejor.s) mejor = { id: c.id, s };
  }
  if (mejor && mejor.s >= 0.75) {
    return { categoriaId: mejor.id, motivo: 'el nombre coincide con la categoría' };
  }

  // c) La categoría del producto más parecido
  const primero = candidatos[0];
  if (primero && primero.similitud >= 0.2) {
    const p = datos.productos.find((x) => x.id === primero.productoId);
    if (p) return { categoriaId: p.categoriaId, motivo: 'es la categoría del producto más parecido' };
  }
  return { categoriaId: null, motivo: 'no se encontró una categoría probable' };
}

const COLORES = ['blanco', 'negro', 'gris', 'rojo', 'verde', 'azul', 'amarillo', 'marron', 'celeste', 'transparente', 'incoloro'];

/** Lee del nombre los atributos que se pueden sacar con reglas simples. */
export function leerAtributos(datos: Datos, categoriaId: Id, nombre: string): Atributos {
  const t = normalizarTexto(nombre);
  const resultado: Atributos = {};
  for (const a of atributosDeCategoria(datos, categoriaId)) {
    if (a.clave === 'diametro_mm' || a.clave === 'espesor_mm') {
      const m = t.match(/(\d+(?:\.\d+)?)\s*mm\b/);
      if (m) resultado[a.clave] = Number(m[1]);
    } else if (a.clave === 'seccion_mm2') {
      const m = t.match(/(\d+(?:\.\d+)?)\s*mm\s*2\b|(\d+(?:\.\d+)?)\s*mm2\b/);
      if (m) resultado[a.clave] = Number(m[1] ?? m[2]);
    } else if (a.clave === 'medidas_cm' || a.clave === 'formato_cm') {
      const m = t.match(/\d+(?:\.\d+)?(?:\s*x\s*\d+(?:\.\d+)?)+/);
      if (m) resultado[a.clave] = m[0].replace(/\s*x\s*/g, ' x ');
    } else if (a.clave === 'color') {
      const c = COLORES.find((x) => new RegExp(`\\b${x}\\b`).test(t));
      if (c) resultado[a.clave] = c === 'marron' ? 'marrón' : c;
    } else if (a.tipo === 'lista' && a.valores) {
      const v = a.valores.find((x) => new RegExp(`\\b${normalizarTexto(x)}\\b`).test(t));
      if (v) resultado[a.clave] = v;
    }
  }
  return resultado;
}

/** Nombre prolijo para un producto nuevo: primera letra en mayúscula, sin la marca. */
export function nombreSugerido(datos: Datos, oferta: Oferta): string {
  const marca = resolverMarca(datos, oferta.marcaTexto) ?? resolverMarca(datos, oferta.nombreOriginal);
  let nombre = oferta.nombreOriginal.trim().replace(/\s+/g, ' ');
  if (marca) {
    for (const forma of [marca.nombre, ...marca.alias]) {
      nombre = nombre.replace(new RegExp(`\\b${forma.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'ig'), '').trim();
    }
  }
  nombre = nombre.toLowerCase().replace(/\s+/g, ' ');
  return nombre.charAt(0).toUpperCase() + nombre.slice(1);
}

/** Clasificador por reglas: lo que hoy reemplaza al paso de IA. */
export const clasificadorPorReglas: Clasificador = {
  proponer(oferta, datos, candidatos) {
    const { categoriaId, motivo } = proponerCategoria(datos, oferta, candidatos);
    const marca = resolverMarca(datos, oferta.marcaTexto) ?? resolverMarca(datos, oferta.nombreOriginal);
    const atributos = categoriaId ? leerAtributos(datos, categoriaId, oferta.nombreOriginal) : {};
    const confianza = categoriaId ? (motivo.startsWith('el local') ? 0.6 : motivo.startsWith('el nombre') ? 0.55 : 0.4) : 0.2;
    return {
      tipo: 'producto_nuevo',
      origen: 'reglas',
      propuesta: {
        productoId: null,
        candidatos,
        categoriaId,
        marcaId: marca?.id ?? null,
        atributos,
        nombre: nombreSugerido(datos, oferta),
        tipoId: null,
        tipoConfianza: null,
        cantidad: oferta.cantidad,
        unidadCodigo: oferta.unidadCodigo,
      },
      confianza,
      motivo: `Producto nuevo: ninguno del catálogo se parece lo suficiente. Categoría: ${motivo}.`,
    };
  },
};

/** Pasos 2 a 4 para una oferta sin producto. */
export function proponerParaOferta(datos: Datos, oferta: Oferta, clasificador: Clasificador = clasificadorPorReglas): PropuestaCalculada {
  const tipo = proponerTipo(datos, oferta.nombreOriginal);
  const tipoSeguro = tipo.confianza === 'alta' ? tipo.tipoId : null;
  const conTipo = (calc: PropuestaCalculada): PropuestaCalculada => agregarTipo(datos, oferta, calc, tipo);
  const base = (productoId: Id | null, candidatos: Candidato[]): PropuestaSugerencia => ({
    productoId,
    candidatos,
    categoriaId: null,
    marcaId: null,
    atributos: {},
    nombre: null,
    tipoId: null,
    tipoConfianza: null,
    cantidad: oferta.cantidad,
    unidadCodigo: oferta.unidadCodigo,
  });

  // Paso 2: GTIN
  if (oferta.gtin) {
    const porGtin = datos.productos.find((p) => p.gtin === oferta.gtin);
    if (porGtin) {
      return conTipo({
        tipo: 'emparejamiento',
        origen: 'gtin',
        propuesta: base(porGtin.id, [{ productoId: porGtin.id, similitud: 1 }]),
        confianza: 0.97,
        motivo: `Mismo código de barras (${oferta.gtin}) que un producto del catálogo.`,
      });
    }
  }

  // Paso 3: similitud de texto
  const candidatos = mejoresCandidatos(datos, oferta, 3, tipoSeguro);
  const primero = candidatos[0];
  if (primero && primero.similitud >= UMBRAL_EMPAREJAR) {
    const segundo = candidatos[1];
    const margen = segundo ? primero.similitud - segundo.similitud : primero.similitud;
    const confianza = Math.min(0.95, primero.similitud * (margen < 0.05 ? 0.85 : 1));
    return conTipo({
      tipo: 'emparejamiento',
      origen: 'texto',
      propuesta: base(primero.productoId, candidatos),
      confianza: Number(confianza.toFixed(2)),
      motivo:
        margen < 0.05 && segundo
          ? 'Nombre, marca y contenido parecidos, pero hay otro candidato casi igual: conviene mirarlo.'
          : 'Nombre, marca y contenido parecidos a un producto del catálogo.',
    });
  }

  // Paso 4: clasificar como producto nuevo
  return conTipo(clasificador.proponer(oferta, datos, candidatos));
}

/**
 * Suma el tipo de la Consola a la propuesta. Si se empareja con un producto que ya tiene tipo, vale ese.
 * Para un producto nuevo, un tipo seguro también decide la categoría (la del tipo) y completa sus atributos fijos.
 */
function agregarTipo(datos: Datos, oferta: Oferta, calc: PropuestaCalculada, tipo: PropuestaTipo): PropuestaCalculada {
  const p = calc.propuesta;
  const producto = p.productoId ? datos.productos.find((x) => x.id === p.productoId) : null;
  if (calc.tipo === 'emparejamiento' && producto?.tipoId) {
    return { ...calc, propuesta: { ...p, tipoId: producto.tipoId, tipoConfianza: 'alta' } };
  }
  const propuesta: PropuestaSugerencia = { ...p, tipoId: tipo.tipoId, tipoConfianza: tipo.confianza };
  let motivo = calc.motivo;
  const t = tipoPorId(datos, tipo.tipoId);
  if (calc.tipo === 'producto_nuevo' && t) {
    if (t.categoriaId && (tipo.confianza === 'alta' || !p.categoriaId) && t.categoriaId !== p.categoriaId) {
      propuesta.categoriaId = t.categoriaId;
      propuesta.atributos = leerAtributos(datos, t.categoriaId, oferta.nombreOriginal);
      motivo = motivo.replace(/Categoría: .*$/, 'Categoría: la del tipo de la Consola.');
    }
    propuesta.atributos = completarConTipo(datos, t.id, propuesta.atributos);
  }
  if (t) motivo += ` Tipo de la Consola: ${t.nombre}${tipo.confianza === 'alta' ? '' : ' (a confirmar)'}.`;
  else motivo += ' Sin tipo de la Consola: no le va a llegar a la Consola hasta que se le asigne uno.';
  return { ...calc, propuesta, motivo };
}
