import type { NextRequest } from "next/server";
import { adminBorrar, adminEscribir, adminLeer } from "@/lib/obrix/servidor/rutasAdmin";
import {
  ESCENARIOS, ETAPAS, GRUPOS, NOMBRE_LOCAL_PRUEBAS, cargarPruebas, claveEscenario, informePruebas,
  leerLineasPropias, localDePruebas, quitarLocalDePruebas,
} from "@/lib/obrix/servidor/pruebas";
import { cargarPruebasSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

export const maxDuration = 60;

// Entorno de pruebas: carga listas de prueba en un local aparte por el mismo camino que una lista
// real y arma un informe de qué pasó con cada línea. Solo ADMIN. Ojo: sus ofertas pasan por las
// mismas reglas que las reales y pueden llegarle a la Consola; hay que quitar el local al terminar.

/** Casos disponibles, grupos, etapas y el informe del local de pruebas (si existe). */
export async function GET() {
  return adminLeer(
    async () => {
      const local = localDePruebas();
      return {
        nombreLocal: NOMBRE_LOCAL_PRUEBAS,
        localId: local?.id ?? null,
        grupos: GRUPOS,
        etapas: ETAPAS,
        escenarios: ESCENARIOS.map((e) => ({ ...e, clave: claveEscenario(e) })),
        informe: await informePruebas(),
      };
    },
    { filas: true },
  );
}

/** Vacía el local de pruebas (lo crea si no está) y carga los casos elegidos más las líneas propias. */
export async function POST(request: NextRequest) {
  return adminEscribir(request, cargarPruebasSchema, ({ codigos, propias }) => cargarPruebas(codigos, leerLineasPropias(propias)), 201);
}

/** Quita el local de pruebas y todo lo que cargó. Los demás locales no se tocan. */
export async function DELETE() {
  return adminBorrar(() => quitarLocalDePruebas());
}
