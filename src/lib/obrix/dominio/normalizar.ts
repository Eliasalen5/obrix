// Normalización de texto: la misma para el catálogo y para lo que escribe quien busca.
// Equivale a lo que en Postgres harían unaccent + reglas propias.

const UNIDADES_TEXTO: Array<[RegExp, string]> = [
  [/^(litros?|lts?|ltrs?|l)$/, 'l'],
  [/^(mililitros?|ml|cc)$/, 'ml'],
  [/^(kilos?|kilogramos?|kgs?|kg)$/, 'kg'],
  [/^(gramos?|grs?|g)$/, 'g'],
  [/^(metros?|mts?|mtr?s?|m)$/, 'm'],
  [/^(centimetros?|cms?)$/, 'cm'],
  [/^(milimetros?|mm)$/, 'mm'],
  [/^(m2|mt2|mts2|metros2)$/, 'm2'],
  [/^(m3|mt3|mts3|metros3)$/, 'm3'],
  [/^(pulgadas?|pulg|pulgs?|pul)$/, 'pulgada'],
  [/^(unidades?|unid|uds?|un|u)$/, 'u'],
];

export function sinTildes(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/**
 * Minúsculas, sin tildes, sin signos y con unidades unificadas:
 * "Látex 20Lts." -> "latex 20 l", "1/2 pulg" -> "1/2 pulgada", "x100" -> "x 100".
 */
export function normalizarTexto(texto: string | null | undefined): string {
  if (!texto) return '';
  const entrada = String(texto);
  const guardado = CACHE.get(entrada);
  if (guardado !== undefined) return guardado;
  const salida = calcularNormalizado(entrada);
  // Es una función pura que se repite muchísimo (cada oferta se compara contra todo el catálogo):
  // se recuerda lo ya calculado, con tope para no crecer sin límite.
  if (CACHE.size >= CACHE_MAXIMO) CACHE.clear();
  CACHE.set(entrada, salida);
  return salida;
}

const CACHE = new Map<string, string>();
const CACHE_MAXIMO = 50_000;

function calcularNormalizado(texto: string): string {
  let t = sinTildes(String(texto).toLowerCase());
  t = t.replace(/²/g, '2').replace(/³/g, '3');
  t = t.replace(/(\d),(\d)/g, '$1.$2'); // 2,03 -> 2.03
  t = t.replace(/(\d)\s*"/g, '$1 pulgada '); // 1/2" -> 1/2 pulgada
  t = t.replace(/\bmedia\s+pulgadas?\b/g, '1/2 pulgada');
  t = t.replace(/[^a-z0-9./\s-]/g, ' ');
  t = t.replace(/(^|\s)x(\d)/g, '$1x $2'); // x100 -> x 100
  t = t.replace(/(\d)([a-z])/g, '$1 $2'); // 50kg -> 50 kg
  t = t.replace(/([a-z])(\d)/g, (m, a: string, b: string, offset: number, full: string) => {
    // m2 / m3 quedan juntos; el resto se separa (cpc40 -> cpc 40)
    const resto = full.slice(offset + 2);
    if ((a === 'm' || a === 't' || a === 's') && (b === '2' || b === '3') && !/^\d/.test(resto)) return m;
    return `${a} ${b}`;
  });
  t = t.replace(/[-]/g, ' ');
  t = t.replace(/(?<!\d)\.|\.(?!\d)/g, ' '); // puntos que no son decimales
  const palabras = t.split(/\s+/).filter(Boolean);
  const salida: string[] = [];
  for (let i = 0; i < palabras.length; i++) {
    const p = palabras[i];
    const previaEsNumero = i > 0 && /^\d+([./]\d+)?$/.test(palabras[i - 1]);
    if (previaEsNumero) {
      const regla = UNIDADES_TEXTO.find(([re]) => re.test(p));
      if (regla) {
        salida.push(regla[1]);
        continue;
      }
    }
    if (/^(pulgadas?|pulg)$/.test(p)) {
      salida.push('pulgada');
      continue;
    }
    salida.push(p);
  }
  return salida.join(' ');
}

export function tokenizar(texto: string): string[] {
  return normalizarTexto(texto).split(' ').filter(Boolean);
}

/** Palabras vacías que no suman a la búsqueda. */
export const PALABRAS_VACIAS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'para', 'con', 'en', 'y', 'a', 'por', 'x']);
