// Reglas de datos de Obrix (portadas de src/datos/api.ts del prototipo, sin cambios de lógica).
// Trabajan sobre los datos del pedido actual (contexto.ts): se llaman dentro de leerObrix()
// o escribirObrix() (persistencia.ts), que cargan y guardan en la base.
// Se sacó restablecerDatosDePrueba: en la base real no hay botón de reinicio.

import {
  alternativas as calcularAlternativas,
  buscar as calcularBusqueda,
  ofertasDeProducto,
  type FiltrosBusqueda,
} from '../dominio/busqueda';
import {
  atributosDeCategoria,
  categoriaPorId,
  descendientes,
  marcaPorId,
  resolverMarca,
  rutaCategoria,
  validarAtributos,
  atributosFaltantes,
  datosVisibles,
} from '../dominio/catalogo';
import { clasificadorPorReglas, mejoresCandidatos, proponerParaOferta } from '../dominio/emparejamiento';
import { extraerCantidad } from '../dominio/extraerCantidad';
import { gtinValido } from '../dominio/gtin';
import type { FilaValidada } from '../dominio/importacion';
import { normalizarTexto } from '../dominio/normalizar';
import { completarConTipo, problemaDeUnidad, proponerTipo, tipoPorId, type PropuestaTipo } from '../dominio/tipificar';
import { catalogoParaConsola, type CatalogoConsola } from '../dominio/consola';
import { razonesDeRevision, type Razon } from '../dominio/razones';
import { precioPorUnidadBase } from '../dominio/unidades';
import type {
  Atributo,
  Atributos,
  Categoria,
  Datos,
  Id,
  Importacion,
  Local,
  MapeoColumnas,
  Marca,
  Oferta,
  Producto,
  Sinonimo,
  Sugerencia,
  Tipo,
} from '../dominio/tipos';
import { mutar, obtenerDatos, revisorActual, siguienteId } from './contexto';


const ahora = () => new Date().toISOString();
const listo = <T>(valor: T): Promise<T> => Promise.resolve(valor);

/** Escritura: si algo no valida, la promesa se rechaza y no se guarda nada. */
function escribir<T>(fn: (d: Datos) => T): Promise<T> {
  try {
    return Promise.resolve(mutar(fn));
  } catch (e) {
    return Promise.reject(e);
  }
}

export class ErrorDeDatos extends Error {}

// ---------------------------------------------------------------------------
// Lecturas generales
// ---------------------------------------------------------------------------

export function obtenerLocales(): Promise<Local[]> {
  return listo(obtenerDatos().locales);
}

export function obtenerCategorias(): Promise<Categoria[]> {
  return listo(obtenerDatos().categorias);
}

export function obtenerAtributosDeCategoria(categoriaId: Id): Promise<Atributo[]> {
  return listo(atributosDeCategoria(obtenerDatos(), categoriaId));
}

export function obtenerAtributosPropios(categoriaId: Id): Promise<Atributo[]> {
  return listo(
    obtenerDatos()
      .atributos.filter((a) => a.categoriaId === categoriaId)
      .sort((a, b) => a.orden - b.orden),
  );
}

export function obtenerMarcas(): Promise<Marca[]> {
  return listo([...obtenerDatos().marcas].sort((a, b) => a.nombre.localeCompare(b.nombre)));
}

export function obtenerSinonimos(): Promise<Sinonimo[]> {
  return listo([...obtenerDatos().sinonimos].sort((a, b) => a.termino.localeCompare(b.termino)));
}

export function obtenerRuta(categoriaId: Id): string {
  return rutaCategoria(obtenerDatos(), categoriaId);
}

// ---------------------------------------------------------------------------
// Área Local
// ---------------------------------------------------------------------------

export interface OfertaDetallada {
  oferta: Oferta;
  producto: Producto | null;
  marca: string | null;
  categoria: string | null;
  sugerenciaPendiente: Sugerencia | null;
}

export function ofertasDelLocal(localId: Id): Promise<OfertaDetallada[]> {
  const d = obtenerDatos();
  return listo(
    d.ofertas
      .filter((o) => o.localId === localId)
      .sort((a, b) => a.codigoLocal.localeCompare(b.codigoLocal))
      .map((oferta) => {
        const producto = d.productos.find((p) => p.id === oferta.productoId) ?? null;
        return {
          oferta,
          producto,
          marca: producto ? (marcaPorId(d, producto.marcaId)?.nombre ?? null) : oferta.marcaTexto,
          categoria: producto ? (categoriaPorId(d, producto.categoriaId)?.nombre ?? null) : null,
          sugerenciaPendiente: d.sugerencias.find((s) => s.ofertaId === oferta.id && s.estado === 'pendiente') ?? null,
        };
      }),
  );
}

export interface ProductoParecido {
  producto: Producto;
  marca: string | null;
  ruta: string;
  motivo: string;
  yaLoVende: boolean;
}

/** Hasta 5 productos del catálogo parecidos a lo que escribe el local (por GTIN, texto y marca). */
export function buscarParecidos(localId: Id, texto: string): Promise<ProductoParecido[]> {
  const d = obtenerDatos();
  const t = texto.trim();
  if (!t) return listo([]);
  const vendidos = new Set(d.ofertas.filter((o) => o.localId === localId).map((o) => o.productoId));
  const armar = (producto: Producto, motivo: string): ProductoParecido => ({
    producto,
    marca: marcaPorId(d, producto.marcaId)?.nombre ?? null,
    ruta: rutaCategoria(d, producto.categoriaId),
    motivo,
    yaLoVende: vendidos.has(producto.id),
  });
  const soloDigitos = t.replace(/\s/g, '');
  if (/^\d{8,14}$/.test(soloDigitos)) {
    const p = d.productos.find((x) => x.gtin === soloDigitos);
    return listo(p ? [armar(p, 'Mismo código de barras')] : []);
  }
  // Con todos los locales, también los suspendidos: acá se busca el producto en el catálogo, no dónde comprarlo
  const porBusqueda = calcularBusqueda(d, { texto: t })
    .resultados.slice(0, 5)
    .map((r) => armar(r.producto, r.coincidePorSinonimo ? 'Coincide por sinónimo' : 'Coincide por nombre'));
  if (porBusqueda.length >= 5) return listo(porBusqueda);
  // Completa con similitud de texto, como hace el emparejamiento
  const leida = extraerCantidad(t);
  const ficticia: Oferta = {
    id: -1,
    localId,
    productoId: null,
    codigoLocal: '',
    nombreOriginal: t,
    marcaTexto: null,
    gtin: null,
    presentacion: null,
    descripcion: null,
    categoriaTexto: null,
    precio: 1,
    precioAnterior: null,
    cantidad: leida?.cantidad ?? 1,
    unidadCodigo: leida?.unidadCodigo ?? 'C62',
    precioUnidadBase: 1,
    stock: null,
    estadoEmparejamiento: 'pendiente',
    enUltimaLista: true,
    importacionId: null,
    actualizadoAt: '',
    createdAt: '',
  };
  const ya = new Set(porBusqueda.map((r) => r.producto.id));
  const extra = mejoresCandidatos(d, ficticia, 5)
    .filter((c) => !ya.has(c.productoId) && c.similitud >= 0.25)
    .map((c) => armar(d.productos.find((p) => p.id === c.productoId)!, 'Nombre parecido'));
  return listo([...porBusqueda, ...extra].slice(0, 5));
}

/** Lo que el sistema propone para un nombre nuevo: categoría, marca, atributos y contenido. */
export function sugerirClasificacion(
  localId: Id,
  texto: string,
): Promise<{
  categoriaId: Id | null;
  marcaId: Id | null;
  atributos: Atributos;
  cantidad: number | null;
  unidadCodigo: string | null;
  nombre: string;
  tipoId: string | null;
  tipoConfianza: PropuestaTipo['confianza'];
}> {
  const d = obtenerDatos();
  const leida = extraerCantidad(texto);
  const ficticia: Oferta = {
    id: -1, localId, productoId: null, codigoLocal: '', nombreOriginal: texto, marcaTexto: null, gtin: null,
    presentacion: null, descripcion: null, categoriaTexto: null, precio: 1, precioAnterior: null,
    cantidad: leida?.cantidad ?? 1, unidadCodigo: leida?.unidadCodigo ?? 'C62', precioUnidadBase: 1, stock: null,
    estadoEmparejamiento: 'pendiente', enUltimaLista: true, importacionId: null, actualizadoAt: '', createdAt: '',
  };
  const p = clasificadorPorReglas.proponer(ficticia, d, mejoresCandidatos(d, ficticia)).propuesta;
  const tipo = proponerTipo(d, texto);
  const t = tipoPorId(d, tipo.tipoId);
  const categoriaId = t?.categoriaId && (tipo.confianza === 'alta' || !p.categoriaId) ? t.categoriaId : p.categoriaId;
  return listo({
    categoriaId,
    marcaId: p.marcaId,
    atributos: completarConTipo(d, tipo.tipoId, p.atributos),
    tipoId: tipo.tipoId,
    tipoConfianza: tipo.confianza,
    cantidad: leida?.cantidad ?? null,
    unidadCodigo: leida?.unidadCodigo ?? null,
    nombre: p.nombre ?? texto,
  });
}

export interface DatosOferta {
  codigoLocal: string;
  nombreOriginal: string;
  precio: number;
  presentacion: string | null;
  cantidad: number;
  unidadCodigo: string;
  /** true: hay; false: no hay; null o sin dato: sin confirmar. */
  stock?: boolean | null;
}

export interface DatosProductoNuevo {
  nombre: string;
  marcaId: Id | null;
  marcaNueva: string | null;
  categoriaId: Id;
  modelo: string | null;
  gtin: string | null;
  atributos: Atributos;
  contenido: number;
  unidadCodigo: string;
  /** Tipo de la Consola. Sin tipo, el producto no le llega a la Consola. */
  tipoId?: string | null;
}

function validarOferta(d: Datos, localId: Id, o: DatosOferta, ignorarId?: Id) {
  if (!o.codigoLocal.trim()) throw new ErrorDeDatos('Falta el código del local.');
  if (!(o.precio > 0)) throw new ErrorDeDatos('El precio tiene que ser mayor a cero.');
  if (!(o.cantidad > 0)) throw new ErrorDeDatos('La cantidad tiene que ser mayor a cero.');
  if (!d.unidades.some((u) => u.codigo === o.unidadCodigo)) throw new ErrorDeDatos('Unidad desconocida.');
  const repetida = d.ofertas.find(
    (x) => x.localId === localId && x.id !== ignorarId && x.codigoLocal.trim().toLowerCase() === o.codigoLocal.trim().toLowerCase(),
  );
  if (repetida) throw new ErrorDeDatos(`El código ${o.codigoLocal} ya lo usa "${repetida.nombreOriginal}".`);
}

function nuevaOferta(d: Datos, localId: Id, o: DatosOferta, extra: Partial<Oferta>): Oferta {
  const oferta: Oferta = {
    id: siguienteId(d, 'ofertas'),
    localId,
    productoId: null,
    codigoLocal: o.codigoLocal.trim(),
    nombreOriginal: o.nombreOriginal.trim(),
    marcaTexto: null,
    gtin: null,
    presentacion: o.presentacion,
    descripcion: null,
    categoriaTexto: null,
    precio: o.precio,
    precioAnterior: null,
    cantidad: o.cantidad,
    unidadCodigo: o.unidadCodigo,
    precioUnidadBase: precioPorUnidadBase(o.precio, o.cantidad, o.unidadCodigo),
    stock: o.stock ?? null,
    estadoEmparejamiento: 'pendiente',
    enUltimaLista: true,
    importacionId: null,
    actualizadoAt: ahora(),
    createdAt: ahora(),
    ...extra,
  };
  d.ofertas.push(oferta);
  return oferta;
}

/** El local eligió un producto que ya existe: solo carga su precio. */
export function crearOferta(localId: Id, productoId: Id, o: DatosOferta): Promise<Oferta> {
  return escribir((d) => {
    validarOferta(d, localId, o);
    const producto = d.productos.find((p) => p.id === productoId);
    if (!producto) throw new ErrorDeDatos('El producto ya no existe.');
    if (d.ofertas.some((x) => x.localId === localId && x.productoId === productoId)) {
      throw new ErrorDeDatos('Este local ya vende ese producto. Cambiá el precio desde Mis productos.');
    }
    return nuevaOferta(d, localId, o, {
      productoId,
      marcaTexto: marcaPorId(d, producto.marcaId)?.nombre ?? null,
      gtin: producto.gtin,
      estadoEmparejamiento: 'revisado',
    });
  });
}

function asegurarMarca(d: Datos, marcaId: Id | null, marcaNueva: string | null): Id | null {
  if (marcaId) return marcaId;
  const nombre = marcaNueva?.trim();
  if (!nombre) return null;
  const existente = resolverMarca(d, nombre);
  if (existente && normalizarTexto(existente.nombre) === normalizarTexto(nombre)) return existente.id;
  const marca: Marca = { id: siguienteId(d, 'marcas'), nombre, alias: [] };
  d.marcas.push(marca);
  return marca.id;
}

function validarProducto(d: Datos, p: DatosProductoNuevo, ignorarId?: Id) {
  if (!p.nombre.trim()) throw new ErrorDeDatos('Falta el nombre del producto.');
  const cat = categoriaPorId(d, p.categoriaId);
  if (!cat || cat.nivel !== 3) throw new ErrorDeDatos('Elegí una categoría del último nivel.');
  if (p.gtin) {
    if (!gtinValido(p.gtin)) throw new ErrorDeDatos('El código de barras no es válido.');
    const otro = d.productos.find((x) => x.gtin === p.gtin && x.id !== ignorarId);
    if (otro) throw new ErrorDeDatos(`Ese código de barras ya es de "${otro.nombre}".`);
  }
  if (!(p.contenido > 0)) throw new ErrorDeDatos('El contenido tiene que ser mayor a cero.');
  const errores = validarAtributos(d, p.categoriaId, p.atributos);
  if (errores.length) throw new ErrorDeDatos(errores.join(' '));
  if (p.tipoId) {
    const t = tipoPorId(d, p.tipoId);
    if (!t) throw new ErrorDeDatos('El tipo de la Consola elegido no existe.');
    const unidad = problemaDeUnidad(d, p.tipoId, p.contenido, p.unidadCodigo, p.nombre);
    if (unidad) throw new ErrorDeDatos(`No se puede usar el tipo "${t.nombre}": ${unidad}.`);
  }
}

function limpiarAtributos(a: Atributos): Atributos {
  return Object.fromEntries(Object.entries(a).filter(([, v]) => v !== undefined && v !== null && v !== ''));
}

/** El producto no estaba: se crea provisorio, se publica la oferta y va a revisión. */
export function crearProductoYOferta(localId: Id, p: DatosProductoNuevo, o: DatosOferta): Promise<{ producto: Producto; oferta: Oferta }> {
  return escribir((d) => {
    const atributos = limpiarAtributos(p.atributos);
    validarProducto(d, { ...p, atributos });
    validarOferta(d, localId, o);
    const producto: Producto = {
      id: siguienteId(d, 'productos'),
      nombre: p.nombre.trim(),
      marcaId: asegurarMarca(d, p.marcaId, p.marcaNueva),
      categoriaId: p.categoriaId,
      modelo: p.modelo?.trim() || null,
      gtin: p.gtin || null,
      tipoId: p.tipoId ?? null,
      atributos,
      contenido: p.contenido,
      unidadCodigo: p.unidadCodigo,
      estado: 'provisorio',
      textosAlternativos: [],
      creadoPorLocalId: localId,
      createdAt: ahora(),
      revisadoAt: null,
    };
    d.productos.push(producto);
    const oferta = nuevaOferta(d, localId, o, {
      productoId: producto.id,
      marcaTexto: marcaPorId(d, producto.marcaId)?.nombre ?? null,
      gtin: producto.gtin,
      estadoEmparejamiento: 'propuesto',
    });
    // Candidatos parecidos, por si en la revisión resulta que ya existía
    const candidatos = mejoresCandidatos({ ...d, productos: d.productos.filter((x) => x.id !== producto.id) }, oferta);
    d.sugerencias.push({
      id: siguienteId(d, 'sugerencias'),
      ofertaId: oferta.id,
      tipo: 'producto_nuevo',
      origen: 'reglas',
      propuesta: {
        productoId: producto.id,
        candidatos,
        categoriaId: producto.categoriaId,
        marcaId: producto.marcaId,
        atributos: producto.atributos,
        nombre: producto.nombre,
        tipoId: producto.tipoId,
        tipoConfianza: producto.tipoId ? 'alta' : null,
        cantidad: producto.contenido,
        unidadCodigo: producto.unidadCodigo,
      },
      confianza: 0.5,
      motivo:
        candidatos[0]?.similitud >= 0.5
          ? 'Producto nuevo cargado a mano por el local, pero hay uno parecido en el catálogo: revisá si es el mismo.'
          : 'Producto nuevo cargado a mano por el local: hay que confirmar sus datos antes de compararlo.',
      estado: 'pendiente',
      revisadoPor: null,
      revisadoAt: null,
      createdAt: ahora(),
    });
    return { producto, oferta };
  });
}

export function actualizarOferta(ofertaId: Id, cambios: Partial<DatosOferta> & { productoId?: Id | null }, opciones: { soloAprobados?: boolean } = {}): Promise<Oferta> {
  return escribir((d) => {
    const oferta = d.ofertas.find((o) => o.id === ofertaId);
    if (!oferta) throw new ErrorDeDatos('La oferta ya no existe.');
    if (cambios.productoId !== undefined && cambios.productoId !== oferta.productoId) {
      // Corrección manual del admin: la oferta pasa a otro producto del catálogo (o queda sin producto).
      const nuevoProducto = cambios.productoId === null ? null : d.productos.find((p) => p.id === cambios.productoId);
      if (cambios.productoId !== null && !nuevoProducto) throw new ErrorDeDatos('El producto del catálogo ya no existe.');
      // Un comercio solo puede apuntar a productos ya revisados del catálogo.
      if (opciones.soloAprobados && nuevoProducto && nuevoProducto.estado !== 'aprobado') throw new ErrorDeDatos('Ese producto todavía no fue aprobado en el catálogo.');
      oferta.productoId = cambios.productoId;
      oferta.estadoEmparejamiento = cambios.productoId === null ? 'pendiente' : 'revisado';
      // Una propuesta que esperaba decisión sobre esta oferta ya no tiene sentido.
      for (const s of d.sugerencias) {
        if (s.ofertaId === oferta.id && s.estado === 'pendiente') {
          s.estado = 'rechazada';
          s.revisadoPor = revisorActual();
          s.revisadoAt = ahora();
        }
      }
    }
    const nueva = {
      codigoLocal: cambios.codigoLocal ?? oferta.codigoLocal,
      nombreOriginal: cambios.nombreOriginal ?? oferta.nombreOriginal,
      precio: cambios.precio ?? oferta.precio,
      presentacion: cambios.presentacion !== undefined ? cambios.presentacion : oferta.presentacion,
      cantidad: cambios.cantidad ?? oferta.cantidad,
      unidadCodigo: cambios.unidadCodigo ?? oferta.unidadCodigo,
      stock: cambios.stock !== undefined ? cambios.stock : oferta.stock,
    };
    validarOferta(d, oferta.localId, nueva, oferta.id);
    if (nueva.precio !== oferta.precio) oferta.precioAnterior = oferta.precio;
    Object.assign(oferta, nueva, {
      precioUnidadBase: precioPorUnidadBase(nueva.precio, nueva.cantidad, nueva.unidadCodigo),
      actualizadoAt: ahora(),
    });
    return oferta;
  });
}

export function eliminarOferta(ofertaId: Id): Promise<void> {
  return escribir((d) => {
    d.ofertas = d.ofertas.filter((o) => o.id !== ofertaId);
    d.sugerencias = d.sugerencias.filter((s) => s.ofertaId !== ofertaId);
  });
}

// ---------------------------------------------------------------------------
// Importación por Excel
// ---------------------------------------------------------------------------

export function guardarMapeo(localId: Id, mapeo: MapeoColumnas): Promise<void> {
  return escribir((d) => {
    const local = d.locales.find((l) => l.id === localId);
    if (local) local.mapeoExcel = mapeo;
  });
}

/**
 * Importa las filas válidas y con advertencias. Actualiza por código del local,
 * agrega las nuevas, marca las que no vinieron y manda lo nuevo a la cola de revisión.
 */
export function confirmarImportacion(
  localId: Id,
  archivoNombre: string,
  mapeo: MapeoColumnas,
  filas: FilaValidada[],
): Promise<Importacion> {
  return escribir((d) => {
    const local = d.locales.find((l) => l.id === localId);
    if (!local) throw new ErrorDeDatos('El local no existe.');
    local.mapeoExcel = mapeo;
    const importacion: Importacion = {
      id: siguienteId(d, 'importaciones'),
      localId,
      archivoNombre,
      createdAt: ahora(),
      filasTotales: filas.length,
      filasValidas: filas.filter((f) => f.estado === 'valida').length,
      filasAdvertencia: filas.filter((f) => f.estado === 'advertencia').length,
      filasError: filas.filter((f) => f.estado === 'error').length,
      ofertasNuevas: 0,
      ofertasActualizadas: 0,
      ofertasNoIncluidas: 0,
      mapeo,
    };
    d.importaciones.push(importacion);

    const porCodigo = new Map(d.ofertas.filter((o) => o.localId === localId).map((o) => [o.codigoLocal.trim().toLowerCase(), o]));
    const incluidas = new Set<Id>();
    const aProponer: Oferta[] = [];

    for (const fila of filas) {
      let ofertaId: Id | null = null;
      if (fila.valores) {
        const v = fila.valores;
        const existente = porCodigo.get(v.codigoLocal.toLowerCase());
        const campos = {
          nombreOriginal: v.nombre,
          marcaTexto: v.marca,
          gtin: v.gtin,
          presentacion: v.presentacion,
          descripcion: v.descripcion,
          categoriaTexto: v.categoria,
          precio: v.precio,
          cantidad: v.cantidad,
          unidadCodigo: v.unidadCodigo,
          precioUnidadBase: precioPorUnidadBase(v.precio, v.cantidad, v.unidadCodigo),
          stock: v.stock,
          enUltimaLista: true,
          importacionId: importacion.id,
          actualizadoAt: ahora(),
        };
        if (existente) {
          const cambioNombre = normalizarTexto(existente.nombreOriginal) !== normalizarTexto(v.nombre);
          if (existente.precio !== v.precio) existente.precioAnterior = existente.precio;
          Object.assign(existente, campos);
          importacion.ofertasActualizadas++;
          // Paso 1: mismo local y mismo código ya revisado -> se mantiene el producto
          if (!existente.productoId && (cambioNombre || existente.estadoEmparejamiento === 'pendiente')) aProponer.push(existente);
          ofertaId = existente.id;
          incluidas.add(existente.id);
        } else {
          const oferta = nuevaOferta(
            d,
            localId,
            {
              codigoLocal: v.codigoLocal,
              nombreOriginal: v.nombre,
              precio: v.precio,
              presentacion: v.presentacion,
              cantidad: v.cantidad,
              unidadCodigo: v.unidadCodigo,
            },
            campos,
          );
          porCodigo.set(v.codigoLocal.toLowerCase(), oferta);
          importacion.ofertasNuevas++;
          aProponer.push(oferta);
          ofertaId = oferta.id;
          incluidas.add(oferta.id);
        }
      }
      d.filasImportacion.push({
        id: siguienteId(d, 'filasImportacion'),
        importacionId: importacion.id,
        numeroFila: fila.numeroFila,
        datos: fila.datos,
        errores: fila.errores,
        advertencias: fila.advertencias,
        ofertaId,
      });
    }

    for (const o of d.ofertas) {
      if (o.localId === localId && !incluidas.has(o.id) && o.enUltimaLista) {
        o.enUltimaLista = false;
        importacion.ofertasNoIncluidas++;
      }
    }

    // Propuestas: una vez por texto distinto
    const yaPropuesto = new Map<string, ReturnType<typeof proponerParaOferta>>();
    for (const oferta of aProponer) {
      d.sugerencias.filter((s) => s.ofertaId === oferta.id && s.estado === 'pendiente').forEach((s) => (s.estado = 'reemplazada'));
      const clave = normalizarTexto(
        `${oferta.nombreOriginal} ${oferta.marcaTexto ?? ''} ${oferta.gtin ?? ''} ${oferta.cantidad} ${oferta.unidadCodigo}`,
      );
      const calc = yaPropuesto.get(clave) ?? proponerParaOferta(d, oferta);
      yaPropuesto.set(clave, calc);
      oferta.estadoEmparejamiento = 'propuesto';
      d.sugerencias.push({
        id: siguienteId(d, 'sugerencias'),
        ofertaId: oferta.id,
        ...calc,
        estado: 'pendiente',
        revisadoPor: null,
        revisadoAt: null,
        createdAt: ahora(),
      });
    }
    return importacion;
  });
}

export function obtenerImportaciones(localId: Id): Promise<Importacion[]> {
  return listo(
    obtenerDatos()
      .importaciones.filter((i) => i.localId === localId)
      .sort((a, b) => b.id - a.id),
  );
}

export function obtenerFilasImportacion(importacionId: Id) {
  return listo(
    obtenerDatos()
      .filasImportacion.filter((f) => f.importacionId === importacionId)
      .sort((a, b) => a.numeroFila - b.numeroFila),
  );
}

// ---------------------------------------------------------------------------
// Revisión
// ---------------------------------------------------------------------------

export interface SugerenciaDetallada {
  sugerencia: Sugerencia;
  oferta: Oferta;
  local: string;
  productoPropuesto: Producto | null;
  marcaPropuesta: string | null;
  rutaPropuesta: string | null;
  candidatos: Array<{ producto: Producto; marca: string | null; similitud: number }>;
  /** Por qué está en revisión, en palabras claras. */
  razones: Razon[];
}

export function obtenerSugerencias(estado: 'pendiente' | 'revisadas'): Promise<SugerenciaDetallada[]> {
  const d = obtenerDatos();
  const lista = d.sugerencias
    .filter((s) => (estado === 'pendiente' ? s.estado === 'pendiente' : s.estado !== 'pendiente' && s.estado !== 'reemplazada'))
    .sort((a, b) => (estado === 'pendiente' ? b.confianza - a.confianza : (b.revisadoAt ?? '').localeCompare(a.revisadoAt ?? '')));
  return listo(
    lista
      .map((sugerencia) => {
        const oferta = d.ofertas.find((o) => o.id === sugerencia.ofertaId);
        if (!oferta) return null;
        const pid = sugerencia.propuesta.productoId;
        const productoPropuesto = pid ? (d.productos.find((p) => p.id === pid) ?? null) : null;
        const catId = productoPropuesto?.categoriaId ?? sugerencia.propuesta.categoriaId;
        return {
          sugerencia,
          oferta,
          local: d.locales.find((l) => l.id === oferta.localId)?.nombre ?? '',
          productoPropuesto,
          marcaPropuesta: marcaPorId(d, productoPropuesto?.marcaId ?? sugerencia.propuesta.marcaId)?.nombre ?? null,
          rutaPropuesta: catId ? rutaCategoria(d, catId) : null,
          candidatos: sugerencia.propuesta.candidatos
            .map((c) => {
              const producto = d.productos.find((p) => p.id === c.productoId);
              return producto ? { producto, marca: marcaPorId(d, producto.marcaId)?.nombre ?? null, similitud: c.similitud } : null;
            })
            .filter((c): c is NonNullable<typeof c> => c !== null),
          razones: razonesDeRevision(d, sugerencia, oferta),
        };
      })
      .filter((x): x is SugerenciaDetallada => x !== null),
  );
}

export type Decision =
  | { tipo: 'emparejar'; productoId: Id; tipoId?: string | null }
  | { tipo: 'nuevo'; producto: DatosProductoNuevo };

function aprender(d: Datos, oferta: Oferta, producto: Producto) {
  // El texto del local pasa a ser otra forma de nombrar el producto
  const n = normalizarTexto(oferta.nombreOriginal);
  const conocidos = [producto.nombre, ...producto.textosAlternativos].map(normalizarTexto);
  if (!conocidos.includes(n)) producto.textosAlternativos.push(oferta.nombreOriginal);
  // Una forma nueva de escribir la marca pasa a ser alias
  if (oferta.marcaTexto && producto.marcaId) {
    const marca = d.marcas.find((m) => m.id === producto.marcaId)!;
    const formas = [marca.nombre, ...marca.alias].map(normalizarTexto);
    if (!formas.includes(normalizarTexto(oferta.marcaTexto)) && !resolverMarca(d, oferta.marcaTexto)) marca.alias.push(oferta.marcaTexto);
  }
}

function aplicarDecision(d: Datos, sugerencia: Sugerencia, decision: Decision): void {
  const oferta = d.ofertas.find((o) => o.id === sugerencia.ofertaId);
  if (!oferta) throw new ErrorDeDatos('La oferta ya no existe.');
  const provisorio =
    sugerencia.tipo === 'producto_nuevo' && sugerencia.propuesta.productoId
      ? (d.productos.find((p) => p.id === sugerencia.propuesta.productoId && p.estado === 'provisorio') ?? null)
      : null;

  if (decision.tipo === 'emparejar') {
    const producto = d.productos.find((p) => p.id === decision.productoId);
    if (!producto) throw new ErrorDeDatos('El producto elegido ya no existe.');
    if (provisorio && provisorio.id !== producto.id) {
      // Era un duplicado: sus ofertas pasan al producto existente y el provisorio se borra
      d.ofertas.filter((o) => o.productoId === provisorio.id).forEach((o) => (o.productoId = producto.id));
      d.productos = d.productos.filter((p) => p.id !== provisorio.id);
    }
    oferta.productoId = producto.id;
    // Si el producto todavía no tiene tipo de la Consola, se le pone el que se eligió en la revisión
    if (decision.tipoId !== undefined && !producto.tipoId && decision.tipoId) {
      const unidad = problemaDeUnidad(d, decision.tipoId, producto.contenido, producto.unidadCodigo, producto.nombre);
      if (unidad) throw new ErrorDeDatos(`No se puede usar ese tipo de la Consola: ${unidad}.`);
      producto.tipoId = decision.tipoId;
      producto.atributos = completarConTipo(d, decision.tipoId, producto.atributos);
    }
    if (provisorio && provisorio.id === producto.id) {
      producto.estado = 'aprobado';
      producto.revisadoAt = ahora();
    }
    aprender(d, oferta, producto);
    sugerencia.estado =
      sugerencia.tipo === 'emparejamiento' && sugerencia.propuesta.productoId === producto.id
        ? 'aceptada'
        : provisorio?.id === producto.id
          ? 'aceptada'
          : 'editada';
  } else {
    const p = decision.producto;
    const atributos = limpiarAtributos(p.atributos);
    validarProducto(d, { ...p, atributos }, provisorio?.id);
    const datosProducto = {
      nombre: p.nombre.trim(),
      marcaId: asegurarMarca(d, p.marcaId, p.marcaNueva),
      categoriaId: p.categoriaId,
      modelo: p.modelo?.trim() || null,
      gtin: p.gtin || null,
      tipoId: p.tipoId ?? null,
      atributos,
      contenido: p.contenido,
      unidadCodigo: p.unidadCodigo,
      estado: 'aprobado' as const,
      revisadoAt: ahora(),
    };
    let producto: Producto;
    if (provisorio) {
      producto = Object.assign(provisorio, datosProducto);
    } else {
      producto = {
        id: siguienteId(d, 'productos'),
        textosAlternativos: [],
        creadoPorLocalId: oferta.localId,
        createdAt: ahora(),
        ...datosProducto,
      };
      d.productos.push(producto);
    }
    oferta.productoId = producto.id;
    aprender(d, oferta, producto);
    const prop = sugerencia.propuesta;
    const sinCambios =
      sugerencia.tipo === 'producto_nuevo' &&
      prop.categoriaId === p.categoriaId &&
      prop.nombre === p.nombre.trim() &&
      (prop.tipoId ?? null) === (p.tipoId ?? null) &&
      JSON.stringify(prop.atributos) === JSON.stringify(atributos);
    sugerencia.estado = sinCambios ? 'aceptada' : 'editada';
  }
  oferta.estadoEmparejamiento = 'revisado';
  sugerencia.revisadoPor = revisorActual();
  sugerencia.revisadoAt = ahora();
}

export function resolverSugerencia(sugerenciaId: Id, decision: Decision): Promise<void> {
  return escribir((d) => {
    const s = d.sugerencias.find((x) => x.id === sugerenciaId);
    if (!s || s.estado !== 'pendiente') throw new ErrorDeDatos('Esta propuesta ya fue revisada.');
    aplicarDecision(d, s, decision);
  });
}

export function rechazarSugerencia(sugerenciaId: Id): Promise<void> {
  return escribir((d) => {
    const s = d.sugerencias.find((x) => x.id === sugerenciaId);
    if (!s || s.estado !== 'pendiente') throw new ErrorDeDatos('Esta propuesta ya fue revisada.');
    s.estado = 'rechazada';
    s.revisadoPor = revisorActual();
    s.revisadoAt = ahora();
    const oferta = d.ofertas.find((o) => o.id === s.ofertaId);
    if (oferta && !oferta.productoId) oferta.estadoEmparejamiento = 'pendiente';
  });
}

/** Acepta varias propuestas tal como vinieron. Las que no se pueden aceptar sin completar datos se saltean. */
export function aceptarEnLote(ids: Id[]): Promise<{ aceptadas: number; salteadas: Array<{ id: Id; motivo: string }> }> {
  return escribir((d) => {
    let aceptadas = 0;
    const salteadas: Array<{ id: Id; motivo: string }> = [];
    for (const id of ids) {
      const s = d.sugerencias.find((x) => x.id === id && x.estado === 'pendiente');
      if (!s) continue;
      const oferta = d.ofertas.find((o) => o.id === s.ofertaId)!;
      try {
        if (s.tipo === 'emparejamiento' && s.propuesta.productoId) {
          aplicarDecision(d, s, { tipo: 'emparejar', productoId: s.propuesta.productoId, tipoId: s.propuesta.tipoId });
        } else if (s.propuesta.categoriaId && s.propuesta.nombre) {
          aplicarDecision(d, s, {
            tipo: 'nuevo',
            producto: {
              nombre: s.propuesta.nombre,
              marcaId: s.propuesta.marcaId,
              marcaNueva: s.propuesta.marcaId ? null : oferta.marcaTexto,
              categoriaId: s.propuesta.categoriaId,
              modelo: null,
              gtin: oferta.gtin,
              atributos: s.propuesta.atributos,
              contenido: s.propuesta.cantidad,
              unidadCodigo: s.propuesta.unidadCodigo,
              tipoId: s.propuesta.tipoId,
            },
          });
        } else {
          throw new ErrorDeDatos('Falta elegir la categoría.');
        }
        aceptadas++;
      } catch (e) {
        salteadas.push({ id, motivo: e instanceof Error ? e.message : String(e) });
      }
    }
    return { aceptadas, salteadas };
  });
}

export function metricaRevision(): Promise<{ revisadas: number; sinCambios: number; porcentaje: number | null }> {
  const s = obtenerDatos().sugerencias.filter((x) => ['aceptada', 'editada', 'rechazada'].includes(x.estado));
  const sinCambios = s.filter((x) => x.estado === 'aceptada').length;
  return listo({ revisadas: s.length, sinCambios, porcentaje: s.length ? Math.round((sinCambios / s.length) * 100) : null });
}

// ---------------------------------------------------------------------------
// Catálogo, categorías, atributos, marcas y sinónimos (administración)
// ---------------------------------------------------------------------------

export interface ProductoListado {
  producto: Producto;
  marca: string | null;
  tipo: string | null;
  ruta: string;
  ofertas: number;
  /** Atributos obligatorios que faltan: el producto está incompleto. */
  faltan: string[];
}

export function listarProductos(filtro: {
  texto?: string;
  categoriaId?: Id | null;
  estado?: Producto['estado'] | null;
}): Promise<ProductoListado[]> {
  const d = obtenerDatos();
  const t = normalizarTexto(filtro.texto);
  const cats = filtro.categoriaId ? descendientes(d, filtro.categoriaId) : null;
  return listo(
    d.productos
      .filter((p) => !cats || cats.has(p.categoriaId))
      .filter((p) => !filtro.estado || p.estado === filtro.estado)
      .filter((p) => !t || normalizarTexto(`${p.nombre} ${marcaPorId(d, p.marcaId)?.nombre ?? ''} ${p.gtin ?? ''}`).includes(t))
      .map((producto) => ({
        producto,
        marca: marcaPorId(d, producto.marcaId)?.nombre ?? null,
        tipo: tipoPorId(d, producto.tipoId)?.nombre ?? null,
        ruta: rutaCategoria(d, producto.categoriaId),
        ofertas: d.ofertas.filter((o) => o.productoId === producto.id).length,
        faltan: atributosFaltantes(d, producto.categoriaId, producto.atributos),
      }))
      .sort((a, b) => a.ruta.localeCompare(b.ruta) || a.producto.nombre.localeCompare(b.producto.nombre)),
  );
}

export function guardarProducto(id: Id | null, p: DatosProductoNuevo & { estado?: Producto['estado'] }): Promise<Producto> {
  return escribir((d) => {
    const atributos = limpiarAtributos(p.atributos);
    validarProducto(d, { ...p, atributos }, id ?? undefined);
    const campos = {
      nombre: p.nombre.trim(),
      marcaId: asegurarMarca(d, p.marcaId, p.marcaNueva),
      categoriaId: p.categoriaId,
      modelo: p.modelo?.trim() || null,
      gtin: p.gtin || null,
      atributos: completarConTipo(d, p.tipoId ?? null, atributos),
      contenido: p.contenido,
      unidadCodigo: p.unidadCodigo,
      ...(p.tipoId !== undefined ? { tipoId: p.tipoId } : {}),
    };
    if (id) {
      const producto = d.productos.find((x) => x.id === id);
      if (!producto) throw new ErrorDeDatos('El producto ya no existe.');
      Object.assign(producto, campos);
      if (p.estado) {
        if (p.estado === 'aprobado' && producto.estado !== 'aprobado') producto.revisadoAt = ahora();
        producto.estado = p.estado;
      }
      return producto;
    }
    const producto: Producto = {
      id: siguienteId(d, 'productos'),
      tipoId: null,
      ...campos,
      estado: p.estado ?? 'aprobado',
      textosAlternativos: [],
      creadoPorLocalId: null,
      createdAt: ahora(),
      revisadoAt: ahora(),
    };
    d.productos.push(producto);
    return producto;
  });
}

export function eliminarProducto(id: Id): Promise<void> {
  return escribir((d) => {
    const n = d.ofertas.filter((o) => o.productoId === id).length;
    if (n) throw new ErrorDeDatos(`No se puede borrar: lo venden ${n} local(es). Primero emparejá esas ofertas con otro producto.`);
    d.productos = d.productos.filter((p) => p.id !== id);
  });
}

export function guardarCategoria(
  id: Id | null,
  datos: { nombre: string; padreId: Id | null; etimCodigo: string | null },
): Promise<Categoria> {
  return escribir((d) => {
    const nombre = datos.nombre.trim();
    if (!nombre) throw new ErrorDeDatos('Falta el nombre.');
    const padre = datos.padreId ? categoriaPorId(d, datos.padreId) : null;
    if (datos.padreId && !padre) throw new ErrorDeDatos('La categoría padre no existe.');
    if (padre && padre.nivel >= 3) throw new ErrorDeDatos('El árbol tiene tres niveles: rubro, familia y categoría.');
    const repetida = d.categorias.find(
      (c) => c.padreId === datos.padreId && c.id !== id && normalizarTexto(c.nombre) === normalizarTexto(nombre),
    );
    if (repetida) throw new ErrorDeDatos('Ya hay una categoría con ese nombre en el mismo lugar.');
    if (id) {
      const c = d.categorias.find((x) => x.id === id);
      if (!c) throw new ErrorDeDatos('La categoría ya no existe.');
      c.nombre = nombre;
      c.etimCodigo = datos.etimCodigo?.trim() || null;
      return c;
    }
    const c: Categoria = {
      id: siguienteId(d, 'categorias'),
      nombre,
      padreId: datos.padreId,
      nivel: (padre ? padre.nivel + 1 : 1) as Categoria['nivel'],
      etimCodigo: datos.etimCodigo?.trim() || null,
      orden: d.categorias.filter((x) => x.padreId === datos.padreId).length,
    };
    d.categorias.push(c);
    return c;
  });
}

export function eliminarCategoria(id: Id): Promise<void> {
  return escribir((d) => {
    if (d.categorias.some((c) => c.padreId === id)) throw new ErrorDeDatos('Tiene subcategorías: borralas o movelas primero.');
    const n = d.productos.filter((p) => p.categoriaId === id).length;
    if (n) throw new ErrorDeDatos(`Tiene ${n} producto(s): cambiales la categoría primero.`);
    d.categorias = d.categorias.filter((c) => c.id !== id);
    d.atributos = d.atributos.filter((a) => a.categoriaId !== id);
  });
}

export function guardarAtributo(id: Id | null, a: Omit<Atributo, 'id' | 'orden'>): Promise<Atributo> {
  return escribir((d) => {
    if (!/^[a-z][a-z0-9_]*$/.test(a.clave))
      throw new ErrorDeDatos('La clave va en minúsculas, sin espacios ni tildes (por ejemplo diametro_mm).');
    if (!a.nombre.trim()) throw new ErrorDeDatos('Falta el nombre.');
    if (a.tipo === 'lista' && !a.valores?.length) throw new ErrorDeDatos('Una lista necesita al menos un valor.');
    const repetido = d.atributos.find((x) => x.categoriaId === a.categoriaId && x.clave === a.clave && x.id !== id);
    if (repetido) throw new ErrorDeDatos('Ya hay un atributo con esa clave en la categoría.');
    const limpio = { ...a, nombre: a.nombre.trim(), unidad: a.unidad?.trim() || null, valores: a.tipo === 'lista' ? a.valores : null };
    if (id) {
      const x = d.atributos.find((y) => y.id === id);
      if (!x) throw new ErrorDeDatos('El atributo ya no existe.');
      return Object.assign(x, limpio);
    }
    const nuevo: Atributo = {
      id: siguienteId(d, 'atributos'),
      orden: d.atributos.filter((x) => x.categoriaId === a.categoriaId).length,
      ...limpio,
    };
    d.atributos.push(nuevo);
    return nuevo;
  });
}

export function eliminarAtributo(id: Id): Promise<void> {
  return escribir((d) => {
    d.atributos = d.atributos.filter((a) => a.id !== id);
  });
}

export function guardarMarca(id: Id | null, nombre: string, alias: string[]): Promise<Marca> {
  return escribir((d) => {
    const n = nombre.trim();
    if (!n) throw new ErrorDeDatos('Falta el nombre.');
    if (d.marcas.some((m) => m.id !== id && normalizarTexto(m.nombre) === normalizarTexto(n)))
      throw new ErrorDeDatos('Esa marca ya existe.');
    const limpios = [...new Set(alias.map((a) => a.trim()).filter(Boolean))];
    if (id) {
      const m = d.marcas.find((x) => x.id === id);
      if (!m) throw new ErrorDeDatos('La marca ya no existe.');
      return Object.assign(m, { nombre: n, alias: limpios });
    }
    const m: Marca = { id: siguienteId(d, 'marcas'), nombre: n, alias: limpios };
    d.marcas.push(m);
    return m;
  });
}

export function eliminarMarca(id: Id): Promise<void> {
  return escribir((d) => {
    const n = d.productos.filter((p) => p.marcaId === id).length;
    if (n) throw new ErrorDeDatos(`La usan ${n} producto(s).`);
    d.marcas = d.marcas.filter((m) => m.id !== id);
  });
}

export function guardarSinonimo(id: Id | null, s: Omit<Sinonimo, 'id'>): Promise<Sinonimo> {
  return escribir((d) => {
    const termino = s.termino.trim();
    const equivaleA = s.equivaleA.trim();
    if (!termino || !equivaleA) throw new ErrorDeDatos('Completá el término y a qué equivale.');
    if (normalizarTexto(termino) === normalizarTexto(equivaleA)) throw new ErrorDeDatos('El término y su equivalente son iguales.');
    if (d.sinonimos.some((x) => x.id !== id && normalizarTexto(x.termino) === normalizarTexto(termino)))
      throw new ErrorDeDatos('Ese término ya tiene un sinónimo.');
    if (id) {
      const x = d.sinonimos.find((y) => y.id === id);
      if (!x) throw new ErrorDeDatos('El sinónimo ya no existe.');
      return Object.assign(x, { termino, equivaleA, tipo: s.tipo });
    }
    const nuevo: Sinonimo = { id: siguienteId(d, 'sinonimos'), termino, equivaleA, tipo: s.tipo };
    d.sinonimos.push(nuevo);
    return nuevo;
  });
}

export function eliminarSinonimo(id: Id): Promise<void> {
  return escribir((d) => {
    d.sinonimos = d.sinonimos.filter((s) => s.id !== id);
  });
}

// ---------------------------------------------------------------------------
// Área Cliente
// ---------------------------------------------------------------------------

export function buscar(filtros: FiltrosBusqueda) {
  return listo(calcularBusqueda(datosVisibles(obtenerDatos()), filtros));
}

export interface FichaProducto {
  producto: Producto;
  marca: string | null;
  ruta: string;
  atributos: Array<{ atributo: Atributo; valor: Atributos[string] | undefined }>;
  ofertas: Array<{ oferta: Oferta; local: Local }>;
}

export function obtenerFicha(productoId: Id): Promise<FichaProducto | null> {
  const d = datosVisibles(obtenerDatos());
  const producto = d.productos.find((p) => p.id === productoId);
  if (!producto) return listo(null);
  return listo({
    producto,
    marca: marcaPorId(d, producto.marcaId)?.nombre ?? null,
    ruta: rutaCategoria(d, producto.categoriaId),
    atributos: atributosDeCategoria(d, producto.categoriaId).map((atributo) => ({ atributo, valor: producto.atributos[atributo.clave] })),
    ofertas: ofertasDeProducto(d, productoId).map((oferta) => {
      // La ficha es pública: no lleva el estado del local
      const { estado: _estado, ...local } = d.locales.find((l) => l.id === oferta.localId)!;
      void _estado;
      return { oferta, local };
    }),
  });
}

export function obtenerAlternativas(productoId: Id) {
  return listo(calcularAlternativas(datosVisibles(obtenerDatos()), productoId));
}

export function obtenerFichas(ids: Id[]): Promise<FichaProducto[]> {
  return Promise.all(ids.map(obtenerFicha)).then((f) => f.filter((x): x is FichaProducto => x !== null));
}

// ---------------------------------------------------------------------------
// Consola: tipos, ubicación de los locales y catálogo que le llega
// ---------------------------------------------------------------------------

export interface TipoListado {
  tipo: Tipo;
  ruta: string | null;
  productos: number;
}

export function obtenerTipos(): Promise<TipoListado[]> {
  const d = obtenerDatos();
  return listo(
    d.tipos
      .map((tipo) => ({
        tipo,
        ruta: tipo.categoriaId ? rutaCategoria(d, tipo.categoriaId) : null,
        productos: d.productos.filter((p) => p.tipoId === tipo.id).length,
      }))
      .sort((a, b) => a.tipo.rubro.localeCompare(b.tipo.rubro) || a.tipo.familia.localeCompare(b.tipo.familia) || a.tipo.nombre.localeCompare(b.tipo.nombre)),
  );
}

export function guardarTipo(id: string, cambios: { categoriaId?: Id | null; activo?: boolean; atributosFijos?: Atributos }): Promise<Tipo> {
  return escribir((d) => {
    const t = d.tipos.find((x) => x.id === id);
    if (!t) throw new ErrorDeDatos('El tipo ya no existe.');
    if (cambios.categoriaId !== undefined) {
      const cat = cambios.categoriaId ? categoriaPorId(d, cambios.categoriaId) : null;
      if (cambios.categoriaId && (!cat || cat.nivel !== 3)) throw new ErrorDeDatos('Elegí una categoría del último nivel.');
      t.categoriaId = cambios.categoriaId;
    }
    if (cambios.activo !== undefined) t.activo = cambios.activo;
    if (cambios.atributosFijos !== undefined) t.atributosFijos = limpiarAtributos(cambios.atributosFijos);
    return t;
  });
}

/** Tipo que el normalizador propone para un texto (para los formularios de carga). */
export function sugerirTipo(texto: string): Promise<PropuestaTipo> {
  return listo(proponerTipo(obtenerDatos(), texto));
}

/** Zona del local: la Consola solo lo recomienda a clientes de esa zona. La ruta ya valida que sea de la lista. */
export function guardarZonaLocal(localId: Id, zona: string): Promise<Local> {
  return escribir((d) => {
    const local = d.locales.find((l) => l.id === localId);
    if (!local) throw new ErrorDeDatos('El local no existe.');
    local.zona = zona;
    return local;
  });
}

/** Da por buenos los avisos de una oferta (precio, tamaño o nombre revisados a mano). Lo incompleto se arregla completando. */
export function aceptarAvisos(ofertaId: Id, textos: string[]): Promise<Oferta> {
  return escribir((d) => {
    const oferta = d.ofertas.find((o) => o.id === ofertaId);
    if (!oferta) throw new ErrorDeDatos('La oferta ya no existe.');
    oferta.avisosAceptados = [...new Set([...(oferta.avisosAceptados ?? []), ...textos])];
    return oferta;
  });
}

/** Producto del catálogo por id (para editarlo desde otras pantallas). */
export function obtenerProducto(productoId: Id): Promise<Producto | null> {
  return listo(obtenerDatos().productos.find((p) => p.id === productoId) ?? null);
}

/** Lo que ve la Consola: locales con sus ofertas en el formato del motor, y lo que quedó afuera con el motivo. */
export function obtenerCatalogoConsola(): Promise<CatalogoConsola> {
  return listo(catalogoParaConsola(obtenerDatos()));
}

