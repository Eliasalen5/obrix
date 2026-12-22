import type { Atributo, Categoria, TipoAtributo } from '../dominio/tipos';

// Árbol Rubro > Familia > Categoría con los 7 rubros de la Consola, y los atributos de cada familia.
// Se edita después desde Revisión > Catálogo y categorías.

interface DefAtributo {
  clave: string;
  nombre: string;
  tipo: TipoAtributo;
  unidad?: string;
  valores?: string[];
  obligatorio?: boolean;
  filtrable?: boolean;
  comparacion?: boolean;
}

interface DefFamilia {
  nombre: string;
  categorias: string[];
  atributos: DefAtributo[];
  /** Atributos propios de una categoría puntual (se suman a los de la familia). */
  porCategoria?: Record<string, DefAtributo[]>;
}

interface DefRubro {
  nombre: string;
  familias: DefFamilia[];
}

const lista = (valores: string[]) => ({ tipo: 'lista' as const, valores });

export const ARBOL: DefRubro[] = [
  {
    nombre: 'Corralón y materiales',
    familias: [
      {
        nombre: 'Aglomerantes',
        categorias: ['Cemento', 'Cal', 'Cemento de albañilería', 'Pegamento cerámico', 'Revoques premezclados', 'Morteros especiales'],
        atributos: [
          { clave: 'tipo', nombre: 'Tipo', tipo: 'texto', filtrable: true, comparacion: true },
          { clave: 'uso', nombre: 'Uso', tipo: 'texto' },
        ],
      },
      {
        nombre: 'Áridos',
        categorias: ['Arena', 'Piedra', 'Granza', 'Cascote'],
        atributos: [
          { clave: 'tipo', nombre: 'Tipo', tipo: 'texto', filtrable: true, comparacion: true },
          { clave: 'granulometria', nombre: 'Granulometría', tipo: 'texto' },
          { clave: 'presentacion', nombre: 'Presentación', ...lista(['bolsa', 'm³ a granel']), filtrable: true },
        ],
      },
      {
        nombre: 'Mampostería',
        categorias: ['Ladrillos comunes', 'Ladrillos huecos', 'Bloques', 'Ladrillos refractarios'],
        atributos: [
          { clave: 'medidas_cm', nombre: 'Medidas', tipo: 'texto', filtrable: true, comparacion: true },
          { clave: 'portante', nombre: 'Portante', tipo: 'booleano', filtrable: true, comparacion: true },
          { clave: 'material', nombre: 'Material', ...lista(['cerámico', 'hormigón', 'cal']), filtrable: true },
        ],
      },
      {
        nombre: 'Hierro',
        categorias: ['Barras', 'Mallas', 'Alambre'],
        atributos: [
          { clave: 'diametro_mm', nombre: 'Diámetro', tipo: 'numero', unidad: 'mm', filtrable: true, comparacion: true },
          { clave: 'largo_m', nombre: 'Largo', tipo: 'numero', unidad: 'm', filtrable: true },
          { clave: 'tipo_acero', nombre: 'Tipo de acero', tipo: 'texto', filtrable: true },
          { clave: 'medida_malla', nombre: 'Medida de malla', tipo: 'texto', filtrable: true },
        ],
      },
      {
        nombre: 'Construcción en seco',
        categorias: ['Placas de yeso', 'Perfiles', 'Masillas y cintas'],
        atributos: [
          { clave: 'espesor_mm', nombre: 'Espesor', tipo: 'numero', unidad: 'mm', filtrable: true, comparacion: true },
          { clave: 'medidas', nombre: 'Medidas', tipo: 'texto' },
          {
            clave: 'tipo',
            nombre: 'Tipo',
            ...lista(['estándar', 'resistente a la humedad', 'resistente al fuego']),
            filtrable: true,
            comparacion: true,
          },
          { clave: 'ancho_perfil_mm', nombre: 'Ancho de perfil', tipo: 'numero', unidad: 'mm', filtrable: true },
        ],
      },
      {
        nombre: 'Impermeabilizantes',
        categorias: ['Membranas líquidas', 'Selladores', 'Hidrófugos', 'Imprimaciones asfálticas'],
        atributos: [
          { clave: 'superficie', nombre: 'Superficie', ...lista(['techos', 'muros', 'terrazas']), filtrable: true },
          { clave: 'transitable', nombre: 'Transitable', tipo: 'booleano', filtrable: true, comparacion: true },
          { clave: 'color', nombre: 'Color', tipo: 'texto', filtrable: true, comparacion: true },
          { clave: 'rendimiento_m2_l', nombre: 'Rendimiento', tipo: 'numero', unidad: 'm²/L' },
        ],
      },
      {
        nombre: 'Techos e impermeabilización',
        categorias: ['Chapas', 'Membranas en rollo', 'Aislantes'],
        atributos: [
          { clave: 'tipo', nombre: 'Tipo', tipo: 'texto', filtrable: true, comparacion: true },
          { clave: 'calibre', nombre: 'Calibre', tipo: 'numero', filtrable: true },
          { clave: 'largo_m', nombre: 'Largo', tipo: 'numero', unidad: 'm', filtrable: true },
          { clave: 'espesor_mm', nombre: 'Espesor', tipo: 'numero', unidad: 'mm', filtrable: true, comparacion: true },
          { clave: 'con_aluminio', nombre: 'Con aluminio', tipo: 'booleano', filtrable: true, comparacion: true },
        ],
      },
    ],
  },
  {
    nombre: 'Pinturería',
    familias: [
      {
        nombre: 'Pinturas',
        categorias: ['Látex interior', 'Látex exterior', 'Esmaltes', 'Barnices', 'Antióxidos', 'Fondos y fijadores', 'Látex para cielorraso'],
        atributos: [
          { clave: 'superficie', nombre: 'Superficie', ...lista(['mampostería', 'madera', 'metal', 'multisuperficie']), filtrable: true },
          { clave: 'base', nombre: 'Base', ...lista(['agua', 'solvente']), filtrable: true },
          {
            clave: 'terminacion',
            nombre: 'Terminación',
            ...lista(['mate', 'satinado', 'brillante']),
            obligatorio: true,
            filtrable: true,
            comparacion: true,
          },
          { clave: 'color', nombre: 'Color', tipo: 'texto', obligatorio: true, filtrable: true, comparacion: true },
          { clave: 'rendimiento_m2_l', nombre: 'Rendimiento', tipo: 'numero', unidad: 'm²/L' },
          { clave: 'secado_h', nombre: 'Secado', tipo: 'numero', unidad: 'h' },
        ],
      },
      {
        nombre: 'Preparación',
        categorias: ['Enduidos', 'Masillas', 'Selladores acrílicos'],
        atributos: [{ clave: 'uso', nombre: 'Uso', ...lista(['interior', 'exterior']), filtrable: true, comparacion: true }],
      },
      {
        nombre: 'Solventes',
        categorias: ['Aguarrás', 'Thinner', 'Diluyentes'],
        atributos: [{ clave: 'tipo', nombre: 'Tipo', tipo: 'texto', filtrable: true }],
      },
      {
        nombre: 'Accesorios de pintura',
        categorias: ['Rodillos', 'Pinceles', 'Cintas de enmascarar', 'Bandejas', 'Espátulas', 'Cobertores'],
        atributos: [
          { clave: 'ancho_cm', nombre: 'Ancho', tipo: 'numero', unidad: 'cm', filtrable: true, comparacion: true },
          { clave: 'material', nombre: 'Material', tipo: 'texto', filtrable: true },
          { clave: 'largo_m', nombre: 'Largo', tipo: 'numero', unidad: 'm' },
        ],
      },
    ],
  },
  {
    nombre: 'Ferretería',
    familias: [
      {
        nombre: 'Fijaciones',
        categorias: ['Tornillos', 'Tarugos', 'Clavos', 'Bulones y tuercas', 'Arandelas', 'Abrazaderas'],
        atributos: [
          { clave: 'diametro_mm', nombre: 'Diámetro', tipo: 'numero', unidad: 'mm', obligatorio: true, filtrable: true, comparacion: true },
          { clave: 'largo_mm', nombre: 'Largo', tipo: 'numero', unidad: 'mm', filtrable: true, comparacion: true },
          {
            clave: 'material',
            nombre: 'Material',
            ...lista(['acero', 'acero zincado', 'acero inoxidable', 'nylon', 'bronce']),
            filtrable: true,
          },
        ],
        porCategoria: {
          Tornillos: [
            {
              clave: 'tipo',
              nombre: 'Tipo',
              ...lista(['madera', 'chapa', 'autoperforante', 'placa de yeso']),
              filtrable: true,
              comparacion: true,
            },
            { clave: 'cabeza', nombre: 'Cabeza', ...lista(['fresada', 'tanque', 'hexagonal', 'trompeta']), filtrable: true },
          ],
          Tarugos: [
            {
              clave: 'uso',
              nombre: 'Uso',
              ...lista(['hormigón', 'ladrillo macizo', 'ladrillo hueco', 'placa de yeso', 'universal']),
              filtrable: true,
            },
          ],
        },
      },
      {
        nombre: 'Herramientas manuales',
        categorias: ['Martillos', 'Destornilladores', 'Llaves', 'Pinzas', 'Cintas métricas', 'Herramientas de albañilería', 'Niveles'],
        atributos: [
          {
            clave: 'tipo_punta',
            nombre: 'Tipo de punta',
            ...lista(['plana', 'phillips', 'torx', 'combinada', 'fija', 'ajustable']),
            filtrable: true,
          },
          { clave: 'medida', nombre: 'Medida', tipo: 'texto', filtrable: false },
          { clave: 'peso_g', nombre: 'Peso', tipo: 'numero', unidad: 'g' },
          { clave: 'largo_m', nombre: 'Largo', tipo: 'numero', unidad: 'm', filtrable: true, comparacion: true },
        ],
      },
      {
        nombre: 'Herramientas eléctricas',
        categorias: ['Taladros', 'Amoladoras', 'Atornilladores', 'Sierras'],
        atributos: [
          { clave: 'potencia_w', nombre: 'Potencia', tipo: 'numero', unidad: 'W', filtrable: true },
          { clave: 'alimentacion', nombre: 'Alimentación', ...lista(['cable', 'batería']), filtrable: true, comparacion: true },
          { clave: 'voltaje_v', nombre: 'Voltaje', tipo: 'numero', unidad: 'V' },
          { clave: 'diametro_mm', nombre: 'Disco o mandril', tipo: 'numero', unidad: 'mm', filtrable: true, comparacion: true },
          { clave: 'percutor', nombre: 'Percutor', tipo: 'booleano', filtrable: true },
        ],
      },
      {
        nombre: 'Accesorios y consumibles',
        categorias: ['Mechas', 'Discos', 'Lijas', 'Hojas de sierra'],
        atributos: [
          {
            clave: 'material_trabajo',
            nombre: 'Material a trabajar',
            ...lista(['madera', 'metal', 'hormigón', 'universal']),
            filtrable: true,
            comparacion: true,
          },
          { clave: 'diametro_mm', nombre: 'Diámetro', tipo: 'numero', unidad: 'mm', filtrable: true, comparacion: true },
          { clave: 'largo_mm', nombre: 'Largo', tipo: 'numero', unidad: 'mm' },
          { clave: 'grano', nombre: 'Grano', tipo: 'numero', filtrable: true },
          { clave: 'tipo', nombre: 'Tipo', ...lista(['corte', 'desbaste', 'flap']), filtrable: true },
        ],
      },
      {
        nombre: 'Cerrajería y herrajes',
        categorias: ['Cerraduras', 'Candados', 'Bisagras', 'Manijas'],
        atributos: [
          { clave: 'tipo', nombre: 'Tipo', tipo: 'texto', filtrable: true },
          { clave: 'medida_mm', nombre: 'Medida', tipo: 'numero', unidad: 'mm', filtrable: true, comparacion: true },
          { clave: 'material', nombre: 'Material', ...lista(['bronce', 'acero', 'hierro', 'aluminio']), filtrable: true },
        ],
      },
      {
        nombre: 'Selladores y adhesivos',
        categorias: ['Siliconas', 'Espumas de poliuretano'],
        atributos: [{ clave: 'tipo', nombre: 'Tipo', tipo: 'texto', filtrable: true }],
      },
      {
        nombre: 'Seguridad',
        categorias: ['Guantes'],
        atributos: [{ clave: 'tipo', nombre: 'Tipo', tipo: 'texto', filtrable: true }],
      },
      {
        nombre: 'Parrillas',
        categorias: ['Parrillas y braseros'],
        atributos: [{ clave: 'medidas', nombre: 'Medidas', tipo: 'texto', filtrable: true }],
      },
    ],
  },
  {
    nombre: 'Sanitarios y plomería',
    familias: [
      {
        nombre: 'Agua',
        categorias: ['Caños', 'Conexiones', 'Llaves de paso', 'Griferías', 'Selladores para plomería', 'Flexibles'],
        atributos: [
          {
            clave: 'material',
            nombre: 'Material',
            ...lista(['termofusión', 'PVC', 'polipropileno', 'bronce', 'epoxi']),
            filtrable: true,
            comparacion: true,
          },
          { clave: 'diametro', nombre: 'Diámetro', tipo: 'texto', filtrable: true, comparacion: true },
          { clave: 'tipo_pieza', nombre: 'Tipo de pieza', tipo: 'texto', filtrable: true },
        ],
      },
      {
        nombre: 'Gas',
        categorias: ['Llaves de gas', 'Conexiones para gas', 'Reguladores'],
        atributos: [{ clave: 'diametro', nombre: 'Medida', tipo: 'texto', filtrable: true }],
      },
      {
        nombre: 'Desagües',
        categorias: ['Caños de desagüe', 'Piletas de patio'],
        atributos: [{ clave: 'diametro_mm', nombre: 'Diámetro', tipo: 'numero', unidad: 'mm', filtrable: true, comparacion: true }],
      },
      {
        nombre: 'Artefactos',
        categorias: ['Inodoros y bidets', 'Lavatorios'],
        atributos: [{ clave: 'color', nombre: 'Color', tipo: 'texto', filtrable: true }],
      },
    ],
  },
  {
    nombre: 'Cerámicas y revestimientos',
    familias: [
      {
        nombre: 'Revestimientos',
        categorias: ['Cerámicos', 'Porcelanatos', 'Zócalos', 'Revestimientos de pared'],
        atributos: [
          { clave: 'formato_cm', nombre: 'Formato', tipo: 'texto', filtrable: true, comparacion: true },
          { clave: 'uso', nombre: 'Uso', ...lista(['piso', 'pared', 'piso y pared']), filtrable: true, comparacion: true },
          { clave: 'terminacion', nombre: 'Terminación', tipo: 'texto', filtrable: true },
          { clave: 'pei', nombre: 'Tránsito (PEI)', tipo: 'numero', filtrable: true },
        ],
      },
      {
        nombre: 'Colocación',
        categorias: ['Pastinas', 'Crucetas'],
        atributos: [{ clave: 'color', nombre: 'Color', tipo: 'texto', filtrable: true }, { clave: 'medida_mm', nombre: 'Medida', tipo: 'numero', unidad: 'mm', filtrable: true }],
      },
    ],
  },
  {
    nombre: 'Electricidad',
    familias: [
      {
        nombre: 'Instalación eléctrica',
        categorias: ['Cables', 'Llaves y tomas', 'Cajas', 'Caños corrugados'],
        atributos: [
          { clave: 'seccion_mm2', nombre: 'Sección', tipo: 'numero', unidad: 'mm²', filtrable: true, comparacion: true },
          {
            clave: 'tipo_cable',
            nombre: 'Tipo de cable',
            ...lista(['unipolar', 'bipolar', 'tipo taller', 'subterráneo']),
            filtrable: true,
            comparacion: true,
          },
          { clave: 'color', nombre: 'Color', tipo: 'texto', filtrable: true },
          { clave: 'norma_iram', nombre: 'Norma IRAM', tipo: 'booleano', filtrable: true },
          { clave: 'diametro_mm', nombre: 'Diámetro', tipo: 'numero', unidad: 'mm', filtrable: true },
        ],
      },
      {
        nombre: 'Protección',
        categorias: ['Térmicas y disyuntores', 'Tableros'],
        atributos: [{ clave: 'corriente_a', nombre: 'Corriente', tipo: 'numero', unidad: 'A', filtrable: true, comparacion: true }, { clave: 'polos', nombre: 'Polos', tipo: 'numero', filtrable: true }],
      },
      {
        nombre: 'Iluminación',
        categorias: ['Lámparas', 'Plafones', 'Portalámparas'],
        atributos: [{ clave: 'potencia_w', nombre: 'Potencia', tipo: 'numero', unidad: 'W', filtrable: true, comparacion: true }, { clave: 'color', nombre: 'Color', tipo: 'texto', filtrable: true }],
      },
      {
        nombre: 'Accesorios eléctricos',
        categorias: ['Cintas aisladoras', 'Borneras'],
        atributos: [{ clave: 'color', nombre: 'Color', tipo: 'texto', filtrable: true }],
      },
    ],
  },
  {
    nombre: 'Maderera',
    familias: [
      {
        nombre: 'Placas',
        categorias: ['Fenólicos', 'MDF'],
        atributos: [{ clave: 'espesor_mm', nombre: 'Espesor', tipo: 'numero', unidad: 'mm', filtrable: true, comparacion: true }, { clave: 'medidas', nombre: 'Medidas', tipo: 'texto' }],
      },
      {
        nombre: 'Maderas',
        categorias: ['Tirantes', 'Listones'],
        atributos: [{ clave: 'escuadria', nombre: 'Escuadría', tipo: 'texto', filtrable: true, comparacion: true }, { clave: 'largo_m', nombre: 'Largo', tipo: 'numero', unidad: 'm', filtrable: true }],
      },
    ],
  },
];

/** Convierte el árbol en filas de las tablas categorias y atributos. */
export function construirCategorias(): { categorias: Categoria[]; atributos: Atributo[] } {
  const categorias: Categoria[] = [];
  const atributos: Atributo[] = [];
  let idCat = 0;
  let idAtr = 0;
  const agregarAtributos = (categoriaId: number, defs: DefAtributo[]) => {
    defs.forEach((d, i) =>
      atributos.push({
        id: ++idAtr,
        categoriaId,
        clave: d.clave,
        nombre: d.nombre,
        tipo: d.tipo,
        unidad: d.unidad ?? null,
        valores: d.valores ?? null,
        obligatorio: d.obligatorio ?? false,
        filtrable: d.filtrable ?? false,
        claveComparacion: d.comparacion ?? false,
        orden: i,
      }),
    );
  };
  ARBOL.forEach((rubro, ir) => {
    const idRubro = ++idCat;
    categorias.push({ id: idRubro, nombre: rubro.nombre, padreId: null, nivel: 1, etimCodigo: null, orden: ir });
    rubro.familias.forEach((familia, ifam) => {
      const idFamilia = ++idCat;
      categorias.push({ id: idFamilia, nombre: familia.nombre, padreId: idRubro, nivel: 2, etimCodigo: null, orden: ifam });
      agregarAtributos(idFamilia, familia.atributos);
      familia.categorias.forEach((nombre, ic) => {
        const id = ++idCat;
        categorias.push({ id, nombre, padreId: idFamilia, nivel: 3, etimCodigo: null, orden: ic });
        const propios = familia.porCategoria?.[nombre];
        if (propios) agregarAtributos(id, propios);
      });
    });
  });
  return { categorias, atributos };
}
