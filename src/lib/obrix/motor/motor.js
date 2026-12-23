/* Copia del motor de la Consola para Obrix integrado. Cambios respecto del original marcados con "Obrix integrado". */
/* ── motor/base/unidades.js ── */
/* Obrix · unidades.js
 * Unidades estándar, alias de escritura y conversiones.
 * Cada unidad pertenece a una magnitud y tiene un factor a la unidad canónica de esa magnitud.
 * Las conversiones entre magnitudes (kg ↔ m³, kg ↔ m) solo son posibles con datos del material
 * (densidad, peso lineal), que vienen de la taxonomía.
 */
(function (O) {
  "use strict";

  const MAGNITUDES = {
    masa: { canonica: "kg" },
    volumen: { canonica: "L" },
    longitud: { canonica: "m" },
    area: { canonica: "m²" },
    conteo: { canonica: "u" }
  };

  const UNIDADES = {
    g: { magnitud: "masa", factor: 0.001 },
    kg: { magnitud: "masa", factor: 1 },
    t: { magnitud: "masa", factor: 1000 },
    mL: { magnitud: "volumen", factor: 0.001 },
    L: { magnitud: "volumen", factor: 1 },
    "m³": { magnitud: "volumen", factor: 1000 },
    mm: { magnitud: "longitud", factor: 0.001 },
    cm: { magnitud: "longitud", factor: 0.01 },
    m: { magnitud: "longitud", factor: 1 },
    "m²": { magnitud: "area", factor: 1 },
    u: { magnitud: "conteo", factor: 1 }
  };

  // Cómo lo escriben los comercios y los clientes → unidad estándar.
  // "ml" es ambiguo (mililitro o metro lineal): se resuelve con la magnitud esperada.
  const ALIAS = {
    g: ["g", "gr", "grs", "gramo", "gramos"],
    kg: ["kg", "kgs", "kilo", "kilos", "kilogramo", "kilogramos"],
    t: ["t", "tn", "ton", "tonelada", "toneladas"],
    mL: ["cc", "cm3", "mililitro", "mililitros"],
    L: ["l", "lt", "lts", "ltr", "ltrs", "litro", "litros"],
    "m³": ["m3", "m³", "mt3", "mts3", "metro cubico", "metros cubicos"],
    mm: ["mm", "milimetro", "milimetros"],
    cm: ["cm", "cms", "centimetro", "centimetros"],
    m: ["m", "mt", "mts", "metro", "metros", "metro lineal", "metros lineales", "mtl"],
    "m²": ["m2", "m²", "mt2", "mts2", "metro cuadrado", "metros cuadrados"],
    u: ["u", "un", "uni", "unid", "unidad", "unidades", "pza", "pieza", "piezas"]
  };
  const ALIAS_INDEX = {};
  for (const [id, lista] of Object.entries(ALIAS)) for (const a of lista) ALIAS_INDEX[a] = id;

  function sinTildes(s) {
    return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "");
  }

  /** Texto libre → id de unidad estándar, o null. `magnitudEsperada` resuelve "ml". */
  function normalizarUnidad(raw, magnitudEsperada) {
    if (raw == null) return null;
    const s = sinTildes(String(raw)).toLowerCase().replace(/\.$/, "").replace(/\s+/g, " ").trim();
    if (s === "ml") return magnitudEsperada === "volumen" ? "mL" : magnitudEsperada === "longitud" ? "m" : null;
    if (UNIDADES[raw]) return raw;
    return ALIAS_INDEX[s] || null;
  }

  function magnitudDe(unidad) {
    return UNIDADES[unidad] ? UNIDADES[unidad].magnitud : null;
  }

  /**
   * Convierte `valor` de una unidad a otra. Si cambian de magnitud usa las
   * equivalencias del material: { densidad: kg por m³, pesoLineal: kg por m }.
   * Devuelve null cuando no hay forma de convertir.
   */
  function convertir(valor, de, a, equiv) {
    const U1 = UNIDADES[de], U2 = UNIDADES[a];
    if (!U1 || !U2 || !(valor >= 0)) return null;
    if (U1.magnitud === U2.magnitud) return (valor * U1.factor) / U2.factor;
    const enCanonica = valor * U1.factor; // kg, L, m, m² o u
    const e = equiv || {};
    const par = U1.magnitud + ">" + U2.magnitud;
    let r = null;
    if (e.densidad) {
      if (par === "masa>volumen") r = (enCanonica / e.densidad) * 1000; // kg → L
      if (par === "volumen>masa") r = (enCanonica / 1000) * e.densidad; // L → kg
    }
    if (e.pesoLineal) {
      if (par === "masa>longitud") r = enCanonica / e.pesoLineal;
      if (par === "longitud>masa") r = enCanonica * e.pesoLineal;
    }
    return r == null ? null : r / U2.factor;
  }

  const numFmt = (max) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: max });
  /** 8.25, "L" → "8,3 L" ; redondeo según la magnitud. */
  function formatear(valor, unidad) {
    const dec = unidad === "u" ? 0 : valor < 10 ? 2 : valor < 100 ? 1 : 0;
    return numFmt(dec).format(valor) + " " + unidad;
  }

  /** Redondea hacia arriba con tolerancia de coma flotante. */
  function redondearArriba(x, paso) {
    paso = paso || 1;
    return Math.ceil(x / paso - 1e-9) * paso;
  }

  O.unidades = { MAGNITUDES, UNIDADES, ALIAS, sinTildes, normalizarUnidad, magnitudDe, convertir, formatear, redondearArriba };
})(globalThis.Obrix = globalThis.Obrix || {});

/* ── motor/base/taxonomia.js ── */
/* Obrix · taxonomia.js
 * El catálogo estándar de materiales. Es la pieza que conecta todo:
 * lo que sugiere la IA, lo que publica cada comercio y lo que se compara se expresa en "tipos".
 *
 * Tipo de material = un material genérico, sin marca, que cumple la misma función en obra
 * (ej.: "Cemento portland"). Las variantes que NO son intercambiables son tipos distintos
 * (hierro de 6 y de 8, cable de 1,5 y de 2,5). Marca y color son atributos de la oferta, no del tipo.
 *
 * Campos:
 *  id            clave estable (snake_case, sin tildes). Nunca se renombra: se marca obsoleta.
 *  nombre        nombre canónico que ve el cliente
 *  rubro         tipo de comercio que lo vende (para filtrar y cargar)
 *  familia       agrupación dentro del rubro (para buscar y navegar)
 *  unidadBase    unidad en la que se calcula y se compara precio (kg, L, m, m², m³, u)
 *  presentaciones envases habituales en el mercado [cantidad, unidad, envase]
 *  alias         cómo lo nombra la gente y los comercios (sin tildes, minúsculas)
 *  desperdicio   fracción que se suma al cómputo neto (cortes, roturas, sobrantes)
 *  precioRef     ARS por unidad base, solo para los comercios de demostración
 *  equiv         { densidad: kg/m³ } o { pesoLineal: kg/m } para convertir entre magnitudes
 *  herramienta   true = se necesita una por obra, no se suma por tarea
 *  reutilizable  true = se reusa de una tarea a otra (el nylon que cubre el piso): entre tareas se toma
 *                la mayor cantidad en vez de sumar. Sigue siendo material (lleva su desperdicio y se compra
 *                por superficie o metro), no herramienta.
 *
 * Desperdicio: cuando una ficha técnica da el margen, se usa ese valor y se cita al lado (detalle en
 * docs/fuentes.md). El resto son valores de referencia de obra sin fuente verificada.
 */
(function (O) {
  "use strict";

  const RUBROS = {
    corralon: "Corralón y materiales",
    pintureria: "Pinturería",
    ferreteria: "Ferretería",
    sanitarios: "Sanitarios y plomería",
    ceramicas: "Cerámicas y revestimientos",
    electricidad: "Electricidad",
    maderera: "Maderera"
  };

  // [id, nombre, rubro, familia, unidadBase, presentaciones, alias, desperdicio, precioRef, extra]
  const T = [
    // Corralón · Aglomerantes
    ["cemento_portland", "Cemento portland", "corralon", "Aglomerantes", "kg", [[50, "kg", "bolsa"], [25, "kg", "bolsa"]], "cemento|cemento portland|portland|cemento gris|cemento normal|cpc40|cpn40", 0.05, 290],
    ["cemento_albanileria", "Cemento de albañilería", "corralon", "Aglomerantes", "kg", [[40, "kg", "bolsa"], [25, "kg", "bolsa"]], "cemento de albanileria|cemento albanileria|plasticor|hidralit|cemento para albanileria", 0.05, 288],
    ["cal_hidraulica", "Cal hidráulica", "corralon", "Aglomerantes", "kg", [[25, "kg", "bolsa"], [20, "kg", "bolsa"]], "cal|cal hidraulica|cal en bolsa|cal cacique", 0.05, 312],
    // Revoque fino premezclado (receta revoque). precioRef aproximado: solo para los comercios de demostración.
    ["revoque_fino", "Revoque fino a la cal premezclado", "corralon", "Premezclas", "kg", [[25, "kg", "bolsa"]], "revoque fino|revoque fino a la cal|fino a la cal|revoque fino premezclado|enlucido a la cal|fino interior", 0.05, 380],
    // Corralón · Áridos
    ["arena_gruesa", "Arena gruesa", "corralon", "Áridos", "m³", [[1, "m³", "bolsón"], [0.5, "m³", "medio bolsón"], [25, "kg", "bolsa"]], "arena|arena gruesa|arena de rio|arena oriental", 0.1, 52000, { densidad: 1500 }],
    ["arena_fina", "Arena fina", "corralon", "Áridos", "m³", [[1, "m³", "bolsón"], [0.5, "m³", "medio bolsón"], [25, "kg", "bolsa"]], "arena fina|arena para revoque fino", 0.1, 56000, { densidad: 1450 }],
    ["piedra_partida", "Piedra partida 6-20", "corralon", "Áridos", "m³", [[1, "m³", "bolsón"], [0.5, "m³", "medio bolsón"], [25, "kg", "bolsa"]], "piedra|piedra partida|piedra 6 20|piedra granitica", 0.1, 78000, { densidad: 1500 }],
    // Cascote para contrapisos (receta contrapiso). precioRef aproximado: solo para los comercios de demostración.
    ["cascote", "Cascote de ladrillo", "corralon", "Áridos", "m³", [[1, "m³", "bolsón"], [0.5, "m³", "medio bolsón"]], "cascote|cascotes|cascote de ladrillo|cascote triturado|cascote para contrapiso", 0.1, 30000],
    // Corralón · Mampuestos
    ["ladrillo_comun", "Ladrillo común", "corralon", "Mampuestos", "u", [[1, "u", "unidad"], [1000, "u", "pallet"]], "ladrillo comun|ladrillo de campo|ladrillo cocido|ladrillos comunes", 0.05, 420],
    ["ladrillo_hueco_8", "Ladrillo hueco 8x18x33", "corralon", "Mampuestos", "u", [[1, "u", "unidad"]], "ladrillo hueco 8|hueco 8|hueco del 8|ladrillo hueco del 8", 0.05, 950],
    ["ladrillo_hueco_12", "Ladrillo hueco 12x18x33", "corralon", "Mampuestos", "u", [[1, "u", "unidad"]], "ladrillo hueco 12|hueco 12|hueco del 12|ladrillo hueco del 12|ladrillo hueco", 0.05, 1150],
    ["ladrillo_hueco_18", "Ladrillo hueco 18x18x33", "corralon", "Mampuestos", "u", [[1, "u", "unidad"]], "ladrillo hueco 18|hueco 18|hueco del 18|ladrillo portante", 0.05, 1450],
    ["ladrillo_refractario", "Ladrillo refractario", "corralon", "Mampuestos", "u", [[1, "u", "unidad"]], "ladrillo refractario|refractario|refractarios", 0.05, 2600],
    // Corralón · Hierros
    ["hierro_6", "Hierro aletado 6 mm", "corralon", "Hierros", "m", [[12, "m", "barra"]], "hierro 6|hierro del 6|aletado 6|hierro aletado 6|barra 6", 0.05, 683, { pesoLineal: 0.222 }],
    ["hierro_8", "Hierro aletado 8 mm", "corralon", "Hierros", "m", [[12, "m", "barra"]], "hierro 8|hierro del 8|aletado 8|hierro aletado 8|barra 8", 0.05, 1125, { pesoLineal: 0.395 }],
    ["hierro_10", "Hierro aletado 10 mm", "corralon", "Hierros", "m", [[12, "m", "barra"]], "hierro 10|hierro del 10|aletado 10|hierro aletado 10|barra 10", 0.05, 1750, { pesoLineal: 0.617 }],
    ["malla_sima", "Malla sima 15x15 4,2 mm (2 x 6 m)", "corralon", "Hierros", "u", [[1, "u", "panel"]], "malla sima|malla electrosoldada|malla 15x15|malla de hierro", 0, 52000],
    ["alambre_negro", "Alambre negro recocido N° 17", "corralon", "Hierros", "kg", [[1, "kg", "rollo"]], "alambre negro|alambre de atar|alambre recocido|alambre 17", 0, 6900],
    // Corralón · Químicos y adhesivos
    ["hidrofugo", "Hidrófugo", "corralon", "Químicos", "kg", [[10, "kg", "balde"], [4, "kg", "balde"], [20, "kg", "balde"]], "hidrofugo|ceresita|aditivo hidrofugo", 0, 1600, { densidad: 1050 }], // densidad aproximada: los locales lo venden en litros
    ["adhesivo_ceramico", "Adhesivo para cerámicos", "corralon", "Químicos", "kg", [[30, "kg", "bolsa"], [25, "kg", "bolsa"]], "adhesivo ceramico|pegamento ceramico|klaukol|adhesivo para ceramicos|pegamento para ceramica", 0.05, 433],
    ["adhesivo_porcelanato", "Adhesivo para porcelanato", "corralon", "Químicos", "kg", [[30, "kg", "bolsa"], [25, "kg", "bolsa"]], "adhesivo porcelanato|pegamento porcelanato|adhesivo para porcelanato", 0.05, 700],
    ["pastina", "Pastina", "ceramicas", "Colocación", "kg", [[1, "kg", "bolsa"], [2, "kg", "bolsa"], [5, "kg", "bolsa"]], "pastina|pastina para juntas|junta ceramica", 0.05, 3900],
    ["mortero_refractario", "Mortero refractario", "corralon", "Químicos", "kg", [[5, "kg", "bolsa"], [10, "kg", "bolsa"], [25, "kg", "bolsa"]], "mortero refractario|cemento refractario|tierra refractaria", 0.05, 2500],
    ["membrana_liquida", "Membrana líquida", "corralon", "Impermeabilizantes", "kg", [[20, "kg", "balde"], [10, "kg", "balde"], [4, "kg", "balde"]], "membrana liquida|membrana en pasta|impermeabilizante techo|membrana para techos", 0.05, 4900],
    // Desperdicio 5 %: hoja técnica Sika Membrana Asfáltica (los solapes, 10 %, los suma la receta).
    ["membrana_asfaltica", "Membrana asfáltica 4 mm", "corralon", "Impermeabilizantes", "m²", [[10, "m²", "rollo"]], "membrana asfaltica|membrana 4 mm|membrana con aluminio|membrana geotextil", 0.05, 5800],
    // Imprimación para membranas (receta impermeabilizacion_techo). precioRef aproximado: solo para los comercios de demostración.
    ["imprimacion_asfaltica", "Imprimación asfáltica", "corralon", "Impermeabilizantes", "L", [[4, "L", "lata"], [10, "L", "lata"], [18, "L", "lata"]], "imprimacion asfaltica|imprimador asfaltico|pintura asfaltica|primer asfaltico|inertol", 0.05, 3500],
    // Corralón · Construcción en seco
    // Desperdicio 0: el consumo de Durlock (2,05 m² de placa por m² de tabique) ya incluye los recortes.
    ["placa_yeso", "Placa de yeso 12,5 mm", "corralon", "Construcción en seco", "m²", [[2.88, "m²", "placa"]], "placa de yeso|durlock|placa durlock|placa roca de yeso|drywall|placa yeso", 0, 6076],
    ["montante_70", "Perfil montante 70 mm", "corralon", "Construcción en seco", "m", [[2.6, "m", "perfil"]], "montante|perfil montante|montante 70|montante de 70", 0.05, 2846],
    ["solera_70", "Perfil solera 70 mm", "corralon", "Construcción en seco", "m", [[2.6, "m", "perfil"]], "solera|perfil solera|solera 70|solera de 70", 0.05, 2346],
    // Masilla y cinta para juntas (receta tabique_seco). Presentaciones de la guía Durlock; desperdicio 0 porque el
    // consumo de Durlock por m² ya es de obra. precioRef aproximado: solo para los comercios de demostración.
    ["masilla_juntas", "Masilla para juntas de placa de yeso", "corralon", "Construcción en seco", "kg", [[7, "kg", "balde"], [18, "kg", "balde"], [32, "kg", "caja"], [1.8, "kg", "pote"]], "masilla para juntas|masilla durlock|masilla para durlock|masilla para placa de yeso|masilla de juntas|masilla lista para usar", 0, 1600],
    ["cinta_juntas", "Cinta de papel microperforada para juntas", "corralon", "Construcción en seco", "m", [[80, "m", "rollo"], [160, "m", "rollo"]], "cinta microperforada|cinta de papel microperforada|cinta para juntas|cinta para durlock|cinta de juntas", 0, 45],
    ["tornillo_t2", "Tornillo T2 punta aguja", "ferreteria", "Fijaciones", "u", [[100, "u", "caja"], [500, "u", "caja"]], "tornillo t2|t2 punta aguja|tornillo para placa|tornillo durlock", 0.05, 45],
    // Tornillo para unir perfiles (receta tabique_seco). precioRef aproximado: solo para los comercios de demostración.
    ["tornillo_t1", "Tornillo T1 para perfiles", "ferreteria", "Fijaciones", "u", [[100, "u", "caja"], [500, "u", "caja"]], "tornillo t1|t1 punta aguja|t1 punta mecha|tornillo para perfiles|tornillo perfil a perfil", 0.05, 30],
    // Pinturería
    ["latex_interior", "Látex interior", "pintureria", "Pinturas", "L", [[20, "L", "lata"], [10, "L", "lata"], [4, "L", "lata"], [1, "L", "lata"]], "latex interior|pintura latex|latex mate|pintura para paredes|latex para interior|latex interior mate", 0.05, 6400],
    ["latex_exterior", "Látex exterior", "pintureria", "Pinturas", "L", [[20, "L", "lata"], [10, "L", "lata"], [4, "L", "lata"]], "latex exterior|pintura exterior|latex para exterior|frentes", 0.05, 8250],
    ["latex_cielorraso", "Látex para cielorraso", "pintureria", "Pinturas", "L", [[20, "L", "lata"], [10, "L", "lata"], [4, "L", "lata"]], "latex cielorraso|pintura cielorraso|latex para techos|antihongo cielorraso", 0.05, 4900],
    ["fijador_sellador", "Fijador sellador al agua", "pintureria", "Preparación", "L", [[4, "L", "lata"], [1, "L", "lata"], [10, "L", "lata"]], "fijador|sellador|fijador sellador|fijador al agua", 0.05, 5500],
    ["enduido", "Enduido plástico interior", "pintureria", "Preparación", "kg", [[5, "kg", "balde"], [1.5, "kg", "pote"], [15, "kg", "balde"]], "enduido|masilla|enduido plastico|enduido interior", 0.05, 2900, { densidad: 1600 }], // densidad aproximada: los locales lo venden en litros
    ["esmalte_sintetico", "Esmalte sintético", "pintureria", "Pinturas", "L", [[1, "L", "lata"], [4, "L", "lata"], [0.5, "L", "lata"]], "esmalte|esmalte sintetico|sintetico|pintura para rejas", 0.05, 19500],
    ["convertidor_oxido", "Convertidor de óxido", "pintureria", "Preparación", "L", [[1, "L", "lata"], [4, "L", "lata"], [0.5, "L", "lata"]], "convertidor de oxido|antioxido|convertidor|fondo antioxido", 0.05, 17000],
    ["rodillo", "Rodillo de lana", "pintureria", "Herramientas de pintura", "u", [[1, "u", "unidad"]], "rodillo|rodillo de lana|rodillo 22", 0, 12500, { herramienta: true }],
    ["pincel", "Pincel", "pintureria", "Herramientas de pintura", "u", [[1, "u", "unidad"]], "pincel|pincel 20|brocha", 0, 4800, { herramienta: true }],
    ["bandeja_pintura", "Bandeja para pintar", "pintureria", "Herramientas de pintura", "u", [[1, "u", "unidad"]], "bandeja|bandeja para pintar|bandeja pintura", 0, 5200, { herramienta: true }],
    ["cinta_papel", "Cinta de papel 24 mm", "pintureria", "Preparación", "m", [[50, "m", "rollo"], [40, "m", "rollo"]], "cinta de papel|cinta papel|cinta de enmascarar|cinta para pintor", 0, 72],
    ["lija_agua", "Lija al agua grano 120", "pintureria", "Preparación", "u", [[1, "u", "pliego"]], "lija|lija al agua|lija 120|pliego de lija", 0, 900],
    ["nylon_cobertor", "Nylon cobertor", "pintureria", "Preparación", "m²", [[20, "m²", "unidad"]], "nylon|nylon cobertor|cobertor|polietileno", 0, 160, { reutilizable: true }],
    // Ferretería
    ["espatula", "Espátula", "ferreteria", "Herramientas manuales", "u", [[1, "u", "unidad"]], "espatula", 0, 4300, { herramienta: true }],
    ["clavos", "Clavos punta París", "ferreteria", "Fijaciones", "kg", [[1, "kg", "bolsa"]], "clavos|clavo|clavos 2|clavo punta paris", 0, 6500],
    ["tarugo_8", "Tarugo de nylon", "ferreteria", "Fijaciones", "u", [[50, "u", "bolsa"], [100, "u", "bolsa"]], "tarugo|tarugos|tarugo 8|taco fisher", 0, 76],
    ["silicona", "Silicona acética", "ferreteria", "Selladores", "mL", [[280, "mL", "cartucho"]], "silicona|silicona acetica|sellador silicona|silicona transparente", 0, 22],
    ["espuma_poliuretano", "Espuma de poliuretano", "ferreteria", "Selladores", "mL", [[500, "mL", "aerosol"], [750, "mL", "aerosol"]], "espuma poliuretano|espuma expansiva|poliuretano expandido", 0, 23],
    ["guantes", "Guantes de trabajo", "ferreteria", "Seguridad", "u", [[1, "u", "par"]], "guantes|guantes de trabajo|guante", 0, 4200, { herramienta: true }],
    ["balde_albanil", "Balde de albañil", "ferreteria", "Herramientas manuales", "u", [[1, "u", "unidad"]], "balde|balde albanil|balde de albanil", 0, 4500, { herramienta: true }],
    ["cuchara_albanil", "Cuchara de albañil", "ferreteria", "Herramientas manuales", "u", [[1, "u", "unidad"]], "cuchara|cuchara de albanil|cuchara albanil", 0, 9500, { herramienta: true }],
    ["fratacho", "Fratacho plástico", "ferreteria", "Herramientas manuales", "u", [[1, "u", "unidad"]], "fratacho|frataso", 0, 6800, { herramienta: true }],
    ["nivel", "Nivel de burbuja", "ferreteria", "Herramientas manuales", "u", [[1, "u", "unidad"]], "nivel|nivel de burbuja|nivel de mano", 0, 14000, { herramienta: true }],
    ["buscapolo", "Destornillador buscapolo", "ferreteria", "Herramientas manuales", "u", [[1, "u", "unidad"]], "buscapolo|busca polo|destornillador buscapolo|probador de tension", 0, 3500, { herramienta: true }],
    ["destornillador", "Destornillador", "ferreteria", "Herramientas manuales", "u", [[1, "u", "unidad"]], "destornillador|destornillador plano|destornillador philips|destornillador de punta", 0, 4500, { herramienta: true }],
    ["pinza_universal", "Pinza universal", "ferreteria", "Herramientas manuales", "u", [[1, "u", "unidad"]], "pinza|pinza universal|alicate", 0, 9500, { herramienta: true }],
    ["parrilla_hierro", "Parrilla de hierro con varillas en V", "ferreteria", "Parrillas", "u", [[1, "u", "unidad"]], "parrilla|parrilla de hierro|emparrillado|grilla parrilla|parrilla en v", 0, 165000],
    ["brasero", "Brasero de hierro", "ferreteria", "Parrillas", "u", [[1, "u", "unidad"]], "brasero|brasero de hierro|canasto brasero", 0, 98000],
    // Sanitarios
    ["inodoro", "Inodoro largo con mochila", "sanitarios", "Artefactos", "u", [[1, "u", "unidad"]], "inodoro|inodoro largo|inodoro con mochila|combo inodoro", 0, 235000],
    ["bidet", "Bidet", "sanitarios", "Artefactos", "u", [[1, "u", "unidad"]], "bidet|bide", 0, 128000],
    ["lavatorio", "Lavatorio con pie", "sanitarios", "Artefactos", "u", [[1, "u", "unidad"]], "lavatorio|lavamanos|bacha de bano|lavatorio con pie", 0, 118000],
    ["griferia_lavatorio", "Grifería monocomando para lavatorio", "sanitarios", "Grifería", "u", [[1, "u", "unidad"]], "griferia lavatorio|canilla lavatorio|monocomando lavatorio|grifo lavatorio", 0, 89000],
    ["griferia_bidet", "Grifería para bidet", "sanitarios", "Grifería", "u", [[1, "u", "unidad"]], "griferia bidet|canilla bidet|grifo bidet", 0, 98000],
    ["griferia_ducha", "Grifería de ducha con transferencia", "sanitarios", "Grifería", "u", [[1, "u", "unidad"]], "griferia ducha|ducha con transferencia|canilla ducha|griferia de ducha|monocomando ducha", 0, 145000],
    ["canio_termofusion_20", "Caño termofusión 20 mm", "sanitarios", "Agua", "m", [[4, "m", "tira"]], "cano termofusion 20|termofusion 20|cano fusion 20|tubo termofusion 20|cano agua 20", 0.1, 2450],
    ["codo_termofusion_20", "Codo termofusión 20 mm", "sanitarios", "Agua", "u", [[1, "u", "unidad"]], "codo termofusion 20|codo fusion 20|codo 20 termofusion|codo 90 20", 0.05, 650],
    ["llave_paso_20", "Llave de paso 20 mm", "sanitarios", "Agua", "u", [[1, "u", "unidad"]], "llave de paso|llave de paso 20|valvula esferica 20", 0, 18500],
    ["flexible_mallado", "Flexible mallado 40 cm", "sanitarios", "Agua", "u", [[1, "u", "unidad"]], "flexible|flexible mallado|conexion flexible", 0, 6500],
    ["cinta_teflon", "Cinta de teflón", "sanitarios", "Agua", "u", [[1, "u", "rollo"]], "teflon|cinta teflon|cinta de teflon", 0, 1200],
    ["llave_paso_gas", "Llave de paso para gas 1/2\"", "sanitarios", "Gas", "u", [[1, "u", "unidad"]], "llave de paso de gas|llave de gas|llave paso gas|valvula de gas|llave esferica gas|llave de paso para gas", 0, 16000],
    ["flexible_gas", "Conexión flexible para gas aprobada", "sanitarios", "Gas", "u", [[1, "u", "unidad"]], "flexible de gas|flexible gas|flexible para gas|conexion de gas|conexion flexible gas|manguera de gas", 0, 14000],
    ["sellador_roscas_gas", "Sellador para roscas de gas", "sanitarios", "Gas", "u", [[1, "u", "unidad"]], "sellador para gas|sellador roscas gas|traba roscas gas|pasta para gas|teflon para gas|cinta teflon gas|sellador de roscas", 0, 6500],
    ["regulador_garrafa", "Regulador para garrafa", "sanitarios", "Gas", "u", [[1, "u", "unidad"]], "regulador|regulador de garrafa|regulador garrafa|regulador de gas", 0, 15000],
    ["abrazadera", "Abrazadera metálica", "ferreteria", "Fijaciones", "u", [[1, "u", "unidad"]], "abrazadera|abrazadera sin fin|abrazadera metalica", 0, 900],
    ["canio_pvc_110", "Caño PVC 110 mm", "sanitarios", "Desagües", "m", [[4, "m", "tira"], [3, "m", "tira"]], "cano pvc 110|pvc 110|cano 110|cano de desague 110", 0.05, 6500],
    ["canio_pvc_40", "Caño PVC 40 mm", "sanitarios", "Desagües", "m", [[4, "m", "tira"], [3, "m", "tira"]], "cano pvc 40|pvc 40|cano 40|cano de desague 40", 0.05, 2375],
    ["pileta_patio", "Pileta de patio con rejilla", "sanitarios", "Desagües", "u", [[1, "u", "unidad"]], "pileta de patio|rejilla de piso|sifon de piso|pileta patio", 0, 14500],
    // Cerámicas
    ["ceramico_piso", "Cerámico de piso", "ceramicas", "Pisos", "m²", [[2.03, "m²", "caja"], [1.62, "m²", "caja"]], "ceramico|ceramico piso|ceramica piso|ceramica|baldosa|piso ceramico|ceramico 45x45", 0.1, 15500],
    ["ceramico_exterior", "Cerámico de exterior antideslizante", "ceramicas", "Pisos", "m²", [[1.5, "m²", "caja"]], "ceramico exterior|ceramica exterior|antideslizante|piso exterior|ceramico para patio", 0.1, 18500],
    ["porcelanato", "Porcelanato", "ceramicas", "Pisos", "m²", [[1.44, "m²", "caja"]], "porcelanato|porcellanato|porcelanato 60x60", 0.1, 34000],
    ["revestimiento_pared", "Revestimiento cerámico de pared", "ceramicas", "Revestimientos", "m²", [[1.44, "m²", "caja"], [1.5, "m²", "caja"]], "revestimiento|azulejo|azulejos|ceramico de pared|ceramica pared|revestimiento 30x60", 0.1, 17500],
    ["zocalo_ceramico", "Zócalo cerámico", "ceramicas", "Pisos", "m", [[1, "m", "metro"]], "zocalo|zocalo ceramico|zocalos", 0.1, 4200],
    ["crucetas", "Crucetas separadoras", "ceramicas", "Colocación", "u", [[100, "u", "bolsa"], [200, "u", "bolsa"]], "crucetas|separadores|cruces para ceramica", 0, 35],
    // Electricidad
    ["cable_1_5", "Cable unipolar 1,5 mm²", "electricidad", "Conductores", "m", [[100, "m", "rollo"], [1, "m", "metro"]], "cable 1.5|cable unipolar 1.5|cable de 1.5", 0.1, 520],
    ["cable_2_5", "Cable unipolar 2,5 mm²", "electricidad", "Conductores", "m", [[100, "m", "rollo"], [1, "m", "metro"]], "cable 2.5|cable unipolar 2.5|cable de 2.5", 0.1, 780],
    ["cable_4", "Cable unipolar 4 mm²", "electricidad", "Conductores", "m", [[100, "m", "rollo"], [1, "m", "metro"]], "cable 4 mm|cable unipolar 4|cable de 4", 0.1, 1250],
    ["corrugado_3_4", "Caño corrugado 3/4\"", "electricidad", "Canalización", "m", [[25, "m", "rollo"]], "corrugado|cano corrugado|corrugado 3/4|corrugado 20 mm", 0.1, 580],
    ["caja_rectangular", "Caja rectangular 5 x 10", "electricidad", "Canalización", "u", [[1, "u", "unidad"]], "caja rectangular|caja 5x10|caja de luz rectangular", 0, 650],
    ["caja_octogonal", "Caja octogonal", "electricidad", "Canalización", "u", [[1, "u", "unidad"]], "caja octogonal|caja de techo|octogonal", 0, 850],
    ["tomacorriente", "Tomacorriente 10 A con bastidor", "electricidad", "Llaves y tomas", "u", [[1, "u", "unidad"]], "tomacorriente|toma|enchufe|toma doble", 0, 5800],
    ["llave_punto", "Llave de un punto", "electricidad", "Llaves y tomas", "u", [[1, "u", "unidad"]], "llave de un punto|llave de luz|interruptor de luz|tecla de luz", 0, 4900],
    ["portalamparas", "Portalámparas E27", "electricidad", "Iluminación", "u", [[1, "u", "unidad"]], "portalampara|portalamparas|porta lampara|zocalo e27|socket", 0, 2500],
    ["ficha_macho", "Ficha macho 10 A", "electricidad", "Llaves y tomas", "u", [[1, "u", "unidad"]], "ficha|ficha macho|enchufe macho|ficha 10a", 0, 2200],
    ["toma_20a", "Tomacorriente 20 A", "electricidad", "Llaves y tomas", "u", [[1, "u", "unidad"]], "toma 20a|tomacorriente 20a|toma de 20|toma aire acondicionado", 0, 7500],
    ["borne_empalme", "Borne de empalme rápido", "electricidad", "Accesorios eléctricos", "u", [[1, "u", "unidad"]], "borne|bornera|empalme|borne de empalme|conector de cables|wago", 0, 900],
    ["cinta_aisladora", "Cinta aisladora", "electricidad", "Accesorios eléctricos", "u", [[1, "u", "rollo"]], "cinta aisladora|cinta aislante|cinta de aislar", 0, 1500],
    ["termica_2x20", "Interruptor termomagnético 2 x 20 A", "electricidad", "Protección", "u", [[1, "u", "unidad"]], "termica|termomagnetica|llave termica|termica 2x20", 0, 21000],
    ["disyuntor_2x40", "Disyuntor diferencial 2 x 40 A", "electricidad", "Protección", "u", [[1, "u", "unidad"]], "disyuntor|diferencial|disyuntor diferencial", 0, 68000],
    ["tablero_8", "Tablero para 8 módulos", "electricidad", "Protección", "u", [[1, "u", "unidad"]], "tablero|tablero electrico|caja de tablero", 0, 28000],
    ["plafon_led", "Plafón LED 18 W", "electricidad", "Iluminación", "u", [[1, "u", "unidad"]], "plafon|plafon led|panel led", 0, 19500],
    ["lampara_led", "Lámpara LED 9 W", "electricidad", "Iluminación", "u", [[1, "u", "unidad"]], "lampara|lampara led|foco|foco led|bombita", 0, 3200],
    // Maderera
    ["fenolico_18", "Fenólico 18 mm 1,22 x 2,44 m", "maderera", "Placas", "u", [[1, "u", "placa"]], "fenolico|fenolico 18|placa fenolica|multilaminado fenolico", 0.05, 72000],
    ["mdf_18", "MDF 18 mm 1,83 x 2,60 m", "maderera", "Placas", "u", [[1, "u", "placa"]], "mdf|mdf 18|placa mdf|fibrofacil", 0.05, 68000],
    ["tirante_pino_3x6", "Tirante de pino 3\" x 6\"", "maderera", "Maderas", "m", [[4, "m", "tirante"], [3, "m", "tirante"]], "tirante|tirante pino|tirante 3x6|viga pino", 0.05, 6000],
    ["liston_pino_2x1", "Listón de pino 2\" x 1\"", "maderera", "Maderas", "m", [[3, "m", "listón"]], "liston|liston pino|liston 2x1|varilla pino", 0.05, 1600]
  ];

  const TIPOS = {};
  for (const [id, nombre, rubro, familia, unidadBase, pres, alias, desperdicio, precioRef, extra] of T) {
    TIPOS[id] = {
      id, nombre, rubro, familia, unidadBase,
      presentaciones: pres.map(([cantidad, unidad, envase]) => ({ cantidad, unidad, envase })),
      alias: alias.split("|"),
      desperdicio, precioRef,
      equiv: extra && (extra.densidad || extra.pesoLineal) ? { densidad: extra.densidad, pesoLineal: extra.pesoLineal } : null,
      herramienta: !!(extra && extra.herramienta),
      reutilizable: !!(extra && extra.reutilizable)
    };
  }

  // Marcas conocidas: ayudan a separar marca del nombre al cargar productos.
  const MARCAS = ["Loma Negra", "Holcim", "Avellaneda", "Cacique", "Hidralit", "Plasticor", "Klaukol", "Weber", "Ceresita", "Sika",
    "Alba", "Sinteplast", "Tersuave", "Sherwin Williams", "Colorin", "Plavicon", "Recuplast", "Durlock", "Knauf", "Barbieri",
    "Acindar", "Ferrum", "FV", "Peirano", "Roca", "Hydro 3", "Acqua System", "Awaduct", "Tigre", "Prysmian", "Pirelli", "Cambre",
    "Jeluz", "Sica", "Schneider", "San Lorenzo", "Cerro Negro", "Alberdi", "Ilva", "Lourdes"];

  // Solo ids propios: evita que "constructor" o "toString" se lean como tipos heredados de Object.
  function tipo(id) { return typeof id === "string" && Object.prototype.hasOwnProperty.call(TIPOS, id) ? TIPOS[id] : null; }
  function tiposDeRubro(rubro) { return Object.values(TIPOS).filter((t) => t.rubro === rubro); }

  O.taxonomia = { RUBROS, TIPOS, MARCAS, tipo, tiposDeRubro };
})(globalThis.Obrix = globalThis.Obrix || {});

/* ── motor/base/alias-extra.js ── */
/* Obrix · alias-extra.js
 * Alias adicionales aprendidos de cómo escriben los locales sus productos.
 * Se cargan ANTES de normalizar.js, que arma su índice con los alias de cada tipo.
 * Formato: { tipoId: ["alias en minúsculas y sin tildes", ...] }. Solo tipos existentes
 * (si un tipo no está en la taxonomía, sus alias se ignoran).
 * Las abreviaturas ("int.", "c/", "p/", "LN") no van acá: las expande normalizar.js.
 * Ojo: un alias corto o genérico puede traer falsos positivos; preferí frases de 2 o más palabras.
 */
(function (O) {
  "use strict";
  const EXTRA = {
    // Ladrillos: la medida completa desempata entre huecos ("12x18x33" lleva 18 adentro)
    ladrillo_hueco_8: ["8 x 18 x 33", "hueco 8 x 18 x 33"],
    ladrillo_hueco_12: ["12 x 18 x 33", "hueco 12 x 18 x 33"],
    ladrillo_hueco_18: ["18 x 18 x 33", "hueco 18 x 18 x 33"],
    // Químicos y adhesivos
    adhesivo_porcelanato: ["klaukol porcelanato", "adhesivo para porcelanatos", "pegamento para porcelanato", "klaukol para porcelanato"],
    adhesivo_ceramico: ["klaukol impermeable", "adhesivo para ceramica", "pegamento para ceramicos"],
    membrana_asfaltica: ["membrana aluminizada", "membrana asfaltica con aluminio"],
    membrana_liquida: ["recuplast techos", "impermeabilizante para techos"],
    // Construcción en seco
    montante_70: ["perfil montante 70", "montante 69"],
    solera_70: ["perfil solera 70", "solera 69"],
    tornillo_t2: ["tornillo t2 punta aguja", "t2 aguja"],
    // Pinturería
    latex_exterior: ["latex para frentes", "latex frentes", "pintura para frentes"],
    latex_cielorraso: ["latex para cielorrasos", "pintura para cielorrasos", "latex cielorrasos"],
    bandeja_pintura: ["bandeja para rodillo", "bandeja pintor"],
    // Sanitarios
    griferia_lavatorio: ["monocomando para lavatorio", "griferia para lavatorio", "juego lavatorio"],
    griferia_bidet: ["monocomando bidet", "monocomando para bidet", "griferia para bidet", "juego bidet"],
    griferia_ducha: ["griferia para ducha", "juego ducha"],
    llave_paso_20: ["llave de paso termofusion 20", "llave de paso 20 mm", "llave esferica", "valvula esferica"],
    // Cerámicas
    revestimiento_pared: ["ceramica para pared", "ceramico para pared", "ceramica de pared", "revestimiento ceramico"],
    ceramico_piso: ["ceramica para piso", "ceramico para piso", "ceramica de piso"],
    ceramico_exterior: ["ceramica antideslizante", "piso antideslizante"],
    // Electricidad
    termica_2x20: ["termomagnetico", "interruptor termomagnetico", "llave termomagnetica", "termica bipolar"],
    disyuntor_2x40: ["interruptor diferencial", "disyuntor bipolar"],
    llave_punto: ["llave 1 punto", "llave un punto", "tecla 1 punto", "tecla un punto", "modulo 1 punto", "interruptor 1 punto", "llave de 1 punto"],
    cable_1_5: ["unipolar 1.5"],
    cable_2_5: ["unipolar 2.5"],
    cable_4: ["unipolar 4"],
    tablero_8: ["tablero 8 modulos", "tablero de 8 modulos"],
    lampara_led: ["lampara led 9 w", "bulbo led"],
    // Maderera
    liston_pino_2x1: ["liston 1 x 2", "liston pino 1 x 2"],
    tirante_pino_3x6: ["tirante de pino 3 x 6"],
    fenolico_18: ["multilaminado fenolico 18"]
  };
  for (const [id, lista] of Object.entries(EXTRA)) {
    const t = O.taxonomia.tipo(id);
    if (t) for (const a of lista) if (!t.alias.includes(a)) t.alias.push(a);
  }
  O.aliasExtra = { EXTRA };
})(globalThis.Obrix = globalThis.Obrix || {});

/* ── motor/base/normalizar.js ── */
/* Obrix · normalizar.js
 * Convierte texto libre (lo que escribe un comercio o un cliente) a la taxonomía estándar:
 *   "Cemento LN x50kg"  →  { tipoId: "cemento_portland", presentacion: 50 kg, marca: "Loma Negra" }
 * También resuelve búsquedas ("ladri" → ladrillos) y valida ofertas antes de publicarlas.
 * Es determinístico: no usa IA. La IA queda como respaldo para lo que esto no reconoce.
 *
 * Criterio: es peor asignar mal un tipo que dejarlo pendiente. Por eso, además de los alias,
 * hay EXCLUSIONES (palabras que indican otro producto: "cemento de contacto" no es cemento) y
 * MEDIDAS (si el texto trae una medida distinta de la del tipo, no es ese tipo: "térmica 2x25").
 * Solo la confianza "alta" se publica sin revisión; "media" y "baja" quedan pendientes.
 */
(function (O) {
  "use strict";
  const U = O.unidades, TX = O.taxonomia;

  // ───────────────────────────── 1. Texto ─────────────────────────────
  // Abreviaturas que usan los locales en sus planillas (se comparan sin el punto final).
  const ABREV = {
    int: "interior", ext: "exterior", esm: "esmalte", sint: "sintetico", sintet: "sintetico", lat: "latex", conv: "convertidor",
    pint: "pintura", unip: "unipolar", unipol: "unipolar", termof: "termofusion", termofus: "termofusion", tf: "termofusion",
    imperm: "impermeabilizante", membr: "membrana", memb: "membrana", liq: "liquida", asf: "asfaltica", alum: "aluminio",
    adh: "adhesivo", adhes: "adhesivo", ceram: "ceramico", porc: "porcelanato", porcel: "porcelanato", lad: "ladrillo",
    ladr: "ladrillo", cem: "cemento", plast: "plastico", fij: "fijador", sell: "sellador", transp: "transparente", bco: "blanco",
    blco: "blanco", ngo: "negro", galv: "galvanizado", rect: "rectangular", octog: "octogonal", oct: "octogonal",
    dif: "diferencial", difer: "diferencial", termomag: "termomagnetica", tm: "termomagnetica", inod: "inodoro",
    lavat: "lavatorio", grif: "griferia", monoc: "monocomando", monocom: "monocomando", corrug: "corrugado", hierr: "hierro",
    ln: "loma negra", gde: "grande", unid: "u", antiox: "antioxido", conex: "conexion", cto: "cemento"
  };

  /**
   * Minúsculas, sin tildes, coma decimal → punto, número separado de su unidad ("20LTS" → "20 lts"),
   * "45x45" → "45 x 45", abreviaturas expandidas ("int." → "interior", "c/" → "con", "p/" → "para",
   * "c/u" → "x 1 u"), pulgadas como "pulg", "N°20" → "n 20", "int/ext" → "intext".
   */
  function normalizarTexto(s) {
    let t = U.sinTildes(String(s || "")).toLowerCase();
    t = t.replace(/(\d)\s*(?:"|”|″|''|pulgadas?\b|pulg\b\.?)/g, "$1 pulg ")
      .replace(/\b(?:int|interior)\.?\s*(?:\/|-|\by\b|\be\b)\s*(?:ext|exterior)\b\.?/g, " intext ")
      .replace(/\b(?:ext|exterior)\.?\s*(?:\/|-|\by\b|\be\b)\s*(?:int|interior)\b\.?/g, " intext ")
      .replace(/\bc\s*\/\s*u\b\.?/g, " x 1 u ")
      .replace(/\bc\s*\/\s*/g, " con ").replace(/\bp\s*\/\s*/g, " para ").replace(/\bs\s*\/\s*/g, " sin ")
      .replace(/\bn\s*[°º]\s*|\bnro\.?\s*(?=\d)|#\s*(?=\d)/g, " n ")
      .replace(/[°º]/g, " ").replace(/ø/g, " diam ")
      .replace(/(^|[^\d.,])([1-9]\d{0,2})\.(\d{3})(?![\d.,])/g, "$1$2$3")      // 1.000 → 1000 (miles)
      .replace(/(\d),(\d)/g, "$1.$2")
      .replace(/(\d)\s*x\s*(?=\d)/g, "$1 x ")
      .replace(/(^|[\s(])x(?=\d)/g, "$1x ")
      .replace(/(\d)([a-z²³])/g, "$1 $2")
      .replace(/[^a-z0-9.²³/ ]+/g, " ")
      .replace(/(\D)\/|\/(?=\D)|^\/|\/$/g, "$1 ");
    return t.split(/\s+/).map((w) => w.replace(/^\.+|\.+$/g, "")).filter(Boolean)
      .map((w) => (ABREV[w] !== undefined ? ABREV[w] : w)).join(" ").replace(/\s+/g, " ").trim();
  }
  /** Singular aproximado: "interiores" → "interior", "paredes" → "pared", "cables" → "cable", "tomas" → "toma". */
  const raiz = (t) => (t.length > 5 && /[aeiou][rlnd]es$/.test(t) ? t.slice(0, -2) : t.length > 3 && t.endsWith("s") ? t.slice(0, -1) : t);
  const VACIAS = new Set(["de", "del"]);  // "cinta de enmascarar" = "cinta enmascarar"
  const tokensDe = (n) => n.split(" ").filter(Boolean).map(raiz).filter((x) => !VACIAS.has(x));
  const tokens = (s) => tokensDe(normalizarTexto(s));

  // ───────────────────────────── 2. Marcas ─────────────────────────────
  // Marcas habituales que no están en la taxonomía, y formas abreviadas de escribirlas.
  const MARCAS_EXTRA = ["Casablanca", "Petrilac", "El Galgo", "Atlas", "Tacsa", "Fischer", "Bellota", "Philips", "Osram",
    "Macroled", "Kalop", "Richi", "Genrod", "Tubelectric", "Megaflex", "Emapi", "Pulpito", "Fortex", "Duke", "Kekol", "Saint Gobain",
    "Durax", "Biassoni", "Rotoplas", "Duratop", "Amanco", "Latyn", "Saladillo", "Cortines", "San Pietro", "Vite", "Stanley",
    "Tramontina", "Bulonfer", "Fadeco", "Plastiferro", "Hidromet", "Sinteplast", "Revear", "Weber", "Pierri", "Scop"];
  const MARCA_ALIAS = { "loma negra": "Loma Negra", sherwin: "Sherwin Williams", "sherwin williams": "Sherwin Williams",
    hydro3: "Hydro 3", "aqua system": "Acqua System", "acqua system": "Acqua System" };
  const MARCAS = [];
  for (const m of [...TX.MARCAS, ...MARCAS_EXTRA]) if (!MARCAS.some((x) => x.nombre === m)) MARCAS.push({ nombre: m, n: normalizarTexto(m) });
  for (const [a, m] of Object.entries(MARCA_ALIAS)) MARCAS.push({ nombre: m, n: normalizarTexto(a) });
  const MARCAS_TOK = MARCAS.map((m) => m.n.split(" ").map(raiz));

  function detectarMarca(texto) {
    const t = " " + normalizarTexto(texto) + " ";
    let mejor = null;
    for (const m of MARCAS) if (t.includes(" " + m.n + " ") && (!mejor || m.n.length > mejor.n.length)) mejor = m;
    return mejor ? mejor.nombre : null;
  }
  /**
   * Obrix integrado: toma la tabla de marcas del catálogo como fuente de nombres.
   * Cada marca del catálogo (con sus alias) pasa a devolverse con su nombre del catálogo;
   * las marcas que el motor ya conocía con otra forma de escribir quedan unificadas.
   */
  function usarMarcas(lista) {
    for (const marca of lista || []) {
      const formas = [marca.nombre, ...(marca.alias || [])].map(normalizarTexto).filter(Boolean);
      for (const m of MARCAS) if (formas.includes(m.n)) m.nombre = marca.nombre;
      for (const n of formas) if (!MARCAS.some((m) => m.n === n)) MARCAS.push({ nombre: marca.nombre, n });
    }
    MARCAS_TOK.length = 0;
    for (const m of MARCAS) MARCAS_TOK.push(m.n.split(" ").map(raiz));
  }
  // Código interno al principio de la línea ("1001 Tarugo…", "cod 334 …", "art. A1203 …").
  const ES_CODIGO = /^(?:cod|codigo|art|sku|ref|[a-z]{0,3}\d{3,}[a-z]?)$/;
  /** Índice de la primera palabra que no es código ni marca ("40101 Alba látex interior" → 2). */
  function inicioSinMarca(tok) {
    let i = 0, avanzo = true;
    while (avanzo && i < tok.length) {
      avanzo = false;
      if (ES_CODIGO.test(tok[i]) && i < tok.length - 1) { i++; avanzo = true; continue; }
      for (const mt of MARCAS_TOK) if (mt.every((x, j) => tok[i + j] === x)) { i += mt.length; avanzo = true; break; }
    }
    return i < tok.length ? i : 0;
  }

  // ───────────────────────────── 3. Índice de alias ─────────────────────────────
  const INDICE = [];
  for (const t of Object.values(TX.TIPOS)) {
    const vistos = new Set();
    for (const a of [...t.alias, t.nombre]) {
      const n = normalizarTexto(a);
      if (!n || vistos.has(n)) continue;
      vistos.add(n);
      INDICE.push({ tipoId: t.id, tok: tokensDe(n), largo: n.replace(/\s|\bdel?\b/g, "").length });
    }
  }

  function posicionContigua(hay, aguja) {
    outer: for (let i = 0; i + aguja.length <= hay.length; i++) {
      for (let j = 0; j < aguja.length; j++) if (hay[i + j] !== aguja[j]) continue outer;
      return i;
    }
    return -1;
  }

  // ───────────────────────────── 4. Exclusiones y medidas ─────────────────────────────
  // Si aparece alguna de estas palabras, el producto NO es ese tipo (aunque coincida un alias).
  const ACCESORIOS_CANIO = "codos?|cuplas?|tes?|tees?|bujes?|tapon|tapones|union|uniones|llaves?|curvas?|ramal|ramales|reduccion|tapas?|valvulas?|" +
    "niples?|termofusora|abrazaderas?|grampas?|conector|conectores|salidas?|terminal|tijeras?|boquillas?|sifon|sifones|rejillas?|inspeccion|" +
    "embudo|sombrerete|adhesivo|pegamento|limpiador|camara|piletas?|accesorios?|kit|mecha|matrices|cortacanos?";
  const MADERAS_OTRAS = "eucalipto|quebracho|saligna|lapacho|algarrobo|cedro|paraiso|guatambu|hierro|metalico|aluminio";
  const EXCLUYE_TXT = {
    cemento_portland: "contacto|blanco|rapido|plastico|refractario|albanileria|cola|adhesivo|asfaltico|epoxi|pvc|alisado|alisador",
    cal_hidraulica: "pintura|a la cal|viva|agricola|dolomita|dolomitica|calcio|cloruro|calcarea|calcareo",
    arena_gruesa: "silice|silica|filtro|pileta|gatos?|sanitaria|zeolita|playa|decorativa|colores?|sorbente|cuarzo",
    arena_fina: "silice|silica|filtro|pileta|gatos?|sanitaria|zeolita|playa|decorativa|colores?|sorbente|cuarzo",
    piedra_partida: "laja|lajas|amolar|esmeril|afilar|mar del plata|bola|canto rodado|decorativa|marmol|revestimiento|lavada|binder|pomez|caliza|blanca|piedra de",
    ladrillo_comun: "refractarios?|hueco|huecos|visto|maquina|prensado|block|bloques?|telgopor|vidrio",
    ladrillo_hueco_8: "telgopor|eps|block|bloques?|vidrio|losa|bovedilla|portante|refractario",
    ladrillo_hueco_12: "telgopor|eps|block|bloques?|vidrio|losa|bovedilla|portante|refractario",
    ladrillo_hueco_18: "telgopor|eps|block|bloques?|vidrio|losa|bovedilla|refractario",
    ladrillo_refractario: "mortero|cemento|tierra|placas?|pintura|adhesivo",
    hierro_6: "liso|angulo|planchuela|perfil|tubo|cano|roscada|roscado|cuadrado|ipn|upn|malla|alambre|clavos?|separador|separadores|estribos?",
    hierro_8: "liso|angulo|planchuela|perfil|tubo|cano|roscada|roscado|cuadrado|ipn|upn|malla|alambre|clavos?|separador|separadores|estribos?",
    hierro_10: "liso|angulo|planchuela|perfil|tubo|cano|roscada|roscado|cuadrado|ipn|upn|malla|alambre|clavos?|separador|separadores|estribos?",
    malla_sima: "fibra|vidrio|plastica|mosquitero|sombra|cerco|romboidal|gallinero|tejido|metal desplegado",
    alambre_negro: "galvanizado|puas|tejido|romboidal|tension|olimpico",
    hidrofugo: "siliconado|repelente|hidrorepelente|pintura|membrana",
    adhesivo_ceramico: "contacto|universal|madera|pvc|epoxi|poxi|montaje|vinilico|cinta|silicona|porcelanatos?|telgopor|durlock",
    adhesivo_porcelanato: "contacto|universal|madera|pvc|epoxi|poxi|montaje|vinilico|cinta|silicona|telgopor",
    pastina: "epoxi|epoxica|llana|espatula|goma",
    membrana_liquida: "asfaltica|rollo|manta|geotextil|tela|fieltro|cinta",
    membrana_asfaltica: "liquida|pasta|pintura|cinta|autoadhesiva|soplete|garrafa|imprimacion|frio",
    placa_yeso: "rh|verde|humedad|ignifuga|roja|cementicia|superboard|masilla|cintas?|tornillos?|perfil|montante|solera|esquinero|bunas?|cantonera|tarugos?|registro|desmontable|cielorraso desmontable",
    montante_70: "madera|pino|eucalipto|tornillos?",
    solera_70: "madera|pino|eucalipto|tornillos?",
    tornillo_t2: "mecha|t1|t3|hexagonal|madera|chapa|fix|tirafondo",
    latex_interior: "exterior|frentes?|intext|cielorrasos?|techos?|pisos?|membrana|impermeabilizante|ladrillos?|madera|aerosol|esmalte|tiza|pizarron|sintetico|piscinas?|pileta",
    latex_exterior: "intext|interior|revestimiento|textura|texturado|impermeabilizante|membrana|ladrillos?|pisos?|cielorrasos?|piscinas?|pileta",
    latex_cielorraso: "intext|exterior|membrana|impermeabilizante|chapa|chapas",
    fijador_sellador: "poliuretanico|poliuretano|pu|juntas?|cartucho|pomo|silicona|siliconado|techos?|madera|aceite|aguarras|solvente|sintetico|vidrios?|bano|sanitario|marmol|ladrillos?|pisos?|hormigon",
    enduido: "durlock|placas?|juntas?|vidrios?|epoxi|poxi|madera|automotor|exterior|exteriores",
    esmalte_sintetico: "al agua|agua|aerosol|epoxi|epoxico|poliuretanico|pisos?|horno|alta temperatura|3 en 1|convertidor|antioxido|unas|diluyente|thinner|aguarras|removedor|solvente|barniz",
    convertidor_oxido: "esmalte|sintetico|3 en 1|aerosol",
    rodillo: "mini|espuma|esponja|goma|textur\\w*|epoxi|repuesto|cabo|extensible|extension|flock|para esmalte|bandeja",
    pincel: "artistico|escolar|set|juego|kit|pinceleta|angular|redondo",
    bandeja_pintura: "portacables?|cables?|ducha|herramientas?|organizador|horno|cocina|hielo",
    cinta_papel: "microperforada|juntas?|durlock|placas?|tramada|malla|fibra|aisladora|teflon|doble faz|embalar|embalaje|transparente|ducto|americana|aluminio|antideslizante|metrica|peligro|senalizacion",
    lija_agua: "disco|banda|tela|esmeril|lijadora|taco|esponja|antiempaste|madera|fierro|hierro",
    nylon_cobertor: "cano|manguera|expandido|espuma|bolsas?|tanque|tubo|burbuja|stretch|film|cinta",
    espatula: "dentada|llana",
    clavos: "sin cabeza|cabeza de plomo|techo|espiralado|galvanizado|acero|tapicero|chapa|clavadora|pistola",
    tarugo_8: "durlock|placa|mariposa|basculante|metalico",
    silicona: "barra|pistola|termofusible|aerosol|lubricante|spray|alta temperatura|roja|automotor",
    espuma_poliuretano: "pistola|limpiador|removedor",
    guantes: "descartables?|examen|cocina|horno",
    balde_albanil: "latex|pintura|enduido|membrana|pastina|fijador|sellador|impermeabilizante|hidrofugo|esmalte|masilla|recuplast|ceresita|intext|adhesivo|revestimiento|yeso|grasa|cloro|pegamento|kg",
    cuchara_albanil: "cucharin|jardin|jardinero|helado|cocina",
    fratacho: "esponja|goma|madera|metalico|acero|llana",
    nivel: "laser|optico|digital|agua|manguera|nivelador|autonivelante",
    parrilla_hierro: "electrica|horno|portatil|plegable|kit|grill|bifera|gas",
    inodoro: "tapa|asiento|flotante|valvula|conexion|brida|sopapa|repuesto|kit|botonera|deposito|pulsador|corto|infantil|quimico|portatil|cepillo|limpiador|aro|fijacion|tornillos?|bulon",
    bidet: "tapa|asiento|sopapa|sifon|valvula|desague|repuesto|griferia|canilla|grifo|monocomando|juego",
    lavatorio: "tapa|sopapa|sifon|valvula|desague|repuesto|griferia|canilla|grifo|monocomando|columna sola|mueble|vanitory|juego|colgar|apoyo|sobre mesada|sobremesada|empotrar",
    griferia_lavatorio: "repuesto|cartucho|vastago|cabezal|aireador|volante|manija|flor|brazo|cocina|pileta",
    griferia_bidet: "repuesto|cartucho|vastago|cabezal|aireador|volante|manija|flor|brazo",
    griferia_ducha: "repuesto|cartucho|vastago|cabezal|aireador|volante|manija|flor|brazo|electrica|barral",
    canio_termofusion_20: ACCESORIOS_CANIO,
    codo_termofusion_20: "rosca|roscado|hembra|macho|inserto|metalico|bronce|pvc|curva",
    llave_paso_20: "gas|lavarropas|termica|luz|punto|puntos",
    flexible_mallado: "gas|ducha|telefono|cables?|electricidad|corrugado|manguera",
    canio_pvc_110: ACCESORIOS_CANIO,
    canio_pvc_40: ACCESORIOS_CANIO,
    pileta_patio: "tapa|marco|repuesto",
    ceramico_piso: "exterior|antideslizante|pared|revestimiento|azulejos?|ladrillos?|cortadora|cortador|disco|mecha|adhesivo|pegamento|pastina|crucetas|separador|klaukol|kg|vereda|panes|calcarea|granitica|loseta|vainilla|cemento|cinta|limpiador|sellador|zocalos?|guarda|listel|esquinero|para ceramicos?|para ceramica",
    ceramico_exterior: "pared|revestimiento|azulejos?|ladrillos?|cortadora|cortador|disco|mecha|adhesivo|pegamento|pastina|crucetas|klaukol|kg|vereda|panes|cinta|limpiador|sellador|zocalos?|guarda|listel|pintura",
    porcelanato: "adhesivo|pegamento|klaukol|pastina|crucetas|cortadora|cortador|disco|mecha|kg|zocalos?|limpiador|sellador|guarda|listel",
    revestimiento_pared: "plastico|texturado|acrilico|piedra|pvc|madera|vinilico|vinilo|siding|tarquini|revear|frentes?|adhesivo|pastina|kg|cortadora|disco|placas?|panel|chapa|telgopor|guarda|listel",
    zocalo_ceramico: "madera|mdf|pino|eucalipto|pvc|poliestireno|telgopor|aluminio|eps|melamina|vinilico",
    crucetas: "hierro|armadura|distanciador|distanciadores|estribos?|ladrillos?",
    cable_1_5: "taller|bipolar|tripolar|tetrapolar|subterraneo|sintenax|tpr|paralelo|coaxil|coaxial|utp|telefonico|alarma|envainado|vaina|acero|bajada",
    cable_2_5: "taller|bipolar|tripolar|tetrapolar|subterraneo|sintenax|tpr|paralelo|coaxil|coaxial|utp|telefonico|alarma|envainado|vaina|acero|bajada",
    cable_4: "taller|bipolar|tripolar|tetrapolar|subterraneo|sintenax|tpr|paralelo|coaxil|coaxial|utp|telefonico|alarma|envainado|vaina|acero|bajada",
    corrugado_3_4: "chapa|manguera|desague|drenaje|cloacal|conector|conectores|curva|cupla|caja",
    caja_rectangular: "estanca|exterior|paso|derivacion|herramientas?|organizadora|tablero",
    caja_octogonal: "estanca|exterior|paso|derivacion|herramientas?|organizadora|tablero",
    tomacorriente: "tv|television|telefono|telefonico|rj|rj11|rj45|datos|coaxil|coaxial|usb|macho|hembra|ficha|adaptador|zapatilla|prolongador|alargue|triple|estanca|exterior|agua|cocina",
    llave_punto: "termica|termomagnetica|paso|esferica|combinacion|combinada|dos puntos|2 puntos|3 puntos|tres puntos|exterior|estanca",
    termica_2x20: "zapatilla|prolongador|alargue|tablero|caja|kit",
    disyuntor_2x40: "tablero|caja|kit",
    tablero_8: "madera|dibujo|ajedrez|obra|termica|disyuntor",
    plafon_led: "60 x 60|tubo|reflector|proyector|emergencia",
    lampara_led: "reflector|proyector|tubo|dicroica|guirnalda|tira|pie|velador|colgante|solar|emergencia|linterna|portalamparas?|halogena|halogeno|incandescente|bajo consumo|fluorescente",
    fenolico_18: "film|melamina",
    mdf_18: "melamina|melaminico|melaminica|enchapado|zocalos?|moldura|varilla",
    tirante_pino_3x6: MADERAS_OTRAS,
    liston_pino_2x1: MADERAS_OTRAS
  };
  // Aplica a todos los tipos: no son productos.
  const EXCLUYE_TODO = /\b(?:alquiler|flete|envio|mano de obra|colocacion|servicio)\b/;
  const EXCLUYE = {};
  for (const [id, pal] of Object.entries(EXCLUYE_TXT)) EXCLUYE[id] = new RegExp("(?:^|\\s)(?:" + pal + ")(?=\\s|$)");

  // Lectores de medidas sobre el texto normalizado.
  const nums = (t, re) => [...t.matchAll(re)].map((m) => parseFloat(m[1]));
  const mm = (t) => nums(t, /(?:^|\s)(\d+(?:\.\d+)?) (?:mm²|mm2|mm)(?=\s|$)/g);
  const cm = (t) => nums(t, /(?:^|\s)(\d+(?:\.\d+)?) cm(?=\s|$)/g);
  const watts = (t) => nums(t, /(?:^|\s)(\d+(?:\.\d+)?) (?:w|watts?)(?=\s|$)/g);
  const amperes = (t) => nums(t, /(?:^|\s)(\d+) (?:a|amp|amperes?)(?=\s|$)/g);
  const polosAmp = (t) => [...t.matchAll(/(?:^|\s)(\d) x (\d+)(?=\s|$)/g)].map((m) => m[1] + "x" + m[2]);
  const pulgadas = (t) => [...t.matchAll(/(?:^|\s)(\d+ \d\/\d|\d\/\d|\d+) pulg(?=\s|$)/g)].map((m) => m[1]);
  const fracciones = (t) => [...t.matchAll(/(?:^|\s)(\d\/\d)(?=\s|$)/g)].map((m) => m[1]);
  const LARGO = "(?:m|mt|mts|metro|metros|cm)";
  /** Número que sigue a una palabra ("hierro 8", "pvc de 110"), si no es un largo ("barra 12 mts"). */
  const numTras = (t, palabras) => nums(t, new RegExp("(?:^|\\s)(?:" + palabras + ")(?: de| del| n| diam)? (\\d+(?:\\.\\d+)?)(?!\\s" + LARGO + "(?:\\s|$))(?=\\s|$)", "g"));
  const dims3 = (t) => { const m = t.match(/(?:^|\s)(\d+) x (\d+) x (\d+)(?=\s|$)/); return m ? [+m[1], +m[2], +m[3]] : null; };

  /** Devuelve el motivo si la medida del texto no es la del tipo, o null. */
  function soloSi(valores, permitidos, que) {
    if (!valores.length || valores.some((v) => permitidos.includes(v))) return null;
    return `${que} ${valores[0]} (el tipo es ${permitidos[0]})`;
  }
  const diametro = (t, n, palabras) => soloSi([...numTras(t, palabras), ...mm(t).filter((v) => v >= 6)], [n], "diámetro");
  const MEDIDA = {
    hierro_6: (t) => soloSi([...numTras(t, "hierro|aletado|barra|diam"), ...mm(t)], [6], "diámetro"),
    hierro_8: (t) => soloSi([...numTras(t, "hierro|aletado|barra|diam"), ...mm(t)], [8], "diámetro"),
    hierro_10: (t) => soloSi([...numTras(t, "hierro|aletado|barra|diam"), ...mm(t)], [10], "diámetro"),
    ladrillo_hueco_8: (t) => soloSi(dims3(t) ? [dims3(t)[0]] : numTras(t, "hueco"), [8], "medida"),
    ladrillo_hueco_12: (t) => soloSi(dims3(t) ? [dims3(t)[0]] : numTras(t, "hueco"), [12], "medida"),
    ladrillo_hueco_18: (t) => soloSi(dims3(t) ? [dims3(t)[0]] : numTras(t, "hueco"), [18], "medida"),
    malla_sima: (t) => soloSi(mm(t), [4.2], "alambre de"),
    alambre_negro: (t) => soloSi(numTras(t, "n"), [17], "calibre N°"),
    piedra_partida: (t) => { const m = t.match(/(?:^|\s)(\d{1,2})(?:\/| a | )(\d{2})(?=\s|$)/); return m && !(m[1] === "6" && m[2] === "20") ? `granulometría ${m[1]}-${m[2]} (el tipo es 6-20)` : null; },
    membrana_asfaltica: (t) => soloSi(mm(t), [4], "espesor"),
    fijador_sellador: (t) => !/(?:^|\s)fijador(?=\s|$)/.test(t) && /(?:^|\s)(?:acrilico|ml|cc)(?=\s|$)/.test(t) ? "parece un sellador de juntas, no un fijador" : null,
    placa_yeso: (t) => soloSi(mm(t), [12.5], "espesor"),
    montante_70: (t) => soloSi([...numTras(t, "montante"), ...mm(t)], [70, 69], "ancho"),
    solera_70: (t) => soloSi([...numTras(t, "solera"), ...mm(t)], [70, 69], "ancho"),
    cinta_papel: (t) => soloSi(mm(t), [24, 25], "ancho"),
    lija_agua: (t) => soloSi(nums(t, /(?:^|\s)(\d{2,4})(?=\s|$)/g).filter((v) => v >= 36), [120], "grano"),
    canio_termofusion_20: (t) => diametro(t, 20, "termofusion|fusion|diam"),
    codo_termofusion_20: (t) => diametro(t, 20, "termofusion|fusion|diam") || (/(?:^|\s)45(?=\s|$)/.test(t) ? "codo a 45° (el tipo es a 90°)" : null),
    llave_paso_20: (t) => soloSi([...fracciones(t), ...pulgadas(t), ...mm(t).map(String)], ["1/2", "20"], "medida"),
    flexible_mallado: (t) => soloSi(cm(t), [40], "largo"),
    canio_pvc_110: (t) => diametro(t, 110, "pvc|cano|diam"),
    canio_pvc_40: (t) => diametro(t, 40, "pvc|cano|diam"),
    cable_1_5: (t) => cableOtro(t, 1.5),
    cable_2_5: (t) => cableOtro(t, 2.5),
    cable_4: (t) => cableOtro(t, 4),
    corrugado_3_4: (t) => soloSi([...fracciones(t), ...pulgadas(t), ...mm(t).map(String)], ["3/4", "20"], "medida"),
    tomacorriente: (t) => soloSi(amperes(t), [10], "corriente"),
    termica_2x20: (t) => /(?:^|\s)(?:unipolar|tripolar|tetrapolar)(?=\s|$)/.test(t) ? "otra cantidad de polos (el tipo es bipolar)" : soloSi(polosAmp(t), ["2x20"], "capacidad") || soloSi(amperes(t), [20], "corriente"),
    disyuntor_2x40: (t) => /(?:^|\s)(?:tetrapolar|4 polos)(?=\s|$)/.test(t) ? "tetrapolar (el tipo es bipolar)" : soloSi(polosAmp(t), ["2x40"], "capacidad") || soloSi(amperes(t), [40], "corriente"),
    tablero_8: (t) => soloSi(nums(t, /(?:^|\s)(\d+) (?:modulos?|bocas?|polos?|mod|circuitos?)(?=\s|$)/g), [8], "módulos:"),
    plafon_led: (t) => soloSi(watts(t), [18], "potencia"),
    lampara_led: (t) => soloSi(watts(t), [9], "potencia"),
    fenolico_18: (t) => soloSi(mm(t), [18], "espesor"),
    mdf_18: (t) => soloSi(mm(t), [18], "espesor"),
    tirante_pino_3x6: (t) => soloSi(polosAmp(t).filter((x) => x.split("x").every((n) => +n <= 12)), ["3x6", "6x3"], "escuadría"),
    liston_pino_2x1: (t) => soloSi(polosAmp(t).filter((x) => x.split("x").every((n) => +n <= 12)), ["2x1", "1x2"], "escuadría")
  };
  /** Cable: otra sección, o varios conductores ("2 x 1.5" = cable tipo taller). */
  function cableOtro(t, seccion) {
    if (/(?:^|\s)[2-5] x (?:0\.75|1|1\.5|2\.5|4|6|10)(?!\s(?:m|mt|mts|metro|metros)(?:\s|$))(?=\s|$)/.test(t)) return "cable de varios conductores";
    return soloSi([...numTras(t, "cable|unipolar"), ...mm(t)], [seccion], "sección");
  }

  // ───────────────────────────── 5. Detección del tipo ─────────────────────────────
  /**
   * Analiza un texto: candidatos (ya filtrados por exclusiones y medidas) y descartados con su motivo.
   * Puntaje por alias:
   *  - aparece contiguo: largo del alias (+2 por palabra); disperso: 60 % de eso
   *  - +5 si arranca en la primera palabra (sin contar la marca): el sustantivo principal suele ir primero
   *  - 50 % si aparece después de "para", "con" o "sin" (es un complemento: "pastina para cerámicos")
   */
  function analizar(texto) {
    const t = normalizarTexto(texto);
    const tok = tokensDe(t);
    const iCompl = tok.findIndex((x) => x === "para" || x === "con" || x === "sin");
    const inicio = inicioSinMarca(tok);
    const puntos = {};
    for (const e of INDICE) {
      let p = -1, s = 0;
      const pos = posicionContigua(tok, e.tok);
      if (pos >= 0) { p = pos; s = e.largo + 2 * e.tok.length; }
      else if (e.tok.every((x) => tok.includes(x))) { p = Math.min(...e.tok.map((x) => tok.indexOf(x))); s = 0.6 * (e.largo + 2 * e.tok.length); }
      if (!s) continue;
      if (p === 0 || p === inicio) s += 5;
      if (iCompl >= 0 && p > iCompl) s *= 0.5;
      if (!puntos[e.tipoId] || s > puntos[e.tipoId]) puntos[e.tipoId] = s;
    }
    const candidatos = [], descartados = [];
    const tt = " " + t + " ", ts = " " + tok.join(" ") + " ";  // tal cual y en singular
    for (const [tipoId, s] of Object.entries(puntos)) {
      const score = Math.round(s * 10) / 10;
      let motivo = null;
      if (EXCLUYE_TODO.test(t)) motivo = "no es un producto";
      else if (EXCLUYE[tipoId] && (EXCLUYE[tipoId].test(tt) || EXCLUYE[tipoId].test(ts))) motivo = `dice "${(tt.match(EXCLUYE[tipoId]) || ts.match(EXCLUYE[tipoId]))[0].trim()}"`;
      else if (MEDIDA[tipoId]) motivo = MEDIDA[tipoId](t);
      (motivo ? descartados : candidatos).push(motivo ? { tipoId, score, motivo } : { tipoId, score });
    }
    const orden = (a, b) => b.score - a.score || (a.tipoId < b.tipoId ? -1 : 1);
    return { texto: t, candidatos: candidatos.sort(orden), descartados: descartados.sort(orden) };
  }

  /** Ranking de tipos para un texto (sin los descartados por exclusión o por medida). */
  function detectarTipo(texto, max) {
    return analizar(texto).candidatos.slice(0, max || 5);
  }

  // ───────────────────────────── 6. Presentación ─────────────────────────────
  const RE_CANT = /(?:^|\s)(x\s|por\s)?(\d+(?:\.\d+)?)\s(kgs?|kilos?|kilogramos?|g|gr|grs|gramos?|tn|l|lt|lts|ltr|ltrs|litros?|ml|cc|cm3|m3|m³|mt3|mts3|m2|m²|mt2|mts2|m|mt|mts|metros?|mtl|cm|mm|u|un|uni|unidad|unidades)(?=\s|$)/g;
  const RE_SIN_NUM = /(?:^|\s)(?:x|por|el|la)\s(kg|kilo|m|mt|mts|metro|mtl|ml|m2|mts2|m²|m3|mts3|m³|u|un|unidad|l|lt|litro)(?=\s|$)/g;
  const RE_PACK = /(?:^|\s)x\s(\d+)(?=\s|$)/g;
  const RE_AREA = /(?:^|\s)(\d+(?:\.\d+)?)\s(?:(?:m|mt|mts|metros?)\s)?x\s(\d+(?:\.\d+)?)(?:\s(m|mt|mts|metros?))?(?=\s|$)/g;

  /**
   * Busca la presentación (cantidad + unidad del envase). Devuelve también avisos cuando hay dudas.
   *  - mm y cm son medidas del producto (diámetro, espesor, ancho), nunca el envase
   *  - "x 25 m" se prefiere a una cantidad suelta; "x m2", "x kg", "x metro", "c/u" = 1 de esa unidad
   *  - "bolsón" = 1 m³ (áridos); "1,20 x 2,40 m" = 2,88 m² en materiales que se venden por m²
   *  - "caja x 12" junto a "280 ml" es un pack de varios envases: queda para revisar
   */
  function presentacionDetallada(texto, tipo) {
    // "1/2 L", "1/4 kg", "1/2 bolsón": fracción seguida de unidad = cantidad (sin unidad es una medida: "llave 1/2")
    // Solo fracciones de envase (1/2, 1/4, 3/4, 1/8): "6/20" es una granulometría.
    const s = normalizarTexto(texto).replace(/(^|\s)([1-7])\/([248])\s(?=(?:kgs?|kilos?|g|gr|grs|l|lt|lts|litros?|ml|cc|bolson|m3|m|mt|mts|metros?)(?:\s|$))/g,
      (x, a, n, d) => (+n < +d ? `${a}${n / d} ` : x));
    const mag = tipo ? U.magnitudDe(tipo.unidadBase) : null;
    const conv = (c) => !tipo || U.convertir(1, c.unidad, tipo.unidadBase, tipo.equiv) != null;
    const explicitas = [], packs = [], sinNumero = [];
    let m;
    RE_CANT.lastIndex = 0;
    while ((m = RE_CANT.exec(s))) {
      const unidad = U.normalizarUnidad(m[3], mag);
      if (!unidad || unidad === "mm" || unidad === "cm") continue;
      explicitas.push({ cantidad: parseFloat(m[2]), unidad, conX: !!m[1] });
    }
    RE_PACK.lastIndex = 0;
    while ((m = RE_PACK.exec(s))) {
      const sigue = s.slice(m.index + m[0].length).trim().split(" ")[0];
      const antes = s.slice(0, m.index).trim().split(" ").pop();
      if (/^\d/.test(antes) || sigue === "x") continue; // es una medida (12 x 18 x 33), no un pack
      if (!U.normalizarUnidad(sigue, mag) && sigue !== "pulg") packs.push({ cantidad: parseFloat(m[1]), unidad: "u", conX: true });
    }
    RE_SIN_NUM.lastIndex = 0;
    while ((m = RE_SIN_NUM.exec(s))) { const unidad = U.normalizarUnidad(m[1], mag); if (unidad) sinNumero.push({ cantidad: 1, unidad }); }
    const nb = s.match(/(?:^|\s)(\d+(?:\.\d+)?) bolson(?=\s|$)/);
    if (nb) sinNumero.push({ cantidad: parseFloat(nb[1]), unidad: "m³" });
    else if (/(?:^|\s)medio bolson(?=\s|$)/.test(s)) sinNumero.push({ cantidad: 0.5, unidad: "m³" });
    else if (/(?:^|\s)bolson(?=\s|$)/.test(s)) sinNumero.push({ cantidad: 1, unidad: "m³" });
    if (/(?:^|\s)millar(?=\s|$)/.test(s)) sinNumero.push({ cantidad: 1000, unidad: "u" });
    // "Montante 70 x 2,60": un número con decimales después de "x" y sin unidad, en algo que se vende por metro, es el largo.
    if (tipo && tipo.unidadBase === "m") {
      const RE_LARGO = /(?:^|\s)x\s(\d+\.\d+)(?=\s|$)/g;
      while ((m = RE_LARGO.exec(s))) {
        const sigue = s.slice(m.index + m[0].length).trim().split(" ")[0];
        const v = parseFloat(m[1]);
        if (!U.normalizarUnidad(sigue, mag) && v >= 0.5 && v <= 13) explicitas.push({ cantidad: v, unidad: "m", conX: true });
      }
    }
    let area = null;
    if (tipo && tipo.unidadBase === "m²") {
      RE_AREA.lastIndex = 0;
      while ((m = RE_AREA.exec(s))) {
        const a = parseFloat(m[1]), b = parseFloat(m[2]);
        if (m[3] || (a <= 10 && b <= 10 && /\./.test(m[1] + m[2]))) { area = { cantidad: Math.round(a * b * 1000) / 1000, unidad: "m²" }; break; }
      }
    }
    const avisos = [];
    const utiles = [...explicitas, ...packs].filter(conv);
    let elegida = null;
    if (utiles.length) {
      elegida = utiles.find((c) => c.conX) || utiles[utiles.length - 1];
      const tam = (c) => (tipo ? U.convertir(c.cantidad, c.unidad, tipo.unidadBase, tipo.equiv) : c.cantidad);
      const distintas = new Set(utiles.map((c) => Math.round(tam(c) * 1e6)));
      if (distintas.size > 1 && utiles.filter((c) => c.conX).length !== 1) avisos.push("Hay más de una cantidad en el texto: revisá cuál es el envase.");
      const sn = sinNumero.filter(conv);
      if (sn.length && sn.some((c) => Math.abs(tam(c) - tam(elegida)) > 1e-9)) avisos.push("No queda claro si el precio es por envase o por unidad: revisalo.");
      if (elegida.unidad !== "u" && packs.some((p) => p.cantidad > 1)) avisos.push(`Parece un pack de ${packs[0].cantidad} envases: confirmá el precio por envase.`);
    } else if (area) elegida = area;
    else if (sinNumero.filter(conv).length) elegida = sinNumero.filter(conv)[0];
    return elegida ? { cantidad: elegida.cantidad, unidad: elegida.unidad, avisos } : { cantidad: null, unidad: null, avisos };
  }

  /** Presentación (cantidad + unidad) que se puede pasar a la unidad base del tipo, o null. */
  function parsearPresentacion(texto, tipo) {
    const p = presentacionDetallada(texto, tipo);
    return p.cantidad != null ? { cantidad: p.cantidad, unidad: p.unidad } : null;
  }

  // ───────────────────────────── 7. Ofertas ─────────────────────────────
  /** Revisa que una oferta se pueda comparar: tipo conocido, presentación convertible y precio. */
  function validarOferta(o) {
    const errores = [];
    const t = TX.tipo(o.tipoId);
    if (!t) errores.push("Elegí qué material es.");
    if (!(o.precio > 0)) errores.push("Falta el precio.");
    let tamBase = null;
    if (t) {
      if (!(o.cantidad > 0) || !o.unidad) errores.push("Falta la presentación (cantidad y unidad).");
      else {
        tamBase = U.convertir(o.cantidad, o.unidad, t.unidadBase, t.equiv);
        if (tamBase == null) errores.push(`No se puede pasar ${o.unidad} a ${t.unidadBase} para este material.`);
      }
    }
    return { ok: !errores.length, errores, tamBase, precioBase: tamBase ? o.precio / tamBase : null };
  }

  /** Tamaño fuera de lo razonable frente a los envases habituales del tipo (suele ser un error de lectura). */
  function presentacionRara(p, tipo) {
    const tam = U.convertir(p.cantidad, p.unidad, tipo.unidadBase, tipo.equiv);
    const ref = tipo.presentaciones.map((x) => U.convertir(x.cantidad, x.unidad, tipo.unidadBase, tipo.equiv)).filter((x) => x > 0);
    if (!(tam > 0) || !ref.length) return false;
    return tam < Math.min(...ref) / 10 || tam > Math.max(...ref) * 50;
  }

  const UMBRAL_ALTA = 10, UMBRAL_BAJA = 6;

  /**
   * Producto escrito por un comercio → propuesta normalizada para que la confirme.
   * confianza: "alta" (tipo claro y presentación encontrada), "media" (hay que revisar), "baja" (no se reconoció).
   * Campos extra (opcionales): sugerido (tipo que parecía pero se descartó) y descartados [{ tipoId, score, motivo }].
   */
  function normalizarProducto(texto, precio) {
    const a = analizar(texto);
    const candidatos = a.candidatos.slice(0, 5);
    const top = candidatos[0];
    const tipo = top ? TX.tipo(top.tipoId) : null;
    const advertencias = [];
    let presentacion = null;
    if (tipo) {
      const pd = presentacionDetallada(texto, tipo);
      if (pd.cantidad != null) { presentacion = { cantidad: pd.cantidad, unidad: pd.unidad }; advertencias.push(...pd.avisos); }
      else if (tipo.presentaciones.length === 1 && tipo.presentaciones[0].unidad === "u" && tipo.presentaciones[0].cantidad === 1) presentacion = { cantidad: 1, unidad: "u" };
      else { presentacion = { cantidad: 1, unidad: tipo.unidadBase }; advertencias.push(`No encontramos la presentación: tomamos el precio por ${tipo.unidadBase}.`); }
      if (pd.cantidad != null && presentacionRara(presentacion, tipo)) advertencias.push(`La presentación (${U.formatear(presentacion.cantidad, presentacion.unidad)}) es rara para ${tipo.nombre.toLowerCase()}: revisala.`);
    }
    if (tipo && /\+/.test(String(texto))) advertencias.push("Parece un combo de varios productos: revisá si se vende junto.");
    const ambiguo = candidatos.length > 1 && candidatos[1].score >= 0.8 * top.score;
    if (ambiguo) advertencias.push("Puede ser más de un material: revisá cuál es.");
    const desc = a.descartados[0];
    // Si el mejor alias se descartó y lo que queda es mucho más débil, no se promueve solo.
    if (top && desc && desc.score > top.score && top.score < 0.6 * desc.score) advertencias.push(`Lo más parecido era «${TX.tipo(desc.tipoId).nombre}», pero ${desc.motivo}: revisá cuál es.`);
    const confianza = !tipo || top.score < UMBRAL_BAJA ? "baja" : top.score < UMBRAL_ALTA || ambiguo || advertencias.length ? "media" : "alta";
    if (confianza === "baja" && desc) advertencias.push(`Parece «${TX.tipo(desc.tipoId).nombre}», pero ${desc.motivo}.`);
    const p = typeof precio === "string" ? parseFloat(precio.replace(/[^\d,.]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")) : precio;
    return {
      texto: String(texto).trim(), tipoId: confianza === "baja" ? null : tipo.id, confianza, candidatos, presentacion: confianza === "baja" ? null : presentacion,
      marca: detectarMarca(texto), precio: p > 0 ? p : null, advertencias,
      sugerido: confianza === "baja" ? (desc ? desc.tipoId : top ? top.tipoId : null) : null, descartados: a.descartados.slice(0, 3)
    };
  }

  /**
   * Lista pegada desde una planilla: una línea por producto, precio al final separado por
   * tabulación, ";" o "|", o con "$" ("Látex Alba interior 20 L ; 128000", "Tornillos T2 x 100 $4.500").
   * Un número suelto al final sin "$" solo se toma como precio si tiene separador de miles ("128.000"):
   * en "Ladrillo hueco 12x18x33" o "Pincel N° 20" es una medida.
   */
  function parsearListado(texto) {
    return String(texto || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
      const partes = l.split(/\t|;|\|/).map((x) => x.trim()).filter(Boolean);
      let precio = null, desc = l;
      if (partes.length > 1 && /\d/.test(partes[partes.length - 1])) { precio = partes.pop(); desc = partes.join(" "); }
      else {
        const m = l.match(/^(.*?)\s*\$\s*(\d[\d.,]*)\s*$/) || l.match(/^(.*?\D)\s+(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?)\s*$/);
        if (m && m[1]) { desc = m[1]; precio = m[2]; }
      }
      return normalizarProducto(desc, precio);
    });
  }

  /** Buscador de materiales: alias completos + coincidencia parcial mientras se escribe. */
  function buscar(q, max) {
    const qt = tokens(q).filter((t) => t.length >= 2);
    if (!qt.length) return [];
    const puntos = {};
    for (const c of detectarTipo(q, 20)) puntos[c.tipoId] = c.score;
    for (const e of INDICE) {
      let s = 0;
      for (const t of qt) if (e.tok.some((x) => x.startsWith(t))) s += 3;
      if (s && (!puntos[e.tipoId] || s > puntos[e.tipoId])) puntos[e.tipoId] = s;
    }
    return Object.entries(puntos).sort((a, b) => b[1] - a[1]).slice(0, max || 8).map(([id]) => TX.tipo(id));
  }

  O.normalizar = { normalizarTexto, detectarTipo, analizar, parsearPresentacion, detectarMarca, usarMarcas, validarOferta, normalizarProducto, parsearListado, buscar, UMBRAL_ALTA };
})(globalThis.Obrix = globalThis.Obrix || {});

/* ── motor/etapas/materiales.js ── */
/* Obrix · etapa 2 · materiales.js
 * Interpretación (C1) → Requerimiento[] (C2): qué materiales lleva cada tarea, en cantidad NETA
 * (sin desperdicio) y en la unidad base de cada tipo. Determinístico: no usa IA.
 *
 * Cada receta: { nombre, params, rendimientos, criterios, estado, calcular(p) → línea[] }.
 *  - rendimientos: { clave: { valor, unidad, fuente, que } }: los consumos de material que usa la receta.
 *    fuente = id en FUENTES, o null si no hay una fuente verificada.
 *  - estado: "verificada" si TODOS sus rendimientos tienen fuente; si no, "referencia". Se calcula solo.
 *  - criterios: lo que fija el oficio y no una ficha técnica (accesorios como cinta, lija, nylon y
 *    crucetas). Aparecen en la fórmula como "criterio de obra: ..." y con fuente null.
 *  - calcular(p) devuelve { tipoId, cantidad, para, formula, fuente } (CONTRATOS.md, C2).
 * Cuando la fuente da un rango se usa el valor que pide más material. El detalle de cada número, con su
 * fuente y el porqué, está en docs/fuentes.md.
 */
(function (O) {
  "use strict";
  const U = O.unidades, TX = O.taxonomia;

  // ───────────────────────────── Fuentes ─────────────────────────────
  // Solo fuentes que se abrieron y leyeron. "dato" resume lo que se tomó de cada una.
  const CONSULTADO = "2026-12-02";
  const F = (titulo, url, dato) => ({ titulo, url, consultado: CONSULTADO, dato });
  const FUENTES = {
    "sinteplast-latex-interior-king": F("Sinteplast · Látex Interior King (ficha técnica)",
      "https://www.sinteplast.com.ar/admin/uploaded/fichas-tecnicas/producto-sinteplast-ficha-tecnica-832-20210315014611.pdf",
      "Látex mate para interiores: rinde de 10 a 12 m² por litro por mano; 2 manos."),
    "sinteplast-latex-cielorrasos": F("Sinteplast · Látex para cielos rasos (ficha técnica)",
      "https://www.sinteplast.com.ar/admin/uploaded/fichas-tecnicas/producto-sinteplast-ficha-tecnica-973-20210315014539.pdf",
      "Látex antihongo para cielorrasos: rinde de 8 a 10 m² por litro por mano; 2 manos."),
    "sinteplast-primer": F("Sinteplast · Primer, fijador sellador al agua (ficha técnica)",
      "https://www.sinteplast.com.ar/admin/uploaded/fichas-tecnicas/producto-sinteplast-ficha-tecnica-939-20210317184954.pdf",
      "Fijador sellador al agua para interior y exterior. Diluido 1 a 1 con agua rinde de 10 a 20 m² por litro según la absorción; 1 mano."),
    "sinteplast-enduplast": F("Sinteplast · Enduplast, enduido plástico al agua (ficha técnica)",
      "https://www.sinteplast.com.ar/admin/uploaded/fichas-tecnicas/producto-sinteplast-ficha-tecnica-430-20210317190156.pdf",
      "Rinde 3 m² por litro y su peso específico es 1,68: 0,56 kg por m²."),
    "sherwin-quantum-exterior": F("Sherwin-Williams · Quantum Látex Acrílico Exterior-Interior Mate (ficha)",
      "https://www.sherwin.com.ar/wp-content/uploads/2021/11/FICHA-QUANTUM-EXTERIOR-INTERIOR.pdf",
      "Látex para exteriores e interiores: rinde de 10 a 14 m² por litro y por mano según la absorción."),
    "alba-albalux-diamante": F("Alba · Albalux Diamante 3 en 1, esmalte sintético (ficha técnica)",
      "https://msp.images.akzonobel.com/prd/dh/laralb/documents/tds_albalux_diamante_3_en_1.pdf",
      "Esmalte sintético brillante: rinde de 12 a 15 m² por litro por mano; 2 a 3 manos."),
    "sinteplast-convertidor-2en1": F("Sinteplast · Convertidor 2 en 1 (ficha técnica)",
      "https://www.sinteplast.com.ar/admin/uploaded/fichas-tecnicas/producto-sinteplast-ficha-tecnica-428-20250210093628.pdf",
      "Convertidor de óxido con antióxido: rinde de 10 a 12 m² por litro por mano; 1 mano."),
    "klaukol-impermeable-potenciado": F("Klaukol (Sika) · Klaukol Impermeable Potenciado (hoja técnica, oct. 2026)",
      "https://arg.sika.com/dam/dms/ar-klaukol/s/klaukol-impermeablepotenciado.pdf",
      "Adhesivo para cerámicos y azulejos. Consumo: piezas hasta 15 × 15 cm, 3 kg/m²; hasta 20 × 20, 4; hasta 30 × 30, 5; de más de 30 × 30 (llana de 12 mm), 6 kg/m²."),
    "klaukol-porcellanato": F("Klaukol (Sika) · Klaukol Grandes Piezas Porcellanato (hoja técnica)",
      "https://arg.sika.com/content/dam/dms/ar-klaukol/d/klaukol-big-sizesporcellanato.pdf",
      "Adhesivo para porcelanato: con llana de 12 mm, 6 kg/m²; con doble encolado, 2 kg/m² más."),
    "klaukol-pastina-alta-performance": F("Klaukol (Sika) · Pastina Alta Performance 1–15 mm (hoja técnica, oct. 2026)",
      "https://arg.sika.com/dam/dms/ar-klaukol/i/klaukol-pastina-altaperformance1-15mm.pdf",
      "Consumo según pieza y junta: 30 × 30 cm con junta de 3 mm, 0,33 kg/m²; 60 × 60 con junta de 3 mm, 0,17 kg/m²; azulejo de 15 × 15 con junta de 3 mm, 0,33 kg/m²."),
    "loma-negra-plasticor": F("Loma Negra · Plasticor, cemento de albañilería (ficha técnica, tabla N° 1)",
      "https://www.lomanegra.com/wp-content/uploads/2023/10/Plasticor-Ficha-y-folleto-de-producto-FICHA-TECNICA.pdf",
      "Por m³ de mezcla: mampostería y revoque grueso 1:5, 247 kg de Plasticor y 1685 kg de arena; carpeta de nivelación 1:3, 324 kg y 1242 kg. Bolsa de 40 kg."),
    "loma-negra-cal-cacique": F("Loma Negra · Cal hidráulica Cacique (folleto, tabla de rendimiento según uso)",
      "https://www.lomanegra.com/wp-content/uploads/2021/05/Folleto_Cal_LN.pdf",
      "Contrapiso, por m³: 81 kg de cal, 0,515 m³ de arena mediana, 76,8 kg de cemento y 0,770 m³ de cascote limpio (1 : 4 : ½ más 6 de cascote)."),
    "sika-1": F("Sika · Sika-1, hidrófugo para morteros (hoja técnica, nov. 2026)",
      "https://arg.sika.com/dam/dms/ar01/9/sika-1.pdf",
      "Diluido 1:10 en el agua de amasado; hacen falta de 250 a 350 g por m² por cada cm de espesor de mortero."),
    "parex-brick-jet": F("Parex (Sika) · Parex Brick Jet, mortero para elevación de muros (hoja técnica, oct. 2026)",
      "https://arg.sika.com/dam/dms/ar01/j/parex-brick-jet.pdf",
      "Consumo de mortero seco: hueco 8 × 18 × 33, 12 a 14 kg/m²; 12 × 18 × 33, 16 a 18; 18 × 18 × 33, 22 a 24; ladrillo común, pared de 15 cm, 45 a 60 kg/m², de 30 cm, 90 a 120."),
    "parex-stuko-patagonico": F("Parex (Sika) · Parex Stuko Patagónico, revoque fino a la cal (hoja técnica, oct. 2026)",
      "https://arg.sika.com/dam/dms/ar01/4/parex-patagonianstucco.pdf",
      "Consumo: 8 m² por bolsa de 25 kg (3,125 kg/m²)."),
    "durlock-pared-simple": F("Durlock · Pared simple, construcción del sistema (consumo de materiales por m²)",
      "https://www.durlock.com/files/biblioteca/archivos/4construcci%C3%B3n-de-sistema-pared-simple-durlock.pdf",
      "Por m² con estructura cada 0,40 m: 2,05 m² de placa, 3,00 m de montante, 1,00 m de solera, 10 tornillos T1, 30 T2, 3,5 fijaciones, 1,80 kg de masilla y 3,30 m de cinta."),
    "sika-membrana-asfaltica": F("Sika · Sika Membrana Asfáltica (hoja técnica, oct. 2026)",
      "https://arg.sika.com/dms/getdocument.get/b950c7b4-4d9e-42bb-8a4d-c1362d898ed3/sika_membrana_asfaltica.pdf",
      "Rollo de 10 m². Un m² de membrana por m² de cubierta, más 15 %: 10 % para solapes y 5 % de desperdicio."),
    "sika-inertol": F("Sika · Inertol Asfáltico (hoja técnica)",
      "https://arg.sika.com/dms/getdocument.get/f642b930-fd25-4b52-9ea4-518e5d2028a0/inertol_asfaltico.pdf",
      "Como imprimación de membranas asfálticas: 0,5 litro por m²."),
    "sikafill-techos": F("Sika · SikaFill Techos, membrana líquida acrílica (hoja técnica, oct. 2026)",
      "https://arg.sika.com/dam/dms/ar01/f/sikafill_techos.pdf",
      "Imprimación: 0,12 kg/m² de producto (diluido 3 + 1 con agua). Impermeabilización: mínimo 1,2 kg/m² en dos o más manos.")
  };

  // ───────────────────────────── Ayudas ─────────────────────────────
  const num = (id, nombre, unidad, def, min, max) => ({ id, nombre, tipo: "num", unidad, def, min, max });
  const bool = (id, nombre, def) => ({ id, nombre, tipo: "bool", def });
  const opc = (id, nombre, opciones, def) => ({ id, nombre, tipo: "opc", opciones, def });
  /** Un rendimiento de la receta: valor, unidad, id de fuente (o null) y qué es. */
  const rend = (valor, unidad, fuente, que) => ({ valor, unidad, fuente: fuente || null, que: que || "" });

  /** Número para mostrar en una fórmula: coma decimal y sin ceros de más (8,2 · 0,0105 · 1685). */
  function n(x) {
    if (typeof x !== "number" || !Number.isFinite(x)) return String(x);
    const v = Number.isInteger(x) ? x : Math.abs(x) >= 1 ? Math.round(x * 100) / 100 : Number(x.toPrecision(3));
    return String(v).replace(".", ",");
  }
  const unidadDe = (tipoId) => { const t = TX.tipo(tipoId); return t ? t.unidadBase : ""; };
  const densidadArena = () => TX.tipo("arena_gruesa").equiv.densidad;

  /** Material calculado con un rendimiento: la cuenta termina en "= cantidad unidad". */
  const linea = (tipoId, cantidad, para, cuenta, fuente) =>
    ({ tipoId, cantidad, para: para || "", formula: `${cuenta} = ${n(cantidad)} ${unidadDe(tipoId)}`, fuente: fuente || null });
  /** Accesorio cuya cantidad fija el oficio, no una ficha técnica. */
  const criterio = (tipoId, cantidad, para, cuenta) => linea(tipoId, cantidad, para, "criterio de obra: " + cuenta, null);
  /** Medida o cantidad directa del trabajo (superficie a cubrir, metros de zócalo, artefactos). */
  const medida = (tipoId, cantidad, para, que) =>
    ({ tipoId, cantidad, para: para || "", formula: `${que}: ${n(cantidad)} ${unidadDe(tipoId)}`, fuente: null });
  /** Herramienta: una por obra (calcularCantidades no la suma entre tareas). */
  const herramienta = (tipoId, para) => ({ tipoId, cantidad: 1, para: para || "", formula: "1 por obra (herramienta)", fuente: null });

  // Mezcla de asiento para muros con cemento de albañilería. Cuánta mezcla seca va por m² sale de
  // Parex Brick Jet (valor alto de cada rango); cómo se reparte entre Plasticor y arena, de la tabla de
  // Plasticor para mampostería (1:5: 247 kg + 1685 kg de arena = 1932 kg secos por m³ de mezcla).
  // Supuesto: un kg de mezcla seca hecha en obra rinde lo mismo que uno de mortero premezclado.
  const ASIENTO = { cemento: 247, arena: 1685 };
  function mezclaDeAsiento(superficie, kgPorM2) {
    const seco = ASIENTO.cemento + ASIENTO.arena, total = superficie * kgPorM2, d = densidadArena();
    return [
      linea("cemento_albanileria", (total * ASIENTO.cemento) / seco, "mezcla de asiento 1:5",
        `${n(superficie)} m² × ${n(kgPorM2)} kg/m² de mezcla = ${n(total)} kg × 247/1932 (parte de Plasticor en la mezcla 1:5)`, "parex-brick-jet"),
      linea("arena_gruesa", (total * ASIENTO.arena) / seco / d, "mezcla de asiento 1:5",
        `${n(total)} kg de mezcla × 1685/1932 (parte de arena) ÷ ${n(d)} kg/m³`, "parex-brick-jet")
    ];
  }

  /** Hormigón armado para losa, mesada o platea (valores de referencia; lo reusa la parrilla). */
  function hormigon(largo, ancho, espesorCm, prefijo) {
    const area = largo * ancho, v = (area * espesorCm) / 100, pre = prefijo ? prefijo + ": " : "";
    const vol = `${n(largo)} m × ${n(ancho)} m × ${n(espesorCm / 100)} m = ${n(v)} m³`;
    return [
      linea("cemento_portland", 350 * v, pre + "hormigón", `${vol} × 350 kg/m³`, null),
      linea("arena_gruesa", 0.65 * v, pre + "hormigón", `${n(v)} m³ × 0,65 m³ de arena por m³`, null),
      linea("piedra_partida", 0.65 * v, pre + "hormigón", `${n(v)} m³ × 0,65 m³ de piedra por m³`, null),
      linea("hierro_8", area * 13.4, pre + "armadura orientativa: la define un profesional (ingeniero o arquitecto)",
        `${n(area)} m² × 13,4 m/m² (hierro de 8 cada 15 cm en las dos direcciones)`, null),
      linea("alambre_negro", Math.max(1, 0.1 * area), pre + "atar la armadura", `máx(1 kg; ${n(area)} m² × 0,1 kg/m²)`, null)
    ];
  }

  // ───────────────────────────── Rendimientos ─────────────────────────────
  const FIJADOR = rend(20, "m²/L de producto", "sinteplast-primer", "diluido 1 a 1 rinde 10 m² por litro de mezcla (valor bajo del rango 10 a 20)");
  const ADHESIVO = rend(6, "kg/m²", "klaukol-impermeable-potenciado", "piezas de más de 30 × 30 cm, llana de 12 mm: el consumo más alto de la tabla");
  const PASTINA = rend(0.33, "kg/m²", "klaukol-pastina-alta-performance", "pieza de 30 × 30 cm, junta de 3 mm");
  const R = {
    pintura_interior: {
      latex: rend(10, "m²/L por mano", "sinteplast-latex-interior-king", "valor bajo del rango 10 a 12"),
      fijador: FIJADOR,
      enduido: rend(0.56, "kg/m²", "sinteplast-enduplast", "1,68 kg/L ÷ 3 m²/L")
    },
    pintura_cielorraso: { latex: rend(8, "m²/L por mano", "sinteplast-latex-cielorrasos", "valor bajo del rango 8 a 10"), fijador: FIJADOR },
    pintura_exterior: { latex: rend(10, "m²/L por mano", "sherwin-quantum-exterior", "valor bajo del rango 10 a 14"), fijador: FIJADOR },
    pintura_esmalte: {
      esmalte: rend(12, "m²/L por mano", "alba-albalux-diamante", "valor bajo del rango 12 a 15"),
      convertidor: rend(10, "m²/L, 1 mano", "sinteplast-convertidor-2en1", "valor bajo del rango 10 a 12")
    },
    piso: {
      adhesivo: ADHESIVO,
      adhesivoPorcelanato: rend(6, "kg/m²", "klaukol-porcellanato", "llana de 12 mm, encolado simple"),
      pastina: PASTINA,
      pastinaPorcelanato: rend(0.17, "kg/m²", "klaukol-pastina-alta-performance", "pieza de 60 × 60 cm, junta de 3 mm")
    },
    revestimiento_pared: { adhesivo: ADHESIVO, pastina: rend(0.33, "kg/m²", "klaukol-pastina-alta-performance", "azulejo de 15 × 15 cm o pieza de 30 × 30, junta de 3 mm") },
    carpeta: {
      cemento: rend(324, "kg/m³", "loma-negra-plasticor", "Plasticor en carpeta de nivelación 1:3"),
      arena: rend(1242, "kg/m³", "loma-negra-plasticor", "arena en carpeta de nivelación 1:3"),
      hidrofugo: rend(0.35, "kg por m² y cm", "sika-1", "valor alto del rango 250 a 350 g")
    },
    contrapiso: {
      cemento: rend(76.8, "kg/m³", "loma-negra-cal-cacique"), cal: rend(81, "kg/m³", "loma-negra-cal-cacique"),
      arena: rend(0.515, "m³/m³", "loma-negra-cal-cacique"), cascote: rend(0.77, "m³/m³", "loma-negra-cal-cacique")
    },
    muro_ladrillo_comun: {
      ladrillos: rend(60, "u/m² cada 15 cm de espesor", null, "ladrillos por m²: sin fuente verificada"),
      mezcla: rend(60, "kg/m² cada 15 cm de espesor", "parex-brick-jet", "valor alto de los rangos 45 a 60 (15 cm) y 90 a 120 (30 cm)"),
      reparto: rend(247 / 1932, "", "loma-negra-plasticor", "parte de Plasticor en la mezcla 1:5")
    },
    muro_ladrillo_hueco: {
      ladrillos: rend(16, "u/m²", null, "ladrillos huecos de 18 × 33 cm por m²: sin fuente verificada"),
      mezcla: rend({ 8: 14, 12: 18, 18: 24 }, "kg/m²", "parex-brick-jet", "valor alto de los rangos 12 a 14, 16 a 18 y 22 a 24"),
      reparto: rend(247 / 1932, "", "loma-negra-plasticor", "parte de Plasticor en la mezcla 1:5")
    },
    revoque: {
      cemento: rend(247, "kg/m³", "loma-negra-plasticor", "Plasticor en revoque grueso 1:5"),
      arena: rend(1685, "kg/m³", "loma-negra-plasticor", "arena en revoque grueso 1:5"),
      fino: rend(3.125, "kg/m²", "parex-stuko-patagonico", "25 kg ÷ 8 m²")
    },
    tabique_seco: {
      placa: rend(2.05, "m²/m²", "durlock-pared-simple"), montante: rend(3, "m/m²", "durlock-pared-simple"),
      solera: rend(1, "m/m²", "durlock-pared-simple"), t1: rend(10, "u/m²", "durlock-pared-simple"),
      t2: rend(30, "u/m²", "durlock-pared-simple"), fijaciones: rend(3.5, "u/m²", "durlock-pared-simple"),
      masilla: rend(1.8, "kg/m²", "durlock-pared-simple"), cinta: rend(3.3, "m/m²", "durlock-pared-simple")
    },
    impermeabilizacion_techo: {
      membrana: rend(1.1, "m²/m²", "sika-membrana-asfaltica", "1 m² por m² más 10 % de solapes (el 5 % de desperdicio lo suma la taxonomía)"),
      imprimacion: rend(0.5, "L/m²", "sika-inertol"),
      liquidaImprimacion: rend(0.12, "kg/m²", "sikafill-techos", "0,16 kg de mezcla 3 + 1 con agua"),
      liquida: rend(1.2, "kg/m²", "sikafill-techos", "mínimo de la hoja técnica, en dos o más manos")
    },
    // Segunda prioridad: valores de referencia de obra, sin fuente verificada.
    parrilla: { ladrillos: rend(230, "u por m de frente", null), refractarios: rend(40, "u por m de frente", null), mezcla: rend(null, "por m de frente", null, "cemento, cal y arena") },
    bano_artefactos: { silicona: rend(140, "mL por artefacto", null, "un cartucho cada dos artefactos") },
    instalacion_agua: { codos: rend(0.8, "codos por m", null) },
    desague: { canios: rend(1, "m/m", null, "metros pedidos, sin accesorios") },
    instalacion_electrica: { cable: rend(12, "m por boca", null), corrugado: rend(4, "m por boca", null) },
    hormigon_armado: {
      cemento: rend(350, "kg/m³", null), arena: rend(0.65, "m³/m³", null), piedra: rend(0.65, "m³/m³", null),
      hierro: rend(13.4, "m/m²", null, "armadura orientativa: la define un profesional")
    }
  };

  // ───────────────────────────── Recetas ─────────────────────────────
  const RECETAS = {
    pintura_interior: {
      nombre: "Pintura de paredes interiores",
      params: [num("superficie", "Superficie de paredes", "m²", 30, 1, 3000), num("manos", "Manos", "", 2, 1, 4), bool("reparaciones", "Con arreglos de fisuras y agujeros", true)],
      criterios: ["arreglos en el 40 % de la superficie", "lija: un pliego cada 8 m² con arreglos o cada 25 m² sin arreglos", "cinta de papel: 1,2 m por m²", "nylon: el mayor entre 20 m² y la mitad de la superficie"],
      calcular: (p) => {
        const s = p.superficie, m = p.manos, r = R.pintura_interior, lija = p.reparaciones ? 8 : 25;
        return [
          linea("latex_interior", (s * m) / r.latex.valor, `paredes, ${m} manos`, `${n(s)} m² × ${n(m)} manos ÷ ${n(r.latex.valor)} m²/L`, r.latex.fuente),
          linea("fijador_sellador", s / r.fijador.valor, "una mano antes de pintar", `${n(s)} m² ÷ ${n(r.fijador.valor)} m²/L (diluido 1 a 1 rinde 10 m² por litro de mezcla)`, r.fijador.fuente),
          ...(p.reparaciones ? [
            linea("enduido", s * 0.4 * r.enduido.valor, "arreglos de fisuras y agujeros", `${n(s)} m² × 40 % con arreglos (criterio de obra) × 0,56 kg/m² (1,68 kg/L ÷ 3 m²/L)`, r.enduido.fuente),
            herramienta("espatula", "aplicar el enduido")] : []),
          criterio("lija_agua", Math.ceil(s / lija), "lijado", `${n(s)} m² ÷ ${lija} m² por pliego, redondeado`),
          criterio("cinta_papel", s * 1.2, "zócalos y marcos", `${n(s)} m² × 1,2 m por m²`),
          criterio("nylon_cobertor", Math.max(20, s * 0.5), "cubrir piso y muebles", `máx(20 m²; ${n(s)} m² × 0,5)`),
          herramienta("rodillo"), herramienta("pincel", "recortes"), herramienta("bandeja_pintura")
        ];
      }
    },
    pintura_cielorraso: {
      nombre: "Pintura de cielorraso",
      params: [num("superficie", "Superficie del cielorraso", "m²", 15, 1, 2000), num("manos", "Manos", "", 2, 1, 4)],
      criterios: ["nylon: el mayor entre 20 m² y la superficie del cielorraso"],
      calcular: (p) => {
        const s = p.superficie, m = p.manos, r = R.pintura_cielorraso;
        return [
          linea("latex_cielorraso", (s * m) / r.latex.valor, `cielorraso, ${m} manos`, `${n(s)} m² × ${n(m)} manos ÷ ${n(r.latex.valor)} m²/L`, r.latex.fuente),
          linea("fijador_sellador", s / r.fijador.valor, "una mano antes de pintar", `${n(s)} m² ÷ ${n(r.fijador.valor)} m²/L (diluido 1 a 1 rinde 10 m² por litro de mezcla)`, r.fijador.fuente),
          criterio("nylon_cobertor", Math.max(20, s), "cubrir piso y muebles", `máx(20 m²; ${n(s)} m² de cielorraso)`),
          herramienta("rodillo"), herramienta("bandeja_pintura")
        ];
      }
    },
    pintura_exterior: {
      nombre: "Pintura de frente o muros exteriores",
      params: [num("superficie", "Superficie", "m²", 40, 1, 5000), num("manos", "Manos", "", 2, 1, 4)],
      criterios: ["cinta de papel: 0,5 m por m²"],
      calcular: (p) => {
        const s = p.superficie, m = p.manos, r = R.pintura_exterior;
        return [
          linea("latex_exterior", (s * m) / r.latex.valor, `frente, ${m} manos`, `${n(s)} m² × ${n(m)} manos ÷ ${n(r.latex.valor)} m²/L`, r.latex.fuente),
          linea("fijador_sellador", s / r.fijador.valor, "una mano antes de pintar (apto exterior)", `${n(s)} m² ÷ ${n(r.fijador.valor)} m²/L (diluido 1 a 1 rinde 10 m² por litro de mezcla)`, r.fijador.fuente),
          criterio("cinta_papel", s * 0.5, "aberturas", `${n(s)} m² × 0,5 m por m²`),
          herramienta("rodillo"), herramienta("pincel", "recortes"), herramienta("bandeja_pintura")
        ];
      }
    },
    pintura_esmalte: {
      nombre: "Esmalte para rejas, puertas o aberturas",
      params: [num("superficie", "Superficie a pintar", "m²", 6, 0.5, 500), num("manos", "Manos", "", 2, 1, 3), bool("metal", "Es metal", true)],
      criterios: ["lija: un pliego cada 4 m²"],
      calcular: (p) => {
        const s = p.superficie, m = p.manos, r = R.pintura_esmalte;
        return [
          linea("esmalte_sintetico", (s * m) / r.esmalte.valor, `${m} manos`, `${n(s)} m² × ${n(m)} manos ÷ ${n(r.esmalte.valor)} m²/L`, r.esmalte.fuente),
          ...(p.metal ? [linea("convertidor_oxido", s / r.convertidor.valor, "fondo antióxido, 1 mano", `${n(s)} m² × 1 mano ÷ ${n(r.convertidor.valor)} m²/L`, r.convertidor.fuente)] : []),
          criterio("lija_agua", Math.ceil(s / 4), "lijado", `${n(s)} m² ÷ 4 m² por pliego, redondeado`),
          herramienta("pincel")
        ];
      }
    },
    piso: {
      nombre: "Colocación de piso",
      params: [num("superficie", "Superficie", "m²", 12, 1, 2000), opc("material", "Material", ["ceramico", "porcelanato", "exterior"], "ceramico"), num("perimetro", "Perímetro para zócalo (0 = sin zócalo)", "m", 0, 0, 500)],
      criterios: ["crucetas: 8 por m²"],
      calcular: (p) => {
        const s = p.superficie, r = R.piso, porc = p.material === "porcelanato";
        const pieza = { ceramico: "ceramico_piso", porcelanato: "porcelanato", exterior: "ceramico_exterior" }[p.material] || "ceramico_piso";
        const ad = porc ? r.adhesivoPorcelanato : r.adhesivo, pa = porc ? r.pastinaPorcelanato : r.pastina;
        return [
          medida(pieza, s, "piso", "superficie a cubrir"),
          linea(porc ? "adhesivo_porcelanato" : "adhesivo_ceramico", s * ad.valor, "pegar las piezas", `${n(s)} m² × ${n(ad.valor)} kg/m² (${ad.que})`, ad.fuente),
          linea("pastina", s * pa.valor, "juntas", `${n(s)} m² × ${n(pa.valor)} kg/m² (${pa.que})`, pa.fuente),
          criterio("crucetas", 8 * s, "separar piezas", `${n(s)} m² × 8 por m²`),
          ...(p.perimetro > 0 ? [medida("zocalo_ceramico", p.perimetro, "zócalo", "perímetro del zócalo")] : [])
        ];
      }
    },
    revestimiento_pared: {
      nombre: "Revestimiento cerámico de paredes",
      params: [num("superficie", "Superficie a revestir", "m²", 15, 1, 2000)],
      criterios: ["crucetas: 8 por m²"],
      calcular: (p) => {
        const s = p.superficie, r = R.revestimiento_pared;
        return [
          medida("revestimiento_pared", s, "paredes", "superficie a revestir"),
          linea("adhesivo_ceramico", s * r.adhesivo.valor, "pegar las piezas", `${n(s)} m² × ${n(r.adhesivo.valor)} kg/m² (${r.adhesivo.que})`, r.adhesivo.fuente),
          linea("pastina", s * r.pastina.valor, "juntas", `${n(s)} m² × ${n(r.pastina.valor)} kg/m² (${r.pastina.que})`, r.pastina.fuente),
          criterio("crucetas", 8 * s, "separar piezas", `${n(s)} m² × 8 por m²`)
        ];
      }
    },
    carpeta: {
      nombre: "Carpeta de cemento",
      params: [num("superficie", "Superficie", "m²", 10, 1, 3000), num("espesor_cm", "Espesor", "cm", 3, 2, 8), bool("hidrofuga", "Hidrófuga (baños, patios)", false)],
      calcular: (p) => {
        const s = p.superficie, e = p.espesor_cm, v = (s * e) / 100, d = densidadArena(), r = R.carpeta;
        const vol = `${n(s)} m² × ${n(e / 100)} m = ${n(v)} m³`;
        return [
          linea("cemento_albanileria", r.cemento.valor * v, "mezcla 1:3", `${vol} × 324 kg/m³ (Plasticor 1:3)`, r.cemento.fuente),
          linea("arena_gruesa", (r.arena.valor * v) / d, "mezcla 1:3", `${n(v)} m³ × 1242 kg/m³ ÷ ${n(d)} kg/m³`, r.arena.fuente),
          ...(p.hidrofuga ? [linea("hidrofugo", r.hidrofugo.valor * s * e, "en el agua de amasado, diluido 1:10", `${n(s)} m² × ${n(e)} cm × 0,35 kg por m² y por cm`, r.hidrofugo.fuente)] : [])
        ];
      }
    },
    contrapiso: {
      nombre: "Contrapiso",
      params: [num("superficie", "Superficie", "m²", 10, 1, 3000), num("espesor_cm", "Espesor", "cm", 10, 5, 20)],
      calcular: (p) => {
        const s = p.superficie, e = p.espesor_cm, v = (s * e) / 100, r = R.contrapiso, para = "contrapiso de cascote 1 : 4 : ½ + 6";
        const vol = `${n(s)} m² × ${n(e / 100)} m = ${n(v)} m³`;
        return [
          linea("cemento_portland", r.cemento.valor * v, para, `${vol} × 76,8 kg/m³`, r.cemento.fuente),
          linea("cal_hidraulica", r.cal.valor * v, para, `${vol} × 81 kg/m³`, r.cal.fuente),
          linea("arena_gruesa", r.arena.valor * v, para, `${n(v)} m³ × 0,515 m³ de arena por m³`, r.arena.fuente),
          linea("cascote", r.cascote.valor * v, para, `${n(v)} m³ × 0,77 m³ de cascote por m³`, r.cascote.fuente)
        ];
      }
    },
    hormigon_armado: {
      nombre: "Losa, mesada o platea de hormigón armado",
      advertencia: "La armadura y el espesor los define un profesional (ingeniero o arquitecto): estas cantidades son orientativas.",
      params: [num("largo", "Largo", "m", 2, 0.3, 30), num("ancho", "Ancho", "m", 0.6, 0.3, 30), num("espesor_cm", "Espesor", "cm", 10, 5, 25)],
      calcular: (p) => hormigon(p.largo, p.ancho, p.espesor_cm, "")
    },
    muro_ladrillo_comun: {
      nombre: "Muro de ladrillo común",
      params: [num("superficie", "Superficie de muro", "m²", 10, 0.5, 2000), opc("espesor", "Espesor", ["15", "30"], "15")],
      calcular: (p) => {
        const f = p.espesor === "30" ? 2 : 1, s = p.superficie, r = R.muro_ladrillo_comun;
        return [
          linea("ladrillo_comun", r.ladrillos.valor * f * s, `muro de ${p.espesor} cm`, `${n(s)} m² × ${r.ladrillos.valor * f} ladrillos por m²`, r.ladrillos.fuente),
          ...mezclaDeAsiento(s, r.mezcla.valor * f)
        ];
      }
    },
    muro_ladrillo_hueco: {
      nombre: "Muro de ladrillo hueco",
      params: [num("superficie", "Superficie de muro", "m²", 10, 0.5, 2000), opc("espesor", "Ladrillo", ["8", "12", "18"], "12")],
      calcular: (p) => {
        const s = p.superficie, r = R.muro_ladrillo_hueco, kg = r.mezcla.valor[p.espesor] || r.mezcla.valor[12];
        return [
          linea("ladrillo_hueco_" + p.espesor, r.ladrillos.valor * s, `hueco de ${p.espesor} cm`, `${n(s)} m² × ${r.ladrillos.valor} ladrillos por m²`, r.ladrillos.fuente),
          ...mezclaDeAsiento(s, kg)
        ];
      }
    },
    revoque: {
      nombre: "Revoque de paredes",
      params: [num("superficie", "Superficie", "m²", 20, 1, 3000), opc("terminacion", "Terminación", ["grueso_y_fino", "solo_grueso"], "grueso_y_fino"), num("espesor_cm", "Espesor del revoque grueso", "cm", 2, 1, 4)],
      // El espesor es una medida del trabajo (como la superficie), no un rendimiento: va como parámetro visible.
      calcular: (p) => {
        const s = p.superficie, r = R.revoque, e = p.espesor_cm / 100, v = s * e, d = densidadArena();
        return [
          linea("cemento_albanileria", r.cemento.valor * v, "revoque grueso 1:5", `${n(s)} m² × ${n(e)} m de espesor = ${n(v)} m³ × 247 kg/m³ (Plasticor 1:5)`, r.cemento.fuente),
          linea("arena_gruesa", (r.arena.valor * v) / d, "revoque grueso 1:5", `${n(v)} m³ × 1685 kg/m³ ÷ ${n(d)} kg/m³`, r.arena.fuente),
          ...(p.terminacion === "grueso_y_fino" ? [linea("revoque_fino", r.fino.valor * s, "revoque fino a la cal", `${n(s)} m² × 3,125 kg/m² (8 m² por bolsa de 25 kg)`, r.fino.fuente)] : [])
        ];
      }
    },
    parrilla: {
      nombre: "Parrilla de mampostería",
      params: [num("frente", "Frente", "m", 1.5, 0.8, 4), bool("mesada", "Con mesada de hormigón", true)],
      calcular: (p) => {
        const f = p.frente, fr = `${n(f)} m de frente`;
        return [
          linea("ladrillo_comun", 230 * f, "muros y base", `${fr} × 230 ladrillos por m`, null),
          linea("ladrillo_refractario", 40 * f, "fogón y piso", `${fr} × 40 refractarios por m`, null),
          linea("mortero_refractario", 10 * f, "asentar refractarios", `${fr} × 10 kg por m`, null),
          linea("cemento_portland", 10 * f, "mezcla de asiento", `${fr} × 10 kg por m`, null),
          linea("cal_hidraulica", 25 * f, "mezcla de asiento", `${fr} × 25 kg por m`, null),
          linea("arena_gruesa", 0.3 * f, "mezcla de asiento", `${fr} × 0,3 m³ por m`, null),
          medida("parrilla_hierro", 1, `parrilla de ${n(f)} m`, "una por parrilla"),
          medida("brasero", 1, "", "uno por parrilla"),
          ...(p.mesada ? hormigon(f + 0.6, 0.6, 8, "mesada") : [])
        ];
      }
    },
    bano_artefactos: {
      nombre: "Artefactos y grifería de baño",
      params: [bool("inodoro", "Inodoro", true), bool("bidet", "Bidet", true), bool("lavatorio", "Lavatorio", true), bool("ducha", "Ducha", true)],
      calcular: (p) => {
        const r = [], uno = (t) => medida(t, 1, "", "uno por baño");
        if (p.inodoro) r.push(uno("inodoro"), medida("flexible_mallado", 1, "conexión inodoro", "uno por inodoro"));
        if (p.bidet) r.push(uno("bidet"), uno("griferia_bidet"), medida("flexible_mallado", 2, "conexión bidet", "dos por bidet (fría y caliente)"));
        if (p.lavatorio) r.push(uno("lavatorio"), uno("griferia_lavatorio"), medida("flexible_mallado", 2, "conexión lavatorio", "dos por lavatorio (fría y caliente)"));
        if (p.ducha) r.push(uno("griferia_ducha"));
        const k = [p.inodoro, p.bidet, p.lavatorio].filter(Boolean).length;
        if (k) r.push(linea("silicona", 280 * Math.ceil(k / 2), "sellado de artefactos", `${k} artefactos: un cartucho de 280 mL cada dos, redondeado`, null));
        return r;
      }
    },
    instalacion_agua: {
      nombre: "Cañería de agua (termofusión)",
      params: [num("metros", "Metros de cañería", "m", 12, 1, 500), num("llaves", "Llaves de paso", "u", 2, 0, 20)],
      calcular: (p) => [
        medida("canio_termofusion_20", p.metros, "agua fría y caliente", "metros de cañería"),
        linea("codo_termofusion_20", Math.ceil(p.metros * 0.8), "cambios de dirección", `${n(p.metros)} m × 0,8 codos por m, redondeado`, null),
        medida("llave_paso_20", p.llaves, "", "llaves de paso"),
        linea("cinta_teflon", 2, "roscas", "dos rollos por instalación", null)
      ]
    },
    desague: {
      nombre: "Desagües cloacales y pluviales",
      params: [num("metros_110", "Caño de 110 mm", "m", 3, 0, 200), num("metros_40", "Caño de 40 mm", "m", 6, 0, 200), num("piletas_patio", "Piletas de patio", "u", 1, 0, 10)],
      calcular: (p) => [
        medida("canio_pvc_110", p.metros_110, "descarga principal", "metros de caño de 110 (sin accesorios)"),
        medida("canio_pvc_40", p.metros_40, "desagües secundarios", "metros de caño de 40 (sin accesorios)"),
        medida("pileta_patio", p.piletas_patio, "", "piletas de patio")
      ]
    },
    instalacion_electrica: {
      nombre: "Instalación eléctrica (bocas)",
      params: [num("tomas", "Tomacorrientes", "u", 4, 0, 200), num("llaves", "Llaves de luz", "u", 2, 0, 200), num("bocas_techo", "Bocas de techo", "u", 2, 0, 200), bool("circuito_nuevo", "Tablero y protecciones nuevas", false)],
      calcular: (p) => {
        const b = p.tomas + p.llaves + p.bocas_techo, cajas = p.tomas + p.llaves;
        return [
          linea("cable_2_5", 12 * b, "fase, neutro y tierra", `${n(b)} bocas × 12 m por boca`, null),
          linea("corrugado_3_4", 4 * b, "canalización", `${n(b)} bocas × 4 m por boca`, null),
          medida("caja_rectangular", cajas, "tomas y llaves", "una por toma o llave"),
          medida("caja_octogonal", p.bocas_techo, "bocas de techo", "una por boca de techo"),
          medida("plafon_led", p.bocas_techo, "bocas de techo", "uno por boca de techo"),
          medida("tomacorriente", p.tomas, "", "tomacorrientes pedidos"),
          medida("llave_punto", p.llaves, "", "llaves de luz pedidas"),
          ...(p.circuito_nuevo ? [medida("tablero_8", 1, "circuito nuevo", "uno por circuito nuevo"), medida("termica_2x20", 1, "circuito nuevo", "una por circuito nuevo"),
            medida("disyuntor_2x40", 1, "circuito nuevo", "uno por circuito nuevo")] : [])
        ];
      }
    },
    tabique_seco: {
      nombre: "Tabique de placa de yeso",
      params: [num("largo", "Largo", "m", 3, 0.5, 100), num("alto", "Alto", "m", 2.6, 2, 6)],
      calcular: (p) => {
        const a = p.largo * p.alto, r = R.tabique_seco, med = `${n(p.largo)} m × ${n(p.alto)} m`;
        const l = (tipoId, x, para, que) => linea(tipoId, a * x.valor, para, `${med} × ${n(x.valor)} ${que}`, x.fuente);
        return [
          l("placa_yeso", r.placa, "dos caras", "m² de placa por m² (dos caras y recortes)"),
          l("montante_70", r.montante, "estructura cada 40 cm", "m de montante por m²"),
          l("solera_70", r.solera, "piso y techo", "m de solera por m²"),
          l("tornillo_t1", r.t1, "unir perfiles", "tornillos T1 por m²"),
          l("tornillo_t2", r.t2, "fijar placas", "tornillos T2 por m²"),
          l("tarugo_8", r.fijaciones, "fijar soleras a piso y techo", "fijaciones por m²"),
          l("masilla_juntas", r.masilla, "tomado de juntas y tornillos", "kg de masilla por m²"),
          l("cinta_juntas", r.cinta, "juntas entre placas", "m de cinta por m²")
        ];
      }
    },
    impermeabilizacion_techo: {
      nombre: "Impermeabilización de techo",
      params: [num("superficie", "Superficie", "m²", 20, 1, 5000), opc("sistema", "Sistema", ["liquida", "asfaltica"], "liquida")],
      calcular: (p) => {
        const s = p.superficie, r = R.impermeabilizacion_techo;
        return p.sistema === "asfaltica" ? [
          linea("imprimacion_asfaltica", r.imprimacion.valor * s, "imprimar antes de la membrana", `${n(s)} m² × 0,5 L/m²`, r.imprimacion.fuente),
          linea("membrana_asfaltica", r.membrana.valor * s, "con 10 % de solapes", `${n(s)} m² × 1,1 (1 m² por m² más 10 % de solapes)`, r.membrana.fuente)
        ] : [
          linea("membrana_liquida", r.liquidaImprimacion.valor * s, "imprimación: 3 partes con 1 de agua", `${n(s)} m² × 0,12 kg/m²`, r.liquidaImprimacion.fuente),
          linea("membrana_liquida", r.liquida.valor * s, "dos o más manos", `${n(s)} m² × 1,2 kg/m² (mínimo de la hoja técnica)`, r.liquida.fuente)
        ];
      }
    }
  };

  // Rendimientos y estado: verificada solo si todos los rendimientos tienen fuente.
  for (const [id, r] of Object.entries(RECETAS)) {
    r.rendimientos = R[id] || {};
    r.criterios = r.criterios || [];
    const rs = Object.values(r.rendimientos);
    r.estado = rs.length && rs.every((x) => x.fuente && FUENTES[x.fuente]) ? "verificada" : "referencia";
  }

  // Compatibilidad: una receta agregada con tuplas [tipoId, cantidad, para] sigue funcionando.
  const aObjeto = (x) => Array.isArray(x) ? { tipoId: x[0], cantidad: x[1], para: x[2] || "", formula: null, fuente: null } : { formula: null, fuente: null, para: "", ...x };

  /** Tareas + ítems puntuales → requerimientos netos por tipo (C2). */
  function definirMateriales(interp) {
    const reqs = [];
    (interp.tareas || []).forEach((t, i) => {
      const rec = RECETAS[t.receta];
      if (!rec) return;
      // Los parámetros que falten toman su valor por defecto (la validación de etapa 1 ya debería traerlos todos).
      const p = {};
      for (const d of rec.params) p[d.id] = t.params && t.params[d.id] !== undefined ? t.params[d.id] : d.def;
      for (const r of rec.calcular(p).map(aObjeto)) {
        if (!TX.tipo(r.tipoId) || !(r.cantidad > 0)) continue;
        reqs.push({ tipoId: r.tipoId, cantidad: r.cantidad, para: r.para || "", tarea: i, receta: t.receta, formula: r.formula || null, fuente: r.fuente || null });
      }
    });
    for (const it of interp.items || []) {
      const tipo = TX.tipo(it.tipoId);
      if (!tipo) continue;
      const c = U.convertir(it.cantidad, it.unidad, tipo.unidadBase, tipo.equiv);
      if (!(c > 0)) continue;
      const igual = U.normalizarUnidad(it.unidad) === tipo.unidadBase;
      const formula = igual ? `pedido del cliente: ${n(c)} ${tipo.unidadBase}` : `pedido del cliente: ${n(it.cantidad)} ${it.unidad} = ${n(c)} ${tipo.unidadBase}`;
      reqs.push({ tipoId: it.tipoId, cantidad: c, para: it.para || "", tarea: -1, receta: null, formula, fuente: null });
    }
    return reqs;
  }

  O.materiales = { RECETAS, FUENTES, definirMateriales, formatoNumero: n };
})(globalThis.Obrix = globalThis.Obrix || {});

/* ── motor/etapas/cubrir.js ── */
/* Obrix · etapa 4 · cubrir.js
 * Combinación de envases: la más barata que cubre lo necesario; empate → menos sobrante → menos envases.
 * La usa la etapa 3 (productosV2) para mezclar envases de una misma línea en un local.
 * Sin distancias: la Consola solo recibe locales de la zona del cliente (ver flujoV2.confirmar).
 */
(function (O) {
  "use strict";

  /** Límites de las búsquedas. Si se superan, se avisa en `avisos` y se usa una aproximación. */
  const LIMITES = {
    // Combinación de envases exacta por grilla: tamaños llevados a enteros (bolsa de 25 kg de arena
    // = 1/60 m³ → grilla de 1/60 m³). Estados = necesario + envase más grande, en pasos de la grilla.
    grillaEstados: 1000000,
    grillaOperaciones: 15000000,     // estados × envases distintos
    grillaDenominador: 10000,        // el paso de la grilla tiene que ser 1/q con q ≤ esto, por envase
    // Si no hay grilla (tamaños sin medida común, o cantidades enormes): búsqueda con poda, acotada.
    nodosEnvases: 500000,
    // Segunda pasada "menos envases" (ver TOLERANCIA_ENVASES): capas × estados × envases distintos.
    menosEnvasesOperaciones: 3000000
  };

  /**
   * Si una combinación con menos envases cuesta a lo sumo este porcentaje más que la más barata,
   * se prefiere la de menos envases (una lata de 20 L en vez de cinco de 4 L por una diferencia
   * mínima). Es una preferencia de comodidad, no de precio: 0 la desactiva.
   */
  const TOLERANCIA_ENVASES = 0.01;

  const EPS_PRECIO = 1e-6;   // pesos: dos montos a menos de esto se consideran iguales
  const TOL = 5e-10;         // unidad base: lo comprado puede quedar a lo sumo esto por debajo de lo necesario

  // ---------- Combinación de envases ----------

  /** Menor q (≤ límite) tal que x·q es entero (salvo ruido de coma flotante), o null. */
  function denominador(x) {
    const tol = 1e-11 * Math.max(1, x);
    for (let q = 1; q <= LIMITES.grillaDenominador; q++) {
      const v = x * q, r = Math.round(v);
      if (r >= 1 && Math.abs(v - r) <= tol * q) return q;
    }
    return null;
  }
  const mcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };

  /** ¿(costo1, packs1) es mejor que (costo2, packs2)? */
  const mejorCP = (c1, p1, c2, p2) => c1 < c2 - EPS_PRECIO || (c1 <= c2 + EPS_PRECIO && p1 < p2);

  /**
   * Búsqueda exacta en la grilla: costo[c] y packs[c] = la forma más barata (y con menos envases)
   * de comprar exactamente c pasos. Después, entre c ≥ T, el de menor costo y, a igual costo, el
   * menor c (menos sobrante). Nunca conviene comprar T + (envase más grande) o más: sobra un envase entero.
   */
  function porGrilla(T, w, precios) {
    const n = w.length, L = T + Math.max(...w) - 1;
    const costo = new Float64Array(L + 1).fill(Infinity), packs = new Int32Array(L + 1), ultimo = new Int32Array(L + 1).fill(-1);
    costo[0] = 0;
    for (let c = 1; c <= L; c++) {
      let bc = Infinity, bp = 0, bj = -1;
      for (let j = 0; j < n; j++) {
        const d = c - w[j];
        if (d < 0 || costo[d] === Infinity) continue;
        const cc = costo[d] + precios[j], pp = packs[d] + 1;
        if (bj < 0 || mejorCP(cc, pp, bc, bp)) { bc = cc; bp = pp; bj = j; }
      }
      if (bj >= 0) { costo[c] = bc; packs[c] = bp; ultimo[c] = bj; }
    }
    let mejor = -1;
    for (let c = T; c <= L; c++) if (costo[c] !== Infinity && (mejor < 0 || costo[c] < costo[mejor] - EPS_PRECIO)) mejor = c;
    const k = new Array(n).fill(0);
    for (let c = mejor; c > 0; c -= w[ultimo[c]]) k[ultimo[c]]++;
    return k;
  }

  /**
   * La forma de cubrir T pasos con la menor cantidad de envases (≤ maxPacks) cuyo costo no pase
   * de `tope`; a igual cantidad, la más barata y, a igual costo, la de menos sobrante. Programación
   * por capas: la capa p guarda el costo mínimo de llegar a cada estado con p envases; desde un
   * estado ≥ T no se sigue agregando. null si no hay o si la cuenta supera
   * LIMITES.menosEnvasesOperaciones (entonces queda la más barata).
   */
  function menosEnvases(T, w, precios, maxPacks, tope) {
    const n = w.length, L = T + Math.max(...w) - 1;
    if (maxPacks < 1 || maxPacks * (L + 1) * n > LIMITES.menosEnvasesOperaciones) return null;
    let prev = new Float64Array(L + 1).fill(Infinity);
    prev[0] = 0;
    const desde = [], via = [];
    for (let p = 1; p <= maxPacks; p++) {
      const cur = new Float64Array(L + 1).fill(Infinity), d = new Int32Array(L + 1).fill(-1), v = new Int32Array(L + 1).fill(-1);
      for (let c = 0; c < T; c++) {
        if (prev[c] === Infinity) continue;
        for (let j = 0; j < n; j++) {
          const c2 = c + w[j], cc = prev[c] + precios[j];
          if (cc < cur[c2] - EPS_PRECIO) { cur[c2] = cc; d[c2] = c; v[c2] = j; }
        }
      }
      desde.push(d); via.push(v);
      let fin = -1;
      for (let c = T; c <= L; c++) if (cur[c] <= tope && (fin < 0 || cur[c] < cur[fin] - EPS_PRECIO)) fin = c;
      if (fin >= 0) {
        const k = new Array(n).fill(0);
        for (let q = p - 1, c = fin; q >= 0; q--) { k[via[q][c]]++; c = desde[q][c]; }
        return k;
      }
      prev = cur;
    }
    return null;
  }

  const envasesPara = (resto, tam) => Math.max(0, Math.ceil((resto - TOL) / tam));

  /**
   * Respaldo sin grilla: recorre cuántos envases de cada tamaño (de mayor a menor) y poda cuando
   * ni con el mejor precio por unidad que queda se puede mejorar lo ya encontrado. Acotada a
   * LIMITES.nodosEnvases; si se corta devuelve lo mejor encontrado (exacto: false).
   */
  function porBusqueda(necesario, env) {
    const n = env.length;
    let mejor = null;
    const considerar = (k) => {
      let comprado = 0, costo = 0, packs = 0;
      for (let j = 0; j < n; j++) { comprado += k[j] * env[j].tam; costo += k[j] * env[j].precio; packs += k[j]; }
      if (comprado < necesario - TOL) return;
      const sobra = comprado - necesario;
      if (!mejor || costo < mejor.costo - EPS_PRECIO || (costo <= mejor.costo + EPS_PRECIO &&
        (sobra < mejor.sobra - TOL || (sobra <= mejor.sobra + TOL && packs < mejor.packs)))) mejor = { costo, sobra, packs, k: k.slice() };
    };
    for (let j = 0; j < n; j++) { const k = new Array(n).fill(0); k[j] = envasesPara(necesario, env[j].tam); considerar(k); }
    const minUnit = new Array(n + 1).fill(Infinity), minPrecio = new Array(n + 1).fill(Infinity);
    for (let j = n - 1; j >= 0; j--) { minUnit[j] = Math.min(minUnit[j + 1], env[j].precio / env[j].tam); minPrecio[j] = Math.min(minPrecio[j + 1], env[j].precio); }
    let nodos = 0, cortado = false;
    const k = new Array(n).fill(0);
    (function rec(i, cubierto, costo) {
      if (++nodos > LIMITES.nodosEnvases) { cortado = true; return; }
      const resto = necesario - cubierto;
      if (resto <= TOL) { considerar(k); return; }
      if (i >= n) return;
      if (costo + Math.max(resto * minUnit[i], minPrecio[i]) > mejor.costo + EPS_PRECIO) return;
      const kmax = envasesPara(resto, env[i].tam);
      if (i === n - 1) { k[i] = kmax; considerar(k); k[i] = 0; return; }
      for (let m = kmax; m >= 0 && !cortado; m--) { k[i] = m; rec(i + 1, cubierto + m * env[i].tam, costo + m * env[i].precio); }
      k[i] = 0;
    })(0, 0, 0);
    return { k: mejor.k, exacto: !cortado };
  }

  /**
   * La combinación de envases que cubre `necesario` con menor costo; empate → menos sobrante →
   * menos envases. Después, si otra combinación usa menos envases y cuesta a lo sumo
   * TOLERANCIA_ENVASES más, se prefiere esa (solo cuando la búsqueda es por grilla, que es el caso
   * normal; en la búsqueda de respaldo queda la más barata). `envases`: [{ tam (unidad base), precio, ...lo que sea }].
   * Devuelve { compra: [{ envase, packs }] (de mayor a menor tamaño), comprado, packs, costo, exacto } o null.
   */
  function combinarEnvases(necesario, envases) {
    if (!(necesario > 0)) return null;
    // Orden: tamaño ↓, precio ↑, orden de entrada. Se descarta un envase si otro igual o más
    // grande cuesta menos (nunca conviene), o si es idéntico en tamaño y precio a uno anterior.
    const orden = (envases || []).map((e, i) => ({ e, i })).filter(({ e }) => e && e.tam > 0 && e.precio >= 0)
      .sort((a, b) => b.e.tam - a.e.tam || a.e.precio - b.e.precio || a.i - b.i);
    const env = [];
    let minPrecio = Infinity;
    for (const { e } of orden) {
      const prev = env[env.length - 1];
      const repetido = prev && Math.abs(prev.tam - e.tam) <= 1e-9 * Math.max(1, e.tam) && Math.abs(prev.precio - e.precio) <= EPS_PRECIO;
      if (repetido || e.precio > minPrecio + EPS_PRECIO) continue;
      env.push(e); minPrecio = Math.min(minPrecio, e.precio);
    }
    if (!env.length) return null;

    let k = null, exacto = true;
    const qs = env.map((e) => denominador(e.tam));
    if (qs.every((q) => q != null)) {
      const Q = qs.reduce((a, q) => (a / mcd(a, q)) * q, 1);
      const w = env.map((e) => Math.round(e.tam * Q));
      const T = Math.max(1, Math.ceil((necesario - TOL) * Q - 1e-9));
      const estados = T + Math.max(...w);
      if (Q <= LIMITES.grillaEstados && estados <= LIMITES.grillaEstados && estados * env.length <= LIMITES.grillaOperaciones) {
        const precios = env.map((e) => e.precio);
        k = porGrilla(T, w, precios);
        if (TOLERANCIA_ENVASES > 0) {
          const packsMin = k.reduce((a, m) => a + m, 0), costoMin = k.reduce((a, m, j) => a + m * precios[j], 0);
          const menos = menosEnvases(T, w, precios, packsMin - 1, costoMin * (1 + TOLERANCIA_ENVASES) + EPS_PRECIO);
          if (menos) k = menos;
        }
        // Por las dudas: si la grilla aproximó mal algún tamaño y lo comprado no alcanza, se busca sin grilla.
        if (env.reduce((s, e, j) => s + k[j] * e.tam, 0) < necesario - TOL) k = null;
      }
    }
    if (!k) ({ k, exacto } = porBusqueda(necesario, env));

    const compra = [];
    let comprado = 0, costo = 0, packs = 0;
    env.forEach((e, j) => { if (k[j] > 0) { compra.push({ envase: e, packs: k[j] }); comprado += k[j] * e.tam; costo += k[j] * e.precio; packs += k[j]; } });
    return { compra, comprado, packs, costo, exacto };
  }

  O.cubrir = { combinarEnvases, LIMITES, TOLERANCIA_ENVASES };
})(globalThis.Obrix = globalThis.Obrix || {});

/* ── datos/locales-demo.js ── */
/* Obrix · datos · locales-demo.js
 * Locales de DEMOSTRACIÓN para probar el recorrido. Nombres, direcciones, catálogos y precios son INVENTADOS.
 *
 * Cada catálogo está escrito como TEXTO, como lo pegaría un local desde su planilla (abreviaturas, marcas,
 * mayúsculas, medidas pegadas, códigos internos, productos que no están en la taxonomía). `locales()` pasa
 * cada línea por O.normalizar.normalizarProducto y arma ofertas SOLO con lo reconocido con confianza "alta";
 * lo "media" o "baja" queda pendiente de revisión del local (ver `reporte()`), igual que en la carga real.
 *
 * Precio (DEMO, inventado): precioRef del tipo × tamaño del envase (en unidad base) × factor del local
 *   × factor de la marca × factor del envase (los envases chicos salen más caros por unidad) × una variación
 *   fija por línea (±5 %). Stock: falso en ~7 % de las líneas, elegido con un hash del texto (sin Math.random),
 *   así las pruebas son repetibles.
 *
 * Exporta: Obrix.datos.locales = { locales() → Local[], reporte() → [...], catalogos() → [...] }
 *   (formato de Local/Oferta: CONTRATOS.md, "Catálogo de locales")
 */
(function (O) {
  "use strict";

  // ───────────────────────────── Catálogos (texto como lo carga cada local) ─────────────────────────────
  const DEF = [
    {
      id: "demo-hornero", nombre: "Corralón El Hornero (demo)", rubro: "Corralón y maderera",
      direccion: "Av. de ejemplo 2100, San Isidro", zona: "GBA Norte", factor: 0.93,
      catalogo: `
CEMENTO LOMA NEGRA X 50 KG
CEMENTO AVELLANEDA X 50KG
CEMENTO HOLCIM 25 KG
PLASTICOR X 40 KG
HIDRALIT X 40KG
CAL HIDRAT. CACIQUE MILAGRO X 25 KG
CAL HIDRAULICA X 20KG
ARENA GRUESA X M3
ARENA GRUESA BOLSON
ARENA FINA X M3
ARENA EN BOLSA 25KG
PIEDRA PARTIDA 6-20 X M3
PIEDRA PARTIDA BOLSON
CANTO RODADO X M3
TOSCA X M3
LADRILLO COMUN X UNIDAD
LADRILLO COMUN PALLET X 1000
LADRILLO HUECO 8X18X33
LADRILLO HUECO 12X18X33
LADRILLO HUECO 18X18X33
LADRILLO REFRACTARIO 6X12X25 C/U
MORTERO REFRACTARIO X 5 KG
CEMENTO REFRACTARIO X 10 KG
HIERRO 6 MM X 12 MTS
HIERRO 8 MM X 12 MTS
HIERRO 10 MM X 12 MTS
HIERRO 12 MM X 12 MTS
MALLA SIMA 15X15 4,2MM 2X6
ALAMBRE NEGRO N 17 X KG
CLAVOS 2" X KG
HIDROFUGO CERESITA X 4 KG
HIDROFUGO CERESITA X 10 KG
KLAUKOL X 30 KG
KLAUKOL PORCELANATO X 30 KG
MEMBRANA LIQUIDA X 20 KG
MEMBRANA ASFALTICA 4MM ALUMINIO 10M2
MEMBRANA ASFALTICA 35KG GEOTEXTIL
PLACA DURLOCK 12,5MM 1,20X2,40
MONTANTE 70 X 2,60
SOLERA 70 X 2,60
TORNILLO T2 X 100
MASILLA DURLOCK X 7 KG
BLOQUE DE HORMIGON 20X20X40
VIGUETA PRETENSADA 4,20 M
PARRILLA HIERRO 1,20 X 0,60 VARILLAS EN V
BRASERO HIERRO GRANDE
FENOLICO 18MM 1,22X2,44
TIRANTE PINO 3X6 X 4,27
TIRANTE PINO 3X6 X 3,05
LISTON PINO 2X1 X 3 M
TIRANTE PINO 2X4 X 3,05
TABLA PINO 1X6 X 3 M
BALDE ALBAÑIL
CUCHARA ALBAÑIL 8"
FRATACHO PLASTICO
NIVEL ALUMINIO 40 CM
CARRETILLA REFORZADA
PALA ANCHA
CHAPA ACANALADA C25 X 3 M
CAÑO PVC 110 X 4 M
CAÑO PVC 40 X 4 M
CODO PVC 110 A 90
PILETA DE PATIO PVC
CASCOTE X M3
CASCOTE MEDIO BOLSON
REVOQUE FINO A LA CAL X 25 KG
IMPRIMACION ASFALTICA X 18 LTS`
    },
    {
      id: "demo-ombu", nombre: "Materiales Ombú (demo)", rubro: "Corralón, cerámicas y sanitarios",
      direccion: "Av. de ejemplo 1200, Villa Crespo", zona: "CABA", factor: 1.0,
      catalogo: `
Cemento Loma Negra x 50kg
Cemento Loma Negra x 25kg
Cemento Avellaneda 50 kg
Plasticor 40 kg
Cal Cacique 25 kg
Arena gruesa bolsa 25 kg
Arena fina bolsa 25kg
Arena gruesa x bolsón
Piedra partida bolsa 25 kg
Piedra partida x bolsón
Ladrillo común c/u
Ladrillo hueco del 8 (8x18x33)
Ladrillo hueco del 12 (12x18x33)
Ladrillo refractario c/u
Hierro aletado 8mm x 12m Acindar
Hierro aletado 6mm x 12m Acindar
Alambre negro rollo 1 kg
Hidrófugo Ceresita 4kg
Ceresita x 10 kg
Klaukol Impermeable 30kg
Klaukol Flex porcelanato 30 kg
Adhesivo cementicio p/ cerámicos Weber 25 kg
Pastina Klaukol 1 kg gris
Pastina Klaukol 5kg blanca
Pastina p/ porcelanato 2kg
Crucetas 2 mm x 200
Crucetas 3 mm x 100
Cerámica piso 45x45 San Lorenzo caja 2,03 m2
Cerámico piso 35x35 Cortines caja 1,62m2
Cerámica pared 25x35 Alberdi caja 1,5 m2
Revestimiento 30x60 blanco brillante San Lorenzo caja 1,44m2
Porcelanato 60x60 Ilva caja 1,44 m2
Porcelanato símil madera 20x120 caja 1,44m2
Cerámica exterior antideslizante 36x36 caja 1,5 m2
Zócalo cerámico 9x45 x unidad
Zócalo cerámico 9x45 x metro lineal
Membrana líquida Recuplast techos 10 kg
Membrana asfáltica 4mm c/ aluminio rollo 10 m2
Inodoro largo Ferrum Andina
Mochila Ferrum Andina
Bidet Ferrum Andina 1 agujero
Lavatorio Ferrum Andina c/ columna
Asiento inodoro Ferrum
Caño PVC 110 x 4 mts
Caño PVC 40 x 4 mts
Ramal PVC 110 a 45°
Pileta de patio c/ rejilla
Caño termofusión 20 mm x 4 m
Codo termofusión 20 mm
Llave de paso 20 mm
Teflón 3/4
Balde albañil
Cuchara albañil
Fratacho plástico
Guantes moteados
Carretilla
Malla de fibra de vidrio p/ revoque x m2
Yeso x 25 kg
Ladrillo de vidrio 19x19
Tosca x bolsón
Cascote bolsón
Revoque fino a la cal 25 kg
Cinta microperforada p/ juntas 80 m
Imprimación asfáltica 4 L
Tornillo T1 punta aguja x 100`
    },
    {
      id: "demo-trescolores", nombre: "Pinturería Tres Colores (demo)", rubro: "Pinturería",
      direccion: "Calle de ejemplo 89, Almagro", zona: "CABA", factor: 0.95,
      catalogo: `
LATEX INT. ALBA 20LTS
LATEX INT. ALBA 10LTS
LATEX INT. ALBA 4LTS
LATEX INT. ALBA 1LT
LATEX INT. CASABLANCA 20LTS
LATEX INT. CASABLANCA 4LTS
LATEX INT. TERSUAVE MATE 20LTS
LATEX INT/EXT SINTEPLAST 20LTS
LATEX EXT. ALBA 20LTS
LATEX EXT. ALBA 4LTS
LATEX FRENTES TERSUAVE 10LTS
LATEX CIELORRASO ALBA 20LTS
LATEX CIELORRASO ANTIHONGO ALBA 4LTS
FIJADOR SELLADOR ALBA 4LTS
FIJADOR SELLADOR ALBA 1LT
FIJADOR AL AGUA TERSUAVE 10LTS
ENDUIDO PLAST. INT. ALBA 5KG
ENDUIDO PLAST. INT. ALBA 1,5KG
ENDUIDO INT. TERSUAVE 4LTS
ENDUIDO EXT. ALBA 5KG
ESM. SINT. BRILL. ALBA BCO 1LT
ESM. SINT. BRILL. ALBA NGO 0,5LT
ESM. SINT. SAT. PETRILAC BCO 4LTS
CONVERTIDOR OXIDO ALBA NGO 1LT
CONVERTIDOR OXIDO ALBA GRIS 4LTS
ANTIOXIDO 3 EN 1 PETRILAC 1LT
ESMALTE AL AGUA ALBA 1LT
BARNIZ MARINO PETRILAC 1LT
IMPREGNANTE CETOL 4LTS
AGUARRAS X 1LT
THINNER X 1LT
MEMBRANA LIQ. RECUPLAST TECHOS 20KG
MEMBRANA LIQ. RECUPLAST TECHOS 10KG
RODILLO LANA 22CM EL GALGO
RODILLO ANTIGOTA 22CM
RODILLO MINI ESPUMA 10CM
PINCEL N 10 EL GALGO
PINCEL N 20 EL GALGO
PINCEL N 30 EL GALGO
BANDEJA P/ PINTAR
CINTA PAPEL 24MM X 50MTS TACSA
CINTA PAPEL 36MM X 50MTS TACSA
CINTA PAPEL 18MM X 40MTS
LIJA AL AGUA N 120
LIJA AL AGUA N 180
LIJA AL AGUA N 220
NYLON COBERTOR 4X5 MTS
ESPATULA 8CM
ESPATULA 10CM
MASILLA P/ JUNTAS DURLOCK 7KG
CABO EXTENSIBLE P/ RODILLO 2MTS
PINTURA P/ PISOS ALBA 4LTS
PINTURA AEROSOL NEGRO MATE 440CC
Imprimación asfáltica x 4 lts
Imprimación asfáltica x 18 lts`
    },
    {
      id: "demo-parque", nombre: "Pinturería del Parque (demo)", rubro: "Pinturería",
      direccion: "Calle de ejemplo 640, Caballito", zona: "CABA", factor: 1.02,
      catalogo: `
Alba Látex Interior Mate 20 L
Alba Látex Interior Mate 10 L
Alba Látex Interior Mate 4 L
Sinteplast Recuplast Interior 20 L
Casablanca Látex Interior 20 L
Tersuave Látex Exterior 20 L
Tersuave Látex Exterior 4 L
Alba Látex Cielorrasos 10 L
Tersuave Látex Cielorraso 4 L
Alba Fijador Sellador 4 L
Tersuave Fijador al agua 1 L
Alba Enduido Plástico Interior 5 kg
Tersuave Enduido Interior 15 kg
Alba Esmalte Sintético Brillante Blanco 1 L
Alba Esmalte Sintético Brillante Blanco 4 L
Petrilac Esmalte Sintético Negro 0,5 L
Alba Convertidor de Óxido Negro 1 L
Tersuave Antióxido Rojo 4 L
Sherwin Williams Loxon Frentes 20 L
Sherwin Williams Látex Interior 10 L
Recuplast Techos Blanco 20 kg
Membrana Líquida Sinteplast 4 kg
Rodillo de lana 22 cm
Rodillo de lana 17 cm
Pincel N° 20
Pincel N° 15
Pinceleta 2"
Bandeja plástica para pintar
Cinta de papel 24 mm x 50 m
Cinta de papel 48 mm x 50 m
Lija al agua grano 120
Lija al agua grano 150
Nylon cobertor 4 x 5 m
Espátula 8 cm
Espátula dentada 10 cm
Masilla para juntas Durlock 7 kg
Diluyente sintético 1 L
Removedor de pintura 1 L
Aerosol esmalte negro 240 cc
Pintura para piletas 4 L`
    },
    {
      id: "demo-tuerca", nombre: "Ferretería La Tuerca (demo)", rubro: "Ferretería y electricidad",
      direccion: "Calle de ejemplo 455, Palermo", zona: "CABA", factor: 1.08,
      catalogo: `
1001 Tarugo 8 mm c/tope x 100
1002 Tarugo 6 mm c/tope x 100
1003 Tarugo 10 mm x 50
1010 Tornillo T2 punta aguja x 100
1011 Tornillo T2 punta aguja x 500
1012 Tornillo T1 punta mecha x 100
1020 Clavo punta parís 2" x kg
1021 Clavo punta parís 2 1/2" x kg
1030 Silicona acética transparente 280 ml
1031 Silicona acética blanca 280 ml
1032 Silicona neutra 280 ml
1033 Pistola p/ silicona
1040 Espuma poliuretano 500 ml
1041 Espuma poliuretano 750 ml
1050 Cinta teflón 3/4 x 10 m
1051 Cinta aisladora negra 20 m
1052 Cinta de papel 24 mm x 50 m
1060 Guantes de trabajo moteados
1061 Guantes de nitrilo T9
1070 Balde albañil 12 L
1071 Cuchara albañil 8"
1072 Fratacho plástico 14x28
1073 Nivel aluminio 40 cm
1074 Nivel aluminio 60 cm
1075 Espátula acero 8 cm
1080 Llave de paso 1/2 FV
1081 Flexible mallado 1/2 x 40 cm
1082 Flexible mallado 1/2 x 30 cm
1083 Canilla de servicio 1/2
1084 Sopapa lavatorio
1090 Cable unipolar 1,5 mm x metro
1091 Cable unipolar 2,5 mm x metro
1092 Cable unipolar 2,5 mm rollo x 100 m
1093 Cable unipolar 4 mm x metro
1094 Cable tipo taller 2 x 1,5 x metro
1100 Tomacorriente 10A c/ bastidor Cambre
1101 Llave 1 punto Cambre
1102 Llave 2 puntos Cambre
1103 Toma TV Cambre
1104 Ficha macho 10A
1105 Zapatilla 5 tomas c/ cable 1,5 m
1110 Lámpara LED 9W E27 luz fría
1111 Lámpara LED 12W E27
1112 Plafón LED 18W redondo
1113 Caja rectangular PVC 5x10
1114 Caja octogonal PVC
1115 Caño corrugado 3/4 x 25 m
1116 Interruptor termomagnético 2x20A
1117 Disyuntor diferencial 2x40A 30mA
1118 Térmica 2x16A
1120 Látex interior Alba 4 L
1121 Látex interior Alba 10 L
1122 Fijador sellador Alba 1 L
1123 Enduido interior Alba 1,5 kg
1124 Rodillo lana 22 cm
1125 Pincel N° 20
1126 Bandeja para pintar
1127 Lija al agua 120
1128 Nylon cobertor 4x5 m
1129 Convertidor de óxido Alba 1 L
1130 Esmalte sintético Alba blanco 1 L
1140 Candado bronce 40 mm
1141 Mecha widia 8 mm
1142 Disco de corte 115 mm
1143 Pinza universal 8"
1144 Destornillador Phillips
1145 Cinta métrica 5 m
1146 Parrilla de hierro 60x40
CINTA MICROPERFORADA JUNTAS 80M
Llave de paso gas 1/2 aprobada
Flexible para gas 1/2 x 40 cm
Sellador para roscas de gas 50 g
Regulador de garrafa
Abrazadera 1/2
Buscapolo`
    },
    {
      id: "demo-pampa", nombre: "Cerámicas y Sanitarios Pampa (demo)", rubro: "Cerámicas y sanitarios",
      direccion: "Av. de ejemplo 3400, Flores", zona: "CABA", factor: 0.97,
      catalogo: `
CERAMICA SAN LORENZO 45X45 PISO CAJA 2,03 M2
CERAMICA CORTINES 35X35 CAJA 1,62M2
CERAMICA ALBERDI 45X45 CAJA 2,03 M2
CERAMICA PISO EXTERIOR ANTIDESLIZANTE 36X36 CAJA 1,5 M2
PORCELANATO ILVA 60X60 PULIDO CAJA 1,44 M2
PORCELANATO SAN LORENZO 58X58 CAJA 1,35M2
PORCELANATO SIMIL MADERA 20X120 CAJA 1,44 M2
REVESTIMIENTO SAN LORENZO 30X60 BCO CAJA 1,44 M2
REVESTIMIENTO ALBERDI 25X35 CAJA 1,5M2
AZULEJO BLANCO 15X15 CAJA 1 M2
ZOCALO CERAMICO 9X45 X ML
GUARDA DECORATIVA 8X30
KLAUKOL IMPERMEABLE X 30 KG
KLAUKOL PORCELANATO X 30KG
WEBER COL FLEX X 25KG
PASTINA KLAUKOL X 1 KG
PASTINA KLAUKOL X 5 KG
PASTINA EPOXI X 1 KG
CRUCETAS 2MM X 200 U
CRUCETAS 3MM X 100 U
CORTADORA CERAMICA 60 CM
INODORO LARGO FERRUM BARI C/ MOCHILA
INODORO LARGO ROCA MONACO
INODORO CORTO FERRUM ANDINA
BIDET FERRUM BARI 3 AGUJEROS
BIDET ROCA MONACO
LAVATORIO FERRUM BARI C/ COLUMNA
LAVATORIO ROCA MONACO C/ PIE
VANITORY 60 CM C/ BACHA
TAPA ASIENTO INODORO FERRUM
GRIFERIA LAVATORIO MONOCOMANDO FV
GRIFERIA BIDET FV ALLEGRO
GRIFERIA DUCHA C/ TRANSFERENCIA FV
GRIFERIA COCINA PARED FV
GRIFERIA LAVATORIO PEIRANO
CAÑO TERMOFUSION 20MM X 4M ACQUA SYSTEM
CAÑO TERMOFUSION 25MM X 4M ACQUA SYSTEM
CODO TERMOFUSION 20MM 90°
CODO TERMOFUSION 20MM 45°
TE TERMOFUSION 20MM
LLAVE DE PASO TERMOFUSION 20MM
CAÑO PVC 110 X 4M AWADUCT
CAÑO PVC 40 X 3M AWADUCT
CAÑO PVC 63 X 4M
PILETA DE PATIO PVC 110 C/ REJILLA
SIFON PVC P/ LAVATORIO
FLEXIBLE MALLADO 40 CM
CINTA TEFLON 3/4 X 20 M
TANQUE DE AGUA 1000 LTS`
    },
    {
      id: "demo-electrosur", nombre: "Casa Eléctrica Sur (demo)", rubro: "Electricidad",
      direccion: "Calle de ejemplo 1530, Lanús", zona: "GBA Sur", factor: 0.94,
      catalogo: `
Cable unipolar 1,5mm² Prysmian rollo 100m
Cable unipolar 2,5mm² Prysmian rollo 100m
Cable unipolar 4mm² Prysmian rollo 100m
Cable unipolar 1.5 mm x mt
Cable unipolar 2.5 mm x mt
Cable unipolar 6mm rollo 100m
Cable unipolar 1 mm rollo 100 m
Cable tipo taller 2x2,5 x mt
Cable subterráneo 2x4 x mt
Corrugado 3/4 x 25 mts
Corrugado 7/8 x 25 mts
Corrugado 1" x 25 mts
Caño rígido 3/4 x 3 m
Caja rectangular 5x10 PVC
Caja octogonal grande PVC
Caja de paso 10x10
Tomacorriente 10A Jeluz Verona c/ bastidor
Toma doble 10A Jeluz
Toma 20A Jeluz
Llave de un punto Jeluz
Llave 1 punto + toma Jeluz
Tecla de luz combinación
Interruptor termomagnético 2x20A Schneider
Interruptor termomagnético 2x16A Schneider
Interruptor termomagnético 2x25A Schneider
Interruptor termomagnético 1x10A Sica
Disyuntor diferencial 2x40A 30mA Sica
Disyuntor diferencial 2x25A 30mA Sica
Disyuntor diferencial 4x40A
Tablero embutir 8 módulos
Tablero embutir 12 módulos
Tablero exterior 4 módulos
Lámpara LED 9W E27 Philips
Lámpara LED 9W E27 Macroled
Lámpara LED 15W E27 Philips
Plafón LED 18W cuadrado
Plafón LED 24W redondo
Reflector LED 50W
Cinta aisladora 20 mts
Ficha macho 10A
Portalámpara E27
Timbre inalámbrico
Borne de empalme rápido x 10`
    },
    {
      id: "demo-megaoeste", nombre: "Megacorralón Oeste (demo)", rubro: "De todo (corralón, pinturería, sanitarios, electricidad)",
      direccion: "Ruta de ejemplo km 22, Morón", zona: "GBA Oeste", factor: 0.9,
      catalogo: `
40101 Cemento portland Loma Negra 50 kg
40102 Cemento portland Holcim 50 kg
40103 Cemento albañilería Plasticor 40 kg
40104 Cal hidráulica Cacique 25 kg
40105 Arena gruesa bolsón 1 m3
40106 Arena fina bolsón 1 m3
40107 Piedra partida 6/20 bolsón 1 m3
40108 Arena gruesa medio bolsón
40110 Ladrillo común (por unidad)
40111 Ladrillo hueco 12x18x33
40112 Ladrillo hueco 18x18x33
40113 Ladrillo refractario
40114 Mortero refractario 10 kg
40120 Hierro aletado 8 mm barra 12 m
40121 Hierro aletado 10 mm barra 12 m
40122 Malla sima 15x15 4,2 mm 2 x 6 m
40123 Alambre negro N°17 rollo 1 kg
40130 Membrana asfáltica 4 mm aluminio 10 m2 Megaflex
40131 Membrana líquida techos 20 kg
40132 Hidrófugo 10 kg
40133 Adhesivo cerámico 30 kg
40134 Adhesivo porcelanato 30 kg
40135 Pastina 1 kg
40140 Placa de yeso 12,5 mm 1,20 x 2,40 m Knauf
40141 Perfil montante 70 mm x 2,60 m
40142 Perfil solera 70 mm x 2,60 m
40143 Tornillo T2 punta aguja caja x 1000
40150 Látex interior blanco 20 L
40151 Látex interior blanco 4 L
40152 Látex exterior blanco 20 L
40153 Látex cielorraso 10 L
40154 Fijador sellador 4 L
40155 Enduido plástico interior 5 kg
40156 Esmalte sintético blanco 1 L
40157 Convertidor de óxido 1 L
40158 Rodillo lana 22 cm
40159 Pincel N° 20
40160 Bandeja para pintar
40161 Cinta de papel 24 mm x 50 m
40162 Lija al agua grano 120
40163 Nylon cobertor 4 x 5 m
40170 Inodoro largo con mochila
40171 Bidet 3 agujeros
40172 Lavatorio con pie
40173 Grifería lavatorio monocomando
40174 Grifería bidet
40175 Grifería ducha con transferencia
40176 Caño termofusión 20 mm x 4 m
40177 Codo termofusión 20 mm
40178 Llave de paso 20 mm
40179 Caño PVC 110 mm x 4 m
40180 Caño PVC 40 mm x 4 m
40181 Pileta de patio
40182 Flexible mallado 40 cm
40190 Cerámico piso 45x45 caja 2,03 m2
40191 Porcelanato 60x60 caja 1,44 m2
40192 Revestimiento pared 30x60 caja 1,44 m2
40193 Zócalo cerámico x metro
40194 Crucetas 3 mm x 100
40200 Cable unipolar 2,5 mm rollo 100 m
40201 Cable unipolar 1,5 mm rollo 100 m
40202 Caño corrugado 3/4 rollo 25 m
40203 Caja rectangular 5x10
40204 Tomacorriente 10 A
40205 Llave de un punto
40206 Térmica 2x20 A
40207 Disyuntor 2x40 A
40208 Lámpara LED 9 W
40210 Fenólico 18 mm 1,22 x 2,44 m
40211 MDF 18 mm 1,83 x 2,60 m
40212 Tirante pino 3x6 x 4 m
40213 Parrilla de hierro 80 x 50 cm
40214 Brasero de hierro
40220 Hormigonera 130 L
40221 Escalera de aluminio 7 escalones
40222 Tanque de agua 500 L
40223 Termotanque eléctrico 50 L
40224 Carretilla 70 L
40225 Pintura para piletas 4 L
CASCOTE BOLSON
REVOQUE FINO X 25KG
CINTA MICROPERFORADA 80 M
CINTA MICROPERFORADA 160 M
IMPRIMACION ASFALTICA 4 LTS
IMPRIMACION ASFALTICA 18 LTS
TORNILLO T1 PUNTA AGUJA X 500
LLAVE PASO GAS 1/2
FLEXIBLE GAS 1/2 40CM
BUSCAPOLO`
    }
  ];

  // ───────────────────────────── Precios y stock (DEMO) ─────────────────────────────
  // Factor por marca: inventado, solo para que las marcas "premium" y las "segundas marcas" se distingan.
  const FACTOR_MARCA = {
    "Alba": 1.06, "Sherwin Williams": 1.08, "Sinteplast": 1.02, "Casablanca": 0.9, "Petrilac": 0.97, "Tersuave": 1.0,
    "Loma Negra": 1.02, "Holcim": 1.0, "Avellaneda": 0.98, "Klaukol": 1.04, "Weber": 1.02, "Ferrum": 1.06, "Roca": 1.04,
    "FV": 1.06, "Peirano": 0.92, "Prysmian": 1.06, "Philips": 1.06, "Macroled": 0.9, "Schneider": 1.06, "Sica": 0.96,
    "Jeluz": 0.95, "Cambre": 1.03, "Ilva": 1.04, "San Lorenzo": 1.0, "Alberdi": 0.96, "Cortines": 0.94, "Acindar": 1.02
  };

  function hash01(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; }
  const redondear = (x) => (x < 10000 ? Math.round(x / 10) * 10 : Math.round(x / 100) * 100);
  const lineas = (texto) => texto.split("\n").map((l) => l.trim()).filter(Boolean);
  const sinCodigo = (l) => l.replace(/^\d{3,}\s+/, "");

  function precioDemo(local, linea, r) {
    const U = O.unidades, t = O.taxonomia.tipo(r.tipoId);
    const tam = U.convertir(r.presentacion.cantidad, r.presentacion.unidad, t.unidadBase, t.equiv);
    const p0 = t.presentaciones[0];
    const tamRef = U.convertir(p0.cantidad, p0.unidad, t.unidadBase, t.equiv) || tam;
    const envase = Math.min(1.25, Math.max(0.88, Math.pow(tam / tamRef, -0.05)));
    const marca = FACTOR_MARCA[r.marca] || 1;
    const variacion = 0.95 + 0.1 * hash01(local.id + "|" + linea);
    return redondear(t.precioRef * tam * local.factor * marca * envase * variacion);
  }

  // Se procesa una vez (la normalización es determinística) y se entregan copias.
  let cache = null;
  function procesar() {
    if (cache) return cache;
    const N = O.normalizar;
    cache = DEF.map((d) => {
      const ofertas = [], pendientes = [];
      lineas(d.catalogo).forEach((linea, i) => {
        const r = N.normalizarProducto(linea);
        if (r.confianza !== "alta") {
          pendientes.push({ texto: linea, confianza: r.confianza, sugerido: r.tipoId || r.sugerido || null, motivo: r.advertencias.join(" ") });
          return;
        }
        ofertas.push({
          id: `${d.id}-${String(i + 1).padStart(3, "0")}`, tipoId: r.tipoId, nombre: sinCodigo(linea), marca: r.marca || "",
          cantidad: r.presentacion.cantidad, unidad: r.presentacion.unidad,
          precio: precioDemo(d, linea, r),                         // DEMO: inventado
          stock: hash01(d.id + "|stock|" + linea) >= 0.07           // DEMO: ~7 % sin stock, fijo
        });
      });
      const local = { id: d.id, nombre: d.nombre, direccion: d.direccion, zona: d.zona, demo: true, ofertas };
      return { local, reporte: { localId: d.id, nombre: d.nombre, rubro: d.rubro, productos: ofertas.length + pendientes.length, reconocidos: ofertas.length, pendientes: pendientes.length, tasa: Math.round((1000 * ofertas.length) / (ofertas.length + pendientes.length)) / 1000, listaPendientes: pendientes } };
    });
    return cache;
  }
  const copia = (x) => JSON.parse(JSON.stringify(x));

  /** Local[] con ofertas armadas solo con lo reconocido con confianza "alta". Determinístico. */
  function locales() { return copia(procesar().map((x) => x.local)); }

  /** Por local: productos, reconocidos, pendientes, tasa (0 a 1) y la lista de pendientes con su motivo. */
  function reporte() { return copia(procesar().map((x) => x.reporte)); }

  /** El texto original de cada catálogo (para mostrar la carga en el banco de pruebas). */
  function catalogos() { return DEF.map((d) => ({ id: d.id, nombre: d.nombre, rubro: d.rubro, texto: lineas(d.catalogo).join("\n") })); }

  /** Obrix integrado: las definiciones de los locales de prueba, para cargarlos por la importación del catálogo. */
  function definiciones() {
    return DEF.map((d) => ({ id: d.id, nombre: d.nombre.replace(/ \(demo\)$/, ""), rubro: d.rubro, direccion: d.direccion, zona: d.zona, factor: d.factor, lineas: lineas(d.catalogo) }));
  }
  const stockDemo = (localId, linea) => hash01(localId + "|stock|" + linea) >= 0.07;

  O.datos = O.datos || {};
  O.datos.locales = { locales, reporte, catalogos, definiciones, precioDemo, stockDemo, sinCodigo };
})(globalThis.Obrix = globalThis.Obrix || {});

/* ── necesidades/cantidades.js ── */
/* Obrix v2 · etapa 2 · cantidades.js
 * Salida de la etapa 1 (necesidades) → cantidad de cada necesidad, con la cuenta a la vista.
 * Determinístico: no usa IA. Lo que no tiene cuenta queda "sin_cuenta" para que la IA lo estime aparte
 * (y se marque como estimado); lo que no tiene sus datos queda "falta_dato" y vuelve a la etapa 1.
 *
 * Usa los rendimientos con fuente de la v1 (Obrix.materiales.RECETAS[...].rendimientos y FUENTES) y el
 * desperdicio y la unidad de cada tipo (Obrix.taxonomia). No elige envases: dice "6,9 L", no "una lata".
 *
 * Exporta: Obrix.cantidadesV2 = { MATERIALES, CALCULOS, medir, calcular, calcularTodo, buscarMaterial }
 */
(function (O) {
  "use strict";
  const TX = () => O.taxonomia, M = () => O.materiales;
  const n = (x) => (Math.round(x * 100) / 100).toLocaleString("es-AR", { maximumFractionDigits: 2 });
  const arriba = (x) => Math.ceil(x * 100 - 1e-9) / 100;   // a centésimos, nunca para abajo
  // Cantidad final: unidades enteras hacia arriba; el resto, a centésimos hacia arriba. La cuenta muestra este mismo número.
  const final = (x, t) => (t.unidadBase === "u" ? Math.ceil(x - 1e-9) : arriba(x));
  const PUERTA_M2 = 2, VENTANA_M2 = 1.5, PUERTA_M = 0.8;  // mismos supuestos que la v1

  /* Cuatro cuentas. "pide" son los datos que la etapa 1 tiene que juntar para cada una. */
  const CALCULOS = {
    pintura: { nombre: "pintura", pide: "superficie_m2, o largo_m, ancho_m, alto_m y partes (paredes, techo); puertas, ventanas; manos" },
    superficie: { nombre: "por m²", pide: "superficie_m2, o largo_m y ancho_m (o alto_m), o medidas del ambiente y partes" },
    metros: { nombre: "por metro", pide: "metros, o largo_m y ancho_m del ambiente y puertas (perímetro)" },
    volumen: { nombre: "por volumen", pide: "superficie_m2 o largo_m y ancho_m, y espesor_cm" },
    // Cuentas compuestas: devuelven varias líneas y cada material toma las suyas (ver `toma` en MATERIALES).
    muro: { nombre: "muro de ladrillo", pide: "superficie_m2 o largo_m y alto_m; ladrillo: hueco_8, hueco_12, hueco_18, comun_15 o comun_30; puertas y ventanas si tiene", compuesta: true },
    parrilla: { nombre: "parrilla", pide: "frente_m; mesada: true o false", compuesta: true },
    hormigon: { nombre: "hormigón", pide: "largo_m, ancho_m y espesor_cm (platea, base, mesada o losa chica)", compuesta: true },
    encadenado: { nombre: "viga o columna", pide: "metros (largo total de vigas y columnas); seccion_cm (por defecto 15x20); barras (por defecto 4)", compuesta: true },
    cableado: { nombre: "cableado", pide: "metros (recorrido del cable); conductores (por defecto 3: fase, neutro y tierra)", compuesta: true }
  };

  /* Materiales con cuenta. r = [receta de la v1, rendimiento]; op "div": medida × manos ÷ rendimiento,
   * op "mul": medida × rendimiento. escala ajusta la unidad del rendimiento; arena pasa de kg a m³. */
  const MATERIALES = [
    { id: "latex_interior", tipoId: "latex_interior", calculo: "pintura", r: ["pintura_interior", "latex"], op: "div" },
    { id: "latex_cielorraso", tipoId: "latex_cielorraso", calculo: "pintura", r: ["pintura_cielorraso", "latex"], op: "div" },
    { id: "latex_exterior", tipoId: "latex_exterior", calculo: "pintura", r: ["pintura_exterior", "latex"], op: "div" },
    { id: "esmalte_sintetico", tipoId: "esmalte_sintetico", calculo: "pintura", r: ["pintura_esmalte", "esmalte"], op: "div" },
    { id: "convertidor_oxido", tipoId: "convertidor_oxido", calculo: "pintura", r: ["pintura_esmalte", "convertidor"], op: "div", manos: 1 },
    { id: "fijador_sellador", tipoId: "fijador_sellador", calculo: "pintura", r: ["pintura_interior", "fijador"], op: "div", manos: 1 },
    { id: "enduido", tipoId: "enduido", calculo: "superficie", r: ["pintura_interior", "enduido"], op: "mul" },
    { id: "ceramico_piso", tipoId: "ceramico_piso", calculo: "superficie", uno: true },
    { id: "porcelanato", tipoId: "porcelanato", calculo: "superficie", uno: true },
    { id: "revestimiento_pared", tipoId: "revestimiento_pared", calculo: "superficie", uno: true },
    { id: "zocalo_ceramico", tipoId: "zocalo_ceramico", calculo: "metros", uno: true },
    { id: "adhesivo_ceramico", tipoId: "adhesivo_ceramico", calculo: "superficie", r: ["piso", "adhesivo"], op: "mul" },
    { id: "adhesivo_porcelanato", tipoId: "adhesivo_porcelanato", calculo: "superficie", r: ["piso", "adhesivoPorcelanato"], op: "mul" },
    { id: "pastina_ceramico", tipoId: "pastina", uso: "cerámico o revestimiento", calculo: "superficie", r: ["piso", "pastina"], op: "mul" },
    { id: "pastina_porcelanato", tipoId: "pastina", uso: "porcelanato", calculo: "superficie", r: ["piso", "pastinaPorcelanato"], op: "mul" },
    { id: "membrana_asfaltica", tipoId: "membrana_asfaltica", calculo: "superficie", r: ["impermeabilizacion_techo", "membrana"], op: "mul" },
    { id: "imprimacion_asfaltica", tipoId: "imprimacion_asfaltica", calculo: "superficie", r: ["impermeabilizacion_techo", "imprimacion"], op: "mul" },
    { id: "membrana_liquida", tipoId: "membrana_liquida", calculo: "superficie", r: ["impermeabilizacion_techo", "liquida"], op: "mul" },
    { id: "placa_yeso", tipoId: "placa_yeso", uso: "tabique", calculo: "superficie", r: ["tabique_seco", "placa"], op: "mul", medida: "pared" },
    { id: "montante_70", tipoId: "montante_70", uso: "tabique", calculo: "superficie", r: ["tabique_seco", "montante"], op: "mul", medida: "pared" },
    { id: "solera_70", tipoId: "solera_70", uso: "tabique", calculo: "superficie", r: ["tabique_seco", "solera"], op: "mul", medida: "pared" },
    { id: "tornillo_t1", tipoId: "tornillo_t1", uso: "tabique", calculo: "superficie", r: ["tabique_seco", "t1"], op: "mul", medida: "pared" },
    { id: "tornillo_t2", tipoId: "tornillo_t2", uso: "tabique", calculo: "superficie", r: ["tabique_seco", "t2"], op: "mul", medida: "pared" },
    { id: "tarugo_8", tipoId: "tarugo_8", uso: "tabique", calculo: "superficie", r: ["tabique_seco", "fijaciones"], op: "mul", medida: "pared" },
    { id: "masilla_juntas", tipoId: "masilla_juntas", uso: "tabique", calculo: "superficie", r: ["tabique_seco", "masilla"], op: "mul", medida: "pared" },
    { id: "cinta_juntas", tipoId: "cinta_juntas", uso: "tabique", calculo: "superficie", r: ["tabique_seco", "cinta"], op: "mul", medida: "pared" },
    { id: "cemento_carpeta", tipoId: "cemento_albanileria", uso: "carpeta", calculo: "volumen", r: ["carpeta", "cemento"], op: "mul" },
    { id: "arena_carpeta", tipoId: "arena_gruesa", uso: "carpeta", calculo: "volumen", r: ["carpeta", "arena"], op: "mul", kgAm3: true },
    { id: "hidrofugo_carpeta", tipoId: "hidrofugo", uso: "carpeta", calculo: "volumen", r: ["carpeta", "hidrofugo"], op: "mul", escala: 100 },
    { id: "cemento_contrapiso", tipoId: "cemento_portland", uso: "contrapiso", calculo: "volumen", r: ["contrapiso", "cemento"], op: "mul" },
    { id: "cal_contrapiso", tipoId: "cal_hidraulica", uso: "contrapiso", calculo: "volumen", r: ["contrapiso", "cal"], op: "mul" },
    { id: "arena_contrapiso", tipoId: "arena_gruesa", uso: "contrapiso", calculo: "volumen", r: ["contrapiso", "arena"], op: "mul" },
    { id: "cascote_contrapiso", tipoId: "cascote", uso: "contrapiso", calculo: "volumen", r: ["contrapiso", "cascote"], op: "mul" },
    { id: "cemento_revoque", tipoId: "cemento_albanileria", uso: "revoque grueso", calculo: "volumen", r: ["revoque", "cemento"], op: "mul" },
    { id: "arena_revoque", tipoId: "arena_gruesa", uso: "revoque grueso", calculo: "volumen", r: ["revoque", "arena"], op: "mul", kgAm3: true },
    { id: "revoque_fino", tipoId: "revoque_fino", calculo: "superficie", r: ["revoque", "fino"], op: "mul" },
    { id: "nylon_cobertor", tipoId: "nylon_cobertor", calculo: "superficie", uno: true },
    // Muro: la v1 (muro_ladrillo_hueco / muro_ladrillo_comun). Ladrillos por m² sin fuente; mezcla con fuente.
    { id: "ladrillos_muro", tipoId: "ladrillo_hueco_12", uso: "muro", calculo: "muro", toma: ["ladrillo_hueco_8", "ladrillo_hueco_12", "ladrillo_hueco_18", "ladrillo_comun"] },
    { id: "cemento_muro", tipoId: "cemento_albanileria", uso: "muro", calculo: "muro", toma: ["cemento_albanileria"] },
    { id: "arena_muro", tipoId: "arena_gruesa", uso: "muro", calculo: "muro", toma: ["arena_gruesa"] },
    // Parrilla: la v1 (valores de referencia de obra, sin fuente). Con mesada suma su hormigón.
    { id: "ladrillo_comun_parrilla", tipoId: "ladrillo_comun", uso: "parrilla", calculo: "parrilla", toma: ["ladrillo_comun"] },
    { id: "ladrillo_refractario", tipoId: "ladrillo_refractario", uso: "parrilla", calculo: "parrilla", toma: ["ladrillo_refractario"] },
    { id: "mortero_refractario", tipoId: "mortero_refractario", uso: "parrilla", calculo: "parrilla", toma: ["mortero_refractario"] },
    { id: "cemento_parrilla", tipoId: "cemento_portland", uso: "parrilla", calculo: "parrilla", toma: ["cemento_portland"] },
    { id: "cal_parrilla", tipoId: "cal_hidraulica", uso: "parrilla", calculo: "parrilla", toma: ["cal_hidraulica"] },
    { id: "arena_parrilla", tipoId: "arena_gruesa", uso: "parrilla", calculo: "parrilla", toma: ["arena_gruesa"] },
    { id: "piedra_parrilla", tipoId: "piedra_partida", uso: "parrilla", calculo: "parrilla", toma: ["piedra_partida"] },
    { id: "hierro_parrilla", tipoId: "hierro_8", uso: "parrilla", calculo: "parrilla", toma: ["hierro_8"] },
    { id: "alambre_parrilla", tipoId: "alambre_negro", uso: "parrilla", calculo: "parrilla", toma: ["alambre_negro"] },
    // Hormigón armado chico (platea, base, mesada): la v1, valores de referencia.
    { id: "cemento_hormigon", tipoId: "cemento_portland", uso: "hormigon", calculo: "hormigon", toma: ["cemento_portland"] },
    { id: "arena_hormigon", tipoId: "arena_gruesa", uso: "hormigon", calculo: "hormigon", toma: ["arena_gruesa"] },
    { id: "piedra_hormigon", tipoId: "piedra_partida", uso: "hormigon", calculo: "hormigon", toma: ["piedra_partida"] },
    { id: "hierro_hormigon", tipoId: "hierro_8", uso: "hormigon", calculo: "hormigon", toma: ["hierro_8"] },
    { id: "alambre_hormigon", tipoId: "alambre_negro", uso: "hormigon", calculo: "hormigon", toma: ["alambre_negro"] },
    // Vigas y columnas de un muro de patio o cerco: criterio de obra.
    { id: "hierro_encadenado", tipoId: "hierro_8", uso: "encadenado", calculo: "encadenado", toma: ["hierro_8"] },
    { id: "estribos_encadenado", tipoId: "hierro_6", uso: "encadenado", calculo: "encadenado", toma: ["hierro_6"] },
    { id: "cemento_encadenado", tipoId: "cemento_portland", uso: "encadenado", calculo: "encadenado", toma: ["cemento_portland"] },
    { id: "arena_encadenado", tipoId: "arena_gruesa", uso: "encadenado", calculo: "encadenado", toma: ["arena_gruesa"] },
    { id: "piedra_encadenado", tipoId: "piedra_partida", uso: "encadenado", calculo: "encadenado", toma: ["piedra_partida"] },
    { id: "alambre_encadenado", tipoId: "alambre_negro", uso: "encadenado", calculo: "encadenado", toma: ["alambre_negro"] },
    // Cableado de un arreglo o un punto nuevo: criterio de obra.
    { id: "cable_1_5", tipoId: "cable_1_5", uso: "cableado", calculo: "cableado", toma: ["cable"] },
    { id: "cable_2_5", tipoId: "cable_2_5", uso: "cableado", calculo: "cableado", toma: ["cable"] },
    { id: "cable_4", tipoId: "cable_4", uso: "cableado", calculo: "cableado", toma: ["cable"] },
    { id: "corrugado", tipoId: "corrugado_3_4", uso: "cableado", calculo: "cableado", toma: ["corrugado_3_4"] }
  ];
  const POR_ID = Object.fromEntries(MATERIALES.map((m) => [m.id, m]));

  function rendimiento(m) {
    if (m.uno) return { valor: 1, unidad: `${TX().tipo(m.tipoId).unidadBase} por ${m.calculo === "metros" ? "m" : "m²"}`, fuente: null, que: "lo que se cubre, más el desperdicio" };
    const rec = M().RECETAS[m.r[0]];
    return rec && rec.rendimientos[m.r[1]];
  }
  function fuente(id) {
    const f = id && M().FUENTES[id];
    return f ? { id, nombre: f.titulo, url: f.url } : null;
  }

  /* Material de una necesidad: el id que dio la etapa 1 o, si no, por el nombre (tipo + uso). */
  function buscarMaterial(nec) {
    const c = nec.cantidad || {};
    if (c.material && POR_ID[c.material]) return { m: POR_ID[c.material], como: "id" };
    const cand = O.normalizar ? O.normalizar.detectarTipo(O.normalizar.normalizarTexto(nec.nombre)) : [];
    const tipoId = cand.length ? cand[0].tipoId : null;
    // Conservador: un material atado a un trabajo (cemento de carpeta) solo se toma si el texto nombra ese trabajo.
    const texto = O.normalizar ? O.normalizar.normalizarTexto(`${nec.nombre} ${nec.motivo || ""} ${(c.datos && c.datos.uso) || ""}`) : "";
    const nombraUso = (m) => O.normalizar.normalizarTexto(m.uso).split(" ").some((w) => w.length > 3 && texto.includes(w));
    const delTipo = MATERIALES.filter((m) => m.tipoId === tipoId);
    const ms = delTipo.filter((m) => !m.uso || m.uso === "tabique" || nombraUso(m));
    return { m: ms.length === 1 ? ms[0] : null, tipoId, ambiguo: delTipo.length > 1 && ms.length !== 1 };
  }

  const num = (v) => (typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(",", ".")) : NaN);
  const pos = (v) => Number.isFinite(num(v)) && num(v) > 0;

  /* Medición: datos tal como los anotó la etapa 1 → m², m o m³, con la cuenta escrita. */
  function medir(calculo, d, opts) {
    d = d || {};
    const L = num(d.largo_m), A = num(d.ancho_m), H = num(d.alto_m);
    const pu = pos(d.puertas) ? num(d.puertas) : 0, ve = pos(d.ventanas) ? num(d.ventanas) : 0;
    const partes = Array.isArray(d.partes) ? d.partes.map((p) => String(p).toLowerCase()) : [];
    const falta = [];
    const faltanDe = (pares) => { const f = pares.filter(([v]) => !pos(v)).map(([, nom]) => nom); if (f.length) falta.push(f.join(", ") + " del ambiente"); return !f.length; };
    const area = () => {
      if (pos(d.superficie_m2)) return { v: num(d.superficie_m2), txt: `${n(num(d.superficie_m2))} m² (dato del cliente)` };
      if (partes.length) {
        let v = 0; const t = [];
        for (const p of partes) {
          if (/pared/.test(p)) {
            if (!faltanDe([[L, "largo"], [A, "ancho"], [H, "alto"]])) continue;
            const bruto = 2 * (L + A) * H, desc = pu * PUERTA_M2 + ve * VENTANA_M2, x = Math.max(0, bruto - desc);
            v += x; t.push(`paredes 2 × (${n(L)} + ${n(A)}) × ${n(H)}${pu ? ` − ${n(pu)} puerta${pu > 1 ? "s" : ""} × 2 m²` : ""}${ve ? ` − ${n(ve)} ventana${ve > 1 ? "s" : ""} × 1,5 m²` : ""} = ${n(x)} m²`);
          } else if (/techo|cielo|piso|terraza/.test(p)) {
            if (!faltanDe([[L, "largo"], [A, "ancho"]])) continue;
            v += L * A; t.push(`${p} ${n(L)} × ${n(A)} = ${n(L * A)} m²`);
          }
        }
        if (!t.length && !falta.length) falta.push("qué partes (paredes, techo, piso)");
        return t.length ? { v, txt: t.join(" + ") + (t.length > 1 ? ` = ${n(v)} m²` : "") } : null;
      }
      if (pos(L) && (pos(A) || pos(H))) { const B = pos(A) ? A : H; return { v: L * B, txt: `${n(L)} × ${n(B)} = ${n(L * B)} m²` }; }
      falta.push("superficie o medidas");
      return null;
    };
    let r = null;
    if (calculo === "pintura" || calculo === "superficie") {
      r = area();
      if (r) r.unidad = "m²";
    } else if (calculo === "metros") {
      if (pos(d.metros)) r = { v: num(d.metros), txt: `${n(num(d.metros))} m (dato del cliente)`, unidad: "m" };
      else if (pos(L) && pos(A)) { const v = Math.max(0, 2 * (L + A) - pu * PUERTA_M); r = { v, txt: `perímetro 2 × (${n(L)} + ${n(A)})${pu ? ` − ${n(pu)} × 0,8 m de puerta` : ""} = ${n(v)} m`, unidad: "m" }; }
      else falta.push("metros o medidas del ambiente");
    } else if (calculo === "volumen") {
      const a = area();
      if (!pos(d.espesor_cm)) falta.push("espesor en cm");
      if (a && pos(d.espesor_cm)) { const e = num(d.espesor_cm) / 100, v = a.v * e; r = { v, txt: `${a.txt} × ${n(e)} m de espesor = ${n(v)} m³`, unidad: "m³", m2: a.v }; }
    }
    if (r && opts && "manos" in opts) {
      const manos = opts.manos != null ? opts.manos : pos(d.manos) ? num(d.manos) : null;
      if (manos == null) { falta.push("cantidad de manos"); return { falta }; }
      r.manos = manos;
    }
    return r && !falta.length ? r : { falta: Array.from(new Set(falta)) };
  }

  /* Cuentas compuestas: datos → { txt, lineas: [{ tipoId, cantidad, formula, fuente }] } o { falta }.
   * muro, parrilla y hormigón usan las recetas de la v1; encadenado y cableado son criterio de obra. */
  const linea = (tipoId, cantidad, formula) => ({ tipoId, cantidad, formula, fuente: null });
  const COMPUESTAS = {
    muro(d) {
      const a = medir("superficie", d);
      if (a.falta) return a;
      const lad = String(d.ladrillo || "").toLowerCase().replace(/\s+/g, "_");
      const m = /^(hueco|comun)_(8|12|15|18|30)$/.exec(lad);
      if (!m || (m[1] === "hueco" && !["8", "12", "18"].includes(m[2])) || (m[1] === "comun" && !["15", "30"].includes(m[2]))) return { falta: ["tipo de ladrillo (hueco del 8, 12 o 18; común de 15 o 30)"] };
      const pu = pos(d.puertas) ? num(d.puertas) : 0, ve = pos(d.ventanas) ? num(d.ventanas) : 0, desc = pu * PUERTA_M2 + ve * VENTANA_M2;
      const s = Math.max(0, a.v - desc);
      const txt = `muro ${a.txt}${desc ? ` − aberturas ${n(desc)} m² = ${n(s)} m²` : ""}, ladrillo ${m[1] === "hueco" ? "hueco del " + m[2] : "común de " + m[2] + " cm"}`;
      const rec = m[1] === "hueco" ? "muro_ladrillo_hueco" : "muro_ladrillo_comun";
      return { txt, lineas: M().RECETAS[rec].calcular({ superficie: s, espesor: m[2] }) };
    },
    parrilla(d) {
      const f = [];
      if (!pos(d.frente_m)) f.push("frente de la parrilla en metros");
      const me = typeof d.mesada === "boolean" ? d.mesada : /^(true|s[ií])$/i.test(String(d.mesada)) ? true : /^(false|no)$/i.test(String(d.mesada)) ? false : null;
      if (me === null) f.push("si lleva mesada");
      if (f.length) return { falta: f };
      const fr = num(d.frente_m);
      return { txt: `parrilla de ${n(fr)} m de frente${me ? ", con mesada de hormigón de " + n(fr + 0.6) + " × 0,6 m" : ", sin mesada"}`, lineas: M().RECETAS.parrilla.calcular({ frente: fr, mesada: me }) };
    },
    hormigon(d) {
      const f = [];
      const L = pos(d.largo_m) ? num(d.largo_m) : null, A = pos(d.ancho_m) ? num(d.ancho_m) : null, S = pos(d.superficie_m2) ? num(d.superficie_m2) : null;
      if (!(L && A) && !S) f.push("largo y ancho");
      if (!pos(d.espesor_cm)) f.push("espesor en cm");
      if (f.length) return { falta: f };
      const [l, a] = L && A ? [L, A] : [S, 1];
      return { txt: `hormigón de ${n(l)} × ${n(a)} m × ${n(num(d.espesor_cm))} cm`, lineas: M().RECETAS.hormigon_armado.calcular({ largo: l, ancho: a, espesor_cm: num(d.espesor_cm) }) };
    },
    encadenado(d) {
      if (!pos(d.metros)) return { falta: ["metros de vigas y columnas"] };
      const L = num(d.metros), sec = /^(\d+)\s*[x×]\s*(\d+)$/.exec(String(d.seccion_cm || "15x20").replace(/\s/g, "")) || [0, 15, 20];
      const a = Number(sec[1]), b = Number(sec[2]), barras = pos(d.barras) ? num(d.barras) : 4;
      const v = L * (a / 100) * (b / 100), estribo = (2 * ((a - 4) + (b - 4))) / 100 + 0.1, nEst = Math.ceil(L / 0.2);
      return {
        txt: `${n(L)} m de viga o columna de ${a} × ${b} cm, ${barras} hierros del 8, estribos del 6 cada 20 cm (criterio de obra)`,
        lineas: [
          linea("hierro_8", barras * L * 1.1, `${barras} hierros × ${n(L)} m × 1,1 (solapes) = ${n(barras * L * 1.1)} m`),
          linea("hierro_6", nEst * estribo, `${nEst} estribos × ${n(estribo)} m = ${n(nEst * estribo)} m`),
          linea("cemento_portland", 350 * v, `${n(L)} m × ${n(a / 100)} × ${n(b / 100)} m = ${n(v)} m³ × 350 kg/m³ = ${n(350 * v)} kg`),
          linea("arena_gruesa", 0.65 * v, `${n(v)} m³ × 0,65 m³ de arena por m³ = ${n(0.65 * v)} m³`),
          linea("piedra_partida", 0.65 * v, `${n(v)} m³ × 0,65 m³ de piedra por m³ = ${n(0.65 * v)} m³`),
          linea("alambre_negro", Math.max(0.5, nEst * 0.01), `${nEst} ataduras × 10 g, mínimo 0,5 kg`)
        ]
      };
    },
    cableado(d, m) {
      if (!pos(d.metros)) return { falta: ["metros de recorrido del cable"] };
      const L = num(d.metros), c = pos(d.conductores) ? num(d.conductores) : 3;
      return {
        txt: `${n(L)} m de recorrido, ${c} conductores (criterio de obra)`,
        lineas: [
          linea("cable", (L + 0.5) * c, `(${n(L)} m + 0,5 m de puntas) × ${c} conductores = ${n((L + 0.5) * c)} m`),
          linea("corrugado_3_4", L, `${n(L)} m de recorrido`)
        ]
      };
    }
  };

  function calcularCompuesta(base, m, c) {
    const r = COMPUESTAS[m.calculo](c.datos || {}, m);
    if (r.falta) return { ...base, estado: "falta_dato", faltan: r.falta, tipoId: m.tipoId, material: m.id };
    const sel = r.lineas.filter((l) => m.toma.includes(l.tipoId));
    if (!sel.length) return { ...base, estado: "no_hace_falta", cantidad: 0, unidad: "", cuenta: `${r.txt}: no lleva este material`, fuente: null, tipoId: m.tipoId, material: m.id };
    const tipoId = sel[0].tipoId === "cable" ? m.tipoId : sel[0].tipoId, t = TX().tipo(tipoId);
    const neto = sel.reduce((a, l) => a + l.cantidad, 0);
    const pasos = [r.txt, ...sel.map((l) => /=/.test(l.formula) ? l.formula : `${l.formula} = ${n(l.cantidad)} ${t.unidadBase}`)];
    if (sel.length > 1) pasos.push(`total ${n(neto)} ${t.unidadBase}`);
    const desp = t.desperdicio || 0;
    const total = final(neto * (1 + desp), t);
    if (desp) pasos.push(`+ ${n(desp * 100)} % de desperdicio = ${n(total)} ${t.unidadBase}`);
    else if (total !== neto) pasos.push(`redondeado = ${n(total)} ${t.unidadBase}`);
    const fid = (sel.find((l) => l.fuente) || {}).fuente;
    return { ...base, estado: "calculada", cantidad: total, unidad: t.unidadBase, neto, desperdicio: desp, cuenta: pasos.join(" · "), fuente: fuente(fid), criterio: !fid, tipoId, material: m.id };
  }

  /* Avisos puntuales: solo para elementos que los ameritan, uno por tema. */
  const AVISOS = [
    { si: (t) => t && t.familia === "Gas", txt: "Gas: la conexión la tiene que hacer un gasista matriculado. Si sentís olor a gas, cerrá la llave general, ventilá y no toques llaves de luz." },
    { si: (t, id) => ["termica_2x20", "disyuntor_2x40", "tablero_8"].includes(id), txt: "Tablero: cortá la luz general antes de abrirlo. Si no tenés experiencia, conviene un electricista matriculado." },
    { si: (t, id) => t && t.rubro === "electricidad" && !["termica_2x20", "disyuntor_2x40", "tablero_8", "lampara_led", "plafon_led"].includes(id), txt: "Electricidad: cortá la térmica del circuito y verificá con un buscapolo que no haya tensión antes de tocar cables." },
    { si: (t, id, x) => /encadenado|hormigon|parrilla/.test(x.material || "") && /hierro/.test(id || ""), txt: "Estructura: las secciones y los hierros son orientativos para un muro de patio, un cerco o una parrilla. Si carga una losa o un techo, o pasa de 3 m de alto, consultá a un ingeniero o arquitecto." },
    { si: (t, id, x) => /parrilla/.test(x.material || "") && /cemento/.test(id || ""), txt: "Parrilla: dejá curar el hormigón y la mampostería al menos 7 días antes de prender fuego." }
  ];
  function avisos(items) {
    const out = [];
    for (const a of AVISOS) if (items.some((x) => x.estado !== "no_hace_falta" && a.si(x.tipoId ? TX().tipo(x.tipoId) : null, x.tipoId, x))) out.push(a.txt);
    return out;
  }

  /* Una necesidad → { estado, cantidad, unidad, cuenta, fuente, tipoId, ... } */
  function calcular(nec) {
    const c = nec.cantidad || {}, base = { nombre: nec.nombre, clase: nec.clase || "material", nota: nec.nota || "" };
    if (c.modo === "fija") {
      const b = buscarMaterial(nec);
      return { ...base, estado: "fija", cantidad: num(c.valor), unidad: c.unidad || "u", cuenta: "cantidad pedida por el cliente", fuente: null, tipoId: b.m ? b.m.tipoId : b.tipoId || null };
    }
    if (c.modo !== "calcular") return { ...base, estado: "falta_dato", faltan: ["cantidad"], tipoId: null };
    const { m, tipoId, ambiguo } = buscarMaterial(nec);
    if (!m) return { ...base, estado: "sin_cuenta", motivo: ambiguo ? "hay más de una cuenta para este material: falta saber para qué trabajo" : "no hay una cuenta con fuente para este material", tipoId: tipoId || null, calculo: c.calculo || null, datos: c.datos || {} };
    if (CALCULOS[m.calculo].compuesta) return calcularCompuesta(base, m, c);
    const t = TX().tipo(m.tipoId), r = rendimiento(m);
    const med = medir(m.calculo, c.datos, m.calculo === "pintura" ? { manos: m.manos != null ? m.manos : undefined } : null);
    if (med.falta) return { ...base, estado: "falta_dato", faltan: med.falta, tipoId: m.tipoId, material: m.id };
    const pasos = [med.txt];
    let neto;
    if (m.uno) { neto = med.v; }
    else if (m.op === "div") { neto = (med.v * med.manos) / r.valor; pasos.push(`${n(med.v)} m² × ${n(med.manos)} mano${med.manos > 1 ? "s" : ""} ÷ ${n(r.valor)} m²/L = ${n(neto)} L`); }
    else {
      const k = r.valor * (m.escala || 1);
      neto = med.v * k;
      if (m.escala) pasos.push(`${n(med.m2)} m² × ${n(num(c.datos.espesor_cm))} cm × ${n(r.valor)} kg por m² y cm = ${n(neto)} kg`);
      else if (m.kgAm3) { const dens = t.equiv.densidad; neto = (med.v * r.valor) / dens; pasos.push(`${n(med.v)} m³ × ${n(r.valor)} kg/m³ ÷ ${n(dens)} kg/m³ = ${n(neto)} m³`); }
      else pasos.push(`${n(med.v)} ${med.unidad} × ${n(r.valor)} ${r.unidad} = ${n(neto)} ${t.unidadBase}`);
    }
    const desp = t.desperdicio || 0;
    const total = final(neto * (1 + desp), t);
    if (desp) pasos.push(`+ ${n(desp * 100)} % de desperdicio = ${n(total)} ${t.unidadBase}`);
    else if (total !== neto) pasos.push(`redondeado = ${n(total)} ${t.unidadBase}`);
    return {
      ...base, estado: "calculada", cantidad: total, unidad: t.unidadBase, neto, desperdicio: desp,
      cuenta: pasos.join(" · "), fuente: fuente(r.fuente), rendimiento: r.que || "", tipoId: m.tipoId, material: m.id
    };
  }

  /* Salida completa de la etapa 1 → { items, faltan, sinCuenta, lista } */
  function calcularTodo(etapa1) {
    const items = ((etapa1 && etapa1.necesidades) || []).map(calcular);
    return {
      items,
      faltan: items.filter((x) => x.estado === "falta_dato").map((x) => ({ nombre: x.nombre, faltan: x.faltan })),
      sinCuenta: items.filter((x) => x.estado === "sin_cuenta"),
      lista: items.filter((x) => x.estado === "calculada" || x.estado === "fija").map((x) => `${n(x.cantidad)} ${x.unidad} de ${x.nombre}`),
      avisos: avisos(items)
    };
  }

  /** Obras con receta: el código sabe todos los materiales que llevan (el cableado no: depende del cable elegido). */
  const OBRAS = ["parrilla", "muro", "hormigon", "encadenado"];
  /** Todos los materiales de una obra → { falta } o { materiales: [{ id, tipoId, nombre, lleva }] } (lleva: false = con estos datos no va). */
  function materialesDe(calculo, datos) {
    const r = COMPUESTAS[calculo](datos || {});
    if (r.falta) return { falta: r.falta };
    return { materiales: MATERIALES.filter((m) => m.calculo === calculo).map((m) => {
      const l = r.lineas.find((x) => m.toma.includes(x.tipoId) && x.cantidad > 0), tipoId = l ? l.tipoId : m.tipoId;
      return { id: m.id, tipoId, nombre: TX().tipo(tipoId).nombre, lleva: !!l };
    }) };
  }

  O.cantidadesV2 = { OBRAS, materialesDe, MATERIALES, CALCULOS, medir, calcular, calcularTodo, buscarMaterial, avisos, formato: n };
})(globalThis.Obrix = globalThis.Obrix || {});

/* ── necesidades/productos.js ── */
/* Obrix v2 · etapa 3 · productos.js
 * Cantidades de la etapa 2 + catálogos de los locales → todos los productos que sirven para cada necesidad,
 * con cuántos envases de cada uno harían falta. No elige, no combina envases y no ordena por precio: eso es
 * del paso siguiente, con las preferencias del cliente. Los locales ya llegan filtrados por la zona del cliente.
 *
 * Cómo encuentra:
 *   1. Mismo tipo de la taxonomía (el que la etapa 2 le puso a la necesidad y el que se le puso al producto al
 *      cargarlo). Un producto de otro tipo no aparece nunca.
 *   2. Dentro del tipo, compara las características que pidió el cliente con las que dice el nombre del
 *      producto: color, terminación, interior o exterior, simple o doble, propiedades (antihongos, antigoteo…),
 *      medidas (cm, mm, pulgadas, amperes, watts), tamaño ("ancha") y marca.
 *      Todo coincide → "coincide". Algo distinto o que el nombre no dice → "a_revisar", con la diferencia escrita.
 *   3. Sin tipo: búsqueda por palabras en el nombre del producto (todas las palabras largas del pedido) → "dudoso".
 *      Solo entre productos estandarizados: los que el local cargó y quedaron "a revisar" no son ofertas todavía.
 *
 * Todo lo que la etapa 4 necesita para decidir queda calculado acá (no decide nada):
 *   - subtotal de cada producto en cada local (envases × precio);
 *   - combinación de envases de la misma línea en un local, si mezclar sale mejor (1 × 20 L + 3 × 4 L);
 *   - resumen por local: qué necesidades cubre y desde cuánto sale todo lo que cubre.
 *
 * Exporta: Obrix.productosV2 = { buscar, buscarUna, leer, comparar, titulo, CARACTERISTICAS }
 */
(function (O) {
  "use strict";
  const U = () => O.unidades, TX = () => O.taxonomia, N = () => O.normalizar;
  const raiz = (w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w);
  const prolijo = (x) => Math.round(x * 1000) / 1000;
  const EPS = 1e-9;

  /* Características que se comparan. En los grupos, dos valores distintos son productos distintos. */
  const CARACTERISTICAS = {
    grupos: {
      color: ["blanco", "negro", "gris", "rojo", "verde", "azul", "celeste", "marron", "amarillo", "naranja", "beige", "transparente", "incoloro", "cedro", "nogal", "roble"],
      terminación: ["mate", "semimate", "satinado", "brillante"],
      ambiente: ["interior", "exterior", "intext"],
      bocas: ["simple", "doble", "triple"]
    },
    // Sinónimos → nombre de la propiedad. Si el cliente la pidió, el producto tiene que decirla.
    propiedades: {
      antihongos: ["antihongo", "antihongos", "fungicida"], antigoteo: ["antigoteo", "antigota", "antigotas"],
      lavable: ["lavable"], antimanchas: ["antimancha", "antimanchas"], antideslizante: ["antideslizante"],
      galvanizado: ["galvanizado", "galvanizada"], inoxidable: ["inoxidable", "inox"], rectificado: ["rectificado"],
      "aprobado para gas": ["aprobada", "aprobado", "homologada", "homologado", "matriculada"]
    },
    // Tamaño dicho en palabras: no se puede comparar con un número, se muestra la medida para que se revise.
    tamanios: ["ancha", "ancho", "angosta", "angosto", "chica", "chico", "grande", "mediana", "mediano"]
  };
  const PROP_DE = {};
  for (const [p, lista] of Object.entries(CARACTERISTICAS.propiedades)) for (const w of lista) PROP_DE[raiz(w)] = p;
  const GRUPO_DE = {};
  for (const [g, lista] of Object.entries(CARACTERISTICAS.grupos)) for (const w of lista) GRUPO_DE[raiz(w)] = g;
  const TAMANIO = new Set(CARACTERISTICAS.tamanios.map(raiz));

  /* Medidas que identifican al producto (no al envase: litros, kilos, m², "x 100" los resuelve la cuenta de envases). */
  const MEDIDAS = [
    { clase: "largo", re: /(\d+(?:\.\d+)?) (cm|mm)\b/g, valor: (m) => Number(m[1]) * (m[2] === "cm" ? 10 : 1), txt: (m) => `${m[1].replace(".", ",")} ${m[2]}` },
    { clase: "pulgadas", re: /(\d+\/\d+|\d+(?:\.\d+)?)(?: pulg\b|(?=\s|$))/g, valor: (m) => frac(m[1]), txt: (m) => `${m[1].replace(".", ",")}"`, solo: (m) => /\//.test(m[1]) || / pulg/.test(m[0]) },
    { clase: "amperes", re: /(\d+) (?:a|amp|ampere|amperes)\b/g, valor: (m) => Number(m[1]), txt: (m) => `${m[1]} A` },
    { clase: "watts", re: /(\d+) w\b/g, valor: (m) => Number(m[1]), txt: (m) => `${m[1]} W` }
  ];
  function frac(s) { const p = s.split("/"); return p.length === 2 ? Number(p[0]) / Number(p[1]) : Number(s); }

  /** Palabras propias de un tipo: no cuentan como característica pedida ("exterior" en látex exterior).
   * Del nombre, todas; de los alias, solo las que no son características ("toma doble" es un alias de
   * tomacorriente, pero "doble" se sigue controlando). */
  const propias = {};
  function palabrasDelTipo(tipoId) {
    if (propias[tipoId]) return propias[tipoId];
    const t = TX().tipo(tipoId), s = new Set();
    if (t) {
      for (const w of N().normalizarTexto(t.nombre).split(" ")) s.add(raiz(w));
      for (const a of t.alias) for (const w of N().normalizarTexto(a).split(" ")) { const r = raiz(w); if (!GRUPO_DE[r] && !PROP_DE[r] && !TAMANIO.has(r)) s.add(r); }
    }
    return (propias[tipoId] = s);
  }

  /** Lee las características de un texto (lo que pidió el cliente o el nombre de un producto). */
  function leer(texto, tipoId) {
    const norm = N().normalizarTexto(texto), ignorar = tipoId ? palabrasDelTipo(tipoId) : new Set();
    const r = { grupos: {}, propiedades: new Set(), tamanio: null, medidas: {}, marca: N().detectarMarca(texto) || null };
    for (const w0 of norm.split(" ")) {
      const w = raiz(w0);
      if (ignorar.has(w)) continue;
      if (GRUPO_DE[w]) (r.grupos[GRUPO_DE[w]] = r.grupos[GRUPO_DE[w]] || new Set()).add(w);
      if (PROP_DE[w]) r.propiedades.add(PROP_DE[w]);
      if (TAMANIO.has(w) && !r.tamanio) r.tamanio = w0;
    }
    for (const M of MEDIDAS) {
      for (const m of norm.matchAll(M.re)) {
        if (M.solo && !M.solo(m)) continue;
        const v = M.valor(m);
        if (v > 0 && !r.medidas[M.clase]) r.medidas[M.clase] = { valor: v, txt: M.txt(m) };
      }
    }
    return r;
  }

  /**
   * Obrix integrado: características de una oferta. Lee el nombre y después pisa con los atributos
   * que cargó el catálogo (color, terminación, uso, medidas), porque son datos revisados.
   */
  const MEDIDA_DE_ATRIBUTO = [["ancho_cm", 10, "cm"], ["diametro_mm", 1, "mm"], ["espesor_mm", 1, "mm"], ["largo_mm", 1, "mm"], ["medida_mm", 1, "mm"]];
  function leerOferta(o, tipoId) {
    const r = leer(o.nombre, tipoId), a = o.atributos || {};
    const grupo = (g, v) => { const w = raiz(N().normalizarTexto(String(v)).split(" ")[0] || ""); if (GRUPO_DE[w] === g) r.grupos[g] = new Set([w]); };
    if (a.color != null) grupo("color", a.color);
    if (a.terminacion != null) grupo("terminación", a.terminacion);
    for (const k of ["ambiente", "uso"]) if (a[k] != null) grupo("ambiente", a[k]);
    for (const [k, f, u] of MEDIDA_DE_ATRIBUTO) {
      const v = Number(a[k]);
      if (v > 0) { r.medidas.largo = { valor: v * f, txt: `${String(v).replace(".", ",")} ${u}` }; break; }
    }
    if (Number(a.potencia_w) > 0) r.medidas.watts = { valor: Number(a.potencia_w), txt: `${a.potencia_w} W` };
    if (o.marca) r.marca = o.marca;
    return r;
  }

  /** Compara lo pedido con un producto → { diferencias: [texto], contradice: bool }. */
  function comparar(pedido, prod) {
    const dif = [];
    let contradice = false;
    for (const [g, vals] of Object.entries(pedido.grupos)) {
      const p = prod.grupos[g];
      // "intext" sirve para interior y para exterior.
      const sirve = p && [...vals].every((v) => p.has(v) || (g === "ambiente" && p.has("intext")));
      if (sirve) continue;
      const pedidoTxt = [...vals].join(" o ");
      if (p) { dif.push(`dice «${[...p].join(", ")}», se pidió «${pedidoTxt}»`); contradice = true; }
      else dif.push(`no dice si es «${pedidoTxt}»`);
    }
    for (const prop of pedido.propiedades) if (!prod.propiedades.has(prop)) dif.push(`no dice «${prop}»`);
    for (const [clase, m] of Object.entries(pedido.medidas)) {
      const p = prod.medidas[clase];
      if (!p) dif.push(`no dice la medida (se pidió ${m.txt})`);
      else if (Math.abs(p.valor - m.valor) > 1e-6) { dif.push(`mide ${p.txt}, se pidió ${m.txt}`); contradice = true; }
    }
    if (pedido.tamanio) {
      const p = prod.medidas.largo || prod.medidas.pulgadas;
      dif.push(p ? `se pidió «${pedido.tamanio}»: mide ${p.txt}` : `se pidió «${pedido.tamanio}»: no dice la medida`);
    }
    if (pedido.marca && prod.marca !== pedido.marca) {
      if (prod.marca) { dif.push(`es ${prod.marca}, se pidió ${pedido.marca}`); contradice = true; }
      else dif.push(`no dice la marca (se pidió ${pedido.marca})`);
    }
    return { diferencias: dif, contradice };
  }

  /** Lo que se leyó del nombre, para mostrarlo: ["mate", "antigoteo", "22 cm"]. */
  function textoDe(r) {
    return [...Object.values(r.grupos).flatMap((v) => [...v].map((w) => (w === "intext" ? "interior y exterior" : w))), ...r.propiedades, ...Object.values(r.medidas).map((m) => m.txt)];
  }

  /** Cantidad pedida → en la unidad base del tipo. Si es un número de envases ("2 bolsas"), lo devuelve como tal. */
  function necesarioBase(item, t) {
    const u = U(), cant = Number(item.cantidad);
    if (!(cant > 0)) return { error: "sin cantidad" };
    const de = u.normalizarUnidad(item.unidad, u.magnitudDe(t.unidadBase)) || (u.UNIDADES[item.unidad] ? item.unidad : null);
    if (de) {
      const v = u.convertir(cant, de, t.unidadBase, t.equiv);
      if (v != null) return { valor: v };
      // "1 u" de algo que se vende por metro, kilo o litro (un rollo de cinta, un tarro): una unidad = un envase, igual que "2 bolsas".
      if (de === "u") return { envases: cant, palabra: cant === 1 ? "unidad" : "unidades" };
      return { error: `no se puede pasar ${item.unidad} a ${t.unidadBase}` };
    }
    return { envases: cant, palabra: String(item.unidad || "") };
  }

  /** Cuántos envases de este producto cubren lo necesario. */
  function envases(nec, tam) {
    if (nec.envases != null) return { packs: Math.ceil(nec.envases - EPS), compra: prolijo(Math.ceil(nec.envases - EPS) * tam), sobrante: null };
    const packs = Math.max(1, Math.ceil(nec.valor / tam - EPS));
    return { packs, compra: prolijo(packs * tam), sobrante: prolijo(Math.max(0, packs * tam - nec.valor)) };
  }

  const RANGO = { coincide: 0, a_revisar: 1, dudoso: 2 };
  function ordenar(productos) {
    const conStock = (p) => (p.locales.some((l) => l.stock) ? 0 : 1);
    return productos.sort((a, b) =>
      RANGO[a.coincidencia] - RANGO[b.coincidencia] || (a.contradice ? 1 : 0) - (b.contradice ? 1 : 0) ||
      a.diferencias.length - b.diferencias.length || conStock(a) - conStock(b) ||
      (a.marca ? 0 : 1) - (b.marca ? 0 : 1) || a.marca.localeCompare(b.marca, "es") || b.tamBase - a.tamBase);
  }

  /** Busca los productos de una necesidad (ítem de la etapa 2 con cantidad). */
  function buscarUna(item, locales) {
    const base = { nombre: item.nombre, cantidad: item.cantidad, unidad: item.unidad, estadoEtapa2: item.estado, tipoId: item.tipoId || null };
    const t = item.tipoId ? TX().tipo(item.tipoId) : null;
    if (!t) return porTexto(base, item, locales);
    const nec = necesarioBase(item, t);
    if (nec.error) return { ...base, estado: "sin_productos", motivo: nec.error, productos: [], combinaciones: [] };
    const pedido = leer(item.nombre, t.id);
    const grupos = new Map();
    let ofertas = 0;
    for (const l of locales || []) for (const o of l.ofertas || []) {
      if (o.tipoId !== t.id) continue;
      const tam = U().convertir(o.cantidad, o.unidad, t.unidadBase, t.equiv);
      if (!(tam > 0)) continue;
      ofertas++;
      const prod = leerOferta(o, t.id), marca = o.marca || prod.marca || "";
      // Mismo producto en varios locales: mismo tipo, marca, envase y características leídas. Sin marca no se junta
      // con productos de marca; los sin marca con el mismo envase y características se muestran juntos.
      const firma = [Object.entries(prod.grupos).map(([g, v]) => g + ":" + [...v].sort().join("+")).sort().join(","),
        [...prod.propiedades].sort().join(","), Object.entries(prod.medidas).map(([c, m]) => c + ":" + m.valor).sort().join(",")].join("|");
      const clave = [marca.toLowerCase(), prolijo(tam), firma].join("#");
      if (!grupos.has(clave)) {
        const { diferencias, contradice } = comparar(pedido, prod);
        grupos.set(clave, {
          nombre: o.nombre, marca, envase: { cantidad: o.cantidad, unidad: o.unidad }, tamBase: prolijo(tam), caracteristicas: textoDe(prod),
          ...envases(nec, tam), coincidencia: diferencias.length ? "a_revisar" : "coincide", diferencias, contradice, locales: [],
          linea: [marca.toLowerCase(), firma].join("#")    // misma línea = mismo producto en otro tamaño
        });
      }
      const g = grupos.get(clave), precio = typeof o.precio === "number" ? o.precio : null;
      g.locales.push({ localId: l.id, local: l.nombre || l.id, ofertaId: o.id, nombre: o.nombre, precio, stock: o.stock !== false, stockSinConfirmar: o.stock == null,
        subtotal: precio != null && g.packs != null ? redondeoPesos(g.packs * precio) : null });
    }
    const productos = ordenar([...grupos.values()]);
    for (const p of productos) p.locales.sort((a, b) => (b.stock ? 1 : 0) - (a.stock ? 1 : 0) || a.local.localeCompare(b.local, "es"));
    const combinaciones = nec.valor != null ? combinar(productos, nec.valor, t) : [];
    return {
      ...base, tipoNombre: t.nombre, unidadBase: t.unidadBase,
      necesario: nec.valor != null ? prolijo(nec.valor) : null, envasesPedidos: nec.envases != null ? nec.envases : null,
      nota: nec.envases != null ? `Se pidieron ${nec.envases} ${nec.palabra}: se muestran ${nec.envases} de cada envase, el tamaño cambia según el producto.` : "",
      estado: productos.length ? "con_productos" : "sin_productos",
      motivo: productos.length ? "" : "ningún local de tu zona lo tiene cargado",
      productos, combinaciones, ofertas, locales: new Set(productos.flatMap((p) => p.locales.map((l) => l.localId))).size
    };
  }

  const redondeoPesos = (x) => Math.round(x * 100) / 100;

  /**
   * Combinación de envases de una misma línea (misma marca y características, distinto tamaño) en un local,
   * con la función de la v1 (O.cubrir.combinarEnvases: la más barata que cubre; empate → menos sobrante).
   * Solo se agrega si mezcla tamaños: si la mejor es de un solo tamaño, ya está entre los productos.
   */
  function combinar(productos, necesario, t) {
    if (!O.cubrir || !O.cubrir.combinarEnvases) return [];
    const porLocalLinea = new Map();
    for (const p of productos) for (const l of p.locales) {
      if (!l.stock || l.precio == null) continue;
      const k = l.localId + "|" + p.linea;
      if (!porLocalLinea.has(k)) porLocalLinea.set(k, { l, p, envases: [] });
      porLocalLinea.get(k).envases.push({ tam: p.tamBase, precio: l.precio, p, l });
    }
    const res = [];
    for (const { l, p, envases: envs } of porLocalLinea.values()) {
      if (new Set(envs.map((e) => e.tam)).size < 2) continue;
      const r = O.cubrir.combinarEnvases(necesario, envs);
      if (!r || r.compra.length < 2) continue;
      res.push({
        localId: l.localId, local: l.local, marca: p.marca, caracteristicas: p.caracteristicas, coincidencia: p.coincidencia, diferencias: p.diferencias, contradice: p.contradice,
        lineas: r.compra.map(({ envase: e, packs }) => ({ ofertaId: e.l.ofertaId, nombre: e.l.nombre, envase: e.p.envase, tamBase: e.tam, packs, precio: e.precio, subtotal: redondeoPesos(packs * e.precio) })),
        compra: prolijo(r.comprado), sobrante: prolijo(Math.max(0, r.comprado - necesario)), subtotal: redondeoPesos(r.costo), unidadBase: t.unidadBase
      });
    }
    return res.sort((a, b) => a.local.localeCompare(b.local, "es") || a.subtotal - b.subtotal);
  }

  /** Título corto de un producto: "Látex exterior · Alba · mate · 20 L". El nombre del tipo solo si no trae medida propia. */
  function titulo(p, tipoNombre) {
    const f = (c, u) => `${String(Math.round(c * 1000) / 1000).replace(".", ",")} ${u}`;
    const partes = [];
    if (tipoNombre && !/\d/.test(tipoNombre)) partes.push(tipoNombre);
    partes.push(p.marca || "sin marca en el nombre", ...(p.caracteristicas || []));
    if (p.envase) partes.push(f(p.envase.cantidad, p.envase.unidad));
    return partes.join(" · ");
  }

  /* Sin tipo: palabras del pedido que aparecen en el nombre del producto. Todo queda "dudoso". */
  const VACIAS = new Set(["de", "del", "la", "el", "los", "las", "para", "con", "sin", "por", "un", "una", "y", "o", "en", "x"]);
  function porTexto(base, item, locales) {
    const pal = N().normalizarTexto(item.nombre).split(" ").map(raiz).filter((w) => w.length >= 3 && !VACIAS.has(w) && !/^\d/.test(w));
    const res = [];
    if (pal.length) for (const l of locales || []) for (const o of l.ofertas || []) {
      const np = new Set(N().normalizarTexto(o.nombre).split(" ").map(raiz));
      const hay = pal.filter((w) => np.has(w));
      // Tienen que estar todas las palabras largas del pedido: "cinta métrica" no es "cinta de papel".
      if (!hay.length || hay.length / pal.length < 0.5 || pal.some((w) => w.length >= 4 && !np.has(w))) continue;
      res.push({ score: hay.length / pal.length, l, o });
    }
    res.sort((a, b) => b.score - a.score);
    // El mismo nombre y marca en varios locales se muestra una vez.
    const vistos = new Map();
    for (const x of res) {
      const k = N().normalizarTexto(x.o.nombre) + "#" + (x.o.marca || "");
      if (vistos.has(k)) vistos.get(k).otros.push(x); else vistos.set(k, { ...x, otros: [] });
    }
    // Envases: solo si el envase está en la misma magnitud que lo pedido (1 u, 2 L…); si no, no se cuenta.
    const deU = U().normalizarUnidad(item.unidad) || (U().UNIDADES[item.unidad] ? item.unidad : null), cant = Number(item.cantidad);
    const productos = [...vistos.values()].slice(0, 8).map(({ l, o, otros }) => {
      const tam = deU ? U().convertir(o.cantidad, o.unidad, deU) : null;
      const packs = tam > 0 && cant > 0 ? Math.max(1, Math.ceil(cant / tam - EPS)) : null;
      return {
        nombre: o.nombre, marca: o.marca || "", envase: { cantidad: o.cantidad, unidad: o.unidad }, tamBase: tam || null, packs,
        compra: packs ? prolijo(packs * tam) : null, sobrante: packs ? prolijo(packs * tam - cant) : null, caracteristicas: [],
        coincidencia: "dudoso", diferencias: [TX().tipo(o.tipoId) ? `no se sabe qué material es: el nombre se parece a lo pedido (${TX().tipo(o.tipoId).nombre.toLowerCase()})` : "no se sabe qué material es: el nombre se parece a lo pedido"], contradice: false,
        locales: [{ l, o }, ...otros].map((x) => { const precio = typeof x.o.precio === "number" ? x.o.precio : null; return { localId: x.l.id, local: x.l.nombre || x.l.id, ofertaId: x.o.id, nombre: x.o.nombre, precio, stock: x.o.stock !== false, stockSinConfirmar: x.o.stock == null, subtotal: precio != null && packs ? redondeoPesos(packs * precio) : null }; })
      };
    });
    return {
      ...base, tipoNombre: null, necesario: null, estado: productos.length ? "sin_tipo" : "sin_productos",
      motivo: productos.length ? "no tiene un tipo estándar: búsqueda por nombre" : "no tiene un tipo estándar y ningún producto se le parece",
      nota: "", productos, combinaciones: [], unidadBase: deU, ofertas: res.length, locales: new Set(productos.flatMap((p) => p.locales.map((l) => l.localId))).size
    };
  }

  /** Mejor forma de comprar una necesidad en un local, para el resumen: la más barata con stock entre las que
   * coinciden; si ninguna coincide, entre las "a revisar". Los "dudoso" no cuentan. */
  function desdeEnLocal(n, localId) {
    const cands = [];
    for (const p of n.productos) for (const l of p.locales) if (l.localId === localId && l.stock && l.subtotal != null && p.coincidencia !== "dudoso") cands.push({ c: p.coincidencia, v: l.subtotal });
    for (const c of n.combinaciones || []) if (c.localId === localId && c.coincidencia !== "dudoso") cands.push({ c: c.coincidencia, v: c.subtotal });
    const ok = cands.filter((x) => x.c === "coincide"), usar = ok.length ? ok : cands;
    return usar.length ? { subtotal: Math.min(...usar.map((x) => x.v)), coincide: ok.length > 0 } : null;
  }

  /** Resumen por local: qué cubre (con stock) y desde cuánto sale todo eso. */
  function resumirLocales(necesidades, locales) {
    const buscables = necesidades.filter((n) => n.productos.length);
    return (locales || []).map((l) => {
      let total = 0;
      const cubre = [], aRevisar = [];
      buscables.forEach((n) => { const d = desdeEnLocal(n, l.id); if (d) { cubre.push(n.nombre); total += d.subtotal; if (!d.coincide) aRevisar.push(n.nombre); } });
      return { localId: l.id, nombre: l.nombre || l.id, direccion: l.direccion || "",
        cubre, de: buscables.length, aRevisar, totalDesde: redondeoPesos(total) };
    }).filter((x) => x.cubre.length).sort((a, b) => b.cubre.length - a.cubre.length || a.nombre.localeCompare(b.nombre, "es"));
  }

  /** Etapa 2 → etapa 3. Solo entran las necesidades con cantidad (fija, calculada o estimada).
   * `locales` ya viene filtrado por la zona del cliente (no hay distancias). */
  function buscar(items, locales) {
    const conCantidad = (items || []).filter((x) => ["fija", "calculada", "estimada"].includes(x.estado) && Number(x.cantidad) > 0);
    const resultado = conCantidad.map((x) => buscarUna(x, locales));
    const resumen = resumirLocales(resultado, locales);
    return {
      necesidades: resultado, locales: resumen,
      omitidas: (items || []).filter((x) => !conCantidad.includes(x)).map((x) => ({ nombre: x.nombre, estado: x.estado })),
      sinProductos: resultado.filter((r) => r.estado === "sin_productos").map((r) => r.nombre)
    };
  }

  O.productosV2 = { buscar, buscarUna, leer, leerOferta, comparar, titulo, CARACTERISTICAS };
})(globalThis.Obrix = globalThis.Obrix || {});

/* ── necesidades/eleccion.js ── */
/* Obrix v2 · etapa 4 · eleccion.js
 * La propuesta de la etapa 3 (todo calculado) → el asistente 4 elige lo mejor para el cliente y le escribe.
 *
 * Quién hace qué:
 * - El ASISTENTE 4 (IA, prompt propio, distinto del chat de la etapa 1) decide: para cada necesidad, qué opción
 *   (producto + local, o combinación de envases en un local). Escribe el mensaje y, si le parece útil, 0 a 2
 *   alternativas. No hace cuentas ni escribe montos: usa marcadores ({total}, {diferencia}, {locales}).
 * - El CÓDIGO no decide: arma los datos (opciones), controla la respuesta (verificar), suma lo elegido (aplicar)
 *   y pone los números en el texto (completar). Si la respuesta no pasa el control, se le pide otra vez con los
 *   errores; si vuelve a fallar, no hay recomendación (la página lo dice y deja reintentar).
 *
 * Exporta: Obrix.eleccionV2 = { indice, datosParaIA, prompt, leer, verificar, aplicar, completar, CRITERIO }
 */
(function (O) {
  "use strict";
  const P = () => O.productosV2;
  const num = (x) => (Math.round(x * 1000) / 1000).toLocaleString("es-AR", { maximumFractionDigits: 3 });
  const pesos = (x) => "$ " + Math.round(x).toLocaleString("es-AR");

  const CRITERIO = [
    "Que tenga todo lo que necesita: cubrir cada necesidad vale más que ahorrar.",
    "Lo que pidió el cliente (su preferencia o lo que pide después) manda sobre lo que sigue. Si eso lo deja sin algo, elegí lo que pidió y avisale qué queda afuera.",
    "Pocas paradas: sumar otro local solo si el ahorro lo justifica. Como referencia, que el ahorro sea al menos el 5 % del total y unos $ 15.000 por cada local de más (el doble si el cliente dijo que no tiene vehículo o que va a pie).",
    "Precio total.",
    "Menos sobrante (por ejemplo, combinar envases para que no sobre pintura)."
  ];

  /* ───────────── Opciones: cada forma de comprar una necesidad, con id corto ───────────── */
  /** Etapa 3 → índice de opciones elegibles (con stock y precio). Ids: N1, N1-1, N1-C1, L1. */
  function indice(e3) {
    const locales = new Map(), opciones = new Map(), necesidades = [];
    const idLocal = (localId, nombre) => {
      if (!locales.has(localId)) {
        const r = (e3.locales || []).find((x) => x.localId === localId);
        locales.set(localId, { id: "L" + (locales.size + 1), localId, nombre: (r && r.nombre) || nombre, direccion: r ? r.direccion : "", resumen: r || null });
      }
      return locales.get(localId).id;
    };
    // Primero los locales del resumen, en su orden (los que cubren más).
    for (const r of e3.locales || []) idLocal(r.localId, r.nombre);
    (e3.necesidades || []).forEach((n, i) => {
      const nid = "N" + (i + 1), ops = [];
      let k = 0, c = 0;
      for (const p of n.productos || []) for (const l of p.locales) {
        if (!l.stock || l.subtotal == null || p.packs == null) continue;
        ops.push({
          id: `${nid}-${++k}`, necesidad: nid, tipo: "producto", localId: l.localId, local: idLocal(l.localId, l.local),
          producto: P().titulo(p, n.tipoNombre), nombreEnLocal: l.nombre, coincidencia: p.coincidencia, diferencias: p.diferencias,
          lineas: [{ ofertaId: l.ofertaId, nombre: l.nombre, envase: p.envase, packs: p.packs, precio: l.precio, subtotal: l.subtotal }],
          compra: p.compra, sobrante: p.sobrante, unidad: n.unidadBase || n.unidad, subtotal: l.subtotal, stockSinConfirmar: !!l.stockSinConfirmar
        });
      }
      for (const cb of n.combinaciones || []) {
        ops.push({
          id: `${nid}-C${++c}`, necesidad: nid, tipo: "combinacion", localId: cb.localId, local: idLocal(cb.localId, cb.local),
          producto: P().titulo({ marca: cb.marca, caracteristicas: cb.caracteristicas }, n.tipoNombre), coincidencia: cb.coincidencia, diferencias: cb.diferencias,
          lineas: cb.lineas, compra: cb.compra, sobrante: cb.sobrante, unidad: cb.unidadBase, subtotal: cb.subtotal
        });
      }
      for (const o of ops) opciones.set(o.id, o);
      const sinStock = (n.productos || []).length > 0 && !ops.length;
      necesidades.push({ id: nid, nombre: n.nombre, cantidad: n.cantidad, unidad: n.unidad, estimada: n.estadoEtapa2 === "estimada", estado: n.estado,
        opciones: ops.map((o) => o.id), motivoSinOpciones: ops.length ? "" : sinStock ? "los locales que lo tienen no tienen stock o precio" : n.motivo || "ningún local lo tiene" });
    });
    return { necesidades, opciones, locales, porId: new Map([...locales.values()].map((l) => [l.id, l])) };
  }

  const envasesTxt = (o) => o.lineas.map((l) => `${l.packs} × ${num(l.envase.cantidad)} ${l.envase.unidad}`).join(" + ");

  /* ───────────── Lo que ve el asistente 4 ───────────── */
  /**
   * ctx = { etapa1: { trabajo, intencion, datos }, cliente: { zona, preferencia }, pedidos: [texto],
   *         anterior: { eleccion, mensaje } }
   */
  function datosParaIA(ix, ctx) {
    const c = ctx || {}, e1 = c.etapa1 || {};
    return {
      trabajo: e1.trabajo || "", intencion: e1.intencion || "", datos_del_cliente: e1.datos || {},
      cliente: { zona: (c.cliente && c.cliente.zona) || "", preferencia: (c.cliente && c.cliente.preferencia) || "" },
      locales: [...ix.locales.values()].filter((l) => l.resumen).map((l) => ({
        id: l.id, nombre: l.nombre.replace(/ \(demo\)$/, ""), cubre: `${l.resumen.cubre.length} de ${l.resumen.de}`,
        todo_lo_que_cubre_desde: l.resumen.totalDesde
      })),
      necesidades: ix.necesidades.map((n) => ({
        id: n.id, nombre: n.nombre, cantidad: `${num(n.cantidad)} ${n.unidad}`, ...(n.estimada ? { cantidad_estimada_por_ia: true } : {}),
        ...(n.opciones.length ? {} : { sin_opciones: n.motivoSinOpciones }),
        opciones: n.opciones.map((id) => {
          const o = ix.opciones.get(id);
          return { id, local: o.local, producto: o.producto, envases: envasesTxt(o), ...(o.sobrante ? { sobra: `${num(o.sobrante)} ${o.unidad}` } : {}),
            coincidencia: o.coincidencia, ...(o.diferencias.length ? { diferencias: o.diferencias } : {}), ...(o.stockSinConfirmar ? { stock: "el local no confirmó stock" } : {}), precio: o.subtotal };
        })
      }))
    };
  }

  function prompt(ix, ctx) {
    const c = ctx || {}, d = datosParaIA(ix, c);
    const anterior = c.anterior && c.anterior.eleccion ? `\nTU RECOMENDACIÓN ANTERIOR: ${c.anterior.eleccion.map((e) => `${e.necesidad}→${e.opcion}`).join(", ")}. Mensaje: «${c.anterior.mensaje || ""}»` : "";
    const pedidos = (c.pedidos || []).length ? `\nLO QUE PIDIÓ EL CLIENTE DESPUÉS (lo último manda): ${c.pedidos.map((p, i) => `${i + 1}. «${p}»`).join(" ")}` : "";
    const errores = (c.errores || []).length ? `\nTU RESPUESTA ANTERIOR NO SE PUDO USAR. Corregí esto: ${c.errores.join(" · ")}` : "";
    return `Sos el asistente que cierra el pedido de Obrix, en Argentina. Otro asistente ya habló con el cliente y entendió qué necesita; el sistema calculó las cantidades y buscó los productos en los locales. Vos no conversaste con el cliente: decidís con estos datos.

TU TRABAJO: para cada necesidad, elegir UNA opción (un producto en un local, o una combinación de envases en un local) que sea lo mejor para el cliente, y escribirle un mensaje corto.

CRITERIO, en este orden:
${CRITERIO.map((x, i) => `${i + 1}. ${x}`).join("\n")}
- Preferí las opciones que "coinciden". Una "a_revisar" solo si no hay otra o si es claramente mejor, y en el mensaje decí qué hay que revisar. Una "dudoso" solo si no hay nada más, avisando que no es seguro que sea lo pedido.
- Si una necesidad no tiene opciones, ponela en "sinElegir" con el motivo.
- Las cantidades no se discuten: ya están calculadas.

NÚMEROS: el sistema suma y pone los montos. NO escribas precios, totales ni ahorros con números. Usá estos marcadores:
- en el mensaje: {total} (total de tu elección), {locales} (cuántos locales);
- en cada alternativa: {total}, {diferencia} (cuánto más o menos sale que tu elección, ya con "más" o "menos"), {locales}.
Podés nombrar cantidades y envases tal como aparecen en los datos. Todos los locales son de la zona del cliente: no hables de distancias.

MENSAJE: en castellano rioplatense, claro, sin vender ni exagerar, 1 a 3 oraciones. Decile dónde está todo o casi todo y qué va aparte o falta. No repitas la lista: el sistema la muestra debajo de tu mensaje.

ALTERNATIVAS (optativas, 0 a 2): solo si hay algo que a este cliente le puede importar de verdad (más barato pero en más locales, todo en un solo local, un producto que coincide mejor, menos sobrante). No las agregues por costumbre ni con frases fijas. Cada una dice qué cambia respecto de tu elección: "cambios" con la nueva opción de cada necesidad que cambia.
${anterior}${pedidos}${errores}

DATOS:
${JSON.stringify(d)}

Respondé SOLO JSON:
{"eleccion":[{"necesidad":"N1","opcion":"N1-2"}],"sinElegir":[{"necesidad":"N3","motivo":"…"}],"mensaje":"…","alternativas":[{"titulo":"…","texto":"…","cambios":[{"necesidad":"N1","opcion":"N1-5"}]}]}`;
  }

  /* ───────────── Respuesta: leer, verificar, aplicar, completar ───────────── */
  const MARCAS = ["total", "diferencia", "locales"];

  function leer(raw) {
    const r = raw && typeof raw === "object" ? raw : {};
    const par = (x) => ({ necesidad: String((x && x.necesidad) || ""), opcion: String((x && x.opcion) || "") });
    const resp = {
      eleccion: Array.isArray(r.eleccion) ? r.eleccion.map(par) : null,
      sinElegir: Array.isArray(r.sinElegir) ? r.sinElegir.map((x) => ({ necesidad: String((x && x.necesidad) || ""), motivo: String((x && x.motivo) || "") })) : [],
      mensaje: typeof r.mensaje === "string" ? r.mensaje.trim() : "",
      alternativas: Array.isArray(r.alternativas) ? r.alternativas.slice(0, 2).map((a) => ({ titulo: String((a && a.titulo) || "").trim(), texto: String((a && a.texto) || "").trim(), cambios: Array.isArray(a && a.cambios) ? a.cambios.map(par) : [] })) : []
    };
    // Una alternativa que no cambia nada de lo elegido sobra: se descarta, sin perder una recomendación válida
    const elegida = new Map((resp.eleccion || []).map((e) => [e.necesidad, e.opcion]));
    resp.alternativas = resp.alternativas.filter((x) => x.cambios.some((c) => elegida.get(c.necesidad) !== c.opcion));
    return resp;
  }

  /** Números que el asistente puede escribir: los de cantidades, envases y sobrantes (no los precios). */
  function numerosPermitidos(ix) {
    const s = new Set();
    const agregar = (t) => { for (const m of String(t).matchAll(/\d+(?:[.,]\d+)*/g)) s.add(normNum(m[0])); };
    for (const n of ix.necesidades) { agregar(n.nombre); agregar(num(n.cantidad)); }
    for (const o of ix.opciones.values()) { agregar(envasesTxt(o)); agregar(o.producto); if (o.sobrante) agregar(num(o.sobrante)); agregar(num(o.compra)); for (const d of o.diferencias) agregar(d); }
    for (const l of ix.locales.values()) agregar(l.nombre);
    return s;
  }
  /** "1.234,5" o "1234.5" → "1234.5"; "2,1" → "2.1". */
  function normNum(t) {
    let x = String(t);
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(x)) x = x.replace(/\./g, "").replace(",", ".");
    else x = x.replace(",", ".");
    return String(Number(x));
  }

  function controlarTexto(texto, donde, permitidos, errores) {
    const sinMarcas = texto.replace(/\{(\w+)\}/g, (m, k) => { if (!MARCAS.includes(k)) errores.push(`${donde}: el marcador {${k}} no existe`); return " "; });
    if (/\$\s*\d/.test(sinMarcas)) errores.push(`${donde}: tiene un monto escrito; usá {total} o {diferencia}`);
    for (const m of sinMarcas.matchAll(/\d+(?:[.,]\d+)*/g)) {
      const v = normNum(m[0]);
      if (Number(v) <= 20 && Number.isInteger(Number(v))) continue;   // conteos chicos: "todo menos 1", "2 locales"
      if (!permitidos.has(v)) errores.push(`${donde}: el número ${m[0]} no está en los datos; los montos los pone el sistema`);
    }
  }

  function verificar(resp, ix) {
    const errores = [];
    if (!resp || !resp.eleccion) return { ok: false, errores: ["falta \"eleccion\""] };
    if (!resp.mensaje) errores.push("falta el mensaje");
    const elegidas = new Map(), permitidos = numerosPermitidos(ix);
    const nec = new Map(ix.necesidades.map((n) => [n.id, n]));
    const controlarPar = (e, donde) => {
      const n = nec.get(e.necesidad), o = ix.opciones.get(e.opcion);
      if (!n) { errores.push(`${donde}: la necesidad ${e.necesidad} no existe`); return false; }
      if (!o || o.necesidad !== n.id) { errores.push(`${donde}: la opción ${e.opcion} no es de ${n.id}`); return false; }
      return true;
    };
    for (const e of resp.eleccion) {
      if (!controlarPar(e, "eleccion")) continue;
      if (elegidas.has(e.necesidad)) errores.push(`eleccion: ${e.necesidad} está dos veces`);
      elegidas.set(e.necesidad, e.opcion);
    }
    const sin = new Map(resp.sinElegir.filter((x) => nec.has(x.necesidad)).map((x) => [x.necesidad, x.motivo]));
    for (const n of ix.necesidades) {
      if (!n.opciones.length || elegidas.has(n.id)) continue;
      if (!sin.has(n.id)) errores.push(`${n.id} (${n.nombre}) tiene opciones y no se eligió ninguna`);
      else if (!sin.get(n.id)) errores.push(`${n.id}: falta el motivo de no elegirla`);
    }
    controlarTexto(resp.mensaje, "mensaje", permitidos, errores);
    resp.alternativas.forEach((a, i) => {
      const donde = `alternativa ${i + 1}`;
      if (!a.cambios.length) errores.push(`${donde}: no tiene cambios`);
      let cambia = false;
      for (const e of a.cambios) if (controlarPar(e, donde) && elegidas.get(e.necesidad) !== e.opcion) cambia = true;
      if (a.cambios.length && !cambia) errores.push(`${donde}: es igual a tu elección`);
      controlarTexto(a.texto + " " + a.titulo, donde, permitidos, errores);
    });
    return { ok: !errores.length, errores };
  }

  /** Elección (pares necesidad→opción) → lista por local con subtotales, total y cantidad de locales. */
  function aplicar(eleccion, ix, cambios) {
    const m = new Map((eleccion || []).map((e) => [e.necesidad, e.opcion]));
    for (const e of cambios || []) m.set(e.necesidad, e.opcion);
    const porLocal = new Map();
    let total = 0;
    for (const n of ix.necesidades) {
      const o = ix.opciones.get(m.get(n.id));
      if (!o) continue;
      if (!porLocal.has(o.localId)) { const l = ix.locales.get(o.localId); porLocal.set(o.localId, { localId: o.localId, local: l.nombre, direccion: l.direccion, items: [], subtotal: 0 }); }
      const g = porLocal.get(o.localId);
      g.items.push({ necesidad: n.id, nombre: n.nombre, cantidad: n.cantidad, unidad: n.unidad, opcion: o.id, producto: o.producto, lineas: o.lineas, envases: envasesTxt(o), sobrante: o.sobrante, unidadOpcion: o.unidad, coincidencia: o.coincidencia, diferencias: o.diferencias, stockSinConfirmar: !!o.stockSinConfirmar, subtotal: o.subtotal });
      g.subtotal = Math.round((g.subtotal + o.subtotal) * 100) / 100;
      total += o.subtotal;
    }
    const grupos = [...porLocal.values()].sort((a, b) => b.items.length - a.items.length);
    return { grupos, total: Math.round(total * 100) / 100, locales: grupos.length,
      sinElegir: ix.necesidades.filter((n) => !m.has(n.id) || !ix.opciones.get(m.get(n.id))).map((n) => n.nombre), eleccion: [...m].map(([necesidad, opcion]) => ({ necesidad, opcion })) };
  }

  /** Pone los números en el texto. base = lista elegida; alt = lista de la alternativa (para {diferencia}). */
  function completar(texto, base, alt) {
    const x = alt || base;
    return String(texto || "").replace(/\{(\w+)\}/g, (m, k) => {
      if (k === "total") return pesos(x.total);
      if (k === "locales") return x.locales === 1 ? "1 local" : `${x.locales} locales`;
      if (k === "diferencia") {
        if (!alt) return "";
        const d = alt.total - base.total;
        return Math.abs(d) < 1 ? "lo mismo" : `${pesos(Math.abs(d))} ${d < 0 ? "menos" : "más"}`;
      }
      return m;
    });
  }

  O.eleccionV2 = { indice, datosParaIA, prompt, leer, verificar, aplicar, completar, CRITERIO };
})(globalThis.Obrix = globalThis.Obrix || {});

/* ── necesidades/conversacion.js ── */
/* Obrix v2 · etapa 1 · conversacion.js
 * Lo que no depende de la pantalla en la etapa 1: el prompt del chat, la limpieza de lo que devuelve la IA,
 * qué falta para cerrar la lista (lo decide el código), la salida hacia la etapa 2, el pedido de estimación
 * de la IA para lo que no tiene cuenta y las conversaciones de ejemplo grabadas.
 * Lo usan la página de necesidades y la consola (y la integración).
 *
 * Turnos: [rol, texto], rol = "hola" (saludo, no va al prompt) | "cli" | "ia" | "nota" (sistema → IA, no la ve el cliente).
 *
 * Exporta: Obrix.conversacionV2 = { SALUDO, INICIOS, EJEMPLOS, vacio, limpiar, limpiarCantidad, unir, pedirLista, pendientes, salida,
 *   armar, completarObras, separarKits, obrasDe, problemas, preguntaPendiente, mensajeCierre, prompt, notaFaltan, promptEstimar, leerEstimacion }
 */
(function (O) {
  "use strict";
  const CV = () => O.cantidadesV2;
  const CALCULOS = () => (CV() ? Object.fromEntries(Object.entries(CV().CALCULOS).map(([k, v]) => [k, v.nombre])) : { pintura: "pintura", superficie: "por m²", metros: "por metro", volumen: "por volumen" });
  const SALUDO = "Hola. Contame qué querés hacer o qué estás buscando.";
  const INICIOS = ["Quiero pintar un cuarto", "¿Qué necesito para pintar el techo?", "Necesito 2 bolsas de cemento"];

  function vacio() { return { intencion: "sin_definir", trabajo: "", elementos: [], obras: [], datos: {}, dudas: [], avisos: [], cerrado: false, opciones: [] }; }

  /* ---------- Validación del estado que devuelve la IA (el código no confía a ciegas) ---------- */
  const ESTADOS = ["confirmado", "propuesto", "descartado"], CLASES = ["material", "herramienta", "insumo"];
  const INTENCIONES = ["trabajo_completo", "parte_de_un_trabajo", "consulta", "sin_definir"];
  const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
  const esObra = (o) => !!o && !!CV() && CV().OBRAS.includes(o.calculo);
  function limpiarCantidad(c) {
    if (!c || typeof c !== "object") return { modo: "a_definir" };
    if (c.modo === "fija") { const v = Number(c.valor); return v > 0 ? { modo: "fija", valor: v, unidad: String(c.unidad || "u") } : { modo: "a_definir" }; }
    if (c.modo === "calcular") {
      const material = CV() && CV().MATERIALES.some((m) => m.id === c.material) ? c.material : null;
      return { modo: "calcular", calculo: CALCULOS()[c.calculo] ? c.calculo : "superficie", material, datos: c.datos && typeof c.datos === "object" && !Array.isArray(c.datos) ? c.datos : {}, faltan: Array.isArray(c.faltan) ? c.faltan.map(String) : [] };
    }
    return { modo: "a_definir" };
  }
  function limpiar(r) {
    const x = r && typeof r === "object" ? r : {};
    const elementos = (Array.isArray(x.elementos) ? x.elementos : []).filter((e) => e && e.nombre).map((e) => ({
      ...(e.id ? { id: String(e.id) } : {}), nombre: String(e.nombre), clase: CLASES.includes(e.clase) ? e.clase : "material",
      estado: ESTADOS.includes(e.estado) ? e.estado : "propuesto", motivo: String(e.motivo || ""),
      nota: String(e.nota || ""), cantidad: limpiarCantidad(e.cantidad)
    }));
    const strs = (a, n) => (Array.isArray(a) ? a : []).map(String).filter(Boolean).slice(0, n);
    return {
      mensaje: String(x.mensaje || ""), opciones: strs(x.opciones, 4),
      intencion: INTENCIONES.includes(x.intencion) ? x.intencion : "sin_definir",
      trabajo: String(x.trabajo || ""), elementos,
      obras: (Array.isArray(x.obras) ? x.obras : []).filter(esObra).map((o) => ({ calculo: o.calculo, datos: esObjeto(o.datos) ? o.datos : {}, ...(o.descartada === true ? { descartada: true } : {}) })),
      datos: x.datos && typeof x.datos === "object" && !Array.isArray(x.datos) ? x.datos : {},
      dudas: strs(x.dudas, 5), avisos: strs(x.avisos, 4), cerrado: x.cerrado === true
    };
  }
  /* ---------- La lista no se pierde: lo que la IA omite sigue como estaba ---------- */
  const palabras = (t) => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/)
    .filter((w) => w && !["de", "del", "para", "el", "la", "los", "las", "con", "y"].includes(w)).map((w) => (w.length > 3 ? w.replace(/(es|s|e)$/, "") : w));
  /**
   * Une la respuesta de la IA con el estado anterior. Un elemento es el mismo si coincide el nombre, o el id y
   * alguna palabra (cambio de nombre: "Rodillo" → "Rodillo de lana"; si no comparten nada, la IA reusó el id).
   * Devuelve { respuesta, omitidos: ids de lo que la IA no mandó y se conservó, sinLista: no mandó la lista }.
   */
  function unir(r, anterior) {
    const x = r && typeof r === "object" ? r : {}, ant = anterior || vacio();
    const previos = (Array.isArray(ant.elementos) ? ant.elementos : []).map((e) => ({ ...e }));
    const llegan = (Array.isArray(x.elementos) ? x.elementos : []).filter((e) => e && e.nombre);
    let ult = previos.reduce((m, e) => Math.max(m, Number(/^e(\d+)$/.exec(e.id || "")?.[1] || 0)), 0);
    for (const e of previos) if (!e.id) e.id = `e${++ult}`;
    const clave = (e) => palabras(e.nombre).join(" "), par = new Map(), usados = new Set();
    const emparejar = (igual) => llegan.forEach((e) => {
      if (par.has(e)) return;
      const p = previos.find((q) => !usados.has(q) && igual(q, e));
      if (p) { par.set(e, p); usados.add(p); }
    });
    emparejar((q, e) => clave(q) === clave(e));
    emparejar((q, e) => q.id === e.id && palabras(q.nombre).some((w) => palabras(e.nombre).includes(w)));
    const deQuien = new Map([...par].map(([e, p]) => [p, e]));
    const conValor = (e) => Object.fromEntries(Object.entries(e).filter(([, v]) => v != null));
    const elementos = previos.map((p) => (deQuien.has(p) ? { ...p, ...conValor(deQuien.get(p)), id: p.id } : p))
      .concat(llegan.filter((e) => !par.has(e)).map((e) => ({ ...e, id: `e${++ult}` })));
    const conDatos = x.datos && typeof x.datos === "object" && Object.keys(x.datos).length;
    // Obras: igual que los elementos, la que no manda sigue; los datos nuevos se suman a los que ya había
    const obrasLlegan = (Array.isArray(x.obras) ? x.obras : []).filter(esObra), obrasPrevias = Array.isArray(ant.obras) ? ant.obras : [];
    const previasDe = (k) => obrasPrevias.filter((o) => o.calculo === k);
    const obras = obrasPrevias.filter((o) => !obrasLlegan.some((q) => q.calculo === o.calculo))
      .concat(obrasLlegan.map((o) => (previasDe(o.calculo).length === 1 && obrasLlegan.filter((q) => q.calculo === o.calculo).length === 1
        ? { ...o, datos: { ...previasDe(o.calculo)[0].datos, ...conValor(esObjeto(o.datos) ? o.datos : {}) } } : o)));
    return {
      respuesta: { ...x, elementos, obras, trabajo: x.trabajo || ant.trabajo, datos: conDatos ? x.datos : ant.datos, intencion: INTENCIONES.includes(x.intencion) ? x.intencion : ant.intencion },
      omitidos: previos.filter((p) => !usados.has(p)).map((p) => p.id),
      sinLista: !Array.isArray(x.elementos) || (!llegan.length && (previos.length > 0 || x.cerrado === true))
    };
  }

  /* ---------- La lista completa de una obra la arma el código, no la memoria de la IA ---------- */
  const SIN_CONFIRMAR = "quedó sin confirmar", NO_LLEVA = "no hace falta en este trabajo";
  const nombreObra = (k) => CV().CALCULOS[k].nombre;
  /** Un elemento que nombra todo junto ("Materiales de construcción", "Mezcla"): no se puede calcular ni buscar. */
  const esGeneral = (e, k) => ["material", "mezcla", "mamposteria"].includes(palabras(e.nombre)[0]) &&
    (e.cantidad.calculo === k || (!e.cantidad.calculo && /construcci|alba|obra|parrilla|muro|pared|hormig|mezcla|mamposter/i.test(e.nombre)));
  /**
   * Las obras del pedido, una por cuenta: las que anotó la IA y, si es un trabajo completo, las que se deducen
   * de sus elementos. Con dos distintas de la misma cuenta (dos muros) no se deduce nada: quedan los elementos.
   */
  function obrasDe(e) {
    if (!CV()) return [];
    const res = [];
    for (const k of CV().OBRAS) {
      const dichas = (e.obras || []).filter((o) => o.calculo === k);
      if (dichas.length > 1 || (dichas[0] && dichas[0].descartada)) continue;
      const els = e.elementos.filter((x) => x.estado !== "descartado" && x.cantidad.modo === "calcular" && x.cantidad.calculo === k);
      const completo = e.intencion === "trabajo_completo" || (e.intencion === "sin_definir" && els.some((x) => esGeneral(x, k)));
      if (!dichas.length && (!els.length || !completo)) continue;
      const datos = {};
      let distintas = false;
      for (const x of els) for (const [c, v] of Object.entries(x.cantidad.datos)) { if (c in datos && JSON.stringify(datos[c]) !== JSON.stringify(v)) distintas = true; datos[c] = v; }
      if (distintas && !dichas.length) continue;
      res.push({ calculo: k, datos: { ...datos, ...(dichas[0] ? dichas[0].datos : {}) }, dicha: !!dichas.length, con: els.length });
    }
    return res;
  }
  /** ¿Este elemento es ese material de la obra? Por id, por tipo o por el nombre a secas ("Ladrillos", "Hierro"). */
  function esMaterial(e, mat, materiales, obras) {
    const id = e.cantidad.material, m = id && CV().MATERIALES.find((x) => x.id === id);
    if (m && m.id === mat.id) return true;
    if (m && obras.some((o) => o.calculo === m.calculo)) return false;   // ya es de esta obra (otro material) o de otra
    const cand = O.normalizar.detectarTipo(O.normalizar.normalizarTexto(e.nombre))[0], w = palabras(e.nombre), suyas = palabras(mat.nombre);
    if (cand && cand.tipoId === mat.tipoId) return true;
    if (w[0] !== suyas[0]) return false;
    if (cand && palabras(O.taxonomia.tipo(cand.tipoId).nombre).slice(1).some((x) => w.includes(x))) return false;   // "Arena fina" no es la gruesa
    return !materiales.some((o) => o !== mat && palabras(o.nombre).some((x) => !suyas.includes(x) && w.includes(x)));
  }
  /**
   * Completa el estado: agrega los materiales que le faltan a cada obra, con los datos de la obra, y saca los
   * elementos generales que reemplazan. Lo que el cliente descartó o pidió con una cantidad propia no se toca.
   */
  function completarObras(e) {
    const obras = obrasDe(e);
    let ult = e.elementos.reduce((m, x) => Math.max(m, Number(/^e(\d+)$/.exec(x.id || "")?.[1] || 0)), 0), elementos = e.elementos.slice();
    for (const o of obras) {
      const r = CV().materialesDe(o.calculo, o.datos);
      if (r.falta) continue;
      const generales = elementos.filter((x) => esGeneral(x, o.calculo));
      if (generales.some((x) => x.estado === "descartado")) continue;   // ya tiene los materiales
      const estado = generales.length ? generales[0].estado : "confirmado", usados = new Set();
      elementos = elementos.filter((x) => !generales.includes(x));
      for (const mat of r.materiales) {
        const cantidad = { modo: "calcular", calculo: o.calculo, material: mat.id, datos: { ...o.datos }, faltan: [] };
        const x = elementos.find((q) => !usados.has(q) && esMaterial(q, mat, r.materiales, obras));
        if (x) {
          usados.add(x);
          const i = elementos.indexOf(x), propia = x.cantidad.modo === "fija" && (x.cantidad.valor > 1 || x.cantidad.unidad !== "u");
          const nuevo = !mat.lleva ? (x.estado === "descartado" || propia ? x : { ...x, estado: "descartado", motivo: NO_LLEVA })
            : { ...x, ...(x.estado === "descartado" && x.motivo === NO_LLEVA ? { estado: "confirmado", motivo: `para ${nombreObra(o.calculo)}` } : {}), cantidad: propia ? x.cantidad : cantidad };
          elementos[i] = nuevo;
          usados.add(nuevo);
        } else if (mat.lleva) {
          const repetido = elementos.some((q) => palabras(q.nombre).join(" ") === palabras(mat.nombre).join(" "));
          const n = { id: `e${++ult}`, nombre: repetido ? `${mat.nombre} (${nombreObra(o.calculo)})` : mat.nombre, clase: "material", estado, motivo: `para ${nombreObra(o.calculo)}`, nota: "", cantidad };
          elementos.push(n);
          usados.add(n);
        }
      }
    }
    return { ...e, elementos };
  }
  /** Obras a las que les falta un dato y que ningún elemento reclama por su cuenta. */
  function obrasIncompletas(e) {
    return obrasDe(e).filter((o) => o.dicha && !o.con).map((o) => ({ nombre: `Materiales de ${nombreObra(o.calculo)}`, faltan: CV().materialesDe(o.calculo, o.datos).falta })).filter((o) => o.faltan);
  }
  /** "Kit de herramientas" → balde, cuchara y nivel, si el elemento o el chat dicen cuáles son. Si no, queda como está. */
  function separarKits(e, turnos) {
    const norm = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const esKit = (x) => /^(kit|set|juego|caja)\b.*\bherramienta|^herramientas?\b/.test(norm(x.nombre));
    if (!e.elementos.some(esKit)) return e;
    const tipoDe = (t) => { const c = O.normalizar.detectarTipo(O.normalizar.normalizarTexto(t))[0]; return c ? c.tipoId : null; };
    const leerLista = (t) => {
      const vistos = new Map();
      for (const parte of String(t || "").replace(/^[^(:]*[(:]/, "").split(/,|;|\/|\s[ye]\s|[().]/)) {
        const nombre = parte.trim().replace(/^(un|una|el|la|los|las)\s+/i, ""), tipo = nombre && nombre.length <= 40 ? tipoDe(nombre) : null;
        if (tipo && O.taxonomia.tipo(tipo).herramienta && !vistos.has(tipo)) vistos.set(tipo, nombre[0].toUpperCase() + nombre.slice(1));
      }
      return [...vistos];
    };
    const delChat = (turnos || []).filter(([r]) => r === "ia").map(([, t]) => /herramientas?[^(:.]*[(:][^).]*/i.exec(t)?.[0]).filter(Boolean).reverse();
    let ult = e.elementos.reduce((m, x) => Math.max(m, Number(/^e(\d+)$/.exec(x.id || "")?.[1] || 0)), 0);
    const estan = new Set(e.elementos.filter((x) => !esKit(x)).map((x) => tipoDe(x.nombre)).filter(Boolean));
    return { ...e, elementos: e.elementos.flatMap((x) => {
      if (!esKit(x)) return [x];
      const lista = [x.nombre, x.nota, x.motivo, ...delChat].map(leerLista).find((l) => l.length > 1);
      if (!lista) return [x];
      return lista.filter(([t]) => !estan.has(t) && estan.add(t)).map(([, nombre]) => ({ ...x, id: `e${++ult}`, nombre, clase: "herramienta", nota: "", cantidad: { modo: "fija", valor: 1, unidad: "u" } }));
    }) };
  }
  /** Respuesta de la IA (ya unida) → estado listo para usar. */
  const armar = (respuesta, turnos) => completarObras(separarKits(limpiar(respuesta), turnos));
  /** Obra que el cliente dijo que quiere hacer y la IA no anotó en ningún lado. null si no hay. */
  function obraSinAnotar(turnos, e) {
    if (e.intencion === "consulta" || e.intencion === "parte_de_un_trabajo") return null;
    const t = turnos.filter(([r]) => r === "cli").map(([, x]) => x).join(". ").toLowerCase();
    const dice = (cosa) => new RegExp(`\\b(hacer|hacerme|construir|levantar|armar)\\s+(?:(?:un|una|el|la|mi|otra|otro)\\s+)?(?:${cosa})\\b(?!\\s+(?:de\\s+(?:hierro|durlock|yeso|madera|chapa)|el[eé]ctrica|a\\s+gas|port[aá]til))`).test(t);
    const k = dice("parrilla") ? "parrilla" : dice("muro|pared|medianera|tapial") && !/durlock|yeso|steel/.test(t) ? "muro" : null;
    return k && !(e.obras || []).some((o) => o.calculo === k) && !e.elementos.some((x) => x.cantidad.calculo === k) ? k : null;
  }
  /** Por qué no se puede cerrar todavía, para volver a pedírselo a la IA. Vacío: se puede. */
  function problemas(turnos, e, omitidos) {
    const k = obraSinAnotar(turnos, e);
    return [...(omitidos.length ? [`en "elementos" faltan: ${omitidos.join(", ")}`] : []),
      ...(k ? [`el cliente quiere hacer una obra (${nombreObra(k)}) y no está en "obras": agregala con los datos que ya dio (si no la va a construir, poné "intencion": "parte_de_un_trabajo")`] : []),
      ...pendientes(e).map((x) => `pusiste "cerrado": true y queda ${x} (resolvelo con lo que ya dijo el cliente; si no lo dijo, preguntáselo y no cierres)`)];
  }
  /** Mensaje al cerrar la lista: lo pone el código, porque la IA promete contactos y pedidos que todavía no existen.
   *  De lo que escribió la IA solo quedan los avisos de seguridad. */
  function mensajeCierre(deLaIA) {
    const avisos = (String(deLaIA).match(/[^.!?\n]+[.!?]*/g) || []).map((x) => x.trim()).filter((x) => /matriculad|olor a gas|cort[aá] la (luz|t[eé]rmica|llave)|ingeniero|arquitecto/i.test(x));
    return ["¡Listo! Esta es tu lista. Revisala y, si está bien, te digo dónde comprar.", ...avisos].join(" ");
  }
  /** Lo que se le pregunta al cliente cuando la IA insiste en cerrar con algo pendiente. */
  function preguntaPendiente(e) {
    const de = (estado) => e.elementos.filter((x) => x.estado === estado), prop = de("propuesto").map((x) => x.nombre.toLowerCase());
    const faltan = de("confirmado").flatMap((x) => (x.cantidad.modo === "a_definir" ? [`cuánto necesitás de ${x.nombre.toLowerCase()}`] : (x.cantidad.faltan || []).map((f) => `${f} (${x.nombre.toLowerCase()})`)));
    const partes = [];
    if (prop.length) partes.push(`¿Sumo a la lista ${prop.join(", ")}, o ya lo tenés?`);
    if (faltan.length || e.dudas.length) partes.push(`Me falta saber: ${[...faltan, ...e.dudas].join("; ")}.`);
    return `Antes de cerrar la lista: ${partes.join(" ") || "contame qué materiales necesitás."}`;
  }
  /** Agregado al prompt para volver a pedir la lista cuando la IA no la mandó, o la cerró incompleta. */
  function pedirLista(raw, motivos) {
    return `

CORRECCIÓN: tu respuesta anterior a esta misma conversación no sirve porque ${motivos.length ? motivos.join("; ") : `no trae la lista en "elementos"`}.
Tu respuesta anterior: ${JSON.stringify(raw)}
Respondé de nuevo el objeto JSON completo, con TODOS los elementos y su estado según lo que dijo el cliente. Si uno ya no va o está repetido, dejalo como "descartado" con el motivo.`;
  }
  /* Lo que falta para que la lista pase a la etapa 2. Lo decide el código, no la IA. */
  function pendientes(e) {
    const p = [];
    const conf = e.elementos.filter((x) => x.estado === "confirmado");
    if (!conf.length && !obrasIncompletas(e).length) p.push("ningún elemento confirmado");
    const prop = e.elementos.filter((x) => x.estado === "propuesto");
    if (prop.length) p.push(prop.length === 1 ? `1 elemento propuesto sin respuesta` : `${prop.length} elementos propuestos sin respuesta`);
    for (const x of conf) {
      if (x.cantidad.modo === "a_definir") p.push(`cantidad de ${x.nombre}`);
      if (x.cantidad.modo === "calcular" && x.cantidad.faltan.length) p.push(`${x.cantidad.faltan.join(", ")} (${x.nombre})`);
    }
    if (e.dudas.length) p.push(e.dudas.length === 1 ? "1 duda abierta" : `${e.dudas.length} dudas abiertas`);
    return p;
  }
  function salida(e) {
    return {
      intencion: e.intencion, trabajo: e.trabajo,
      necesidades: e.elementos.filter((x) => x.estado === "confirmado").map(({ nombre, clase, motivo, nota, cantidad }) => ({ nombre, clase, motivo, nota: nota || undefined, cantidad })),
      obrasIncompletas: obrasIncompletas(e),
      descartados: e.elementos.filter((x) => x.estado === "descartado").map(({ nombre, motivo }) => ({ nombre, motivo })),
      datos: e.datos, avisos: e.avisos, cerrada: e.cerrado && pendientes(e).length === 0
    };
  }

function prompt(turnos, estado) {
  const conv = turnos.filter(([r]) => r === "cli" || r === "ia" || r === "nota").map(([r, t]) => (r === "cli" ? "Cliente: " : r === "nota" ? "Nota del sistema (no la ve el cliente): " : "Asistente: ") + t).join("\n");
  const mats = CV() ? CV().MATERIALES.map((m) => `- ${m.id}: ${O.taxonomia.tipo(m.tipoId).nombre}${m.uso ? " (para " + m.uso + ")" : ""} · cuenta ${m.calculo}`).join("\n") : "";
  const prev = Object.assign({}, estado); delete prev.opciones;
  return `Sos el asistente de Obrix y atendés el PRIMER paso de un pedido de materiales para una obra o un arreglo en una casa, en Argentina. Tu único trabajo en este paso es ENTENDER QUÉ NECESITA EL CLIENTE y cerrar las dudas, hasta tener la lista de elementos (materiales, herramientas e insumos) que busca.

LO QUE NO HACÉS EN ESTE PASO
- No calculás cantidades ni hacés cuentas (litros, kilos, bolsas, m²). Solo juntás los datos que la cuenta va a necesitar.
- No preguntás dónde vive, presupuesto, si prefiere precio o pocas paradas, ni dónde comprar. Eso es de otro paso.
- No recomendás marcas ni precios.

REGLAS
1. Primero entendé la intención: un trabajo completo ("pintar el cuarto"), una parte ("solo el techo") o una consulta puntual ("¿qué rodillo uso para el techo?"). No supongas el trabajo completo: si la intención no está clara, preguntala.
2. Nunca agregues como "confirmado" algo que el cliente no pidió ni aceptó. Lo que suele hacer falta lo agregás como "propuesto" y preguntás si lo tiene o lo necesita. Pasa a "confirmado" solo cuando el cliente lo pide o dice que sí. Si ya lo tiene o no lo quiere, queda "descartado" con el motivo ("ya lo tiene", "no lo necesita").
3. Preguntá solo lo que cambia QUÉ elemento lleva: interior o exterior, sobre qué superficie (yeso, revoque, madera, metal, cerámico), en qué estado (humedad, hongos, descascarado, fisuras, óxido) y qué tiene ya.
4. Medidas: pedilas solo si algún elemento confirmado o propuesto se calcula. Pedí los datos tal como el cliente los sabe y anotalos en "cantidad.datos" de ese elemento, SOLO con estas claves: superficie_m2 (si el cliente da los m²), largo_m, ancho_m, alto_m, partes (lista: "paredes", "techo", "piso"), puertas, ventanas, manos, metros, espesor_cm, ladrillo ("hueco_8", "hueco_12", "hueco_18", "comun_15" o "comun_30"), frente_m, mesada (true o false), seccion_cm (ej. "15x20"), barras, conductores, uso (para qué trabajo: carpeta, contrapiso, revoque grueso, tabique, muro, parrilla…), aproximado (true si es una estimación). Valores en números y en metros ("2,60" → 2.6; "350 cm" → 3.5). Pasar "3 x 4" a largo_m 3 y ancho_m 4 no es una cuenta; multiplicar sí: NO multipliques ni sumes. Si no sabe las medidas, aceptá una estimación ("un cuarto chico, unos 3 × 3") con aproximado: true. En pintura, si no dice las manos, usá 2 y decilo en el resumen.
5. Herramientas, accesorios y lo que el cliente pide por unidad o por bolsa: cantidad "fija" (herramientas: 1 salvo que diga otra cosa). No piden medidas.
6. Si el pedido ya es claro y concreto ("2 bolsas de cemento de 50 kg"), no hagas preguntas de más: armá la lista y pedí confirmación.
7. Una o dos preguntas por turno, cortas, en castellano rioplatense con voseo ("¿tenés…?"). Ofrecé de 2 a 4 respuestas rápidas en "opciones", escritas como las diría el cliente.
8. Si el cliente hace una consulta técnica, respondela en una o dos frases y después preguntá si quiere sumar a la lista lo que mencionaste (como "propuesto").
9. Avisos: los de seguridad de gas, electricidad y estructura los agrega el sistema según los elementos; NO los repitas en "avisos" ni los pongas en cada mensaje. Agregá un aviso solo si surge un riesgo concreto de la conversación (olor a gas, chispas o cables quemados, humedad en el tablero, una pared con fisuras grandes, trabajo en altura). En gas podés armar la lista de piezas, pero decí una sola vez, en el mensaje, que la conexión la hace un gasista matriculado.
10. "dudas": lo que todavía no sabés y cambia la lista. Vacío cuando no queda nada.
11. Cuando no queden dudas ni elementos propuestos sin respuesta, y cada elemento confirmado tenga cantidad fija o sus datos para calcular, mostrá en "mensaje" un resumen corto de la lista y preguntá si está bien. En el resumen nombrá SOLO lo que está en "elementos" (o es de una obra anotada en "obras"): lo que no está ahí no se compra. Poné "cerrado": true SOLO cuando el cliente ya confirmó ese resumen; en ese mensaje decile que ahora puede revisar la lista, sin prometer contacto ni dar el pedido por hecho.
12. Devolvé SIEMPRE en "elementos" la lista completa: todos los del estado anterior (también los descartados), actualizados y cada uno con su mismo "id", aunque no hayan cambiado. No los borres: el que ya no va queda "descartado". Los nuevos van sin "id".
13. Cada elemento es UN solo producto que se pueda comprar. Nunca agrupes: ni "materiales de construcción" ni "kit de herramientas"; poné balde, cuchara y nivel por separado.

REPARACIONES (la mayoría de los clientes hacen arreglos ocasionales, no son profesionales)
- Un arreglo suele ser piezas por unidad: cantidad "fija". No calcules ni pidas medidas de ambientes.
- Pensá qué piezas lleva ese arreglo y preguntá solo el dato que define la pieza correcta: medida de la rosca (1/2" o 3/4"), simple o doble, 10 A o 20 A, amperaje de la térmica que tiene, largo del flexible, si es embutido o a la vista, marca o modelo cuando el repuesto depende de eso (válvula de inodoro, módulo de una línea de llaves).
- Proponé ("propuesto") los insumos chicos que el arreglo necesita (cinta de teflón, sellador para roscas de gas, borne de empalme, cinta aisladora) y las herramientas básicas si no las tiene (destornillador, buscapolo, pinza, llave francesa). No propongas rehacer la instalación.
- Si para el arreglo hay que tender cable o caño, usá la cuenta "cableado" con los metros de recorrido.
- Gas: solo piezas (llave de paso, flexible aprobado, sellador, regulador); nada de cañerías.

TRABAJOS DE ESTRUCTURA
- Si el cliente quiere HACER una parrilla, un muro, una base o platea de hormigón, o vigas y columnas, anotá la obra en "obras" con su cuenta ("parrilla", "muro", "hormigon" o "encadenado") y los datos que vayas sabiendo. El sistema agrega solo a "elementos" todos los materiales de esa obra (ladrillos, cemento, cal, arena…): no los agregues vos. Los vas a ver en el estado anterior; si el cliente ya tiene alguno, ponelo "descartado".
- Si solo quiere comprar una parte (la arena, la parrilla de hierro), no anotes la obra: va como elemento. Si desiste de la obra, mandala con "descartada": true.
- Pared o muro: preguntá largo, alto y tipo de ladrillo; si ya tiene cimiento o base; y si quiere columnas y viga de encadenado (cuenta "encadenado", con los metros totales de vigas y columnas). No supongas revoque ni pintura.
- Parrilla: preguntá el frente en metros y si lleva mesada de hormigón. La parrilla de hierro y el brasero se proponen como piezas "fija".
- Bases, plateas o mesadas de hormigón: largo, ancho y espesor (cuenta "hormigon").

CÁLCULOS QUE HACE EL PASO SIGUIENTE (para saber qué datos juntar en cantidad.datos)
- "pintura": medidas del ambiente o superficie, qué partes (paredes, techo, aberturas) y cantidad de manos.
- "superficie": lo que se pone por m²: pisos, revestimientos, adhesivo, pastina, membrana, enduido, fijador, placas de yeso, nylon.
- "metros": lo que va por metro lineal: zócalo, caños, cables, perfiles.
- "volumen": mezclas de contrapiso, carpeta y revoque (superficie y espesor).
- "muro": ladrillos, cemento y arena de una pared (largo, alto, ladrillo; puertas y ventanas si tiene).
- "parrilla": ladrillos comunes y refractarios, mortero refractario, cemento, cal, arena y, si tiene mesada, piedra, hierro y alambre (frente_m, mesada).
- "hormigon": cemento, arena, piedra, hierro y alambre de una base, platea o mesada (largo, ancho, espesor).
- "encadenado": hierros, estribos y hormigón de vigas y columnas de un muro de patio o cerco (metros; seccion_cm y barras si los dice).
- "cableado": cable y caño corrugado para tender un tramo nuevo (metros de recorrido; conductores, por defecto 3).
Si un elemento no entra en ninguno y no es por unidad, cantidad "a_definir" y preguntá cuánto necesita.

MATERIALES CON CUENTA (poné su id en cantidad.material; si ninguno corresponde, material: null y el paso siguiente lo estima)
${mats}

NOTAS DEL SISTEMA: si en la conversación hay una "Nota del sistema", es el paso de cantidades avisando que le falta un dato. Preguntáselo al cliente con naturalidad, sin mencionar la nota, y no cierres hasta tenerlo.

ESTADO ANTERIOR (lo que ya entendiste; actualizalo):
${JSON.stringify(prev)}

CONVERSACIÓN HASTA AHORA
${conv}

Respondé SOLO un objeto JSON, sin texto alrededor, con esta forma:
{
  "mensaje": "lo que le decís al cliente",
  "opciones": ["respuesta rápida 1", "respuesta rápida 2"],
  "intencion": "trabajo_completo" | "parte_de_un_trabajo" | "consulta" | "sin_definir",
  "trabajo": "resumen de 3 a 8 palabras de lo que busca",
  "elementos": [
    { "id": "el que ya tenía en el estado anterior; si es nuevo, no lo pongas",
      "nombre": "nombre concreto, ej. Látex exterior, Rodillo de lana 22 cm, Espátula ancha",
      "clase": "material" | "herramienta" | "insumo",
      "estado": "confirmado" | "propuesto" | "descartado",
      "motivo": "para qué lo usa, o por qué se descartó",
      "nota": "color, terminación u otro detalle que dijo el cliente, o vacío",
      "cantidad": { "modo": "fija", "valor": 1, "unidad": "u" }
               o { "modo": "calcular", "calculo": "pintura" | "superficie" | "metros" | "volumen" | "muro" | "parrilla" | "hormigon" | "encadenado" | "cableado", "material": "id de la lista o null", "datos": { "largo_m": 3, "ancho_m": 4, "alto_m": 2.6, "partes": ["paredes"], "puertas": 1, "ventanas": 1, "manos": 2 }, "faltan": ["dato que falta"] }
               o { "modo": "a_definir" } }
  ],
  "obras": [ { "calculo": "parrilla", "datos": { "frente_m": 1.5, "mesada": false } } ],
  "datos": { "lo que sabés del lugar y del trabajo": "..." },
  "dudas": [],
  "avisos": [],
  "cerrado": false
}`;
}


  /** Nota que la etapa 2 le manda al chat cuando le falta un dato para calcular. */
  function notaFaltan(faltan) { return "para calcular faltan: " + faltan.map((f) => `${f.faltan.join(", ")} (${f.nombre})`).join("; "); }

  /** Pedido a la IA para estimar lo que no tiene cuenta (queda marcado "estimada por IA, sin fuente"). */
  function promptEstimar(estado, items) {
    return `Estimá cuánto hace falta de cada material para una obra en una casa en Argentina. No hay un rendimiento con fuente: usá el valor típico de las fichas técnicas o de obra; si hay un rango, el que pide más material. Incluí el desperdicio habitual. No elijas envases.
Trabajo: ${estado.trabajo}. Datos del lugar: ${JSON.stringify(estado.datos)}.
Materiales: ${JSON.stringify(items.map((x) => ({ nombre: x.nombre, cuenta: x.calculo, datos: x.datos })))}
Respondé SOLO JSON: {"items":[{"nombre":"igual que arriba","cantidad":número,"unidad":"L|kg|m²|m|m³|u","cuenta":"la cuenta en una línea, con el rendimiento usado","supuestos":["…"]}]}`;
  }
  /** Respuesta de la estimación → { estimados: { nombre: {...} }, descartados: [motivo] }. */
  function leerEstimacion(r, items) {
    const estimados = {}, descartados = [];
    for (const it of (r && Array.isArray(r.items) ? r.items : [])) {
      const x = items.find((i) => i.nombre === it.nombre), q = Number(it.cantidad);
      if (x && q > 0 && Number.isFinite(q)) estimados[x.nombre] = { cantidad: q, unidad: String(it.unidad || ""), cuenta: String(it.cuenta || "estimado por la IA"), supuestos: Array.isArray(it.supuestos) ? it.supuestos.map(String).slice(0, 3) : [], fuente: null };
      else descartados.push(`${it && it.nombre}: ${!x ? "no es uno de los pedidos" : "cantidad inválida"}`);
    }
    return { estimados, descartados };
  }

  /* Conversaciones de ejemplo (grabadas): muestran las etapas funcionando sin IA. */
  const EJEMPLO = [
    ["cli", "Hola, ¿qué necesito para pintar el techo de mi cuarto?"],
    ["ia", "¿Ya tenés la pintura o también la necesitás?", { opciones: ["Ya tengo la pintura", "También necesito pintura", "Solo quería saber qué herramientas"], intencion: "sin_definir", trabajo: "Pintar el techo de un dormitorio", elementos: [], datos: { ambiente: "dormitorio", parte: "techo" }, dudas: ["si ya tiene la pintura"], avisos: [], cerrado: false }],
    ["cli", "Ya tengo la pintura, me falta lo demás"],
    ["ia", "Para el techo se usa rodillo de lana con un palo extensor, bandeja y un pincel para los bordes. ¿Tenés alguno de esos?", { opciones: ["No tengo nada", "Tengo pincel", "Tengo rodillo"], intencion: "parte_de_un_trabajo", trabajo: "Herramientas para pintar el techo de un dormitorio", elementos: [
      el("Látex para cielorraso", "material", "descartado", "ya lo tiene", { modo: "a_definir" }),
      el("Rodillo de lana para techo", "herramienta", "propuesto", "pintar el techo", fija(1)),
      el("Palo extensor para rodillo", "herramienta", "propuesto", "llegar al techo sin escalera", fija(1)),
      el("Bandeja para pintura", "herramienta", "propuesto", "cargar el rodillo", fija(1)),
      el("Pincel", "herramienta", "propuesto", "bordes y esquinas", fija(1))
    ], datos: { ambiente: "dormitorio", parte: "techo", tiene: "la pintura" }, dudas: [], avisos: [], cerrado: false }],
    ["cli", "Tengo pincel. Lo demás no."],
    ["ia", "Entonces te faltan el rodillo, el palo extensor y la bandeja. ¿Querés sumar nylon para cubrir el piso y los muebles, o ya tenés con qué?", { opciones: ["Sumá el nylon", "Ya tengo", "No hace falta"], intencion: "parte_de_un_trabajo", trabajo: "Herramientas para pintar el techo de un dormitorio", elementos: [
      el("Látex para cielorraso", "material", "descartado", "ya lo tiene", { modo: "a_definir" }),
      el("Rodillo de lana para techo", "herramienta", "confirmado", "pintar el techo", fija(1)),
      el("Palo extensor para rodillo", "herramienta", "confirmado", "llegar al techo sin escalera", fija(1)),
      el("Bandeja para pintura", "herramienta", "confirmado", "cargar el rodillo", fija(1)),
      el("Pincel", "herramienta", "descartado", "ya lo tiene", fija(1)),
      el("Nylon cobertor", "insumo", "propuesto", "cubrir piso y muebles", { modo: "calcular", calculo: "superficie", datos: {}, faltan: ["medidas del cuarto"] })
    ], datos: { ambiente: "dormitorio", parte: "techo", tiene: "la pintura y un pincel" }, dudas: [], avisos: [], cerrado: false }],
    ["cli", "Ya tengo"],
    ["ia", "Listo. Tu lista: 1 rodillo de lana para techo, 1 palo extensor y 1 bandeja. ¿Está bien así?", { opciones: ["Sí, está bien", "Quiero cambiar algo"], intencion: "parte_de_un_trabajo", trabajo: "Herramientas para pintar el techo de un dormitorio", elementos: [
      el("Látex para cielorraso", "material", "descartado", "ya lo tiene", { modo: "a_definir" }),
      el("Rodillo de lana para techo", "herramienta", "confirmado", "pintar el techo", fija(1)),
      el("Palo extensor para rodillo", "herramienta", "confirmado", "llegar al techo sin escalera", fija(1)),
      el("Bandeja para pintura", "herramienta", "confirmado", "cargar el rodillo", fija(1)),
      el("Pincel", "herramienta", "descartado", "ya lo tiene", fija(1)),
      el("Nylon cobertor", "insumo", "descartado", "ya tiene con qué cubrir", { modo: "a_definir" })
    ], datos: { ambiente: "dormitorio", parte: "techo", tiene: "la pintura, un pincel y con qué cubrir" }, dudas: [], avisos: [], cerrado: false }],
    ["cli", "Sí, está bien"],
    ["ia", "Perfecto, la lista queda cerrada. Sigue la búsqueda de productos.", null]
  ];
  function el(nombre, clase, estado, motivo, cantidad) { return { nombre, clase, estado, motivo, cantidad, nota: "" }; }
  function fija(v) { return { modo: "fija", valor: v, unidad: "u" }; }
  const PAREDES = { largo_m: 3, ancho_m: 4, alto_m: 2.6, partes: ["paredes"], puertas: 1, ventanas: 1, manos: 2 };
  const latex = (estado, datos, faltan) => el("Látex interior", "material", estado, "paredes del cuarto", { modo: "calcular", calculo: "pintura", material: "latex_interior", datos, faltan });
  const EJEMPLO2 = [
    ["cli", "Quiero pintar las paredes de mi cuarto"],
    ["ia", "Dale. ¿Necesitás la pintura y las herramientas, o ya tenés algo? ¿Las paredes están sanas o tienen humedad, manchas o fisuras?", { intencion: "trabajo_completo", trabajo: "Pintar las paredes de un dormitorio", elementos: [
      latex("propuesto", { partes: ["paredes"] }, ["medidas del cuarto", "puertas y ventanas"]),
      el("Rodillo de lana", "herramienta", "propuesto", "aplicar el látex", fija(1)),
      el("Pincel", "herramienta", "propuesto", "bordes y esquinas", fija(1)),
      el("Bandeja para pintura", "herramienta", "propuesto", "cargar el rodillo", fija(1))
    ], datos: { ambiente: "dormitorio" }, dudas: ["qué tiene ya", "estado de las paredes"], avisos: [] }],
    ["cli", "Tengo rodillo y pincel. Las paredes están bien."],
    ["ia", "Entonces te faltan el látex y la bandeja. ¿Cuánto mide el cuarto (largo, ancho y alto) y cuántas puertas y ventanas tiene?", { intencion: "trabajo_completo", trabajo: "Pintar las paredes de un dormitorio", elementos: [
      latex("confirmado", { partes: ["paredes"], manos: 2 }, ["medidas del cuarto", "puertas y ventanas"]),
      el("Rodillo de lana", "herramienta", "descartado", "ya lo tiene", fija(1)),
      el("Pincel", "herramienta", "descartado", "ya lo tiene", fija(1)),
      el("Bandeja para pintura", "herramienta", "propuesto", "cargar el rodillo", fija(1))
    ], datos: { ambiente: "dormitorio", estado: "paredes sanas" }, dudas: [], avisos: [] }],
    ["cli", "3 x 4, 2,60 de alto, una puerta y una ventana. La bandeja sí."],
    ["ia", "Listo: látex interior a 2 manos para las paredes de un cuarto de 3 × 4 × 2,60 con una puerta y una ventana, y 1 bandeja. ¿Está bien así?", { intencion: "trabajo_completo", trabajo: "Pintar las paredes de un dormitorio", elementos: [
      latex("confirmado", PAREDES, []),
      el("Rodillo de lana", "herramienta", "descartado", "ya lo tiene", fija(1)),
      el("Pincel", "herramienta", "descartado", "ya lo tiene", fija(1)),
      el("Bandeja para pintura", "herramienta", "confirmado", "cargar el rodillo", fija(1))
    ], datos: { ambiente: "dormitorio", estado: "paredes sanas" }, dudas: [], avisos: [] }],
    ["cli", "Sí"],
    ["ia", "Perfecto, la lista queda cerrada.", null]
  ];
  // el último turno de cada ejemplo repite el estado anterior, cerrado
  for (const E of [EJEMPLO, EJEMPLO2]) E[E.length - 1][2] = Object.assign({}, E[E.length - 3][2], { opciones: [], cerrado: true });
  const EJEMPLOS = { techo: EJEMPLO, cuarto: EJEMPLO2 };

  O.conversacionV2 = { SALUDO, INICIOS, EJEMPLOS, vacio, limpiar, limpiarCantidad, unir, armar, completarObras, separarKits, obrasDe, problemas, preguntaPendiente, mensajeCierre, SIN_CONFIRMAR, pedirLista, pendientes, salida, prompt, notaFaltan, promptEstimar, leerEstimacion };
})(globalThis.Obrix = globalThis.Obrix || {});

/* ── necesidades/flujo.js ── */
/* Obrix v2 · flujo.js
 * El recorrido completo de un pedido, sin pantalla: etapa 1 (chat con IA) → etapa 2 (cantidades, código) →
 * etapa 3 (productos, código) → confirmar → etapa 4 (recomendación, asistente 4). Es la pieza para integrar:
 * la pantalla solo llama a sus métodos y dibuja su estado.
 *
 * Cada paso deja un evento en `sesion.eventos` con lo que entró y lo que salió, para depurar:
 *   { n, t, etapa: 1..4, tipo: "entrada" | "salida" | "control" | "nota" | "error", titulo, resumen, datos, ms }
 *
 * Uso:
 *   const f = Obrix.flujoV2.crear({ sample: () => Promise<sample|null>, locales, alCambiar: (sesion) => {} });
 *   f.enviar("Quiero pintar un cuarto");      // chat (o, con la recomendación hecha, "pedir otra cosa")
 *   f.confirmar("Baradero", "no tengo auto");   // zona del perfil del cliente: solo entran locales de esa zona
 *   f.usarAlternativa(0); f.cargarEjemplo("cuarto"); f.nueva();
 *
 * Fases: "charla" → "confirmar" (lista cerrada; el cliente confirma con su zona) → "recomendando" → "recomendado".
 * Sin coordenadas ni distancias: un local entra si su zona es la del cliente (comparación exacta del texto).
 */
(function (O) {
  "use strict";
  const C = () => O.conversacionV2, CV = () => O.cantidadesV2, PV = () => O.productosV2, EV = () => O.eleccionV2;
  const copia = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
  const ahora = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

  function crear(opts) {
    const o = opts || {};
    let todos = o.locales || [];
    /** Los locales de la zona del cliente (sin zona confirmada: ninguno). */
    const locales = () => (s.zona ? todos.filter((l) => l.zona === s.zona) : []);
    let ctrl = null, n = 0;
    const s = {};

    function reiniciar(ejemplo) {
      if (ctrl) ctrl.abort();
      ctrl = null;
      Object.assign(s, {
        turnos: ejemplo ? [] : [["hola", C().SALUDO]], estado: C().vacio(), ocupado: false, ejemplo: !!ejemplo,
        devuelto: false, estimados: {}, fase: "charla", zona: s.zona || "", preferencia: s.preferencia || "",
        e2: null, e3: null, e4: { resp: null, usada: null, pedidos: [], error: "", mensajeFinal: "", firma: "" },
        eventos: [], ultimo: {}
      });
    }
    const avisar = () => { if (o.alCambiar) o.alCambiar(s); };
    function registrar(etapa, tipo, titulo, datos, extra) {
      const ev = { n: ++n, t: new Date().toISOString(), etapa, tipo, titulo, datos: copia(datos), ...(extra || {}) };
      s.eventos.push(ev);
      s.ultimo["e" + etapa] = s.ultimo["e" + etapa] || {};
      s.ultimo["e" + etapa][tipo] = ev;
      avisar();
      return ev;
    }
    async function pedirIA(etapa, titulo, prompt, yo) {
      const sample = o.sample ? await o.sample() : null;
      if (yo !== s.vuelta) throw { name: "AbortError" };
      if (!sample) throw { code: "sin_ia", message: "La IA no está disponible en esta vista (abrí la página en claude.ai)." };
      registrar(etapa, "entrada", titulo + " · prompt", prompt, { resumen: `${prompt.length.toLocaleString("es-AR")} caracteres` });
      if (ctrl) ctrl.abort();
      ctrl = new AbortController();
      const t0 = ahora();
      const raw = await sample.json(prompt, { signal: ctrl.signal, cache: false });
      if (yo !== s.vuelta) throw { name: "AbortError" };
      registrar(etapa, "salida", titulo + " · respuesta de la IA", raw, { ms: Math.round(ahora() - t0) });
      return raw;
    }
    const msgError = (err) => (err && err.code === "rate_limited" ? "Demasiados pedidos seguidos: esperá un momento." : err && err.code === "not_granted" ? "No hay permiso para usar la IA en esta página." : (err && err.message) || "La IA no respondió bien.");

    /* ───────── Etapa 1 ───────── */
    async function turnoIA(yo) {
      const prompt = C().prompt(s.turnos, s.estado), previos = s.estado.elementos || [];
      const raw = await pedirIA(1, "Chat", prompt, yo);
      let u = C().unir(raw, s.estado);
      const nombres = (x) => x.respuesta.elementos.filter((e) => x.omitidos.includes(e.id)).map((e) => e.nombre);
      const cierra = (x) => x.respuesta.cerrado === true;
      const revisar = (x) => (cierra(x) ? C().problemas(s.turnos, C().armar(x.respuesta, s.turnos), nombres(x)) : []);
      // Sin la lista, o cerrándola con algo pendiente, no se sigue a ciegas: se pide una vez más
      let motivos = revisar(u);
      if (u.sinLista || motivos.length) {
        registrar(1, "control", "La IA no mandó la lista completa: se vuelve a pedir", { motivos }, { resumen: motivos.join(" · ") || "sin lista" });
        try {
          const u2 = C().unir(await pedirIA(1, "Chat · lista completa", prompt + C().pedirLista(raw, u.sinLista ? [] : motivos), yo), s.estado), m2 = revisar(u2);
          if (!u2.sinLista && (u.sinLista || m2.length <= motivos.length)) { u = u2; motivos = m2; }
        } catch (err) {
          if (yo !== s.vuelta || (err && err.name === "AbortError")) throw err;   // si solo falló el segundo pedido, vale el primero
        }
        if (u.sinLista && cierra(u)) throw { code: "ia_invalida", message: "No pude terminar de armar tu lista. Escribime de nuevo tu último mensaje: lo que ya hablamos no se perdió." };
      }
      if (u.omitidos.length) {
        // Al cerrar, una propuesta que nadie respondió no se compra ni traba la lista; lo que es de la obra, sí va
        if (cierra(u)) {
          const obras = C().obrasDe(C().limpiar(u.respuesta)).map((x) => x.calculo);
          for (const e of u.respuesta.elementos) if (u.omitidos.includes(e.id) && e.estado === "propuesto")
            Object.assign(e, obras.includes(e.cantidad && e.cantidad.calculo) ? { estado: "confirmado" } : { estado: "descartado", motivo: C().SIN_CONFIRMAR });
        }
        registrar(1, "control", "La IA omitió elementos: se conservan", { conservados: nombres(u) }, { resumen: `${u.omitidos.length} de ${previos.length}: ${nombres(u).join(", ")}` });
      }
      const limpio = C().armar(u.respuesta, s.turnos);
      const agregados = limpio.elementos.filter((e) => !u.respuesta.elementos.some((x) => x.id === e.id)).map((e) => e.nombre);
      if (agregados.length) registrar(1, "control", "El código completó la lista", { agregados }, { resumen: agregados.join(", ") });
      if (limpio.cerrado && C().pendientes(limpio).length) { limpio.cerrado = false; limpio.opciones = []; limpio.mensaje = C().preguntaPendiente(limpio); }
      s.estado = limpio;
      const sal = C().salida(limpio);
      if (sal.cerrada) limpio.mensaje = C().mensajeCierre(limpio.mensaje);
      // Si a la cuenta le falta un dato, enseguida se le pregunta al cliente: no se le dice que ya está
      if (!sal.cerrada || s.devuelto || !etapa2(false).faltan.length) s.turnos.push(["ia", limpio.mensaje || "(sin respuesta)"]);
      const pend = C().pendientes(limpio);
      registrar(1, "control", "Estado limpio y qué falta", { estado: limpio, pendientes: pend, cerrada: sal.cerrada },
        { resumen: sal.cerrada ? "lista cerrada" : limpio.cerrado ? `la IA cerró, pero falta: ${pend.join(", ")}` : pend.length ? `falta: ${pend.join(", ")}` : "abierta" });
    }

    /* ───────── Etapa 2 ───────── */
    function etapa2(registrarla) {
      const entrada = C().salida(s.estado);
      const r = CV().calcularTodo(entrada);
      for (const o of entrada.obrasIncompletas) { r.items.push({ ...o, clase: "material", nota: "", estado: "falta_dato", tipoId: null }); r.faltan.push(o); }
      r.items = r.items.map((x) => (x.estado === "sin_cuenta" && s.estimados[x.nombre] ? { ...x, ...s.estimados[x.nombre], estado: "estimada" } : x));
      s.e2 = r;
      if (registrarla) {
        registrar(2, "entrada", "Cantidades · salida de la etapa 1", entrada, { resumen: `${entrada.necesidades.length} necesidades confirmadas` });
        registrar(2, "salida", "Cantidades", r, { resumen: r.lista.length ? r.lista.join(" · ") : "sin cantidades" + (r.faltan.length ? ` · faltan datos en ${r.faltan.length}` : "") });
      }
      return r;
    }

    /* ───────── Etapa 3 ───────── */
    function etapa3(registrarla) {
      const items = (s.e2 || etapa2(false)).items, ls = locales();
      const entrada = { items, zona: s.zona || null, locales: `${ls.length} de ${todos.length} locales (${ls.reduce((a, l) => a + (l.ofertas || []).length, 0)} productos)` };
      const r = PV().buscar(items, ls);
      s.e3 = r;
      if (registrarla) {
        registrar(3, "entrada", "Productos · cantidades" + (s.zona ? " y zona" : ""), entrada, { resumen: `${items.length} ítems${s.zona ? " · " + s.zona : " · sin zona"}` });
        registrar(3, "salida", "Propuesta de productos", r, { resumen: r.necesidades.map((x) => `${x.nombre}: ${x.productos.length} productos${(x.combinaciones || []).length ? `, ${x.combinaciones.length} combinaciones` : ""}`).join(" · ") + ` · ${r.locales.length} locales cubren algo` });
      }
      return r;
    }

    async function alCerrar(yo) {
      if (!C().salida(s.estado).cerrada) return;
      const r = etapa2(true);
      if (r.faltan.length && !s.devuelto) {
        s.devuelto = true;
        const nota = C().notaFaltan(r.faltan);
        s.turnos.push(["nota", nota]);
        registrar(2, "nota", "Vuelve al chat: falta un dato", { nota, faltan: r.faltan }, { resumen: nota });
        s.estado.cerrado = false;
        await turnoIA(yo);
        return alCerrar(yo);
      }
      s.devuelto = false;
      const sin = r.sinCuenta.filter((x) => !s.estimados[x.nombre]);
      if (sin.length) {
        const raw = await pedirIA(2, "Estimación de lo que no tiene cuenta", C().promptEstimar(s.estado, sin), yo);
        const le = C().leerEstimacion(raw, sin);
        Object.assign(s.estimados, le.estimados);
        registrar(2, "control", "Estimaciones aceptadas", le, { resumen: `${Object.keys(le.estimados).length} aceptadas${le.descartados.length ? ", " + le.descartados.length + " descartadas" : ""}` });
        etapa2(true);
      }
      etapa3(true);
      s.fase = "confirmar";   // la recomendación espera a que el cliente confirme (con sesión y zona)
    }

    /* ───────── Etapa 4 ───────── */
    function contexto4() {
      const s1 = C().salida(s.estado), e = s.e4;
      return { etapa1: { trabajo: s1.trabajo, intencion: s1.intencion, datos: s1.datos }, cliente: { zona: s.zona, preferencia: s.preferencia },
        pedidos: e.pedidos, anterior: e.resp ? { eleccion: e.resp.eleccion, mensaje: e.resp.mensaje } : null };
    }
    async function recomendar(yo, pedido) {
      const e = s.e4, e3 = s.e3 || etapa3(true), ix = EV().indice(e3);
      if (!ix.necesidades.some((x) => x.opciones.length)) {
        e.error = `Ningún local de ${s.zona || "tu zona"} tiene lo que necesitás.`; s.fase = "confirmar";   // puede elegir otra zona o cambiar la lista
        registrar(4, "error", "Sin opciones", { necesidades: ix.necesidades }, { resumen: e.error }); return;
      }
      if (pedido) e.pedidos.push(pedido);
      s.fase = "recomendando"; e.error = ""; avisar();
      let errores = [];
      try {
        for (let intento = 1; intento <= 2; intento++) {
          const ctx = { ...contexto4(), errores };
          if (intento === 1) registrar(4, "entrada", "Datos para el asistente 4", EV().datosParaIA(ix, ctx), { resumen: `${ix.necesidades.length} necesidades · ${ix.opciones.size} opciones · ${ix.locales.size} locales` });
          const raw = await pedirIA(4, `Asistente 4 · intento ${intento}`, EV().prompt(ix, ctx), yo);
          const resp = EV().leer(raw), v = EV().verificar(resp, ix);
          registrar(4, "control", `Control de la respuesta · intento ${intento}`, v, { resumen: v.ok ? "pasa" : `${v.errores.length} errores: ${v.errores.slice(0, 2).join(" · ")}` });
          if (v.ok) {
            const lista = EV().aplicar(resp.eleccion, ix);
            e.resp = resp; e.usada = null; e.firma = JSON.stringify(s.e2 && s.e2.lista);
            e.mensajeFinal = EV().completar(resp.mensaje, lista);
            s.fase = "recomendado";
            registrar(4, "salida", "Recomendación final (con los números del código)", { mensaje: e.mensajeFinal, lista,
              alternativas: resp.alternativas.map((a) => ({ titulo: a.titulo, texto: EV().completar(a.texto, lista, EV().aplicar(resp.eleccion, ix, a.cambios)), cambios: a.cambios })) },
              { resumen: `${lista.locales} local${lista.locales > 1 ? "es" : ""} · total $ ${Math.round(lista.total).toLocaleString("es-AR")} · ${resp.alternativas.length} alternativas` });
            return;
          }
          errores = v.errores;
        }
        throw { message: "El asistente respondió dos veces algo que no pasó el control." };
      } catch (err) {
        if (err && err.name === "AbortError") throw err;
        if (pedido) e.pedidos.pop();
        e.error = msgError(err);
        s.fase = e.resp ? "recomendado" : "confirmar";
        registrar(4, "error", "Sin recomendación", { error: e.error, errores }, { resumen: e.error });
      }
    }

    /* ───────── Lo que llama la pantalla ───────── */
    async function correr(fn) {
      const yo = (s.vuelta = {});
      s.ocupado = true; avisar();
      try { await fn(yo); }
      catch (err) {
        if (yo !== s.vuelta || (err && err.name === "AbortError")) return;
        const m = msgError(err);
        s.turnos.push(["sis", m]);
        registrar(s.fase === "charla" ? 1 : 4, "error", "Error", { error: m, codigo: err && err.code }, { resumen: m });
      }
      if (yo === s.vuelta) { s.ocupado = false; avisar(); }
    }
    function enviar(texto) {
      texto = String(texto || "").trim();
      if (!texto || s.ocupado) return Promise.resolve();
      if (s.ejemplo && !s.e4.resp) reiniciar(false);   // en un ejemplo sin recomendación, escribir arranca una conversación propia
      if (s.fase === "recomendado" || (s.fase === "confirmar" && s.e4.resp)) {   // con la recomendación hecha: pedir otra cosa
        s.turnos.push(["cli", texto]);
        return correr((yo) => recomendar(yo, texto));
      }
      if (s.fase !== "charla") { s.fase = "charla"; s.e4 = { resp: null, usada: null, pedidos: [], error: "", mensajeFinal: "", firma: "" }; }
      s.turnos.push(["cli", texto]);
      return correr(async (yo) => { await turnoIA(yo); await alCerrar(yo); });
    }
    /** El cliente confirma que quiere la recomendación, con la zona de su perfil: solo entran locales de esa zona. */
    function confirmar(zona, preferencia) {
      zona = String(zona || "").trim();
      if (!zona || s.ocupado) return Promise.resolve();
      s.zona = zona;
      if (preferencia != null) s.preferencia = String(preferencia).trim();
      registrar(4, "entrada", "El cliente confirma", { zona: s.zona, preferencia: s.preferencia }, { resumen: s.zona + (s.preferencia ? ` · «${s.preferencia}»` : "") });
      s.e4 = { resp: null, usada: null, pedidos: [], error: "", mensajeFinal: "", firma: "" };
      return correr(async (yo) => {
        if (o.cargarLocales) {   // Obrix integrado: el catálogo se carga aparte; recién acá hace falta
          const ls = await o.cargarLocales();
          if (yo !== s.vuelta) return;
          todos = ls || [];
        }
        etapa3(true);
        await recomendar(yo);
      });
    }
    function reintentar() { return correr((yo) => recomendar(yo)); }
    function usarAlternativa(i) {
      s.e4.usada = i == null ? null : Number(i);
      const v = vista();
      registrar(4, "nota", s.e4.usada == null ? "El cliente vuelve a la recomendación" : "El cliente usa una alternativa", v && { alternativa: v.altTitulo || null, lista: v.lista },
        { resumen: v ? `${v.lista.locales} local${v.lista.locales > 1 ? "es" : ""} · total $ ${Math.round(v.lista.total).toLocaleString("es-AR")}` : "" });
    }
    function cargarEjemplo(k) {
      const ej = C().EJEMPLOS[k];
      if (!ej) return;
      reiniciar(true);
      for (const [r, t, e] of ej) {
        s.turnos.push([r, t]);
        if (e) {
          s.estado = C().limpiar(Object.assign({ mensaje: t }, e)); s.estado.opciones = [];
          registrar(1, "salida", "Ejemplo grabado (sin IA)", e, { resumen: t });
        }
      }
      const yo = (s.vuelta = {});
      if (C().salida(s.estado).cerrada) {
        etapa2(true); etapa3(true); s.fase = "confirmar";
      }
      avisar();
      return yo;
    }
    /** Lo que quedó en la charla pero no se puede buscar, con el motivo: nada desaparece sin avisar. */
    function afuera() {
      const motivo = { falta_dato: (x) => `falta saber ${x.faltan.join(", ")}`, sin_cuenta: () => "no pudimos calcular cuánto hace falta", no_hace_falta: () => "no hace falta en este trabajo" };
      return (s.e2 || etapa2(false)).items.filter((x) => motivo[x.estado]).map((x) => ({ nombre: x.nombre, motivo: motivo[x.estado](x) }))
        .concat(C().salida(s.estado).descartados.filter((x) => x.motivo === C().SIN_CONFIRMAR));
    }
    /** La lista real (la que se va a buscar), para que el cliente la revise antes de la recomendación. */
    function previa() {
      const items = (s.e2 || etapa2(false)).items.filter((x) => ["fija", "calculada", "estimada"].includes(x.estado) && Number(x.cantidad) > 0);
      return { items: items.map((x) => ({ nombre: x.nombre, cantidad: x.cantidad, unidad: x.unidad, estimada: x.estado === "estimada" })), afuera: afuera() };
    }
    /** La lista que se muestra: la recomendación o la alternativa elegida. */
    function vista() {
      const e = s.e4;
      if (!e.resp || !s.e3) return null;
      const ix = EV().indice(s.e3), base = EV().aplicar(e.resp.eleccion, ix);
      const alt = e.usada != null ? e.resp.alternativas[e.usada] : null;
      const elegidas = new Set(e.resp.eleccion.concat(alt ? alt.cambios : []).map((x) => x.necesidad));
      return {
        mensaje: e.mensajeFinal, lista: alt ? EV().aplicar(e.resp.eleccion, ix, alt.cambios) : base, usada: e.usada, altTitulo: alt ? alt.titulo : "",
        alternativas: e.resp.alternativas.map((a, i) => ({ i, titulo: a.titulo, texto: EV().completar(a.texto, base, EV().aplicar(e.resp.eleccion, ix, a.cambios)) })),
        // Lo decide el código: todo lo que no tiene opción elegida, aunque la IA no lo haya nombrado
        sinElegir: ix.necesidades.filter((nn) => !elegidas.has(nn.id)).map((nn) => ({
          necesidad: nn.id, nombre: nn.nombre, motivo: nn.motivoSinOpciones || (e.resp.sinElegir.find((x) => x.necesidad === nn.id) || {}).motivo || "no se eligió ninguna opción"
        })).concat(afuera())
      };
    }

    /** Lo necesario para seguir en otro momento (JSON). null mientras la IA responde: vale lo último exportado. */
    function exportar() {
      if (s.ocupado || s.ejemplo) return null;
      return copia({ turnos: s.turnos, estado: s.estado, devuelto: s.devuelto, estimados: s.estimados, fase: s.fase, zona: s.zona, preferencia: s.preferencia, e4: s.e4 });
    }
    /**
     * Sigue desde lo exportado: las etapas 2 y 3 se vuelven a calcular con el catálogo de ahora.
     * Si el catálogo cambió, la recomendación ya no vale (precios, opciones) y queda para confirmar de nuevo.
     */
    function restaurar(x, mismoCatalogo) {
      try {
        const d = copia(x);
        if (!d || !d.estado || !Array.isArray(d.turnos) || !d.turnos.length || !d.turnos.every((t) => Array.isArray(t) && typeof t[0] === "string" && typeof t[1] === "string")) return false;
        Object.assign(s, { turnos: d.turnos, estado: d.estado, devuelto: !!d.devuelto, estimados: d.estimados || {}, zona: d.zona || "", preferencia: d.preferencia || "" });
        if (d.fase !== "charla") {
          if (!C().salida(s.estado).cerrada) throw new Error("la lista no está cerrada");
          etapa2(false); etapa3(false);
          s.fase = "confirmar";
          if (d.fase === "recomendado" && mismoCatalogo && d.e4 && d.e4.resp && EV().verificar(d.e4.resp, EV().indice(s.e3)).ok) { s.e4 = d.e4; s.fase = "recomendado"; }
        }
        return true;
      } catch (err) {
        reiniciar(false);
        return false;
      }
    }

    reiniciar(false);
    return {
      sesion: s, enviar, confirmar, reintentar, usarAlternativa, cargarEjemplo, vista, previa, exportar, restaurar,
      nueva() { s.vuelta = {}; reiniciar(false); avisar(); }   // lo que la IA esté respondiendo ya no cuenta
    };
  }

  O.flujoV2 = { crear };
})(globalThis.Obrix = globalThis.Obrix || {});
