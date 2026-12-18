import { seVendePorPieza, tamanioEnBase, UNIDAD_MOTOR, type LocalConsola, type OfertaConsola } from '../motor';
import { localActivo, marcaPorId } from './catalogo';
import { problemaDeUnidad, tipoPorId } from './tipificar';
import { controlarOfertas, type Aviso, type OfertaControlada } from './controles';
import type { Datos, Id, Local, Oferta } from './tipos';

// Adaptador del catálogo a la Consola.
// La Consola (etapas 3 y 4) recibe locales con ofertas en su formato. Acá se decide qué le llega:
// solo ofertas de la última lista, con un producto aprobado que tenga un tipo activo, y con una
// presentación que se pueda pasar a la unidad del tipo. Todo lo demás queda afuera con su motivo.

export type MotivoExclusion =
  | 'local_inactivo'
  | 'sin_revisar'
  | 'producto_sin_aprobar'
  | 'sin_tipo'
  | 'tipo_inactivo'
  | 'unidad_incompatible'
  | 'fuera_de_lista';

export const TEXTO_MOTIVO: Record<MotivoExclusion, string> = {
  local_inactivo: 'El local está pendiente de aprobación o suspendido.',
  sin_revisar: 'Todavía no tiene producto del catálogo: espera en la cola de revisión.',
  producto_sin_aprobar: 'El producto es provisorio: falta aprobarlo en la revisión.',
  sin_tipo: 'El producto no tiene tipo de la Consola.',
  tipo_inactivo: 'El tipo de la Consola está desactivado.',
  unidad_incompatible: 'La presentación no se puede pasar a la unidad del tipo.',
  fuera_de_lista: 'No vino en la última lista del local.',
};

export interface OfertaExcluida {
  localId: Id;
  local: string;
  ofertaId: Id;
  nombre: string;
  motivo: MotivoExclusion;
  detalle: string;
}

/** Oferta que le llega a la Consola con algún aviso para revisar. */
export interface OfertaConAviso {
  localId: Id;
  local: string;
  ofertaId: Id;
  productoId: Id;
  nombre: string;
  producto: string;
  avisos: Aviso[];
}

export interface ResumenLocalConsola {
  localId: Id;
  nombre: string;
  /** Zona del local ("" si no cargó ninguna: no le llega a ningún cliente). */
  zona: string;
  ofertas: number;
  incluidas: number;
  sinStockConfirmado: number;
  conAviso: number;
  excluidas: number;
}

export interface CatalogoConsola {
  locales: LocalConsola[];
  excluidas: OfertaExcluida[];
  /** Ofertas que llegan igual pero con un aviso: datos faltantes, precio o tamaño raros, nombre que no coincide. */
  conAviso: OfertaConAviso[];
  resumen: ResumenLocalConsola[];
}

export const idLocalConsola = (id: Id) => `local-${id}`;
export const idOfertaConsola = (id: Id) => `oferta-${id}`;

export function catalogoParaConsola(datos: Datos): CatalogoConsola {
  const excluidas: OfertaExcluida[] = [];
  const resumen: ResumenLocalConsola[] = [];
  const productos = new Map(datos.productos.map((p) => [p.id, p]));
  const controladas: OfertaControlada[] = [];
  const enConsola = new Map<number, OfertaConsola>();

  const locales: LocalConsola[] = datos.locales.flatMap((local) => {
    const activo = localActivo(local);
    const ofertas: OfertaConsola[] = [];
    const delLocal = datos.ofertas.filter((o) => o.localId === local.id);
    const excluir = (o: Oferta, motivo: MotivoExclusion, detalle = TEXTO_MOTIVO[motivo]) =>
      excluidas.push({ localId: local.id, local: local.nombre, ofertaId: o.id, nombre: o.nombreOriginal, motivo, detalle });

    for (const o of delLocal) {
      if (!activo) {
        excluir(o, 'local_inactivo');
        continue;
      }
      if (!o.enUltimaLista) {
        excluir(o, 'fuera_de_lista');
        continue;
      }
      const p = o.productoId ? productos.get(o.productoId) : undefined;
      if (!p) {
        excluir(o, 'sin_revisar');
        continue;
      }
      if (p.estado !== 'aprobado') {
        excluir(o, 'producto_sin_aprobar');
        continue;
      }
      if (!p.tipoId) {
        excluir(o, 'sin_tipo');
        continue;
      }
      const tipo = tipoPorId(datos, p.tipoId);
      if (!tipo || !tipo.activo) {
        excluir(o, 'tipo_inactivo');
        continue;
      }
      const unidad = problemaDeUnidad(datos, tipo.id, o.cantidad, o.unidadCodigo, p.nombre);
      if (unidad) {
        excluir(o, 'unidad_incompatible', `La presentación no sirve para la Consola: ${unidad}.`);
        continue;
      }
      controladas.push({ oferta: o, producto: p, tipo });
      const enviada: OfertaConsola = {
        id: idOfertaConsola(o.id),
        tipoId: tipo.id,
        nombre: p.nombre,
        marca: marcaPorId(datos, p.marcaId)?.nombre ?? '',
        // Lo que se vende por pieza (barra, placa, rollo) le llega a la Consola en la unidad del tipo
        ...(seVendePorPieza(tipo.id, o.unidadCodigo)
          ? { cantidad: tamanioEnBase(tipo.id, o.cantidad, o.unidadCodigo, p.nombre)!, unidad: tipo.unidadBase }
          : { cantidad: o.cantidad, unidad: UNIDAD_MOTOR[o.unidadCodigo] }),
        precio: o.precio,
        stock: o.stock,
        atributos: p.atributos,
      };
      enConsola.set(o.id, enviada);
      ofertas.push(enviada);
    }
    resumen.push({
      localId: local.id,
      nombre: local.nombre,
      zona: local.zona,
      ofertas: delLocal.length,
      incluidas: ofertas.length,
      sinStockConfirmado: ofertas.filter((x) => x.stock === null).length,
      conAviso: 0,
      excluidas: delLocal.length - ofertas.length,
    });
    if (!activo) return [];
    return {
      id: idLocalConsola(local.id),
      nombre: local.nombre,
      direccion: local.direccion,
      zona: local.zona,
      ofertas,
    };
  });

  // Los controles miran todas las ofertas juntas (los precios se comparan entre locales).
  // No frenan nada: la oferta llega igual a la Consola, con sus avisos.
  const avisos = controlarOfertas(datos, controladas);
  const conAviso: OfertaConAviso[] = [];
  for (const { oferta: o, producto: p } of controladas) {
    const lista = avisos.get(o.id);
    if (!lista) continue;
    enConsola.get(o.id)!.avisos = lista.map((a) => a.texto);
    const local = datos.locales.find((l) => l.id === o.localId)!;
    conAviso.push({ localId: local.id, local: local.nombre, ofertaId: o.id, productoId: p.id, nombre: o.nombreOriginal, producto: p.nombre, avisos: lista });
    const r = resumen.find((x) => x.localId === local.id);
    if (r) r.conAviso++;
  }

  return { locales, excluidas, conAviso, resumen };
}
