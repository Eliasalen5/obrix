import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const { resolveIdentity, findUnique, api, datos, escribirObrix, leerObrix } = vi.hoisted(() => ({
  resolveIdentity: vi.fn(),
  findUnique: vi.fn(),
  escribirObrix: vi.fn(),
  leerObrix: vi.fn(),
  datos: {
    locales: [{ id: 1 }, { id: 2 }],
    unidades: [{ codigo: "C62" }],
    ofertas: [
      { id: 10, localId: 1, codigoLocal: "A1" },
      { id: 20, localId: 2, codigoLocal: "B1" },
    ],
    importaciones: [
      { id: 100, localId: 1 },
      { id: 200, localId: 2 },
    ],
  },
  api: {
    obtenerLocales: vi.fn(), obtenerMarcas: vi.fn(), obtenerCategorias: vi.fn(), obtenerAtributosDeCategoria: vi.fn(),
    ofertasDelLocal: vi.fn(), crearOferta: vi.fn(), crearProductoYOferta: vi.fn(),
    actualizarOferta: vi.fn(), eliminarOferta: vi.fn(),
    buscarParecidos: vi.fn(), sugerirClasificacion: vi.fn(),
    guardarMapeo: vi.fn(), confirmarImportacion: vi.fn(), obtenerImportaciones: vi.fn(), obtenerFilasImportacion: vi.fn(),
  },
}));

vi.mock("@/lib/auth/token", () => ({ resolveIdentity: () => resolveIdentity() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { usuario: { findUnique: (a: unknown) => findUnique(a) }, local: { findUnique: async () => ({ estado: "activo" }) } },
}));
vi.mock("@/lib/obrix/servidor/contexto", () => ({ obtenerDatos: () => datos }));
vi.mock("@/lib/obrix/servidor/persistencia", () => ({
  leerObrix: (fn: () => Promise<unknown>, o: unknown) => leerObrix(fn, o),
  escribirObrix: (fn: () => Promise<unknown>, o: unknown) => escribirObrix(fn, o),
}));
vi.mock("@/lib/obrix/servidor/api", () => ({
  ErrorDeDatos: class ErrorDeDatos extends Error {},
  ...api,
}));

import * as referencias from "@/app/api/v1/obrix/local/referencias/route";
import * as atributos from "@/app/api/v1/obrix/local/categorias/[id]/atributos/route";
import * as ofertas from "@/app/api/v1/obrix/local/ofertas/route";
import * as nuevo from "@/app/api/v1/obrix/local/ofertas/nuevo-producto/route";
import * as oferta from "@/app/api/v1/obrix/local/ofertas/[id]/route";
import * as parecidos from "@/app/api/v1/obrix/local/parecidos/route";
import * as clasificacion from "@/app/api/v1/obrix/local/clasificacion/route";
import * as mapeo from "@/app/api/v1/obrix/local/mapeo/route";
import * as importaciones from "@/app/api/v1/obrix/local/importaciones/route";
import * as filas from "@/app/api/v1/obrix/local/importaciones/[id]/filas/route";

const req = (url: string, method = "GET", body?: unknown) =>
  new NextRequest(`http://localhost${url}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
  });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

const OFERTA = { codigoLocal: "X1", nombreOriginal: "Tarugo 8 mm", precio: 100, cantidad: 100, unidadCodigo: "C62" };
const PRODUCTO = { nombre: "Tarugo 8", categoriaId: 5, contenido: 100, unidadCodigo: "C62" };

const como = (role: string, localId: number | null = null) => {
  resolveIdentity.mockResolvedValue({ userId: "u", role });
  findUnique.mockResolvedValue({ nombre: "Persona", localId });
};

beforeEach(() => {
  resolveIdentity.mockReset();
  findUnique.mockReset();
  escribirObrix.mockReset().mockImplementation((fn: () => Promise<unknown>) => fn());
  leerObrix.mockReset().mockImplementation((fn: () => Promise<unknown>) => fn());
  Object.values(api).forEach((f) => f.mockReset());
});

const TODAS: Array<[string, () => Promise<Response>]> = [
  ["GET referencias", () => referencias.GET(req("/x"))],
  ["GET categorias/id/atributos", () => atributos.GET(req("/x"), ctx("1"))],
  ["GET ofertas", () => ofertas.GET(req("/x"))],
  ["POST ofertas", () => ofertas.POST(req("/x", "POST", { productoId: 1, oferta: OFERTA }))],
  ["POST nuevo-producto", () => nuevo.POST(req("/x", "POST", { producto: PRODUCTO, oferta: OFERTA }))],
  ["PUT ofertas/id", () => oferta.PUT(req("/x", "PUT", { precio: 5 }), ctx("10"))],
  ["DELETE ofertas/id", () => oferta.DELETE(req("/x", "DELETE"), ctx("10"))],
  ["GET parecidos", () => parecidos.GET(req("/x?texto=a"))],
  ["GET clasificacion", () => clasificacion.GET(req("/x?texto=a"))],
  ["PUT mapeo", () => mapeo.PUT(req("/x", "PUT", { nombre: "N" }))],
  ["GET importaciones", () => importaciones.GET(req("/x"))],
  ["POST importaciones", () => importaciones.POST(req("/x", "POST", { archivoNombre: "a.csv", mapeo: { nombre: "N" }, filas: [{ N: "x" }] }))],
  ["GET importaciones/id/filas", () => filas.GET(req("/x"), ctx("100"))],
];

describe("🔒 permisos de las rutas del comercio", () => {
  it.each(TODAS)("%s: sin sesión → 401", async (_n, llamar) => {
    resolveIdentity.mockResolvedValue(null);
    expect((await llamar()).status).toBe(401);
    expect(escribirObrix).not.toHaveBeenCalled();
    expect(leerObrix).not.toHaveBeenCalled();
  });

  it.each(TODAS)("%s: CLIENTE → 403", async (_n, llamar) => {
    como("CLIENTE");
    expect((await llamar()).status).toBe(403);
    expect(escribirObrix).not.toHaveBeenCalled();
    expect(leerObrix).not.toHaveBeenCalled();
  });

  it.each(TODAS)("%s: COMERCIO sin local asignado → 403", async (_n, llamar) => {
    como("COMERCIO", null);
    expect((await llamar()).status).toBe(403);
    expect(escribirObrix).not.toHaveBeenCalled();
    expect(leerObrix).not.toHaveBeenCalled();
  });

  it.each(TODAS)("%s: ADMIN sin indicar local → 400", async (_n, llamar) => {
    como("ADMIN");
    expect((await llamar()).status).toBe(400);
    expect(escribirObrix).not.toHaveBeenCalled();
    expect(leerObrix).not.toHaveBeenCalled();
  });
});

describe("aislamiento entre locales", () => {
  it("un COMERCIO opera sobre SU local aunque mande otro localId", async () => {
    como("COMERCIO", 1);
    api.ofertasDelLocal.mockResolvedValue([]);
    expect((await ofertas.GET(req("/x?localId=2"))).status).toBe(200);
    expect(api.ofertasDelLocal).toHaveBeenCalledWith(1);

    api.crearOferta.mockResolvedValue({ id: 1 });
    await ofertas.POST(req("/x?localId=2", "POST", { productoId: 7, oferta: OFERTA }));
    expect(api.crearOferta).toHaveBeenCalledWith(1, 7, expect.objectContaining({ codigoLocal: "X1" }));
  });

  it("un ADMIN elige el local con ?localId", async () => {
    como("ADMIN");
    api.ofertasDelLocal.mockResolvedValue([]);
    await ofertas.GET(req("/x?localId=2"));
    expect(api.ofertasDelLocal).toHaveBeenCalledWith(2);
  });

  it("no puede modificar ni borrar una oferta de otro local", async () => {
    como("COMERCIO", 1);
    expect((await oferta.PUT(req("/x", "PUT", { precio: 5 }), ctx("20"))).status).toBe(400);
    expect((await oferta.DELETE(req("/x", "DELETE"), ctx("20"))).status).toBe(400);
    expect(api.actualizarOferta).not.toHaveBeenCalled();
    expect(api.eliminarOferta).not.toHaveBeenCalled();

    api.actualizarOferta.mockResolvedValue({ id: 10 });
    expect((await oferta.PUT(req("/x", "PUT", { precio: 5 }), ctx("10"))).status).toBe(200);
    expect(api.actualizarOferta).toHaveBeenCalledWith(10, { precio: 5 }, { soloAprobados: true });
    expect((await oferta.DELETE(req("/x", "DELETE"), ctx("10"))).status).toBe(204);
  });

  it("un comercio puede cambiar el producto del catálogo de su oferta, solo con productos aprobados", async () => {
    como("COMERCIO", 1);
    api.actualizarOferta.mockResolvedValue({ id: 10 });
    expect((await oferta.PUT(req("/x", "PUT", { productoId: 7 }), ctx("10"))).status).toBe(200);
    expect(api.actualizarOferta).toHaveBeenLastCalledWith(10, { productoId: 7 }, { soloAprobados: true });
    expect((await oferta.PUT(req("/x", "PUT", { productoId: 0 }), ctx("10"))).status).toBe(400);
  });

  it("no puede ver las filas de la importación de otro local", async () => {
    como("COMERCIO", 1);
    expect((await filas.GET(req("/x"), ctx("200"))).status).toBe(400);
    expect(api.obtenerFilasImportacion).not.toHaveBeenCalled();
    api.obtenerFilasImportacion.mockResolvedValue([]);
    expect((await filas.GET(req("/x"), ctx("100"))).status).toBe(200);
    expect(leerObrix).toHaveBeenLastCalledWith(expect.any(Function), expect.objectContaining({ filas: true }));
  });
});

describe("validación del cuerpo", () => {
  beforeEach(() => como("COMERCIO", 1));

  it("rechaza ofertas inválidas sin escribir", async () => {
    const malas = [
      { productoId: 1, oferta: { ...OFERTA, precio: 0 } },
      { productoId: 1, oferta: { ...OFERTA, precio: "100" } },
      { productoId: 0, oferta: OFERTA },
      { oferta: OFERTA },
    ];
    for (const b of malas) expect((await ofertas.POST(req("/x", "POST", b))).status).toBe(400);
    expect((await oferta.PUT(req("/x", "PUT", {}), ctx("10"))).status).toBe(400);
    expect(escribirObrix).not.toHaveBeenCalled();
  });

  it("un comercio no puede decidir el estado del producto nuevo", async () => {
    api.crearProductoYOferta.mockResolvedValue({});
    await nuevo.POST(req("/x", "POST", { producto: { ...PRODUCTO, estado: "aprobado" }, oferta: OFERTA }));
    const [, producto] = api.crearProductoYOferta.mock.calls[0];
    expect(producto).not.toHaveProperty("estado");
  });

  it("mapeo: solo campos conocidos", async () => {
    expect((await mapeo.PUT(req("/x", "PUT", { precio: "P", hack: "x" }))).status).toBe(400);
    api.guardarMapeo.mockResolvedValue(undefined);
    expect((await mapeo.PUT(req("/x", "PUT", { precio: "P" }))).status).toBe(200);
  });

  it("importación: sin filas, con demasiadas o con valores enormes → 400", async () => {
    const base = { archivoNombre: "a.csv", mapeo: { nombre: "N" } };
    expect((await importaciones.POST(req("/x", "POST", { ...base, filas: [] }))).status).toBe(400);
    const muchas = Array.from({ length: 5001 }, () => ({ N: "x" }));
    expect((await importaciones.POST(req("/x", "POST", { ...base, filas: muchas }))).status).toBe(400);
    expect((await importaciones.POST(req("/x", "POST", { ...base, filas: [{ N: "x".repeat(1001) }] }))).status).toBe(400);
    expect(escribirObrix).not.toHaveBeenCalled();
  });

  it("textos de ayuda: exigen texto", async () => {
    expect((await parecidos.GET(req("/x"))).status).toBe(400);
    expect((await clasificacion.GET(req("/x?texto="))).status).toBe(400);
  });
});

describe("importación: las filas se validan de nuevo en el servidor", () => {
  beforeEach(() => como("COMERCIO", 1));
  const mapeoOk = { codigo_local: "Código", nombre: "Producto", precio: "Precio" };

  it("manda al motor las filas ya revisadas, con sus errores", async () => {
    api.confirmarImportacion.mockResolvedValue({ id: 5 });
    const res = await importaciones.POST(
      req("/x", "POST", {
        archivoNombre: "lista.csv",
        mapeo: mapeoOk,
        filas: [
          { Código: "A1", Producto: "Tarugo 8 mm x 100", Precio: "1500" },
          { Código: "A2", Producto: "Sin precio", Precio: "" },
        ],
      }),
    );
    expect(res.status).toBe(201);
    const [localId, nombre, , validadas] = api.confirmarImportacion.mock.calls[0];
    expect(localId).toBe(1);
    expect(nombre).toBe("lista.csv");
    // La primera sirve (con o sin avisos); la segunda no tiene precio y no se importa.
    expect(validadas[0].valores).not.toBeNull();
    expect(validadas[1].estado).toBe("error");
    expect(validadas[1].valores).toBeNull();
  });

  it("exige las columnas obligatorias en el mapeo", async () => {
    const res = await importaciones.POST(
      req("/x", "POST", { archivoNombre: "a.csv", mapeo: { nombre: "Producto" }, filas: [{ Producto: "x" }] }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/código del local/);
    expect(api.confirmarImportacion).not.toHaveBeenCalled();
  });

  it("si ninguna fila sirve, no importa nada", async () => {
    const res = await importaciones.POST(
      req("/x", "POST", { archivoNombre: "a.csv", mapeo: mapeoOk, filas: [{ Código: "", Producto: "", Precio: "" }] }),
    );
    expect(res.status).toBe(400);
    expect(api.confirmarImportacion).not.toHaveBeenCalled();
  });
});
