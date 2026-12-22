import { beforeEach, describe, expect, it, vi } from "vitest";

const acceso = vi.fn();
const findMany = vi.fn();
const findUnique = vi.fn();
const update = vi.fn();

vi.mock("@/lib/obrix/servidor/permisos", () => ({ requireObrixAdmin: () => acceso() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { local: { findMany: (a: unknown) => findMany(a), findUnique: (a: unknown) => findUnique(a), update: (a: unknown) => update(a) } },
}));

import { GET } from "@/app/api/v1/obrix/admin/locales/route";
import { PUT } from "@/app/api/v1/obrix/admin/locales/[id]/route";

const put = (id: string, cuerpo: unknown) =>
  PUT(new Request("http://x", { method: "PUT", body: JSON.stringify(cuerpo) }) as never, { params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.clearAllMocks();
  acceso.mockResolvedValue({ ok: true, role: "ADMIN" });
});

describe("admin de locales", () => {
  it("solo el ADMIN: 403 para los demás", async () => {
    acceso.mockResolvedValue({ ok: false, status: 403, error: "Sin permiso" });
    expect((await GET()).status).toBe(403);
    expect((await put("1", { estado: "activo" })).status).toBe(403);
    expect(update).not.toHaveBeenCalled();
  });

  it("la lista pone los pendientes primero", async () => {
    findMany.mockResolvedValue([
      { id: 1, estado: "activo", _count: { ofertas: 3 }, usuarios: [] },
      { id: 2, estado: "pendiente", _count: { ofertas: 0 }, usuarios: [] },
    ]);
    const { data } = await (await GET()).json();
    expect(data.map((l: { id: number }) => l.id)).toEqual([2, 1]);
    expect(data[1].ofertas).toBe(3);
  });

  it("activa un local; rechaza estados y ids inválidos; 404 si no existe", async () => {
    findUnique.mockResolvedValue({ id: 2 });
    update.mockResolvedValue({ id: 2, nombre: "Ferre", estado: "activo" });
    expect((await put("2", { estado: "activo" })).status).toBe(200);
    expect(update.mock.calls[0][0]).toMatchObject({ where: { id: 2 }, data: { estado: "activo" } });
    expect((await put("2", { estado: "vip" })).status).toBe(400);
    expect((await put("abc", { estado: "activo" })).status).toBe(400);
    findUnique.mockResolvedValue(null);
    expect((await put("9", { estado: "activo" })).status).toBe(404);
  });
});
