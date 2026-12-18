import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/options";
import { sessionUser } from "@/lib/auth/sessionUser";
import { grupoPorFecha, pesos } from "@/lib/proyectos/formato";
import { proyectoService } from "@/lib/services/proyecto.service";
import VistaProyectos from "@/components/proyectos/VistaProyectos";

export const dynamic = "force-dynamic";

/** Panel con el historial a la izquierda; a la derecha, el chat o un proyecto guardado. */
export default async function ProyectosLayout({ children }: { children: React.ReactNode }) {
  const userId = sessionUser(await getServerSession(authOptions))?.id ?? null;
  const ahora = new Date();
  const proyectos = userId ? await proyectoService.listar(userId) : [];
  return (
    <VistaProyectos
      usuario={userId}
      proyectos={proyectos.map((p) => ({
        id: p.id,
        clave: p.clave,
        titulo: p.titulo,
        detalle: `${pesos(p.total)} · ${p.locales}`,
        grupo: grupoPorFecha(p.updatedAt, ahora),
      }))}
    >
      {children}
    </VistaProyectos>
  );
}
