import type { NextRequest } from "next/server";
import type { ZodType } from "zod";
import { jsonError, prismaErrorCode, prismaErrorResponse, zodDetails } from "@/lib/api/http";
import { requireCuentaApi } from "@/lib/auth/apiAuth";
import { loginRateLimiter } from "@/lib/rate-limit";
import { CuentaError } from "@/lib/services/cuenta.service";

const campo = (status: number, path: string, message: string) => jsonError(status, message, [{ path, message }]);

/**
 * Cambio en la cuenta de la sesión: exige sesión, valida el cuerpo y traduce los errores.
 * `campoPassword`: el cambio pide la contraseña, así que lleva el mismo límite de intentos que el ingreso.
 */
export async function cambiarCuenta<T>(
  request: NextRequest,
  schema: ZodType<T>,
  guardar: (usuarioId: string, datos: T) => Promise<unknown>,
  campoPassword?: string,
): Promise<Response> {
  const acceso = await requireCuentaApi();
  if (!acceso.ok) return jsonError(acceso.status, acceso.error);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Datos inválidos", zodDetails(parsed.error));

  if (campoPassword) {
    const limite = await loginRateLimiter.check(`cuenta:${acceso.userId}`);
    if (!limite.allowed) {
      return Response.json(
        { error: "Demasiados intentos. Esperá un momento y probá de nuevo." },
        { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil(limite.retryAfterMs / 1000))) } },
      );
    }
  }

  try {
    return Response.json({ data: await guardar(acceso.userId, parsed.data) });
  } catch (error) {
    const motivo = error instanceof CuentaError ? error.motivo : undefined;
    if (motivo === "PASSWORD_INCORRECTA" && campoPassword) return campo(400, campoPassword, "La contraseña no es correcta");
    // P2002: otra cuenta tomó el email entre la consulta y el guardado
    if (motivo === "EMAIL_EXISTENTE" || prismaErrorCode(error) === "P2002") return campo(409, "email", "Ese email no está disponible");
    if (motivo === "NO_EXISTE") return jsonError(404, "Recurso no encontrado");
    return prismaErrorResponse(error);
  }
}
