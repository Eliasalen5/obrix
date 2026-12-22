// Permisos de las rutas de Obrix.
//   - requireObrixAdmin: solo ADMIN (catálogo, revisión, tipos).
//   - requireObrixLocal: COMERCIO (su propio local) o ADMIN (el local que elija).
// El local de un COMERCIO sale SIEMPRE de la base (Usuario.localId), nunca del pedido:
// si el navegador manda otro localId, se ignora.
import { prisma } from "@/lib/prisma";
import { resolveIdentity } from "@/lib/auth/token";
import { decideAccess } from "@/lib/auth/access";
import { ROLES, type Role } from "@/lib/auth/constants";
import { jsonError, prismaErrorCode, prismaErrorResponse } from "@/lib/api/http";
import { ErrorDeDatos } from "./api";

export type AccesoObrix =
  | { ok: true; userId: string; role: Role; nombre: string; localId: number | null }
  | { ok: false; status: 401 | 403; error: string };

export type AccesoLocal =
  | { ok: true; userId: string; role: Role; nombre: string; localId: number }
  | { ok: false; status: 401 | 403 | 400; error: string };

async function usuarioActual(roles: readonly Role[]): Promise<AccesoObrix> {
  const identity = await resolveIdentity();
  const decision = decideAccess(identity?.role, roles);
  if (!decision.ok) return decision;
  if (!identity) return { ok: false, status: 401, error: "No autenticado" };

  const usuario = await prisma.usuario.findUnique({
    where: { id: identity.userId },
    select: { nombre: true, localId: true },
  });
  if (!usuario) return { ok: false, status: 401, error: "No autenticado" };

  return {
    ok: true,
    userId: identity.userId,
    role: decision.role,
    nombre: usuario.nombre,
    localId: usuario.localId,
  };
}

export async function requireObrixAdmin(): Promise<AccesoObrix> {
  return usuarioActual([ROLES.ADMIN]);
}

/**
 * `localIdPedido` solo cuenta para ADMIN (que elige con qué local trabajar). Un COMERCIO
 * siempre opera sobre el local que tiene asignado.
 */
export async function requireObrixLocal(localIdPedido?: number | null): Promise<AccesoLocal> {
  const acceso = await usuarioActual([ROLES.COMERCIO, ROLES.ADMIN]);
  if (!acceso.ok) return acceso;

  if (acceso.role === ROLES.COMERCIO) {
    if (acceso.localId == null) {
      return { ok: false, status: 403, error: "Tu usuario todavía no tiene un local asignado" };
    }
    const local = await prisma.local.findUnique({ where: { id: acceso.localId }, select: { estado: true } });
    if (!local) return { ok: false, status: 403, error: "Tu usuario todavía no tiene un local asignado" };
    if (local.estado === "pendiente") return { ok: false, status: 403, error: "Tu comercio está pendiente de aprobación" };
    if (local.estado !== "activo") return { ok: false, status: 403, error: "Tu comercio está suspendido. Contactá a Obrix." };
    return { ...acceso, localId: acceso.localId };
  }

  if (localIdPedido == null || !Number.isInteger(localIdPedido)) {
    return { ok: false, status: 400, error: "Indicá con qué local trabajar" };
  }
  return { ...acceso, localId: localIdPedido };
}

/** Traduce los errores de las reglas de Obrix a respuestas HTTP. */
export function respuestaDeErrorObrix(error: unknown): Response {
  if (error instanceof ErrorDeDatos) return jsonError(400, error.message);
  // Choques con las reglas de la base (valor repetido, referencia inexistente, etc.)
  if (prismaErrorCode(error)) return prismaErrorResponse(error);
  return jsonError(500, "Error interno del servidor");
}
