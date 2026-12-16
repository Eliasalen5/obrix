// Envoltorio de las rutas públicas de solo lectura de Obrix: límite por IP, datos cargados
// de la base, respuesta { data } y errores sin detalles internos.
import { headers } from "next/headers";
import { obrixLecturaRateLimiter } from "@/lib/rate-limit";
import { jsonError } from "@/lib/api/http";
import { leerObrix } from "./persistencia";
import { respuestaDeErrorObrix } from "./permisos";

function claveCliente(h: Headers): string {
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || h.get("x-real-ip")?.trim() || "unknown";
}

export async function lecturaPublica<T>(fn: () => Promise<T>): Promise<Response> {
  const h = await headers();
  const limite = await obrixLecturaRateLimiter.check(`obrix:lectura:${claveCliente(h)}`);
  if (!limite.allowed) {
    return Response.json(
      { error: "Demasiadas consultas. Probá de nuevo en un momento." },
      { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil(limite.retryAfterMs / 1000))) } },
    );
  }
  try {
    return Response.json({ data: await leerObrix(fn) });
  } catch (error) {
    return respuestaDeErrorObrix(error);
  }
}

export const respuestaInvalida = (details: unknown) => jsonError(400, "Datos inválidos", details);
