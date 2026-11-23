import { describe, it, expect } from "vitest";
import {
  loginSchema,
  registerSchema,
  registroClienteSchema,
  solicitudAltaComercioPaso1Schema,
  solicitudAltaComercioSchema,
} from "@/lib/validators/auth";

const credenciales = {
  password: "secreta123",
  confirmPassword: "secreta123",
};

const direccionValida = {
  direccion: "Av. Siempre Viva 123",
  provincia: "Ciudad Autónoma de Buenos Aires",
  localidad: "CABA",
  lat: -34.6037,
  lng: -58.3816,
  direccionConfirmada: true,
};

const categoriaValida = [{ categoriaId: "cat1", subcategoriaId: "sub1" }];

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
    });
    expect(parsed.email).toBe("juan@mail.com");
  });

  it("solicitudAltaComercioSchema normaliza el email", () => {
    const parsed = solicitudAltaComercioSchema.parse({
      ...credenciales,
      email: " Juan@Mail.COM ",
      nombreTitular: "Juan Pérez",
      telefonoTitular: "1123456789",
      nombreFantasia: "Ferretería Juan",
      direccion: direccionValida,
      telefonoComercial: "1123456789",
      telefonoComercialEsTitular: false,
      categorias: categoriaValida,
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

  it("solicitudAltaComercioSchema rechaza dirección vacía", () => {
    const parsed = solicitudAltaComercioSchema.safeParse({
      ...credenciales,
      email: "juan@mail.com",
      nombreTitular: "Juan Pérez",
      telefonoTitular: "1123456789",
      nombreFantasia: "Ferretería Juan",
      direccion: { ...direccionValida, direccion: "" },
      telefonoComercial: "1123456789",
      telefonoComercialEsTitular: false,
      categorias: categoriaValida,
    });
    expect(parsed.success).toBe(false);
  });

  it("solicitudAltaComercioSchema rechaza coordenadas fuera de Argentina", () => {
    const parsed = solicitudAltaComercioSchema.safeParse({
      ...credenciales,
      email: "juan@mail.com",
      nombreTitular: "Juan Pérez",
      telefonoTitular: "1123456789",
      nombreFantasia: "Ferretería Juan",
      direccion: { ...direccionValida, lat: 40.7128, lng: -74.0060 },
      telefonoComercial: "1123456789",
      telefonoComercialEsTitular: false,
      categorias: categoriaValida,
    });
    expect(parsed.success).toBe(false);
  });

  it("solicitudAltaComercioSchema acepta coordenadas válidas de Argentina", () => {
    const parsed = solicitudAltaComercioSchema.parse({
      ...credenciales,
      email: "juan@mail.com",
      nombreTitular: "Juan Pérez",
      telefonoTitular: "1123456789",
      nombreFantasia: "Ferretería Juan",
      direccion: direccionValida,
      telefonoComercial: "1123456789",
      telefonoComercialEsTitular: false,
      categorias: categoriaValida,
    });
    expect(parsed.direccion.lat).toBe(-34.6037);
    expect(parsed.direccion.lng).toBe(-58.3816);
  });

  it("solicitudAltaComercioSchema rechaza sin categorías", () => {
    const parsed = solicitudAltaComercioSchema.safeParse({
      ...credenciales,
      email: "juan@mail.com",
      nombreTitular: "Juan Pérez",
      telefonoTitular: "1123456789",
      nombreFantasia: "Ferretería Juan",
      direccion: direccionValida,
      telefonoComercial: "1123456789",
      telefonoComercialEsTitular: false,
      categorias: [],
    });
    expect(parsed.success).toBe(false);
  });
});

describe("solicitudAltaComercioPaso1Schema (paso 1 del alta de comercio)", () => {
  const paso1 = {
    email: "Juan@Mail.COM",
    password: "secreta123",
    confirmPassword: "secreta123",
    nombreTitular: "Juan Pérez",
    telefonoTitular: "1123456789",
  };

  it("valida los datos del titular y normaliza el email", () => {
    const parsed = solicitudAltaComercioPaso1Schema.parse(paso1);
    expect(parsed.email).toBe("juan@mail.com");
  });

  it("rechaza contraseñas que no coinciden", () => {
    const parsed = solicitudAltaComercioPaso1Schema.safeParse({
      ...paso1,
      confirmPassword: "otra12345",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0].path).toEqual(["confirmPassword"]);
    }
  });

  it("no exige los campos del comercio (paso 2)", () => {
    const parsed = solicitudAltaComercioPaso1Schema.safeParse(paso1);
    expect(parsed.success).toBe(true);
  });
});