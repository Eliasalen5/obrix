import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/services/auth.service";
import type { RegistroClienteInput } from "@/lib/validators/auth";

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
        rol: "CLIENTE",
      },
      select: { id: true, email: true, nombre: true, rol: true },
    });

    return usuario;
  },
};
