// Reemplazo en memoria de src/lib/obrix/servidor/contexto.ts para los tests de las reglas:
// mismos nombres y firmas, pero con un único conjunto de datos de prueba (como el almacén del
// prototipo). Se usa con vi.mock('@/lib/obrix/servidor/contexto', () => import('./almacen-memoria')).
import type { Datos } from "@/lib/obrix/dominio/tipos";
import { crearDatosSemilla, type OpcionesSemilla } from "@/lib/obrix/semilla";

let datos: Datos = crearDatosSemilla();

export function obtenerDatos(): Datos {
  return datos;
}

export function revisorActual(): string {
  return "Administrador";
}

export function mutar<T>(fn: (d: Datos) => T): T {
  const copia: Datos = structuredClone(datos);
  const resultado = fn(copia);
  datos = copia;
  return resultado;
}

export function siguienteId(d: Datos, tabla: keyof Datos): number {
  const actual = d.secuencias[tabla] ?? 0;
  d.secuencias[tabla] = actual + 1;
  return actual + 1;
}

/** Arranca de cero con los datos de prueba. */
export function reiniciarParaPruebas(opciones?: OpcionesSemilla): void {
  datos = crearDatosSemilla(opciones);
}
