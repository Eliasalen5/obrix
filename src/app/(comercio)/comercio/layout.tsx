import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/options";
import { sessionUser } from "@/lib/auth/sessionUser";
import { prisma } from "@/lib/prisma";
import PaginaObrix from "@/components/obrix/PaginaObrix";

export const dynamic = "force-dynamic";

/**
 * Las pantallas de carga del comercio usan Ant Design: van sobre el contenedor claro de Obrix.
 * Mientras el local no esté activo (recién registrado o suspendido) se muestra el aviso en vez de las pantallas.
 */
export default async function ComercioObrixLayout({ children }: { children: React.ReactNode }) {
  const userId = sessionUser(await getServerSession(authOptions))?.id;
  const usuario = userId ? await prisma.usuario.findUnique({ where: { id: userId }, select: { local: { select: { nombre: true, estado: true } } } }) : null;
  const local = usuario?.local;

  if (local && local.estado !== "activo") {
    const suspendido = local.estado === "suspendido";
    return (
      <PaginaObrix>
        <div className="obx-panel" style={{ maxWidth: 560, margin: "24px auto" }} role="status">
          <h1 className="text-xl font-semibold">{suspendido ? "Tu comercio está suspendido" : "Tu comercio está pendiente de aprobación"}</h1>
          <p className="obx-sec mt-2">
            {suspendido
              ? `Por ahora "${local.nombre}" no puede cargar productos. Escribinos desde la sección de ayuda para resolverlo.`
              : `Recibimos el registro de "${local.nombre}". Lo revisamos y, cuando lo activemos, vas a poder cargar tus productos desde acá. Volvé a entrar en un rato.`}
          </p>
        </div>
      </PaginaObrix>
    );
  }
  return <PaginaObrix>{children}</PaginaObrix>;
}
