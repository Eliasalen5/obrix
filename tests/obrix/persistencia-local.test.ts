import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { guardarDiferencias } from "@/lib/obrix/servidor/persistencia";
import type { Datos, Local } from "@/lib/obrix/dominio/tipos";

const local = (id: number, cambios: Partial<Local> = {}): Local => ({ id, nombre: "L", direccion: "", zona: "CABA", telefono: "", mapeoExcel: null, estado: "activo", ...cambios });
const datos = (locales: Local[]) => ({ locales }) as unknown as Datos;

describe("el estado del local al guardar", () => {
  const cliente = () => ({ local: { update: vi.fn(), createMany: vi.fn() }, $executeRawUnsafe: vi.fn() });

  it("cambiar otro dato no escribe el estado: no puede pisar una suspensión", async () => {
    const c = cliente();
    await guardarDiferencias(c as never, datos([local(1)]), datos([local(1, { zona: "La Plata" })]));
    const { data } = c.local.update.mock.calls[0][0];
    expect(data.zona).toBe("La Plata");
    expect(data).not.toHaveProperty("estado");
  });

  it("un local nuevo se crea con su estado", async () => {
    const c = cliente();
    await guardarDiferencias(c as never, datos([]), datos([local(1)]));
    expect(c.local.createMany.mock.calls[0][0].data[0].estado).toBe("activo");
  });
});
