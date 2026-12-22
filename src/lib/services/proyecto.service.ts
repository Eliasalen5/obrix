import { prisma } from "@/lib/prisma";
import { conMayuscula } from "@/lib/proyectos/formato";
import type { ProyectoInput } from "@/lib/validators/proyecto";

export const MAX_PROYECTOS_POR_USUARIO = 200;

function tituloDe(input: ProyectoInput): string {
  const primero = conMayuscula((input.titulo || input.turnos.find((t) => t.rol === "cli")?.texto || "Proyecto").replace(/\s+/g, " "));
  return primero.length > 80 ? `${primero.slice(0, 77)}…` : primero;
}

export const proyectoService = {
  /** Crea el proyecto o actualiza el de la misma conversación. Siempre del usuario de la sesión. */
  async guardar(usuarioId: string, input: ProyectoInput) {
    const datos = {
      titulo: tituloDe(input),
      total: input.resultado.total,
      locales: input.resultado.grupos.map((g) => g.local).join(", "),
      turnos: input.turnos,
      resultado: input.resultado,
    };
    const proyecto = await prisma.proyecto.upsert({
      where: { usuarioId_clave: { usuarioId, clave: input.clave } },
      create: { usuarioId, clave: input.clave, ...datos },
      update: datos,
      select: { id: true },
    });

    // Tope por usuario: si se pasa, se van los más viejos.
    const sobran = await prisma.proyecto.findMany({
      where: { usuarioId },
      orderBy: { updatedAt: "desc" },
      skip: MAX_PROYECTOS_POR_USUARIO,
      select: { id: true },
    });
    if (sobran.length) await prisma.proyecto.deleteMany({ where: { usuarioId, id: { in: sobran.map((p) => p.id) } } });

    return proyecto;
  },

  listar(usuarioId: string) {
    return prisma.proyecto.findMany({
      where: { usuarioId },
      orderBy: { updatedAt: "desc" },
      select: { id: true, clave: true, titulo: true, total: true, locales: true, updatedAt: true },
    });
  },

  /** `null` si no existe o es de otro usuario. */
  obtener(usuarioId: string, id: string) {
    return prisma.proyecto.findFirst({ where: { id, usuarioId } });
  },

  /** `false` si no existe o es de otro usuario. Los pedidos hechos desde el proyecto quedan (ver Pedido.proyecto en el esquema). */
  async borrar(usuarioId: string, id: string): Promise<boolean> {
    const { count } = await prisma.proyecto.deleteMany({ where: { id, usuarioId } });
    return count > 0;
  },
};
