import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/services/auth.service";
import type { CambioEmailInput, CambioPasswordInput, PerfilInput } from "@/lib/validators/auth";
import { esZona, type Zona } from "@/lib/zonas";

export class CuentaError extends Error {
  constructor(public motivo: "PASSWORD_INCORRECTA" | "EMAIL_EXISTENTE" | "NO_EXISTE") {
    super(motivo);
  }
}

export interface Perfil {
  nombre: string;
  email: string;
  telefono: string;
  zona: Zona | null;
}

const PERFIL = { nombre: true, email: true, telefono: true, zona: true } as const;
const aPerfil = (u: Omit<Perfil, "zona"> & { zona: string }): Perfil => ({ ...u, zona: esZona(u.zona) ? u.zona : null });

async function exigirPassword(usuarioId: string, password: string): Promise<void> {
  const u = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { passwordHash: true } });
  if (!u) throw new CuentaError("NO_EXISTE");
  if (!(await verifyPassword(password, u.passwordHash))) throw new CuentaError("PASSWORD_INCORRECTA");
}

export const cuentaService = {
  async obtenerPerfil(usuarioId: string): Promise<Perfil | null> {
    const u = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: PERFIL });
    return u && aPerfil(u);
  },

  async guardarPerfil(usuarioId: string, { nombre, telefono, zona }: PerfilInput): Promise<Perfil> {
    return aPerfil(
      await prisma.usuario.update({
        where: { id: usuarioId },
        data: { nombre, telefono, ...(zona ? { zona } : {}) },
        select: PERFIL,
      }),
    );
  },

  async cambiarEmail(usuarioId: string, { email, password }: CambioEmailInput): Promise<Perfil> {
    await exigirPassword(usuarioId, password);
    const otro = await prisma.usuario.findUnique({ where: { email }, select: { id: true } });
    if (otro && otro.id !== usuarioId) throw new CuentaError("EMAIL_EXISTENTE");
    return aPerfil(await prisma.usuario.update({ where: { id: usuarioId }, data: { email }, select: PERFIL }));
  },

  /** Cierra también las demás sesiones abiertas (tokenVersion); la actual vuelve a ingresar desde la pantalla. */
  async cambiarPassword(usuarioId: string, { actual, nueva }: CambioPasswordInput): Promise<void> {
    await exigirPassword(usuarioId, actual);
    await prisma.usuario.update({
      where: { id: usuarioId },
      data: { passwordHash: await hashPassword(nueva), tokenVersion: { increment: 1 } },
      select: { id: true },
    });
  },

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
