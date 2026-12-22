import { motor, tamanioEnBase } from '../motor';
import { atributosFaltantes } from './catalogo';
import type { Datos, Oferta, Producto, Tipo } from './tipos';

// Controles sobre lo que le llega a la Consola.
// Los locales pueden cargar productos con datos de menos o mal cargados. Estos controles no cambian
// nada ni frenan nada: marcan la oferta con un aviso para que se revise a mano. La oferta le llega
// igual a la Consola, con el aviso a la vista.

export type TipoAviso = 'incompleto' | 'precio_fuera_de_rango' | 'tamanio_raro' | 'contradice_nombre';

export const TEXTO_AVISO: Record<TipoAviso, string> = {
  incompleto: 'Faltan datos',
  precio_fuera_de_rango: 'Precio fuera de lo habitual',
  tamanio_raro: 'Tamaño poco común',
  contradice_nombre: 'El nombre no coincide con los datos',
};

export interface Aviso {
  tipo: TipoAviso;
  texto: string;
}

/** Más de esto (o menos de su inversa) respecto de la mediana del tipo marca el precio. */
export const FACTOR_PRECIO = 3;
/** Ofertas del mismo tipo que hacen falta para comparar precios. */
export const MINIMO_PARA_COMPARAR = 4;
/** Más de esto (o menos de su inversa) respecto de los envases habituales del tipo marca el tamaño. */
export const FACTOR_TAMANIO = 5;

export interface OfertaControlada {
  oferta: Oferta;
  producto: Producto;
  tipo: Tipo;
}

const pesos = (x: number) => `$${Math.round(x).toLocaleString('es-AR')}`;
const numero = (x: number) => String(Math.round(x * 1000) / 1000).replace('.', ',');

function mediana(valores: number[]): number {
  const v = [...valores].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/** Avisos de cada oferta, por id de oferta del catálogo. Solo se agregan entradas con avisos. */
export function controlarOfertas(datos: Datos, lista: OfertaControlada[]): Map<number, Aviso[]> {
  const avisos = new Map<number, Aviso[]>();
  const agregar = (id: number, a: Aviso) => avisos.set(id, [...(avisos.get(id) ?? []), a]);
  const O = motor();

  // Tamaño en la unidad del tipo, para comparar precios y envases
  const tam = new Map<number, number>();
  for (const { oferta: o, producto: p, tipo } of lista) {
    const t = tamanioEnBase(tipo.id, o.cantidad, o.unidadCodigo, p.nombre);
    if (t && t > 0) tam.set(o.id, t);
  }

  // 1. Datos faltantes
  for (const { oferta: o, producto: p } of lista) {
    const faltan = atributosFaltantes(datos, p.categoriaId, p.atributos);
    if (faltan.length) agregar(o.id, { tipo: 'incompleto', texto: `Falta ${faltan.join(', ')}: el local no lo cargó y no se pudo leer del nombre.` });
  }

  // 2. Precio por unidad comparado con el resto del mismo tipo
  const porTipo = new Map<string, OfertaControlada[]>();
  for (const x of lista) porTipo.set(x.tipo.id, [...(porTipo.get(x.tipo.id) ?? []), x]);
  for (const grupo of porTipo.values()) {
    const conPrecio = grupo.filter((x) => x.oferta.precio > 0 && tam.has(x.oferta.id));
    for (const x of grupo) {
      const o = x.oferta;
      if (!(o.precio > 0)) {
        agregar(o.id, { tipo: 'precio_fuera_de_rango', texto: 'El precio está en 0: el local no lo cargó o lo cargó mal.' });
        continue;
      }
      if (conPrecio.length < MINIMO_PARA_COMPARAR || !tam.has(o.id)) continue;
      // La mediana sin la oferta misma, para que un precio muy raro no se tape a sí mismo
      const otros = conPrecio.filter((y) => y.oferta.id !== o.id).map((y) => y.oferta.precio / tam.get(y.oferta.id)!);
      const ref = mediana(otros);
      const propio = o.precio / tam.get(o.id)!;
      const u = x.tipo.unidadBase;
      if (propio > ref * FACTOR_PRECIO)
        agregar(o.id, {
          tipo: 'precio_fuera_de_rango',
          texto: `Sale ${pesos(propio)} por ${u}: ${numero(propio / ref)} veces lo habitual (${pesos(ref)} por ${u}, la mediana de ${otros.length} ofertas del mismo tipo). Puede ser un error de tipeo o de presentación.`,
        });
      else if (propio < ref / FACTOR_PRECIO)
        agregar(o.id, { tipo: 'precio_fuera_de_rango', texto: `Sale ${pesos(propio)} por ${u}: mucho menos que lo habitual (${pesos(ref)} por ${u}, la mediana de ${otros.length} ofertas del mismo tipo). Puede ser un error de tipeo o de presentación.` });
    }
  }

  // 3. Tamaño comparado con los envases habituales del tipo
  for (const { oferta: o, tipo } of lista) {
    const t = tam.get(o.id);
    const tm = O.taxonomia.tipo(tipo.id);
    if (!t || !tm) continue;
    const ref = tm.presentaciones
      .map((x) => O.unidades.convertir(x.cantidad, x.unidad, tm.unidadBase, tm.equiv))
      .filter((x): x is number => x !== null && x > 0);
    if (!ref.length) continue;
    const min = Math.min(...ref);
    const max = Math.max(...ref);
    if (t > max * FACTOR_TAMANIO || t < min / FACTOR_TAMANIO) {
      const habitual = min === max ? `${numero(min)} ${tm.unidadBase}` : `de ${numero(min)} a ${numero(max)} ${tm.unidadBase}`;
      agregar(o.id, { tipo: 'tamanio_raro', texto: `Trae ${numero(t)} ${tm.unidadBase}; para este tipo lo habitual es ${habitual}. Revisá la cantidad o la unidad que cargó el local.` });
    }
  }

  // 4. Lo que escribió el local contra los atributos del producto (color, terminación, ambiente)
  for (const { oferta: o, producto: p, tipo } of lista) {
    const delNombre = O.productosV2.leer(o.nombreOriginal, tipo.id);
    const deAtributos = O.productosV2.leerOferta({ nombre: '', atributos: p.atributos }, tipo.id);
    for (const [g, valores] of Object.entries(deAtributos.grupos as Record<string, Set<string>>)) {
      const dice = delNombre.grupos[g] as Set<string> | undefined;
      if (!dice || [...valores].some((v) => dice.has(v))) continue;
      agregar(o.id, {
        tipo: 'contradice_nombre',
        texto: `El local escribió «${[...dice].join(', ')}» y el producto dice ${g} «${[...valores].join(', ')}».`,
      });
    }
  }

  // Lo que ya se revisó y se dio por bueno no se vuelve a avisar. Lo incompleto se arregla completando.
  const aceptados = new Map(lista.map((x) => [x.oferta.id, new Set(x.oferta.avisosAceptados ?? [])]));
  for (const [id, a] of avisos) {
    const quedan = a.filter((x) => x.tipo === 'incompleto' || !aceptados.get(id)!.has(x.texto));
    if (quedan.length) avisos.set(id, quedan);
    else avisos.delete(id);
  }

  return avisos;
}
