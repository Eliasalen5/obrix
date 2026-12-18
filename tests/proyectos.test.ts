import { beforeEach, describe, expect, it, vi } from "vitest";

const acceso = vi.fn();
const upsert = vi.fn();
const findMany = vi.fn();
const findFirst = vi.fn();
const deleteMany = vi.fn();

vi.mock("@/lib/auth/apiAuth", () => ({ requireClienteApi: () => acceso() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    proyecto: {
      upsert: (a: unknown) => upsert(a),
      findMany: (a: unknown) => findMany(a),
      findFirst: (a: unknown) => findFirst(a),
      deleteMany: (a: unknown) => deleteMany(a),
    },
  },
}));

import { POST } from "@/app/api/v1/proyectos/route";
import { grupoPorFecha } from "@/lib/proyectos/formato";
import { proyectoService } from "@/lib/services/proyecto.service";

const valido = {
  clave: "abc12345-def",
  turnos: [{ rol: "hola", texto: "Hola" }, { rol: "cli", texto: "Quiero pintar un cuarto" }],
  resultado: {
    mensaje: "Te conviene este local",
    total: 100,
    grupos: [{ local: "Pinturería", items: [{ nombre: "Látex", cantidad: 4, unidad: "L", producto: "X", envases: "1 × 4 L", subtotal: 100 }] }],
    sinElegir: [],
    zona: "Baradero",
  },
};
const pedir = (cuerpo: unknown) => POST(new Request("http://x", { method: "POST", body: JSON.stringify(cuerpo) }) as never);

beforeEach(() => {
  vi.clearAllMocks();
  acceso.mockResolvedValue({ ok: true, userId: "u1", role: "CLIENTE" });
  upsert.mockResolvedValue({ id: "p1" });
  findMany.mockResolvedValue([]);
});

describe("POST /api/v1/proyectos", () => {
  it("sin sesión de cliente no guarda nada", async () => {
    for (const status of [401, 403]) {
      acceso.mockResolvedValue({ ok: false, status, error: "no" });
      expect((await pedir(valido)).status).toBe(status);
    }
    expect(upsert).not.toHaveBeenCalled();
  });

  it("guarda con el usuario de la sesión (ignora el del cuerpo) y una sola fila por conversación", async () => {
    expect((await pedir({ ...valido, usuarioId: "otro" })).status).toBe(200);
    const arg = upsert.mock.calls[0][0];
    expect(arg.where).toEqual({ usuarioId_clave: { usuarioId: "u1", clave: valido.clave } });
    expect(arg.create).toMatchObject({ usuarioId: "u1", titulo: "Quiero pintar un cuarto", total: 100, locales: "Pinturería" });
  });

  it("usa el título que entendió la IA y conserva los datos para releer la lista", async () => {
    const item = { ...valido.resultado.grupos[0].items[0], sobra: "1 L", aviso: "no dice si es «blanco»." };
    const resultado = { ...valido.resultado, grupos: [{ local: "Pinturería", direccion: "Calle 1", items: [item] }] };
    expect((await pedir({ ...valido, titulo: "pintar un cuarto", resultado })).status).toBe(200);
    expect(upsert.mock.calls[0][0].create).toMatchObject({ titulo: "Pintar un cuarto", resultado });
  });

  it("sin resultado no se guarda: 400", async () => {
    expect((await pedir({ ...valido, resultado: { ...valido.resultado, grupos: [] } })).status).toBe(400);
    expect((await pedir({ ...valido, resultado: undefined })).status).toBe(400);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("413 si el cuerpo es enorme", async () => {
    expect((await pedir({ relleno: "x".repeat(600 * 1024) })).status).toBe(413);
  });
});

describe("grupos del historial", () => {
  it("cuenta los días en hora argentina", () => {
    const ahora = new Date("2026-12-18T02:30:00Z"); // 17/12 23:30 en Argentina
    const grupo = (x: string) => grupoPorFecha(new Date(x), ahora);
    expect(grupo("2026-12-17T03:30:00Z")).toBe("Hoy");
    expect(grupo("2026-12-17T02:30:00Z")).toBe("Ayer");
    expect(grupo("2026-12-12T15:00:00Z")).toBe("Últimos 7 días");
    expect(grupo("2026-12-01T15:00:00Z")).toBe("Últimos 30 días");
    expect(grupo("2026-10-01T15:00:00Z")).toBe("Más antiguos");
  });
});

describe("proyectoService.obtener", () => {
  it("filtra siempre por el usuario dueño", async () => {
    await proyectoService.obtener("u1", "p9");
    expect(findFirst).toHaveBeenCalledWith({ where: { id: "p9", usuarioId: "u1" } });
  });
});
