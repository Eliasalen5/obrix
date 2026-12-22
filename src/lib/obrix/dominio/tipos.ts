// Tipos del dominio. Cada interfaz corresponde a una tabla de docs/esquema-destino.sql,
// con los nombres de campo en camelCase. Al pasar a una base de datos, estas son las filas.

export type Id = number;
export type FechaISO = string;

export type Dimension = 'conteo' | 'masa' | 'volumen' | 'longitud' | 'superficie';

export interface Unidad {
  codigo: string; // UN/CEFACT Rec. 20: C62, KGM, LTR...
  nombre: string;
  simbolo: string;
  dimension: Dimension;
  factorBase: number; // 1 de esta unidad = factorBase de la unidad base
  esBase: boolean;
}

export interface Local {
  id: Id;
  nombre: string;
  direccion: string;
  /** Zona del local (texto de ZONAS en src/lib/zonas.ts). La Consola lo recomienda a clientes de la misma zona. */
  zona: string;
  telefono: string;
  mapeoExcel: MapeoColumnas | null;
  /** Solo un local activo se recomienda y recibe pedidos. Sin dato (los de la semilla en memoria) cuenta como activo. */
  estado?: string;
}

export interface Marca {
  id: Id;
  nombre: string;
  alias: string[];
}

/**
 * Tipo genérico de la Consola (cemento portland, látex interior, tarugo de nylon...).
 * Es lo que el motor de la Consola sabe buscar y calcular. El id viene de la taxonomía
 * del motor y nunca se renombra: si deja de usarse, se marca inactivo.
 * Los datos de cálculo (densidad, presentaciones, desperdicio) siguen en el motor.
 */
export interface Tipo {
  id: string;
  nombre: string;
  rubro: string;
  familia: string;
  categoriaId: Id | null; // categoría del catálogo donde cae
  unidadBase: string; // símbolo del motor: u, kg, L, m, m², m³...
  atributosFijos: Atributos; // lo que el tipo ya dice (hierro_8: diametro_mm 8)
  activo: boolean;
}

export interface Categoria {
  id: Id;
  nombre: string;
  padreId: Id | null;
  nivel: 1 | 2 | 3; // rubro, familia, categoría
  etimCodigo: string | null;
  orden: number;
}

export type TipoAtributo = 'numero' | 'texto' | 'lista' | 'booleano';

export interface Atributo {
  id: Id;
  categoriaId: Id; // se hereda a las categorías hijas
  clave: string;
  nombre: string;
  tipo: TipoAtributo;
  unidad: string | null;
  valores: string[] | null;
  obligatorio: boolean;
  filtrable: boolean;
  claveComparacion: boolean;
  orden: number;
}

export type ValorAtributo = string | number | boolean;
export type Atributos = Record<string, ValorAtributo>;

export type EstadoProducto = 'provisorio' | 'aprobado';

export interface Producto {
  id: Id;
  nombre: string;
  marcaId: Id | null;
  categoriaId: Id;
  modelo: string | null;
  gtin: string | null;
  /** Tipo de la Consola. Sin tipo, el producto no le llega a la Consola. */
  tipoId: string | null;
  atributos: Atributos;
  contenido: number;
  unidadCodigo: string;
  estado: EstadoProducto;
  textosAlternativos: string[];
  creadoPorLocalId: Id | null;
  createdAt: FechaISO;
  revisadoAt: FechaISO | null;
}

export type EstadoEmparejamiento = 'pendiente' | 'propuesto' | 'revisado';

export interface Oferta {
  id: Id;
  localId: Id;
  productoId: Id | null;
  codigoLocal: string;
  nombreOriginal: string;
  marcaTexto: string | null;
  gtin: string | null;
  presentacion: string | null;
  descripcion: string | null;
  categoriaTexto: string | null;
  precio: number; // ARS con IVA incluido
  precioAnterior: number | null;
  cantidad: number;
  unidadCodigo: string;
  precioUnidadBase: number;
  /** true: hay; false: no hay; null: el local no lo dijo (la Consola lo acepta con aviso). */
  stock: boolean | null;
  /** Avisos de los controles que alguien revisó y dio por buenos (por su texto: si el dato cambia, el aviso vuelve). */
  avisosAceptados?: string[];
  estadoEmparejamiento: EstadoEmparejamiento;
  enUltimaLista: boolean;
  importacionId: Id | null;
  actualizadoAt: FechaISO;
  createdAt: FechaISO;
}

export type CampoImportacion =
  | 'codigo_local'
  | 'nombre'
  | 'precio'
  | 'marca'
  | 'gtin'
  | 'presentacion'
  | 'cantidad'
  | 'unidad'
  | 'categoria'
  | 'descripcion'
  | 'stock';

/** Campo de Obrix -> nombre de la columna del archivo del local. */
export type MapeoColumnas = Partial<Record<CampoImportacion, string>>;

export interface Importacion {
  id: Id;
  localId: Id;
  archivoNombre: string;
  createdAt: FechaISO;
  filasTotales: number;
  filasValidas: number;
  filasAdvertencia: number;
  filasError: number;
  ofertasNuevas: number;
  ofertasActualizadas: number;
  ofertasNoIncluidas: number;
  mapeo: MapeoColumnas;
}

export interface Problema {
  columna: string | null;
  mensaje: string;
}

export interface FilaImportacion {
  id: Id;
  importacionId: Id;
  numeroFila: number;
  datos: Record<string, string>;
  errores: Problema[];
  advertencias: Problema[];
  ofertaId: Id | null;
}

export interface Sinonimo {
  id: Id;
  termino: string;
  equivaleA: string;
  tipo: 'generico' | 'marca_como_generico';
}

export type TipoSugerencia = 'emparejamiento' | 'producto_nuevo';
export type OrigenSugerencia = 'gtin' | 'texto' | 'reglas' | 'ia';
export type EstadoSugerencia = 'pendiente' | 'aceptada' | 'editada' | 'rechazada' | 'reemplazada';

export interface Candidato {
  productoId: Id;
  similitud: number;
}

export interface PropuestaSugerencia {
  productoId: Id | null; // producto elegido (emparejamiento)
  candidatos: Candidato[];
  categoriaId: Id | null; // categoría propuesta (producto nuevo)
  marcaId: Id | null;
  atributos: Atributos;
  nombre: string | null; // nombre normalizado propuesto (producto nuevo)
  tipoId: string | null; // tipo de la Consola propuesto por el normalizador
  tipoConfianza: ConfianzaTipo | null;
  cantidad: number;
  unidadCodigo: string;
}

export type ConfianzaTipo = 'alta' | 'media' | 'baja';

export interface Sugerencia {
  id: Id;
  ofertaId: Id;
  tipo: TipoSugerencia;
  origen: OrigenSugerencia;
  propuesta: PropuestaSugerencia;
  confianza: number; // 0 a 1
  motivo: string;
  estado: EstadoSugerencia;
  revisadoPor: string | null;
  revisadoAt: FechaISO | null;
  createdAt: FechaISO;
}

/** Todas las "tablas" juntas: es lo que se guarda en el navegador. */
export interface Datos {
  version: number;
  unidades: Unidad[];
  locales: Local[];
  marcas: Marca[];
  categorias: Categoria[];
  atributos: Atributo[];
  tipos: Tipo[];
  productos: Producto[];
  ofertas: Oferta[];
  importaciones: Importacion[];
  filasImportacion: FilaImportacion[];
  sinonimos: Sinonimo[];
  sugerencias: Sugerencia[];
  secuencias: Record<string, number>;
}
