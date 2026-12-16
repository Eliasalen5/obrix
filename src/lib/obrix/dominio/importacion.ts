import { extraerCantidad } from './extraerCantidad';
import { gtinValido, limpiarGtin } from './gtin';
import { normalizarTexto } from './normalizar';
import { similitud } from './trigramas';
import { codigoDesdeTexto } from './unidades';
import type { CampoImportacion, MapeoColumnas, Oferta, Problema } from './tipos';

export interface DefCampo {
  campo: CampoImportacion;
  etiqueta: string;
  obligatorio: 'si' | 'no' | 'si_no_se_lee';
  formato: string;
  ejemplo: string;
  encabezados: string[]; // nombres de columna habituales, para proponer el mapeo
}

export const CAMPOS: DefCampo[] = [
  {
    campo: 'codigo_local',
    etiqueta: 'Código del local',
    obligatorio: 'si',
    formato: 'Texto, único dentro del local',
    ejemplo: 'FER-00123',
    encabezados: ['codigo_local', 'codigo', 'cod', 'codigo interno', 'cod interno', 'sku', 'articulo', 'art', 'id'],
  },
  {
    campo: 'nombre',
    etiqueta: 'Nombre',
    obligatorio: 'si',
    formato: 'Texto libre, como lo vende el local',
    ejemplo: 'Tarugo nylon 8 mm x 100',
    encabezados: ['nombre', 'producto', 'descripcion', 'detalle', 'articulo descripcion', 'denominacion'],
  },
  {
    campo: 'precio',
    etiqueta: 'Precio',
    obligatorio: 'si',
    formato: 'Número en pesos, IVA incluido',
    ejemplo: '4500',
    encabezados: ['precio', 'precio final', 'precio venta', 'pvp', 'precio c iva', 'precio con iva', 'importe', 'p venta', 'lista'],
  },
  {
    campo: 'marca',
    etiqueta: 'Marca',
    obligatorio: 'no',
    formato: 'Texto',
    ejemplo: 'Fischer',
    encabezados: ['marca', 'fabricante', 'proveedor'],
  },
  {
    campo: 'gtin',
    etiqueta: 'Código de barras (GTIN)',
    obligatorio: 'no',
    formato: '8, 12, 13 o 14 dígitos con dígito verificador válido',
    ejemplo: '7791234567890',
    encabezados: ['gtin', 'ean', 'ean13', 'codigo de barras', 'cod barras', 'barras', 'upc'],
  },
  {
    campo: 'presentacion',
    etiqueta: 'Presentación',
    obligatorio: 'no',
    formato: 'Texto',
    ejemplo: 'Caja',
    encabezados: ['presentacion', 'envase', 'empaque'],
  },
  {
    campo: 'cantidad',
    etiqueta: 'Cantidad',
    obligatorio: 'si_no_se_lee',
    formato: 'Número',
    ejemplo: '100',
    encabezados: ['cantidad', 'contenido', 'cant', 'contenido neto'],
  },
  {
    campo: 'unidad',
    etiqueta: 'Unidad',
    obligatorio: 'si_no_se_lee',
    formato: 'unidad, kg, g, L, mL, m, cm, mm, m², m³',
    ejemplo: 'unidad',
    encabezados: ['unidad', 'um', 'u m', 'unidad de medida', 'medida'],
  },
  {
    campo: 'categoria',
    etiqueta: 'Categoría',
    obligatorio: 'no',
    formato: 'Texto libre; se usa como pista',
    ejemplo: 'Fijaciones',
    encabezados: ['categoria', 'rubro', 'familia', 'seccion', 'linea'],
  },
  {
    campo: 'descripcion',
    etiqueta: 'Descripción',
    obligatorio: 'no',
    formato: 'Texto libre con datos extra',
    ejemplo: 'Para ladrillo hueco',
    encabezados: ['descripcion', 'observaciones', 'obs', 'detalle extra', 'comentario'],
  },
  {
    campo: 'stock',
    etiqueta: 'Stock',
    obligatorio: 'no',
    formato: 'sí / no (vacío: sin confirmar). También sirve un número: 0 es no, más de 0 es sí',
    ejemplo: 'sí',
    encabezados: ['stock', 'hay stock', 'disponible', 'disponibilidad', 'existencia', 'existencias'],
  },
];

/** "sí", "si", "s", "x", "1", "hay" -> true · "no", "n", "0", "sin stock" -> false · vacío -> null. undefined si no se entiende. */
export function leerStock(valor: string): boolean | null | undefined {
  const t = normalizarTexto(valor);
  if (!t) return null;
  if (['si', 's', 'x', 'hay', 'con stock', 'disponible', 'true', 'verdadero'].includes(t)) return true;
  if (['no', 'n', 'sin stock', 'agotado', 'no hay', 'false', 'falso'].includes(t)) return false;
  const n = leerNumero(t);
  if (n !== null) return n > 0;
  return undefined;
}

/**
 * Propone qué columna del archivo va a cada campo. Si el local ya tiene un mapeo guardado
 * y esas columnas existen en el archivo, se usa ese.
 */
export function proponerMapeo(encabezados: string[], guardado: MapeoColumnas | null): MapeoColumnas {
  const mapeo: MapeoColumnas = {};
  const usados = new Set<string>();
  if (guardado) {
    for (const [campo, columna] of Object.entries(guardado)) {
      if (columna && encabezados.includes(columna)) {
        mapeo[campo as CampoImportacion] = columna;
        usados.add(columna);
      }
    }
  }
  const normales = encabezados.map((e) => ({
    original: e,
    n: normalizarTexto(e)
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  }));
  // Primero las coincidencias exactas, después las parecidas
  for (const pasada of ['exacta', 'parecida'] as const) {
    for (const def of CAMPOS) {
      if (mapeo[def.campo]) continue;
      let mejor: { col: string; s: number } | null = null;
      for (const { original, n } of normales) {
        if (usados.has(original)) continue;
        for (const e of def.encabezados) {
          const s = n === e ? 1 : pasada === 'parecida' ? similitud(n, e) : 0;
          if (s > (mejor?.s ?? 0)) mejor = { col: original, s };
        }
      }
      if (mejor && (pasada === 'exacta' ? mejor.s === 1 : mejor.s >= 0.5)) {
        mapeo[def.campo] = mejor.col;
        usados.add(mejor.col);
      }
    }
  }
  return mapeo;
}

/** "$ 4.500,50" -> 4500.5 · "4500" -> 4500 · "4.500" -> 4500 · "12.5" -> 12.5 */
export function leerNumero(valor: string | number | null | undefined): number | null {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null;
  let t = valor.trim().replace(/\$|ars|\s/gi, '');
  if (t === '') return null;
  const tieneComa = t.includes(',');
  const tienePunto = t.includes('.');
  if (tieneComa && tienePunto) {
    // El último separador es el decimal
    if (t.lastIndexOf(',') > t.lastIndexOf('.')) t = t.replace(/\./g, '').replace(',', '.');
    else t = t.replace(/,/g, '');
  } else if (tieneComa) {
    t = t.replace(',', '.');
  } else if (tienePunto && /^\d{1,3}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, ''); // 4.500 o 1.250.000: separador de miles
  }
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

export interface ValoresFila {
  codigoLocal: string;
  nombre: string;
  precio: number;
  marca: string | null;
  gtin: string | null;
  presentacion: string | null;
  cantidad: number;
  unidadCodigo: string;
  categoria: string | null;
  descripcion: string | null;
  stock: boolean | null;
}

export type EstadoFila = 'valida' | 'advertencia' | 'error';

export interface FilaValidada {
  numeroFila: number; // como la ve el local en Excel (la 1 es el encabezado)
  datos: Record<string, string>;
  valores: ValoresFila | null; // null si tiene errores
  errores: Problema[];
  advertencias: Problema[];
  estado: EstadoFila;
  accion: 'nueva' | 'actualiza' | null;
}

const UMBRAL_CAMBIO_PRECIO = 0.5;

export function validarFilas(filas: Record<string, string>[], mapeo: MapeoColumnas, ofertasDelLocal: Oferta[]): FilaValidada[] {
  const existentes = new Map(ofertasDelLocal.map((o) => [o.codigoLocal.trim().toLowerCase(), o]));
  const vistos = new Map<string, number>();
  const col = (campo: CampoImportacion) => mapeo[campo] ?? null;
  const valor = (fila: Record<string, string>, campo: CampoImportacion): string => {
    const c = col(campo);
    return c ? String(fila[c] ?? '').trim() : '';
  };

  return filas.map((datos, i) => {
    const numeroFila = i + 2;
    const errores: Problema[] = [];
    const advertencias: Problema[] = [];

    const codigo = valor(datos, 'codigo_local');
    const nombre = valor(datos, 'nombre');
    const precioTexto = valor(datos, 'precio');
    if (!codigo) errores.push({ columna: col('codigo_local'), mensaje: 'Falta el código del local.' });
    if (!nombre) errores.push({ columna: col('nombre'), mensaje: 'Falta el nombre.' });

    const precio = leerNumero(precioTexto);
    if (!precioTexto) errores.push({ columna: col('precio'), mensaje: 'Falta el precio.' });
    else if (precio === null) errores.push({ columna: col('precio'), mensaje: `El precio "${precioTexto}" no es un número.` });
    else if (precio <= 0) errores.push({ columna: col('precio'), mensaje: 'El precio tiene que ser mayor a cero.' });

    // Código repetido dentro del archivo
    if (codigo) {
      const clave = codigo.toLowerCase();
      const anterior = vistos.get(clave);
      if (anterior) errores.push({ columna: col('codigo_local'), mensaje: `El código ${codigo} ya aparece en la fila ${anterior}.` });
      else vistos.set(clave, numeroFila);
    }

    // GTIN: si viene mal, se avisa y no se usa
    let gtin = limpiarGtin(valor(datos, 'gtin'));
    if (gtin && !gtinValido(gtin)) {
      advertencias.push({ columna: col('gtin'), mensaje: `El código de barras ${gtin} no es válido y no se va a usar.` });
      gtin = null;
    }

    // Cantidad y unidad: de las columnas o leídas del nombre
    const cantidadTexto = valor(datos, 'cantidad');
    const unidadTexto = valor(datos, 'unidad');
    let cantidad = leerNumero(cantidadTexto);
    let unidadCodigo = codigoDesdeTexto(unidadTexto);
    if (cantidadTexto && cantidad === null)
      errores.push({ columna: col('cantidad'), mensaje: `La cantidad "${cantidadTexto}" no es un número.` });
    else if (cantidad !== null && cantidad <= 0)
      errores.push({ columna: col('cantidad'), mensaje: 'La cantidad tiene que ser mayor a cero.' });
    if (unidadTexto && !unidadCodigo)
      errores.push({
        columna: col('unidad'),
        mensaje: `La unidad "${unidadTexto}" no se reconoce. Usá unidad, kg, g, L, mL, m, cm, mm, m² o m³.`,
      });

    if ((cantidad === null && !cantidadTexto) || (!unidadCodigo && !unidadTexto)) {
      const leida = nombre ? extraerCantidad(nombre) : null;
      if (leida) {
        if (cantidad === null) cantidad = leida.cantidad;
        if (!unidadCodigo) unidadCodigo = leida.unidadCodigo;
        advertencias.push({ columna: null, mensaje: `Cantidad y unidad leídas del nombre (${leida.regla}). Revisá que estén bien.` });
      } else if (nombre) {
        cantidad = cantidad ?? 1;
        unidadCodigo = unidadCodigo ?? 'C62';
        advertencias.push({
          columna: null,
          mensaje: 'No se pudo leer la cantidad ni la unidad: se tomó 1 unidad. Completalas en el archivo si no es así.',
        });
      }
    }

    // Stock: opcional; si no se entiende se avisa y queda sin confirmar
    const stockTexto = valor(datos, 'stock');
    let stock = leerStock(stockTexto);
    if (stock === undefined) {
      advertencias.push({ columna: col('stock'), mensaje: `El stock "${stockTexto}" no se entiende: queda sin confirmar. Usá sí o no.` });
      stock = null;
    }

    // Cambio de precio grande respecto de la lista anterior
    const existente = codigo ? existentes.get(codigo.toLowerCase()) : undefined;
    if (existente && precio && precio > 0) {
      const cambio = Math.abs(precio - existente.precio) / existente.precio;
      if (cambio > UMBRAL_CAMBIO_PRECIO) {
        const signo = precio > existente.precio ? 'subió' : 'bajó';
        advertencias.push({
          columna: col('precio'),
          mensaje: `El precio ${signo} ${Math.round(cambio * 100)} % respecto del anterior (${existente.precio}). Confirmá que no sea un error.`,
        });
      }
    }

    const estado: EstadoFila = errores.length ? 'error' : advertencias.length ? 'advertencia' : 'valida';
    const valores: ValoresFila | null = errores.length
      ? null
      : {
          codigoLocal: codigo,
          nombre,
          precio: precio!,
          marca: valor(datos, 'marca') || null,
          gtin,
          presentacion: valor(datos, 'presentacion') || null,
          cantidad: cantidad!,
          unidadCodigo: unidadCodigo!,
          categoria: valor(datos, 'categoria') || null,
          descripcion: valor(datos, 'descripcion') || null,
          stock,
        };
    return { numeroFila, datos, valores, errores, advertencias, estado, accion: errores.length ? null : existente ? 'actualiza' : 'nueva' };
  });
}

/** Faltan campos obligatorios en el mapeo (cantidad y unidad pueden faltar: se leen del nombre). */
export function camposSinMapear(mapeo: MapeoColumnas): DefCampo[] {
  return CAMPOS.filter((c) => c.obligatorio === 'si' && !mapeo[c.campo]);
}
