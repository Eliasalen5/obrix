/* eslint-disable @typescript-eslint/no-explicit-any */
import type { ResultadoProyecto } from '@/lib/validators/proyecto';

const num = (x: number) => (Math.round(x * 100) / 100).toLocaleString('es-AR');

/** Varias observaciones en un solo texto: "no dice si es «blanco». Falta terminación." */
function juntar(partes: string[]): string {
  const limpias = partes.map((p) => p.trim().replace(/\.+$/, '')).filter(Boolean);
  return limpias.length ? `${limpias.join('. ')}.` : '';
}

/** "oferta-12" (id de la Consola) → 12 (id en la base). */
const idEnBase = (id: unknown): number | null => Number(/-(\d+)$/.exec(String(id))?.[1]) || null;

/** Las ofertas de un ítem para poder pedirlas; undefined si alguna no se reconoce. */
function lineasDe(it: any): { ofertaId: number; packs: number }[] | undefined {
  const lineas = (it.lineas ?? []).map((l: any) => ({ ofertaId: idEnBase(l.ofertaId), packs: l.packs }));
  return lineas.length && lineas.every((l: any) => l.ofertaId) ? lineas : undefined;
}

/**
 * La recomendación del motor (flujoV2.vista) en la forma que se muestra y se guarda: así el chat y el proyecto
 * guardado dicen lo mismo. `avisosDe` da los avisos del catálogo sobre los productos de un ítem.
 */
export function resultadoDe(v: any, zona: string, avisosDe: (item: any) => string[]): ResultadoProyecto {
  return {
    mensaje: String(v.mensaje).slice(0, 3000),
    total: v.lista.total,
    grupos: v.lista.grupos.map((g: any) => ({
      local: g.local,
      ...(idEnBase(g.localId) ? { localId: idEnBase(g.localId)! } : {}),
      ...(g.direccion ? { direccion: String(g.direccion).slice(0, 300) } : {}),
      items: g.items.map((it: any) => {
        const aviso = juntar([...(it.coincidencia !== 'coincide' ? it.diferencias : []), ...avisosDe(it), ...(it.stockSinConfirmar ? ['El stock está sin confirmar'] : [])]);
        const lineas = lineasDe(it);
        return {
          nombre: it.nombre, cantidad: it.cantidad, unidad: it.unidad, producto: it.producto, envases: it.envases, subtotal: it.subtotal,
          ...(it.sobrante ? { sobra: `${num(it.sobrante)} ${it.unidadOpcion}`.slice(0, 80) } : {}),
          ...(aviso ? { aviso: aviso.slice(0, 1000) } : {}),
          ...(lineas ? { lineas } : {}),
        };
      }),
    })),
    sinElegir: v.sinElegir.map((x: any) => `${x.nombre} (${x.motivo})`.slice(0, 400)).slice(0, 50),
    ...(zona ? { zona: zona.slice(0, 80) } : {}),
  };
}
