import type { NextRequest } from "next/server";
import { cuentaService } from "@/lib/services/cuenta.service";
import { cambioEmailSchema } from "@/lib/validators/auth";
import { cambiarCuenta } from "../conCuenta";

export const dynamic = "force-dynamic";

export function PUT(request: NextRequest) {
  return cambiarCuenta(request, cambioEmailSchema, (id, datos) => cuentaService.cambiarEmail(id, datos), "password");
}
