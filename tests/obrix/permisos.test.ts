import { describe, it, expect, vi, beforeEach } from "vitest";

const resolveIdentity = vi.fn();
const findUnique = vi.fn();
const localFindUnique = vi.fn();

vi.mock("@/lib/auth/token", () => ({ resolveIdentity: () => resolveIdentity() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { usuario: { findUnique: (a: unknown) => findUnique(a) }, local: { findUnique: (a: unknown) => localFindUnique(a) } },
}));

import { requireObrixAdmin, requireObrixLocal, respuestaDeErrorObrix } from "@/lib/obrix/servidor/permisos";
import { ErrorDeDatos } from "@/lib/obrix/servidor/api";

beforeEach(() => {
  resolveIdentity.mockReset();
  findUnique.mockReset();
  localFindUnique.mockReset();
  localFindUnique.mockResolvedValue({ estado: "activo" });
});

describe("requireObrixAdmin", () => {
  it("sin sesión: 401", async () => {
    resolveIdentity.mockResolvedValue(null);
    expect(await requireObrixAdmin()).toMatchObject({ ok: false, status: 401 });
  });

  it("CLIENTE y COMERCIO: 403", async () => {
    for (const role of ["CLIENTE", "COMERCIO"]) {
      resolveIdentity.mockResolvedValue({ userId: "u1", role });
      expect(await requireObrixAdmin()).toMatchObject({ ok: false, status: 403 });
    }
  });

  it("ADMIN: pasa", async () => {
    resolveIdentity.mockResolvedValue({ userId: "u1", role: "ADMIN" });
    findUnique.mockResolvedValue({ nombre: "Admin", localId: null });
    expect(await requireObrixAdmin()).toMatchObject({ ok: true, role: "ADMIN", nombre: "Admin" });
  });
});

describe("requireObrixLocal", () => {
  it("CLIENTE: 403", async () => {
    resolveIdentity.mockResolvedValue({ userId: "u1", role: "CLIENTE" });
    expect(await requireObrixLocal(1)).toMatchObject({ ok: false, status: 403 });
  });

  it("COMERCIO: usa su local y NO el que manda el navegador", async () => {
    resolveIdentity.mockResolvedValue({ userId: "u2", role: "COMERCIO" });
    findUnique.mockResolvedValue({ nombre: "Comercio", localId: 3 });
    const r = await requireObrixLocal(99);
    expect(r).toMatchObject({ ok: true, localId: 3 });
  });

  it("COMERCIO con el local pendiente o suspendido: 403, aunque el navegador mande otro local", async () => {
    resolveIdentity.mockResolvedValue({ userId: "u2", role: "COMERCIO" });
    findUnique.mockResolvedValue({ nombre: "Comercio", localId: 3 });
    for (const estado of ["pendiente", "suspendido"]) {
      localFindUnique.mockResolvedValue({ estado });
      const r = await requireObrixLocal(99);
      expect(r).toMatchObject({ ok: false, status: 403 });
    }
    localFindUnique.mockResolvedValue({ estado: "pendiente" });
    expect(await requireObrixLocal()).toMatchObject({ error: "Tu comercio está pendiente de aprobación" });
  });

  it("ADMIN trabaja con un local aunque esté pendiente", async () => {
    resolveIdentity.mockResolvedValue({ userId: "u1", role: "ADMIN" });
    findUnique.mockResolvedValue({ nombre: "Admin", localId: null });
    localFindUnique.mockResolvedValue({ estado: "pendiente" });
    expect(await requireObrixLocal(5)).toMatchObject({ ok: true, localId: 5 });
  });

  it("COMERCIO sin local asignado: 403", async () => {
    resolveIdentity.mockResolvedValue({ userId: "u2", role: "COMERCIO" });
    findUnique.mockResolvedValue({ nombre: "Comercio", localId: null });
    expect(await requireObrixLocal(1)).toMatchObject({ ok: false, status: 403 });
  });

  it("ADMIN: necesita indicar el local", async () => {
    resolveIdentity.mockResolvedValue({ userId: "u1", role: "ADMIN" });
    findUnique.mockResolvedValue({ nombre: "Admin", localId: null });
    expect(await requireObrixLocal()).toMatchObject({ ok: false, status: 400 });
    expect(await requireObrixLocal(5)).toMatchObject({ ok: true, localId: 5 });
  });

  it("usuario que ya no existe: 401", async () => {
    resolveIdentity.mockResolvedValue({ userId: "u9", role: "COMERCIO" });
    findUnique.mockResolvedValue(null);
    expect(await requireObrixLocal(1)).toMatchObject({ ok: false, status: 401 });
  });
});

describe("respuestaDeErrorObrix", () => {
  it("error de reglas: 400 con el mensaje", async () => {
    const r = respuestaDeErrorObrix(new ErrorDeDatos("El precio es obligatorio."));
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: "El precio es obligatorio." });
  });

  it("error inesperado: 500 sin detalles", async () => {
    const r = respuestaDeErrorObrix(new Error("boom con datos internos"));
    expect(r.status).toBe(500);
    expect(JSON.stringify(await r.json())).not.toContain("boom");
  });
});
