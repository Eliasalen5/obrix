import { prisma } from "@/lib/prisma";
import { esZona, type Zona } from "@/lib/zonas";

export const cuentaService = {
  /** Zona del perfil, o null si todavía no eligió (o tiene una que ya no está en la lista). */
  async obtenerZona(usuarioId: string): Promise<Zona | null> {
    const u = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { zona: true } });
    return u && esZona(u.zona) ? u.zona : null;
  },

  async guardarZona(usuarioId: string, zona: Zona): Promise<Zona> {
    await prisma.usuario.update({ where: { id: usuarioId }, data: { zona }, select: { id: true } });
    return zona;
  },
};
