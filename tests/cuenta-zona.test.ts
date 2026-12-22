import { beforeEach, describe, expect, it, vi } from "vitest";

const resolveIdentity = vi.fn();
const findUnique = vi.fn();
const update = vi.fn();

vi.mock("@/lib/auth/token", () => ({ resolveIdentity: () => resolveIdentity() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { usuario: { findUnique: (a: unknown) => findUnique(a), update: (a: unknown) => update(a) } },
}));

import { GET, PUT } from "@/app/api/v1/cuenta/zona/route";

const put = (cuerpo: unknown) => PUT(new Request("http://x", { method: "PUT", body: JSON.stringify(cuerpo) }) as never);

beforeEach(() => {
  vi.clearAllMocks();
  resolveIdentity.mockResolvedValue({ userId: "u1", role: "CLIENTE" });
  update.mockResolvedValue({ id: "u1" });
});

describe("zona del perfil: /api/v1/cuenta/zona", () => {
  it("sin sesión: 401 y no toca la base", async () => {
    resolveIdentity.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    expect((await put({ zona: "Baradero" })).status).toBe(401);
    expect(findUnique).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("lee la zona del usuario de la sesión; una que ya no está en la lista vuelve como null", async () => {
    findUnique.mockResolvedValue({ zona: "San Pedro" });
    const r = await GET();
    expect(r.status).toBe(200);
    expect((await r.json()).data).toEqual({ zona: "San Pedro" });
    expect(findUnique.mock.calls[0][0].where).toEqual({ id: "u1" });

    findUnique.mockResolvedValue({ zona: "" });
    expect((await (await GET()).json()).data).toEqual({ zona: null });
  });

  it("guarda en el usuario de la sesión (ignora un id del cuerpo), con cualquier rol", async () => {
    for (const role of ["CLIENTE", "COMERCIO", "ADMIN"]) {
      resolveIdentity.mockResolvedValue({ userId: `id-${role}`, role });
      expect((await put({ zona: "Baradero", usuarioId: "otro" })).status).toBe(200);
      expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ where: { id: `id-${role}` }, data: { zona: "Baradero" } }));
    }
  });

  it("solo zonas de la lista: 400", async () => {
    for (const cuerpo of [{ zona: "Palermo" }, { zona: "" }, { lat: -34.6, lng: -58.4 }, null]) {
      expect((await put(cuerpo)).status).toBe(400);
    }
    expect(update).not.toHaveBeenCalled();
  });
});
