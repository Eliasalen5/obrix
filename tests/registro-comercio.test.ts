import { beforeEach, describe, expect, it, vi } from "vitest";

const usuarioFind = vi.fn();
const localCreate = vi.fn();
const usuarioCreate = vi.fn();
const check = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    usuario: { findUnique: (a: unknown) => usuarioFind(a) },
    $transaction: async (fn: (tx: unknown) => unknown) =>
      fn({ local: { create: (a: unknown) => localCreate(a) }, usuario: { create: (a: unknown) => usuarioCreate(a) } }),
  },
}));
vi.mock("@/lib/services/auth.service", () => ({ hashPassword: async () => "hash" }));
vi.mock("@/lib/rate-limit", () => ({ registroRateLimiter: { check: (k: string) => check(k) } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "1.2.3.4" }) }));

import { POST } from "@/app/api/v1/auth/registro-comercio/route";
import { registroComercioSchema } from "@/lib/validators/auth";

const valido = {
  nombre: "Ana Pérez", email: "Ana@Ferre.com", telefono: "1155550000", password: "12345678", confirmPassword: "12345678",
  nombreLocal: "Ferretería Ana", direccion: "Av. Siempre Viva 123", zona: "Baradero",
};
const pedir = (cuerpo: unknown) =>
  POST(new Request("http://x/api", { method: "POST", body: JSON.stringify(cuerpo) }) as never);

beforeEach(() => {
  vi.clearAllMocks();
  check.mockResolvedValue({ allowed: true, retryAfterMs: 0 });
  usuarioFind.mockResolvedValue(null);
  localCreate.mockResolvedValue({ id: 7, nombre: "Ferretería Ana", estado: "pendiente" });
  usuarioCreate.mockResolvedValue({ id: "u1", email: "ana@ferre.com", nombre: "Ana Pérez", rol: "COMERCIO" });
});

describe("registroComercioSchema", () => {
  it("acepta un alta mínima y rechaza contraseñas distintas o CUIT inválido", () => {
    expect(registroComercioSchema.safeParse(valido).success).toBe(true);
    expect(registroComercioSchema.safeParse({ ...valido, confirmPassword: "otra-clave" }).success).toBe(false);
    expect(registroComercioSchema.safeParse({ ...valido, cuit: "123" }).success).toBe(false);
    expect(registroComercioSchema.safeParse({ ...valido, cuit: "20-12345678-9" }).success).toBe(true);
    expect(registroComercioSchema.safeParse({ ...valido, zona: "Pueblo inventado" }).success).toBe(false);
  });
});

describe("POST /api/v1/auth/registro-comercio", () => {
  it("crea el local PENDIENTE y el usuario COMERCIO ligado a ese local", async () => {
    const r = await pedir(valido);
    expect(r.status).toBe(201);
    expect(localCreate.mock.calls[0][0].data).toMatchObject({ nombre: "Ferretería Ana", estado: "pendiente", telefono: "1155550000", zona: "Baradero" });
    expect(usuarioCreate.mock.calls[0][0].data).toMatchObject({ email: "ana@ferre.com", rol: "COMERCIO", localId: 7 });
  });

  it("no deja que el cuerpo fuerce el estado, el rol ni el local", async () => {
    await pedir({ ...valido, estado: "activo", rol: "ADMIN", localId: 1 });
    expect(localCreate.mock.calls[0][0].data.estado).toBe("pendiente");
    expect(usuarioCreate.mock.calls[0][0].data).toMatchObject({ rol: "COMERCIO", localId: 7 });
  });

  it("400 con datos inválidos y sin tocar la base", async () => {
    const r = await pedir({ ...valido, email: "no-es-email" });
    expect(r.status).toBe(400);
    expect(localCreate).not.toHaveBeenCalled();
  });

  it("409 genérico si el email ya existe, sin crear nada", async () => {
    usuarioFind.mockResolvedValue({ id: "otro" });
    const r = await pedir(valido);
    expect(r.status).toBe(409);
    expect(localCreate).not.toHaveBeenCalled();
    expect(usuarioCreate).not.toHaveBeenCalled();
  });

  it("429 cuando se pasa el límite por IP", async () => {
    check.mockResolvedValue({ allowed: false, retryAfterMs: 30000 });
    const r = await pedir(valido);
    expect(r.status).toBe(429);
    expect(r.headers.get("Retry-After")).toBe("30");
    expect(check).toHaveBeenCalledWith("registro:ip:1.2.3.4");
  });
});
