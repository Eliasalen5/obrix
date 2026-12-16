import { completarGtin } from '../dominio/gtin';
import { proponerParaOferta } from '../dominio/emparejamiento';
import { precioPorUnidadBase, UNIDADES } from '../dominio/unidades';
import type { Datos, Local, Marca, Oferta, Producto, Sinonimo } from '../dominio/tipos';
import { construirTipos } from '../dominio/tipificar';
import { motor } from '../motor';
import { construirCategorias } from './categorias';
import { agregarLocalesDemo } from './demo';
import { ATRIBUTOS_FIJOS, CATEGORIA_DE_TIPO } from './tipos';
import { MARCAS_SEMILLA, PRODUCTOS_SEMILLA, type DefProducto } from './productos';

export const VERSION_DATOS = 2;

/** Generador pseudoaleatorio con semilla fija: los datos de prueba salen siempre iguales. */
function aleatorio(semilla: number) {
  let s = semilla;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FECHA_BASE = Date.parse('2026-12-14T09:00:00-03:00');
const haceDias = (dias: number) => new Date(FECHA_BASE - dias * 86400000).toISOString();

export const SINONIMOS_SEMILLA: Array<Omit<Sinonimo, 'id'>> = [
  { termino: 'taco', equivaleA: 'tarugo', tipo: 'generico' },
  { termino: 'taco fisher', equivaleA: 'tarugo', tipo: 'marca_como_generico' },
  { termino: 'fisher', equivaleA: 'tarugo', tipo: 'marca_como_generico' },
  { termino: 'broca', equivaleA: 'mecha', tipo: 'generico' },
  { termino: 'durlock', equivaleA: 'placa de yeso', tipo: 'marca_como_generico' },
  { termino: 'placa durlock', equivaleA: 'placa de yeso', tipo: 'marca_como_generico' },
  { termino: 'thinner', equivaleA: 'diluyente', tipo: 'generico' },
  { termino: 'tiner', equivaleA: 'thinner', tipo: 'generico' },
  { termino: 'caño', equivaleA: 'tubo', tipo: 'generico' },
  { termino: 'tubo', equivaleA: 'caño', tipo: 'generico' },
  { termino: 'plasticor', equivaleA: 'cemento de albañilería', tipo: 'marca_como_generico' },
  { termino: 'membrana líquida', equivaleA: 'impermeabilizante', tipo: 'generico' },
  { termino: 'látex', equivaleA: 'pintura látex', tipo: 'generico' },
  { termino: 'llave francesa', equivaleA: 'llave ajustable', tipo: 'generico' },
  { termino: 'sintético', equivaleA: 'esmalte sintético', tipo: 'generico' },
  { termino: 'chapa acanalada', equivaleA: 'chapa sinusoidal', tipo: 'generico' },
  { termino: 'metro', equivaleA: 'cinta métrica', tipo: 'generico' },
];

const LOCALES: Array<Omit<Local, 'id' | 'mapeoExcel'> & { prefijo: string; factor: number; pesos: Record<string, number> }> = [
  {
    nombre: 'Ferretería El Tornillo',
    direccion: 'Av. Illia 2450',
    localidad: 'San Justo',
    telefono: '11 4651-0000',
    prefijo: 'FER',
    factor: 1,
    pesos: { Ferretería: 1, Pinturería: 0.6, 'Corralón y materiales': 0.25 },
    lat: -34.6835,
    lng: -58.5603,
  },
  {
    nombre: 'Pinturería Color Sur',
    direccion: 'Av. Rivadavia 13800',
    localidad: 'Ramos Mejía',
    telefono: '11 4656-0000',
    prefijo: 'PCS',
    factor: 1.04,
    pesos: { Pinturería: 1, Ferretería: 0.55, 'Corralón y materiales': 0.3 },
    lat: -34.6416,
    lng: -58.565,
  },
  {
    nombre: 'Corralón Los Andes',
    direccion: 'Av. Rivadavia 18500',
    localidad: 'Morón',
    telefono: '11 4627-0000',
    prefijo: 'CLA',
    factor: 0.97,
    pesos: { 'Corralón y materiales': 1, Ferretería: 0.5, Pinturería: 0.45 },
    lat: -34.651,
    lng: -58.619,
  },
];

/** Productos que están en los tres locales para poder probar la comparación. */
const EN_TODOS = ['Tarugo nylon 8 mm con tope', 'Látex interior mate blanco 20 L', 'Cemento portland CPC40 bolsa 50 kg'];

function presentacionPara(p: DefProducto): string {
  switch (p.unidad) {
    case 'C62':
      return p.contenido > 1 ? 'Caja' : 'Unidad';
    case 'KGM':
      return p.contenido >= 10 ? 'Bolsa' : p.contenido === 1 ? 'Por kg' : 'Envase';
    case 'LTR':
      return p.contenido >= 10 ? 'Balde' : 'Lata';
    case 'MTR':
      return p.contenido > 1 ? 'Rollo' : 'Por metro';
    case 'MTQ':
      return p.contenido < 1 ? 'Bolsón' : 'A granel';
    case 'MTK':
      return p.contenido > 5 ? 'Rollo' : 'Caja';
    default:
      return 'Unidad';
  }
}

function nombreSegunLocal(indiceLocal: number, p: DefProducto): string {
  const marca = p.marca ?? '';
  if (indiceLocal === 0) return `${p.nombre} ${marca}`.trim().toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (indiceLocal === 1) return `${marca} ${p.nombre.charAt(0).toLowerCase()}${p.nombre.slice(1)}`.trim();
  return p.alias ?? p.nombre.toLowerCase();
}

export interface OpcionesSemilla {
  /** Suma los 8 locales de prueba de la Consola (sí por defecto). Las pruebas del buscador los dejan afuera. */
  localesConsola?: boolean;
}

export function crearDatosSemilla({ localesConsola = true }: OpcionesSemilla = {}): Datos {
  const { categorias, atributos } = construirCategorias();
  const tipos = construirTipos(categorias, CATEGORIA_DE_TIPO, ATRIBUTOS_FIJOS);
  const tipoDe = new Map(tipos.map((t) => [t.id, t]));
  const O = motor();
  /** Tipo de la Consola de un producto de la semilla: el que propone el normalizador, si cae en la misma categoría. */
  const tipoSeguro = (nombre: string, categoriaId: number): string | null => {
    const r = O.normalizar.normalizarProducto(nombre);
    const t = r.confianza !== 'baja' && r.tipoId ? tipoDe.get(r.tipoId) : undefined;
    return t && t.categoriaId === categoriaId ? t.id : null;
  };
  const marcas: Marca[] = MARCAS_SEMILLA.map((m, i) => ({ id: i + 1, nombre: m.nombre, alias: m.alias }));
  const idCategoria = new Map(categorias.filter((c) => c.nivel === 3).map((c) => [c.nombre, c.id]));
  const idMarca = new Map(marcas.map((m) => [m.nombre, m.id]));
  const rubroDe = (nombreCategoria: string) => {
    const hoja = categorias.find((c) => c.nombre === nombreCategoria && c.nivel === 3)!;
    const familia = categorias.find((c) => c.id === hoja.padreId)!;
    return categorias.find((c) => c.id === familia.padreId)!.nombre;
  };

  const productos: Producto[] = PRODUCTOS_SEMILLA.map((p, i) => {
    const categoriaId = idCategoria.get(p.categoria);
    if (!categoriaId) throw new Error(`Categoría inexistente en la semilla: ${p.categoria}`);
    return {
      id: i + 1,
      nombre: p.nombre,
      marcaId: p.marca ? idMarca.get(p.marca)! : null,
      categoriaId,
      modelo: null,
      gtin: p.conGtin ? completarGtin(`7790${String(10000000 + (((i + 1) * 7919) % 90000000)).padStart(8, '0')}`) : null,
      tipoId: tipoSeguro(p.nombre, categoriaId),
      atributos: p.atributos,
      contenido: p.contenido,
      unidadCodigo: p.unidad,
      estado: 'aprobado',
      textosAlternativos: p.alias ? [p.alias] : [],
      creadoPorLocalId: null,
      createdAt: haceDias(30),
      revisadoAt: haceDias(30),
    };
  });

  const locales: Local[] = LOCALES.map((l, i) => ({
    id: i + 1,
    nombre: l.nombre,
    direccion: l.direccion,
    localidad: l.localidad,
    telefono: l.telefono,
    mapeoExcel: null,
    lat: l.lat,
    lng: l.lng,
  }));

  const ofertas: Oferta[] = [];
  LOCALES.forEach((local, li) => {
    const azar = aleatorio(1000 + li);
    const elegidos = PRODUCTOS_SEMILLA.map((p, i) => ({
      p,
      i,
      peso:
        EN_TODOS.includes(p.nombre) && (p.marca === 'Fischer' || p.marca === 'Alba' || p.marca === 'Loma Negra')
          ? 99
          : (local.pesos[rubroDe(p.categoria)] ?? 0.3) * azar(),
    }))
      .sort((a, b) => b.peso - a.peso)
      .slice(0, 50)
      .sort((a, b) => a.i - b.i);
    elegidos.forEach(({ p, i }, n) => {
      const precio = Math.round((p.precio * local.factor * (0.9 + azar() * 0.2)) / 10) * 10;
      ofertas.push({
        id: ofertas.length + 1,
        localId: li + 1,
        productoId: i + 1,
        codigoLocal: `${local.prefijo}-${String(n + 1).padStart(5, '0')}`,
        nombreOriginal: nombreSegunLocal(li, p),
        marcaTexto: p.marca,
        gtin: productos[i].gtin,
        presentacion: presentacionPara(p),
        descripcion: null,
        categoriaTexto: null,
        precio,
        precioAnterior: null,
        cantidad: p.contenido,
        unidadCodigo: p.unidad,
        precioUnidadBase: precioPorUnidadBase(precio, p.contenido, p.unidad),
        stock: null,
        estadoEmparejamiento: 'revisado',
        enUltimaLista: true,
        importacionId: null,
        actualizadoAt: haceDias(Math.floor(azar() * 20)),
        createdAt: haceDias(30),
      });
    });
  });

  const datos: Datos = {
    version: VERSION_DATOS,
    unidades: UNIDADES,
    locales,
    marcas,
    categorias,
    atributos,
    tipos,
    productos,
    ofertas,
    importaciones: [],
    filasImportacion: [],
    sinonimos: SINONIMOS_SEMILLA.map((s, i) => ({ id: i + 1, ...s })),
    sugerencias: [],
    secuencias: {},
  };

  // Un producto nuevo cargado a mano por la ferretería, todavía sin revisar
  const selladores = categorias.find((c) => c.nombre === 'Selladores acrílicos')!;
  const provisorio: Producto = {
    id: productos.length + 1,
    nombre: 'Sellador acrílico blanco 450 g',
    marcaId: null,
    categoriaId: selladores.id,
    modelo: null,
    gtin: null,
    tipoId: null,
    atributos: { uso: 'interior' },
    contenido: 450,
    unidadCodigo: 'GRM',
    estado: 'provisorio',
    textosAlternativos: [],
    creadoPorLocalId: 1,
    createdAt: haceDias(1),
    revisadoAt: null,
  };
  datos.productos.push(provisorio);
  const ofertaProvisoria: Oferta = {
    ...ofertas[0],
    id: ofertas.length + 1,
    localId: 1,
    productoId: provisorio.id,
    codigoLocal: 'FER-00900',
    nombreOriginal: 'SELLADOR ACRILICO BLANCO 450 G',
    marcaTexto: null,
    gtin: null,
    presentacion: 'Pomo',
    precio: 6200,
    cantidad: 450,
    unidadCodigo: 'GRM',
    precioUnidadBase: precioPorUnidadBase(6200, 450, 'GRM'),
    estadoEmparejamiento: 'propuesto',
    actualizadoAt: haceDias(1),
    createdAt: haceDias(1),
  };
  datos.ofertas.push(ofertaProvisoria);

  // Ofertas que llegaron sin producto, para que la cola de revisión tenga trabajo
  const pendientes: Array<Partial<Oferta> & Pick<Oferta, 'nombreOriginal' | 'precio' | 'cantidad' | 'unidadCodigo'>> = [
    {
      nombreOriginal: 'LATEX INT. MATE BLANCO ALBA 20L',
      marcaTexto: 'Alba',
      precio: 121500,
      cantidad: 20,
      unidadCodigo: 'LTR',
      presentacion: 'Balde',
    },
    {
      nombreOriginal: 'Membrana liquida techos x 20 kg',
      marcaTexto: 'Plavicon',
      gtin: productos.find((p) => p.nombre.startsWith('Membrana líquida para techos blanca 20'))!.gtin,
      precio: 95500,
      cantidad: 20,
      unidadCodigo: 'KGM',
      presentacion: 'Balde',
    },
    { nombreOriginal: 'Taco nylon 10 mm x 50', precio: 2900, cantidad: 50, unidadCodigo: 'C62', presentacion: 'Bolsa' },
    {
      nombreOriginal: 'Ladrillo hueco 8x18x33',
      precio: 780,
      cantidad: 1,
      unidadCodigo: 'C62',
      presentacion: 'Unidad',
      categoriaTexto: 'Ladrillos',
    },
    {
      nombreOriginal: 'Cemento Avellaneda x 50 kg',
      marcaTexto: 'Avellaneda',
      precio: 13100,
      cantidad: 50,
      unidadCodigo: 'KGM',
      presentacion: 'Bolsa',
    },
    {
      nombreOriginal: 'Pegamento porcelanato Klaukol 30 kg',
      marcaTexto: 'Klaukol',
      precio: 16900,
      cantidad: 30,
      unidadCodigo: 'KGM',
      presentacion: 'Bolsa',
      categoriaTexto: 'Pegamentos',
    },
  ];
  pendientes.forEach((p, n) => {
    const oferta: Oferta = {
      id: datos.ofertas.length + 1,
      localId: 3,
      productoId: null,
      codigoLocal: `CLA-${String(900 + n).padStart(5, '0')}`,
      marcaTexto: null,
      gtin: null,
      presentacion: null,
      descripcion: null,
      categoriaTexto: null,
      precioAnterior: null,
      precioUnidadBase: precioPorUnidadBase(p.precio, p.cantidad, p.unidadCodigo),
      stock: null,
      estadoEmparejamiento: 'propuesto',
      enUltimaLista: true,
      importacionId: null,
      actualizadoAt: haceDias(0),
      createdAt: haceDias(0),
      ...p,
    };
    datos.ofertas.push(oferta);
  });

  // Los 8 locales de prueba de la Consola, con sus listas pasadas por el normalizador
  if (localesConsola) agregarLocalesDemo(datos, haceDias(0));

  // Propuestas para todo lo que espera revisión
  for (const oferta of datos.ofertas.filter((o) => o.estadoEmparejamiento === 'propuesto')) {
    const calc = proponerParaOferta(datos, oferta);
    const esProvisorio = oferta.productoId != null;
    datos.sugerencias.push({
      id: datos.sugerencias.length + 1,
      ofertaId: oferta.id,
      tipo: esProvisorio ? 'producto_nuevo' : calc.tipo,
      origen: esProvisorio ? 'reglas' : calc.origen,
      propuesta: esProvisorio
        ? {
            ...calc.propuesta,
            productoId: oferta.productoId,
            categoriaId: provisorio.categoriaId,
            nombre: provisorio.nombre,
            atributos: provisorio.atributos,
            marcaId: null,
          }
        : calc.propuesta,
      confianza: esProvisorio ? 0.5 : calc.confianza,
      motivo: esProvisorio ? 'Producto nuevo cargado a mano por el local: hay que confirmar sus datos antes de compararlo.' : calc.motivo,
      estado: 'pendiente',
      revisadoPor: null,
      revisadoAt: null,
      createdAt: oferta.createdAt,
    });
  }

  datos.secuencias = {
    unidades: 0,
    locales: datos.locales.length,
    marcas: datos.marcas.length,
    categorias: datos.categorias.length,
    atributos: datos.atributos.length,
    productos: datos.productos.length,
    ofertas: datos.ofertas.length,
    importaciones: 0,
    filasImportacion: 0,
    sinonimos: datos.sinonimos.length,
    sugerencias: datos.sugerencias.length,
  };
  return datos;
}
