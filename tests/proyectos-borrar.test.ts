import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const acceso = vi.fn();
const deleteMany = vi.fn();
const pedidoTocado = vi.fn();

vi.mock("@/lib/auth/apiAuth", () => ({ requireClienteApi: () => acceso() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    proyecto: { deleteMany: (a: unknown) => deleteMany(a) },
    // Cualquier operación sobre pedidos queda registrada
    pedido: new Proxy({}, { get: (_, operacion) => (...args: unknown[]) => pedidoTocado(operacion, ...args) }),
  },
}));

import { DELETE } from "@/app/api/v1/proyectos/[id]/route";
import { proyectoApi } from "@/lib/api/proyectoClient";

const ID = "cmb1x2y3z0000abcd1234efgh";
const borrar = (id: string) => DELETE(new Request("http://x?usuarioId=otro", { method: "DELETE" }) as never, { params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.clearAllMocks();
  acceso.mockResolvedValue({ ok: true, userId: "u1", role: "CLIENTE" });
  deleteMany.mockResolvedValue({ count: 1 });
});

describe("DELETE /api/v1/proyectos/[id]", () => {
  it("401 sin sesión y 403 con otro rol: no borra nada", async () => {
    for (const status of [401, 403]) {
      acceso.mockResolvedValue({ ok: false, status, error: "no" });
      expect((await borrar(ID)).status).toBe(status);
    }
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it("400 si el id no es válido", async () => {
    for (const id of ["1", "", "../pedidos", `${ID}'`, "x".repeat(41)]) expect((await borrar(id)).status).toBe(400);
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it("borra filtrando a la vez por id y por el usuario de la sesión", async () => {
    const r = await borrar(ID);
    expect(r.status).toBe(204);
    expect(deleteMany).toHaveBeenCalledOnce();
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: ID, usuarioId: "u1" } });
  });

  it("404 si es de otro cliente o no existe, sin distinguir", async () => {
    deleteMany.mockResolvedValue({ count: 0 });
    const r = await borrar(ID);
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ error: "Proyecto no encontrado" });
  });

  it("500 sin detalles si falla la base", async () => {
    deleteMany.mockRejectedValue(new Error("secreto"));
    const r = await borrar(ID);
    expect(r.status).toBe(500);
    expect(JSON.stringify(await r.json())).not.toContain("secreto");
  });
});

describe("los pedidos se conservan al borrar el proyecto", () => {
  it("el borrado no toca los pedidos", async () => {
    await borrar(ID);
    expect(pedidoTocado).not.toHaveBeenCalled();
  });

  it("la base solo les saca la referencia al proyecto (SET NULL), en el esquema y en la migración", () => {
    expect(readFileSync("prisma/schema.prisma", "utf8")).toMatch(/proyecto Proyecto\? @relation\(fields: \[proyectoId\], references: \[id\], onDelete: SetNull\)/);
    expect(readFileSync("prisma/migrations/20261218000200_pedidos/migration.sql", "utf8")).toMatch(
      /"pedidos_proyecto_id_fkey" FOREIGN KEY \("proyecto_id"\) REFERENCES "proyectos"\("id"\) ON DELETE SET NULL/,
    );
  });
});

describe("proyectoApi.borrar", () => {
  it("llama a la ruta y pasa el error del servidor", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 204 })).mockResolvedValueOnce(Response.json({ error: "No" }, { status: 500 }));
    vi.stubGlobal("fetch", fetch);
    expect(await proyectoApi.borrar(ID)).toMatchObject({ ok: true });
    expect(fetch).toHaveBeenCalledWith(`/api/v1/proyectos/${ID}`, expect.objectContaining({ method: "DELETE" }));
    expect(await proyectoApi.borrar(ID)).toMatchObject({ ok: false, status: 500, error: "No" });
    vi.unstubAllGlobals();
  });
});
