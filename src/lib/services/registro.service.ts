import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/services/auth.service";
import type { RegistroClienteInput, RegistroComercioInput } from "@/lib/validators/auth";

export class RegistroError extends Error {
  constructor(public motivo: "EMAIL_EXISTENTE") {
    super(motivo);
  }
}

export const registroService = {
  async registrarCliente(input: RegistroClienteInput) {
    const existente = await prisma.usuario.findUnique({
      where: { email: input.email.toLowerCase() },
      select: { id: true },
    });
    if (existente) throw new RegistroError("EMAIL_EXISTENTE");

    const passwordHash = await hashPassword(input.password);

    const usuario = await prisma.usuario.create({
      data: {
        email: input.email.toLowerCase(),
        passwordHash,
        nombre: input.nombre,
        telefono: input.telefono ?? "",
        zona: input.zona,
        rol: "CLIENTE",
      },
      select: { id: true, email: true, nombre: true, rol: true },
    });

    return usuario;
  },

  /** Crea el local (pendiente de aprobación) y su usuario COMERCIO juntos: o quedan los dos o ninguno. */
  async registrarComercio(input: RegistroComercioInput) {
    const email = input.email.toLowerCase();
    const existente = await prisma.usuario.findUnique({ where: { email }, select: { id: true } });
    if (existente) throw new RegistroError("EMAIL_EXISTENTE");

    const passwordHash = await hashPassword(input.password);

    return prisma.$transaction(async (tx) => {
      const local = await tx.local.create({
        data: {
          nombre: input.nombreLocal,
          razonSocial: input.razonSocial ?? "",
          cuit: input.cuit ?? "",
          direccion: input.direccion,
          zona: input.zona,
          telefono: input.telefonoLocal || input.telefono,
          estado: "pendiente",
        },
        select: { id: true, nombre: true, estado: true },
      });
      const usuario = await tx.usuario.create({
        data: { email, passwordHash, nombre: input.nombre, telefono: input.telefono, rol: "COMERCIO", localId: local.id },
        select: { id: true, email: true, nombre: true, rol: true },
      });
      return { usuario, local };
    });
  },
};
