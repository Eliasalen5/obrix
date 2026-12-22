import { normalizarTexto } from './normalizar';
import type { Atributo, Atributos, Categoria, Datos, Id, Local, Marca, Producto, Sinonimo } from './tipos';

/** Solo un local activo se le muestra al cliente. Sin dato de estado cuenta como activo. */
export const localActivo = (l: Local): boolean => (l.estado ?? 'activo') === 'activo';

/** Los datos como los ve el cliente: sin los locales pendientes o suspendidos ni sus ofertas. */
export function datosVisibles(datos: Datos): Datos {
  const locales = datos.locales.filter(localActivo);
  if (locales.length === datos.locales.length) return datos;
  const ids = new Set(locales.map((l) => l.id));
  return { ...datos, locales, ofertas: datos.ofertas.filter((o) => ids.has(o.localId)) };
}

export function categoriaPorId(datos: Datos, id: Id | null | undefined): Categoria | undefined {
  return id == null ? undefined : datos.categorias.find((c) => c.id === id);
}

/** Cadena de la raíz a la categoría: [rubro, familia, categoría]. */
export function ancestros(datos: Datos, id: Id): Categoria[] {
  const cadena: Categoria[] = [];
  let actual = categoriaPorId(datos, id);
  while (actual) {
    cadena.unshift(actual);
    actual = categoriaPorId(datos, actual.padreId);
  }
  return cadena;
}

export function rutaCategoria(datos: Datos, id: Id): string {
  return ancestros(datos, id)
    .map((c) => c.nombre)
    .join(' > ');
}

/** La categoría y todas las que cuelgan de ella. */
export function descendientes(datos: Datos, id: Id): Set<Id> {
  const resultado = new Set<Id>([id]);
  let agregado = true;
  while (agregado) {
    agregado = false;
    for (const c of datos.categorias) {
      if (c.padreId != null && resultado.has(c.padreId) && !resultado.has(c.id)) {
        resultado.add(c.id);
        agregado = true;
      }
    }
  }
  return resultado;
}

/** Atributos que pide una categoría: los propios y los heredados de familia y rubro. */
export function atributosDeCategoria(datos: Datos, id: Id): Atributo[] {
  const ids = ancestros(datos, id).map((c) => c.id);
  const porClave = new Map<string, Atributo>();
  // Los de más abajo pisan a los de más arriba si repiten clave
  for (const cid of ids) {
    datos.atributos
      .filter((a) => a.categoriaId === cid)
      .sort((a, b) => a.orden - b.orden)
      .forEach((a) => porClave.set(a.clave, a));
  }
  return [...porClave.values()];
}

/** Valida los atributos de un producto contra la definición de su categoría. */
/**
 * Valores mal cargados (un número que no es número, un valor fuera de la lista).
 * Un atributo obligatorio que falta no es un error: el producto entra igual y queda marcado como
 * incompleto (ver atributosFaltantes). Los locales pueden cargar productos con datos de menos.
 */
export function validarAtributos(datos: Datos, categoriaId: Id, atributos: Atributos): string[] {
  const errores: string[] = [];
  for (const def of atributosDeCategoria(datos, categoriaId)) {
    const valor = atributos[def.clave];
    if (valor === undefined || valor === null || valor === '') continue;
    if (def.tipo === 'numero' && (typeof valor !== 'number' || Number.isNaN(valor))) {
      errores.push(`${def.nombre} tiene que ser un número.`);
    }
    if (def.tipo === 'lista' && def.valores && !def.valores.includes(String(valor))) {
      errores.push(`${def.nombre}: "${valor}" no está entre los valores permitidos.`);
    }
    if (def.tipo === 'booleano' && typeof valor !== 'boolean') {
      errores.push(`${def.nombre} tiene que ser sí o no.`);
    }
  }
  return errores;
}

/** Nombres de los atributos obligatorios que el producto no tiene: lo que lo hace "incompleto". */
export function atributosFaltantes(datos: Datos, categoriaId: Id, atributos: Atributos): string[] {
  return atributosDeCategoria(datos, categoriaId)
    .filter((def) => def.obligatorio)
    .filter((def) => {
      const v = atributos[def.clave];
      return v === undefined || v === null || v === '';
    })
    .map((def) => def.nombre.toLowerCase());
}

export function marcaPorId(datos: Datos, id: Id | null | undefined): Marca | undefined {
  return id == null ? undefined : datos.marcas.find((m) => m.id === id);
}

/** Encuentra la marca por su nombre o alias, o dentro de un texto más largo. */
export function resolverMarca(datos: Datos, texto: string | null | undefined): Marca | undefined {
  if (!texto) return undefined;
  const t = normalizarTexto(texto);
  if (!t) return undefined;
  const formas = (m: Marca) => [m.nombre, ...m.alias].map(normalizarTexto).filter(Boolean);
  const exacta = datos.marcas.find((m) => formas(m).includes(t));
  if (exacta) return exacta;
  // Dentro del texto (por ejemplo, el nombre del producto), la forma más larga primero
  const candidatas = datos.marcas.flatMap((m) => formas(m).map((f) => ({ m, f }))).sort((a, b) => b.f.length - a.f.length);
  return candidatas.find(({ f }) => f.length >= 2 && new RegExp(`(^|\\s)${escapar(f)}(\\s|$)`).test(t))?.m;
}

function escapar(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Texto normalizado sobre el que se busca: nombre, marca, ruta y cómo lo escriben los locales. */
export function textoBusqueda(datos: Datos, producto: Producto): string {
  const marca = marcaPorId(datos, producto.marcaId);
  const partes = [
    producto.nombre,
    marca?.nombre,
    ...(marca?.alias ?? []),
    producto.modelo,
    rutaCategoria(datos, producto.categoriaId),
    ...producto.textosAlternativos,
  ];
  return normalizarTexto(partes.filter(Boolean).join(' '));
}

/**
 * Reemplaza los sinónimos por el término del catálogo: "taco fisher 8" -> "tarugo 8".
 * Se prueba con la forma más larga primero para que "taco fisher" gane a "taco".
 */
export function expandirSinonimos(consulta: string, sinonimos: Sinonimo[]): string {
  let t = ` ${normalizarTexto(consulta)} `;
  const ordenados = [...sinonimos].sort((a, b) => b.termino.length - a.termino.length);
  for (const s of ordenados) {
    const termino = normalizarTexto(s.termino);
    if (!termino) continue;
    const re = new RegExp(`\\s${escapar(termino)}(?=\\s)`, 'g');
    if (re.test(t)) t = t.replace(re, ` ${normalizarTexto(s.equivaleA)}`);
  }
  return t.trim().replace(/\s+/g, ' ');
}

export function formatoValorAtributo(atributo: Atributo | undefined, valor: unknown): string {
  if (valor === undefined || valor === null || valor === '') return '—';
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No';
  if (typeof valor === 'number') {
    const n = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(valor);
    return atributo?.unidad ? `${n} ${atributo.unidad}` : n;
  }
  return String(valor);
}
