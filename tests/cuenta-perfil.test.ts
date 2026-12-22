import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const resolveIdentity = vi.fn();
const findUnique = vi.fn();
const update = vi.fn();
const check = vi.fn();

vi.mock("@/lib/auth/token", () => ({ resolveIdentity: () => resolveIdentity() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { usuario: { findUnique: (a: unknown) => findUnique(a), update: (a: unknown) => update(a) } },
}));
vi.mock("@/lib/rate-limit", () => ({ loginRateLimiter: { check: (k: string) => check(k) } }));

import { PUT as putPerfil } from "@/app/api/v1/cuenta/route";
import { PUT as putEmail } from "@/app/api/v1/cuenta/email/route";
import { PUT as putPassword } from "@/app/api/v1/cuenta/password/route";
import { authOptions } from "@/lib/auth/options";

const pedido = (cuerpo: unknown) => new Request("http://x", { method: "PUT", body: JSON.stringify(cuerpo) }) as never;
const ACTUAL = "clave-actual";
const passwordHash = bcrypt.hashSync(ACTUAL, 4);
const fila = { nombre: "Ana", email: "ana@x.com", telefono: "", zona: "" };
const PERFIL = { nombre: "Ana Pérez", telefono: "1144445555", zona: "Baradero" };
const EMAIL = { email: "nuevo@x.com", password: ACTUAL };
const PASSWORD = { actual: ACTUAL, nueva: "clave-nueva-1", confirmar: "clave-nueva-1" };

beforeEach(() => {
  vi.resetAllMocks();
  resolveIdentity.mockResolvedValue({ userId: "u1", role: "CLIENTE" });
  check.mockResolvedValue({ allowed: true });
  findUnique.mockImplementation(async ({ where }: { where: { id?: string } }) => (where.id ? { passwordHash } : null));
  update.mockImplementation(async ({ data }: { data: object }) => ({ ...fila, ...data }));
});

describe("perfil: /api/v1/cuenta", () => {
  it("sin sesión: 401 y no toca la base", async () => {
    resolveIdentity.mockResolvedValue(null);
    expect((await putPerfil(pedido(PERFIL))).status).toBe(401);
    expect((await putEmail(pedido(EMAIL))).status).toBe(401);
    expect((await putPassword(pedido(PASSWORD))).status).toBe(401);
    expect(findUnique).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("guarda solo nombre, teléfono y zona, y siempre en el usuario de la sesión", async () => {
    for (const role of ["CLIENTE", "COMERCIO", "ADMIN"]) {
      resolveIdentity.mockResolvedValue({ userId: `id-${role}`, role });
      const r = await putPerfil(pedido({ ...PERFIL, id: "otro", rol: "ADMIN", localId: "l1", email: "robado@x.com" }));
      expect(r.status).toBe(200);
      expect((await r.json()).data).toEqual({ ...fila, ...PERFIL });
      expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ where: { id: `id-${role}` }, data: PERFIL }));
    }
  });

  it("sin zona en el pedido no pisa la guardada; el teléfono se puede borrar", async () => {
    expect((await putPerfil(pedido({ nombre: "Ana", telefono: "" }))).status).toBe(200);
    expect(update.mock.calls[0][0].data).toEqual({ nombre: "Ana", telefono: "" });
  });

  it("datos inválidos: 400", async () => {
    for (const c of [null, { ...PERFIL, nombre: "A" }, { ...PERFIL, telefono: "12" }, { ...PERFIL, zona: "Palermo" }]) {
      expect((await putPerfil(pedido(c))).status).toBe(400);
    }
    expect(update).not.toHaveBeenCalled();
  });
});

describe("email: /api/v1/cuenta/email", () => {
  it("con la contraseña correcta lo cambia, en minúsculas y sin devolver el hash", async () => {
    const r = await putEmail(pedido({ ...EMAIL, email: " Nuevo@X.com " }));
    expect(r.status).toBe(200);
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "u1" }, data: { email: "nuevo@x.com" } }));
    expect(update.mock.calls[0][0].select).not.toHaveProperty("passwordHash");
  });

  it("contraseña incorrecta: 400 en ese campo y no cambia nada", async () => {
    const r = await putEmail(pedido({ ...EMAIL, password: "otra" }));
    expect(r.status).toBe(400);
    expect((await r.json()).details[0].path).toBe("password");
    expect(update).not.toHaveBeenCalled();
  });

  it("email de otra cuenta: 409, también si la toman justo al guardar", async () => {
    findUnique.mockImplementation(async ({ where }: { where: { id?: string } }) => (where.id ? { passwordHash } : { id: "u2" }));
    expect((await putEmail(pedido(EMAIL))).status).toBe(409);
    expect(update).not.toHaveBeenCalled();

    findUnique.mockImplementation(async ({ where }: { where: { id?: string } }) => (where.id ? { passwordHash } : null));
    update.mockRejectedValue({ code: "P2002" });
    const r = await putEmail(pedido(EMAIL));
    expect(r.status).toBe(409);
    expect((await r.json()).details[0].path).toBe("email");
  });
});

describe("contraseña: /api/v1/cuenta/password", () => {
  it("guarda la nueva con hash y cierra las sesiones abiertas", async () => {
    const r = await putPassword(pedido(PASSWORD));
    expect(r.status).toBe(200);
    expect((await r.json()).data).toEqual({ ok: true });
    const { where, data } = update.mock.calls[0][0];
    expect(where).toEqual({ id: "u1" });
    expect(data.tokenVersion).toEqual({ increment: 1 });
    expect(await bcrypt.compare(PASSWORD.nueva, data.passwordHash)).toBe(true);
  });

  it("actual incorrecta, corta, distinta al repetirla o igual a la de antes: 400", async () => {
    for (const c of [
      { ...PASSWORD, actual: "otra" },
      { ...PASSWORD, nueva: "corta", confirmar: "corta" },
      { ...PASSWORD, confirmar: "distinta-1" },
      { actual: ACTUAL, nueva: ACTUAL, confirmar: ACTUAL },
    ]) {
      expect((await putPassword(pedido(c))).status).toBe(400);
    }
    expect(update).not.toHaveBeenCalled();
  });

  it("con demasiados intentos: 429 sin comparar la contraseña", async () => {
    check.mockResolvedValue({ allowed: false, retryAfterMs: 5000 });
    for (const r of [await putPassword(pedido(PASSWORD)), await putEmail(pedido(EMAIL))]) {
      expect(r.status).toBe(429);
      expect(r.headers.get("Retry-After")).toBe("5");
    }
    expect(check).toHaveBeenCalledWith("cuenta:u1");
    expect(findUnique).not.toHaveBeenCalled();
  });
});

describe("sesión después de cambiar los datos", () => {
  const jwt = (token: object) => authOptions.callbacks!.jwt!({ token } as never) as Promise<Record<string, unknown>>;

  it("busca al usuario por id: con el email cambiado la sesión sigue y toma los datos nuevos", async () => {
    findUnique.mockResolvedValue({ rol: "CLIENTE", nombre: "Ana Pérez", email: "nuevo@x.com", tokenVersion: 0 });
    const t = await jwt({ sub: "u1", email: "ana@x.com", name: "Ana", ver: 0 });
    expect(findUnique.mock.calls[0][0].where).toEqual({ id: "u1" });
    expect(t).toMatchObject({ invalid: false, name: "Ana Pérez", email: "nuevo@x.com" });
  });

  it("con la contraseña cambiada (otra tokenVersion) deja de valer", async () => {
    findUnique.mockResolvedValue({ rol: "CLIENTE", nombre: "Ana", email: "ana@x.com", tokenVersion: 1 });
    expect((await jwt({ sub: "u1", email: "ana@x.com", ver: 0 })).invalid).toBe(true);
  });
});
