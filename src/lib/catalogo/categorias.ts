export type CategoriaMenu = {
  nombre: string;
  slug: string;
  img: string;
  subcategorias: string[];
};

export const CATEGORIAS: CategoriaMenu[] = [
  {
    nombre: "Ferreterías",
    slug: "ferreterias",
    img: "/ferreteria.jpg",
    subcategorias: [
      "Tornillería y fijaciones",
      "Herramientas manuales",
      "Cerraduras, candados y herrajes",
      "Adhesivos, selladores y abrasivos",
    ],
  },
  {
    nombre: "Corralones y materiales de construcción",
    slug: "corralones",
    img: "/corralones.png",
    subcategorias: [
      "Cementos, cales y adhesivos",
      "Arena, piedra y áridos",
      "Ladrillos, bloques y ladrillones",
      "Hierros, mallas y perfiles",
    ],
  },
  {
    nombre: "Pinturerías",
    slug: "pinturerias",
    img: "/pintura.jpg",
    subcategorias: [
      "Pinturas interiores y exteriores",
      "Esmaltes y barnices",
      "Impermeabilizantes y membranas líquidas",
      "Accesorios de pintura (rodillos, pinceles y bandejas)",
    ],
  },
  {
    nombre: "Casas de electricidad",
    slug: "electricidad",
    img: "/electricidad.webp",
    subcategorias: [
      "Cables y conductores",
      "Interruptores, tomacorrientes y fichas",
      "Tableros, térmicas y disyuntores",
      "Iluminación y lámparas",
    ],
  },
  {
    nombre: "Sanitarios, plomería y gas",
    slug: "sanitarios",
    img: "/sanitarios-plomeria.jpg",
    subcategorias: [
      "Griferías y accesorios",
      "Caños y conexiones",
      "Sanitarios y loza",
      "Válvulas, bombas y accesorios de agua",
    ],
  },
  {
    nombre: "Madereras y carpintería",
    slug: "madereras",
    img: "/madera-carpinteria.jpg",
    subcategorias: [
      "Maderas y tirantes",
      "Tableros MDF, melamina y aglomerados",
      "Terciados y fenólicos",
      "Molduras, machimbres y revestimientos",
    ],
  },
  {
    nombre: "Cerámicas, pisos y revestimientos",
    slug: "ceramicas",
    img: "/ceramicos.jpg",
    subcategorias: [
      "Cerámicos para pisos y paredes",
      "Porcelanatos",
      "Revestimientos decorativos",
      "Pastinas, adhesivos y niveladores",
    ],
  },
  {
    nombre: "Techos y zinguería",
    slug: "techos",
    img: "/techos-zingueria.jpg",
    subcategorias: [
      "Chapas y paneles para techos",
      "Canaletas y desagües pluviales",
      "Cumbreras, babetas y zinguería",
      "Aislantes térmicos e hidrófugos",
    ],
  },
  {
    nombre: "Aberturas y vidrierías",
    slug: "aberturas-y-vidrierias",
    img: "/aberturas-y-vidrierias.jpg",
    subcategorias: [
      "Vidrios comunes y float",
      "Vidrios templados y laminados",
      "Espejos",
      "Accesorios y herrajes para vidrio",
    ],
  },
  {
    nombre: "Máquinas, herramientas y equipos",
    slug: "maquinas",
    img: "/herramientas.jpg",
    subcategorias: [
      "Taladros y atornilladores",
      "Amoladoras y lijadoras",
      "Sierras y máquinas de corte",
      "Compresores y equipos eléctricos",
    ],
  },
];

/** Subcategorías de una categoría por su nombre canónico. */
export function subcategoriasDe(nombreCategoria: string): string[] {
  return (
    CATEGORIAS.find((categoria) => categoria.nombre === nombreCategoria)
      ?.subcategorias ?? []
  );
}

/**
 * Adónde lleva cada entrada del menú en /ofertas. El menú usa nombres más amplios que el árbol del
 * catálogo: donde hay una categoría equivalente va su dirección; donde no, una búsqueda.
 */
const DESTINOS: Record<string, string> = {
  "Ferreterías": "/ferreteria",
  "Tornillería y fijaciones": "/ferreteria/fijaciones",
  "Herramientas manuales": "/ferreteria/herramientas-manuales",
  "Cerraduras, candados y herrajes": "/ferreteria/cerrajeria-y-herrajes",
  "Adhesivos, selladores y abrasivos": "/ferreteria/selladores-y-adhesivos",

  "Corralones y materiales de construcción": "/corralon-y-materiales",
  "Cementos, cales y adhesivos": "/corralon-y-materiales/aglomerantes",
  "Arena, piedra y áridos": "/corralon-y-materiales/aridos",
  "Ladrillos, bloques y ladrillones": "/corralon-y-materiales/mamposteria",
  "Hierros, mallas y perfiles": "/corralon-y-materiales/hierro",

  "Pinturerías": "/pintureria",
  "Pinturas interiores y exteriores": "/pintureria/pinturas",
  "Esmaltes y barnices": "/pintureria/pinturas/esmaltes",
  "Impermeabilizantes y membranas líquidas": "/corralon-y-materiales/impermeabilizantes",
  "Accesorios de pintura (rodillos, pinceles y bandejas)": "/pintureria/accesorios-de-pintura",

  "Casas de electricidad": "/electricidad",
  "Cables y conductores": "/electricidad/instalacion-electrica/cables",
  "Interruptores, tomacorrientes y fichas": "/electricidad/instalacion-electrica/llaves-y-tomas",
  "Tableros, térmicas y disyuntores": "/electricidad/proteccion",
  "Iluminación y lámparas": "/electricidad/iluminacion",

  "Sanitarios, plomería y gas": "/sanitarios-y-plomeria",
  "Griferías y accesorios": "/sanitarios-y-plomeria/agua/griferias",
  "Caños y conexiones": "/sanitarios-y-plomeria/agua",
  "Sanitarios y loza": "/sanitarios-y-plomeria/artefactos",
  "Válvulas, bombas y accesorios de agua": "/sanitarios-y-plomeria/agua/llaves-de-paso",

  "Madereras y carpintería": "/maderera",
  "Maderas y tirantes": "/maderera/maderas",
  "Tableros MDF, melamina y aglomerados": "/maderera/placas/mdf",
  "Terciados y fenólicos": "/maderera/placas/fenolicos",
  "Molduras, machimbres y revestimientos": "?q=machimbre",

  "Cerámicas, pisos y revestimientos": "/ceramicas-y-revestimientos",
  "Cerámicos para pisos y paredes": "/ceramicas-y-revestimientos/revestimientos/ceramicos",
  "Porcelanatos": "/ceramicas-y-revestimientos/revestimientos/porcelanatos",
  "Revestimientos decorativos": "/ceramicas-y-revestimientos/revestimientos/revestimientos-de-pared",
  "Pastinas, adhesivos y niveladores": "/ceramicas-y-revestimientos/colocacion",

  "Techos y zinguería": "/corralon-y-materiales/techos-e-impermeabilizacion",
  "Chapas y paneles para techos": "/corralon-y-materiales/techos-e-impermeabilizacion/chapas",
  "Canaletas y desagües pluviales": "?q=canaleta",
  "Cumbreras, babetas y zinguería": "?q=cumbrera",
  "Aislantes térmicos e hidrófugos": "/corralon-y-materiales/techos-e-impermeabilizacion/aislantes",

  "Aberturas y vidrierías": "?q=vidrio",
  "Vidrios comunes y float": "?q=vidrio",
  "Vidrios templados y laminados": "?q=vidrio+templado",
  "Espejos": "?q=espejo",
  "Accesorios y herrajes para vidrio": "?q=herraje+vidrio",

  "Máquinas, herramientas y equipos": "/ferreteria/herramientas-electricas",
  "Taladros y atornilladores": "/ferreteria/herramientas-electricas/taladros",
  "Amoladoras y lijadoras": "/ferreteria/herramientas-electricas/amoladoras",
  "Sierras y máquinas de corte": "/ferreteria/herramientas-electricas/sierras",
  "Compresores y equipos eléctricos": "?q=compresor",
};

const linkMenu = (nombre: string): string => `/ofertas${DESTINOS[nombre] ?? `?q=${encodeURIComponent(nombre)}`}`;

/** Link público a las ofertas de una categoría del menú. */
export function linkCategoria(nombre: string): string {
  return linkMenu(nombre);
}

/** Link público a las ofertas de una subcategoría del menú. */
export function linkSubcategoria(categoria: string, subcategoria: string): string {
  return DESTINOS[subcategoria] ? linkMenu(subcategoria) : linkCategoria(categoria);
}

export const PROVINCIAS = [
  "Buenos Aires",
  "Ciudad Autónoma de Buenos Aires",
  "Catamarca",
  "Chaco",
  "Chubut",
  "Córdoba",
  "Corrientes",
  "Entre Ríos",
  "Formosa",
  "Jujuy",
  "La Pampa",
  "La Rioja",
  "Mendoza",
  "Misiones",
  "Neuquén",
  "Río Negro",
  "Salta",
  "San Juan",
  "San Luis",
  "Santa Cruz",
  "Santa Fe",
  "Santiago del Estero",
  "Tierra del Fuego",
  "Tucumán",
];
