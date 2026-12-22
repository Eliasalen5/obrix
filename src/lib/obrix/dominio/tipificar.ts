import { motor, tamanioEnBase, UNIDAD_MOTOR } from '../motor';
import type { Atributos, Categoria, ConfianzaTipo, Datos, Id, Tipo } from './tipos';

// Tipos de la Consola dentro del catálogo: qué tipo propone el normalizador del motor
// para un texto, y los datos del tipo que usa la carga y la revisión.

/** Arma la tabla de tipos a partir de la taxonomía del motor y de dónde cae cada uno en el árbol. */
export function construirTipos(categorias: Categoria[], categoriaDeTipo: Record<string, string>, fijos: Record<string, Atributos>): Tipo[] {
  const O = motor();
  const hojas = new Map(categorias.filter((c) => c.nivel === 3).map((c) => [c.nombre, c.id]));
  return Object.values(O.taxonomia.TIPOS).map((t) => {
    const nombreCategoria = categoriaDeTipo[t.id];
    const categoriaId = nombreCategoria ? (hojas.get(nombreCategoria) ?? null) : null;
    if (nombreCategoria && categoriaId === null) throw new Error(`Categoría inexistente para el tipo ${t.id}: ${nombreCategoria}`);
    return {
      id: t.id,
      nombre: t.nombre,
      rubro: O.taxonomia.RUBROS[t.rubro] ?? t.rubro,
      familia: t.familia,
      categoriaId,
      unidadBase: t.unidadBase,
      atributosFijos: { ...(fijos[t.id] ?? {}) },
      activo: true,
    };
  });
}

let firmaMarcas = '';
/** El motor reconoce las marcas del catálogo con su nombre del catálogo. */
export function sincronizarMarcas(datos: Datos): void {
  const firma = datos.marcas.map((m) => `${m.nombre}|${m.alias.join(',')}`).join(';');
  if (firma === firmaMarcas) return;
  motor().normalizar.usarMarcas(datos.marcas.map((m) => ({ nombre: m.nombre, alias: m.alias })));
  firmaMarcas = firma;
}

export interface PropuestaTipo {
  tipoId: string | null;
  confianza: ConfianzaTipo | null;
  /** Otros tipos posibles, del más probable al menos. */
  otros: string[];
  motivo: string;
}

/** Tipo de la Consola para un texto de producto, según el normalizador del motor. Solo tipos activos. */
export function proponerTipo(datos: Datos, texto: string): PropuestaTipo {
  sincronizarMarcas(datos);
  const activos = new Set(datos.tipos.filter((t) => t.activo).map((t) => t.id));
  const r = motor().normalizar.normalizarProducto(texto);
  const otros = (r.candidatos ?? []).map((c) => c.tipoId).filter((id) => activos.has(id));
  let tipoId = r.tipoId && activos.has(r.tipoId) ? r.tipoId : null;
  let confianza: ConfianzaTipo | null = tipoId ? r.confianza : null;
  if (!tipoId && r.sugerido && activos.has(r.sugerido)) {
    tipoId = r.sugerido;
    confianza = 'baja';
  }
  if (!tipoId && otros.length) {
    tipoId = otros[0];
    confianza = 'baja';
  }
  const nombre = tipoId ? tipoPorId(datos, tipoId)?.nombre : null;
  const motivo = !tipoId
    ? 'El normalizador no reconoce un tipo de la Consola en el nombre.'
    : confianza === 'alta'
      ? `El nombre corresponde al tipo "${nombre}".`
      : `Puede ser "${nombre}", pero el nombre no alcanza para estar seguro${r.advertencias?.length ? `: ${r.advertencias.join(' ')}` : '.'}`;
  return { tipoId, confianza, otros: otros.filter((x) => x !== tipoId).slice(0, 3), motivo };
}

export function tipoPorId(datos: Datos, id: string | null | undefined): Tipo | null {
  return id ? (datos.tipos.find((t) => t.id === id) ?? null) : null;
}

/** Tipo por defecto de una categoría: el único activo que cae ahí, si hay uno solo. */
export function tiposDeCategoria(datos: Datos, categoriaId: Id): Tipo[] {
  return datos.tipos.filter((t) => t.activo && t.categoriaId === categoriaId);
}

/** Completa con los atributos fijos del tipo lo que el producto no dice. */
export function completarConTipo(datos: Datos, tipoId: string | null, atributos: Atributos): Atributos {
  const t = tipoPorId(datos, tipoId);
  if (!t) return atributos;
  const r: Atributos = { ...atributos };
  for (const [k, v] of Object.entries(t.atributosFijos)) if (r[k] === undefined || r[k] === '') r[k] = v;
  return r;
}

/** Problema si la presentación no se puede pasar a la unidad del tipo, o null. */
export function problemaDeUnidad(datos: Datos, tipoId: string, cantidad: number, unidadCodigo: string, nombre?: string): string | null {
  if (tamanioEnBase(tipoId, cantidad, unidadCodigo, nombre) !== null) return null;
  const t = tipoPorId(datos, tipoId);
  const u = UNIDAD_MOTOR[unidadCodigo] ?? unidadCodigo;
  return `la unidad del producto (${u}) no se puede pasar a la del tipo (${t?.unidadBase ?? '?'})`;
}
