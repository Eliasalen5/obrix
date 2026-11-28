import { normalizarClave } from "@/lib/text/busqueda";
import type { AiProvider, ContextoConsultaImagen } from "./types";

type Insumo = {
  nombre: string;
  cantidad: number;
  unidad: string;
  notas?: string;
};

type Plantilla = {
  claves: string[];
  titulo: string;
  insumos: Insumo[];
  supuestos: string[];
  aclaraciones: string[];
};

const PLANTILLAS: Plantilla[] = [
  {
    claves: ["parrilla", "asador", "asado"],
    titulo: "Parrilla de obra",
    insumos: [
      { nombre: "Ladrillo común", cantidad: 120, unidad: "unidad", notas: "Base y laterales" },
      { nombre: "Cemento de albañilería", cantidad: 6, unidad: "bolsa 50 kg" },
      { nombre: "Arena gruesa", cantidad: 1, unidad: "m³" },
      { nombre: "Hierro del 8 mm", cantidad: 24, unidad: "unidad", notas: "Refuerzo aproximado" },
      { nombre: "Chapa de hierro", cantidad: 1, unidad: "unidad", notas: "Según tamaño final" },
    ],
    supuestos: ["Parrilla de aproximadamente 1,5 m de ancho", "Mampostería tradicional"],
    aclaraciones: ["Ajustá cantidades según el ancho real y la terminación"],
  },
  {
    claves: ["muro", "pared", "tabique", "cerco"],
    titulo: "Muro / pared de mampostería",
    insumos: [
      { nombre: "Ladrillo hueco 8x18x33", cantidad: 13, unidad: "unidad", notas: "Por m² de muro" },
      { nombre: "Cemento de albañilería", cantidad: 0.2, unidad: "bolsa 50 kg", notas: "Por m² de muro" },
      { nombre: "Arena gruesa", cantidad: 0.02, unidad: "m³", notas: "Por m² de muro" },
    ],
    supuestos: ["Medidas expresadas por m² de muro", "No incluye revoque ni pintura"],
    aclaraciones: ["Indicá alto y largo del muro para calcular el total"],
  },
  {
    claves: ["contrapiso", "piso", "carpeta", "loseta"],
    titulo: "Contrapiso",
    insumos: [
      { nombre: "Cemento Portland", cantidad: 0.5, unidad: "bolsa 50 kg", notas: "Por m²" },
      { nombre: "Arena fina", cantidad: 0.03, unidad: "m³", notas: "Por m²" },
      { nombre: "Piedra partida", cantidad: 0.04, unidad: "m³", notas: "Por m²" },
    ],
    supuestos: ["Espesor de contrapiso de 10 cm"],
    aclaraciones: ["Confirmá la superficie total y el espesor deseado"],
  },
  {
    claves: ["baño", "bano", "sanitario", "cocina", "plomeria", "plomería"],
    titulo: "Instalación sanitaria básica",
    insumos: [
      { nombre: "Caño PVC 110 mm sanitario", cantidad: 6, unidad: "barra 3 m" },
      { nombre: "Caño PVC 50 mm desagüe", cantidad: 4, unidad: "barra 3 m" },
      { nombre: "Cemento Portland", cantidad: 2, unidad: "bolsa 50 kg" },
      { nombre: "Arena gruesa", cantidad: 0.5, unidad: "m³" },
    ],
    supuestos: ["Un ambiente sanitario", "Recorrido corto de cañerías"],
    aclaraciones: ["Un instalador debe verificar el trazado y las pendientes"],
  },
];

const PLANTILLA_GENERAL: Plantilla = {
  claves: [],
  titulo: "Proyecto de obra general",
  insumos: [
    { nombre: "Cemento Portland", cantidad: 5, unidad: "bolsa 50 kg" },
    { nombre: "Arena gruesa", cantidad: 1, unidad: "m³" },
    { nombre: "Hierro del 8 mm", cantidad: 20, unidad: "unidad" },
    { nombre: "Ladrillo común", cantidad: 100, unidad: "unidad" },
  ],
  supuestos: ["Estimación genérica sin medidas específicas"],
  aclaraciones: ["Describí el tipo de obra y las medidas para afinar la lista"],
};

function buscarPlantilla(descripcion: string): Plantilla {
  const texto = descripcion.toLowerCase();
  return (
    PLANTILLAS.find((p) => p.claves.some((k) => texto.includes(k))) ??
    PLANTILLA_GENERAL
  );
}

type ReglaBusqueda = {
  claves: string[];
  terminos: string;
  categoria?: string;
};

// Interpretación simulada de búsquedas: mapea intenciones frecuentes a términos
// del catálogo. Con IA_API_KEY real lo reemplaza el proveedor configurado.
const REGLAS_BUSQUEDA: ReglaBusqueda[] = [
  {
    claves: ["impermeabiliz", "terraza", "gotera", "filtracion", "frente lluvia"],
    terminos: "impermeabilizante membrana",
    categoria: "Pinturerías",
  },
  {
    claves: ["pintura", "latex", "esmalte", "barniz", "pintar"],
    terminos: "pintura latex esmalte",
    categoria: "Pinturerías",
  },
  {
    claves: ["cemento", "hormigon", "cal ", "contrapiso", "mortero"],
    terminos: "cemento cal",
    categoria: "Corralones y materiales de construcción",
  },
  {
    claves: ["ladrillo", "bloque", "ladrillon"],
    terminos: "ladrillo bloque",
    categoria: "Corralones y materiales de construcción",
  },
  {
    claves: ["hierro", "barra", "perfil", "malla"],
    terminos: "hierro perfil malla",
    categoria: "Corralones y materiales de construcción",
  },
  {
    claves: ["tornillo", "bulon", "tarugo", "fijacion", "clavo", "tuerca"],
    terminos: "tornillo bulon fijacion",
    categoria: "Ferreterías",
  },
  {
    claves: ["cerradura", "candado", "bisagra", "herraje"],
    terminos: "cerradura candado herraje",
    categoria: "Ferreterías",
  },
  {
    claves: ["cable", "termica", "disyuntor", "tomacorriente", "interruptor", "electric"],
    terminos: "cable termica disyuntor",
    categoria: "Casas de electricidad",
  },
  {
    claves: ["lampara", "iluminacion", "led", "foco"],
    terminos: "lampara led iluminacion",
    categoria: "Casas de electricidad",
  },
  {
    claves: ["griferia", "canilla", "inodoro", "bidet", "monocomando"],
    terminos: "griferia monocomando",
    categoria: "Sanitarios, plomería y gas",
  },
  {
    claves: ["cano", "cañeria", "pvc", "plomeria", "desague"],
    terminos: "cano pvc desague",
    categoria: "Sanitarios, plomería y gas",
  },
  {
    claves: ["madera", "tirante", "mdf", "melamina", "terciado", "fenolico"],
    terminos: "madera tirante tablero",
    categoria: "Madereras y carpintería",
  },
  {
    claves: ["ceramico", "porcelanato", "revestimiento", "pastina"],
    terminos: "ceramico porcelanato",
    categoria: "Cerámicas, pisos y revestimientos",
  },
  {
    claves: ["chapa", "techo", "canaleta", "zingueria", "cumbrera"],
    terminos: "chapa canaleta",
    categoria: "Techos y zinguería",
  },
  {
    claves: ["vidrio", "espejo", "vidrieria", "abertura", "ventana", "puerta"],
    terminos: "vidrio espejo abertura",
    categoria: "Aberturas y vidrierías",
  },
  {
    claves: ["taladro", "amoladora", "lijadora", "sierra", "atornillador"],
    terminos: "taladro amoladora",
    categoria: "Máquinas, herramientas y equipos",
  },
];

function interpretarDemo(consulta: string): { terminos: string; categoria?: string } {
  const texto = ` ${normalizarClave(consulta)} `;
  const regla = REGLAS_BUSQUEDA.find((r) =>
    r.claves.some((k) => texto.includes(normalizarClave(k))),
  );
  if (regla) return { terminos: regla.terminos, categoria: regla.categoria };
  return { terminos: normalizarClave(consulta) };
}

export class DemoProvider implements AiProvider {
  readonly nombre = "demo";
  readonly esDemo = true;

  async interpretarBusqueda(consulta: string): Promise<unknown> {
    return interpretarDemo(consulta);
  }

  async identificarImagen(
    _imagenBase64?: string,
    _mime?: string,
    _signal?: AbortSignal,
    opts?: { detalle?: string },
  ): Promise<unknown> {
    // La demo no analiza bytes: expone el mismo contrato que la visión real,
    // con incertidumbres explícitas y una identificación solamente probable.
    // Si el usuario describió su tarea, la usa para orientar los términos.
    const detalle = opts?.detalle?.trim();
    const sugerencia = detalle ? interpretarDemo(detalle) : null;

    return {
      objeto: "Tornillo",
      tipo: "Tornillo autoperforante de fijación (simulado)",
      caracteristicas: [
        "Cabeza hexagonal aparente",
        "Punta mecha aparente",
        "Acabado metálico galvanizado aparente",
      ],
      incertidumbres: [
        "Diámetro y largo",
        "Paso y tipo de rosca",
        "Material y resistencia real",
      ],
      confianza: "probable",
      terminos: sugerencia?.terminos ?? "tornillo",
      categoria: sugerencia?.categoria ?? "Ferreterías",
    };
  }

  async responderConsultaImagen(
    pregunta: string,
    contexto: ContextoConsultaImagen,
  ): Promise<unknown> {
    // La demo interpreta la pregunta con las reglas del buscador de texto y,
    // si no reconoce una variante, vuelve a los términos del objeto base.
    const sugerencia = interpretarDemo(pregunta);
    const textoPregunta = ` ${normalizarClave(pregunta)} `;
    const esSoloDisponibilidad = /(comercio|venden|stock|disponibilidad|precio|cuanto cuesta)/.test(
      textoPregunta,
    );

    if (esSoloDisponibilidad) {
      return {
        interpretacion:
          "Querés saber dónde lo venden y su disponibilidad para el objeto de tu foto.",
        terminos: contexto.terminos,
        categoria: contexto.categoria,
      };
    }

    return {
      interpretacion: `Entiendo que buscás una opción relacionada con: "${pregunta.trim()}".`,
      terminos: sugerencia.terminos,
      categoria: sugerencia.categoria ?? contexto.categoria,
    };
  }

  async generarProyecto(descripcion: string): Promise<unknown> {
    const plantilla = buscarPlantilla(descripcion);
    const resumen = descripcion.trim().split(/\s+/).slice(0, 8).join(" ");

    return {
      titulo: `${plantilla.titulo} (simulado): ${resumen}`,
      materiales: plantilla.insumos.map((i) => ({ ...i })),
      supuestos: [
        "Respuesta generada en modo de demostración, sin proveedor de IA real.",
        ...plantilla.supuestos,
      ],
      aclaraciones: [
        "Las cantidades son estimaciones orientativas, no un cálculo profesional.",
        ...plantilla.aclaraciones,
      ],
    };
  }
}
