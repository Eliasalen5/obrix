import type { NextRequest } from "next/server";
import { cuentaService } from "@/lib/services/cuenta.service";
import { cambioPasswordSchema } from "@/lib/validators/auth";
import { cambiarCuenta } from "../conCuenta";

export const dynamic = "force-dynamic";

export function PUT(request: NextRequest) {
  return cambiarCuenta(
    request,
    cambioPasswordSchema,
    async (id, datos) => {
      await cuentaService.cambiarPassword(id, datos);
      return { ok: true };
    },
    "actual",
  );
}
