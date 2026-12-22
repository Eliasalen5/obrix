import { catalogoParaConsola, idOfertaConsola } from '../dominio/consola';
import { validarFilas } from '../dominio/importacion';
import { razonesDeRevision, type Razon } from '../dominio/razones';
import type { Datos, Id, Local, MapeoColumnas, Problema } from '../dominio/tipos';
import { mutar, obtenerDatos, siguienteId } from './contexto';
import * as api from './api';

// Entorno de pruebas: carga listas de prueba en un local aparte ("Local de pruebas") por el mismo
// camino que una lista real (validación de la carga, cola de revisión, controles, Consola) y arma
// un informe de qué pasó con cada línea. Los demás locales no se tocan.

export const NOMBRE_LOCAL_PRUEBAS = 'Local de pruebas';
const ARCHIVO_PRUEBAS = 'Entorno de pruebas';

export type GrupoPrueba = 'bien' | 'faltan' | 'mal' | 'sin_clasificar' | 'parecidos' | 'a_mano';

export const GRUPOS: Record<GrupoPrueba, { titulo: string; color: string }> = {
  bien: { titulo: 'Bien cargados', color: 'green' },
  faltan: { titulo: 'Con datos faltantes', color: 'gold' },
  mal: { titulo: 'Mal cargados', color: 'red' },
  sin_clasificar: { titulo: 'Sin clasificación posible', color: 'purple' },
  parecidos: { titulo: 'Parecidos o repetidos', color: 'blue' },
  a_mano: { titulo: 'Cargados a mano', color: 'cyan' },
};

/** Columnas de las listas de prueba (las mismas que entiende la importación por Excel). */
export const MAPEO_PRUEBAS: MapeoColumnas = {
  codigo_local: 'codigo',
  nombre: 'nombre',
  precio: 'precio',
  marca: 'marca',
  gtin: 'ean',
  cantidad: 'cantidad',
  unidad: 'unidad',
  categoria: 'categoria',
  stock: 'stock',
};

export type FilaPrueba = Partial<Record<'codigo' | 'nombre' | 'precio' | 'marca' | 'ean' | 'cantidad' | 'unidad' | 'categoria' | 'stock', string>>;

export interface ProductoAMano {
  nombre: string;
  marca: string | null;
  /** Se busca por nombre al cargar, para no depender de los ids. */
  categoria: string;
  tipoId: string | null;
  atributos: Record<string, string | number | boolean>;
  contenido: number;
  unidadCodigo: string;
  precio: number;
}

export interface EscenarioPrueba {
  codigo: string;
  grupo: GrupoPrueba;
  /** Qué se quiere ver con esta línea. */
  prueba: string;
  fila?: FilaPrueba;
  aMano?: ProductoAMano;
}

const f = (codigo: string, fila: Omit<FilaPrueba, 'codigo'>): FilaPrueba => ({ codigo, ...fila });

export const ESCENARIOS: EscenarioPrueba[] = [
  // --- Bien cargados ---
  {
    codigo: 'PRB-001',
    grupo: 'bien',
    prueba: 'Código de barras de un producto que ya está en el catálogo.',
    fila: f('PRB-001', { nombre: 'Tarugo nylon 8 mm con tope x 100', precio: '5200', marca: 'Fischer', ean: '7790100079190', stock: 'sí' }),
  },
  {
    codigo: 'PRB-002',
    grupo: 'bien',
    prueba: 'Nombre completo, marca, cantidad y unidad en sus columnas.',
    fila: f('PRB-002', { nombre: 'Cemento Loma Negra x 50 kg', precio: '9800', marca: 'Loma Negra', cantidad: '50', unidad: 'kg', categoria: 'Cementos', stock: 'sí' }),
  },
  {
    codigo: 'PRB-003',
    grupo: 'bien',
    prueba: 'Pintura con color y terminación en el nombre.',
    fila: f('PRB-003', { nombre: 'Látex interior mate blanco Alba 20 L', precio: '98000', marca: 'Alba', stock: 'sí' }),
  },
  {
    codigo: 'PRB-004',
    grupo: 'bien',
    prueba: 'Medidas en el nombre (diámetro por largo).',
    fila: f('PRB-004', { nombre: 'Tornillo para madera fresado 4 x 40 mm x 100 u', precio: '4100', stock: 'sí' }),
  },
  {
    codigo: 'PRB-005',
    grupo: 'bien',
    prueba: 'Unidad de metros y sección del cable en el nombre.',
    fila: f('PRB-005', { nombre: 'Cable unipolar 2,5 mm² x 100 m', precio: '89000', marca: 'Prysmian', stock: 'sí' }),
  },

  // --- Con datos faltantes ---
  {
    codigo: 'PRB-010',
    grupo: 'faltan',
    prueba: 'Pintura sin color, sin terminación y sin marca.',
    fila: f('PRB-010', { nombre: 'Látex interior 20 L', precio: '76000' }),
  },
  {
    codigo: 'PRB-011',
    grupo: 'faltan',
    prueba: 'Tornillo sin medidas ni cantidad: no se puede leer el tamaño.',
    fila: f('PRB-011', { nombre: 'Tornillo autoperforante', precio: '35' }),
  },
  {
    codigo: 'PRB-012',
    grupo: 'faltan',
    prueba: 'Nombre corto, como se lo dice en el mostrador.',
    fila: f('PRB-012', { nombre: 'Hierro del 8', precio: '7400' }),
  },
  {
    codigo: 'PRB-013',
    grupo: 'faltan',
    prueba: 'Una sola palabra, sin nada más.',
    fila: f('PRB-013', { nombre: 'Pintura', precio: '25000' }),
  },
  {
    codigo: 'PRB-014',
    grupo: 'faltan',
    prueba: 'Sin precio.',
    fila: f('PRB-014', { nombre: 'Membrana asfáltica 4 mm x 10 m²', marca: 'Megaflex' }),
  },
  {
    codigo: 'PRB-015',
    grupo: 'faltan',
    prueba: 'Sin nombre.',
    fila: f('PRB-015', { precio: '1500', marca: 'Fischer' }),
  },
  {
    codigo: '',
    grupo: 'faltan',
    prueba: 'Sin código del local.',
    fila: f('', { nombre: 'Llave de paso 1/2"', precio: '12500' }),
  },

  // --- Mal cargados ---
  {
    codigo: 'PRB-020',
    grupo: 'mal',
    prueba: 'Precio escrito en letras.',
    fila: f('PRB-020', { nombre: 'Rodillo lana 22 cm', precio: 'mil quinientos' }),
  },
  {
    codigo: 'PRB-021',
    grupo: 'mal',
    prueba: 'Precio en cero.',
    fila: f('PRB-021', { nombre: 'Pincel n° 20', precio: '0' }),
  },
  {
    codigo: 'PRB-022',
    grupo: 'mal',
    prueba: 'Precio negativo.',
    fila: f('PRB-022', { nombre: 'Lija al agua grano 120', precio: '-500' }),
  },
  {
    codigo: 'PRB-023',
    grupo: 'mal',
    prueba: 'Unidad que no existe.',
    fila: f('PRB-023', { nombre: 'Arena fina', precio: '45000', cantidad: '1', unidad: 'cajones' }),
  },
  {
    codigo: 'PRB-024',
    grupo: 'mal',
    prueba: 'Cantidad en cero.',
    fila: f('PRB-024', { nombre: 'Cal hidratada', precio: '6200', cantidad: '0', unidad: 'kg' }),
  },
  {
    codigo: 'PRB-025',
    grupo: 'mal',
    prueba: 'Código de barras con el dígito de control mal.',
    fila: f('PRB-025', { nombre: 'Tarugo nylon 8 mm con tope x 100', precio: '5300', marca: 'Fischer', ean: '7790100079191' }),
  },
  {
    codigo: 'PRB-002',
    grupo: 'mal',
    prueba: 'Código del local repetido en la misma lista.',
    fila: f('PRB-002', { nombre: 'Cemento Avellaneda x 50 kg', precio: '9500' }),
  },
  {
    codigo: 'PRB-026',
    grupo: 'mal',
    prueba: 'Precio con dos ceros de más (cien veces lo normal).',
    fila: f('PRB-026', { nombre: 'Cemento Avellaneda x 50 kg', precio: '950000', marca: 'Avellaneda' }),
  },
  {
    codigo: 'PRB-027',
    grupo: 'mal',
    prueba: 'Tamaño imposible para el tipo de producto.',
    fila: f('PRB-027', { nombre: 'Cemento Portland x 5000 kg', precio: '9900' }),
  },
  {
    codigo: 'PRB-028',
    grupo: 'mal',
    prueba: 'Se vende por peso, pero el tipo que se le asigna se mide en litros.',
    fila: f('PRB-028', { nombre: 'Sellador acrílico blanco 450 g', precio: '6800' }),
  },
  {
    codigo: 'PRB-029',
    grupo: 'mal',
    prueba: 'Categoría del local equivocada (pintura puesta en Ferretería).',
    fila: f('PRB-029', { nombre: 'Látex interior negro 20 L', precio: '99000', categoria: 'Ferretería' }),
  },
  {
    codigo: 'PRB-030',
    grupo: 'mal',
    prueba: 'Stock escrito de forma que no se entiende.',
    fila: f('PRB-030', { nombre: 'Cinta métrica 5 m', precio: '9800', stock: 'quizás' }),
  },
  {
    codigo: 'PRB-031',
    grupo: 'mal',
    prueba: 'Todo en mayúsculas y abreviado.',
    fila: f('PRB-031', { nombre: 'LAT.INT.BCO.MATE 20LT', precio: '97000' }),
  },
  {
    codigo: 'PRB-032',
    grupo: 'mal',
    prueba: 'Código de barras de otro producto (el de un martillo puesto en una pintura).',
    fila: f('PRB-032', { nombre: 'Látex exterior blanco 4 L', precio: '31000', ean: '7790100871091' }),
  },

  // --- Sin clasificación posible ---
  {
    codigo: 'PRB-040',
    grupo: 'sin_clasificar',
    prueba: 'Algo que no es un producto del rubro.',
    fila: f('PRB-040', { nombre: 'Gift card regalo', precio: '5000' }),
  },
  {
    codigo: 'PRB-041',
    grupo: 'sin_clasificar',
    prueba: 'Un producto de otro rubro.',
    fila: f('PRB-041', { nombre: 'Notebook Lenovo IdeaPad 15', precio: '850000', marca: 'Lenovo' }),
  },
  {
    codigo: 'PRB-042',
    grupo: 'sin_clasificar',
    prueba: 'Solo un código interno, sin palabras.',
    fila: f('PRB-042', { nombre: 'XJ-449 ref 22 art. var.', precio: '1200' }),
  },
  {
    codigo: 'PRB-044',
    grupo: 'sin_clasificar',
    prueba: 'Un producto que no está en ninguna categoría.',
    fila: f('PRB-044', { nombre: 'Kit jardín zen con piedras', precio: '23000' }),
  },

  // --- Parecidos o repetidos ---
  {
    codigo: 'PRB-050',
    grupo: 'parecidos',
    prueba: 'Errores de tipeo en un producto que ya existe.',
    fila: f('PRB-050', { nombre: 'cemnto avellaneda 50kg', precio: '9600' }),
  },
  {
    codigo: 'PRB-051',
    grupo: 'parecidos',
    prueba: 'El mismo producto escrito de otra forma.',
    fila: f('PRB-051', { nombre: 'Tarugo 8mm c/tope Fischer x100', precio: '5100' }),
  },
  {
    codigo: 'PRB-052',
    grupo: 'parecidos',
    prueba: 'Medida en palabras en vez de símbolo.',
    fila: f('PRB-052', { nombre: 'Llave ajustable 10 pulgadas', precio: '18500' }),
  },
  {
    codigo: 'PRB-053',
    grupo: 'parecidos',
    prueba: 'Misma línea dos veces con distinto código.',
    fila: f('PRB-053', { nombre: 'cemnto avellaneda 50kg', precio: '9650' }),
  },

  // --- Cargados a mano (formulario del local) ---
  {
    codigo: 'PRB-060',
    grupo: 'a_mano',
    prueba: 'Producto nuevo cargado a mano sin el diámetro, que es obligatorio.',
    aMano: { nombre: 'Clavos de acero para hormigón', marca: null, categoria: 'Clavos', tipoId: 'clavos', atributos: {}, contenido: 1, unidadCodigo: 'KGM', precio: 8900 },
  },
  {
    codigo: 'PRB-061',
    grupo: 'a_mano',
    prueba: 'Producto nuevo cargado a mano sin tipo de la Consola.',
    aMano: { nombre: 'Barniz marino brillante 1 L', marca: 'Petrilac', categoria: 'Barnices', tipoId: null, atributos: { terminacion: 'brillante' }, contenido: 1, unidadCodigo: 'LTR', precio: 21000 },
  },
];

// ---------------------------------------------------------------------------
// Local de pruebas
// ---------------------------------------------------------------------------

export function localDePruebas(d: Datos = obtenerDatos()): Local | undefined {
  return d.locales.find((l) => l.nombre === NOMBRE_LOCAL_PRUEBAS);
}

/** Borra lo que cargó el local de pruebas (y el local, si se pide). Los demás locales no se tocan. */
function vaciar(d: Datos, local: Local, quitarLocal: boolean) {
  const ofertas = new Set(d.ofertas.filter((o) => o.localId === local.id).map((o) => o.id));
  const importaciones = new Set(d.importaciones.filter((i) => i.localId === local.id).map((i) => i.id));
  d.ofertas = d.ofertas.filter((o) => !ofertas.has(o.id));
  d.sugerencias = d.sugerencias.filter((s) => !ofertas.has(s.ofertaId));
  d.filasImportacion = d.filasImportacion.filter((x) => !importaciones.has(x.importacionId));
  d.importaciones = d.importaciones.filter((i) => !importaciones.has(i.id));
  // Productos que creó este local y que ninguna otra oferta usa
  const usados = new Set(d.ofertas.map((o) => o.productoId));
  d.productos = d.productos.filter((p) => p.creadoPorLocalId !== local.id || usados.has(p.id));
  if (quitarLocal) d.locales = d.locales.filter((l) => l.id !== local.id);
}

export function quitarLocalDePruebas(): Promise<void> {
  mutar((d) => {
    const local = localDePruebas(d);
    if (local) vaciar(d, local, true);
  });
  return Promise.resolve();
}

export interface ResultadoCarga {
  localId: Id;
  lineas: number;
  /** Cargas a mano que no se pudieron guardar (el formulario las frena). */
  rechazadasAMano: Array<{ codigo: string; motivo: string }>;
}

/** Línea propia escrita en el entorno de pruebas: nombre; precio; marca; código de barras; cantidad; unidad; categoría. */
export function leerLineasPropias(texto: string): FilaPrueba[] {
  return texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l, i) => {
      const [nombre = '', precio = '', marca = '', ean = '', cantidad = '', unidad = '', categoria = ''] = l.split(/;|\t/).map((x) => x.trim());
      return { codigo: `PROPIA-${String(i + 1).padStart(3, '0')}`, nombre, precio, marca, ean, cantidad, unidad, categoria };
    });
}

/**
 * Vacía el local de pruebas (lo crea si no está) y carga los casos elegidos más las líneas propias.
 * Las listas pasan por la misma validación e importación que una lista real; las cargas a mano,
 * por el mismo camino que el formulario del local.
 */
export async function cargarPruebas(codigos: string[], propias: FilaPrueba[]): Promise<ResultadoCarga> {
  const elegidos = ESCENARIOS.filter((e) => codigos.includes(claveEscenario(e)));
  const localId = mutar((d) => {
    const existente = localDePruebas(d);
    if (existente) {
      vaciar(d, existente, false);
      return existente.id;
    }
    const local: Local = {
      // El id más alto + 1, por si la secuencia quedó atrás de los locales de prueba de la Consola
      id: Math.max(siguienteId(d, 'locales'), ...d.locales.map((l) => l.id + 1)),
      nombre: NOMBRE_LOCAL_PRUEBAS,
      direccion: 'Av. Corrientes 1000',
      // Zona CABA: sus ofertas le llegan a los clientes de esa zona
      zona: 'CABA',
      telefono: '',
      mapeoExcel: null,
      estado: 'activo', // si no, sus ofertas no le llegarían a la Consola
    };
    d.locales.push(local);
    return local.id;
  });

  // 1. La lista, como si el local la subiera en un Excel
  const filas = [...elegidos.filter((e) => e.fila).map((e) => e.fila!), ...propias].map((x) => {
    const fila: Record<string, string> = {};
    for (const col of Object.values(MAPEO_PRUEBAS)) fila[col!] = (x as Record<string, string | undefined>)[col!] ?? '';
    return fila;
  });
  if (filas.length) await api.confirmarImportacion(localId, ARCHIVO_PRUEBAS, MAPEO_PRUEBAS, validarFilas(filas, MAPEO_PRUEBAS, []));

  // 2. Las cargas a mano, después: la importación marca como "fuera de la lista" lo que no vino en ella
  const rechazadasAMano: ResultadoCarga['rechazadasAMano'] = [];
  for (const e of elegidos.filter((x) => x.aMano)) {
    const m = e.aMano!;
    const d = obtenerDatos();
    const categoria = d.categorias.find((c) => c.nivel === 3 && c.nombre === m.categoria);
    const marca = m.marca ? d.marcas.find((x) => x.nombre.toLowerCase() === m.marca!.toLowerCase()) : undefined;
    try {
      if (!categoria) throw new Error(`No existe la categoría ${m.categoria}.`);
      await api.crearProductoYOferta(
        localId,
        {
          nombre: m.nombre,
          marcaId: marca?.id ?? null,
          marcaNueva: marca ? null : m.marca,
          categoriaId: categoria.id,
          modelo: null,
          gtin: null,
          atributos: m.atributos,
          contenido: m.contenido,
          unidadCodigo: m.unidadCodigo,
          tipoId: m.tipoId,
        },
        { codigoLocal: e.codigo, nombreOriginal: m.nombre, precio: m.precio, presentacion: null, cantidad: m.contenido, unidadCodigo: m.unidadCodigo, stock: true },
      );
    } catch (err) {
      rechazadasAMano.push({ codigo: e.codigo, motivo: err instanceof Error ? err.message : String(err) });
    }
  }
  return { localId, lineas: filas.length + elegidos.filter((x) => x.aMano).length, rechazadasAMano };
}

/** Clave única de un caso (hay dos con el mismo código a propósito y uno sin código). */
export function claveEscenario(e: EscenarioPrueba): string {
  return `${e.grupo}:${e.codigo}:${e.prueba}`;
}

// ---------------------------------------------------------------------------
// Informe
// ---------------------------------------------------------------------------

export type EtapaPrueba = 'rechazada_en_la_carga' | 'en_revision' | 'rechazada_en_revision' | 'en_consola' | 'en_consola_con_aviso' | 'afuera';

export const ETAPAS: Record<EtapaPrueba, { texto: string; color: string }> = {
  rechazada_en_la_carga: { texto: 'Rechazada en la carga', color: 'red' },
  en_revision: { texto: 'En la cola de revisión', color: 'blue' },
  rechazada_en_revision: { texto: 'Rechazada en la revisión', color: 'red' },
  en_consola: { texto: 'Le llega a la Consola', color: 'green' },
  en_consola_con_aviso: { texto: 'Le llega a la Consola con aviso', color: 'gold' },
  afuera: { texto: 'No le llega a la Consola', color: 'volcano' },
};

export interface LineaInforme {
  clave: string;
  codigo: string;
  escenario: EscenarioPrueba | null;
  /** Lo que cargó el local, en una línea. */
  cargado: string;
  etapa: EtapaPrueba;
  errores: Problema[];
  advertencias: Problema[];
  razones: Razon[];
  avisos: string[];
  /** Por qué no le llega a la Consola. */
  afuera: string | null;
  producto: string | null;
}

function textoFila(x: Record<string, string>): string {
  const partes = [
    x.nombre || '(sin nombre)',
    x.precio ? `$ ${x.precio}` : '(sin precio)',
    x.marca && `marca ${x.marca}`,
    x.ean && `EAN ${x.ean}`,
    (x.cantidad || x.unidad) && `${x.cantidad} ${x.unidad}`.trim(),
    x.categoria && `categoría «${x.categoria}»`,
    x.stock && `stock «${x.stock}»`,
  ];
  return partes.filter(Boolean).join(' · ');
}

function escenarioDeFila(codigo: string, datos: Record<string, string>): EscenarioPrueba | null {
  return (
    ESCENARIOS.find((e) => e.fila && e.codigo === codigo && (e.fila.nombre ?? '') === (datos.nombre ?? '')) ??
    ESCENARIOS.find((e) => e.fila && e.codigo === codigo) ??
    null
  );
}

export function informePruebas(): Promise<LineaInforme[]> {
  const d = obtenerDatos();
  const local = localDePruebas(d);
  if (!local) return Promise.resolve([]);
  const catalogo = catalogoParaConsola(d);
  const enConsola = new Map(catalogo.locales.flatMap((l) => l.ofertas).map((o) => [o.id, o]));
  const excluidas = new Map(catalogo.excluidas.map((e) => [e.ofertaId, e]));

  const estadoDeOferta = (ofertaId: Id): Pick<LineaInforme, 'etapa' | 'razones' | 'avisos' | 'afuera' | 'producto'> => {
    const oferta = d.ofertas.find((o) => o.id === ofertaId)!;
    const sugerencias = d.sugerencias.filter((s) => s.ofertaId === ofertaId && s.estado !== 'reemplazada');
    const pendiente = sugerencias.find((s) => s.estado === 'pendiente');
    const producto = oferta.productoId ? (d.productos.find((p) => p.id === oferta.productoId)?.nombre ?? null) : null;
    const base = { razones: [] as Razon[], avisos: [] as string[], afuera: null as string | null, producto };
    if (pendiente) return { ...base, etapa: 'en_revision', razones: razonesDeRevision(d, pendiente, oferta) };
    if (!oferta.productoId && sugerencias.some((s) => s.estado === 'rechazada')) return { ...base, etapa: 'rechazada_en_revision' };
    const enviada = enConsola.get(idOfertaConsola(ofertaId));
    if (enviada) return { ...base, etapa: enviada.avisos?.length ? 'en_consola_con_aviso' : 'en_consola', avisos: enviada.avisos ?? [] };
    return { ...base, etapa: 'afuera', afuera: excluidas.get(ofertaId)?.detalle ?? 'No le llega a la Consola.' };
  };

  const lineas: LineaInforme[] = [];
  const importacion = d.importaciones.filter((i) => i.localId === local.id).sort((a, b) => b.id - a.id)[0];
  if (importacion) {
    for (const fila of d.filasImportacion.filter((x) => x.importacionId === importacion.id).sort((a, b) => a.numeroFila - b.numeroFila)) {
      const codigo = fila.datos.codigo ?? '';
      const comun = {
        clave: `fila-${fila.id}`,
        codigo,
        escenario: escenarioDeFila(codigo, fila.datos),
        cargado: textoFila(fila.datos),
        errores: fila.errores,
        advertencias: fila.advertencias,
      };
      if (!fila.ofertaId) lineas.push({ ...comun, etapa: 'rechazada_en_la_carga', razones: [], avisos: [], afuera: null, producto: null });
      else lineas.push({ ...comun, ...estadoDeOferta(fila.ofertaId) });
    }
  }
  for (const oferta of d.ofertas.filter((o) => o.localId === local.id && o.importacionId === null)) {
    const escenario = ESCENARIOS.find((e) => e.aMano && e.codigo === oferta.codigoLocal) ?? null;
    lineas.push({
      clave: `oferta-${oferta.id}`,
      codigo: oferta.codigoLocal,
      escenario,
      cargado: `${oferta.nombreOriginal} · $ ${oferta.precio} · cargado a mano`,
      errores: [],
      advertencias: [],
      ...estadoDeOferta(oferta.id),
    });
  }
  return Promise.resolve(lineas);
}
