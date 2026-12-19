import type { NextRequest } from "next/server";
import { cuentaService } from "@/lib/services/cuenta.service";
import { perfilSchema } from "@/lib/validators/auth";
import { cambiarCuenta } from "./conCuenta";

export const dynamic = "force-dynamic";

/** Nombre, teléfono y zona del usuario de la sesión. */
export function PUT(request: NextRequest) {
  return cambiarCuenta(request, perfilSchema, (id, datos) => cuentaService.guardarPerfil(id, datos));
}
