import { describe, it, expect } from "vitest";
import {
  loginSchema,
  registerSchema,
  registroClienteSchema,
  zonaUsuarioSchema,
} from "@/lib/validators/auth";

const credenciales = {
  password: "secreta123",
  confirmPassword: "secreta123",
};

describe("schemas de auth — normalización de email", () => {
  it("loginSchema recorta y pasa el email a minúsculas", () => {
    const parsed = loginSchema.parse({
      email: "  Juan@Mail.COM ",
      password: "secreta123",
    });
    expect(parsed.email).toBe("juan@mail.com");
  });

  it("registerSchema normaliza el email", () => {
    const parsed = registerSchema.parse({
      ...credenciales,
      email: " Juan@Mail.COM ",
      nombre: "Juan",
    });
    expect(parsed.email).toBe("juan@mail.com");
  });

  it("registroClienteSchema normaliza el email", () => {
    const parsed = registroClienteSchema.parse({
      ...credenciales,
      email: " Juan@Mail.COM ",
      nombre: "Juan",
      zona: "Baradero",
    });
    expect(parsed.email).toBe("juan@mail.com");
  });

  it("loginSchema sigue rechazando emails inválidos", () => {
    const parsed = loginSchema.safeParse({
      email: "no-es-email",
      password: "secreta123",
    });
    expect(parsed.success).toBe(false);
  });
});

describe("zona del cliente", () => {
  const base = { ...credenciales, email: "juan@mail.com", nombre: "Juan" };

  it("el registro de cliente exige una zona de la lista", () => {
    expect(registroClienteSchema.safeParse(base).success).toBe(false);
    expect(registroClienteSchema.safeParse({ ...base, zona: "Palermo" }).success).toBe(false);
    expect(registroClienteSchema.parse({ ...base, zona: "San Pedro" }).zona).toBe("San Pedro");
  });

  it("el cambio de zona del perfil solo acepta zonas de la lista", () => {
    expect(zonaUsuarioSchema.safeParse({ zona: "Baradero" }).success).toBe(true);
    expect(zonaUsuarioSchema.safeParse({ zona: "" }).success).toBe(false);
    expect(zonaUsuarioSchema.safeParse({ zona: "-34.6, -58.4" }).success).toBe(false);
  });
});
