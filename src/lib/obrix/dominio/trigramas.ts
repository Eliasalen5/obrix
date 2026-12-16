// Similitud por trigramas, igual que la extensión pg_trgm de Postgres
// (cada palabra se rellena con dos espacios adelante y uno atrás).

export function trigramas(texto: string): Set<string> {
  const resultado = new Set<string>();
  for (const palabra of texto.split(/[^a-z0-9]+/).filter(Boolean)) {
    const p = `  ${palabra} `;
    for (let i = 0; i < p.length - 2; i++) resultado.add(p.slice(i, i + 3));
  }
  return resultado;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let comunes = 0;
  for (const t of a) if (b.has(t)) comunes++;
  return comunes / (a.size + b.size - comunes);
}

/** similarity(a, b) de pg_trgm. */
export function similitud(a: string, b: string): number {
  return jaccard(trigramas(a), trigramas(b));
}

/**
 * Qué tanto aparece la palabra dentro del texto: la mejor similitud contra
 * cada palabra del texto (aproxima word_similarity de pg_trgm).
 */
export function similitudPalabra(palabra: string, texto: string): number {
  const tp = trigramas(palabra);
  let mejor = 0;
  for (const w of texto.split(' ')) {
    if (!w) continue;
    if (w === palabra) return 1;
    const s = jaccard(tp, trigramas(w));
    if (s > mejor) mejor = s;
  }
  return mejor;
}
