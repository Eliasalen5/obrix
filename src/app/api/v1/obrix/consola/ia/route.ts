import type { NextRequest } from "next/server";
import { headers } from "next/headers";
import { jsonError, zodDetails } from "@/lib/api/http";
import { obrixConsolaIaRateLimiter } from "@/lib/rate-limit";
import { ErrorIA, pedirJson } from "@/lib/obrix/servidor/ia";
import { consolaIaSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

function claveCliente(h: Headers): string {
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || "unknown";
}

/**
 * La IA de la Consola (etapas 1 y 4): recibe el prompt que arma el motor y devuelve el JSON que contesta
 * el modelo. Pública, con límite por IP; si el store de límites falla, no deja pasar (cada llamada cuesta).
 */
export async function POST(request: NextRequest) {
  let cuerpo: unknown;
  try {
    cuerpo = await request.json();
  } catch {
    return jsonError(400, "El cuerpo tiene que ser JSON");
  }
  const parsed = consolaIaSchema.safeParse(cuerpo);
  if (!parsed.success) return jsonError(400, "Datos inválidos", zodDetails(parsed.error));

  const limite = await obrixConsolaIaRateLimiter.check(`obrix:consola-ia:${claveCliente(await headers())}`);
  if (!limite.allowed) {
    return Response.json(
      { error: "Demasiados pedidos seguidos: esperá un momento.", code: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil(limite.retryAfterMs / 1000))) } },
    );
  }

  try {
    return Response.json({ data: await pedirJson(parsed.data.prompt, request.signal) });
  } catch (e) {
    if (e instanceof ErrorIA) return Response.json({ error: e.message, code: e.code }, { status: e.status });
    if (request.signal.aborted) return new Response(null, { status: 499 });
    console.error("[obrix-ia] error inesperado", e instanceof Error ? e.message : e);
    return jsonError(500, "Error interno del servidor");
  }
}
