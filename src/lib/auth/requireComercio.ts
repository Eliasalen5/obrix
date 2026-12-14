import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "./options";
import { ROLES } from "./constants";
import { sessionRole, sessionUser } from "./sessionUser";

/**
 * Guard de las páginas del comercio: hoy solo valida el rol.
 * Cuando exista el modelo del local, acá se agrega la verificación del local.
 */
export async function requireComercioSession() {
  const session = await getServerSession(authOptions);
  const role = sessionRole(session);
  const userId = sessionUser(session)?.id;

  if (!session || role !== ROLES.COMERCIO || !userId) {
    redirect("/ingresar");
  }

  return session;
}
