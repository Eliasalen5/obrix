import { authOptions } from "./options";
import { getServerSession } from "next-auth";
import { resolveIdentity } from "./token";
import {
  decideAccess,
  CATALOGO_ALLOWED_ROLES,
  COTIZACIONES_ALLOWED_ROLES,
  CUENTA_ALLOWED_ROLES,
} from "./access";
import type { Role } from "./constants";

export type AdminAccess =
  | { ok: true; userId?: string; role: Role }
  | { ok: false; status: 401 | 403; error: string };

export type AuthenticatedAccess =
  | { ok: true; userId: string; role: Role }
  | { ok: false; status: 401 | 403; error: string };

/**
 * Rol del usuario para UI que corre en el servidor (server components). Se lee
 * de la sesión con cookie; el Bearer es solo para la API móvil.
 */
export async function getSessionRole(): Promise<Role | undefined> {
  const session = await getServerSession(authOptions);
  return (session?.user as { role?: Role } | undefined)?.role;
}

async function requireAuthenticatedApi(
  allowed: readonly Role[],
): Promise<AuthenticatedAccess> {
  const identity = await resolveIdentity();

  const decision = decideAccess(identity?.role, allowed);
  if (!decision.ok) return decision;
  if (!identity?.userId) return { ok: false, status: 401, error: "No autenticado" };

  return { ok: true, userId: identity.userId, role: decision.role };
}

// El acceso admin valida solo el rol (contrato previo); userId queda opcional.
export async function requireAdminApi(): Promise<AdminAccess> {
  const identity = await resolveIdentity();

  const decision = decideAccess(identity?.role, CATALOGO_ALLOWED_ROLES);
  if (!decision.ok) return decision;

  return { ok: true, userId: identity?.userId, role: decision.role };
}

export async function requireClienteApi(): Promise<AuthenticatedAccess> {
  return requireAuthenticatedApi(COTIZACIONES_ALLOWED_ROLES);
}

/** Cualquier usuario con sesión, para sus propios datos (userId siempre de la sesión). */
export async function requireCuentaApi(): Promise<AuthenticatedAccess> {
  return requireAuthenticatedApi(CUENTA_ALLOWED_ROLES);
}
