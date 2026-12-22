import { normalizarTexto } from './normalizar';

export interface CantidadLeida {
  cantidad: number;
  unidadCodigo: string;
  regla: string; // explica de dónde salió, para mostrarlo en la vista previa
}

const UNIDAD_CONTENIDO: Record<string, string> = {
  l: 'LTR',
  ml: 'MLT',
  kg: 'KGM',
  g: 'GRM',
  m2: 'MTK',
  m3: 'MTQ',
  m: 'MTR',
  u: 'C62',
};

/**
 * Intenta leer cuánto trae el producto desde su nombre, con reglas simples:
 * "Látex 20 lts" -> 20 L · "Tarugo 8 mm x100" -> 100 unidades · "Cemento 50kg" -> 50 kg ·
 * "Cable 2,5 mm rollo 100 m" -> 100 m · "Cable 2,5 mm x metro" -> 1 m.
 * Medidas como "8 mm" o "1/2 pulgada" son atributos, no contenido, y no se toman.
 * Si no hay una regla clara devuelve null y la fila queda con advertencia.
 */
export function extraerCantidad(nombre: string): CantidadLeida | null {
  const t = normalizarTexto(nombre);

  // "x metro", "por kg", "por m2": se vende por unidad de medida
  const porUnidad = t.match(/\b(?:x|por)\s+(metro|m|kg|kilo|litro|l|m2|m3)\b(?!\s*\d)/);
  if (porUnidad) {
    const mapa: Record<string, string> = { metro: 'MTR', m: 'MTR', kg: 'KGM', kilo: 'KGM', litro: 'LTR', l: 'LTR', m2: 'MTK', m3: 'MTQ' };
    return { cantidad: 1, unidadCodigo: mapa[porUnidad[1]], regla: `"${porUnidad[0]}" en el nombre` };
  }

  // "x 100", "x 100 u", "x 4 l", "x 25 kg"
  // (se ignora "45 x 45" o "8 x 18 x 33": son medidas, no cantidad)
  const porX = [...t.matchAll(/(?<!\d\s)\bx\s+(\d+(?:\.\d+)?)\s*(l|ml|kg|g|m2|m3|m|u)?\b(?!\s*x\s*\d)/g)].pop();
  if (porX) {
    const cantidad = Number(porX[1]);
    const unidad = porX[2] ? UNIDAD_CONTENIDO[porX[2]] : 'C62';
    if (cantidad > 0 && unidad) return { cantidad, unidadCodigo: unidad, regla: `"${porX[0]}" en el nombre` };
  }

  // "rollo 100 m", "rollo de 10 m2"
  const rollo = t.match(/\brollo\s+(?:de\s+)?(\d+(?:\.\d+)?)\s*(m2|m)\b/);
  if (rollo) {
    return { cantidad: Number(rollo[1]), unidadCodigo: UNIDAD_CONTENIDO[rollo[2]], regla: `"${rollo[0]}" en el nombre` };
  }

  // Último "20 l", "500 ml", "50 kg", "2.03 m2", "1 m3" del nombre
  const contenido = [...t.matchAll(/\b(\d+(?:\.\d+)?)\s*(l|ml|kg|g|m2|m3)\b/g)].pop();
  if (contenido) {
    const cantidad = Number(contenido[1]);
    if (cantidad > 0) {
      return { cantidad, unidadCodigo: UNIDAD_CONTENIDO[contenido[2]], regla: `"${contenido[0]}" en el nombre` };
    }
  }

  // "100 u", "50 unidades"
  const unidades = t.match(/\b(\d+)\s*u\b/);
  if (unidades) return { cantidad: Number(unidades[1]), unidadCodigo: 'C62', regla: `"${unidades[0]}" en el nombre` };

  return null;
}
