import { beforeEach, describe, expect, it, vi } from "vitest";

const acceso = vi.fn();
const proyecto = vi.fn();
const ofertas = vi.fn();
const pedidos = { findMany: vi.fn(), findFirst: vi.fn(), upsert: vi.fn(), updateMany: vi.fn() };
const limite = vi.fn();

vi.mock("@/lib/auth/apiAuth", () => ({ requireClienteApi: () => acceso() }));
vi.mock("@/lib/rate-limit", () => ({ pedidoRateLimiter: { check: () => limite() } }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    proyecto: { findUnique: (a: unknown) => proyecto(a) },
    oferta: { findMany: (a: unknown) => ofertas(a) },
    pedido: {
      findMany: (a: unknown) => pedidos.findMany(a),
      findFirst: (a: unknown) => pedidos.findFirst(a),
      upsert: (a: unknown) => pedidos.upsert(a),
      updateMany: (a: unknown) => pedidos.updateMany(a),
    },
    $transaction: (ops: Promise<unknown>[]) => Promise.all(ops),
  },
}));

import { POST } from "@/app/api/v1/pedidos/route";
import { PUT } from "@/app/api/v1/pedidos/[id]/nota/route";
import { pedidoService } from "@/lib/services/pedido.service";

const item = (ofertaId: number, packs: number) => ({
  nombre: "Látex interior", cantidad: 30, unidad: "L", producto: "Látex", envases: `${packs} × 20 L`, subtotal: 1, aviso: "No dice el color.", lineas: [{ ofertaId, packs }],
});
const RESULTADO = { mensaje: "m", total: 2500, grupos: [{ local: "Uno", localId: 1, items: [item(10, 2)] }, { local: "Dos", localId: 2, items: [item(20, 1)] }], sinElegir: [] };
const oferta = (id: number, localId: number, precio: number, cambios = {}) => ({
  id, localId, codigoLocal: `C${id}`, nombreOriginal: "LATEX INT 20L", precio, cantidad: 20, stock: true, enUltimaLista: true,
  unidad: { simbolo: "L" }, producto: { nombre: "Látex interior 20 L" }, local: { estado: "activo" }, ...cambios,
});
const pedir = (cuerpo: unknown) => POST(new Request("http://x", { method: "POST", body: JSON.stringify(cuerpo) }) as never);
const valido = { clave: "abc12345-def", total: 2500 };

beforeEach(() => {
  vi.clearAllMocks();
  acceso.mockResolvedValue({ ok: true, userId: "u1", role: "CLIENTE" });
  limite.mockResolvedValue({ allowed: true });
  proyecto.mockResolvedValue({ id: "p1", titulo: "Pintar", resultado: RESULTADO });
  ofertas.mockResolvedValue([oferta(10, 1, 1000), oferta(20, 2, 500)]);
  pedidos.findMany.mockResolvedValue([]);
  pedidos.upsert.mockImplementation(async (a: { create: { localId: number } }) => ({ id: a.create.localId * 100 }));
});

describe("POST /api/v1/pedidos", () => {
  it("sin sesión de cliente no se pide", async () => {
    for (const status of [401, 403]) {
      acceso.mockResolvedValue({ ok: false, status, error: "no" });
      expect((await pedir(valido)).status).toBe(status);
    }
    expect(pedidos.upsert).not.toHaveBeenCalled();
  });

  it("un pedido por local, del cliente de la sesión y con los precios de la base", async () => {
    const r = await pedir({ ...valido, clienteId: "otro", localId: 99 });
    expect(r.status).toBe(201);
    expect((await r.json()).data).toEqual({ ids: [100, 200] });
    expect(proyecto.mock.calls[0][0].where).toEqual({ usuarioId_clave: { usuarioId: "u1", clave: valido.clave } });
    const [a, b] = pedidos.upsert.mock.calls.map(([x]) => x.create);
    expect(a).toMatchObject({ clienteId: "u1", localId: 1, proyectoId: "p1", titulo: "Pintar", total: 2000 });
    expect(a.items).toEqual([
      { ofertaId: 10, codigo: "C10", producto: "Látex interior 20 L", envase: "20 L", packs: 2, precio: 1000, subtotal: 2000, para: "Látex interior", aviso: "No dice el color." },
    ]);
    expect(b).toMatchObject({ clienteId: "u1", localId: 2, total: 500 });
  });

  it("si cambiaron los precios no pide: 409 con el total de hoy, y con ese total sí", async () => {
    ofertas.mockResolvedValue([oferta(10, 1, 1100), oferta(20, 2, 500)]);
    const r = await pedir(valido);
    expect(r.status).toBe(409);
    expect((await r.json()).details).toEqual([{ path: "total", message: "2700" }]);
    expect(pedidos.upsert).not.toHaveBeenCalled();
    expect((await pedir({ ...valido, total: 2700 })).status).toBe(201);
  });

  it("no pide lo que el local ya no tiene, lo que es de otro local ni a un local suspendido", async () => {
    for (const x of [null, oferta(10, 1, 1000, { stock: false }), oferta(10, 1, 1000, { enUltimaLista: false }), oferta(10, 7, 1000), oferta(10, 1, 1000, { local: { estado: "suspendido" } })]) {
      ofertas.mockResolvedValue([x, oferta(20, 2, 500)].filter(Boolean));
      expect((await pedir(valido)).status).toBe(409);
    }
    expect(pedidos.upsert).not.toHaveBeenCalled();
  });

  it("repetir el mismo pedido devuelve los que ya están", async () => {
    pedidos.findMany.mockResolvedValue([{ id: 100 }, { id: 200 }]);
    expect((await (await pedir(valido)).json()).data).toEqual({ ids: [100, 200] });
    expect(pedidos.upsert).not.toHaveBeenCalled();
  });

  it("una recomendación inexistente es 404; una vieja, sin los datos de las ofertas, 409", async () => {
    proyecto.mockResolvedValueOnce(null);
    expect((await pedir(valido)).status).toBe(404);
    const viejo = { ...RESULTADO, grupos: [{ local: "Uno", items: [{ ...item(10, 2), lineas: undefined }] }] };
    proyecto.mockResolvedValueOnce({ id: "p1", titulo: "Pintar", resultado: viejo });
    expect((await pedir(valido)).status).toBe(409);
  });

  it("datos inválidos: 400; demasiados seguidos: 429", async () => {
    expect((await pedir({ clave: "x", total: 1 })).status).toBe(400);
    expect((await pedir({ clave: valido.clave })).status).toBe(400);
    limite.mockResolvedValue({ allowed: false });
    expect((await pedir(valido)).status).toBe(429);
  });
});

describe("PUT /api/v1/pedidos/[id]/nota", () => {
  const guardar = (id: string, cuerpo: unknown) =>
    PUT(new Request("http://x", { method: "PUT", body: JSON.stringify(cuerpo) }) as never, { params: Promise.resolve({ id }) });

  it("cambia solo un pedido propio", async () => {
    pedidos.updateMany.mockResolvedValue({ count: 1 });
    const r = await guardar("12", { nota: "  Paso el sábado  " });
    expect((await r.json()).data).toEqual({ nota: "Paso el sábado" });
    expect(pedidos.updateMany.mock.calls[0][0]).toMatchObject({ where: { id: 12, clienteId: "u1" }, data: { nota: "Paso el sábado" } });
  });

  it("404 si es de otro o no es un número; 400 si es muy larga; 403 sin permiso", async () => {
    pedidos.updateMany.mockResolvedValue({ count: 0 });
    expect((await guardar("12", { nota: "x" })).status).toBe(404);
    expect((await guardar("12x", { nota: "x" })).status).toBe(404);
    expect((await guardar("12", { nota: "x".repeat(1001) })).status).toBe(400);
    acceso.mockResolvedValue({ ok: false, status: 403, error: "no" });
    expect((await guardar("12", { nota: "x" })).status).toBe(403);
  });
});

describe("lecturas", () => {
  it("cada uno ve solo lo suyo", async () => {
    await pedidoService.obtenerDeCliente("u1", 5);
    await pedidoService.obtenerDeLocal(3, 5);
    expect(pedidos.findFirst.mock.calls.map(([a]) => a.where)).toEqual([{ id: 5, clienteId: "u1" }, { id: 5, localId: 3 }]);
    await pedidoService.listarDeCliente("u1");
    await pedidoService.listarDeLocal(3);
    expect(pedidos.findMany.mock.calls.map(([a]) => a.where)).toEqual([{ clienteId: "u1" }, { localId: 3 }]);
  });
});
