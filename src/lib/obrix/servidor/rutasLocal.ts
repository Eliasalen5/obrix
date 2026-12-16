// Envoltorios de las rutas del comercio: el local sale SIEMPRE de la sesión (un COMERCIO no
// puede elegir otro; un ADMIN lo indica en ?localId=).
import type { NextRequest } from "next/server";
import type { ZodType } from "zod";
import { jsonError, zodDetails } from "@/lib/api/http";
import { leerObrix, escribirObrix, type OpcionesDatos } from "./persistencia";
import { requireObrixLocal, respuestaDeErrorObrix, type AccesoLocal } from "./permisos";

type Local = Extract<AccesoLocal, { ok: true }>;

const MAX_BYTES_CUERPO = 12 * 1024 * 1024;

async function acceso(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("localId");
  const pedido = q && /^\d+$/.test(q) ? Number(q) : null;
  return requireObrixLocal(pedido);
}

export async function localLeer<T>(
  request: NextRequest,
  fn: (local: Local) => Promise<T>,
  opciones?: OpcionesDatos,
): Promise<Response> {
  const a = await acceso(request);
  if (!a.ok) return jsonError(a.status, a.error);
  try {
    return Response.json({ data: await leerObrix(() => fn(a), { ...opciones, revisor: a.nombre }) });
  } catch (error) {
    return respuestaDeErrorObrix(error);
  }
}

export async function localEscribir<S, T>(
  request: NextRequest,
  schema: ZodType<S>,
  fn: (datos: S, local: Local) => Promise<T>,
  status: 200 | 201 = 200,
): Promise<Response> {
  const a = await acceso(request);
  if (!a.ok) return jsonError(a.status, a.error);

  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES_CUERPO) {
    return jsonError(413, "El archivo es demasiado grande");
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Datos inválidos", zodDetails(parsed.error));

  try {
    const data = await escribirObrix(() => fn(parsed.data, a), { revisor: a.nombre });
    return Response.json({ data }, { status });
  } catch (error) {
    return respuestaDeErrorObrix(error);
  }
}

export async function localBorrar(request: NextRequest, fn: (local: Local) => Promise<void>): Promise<Response> {
  const a = await acceso(request);
  if (!a.ok) return jsonError(a.status, a.error);
  try {
    await escribirObrix(() => fn(a), { revisor: a.nombre });
    return new Response(null, { status: 204 });
  } catch (error) {
    return respuestaDeErrorObrix(error);
  }
}
