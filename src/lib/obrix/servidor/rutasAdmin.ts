// Envoltorios de las rutas del admin de Obrix: permiso por rol, validación del cuerpo con Zod,
// datos cargados de la base y respuestas { data } (o 204 al borrar).
import type { NextRequest } from "next/server";
import type { ZodType } from "zod";
import { jsonError, zodDetails } from "@/lib/api/http";
import { leerObrix, escribirObrix, type OpcionesDatos } from "./persistencia";
import { requireObrixAdmin, respuestaDeErrorObrix, type AccesoObrix } from "./permisos";

type Admin = Extract<AccesoObrix, { ok: true }>;

export async function adminLeer<T>(fn: (admin: Admin) => Promise<T>, opciones?: OpcionesDatos): Promise<Response> {
  const acceso = await requireObrixAdmin();
  if (!acceso.ok) return jsonError(acceso.status, acceso.error);
  try {
    return Response.json({ data: await leerObrix(() => fn(acceso), { ...opciones, revisor: acceso.nombre }) });
  } catch (error) {
    return respuestaDeErrorObrix(error);
  }
}

/** Valida el cuerpo, corre `fn` en una transacción y devuelve el resultado ({ data }, 201 si es un alta). */
export async function adminEscribir<S, T>(
  request: NextRequest,
  schema: ZodType<S>,
  fn: (datos: S, admin: Admin) => Promise<T>,
  status: 200 | 201 = 200,
): Promise<Response> {
  const acceso = await requireObrixAdmin();
  if (!acceso.ok) return jsonError(acceso.status, acceso.error);

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Datos inválidos", zodDetails(parsed.error));

  try {
    const data = await escribirObrix(() => fn(parsed.data, acceso), { revisor: acceso.nombre });
    return Response.json({ data }, { status });
  } catch (error) {
    return respuestaDeErrorObrix(error);
  }
}

export async function adminBorrar(fn: (admin: Admin) => Promise<void>): Promise<Response> {
  const acceso = await requireObrixAdmin();
  if (!acceso.ok) return jsonError(acceso.status, acceso.error);
  try {
    await escribirObrix(() => fn(acceso), { revisor: acceso.nombre });
    return new Response(null, { status: 204 });
  } catch (error) {
    return respuestaDeErrorObrix(error);
  }
}

/** El id de la URL (/algo/[id]) como entero positivo, o null. */
export async function idDeLaRuta(params: Promise<{ id: string }>): Promise<number | null> {
  const n = Number((await params).id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export const idInvalido = () => jsonError(400, "Datos inválidos", [{ path: "id", message: "Id inválido" }]);
