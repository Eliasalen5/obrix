import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const { resolveIdentity, findUnique, api, escribirObrix } = vi.hoisted(() => ({
  resolveIdentity: vi.fn(),
  findUnique: vi.fn(),
  escribirObrix: vi.fn(),
  api: {
    obtenerCategorias: vi.fn(), guardarCategoria: vi.fn(), eliminarCategoria: vi.fn(),
    obtenerAtributosPropios: vi.fn(), obtenerAtributosDeCategoria: vi.fn(),
    guardarAtributo: vi.fn(), eliminarAtributo: vi.fn(),
    obtenerMarcas: vi.fn(), guardarMarca: vi.fn(), eliminarMarca: vi.fn(),
    obtenerSinonimos: vi.fn(), guardarSinonimo: vi.fn(), eliminarSinonimo: vi.fn(),
    listarProductos: vi.fn(), obtenerProducto: vi.fn(), guardarProducto: vi.fn(), eliminarProducto: vi.fn(),
    obtenerTipos: vi.fn(), guardarTipo: vi.fn(), sugerirTipo: vi.fn(),
  },
}));

vi.mock("@/lib/auth/token", () => ({ resolveIdentity: () => resolveIdentity() }));
vi.mock("@/lib/prisma", () => ({ prisma: { usuario: { findUnique: (a: unknown) => findUnique(a) } } }));
vi.mock("@/lib/obrix/servidor/persistencia", () => ({
  leerObrix: (fn: () => Promise<unknown>) => fn(),
  escribirObrix: (fn: () => Promise<unknown>, o: unknown) => escribirObrix(fn, o),
}));
vi.mock("@/lib/obrix/servidor/api", () => ({
  ErrorDeDatos: class ErrorDeDatos extends Error {},
  ...api,
}));

import * as categorias from "@/app/api/v1/obrix/admin/categorias/route";
import * as categoria from "@/app/api/v1/obrix/admin/categorias/[id]/route";
import * as atributosDeCategoria from "@/app/api/v1/obrix/admin/categorias/[id]/atributos/route";
import * as atributos from "@/app/api/v1/obrix/admin/atributos/route";
import * as atributo from "@/app/api/v1/obrix/admin/atributos/[id]/route";
import * as marcas from "@/app/api/v1/obrix/admin/marcas/route";
import * as marca from "@/app/api/v1/obrix/admin/marcas/[id]/route";
import * as sinonimos from "@/app/api/v1/obrix/admin/sinonimos/route";
import * as sinonimo from "@/app/api/v1/obrix/admin/sinonimos/[id]/route";
import * as productos from "@/app/api/v1/obrix/admin/productos/route";
import * as producto from "@/app/api/v1/obrix/admin/productos/[id]/route";
import * as tipos from "@/app/api/v1/obrix/admin/tipos/route";
import * as tipo from "@/app/api/v1/obrix/admin/tipos/[id]/route";
import * as sugerir from "@/app/api/v1/obrix/admin/tipos/sugerir/route";
import { ErrorDeDatos } from "@/lib/obrix/servidor/api";

const req = (url: string, method = "GET", body?: unknown) =>
  new NextRequest(`http://localhost${url}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
  });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

const comoAdmin = () => {
  resolveIdentity.mockResolvedValue({ userId: "u1", role: "ADMIN" });
  findUnique.mockResolvedValue({ nombre: "Ana Admin", localId: null });
};

beforeEach(() => {
  resolveIdentity.mockReset();
  findUnique.mockReset();
  escribirObrix.mockReset().mockImplementation((fn: () => Promise<unknown>) => fn());
  Object.values(api).forEach((f) => f.mockReset());
});

// Todas las rutas del admin con una llamada válida.
const TODAS: Array<[string, () => Promise<Response>]> = [
  ["GET categorias", () => categorias.GET()],
  ["POST categorias", () => categorias.POST(req("/x", "POST", { nombre: "A" }))],
  ["PUT categorias/id", () => categoria.PUT(req("/x", "PUT", { nombre: "A" }), ctx("1"))],
  ["DELETE categorias/id", () => categoria.DELETE(req("/x", "DELETE"), ctx("1"))],
  ["GET categorias/id/atributos", () => atributosDeCategoria.GET(req("/x"), ctx("1"))],
  ["POST atributos", () => atributos.POST(req("/x", "POST", { categoriaId: 1, clave: "a", nombre: "A", tipo: "texto" }))],
  ["PUT atributos/id", () => atributo.PUT(req("/x", "PUT", { categoriaId: 1, clave: "a", nombre: "A", tipo: "texto" }), ctx("1"))],
  ["DELETE atributos/id", () => atributo.DELETE(req("/x", "DELETE"), ctx("1"))],
  ["GET marcas", () => marcas.GET()],
  ["POST marcas", () => marcas.POST(req("/x", "POST", { nombre: "M" }))],
  ["PUT marcas/id", () => marca.PUT(req("/x", "PUT", { nombre: "M" }), ctx("1"))],
  ["DELETE marcas/id", () => marca.DELETE(req("/x", "DELETE"), ctx("1"))],
  ["GET sinonimos", () => sinonimos.GET()],
  ["POST sinonimos", () => sinonimos.POST(req("/x", "POST", { termino: "a", equivaleA: "b" }))],
  ["PUT sinonimos/id", () => sinonimo.PUT(req("/x", "PUT", { termino: "a", equivaleA: "b" }), ctx("1"))],
  ["DELETE sinonimos/id", () => sinonimo.DELETE(req("/x", "DELETE"), ctx("1"))],
  ["GET productos", () => productos.GET(req("/x"))],
  ["POST productos", () => productos.POST(req("/x", "POST", { nombre: "P", categoriaId: 1, contenido: 1, unidadCodigo: "C62" }))],
  ["GET productos/id", () => producto.GET(req("/x"), ctx("1"))],
  ["PUT productos/id", () => producto.PUT(req("/x", "PUT", { nombre: "P", categoriaId: 1, contenido: 1, unidadCodigo: "C62" }), ctx("1"))],
  ["DELETE productos/id", () => producto.DELETE(req("/x", "DELETE"), ctx("1"))],
  ["GET tipos", () => tipos.GET()],
  ["PUT tipos/id", () => tipo.PUT(req("/x", "PUT", { activo: false }), ctx("hierro_8"))],
  ["GET tipos/sugerir", () => sugerir.GET(req("/x?texto=latex"))],
];

describe("🔒 permisos: solo ADMIN toca el catálogo", () => {
  it.each(TODAS)("%s: sin sesión → 401", async (_n, llamar) => {
    resolveIdentity.mockResolvedValue(null);
    expect((await llamar()).status).toBe(401);
    expect(escribirObrix).not.toHaveBeenCalled();
  });

  it.each(TODAS)("%s: CLIENTE y COMERCIO → 403, sin tocar la base", async (_n, llamar) => {
    for (const role of ["CLIENTE", "COMERCIO"]) {
      resolveIdentity.mockResolvedValue({ userId: "u2", role });
      findUnique.mockResolvedValue({ nombre: "X", localId: 1 });
      expect((await llamar()).status).toBe(403);
    }
    expect(escribirObrix).not.toHaveBeenCalled();
    for (const f of Object.values(api)) expect(f).not.toHaveBeenCalled();
  });
});

describe("catálogo del admin", () => {
  beforeEach(comoAdmin);

  it("alta de marca: 201 con { data } y limpia el cuerpo", async () => {
    api.guardarMarca.mockResolvedValue({ id: 9, nombre: "Nueva", alias: [] });
    const res = await marcas.POST(req("/x", "POST", { nombre: "  Nueva  ", alias: ["nv"] }));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ data: { id: 9, nombre: "Nueva", alias: [] } });
    expect(api.guardarMarca).toHaveBeenCalledWith(null, "Nueva", ["nv"]);
    expect(escribirObrix).toHaveBeenCalledWith(expect.any(Function), { revisor: "Ana Admin" });
  });

  it("modificación usa el id de la URL", async () => {
    api.guardarMarca.mockResolvedValue({ id: 4 });
    expect((await marca.PUT(req("/x", "PUT", { nombre: "M" }), ctx("4"))).status).toBe(200);
    expect(api.guardarMarca).toHaveBeenCalledWith(4, "M", []);
  });

  it("baja: 204 sin cuerpo", async () => {
    api.eliminarMarca.mockResolvedValue(undefined);
    const res = await marca.DELETE(req("/x", "DELETE"), ctx("4"));
    expect(res.status).toBe(204);
    expect(api.eliminarMarca).toHaveBeenCalledWith(4);
  });

  it("una regla de negocio que frena la operación → 400 con su mensaje", async () => {
    api.eliminarMarca.mockRejectedValue(new ErrorDeDatos("La usan 3 producto(s)."));
    const res = await marca.DELETE(req("/x", "DELETE"), ctx("4"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "La usan 3 producto(s)." });
  });

  it("un choque de la base (valor repetido) → 409", async () => {
    api.guardarSinonimo.mockRejectedValue(Object.assign(new Error("dup"), { code: "P2002" }));
    expect((await sinonimos.POST(req("/x", "POST", { termino: "a", equivaleA: "b" }))).status).toBe(409);
  });

  it("cuerpo inválido → 400 y no escribe", async () => {
    for (const r of [
      await categorias.POST(req("/x", "POST", { nombre: "" })),
      await atributos.POST(req("/x", "POST", { categoriaId: 1, nombre: "A", tipo: "otro" })),
      await productos.POST(req("/x", "POST", { nombre: "P", categoriaId: 1, contenido: -2, unidadCodigo: "C62" })),
      await tipo.PUT(req("/x", "PUT", {}), ctx("hierro_8")),
    ]) {
      expect(r.status).toBe(400);
    }
    expect(escribirObrix).not.toHaveBeenCalled();
  });

  it("ids inválidos en la URL → 400", async () => {
    expect((await marca.PUT(req("/x", "PUT", { nombre: "M" }), ctx("abc"))).status).toBe(400);
    expect((await producto.DELETE(req("/x", "DELETE"), ctx("0"))).status).toBe(400);
    expect((await tipo.PUT(req("/x", "PUT", { activo: true }), ctx("Mal Id!"))).status).toBe(400);
    expect(escribirObrix).not.toHaveBeenCalled();
  });

  it("producto inexistente → 404", async () => {
    api.obtenerProducto.mockResolvedValue(null);
    expect((await producto.GET(req("/x"), ctx("99"))).status).toBe(404);
  });

  it("listado de productos pasa el filtro validado", async () => {
    api.listarProductos.mockResolvedValue([]);
    await productos.GET(req("/x?texto=latex&categoriaId=5&estado=provisorio"));
    expect(api.listarProductos).toHaveBeenCalledWith({ texto: "latex", categoriaId: 5, estado: "provisorio" });
    expect((await productos.GET(req("/x?estado=cualquiera"))).status).toBe(400);
  });

  it("atributos de una categoría: propios y heredados", async () => {
    api.obtenerAtributosPropios.mockResolvedValue([{ id: 1 }]);
    api.obtenerAtributosDeCategoria.mockResolvedValue([{ id: 1 }, { id: 2 }]);
    const res = await atributosDeCategoria.GET(req("/x"), ctx("7"));
    expect((await res.json()).data).toEqual({ propios: [{ id: 1 }], todos: [{ id: 1 }, { id: 2 }] });
  });

  it("tipo: guarda dónde cae y si está en uso", async () => {
    api.guardarTipo.mockResolvedValue({ id: "hierro_8" });
    await tipo.PUT(req("/x", "PUT", { categoriaId: 12, activo: false }), ctx("hierro_8"));
    expect(api.guardarTipo).toHaveBeenCalledWith("hierro_8", { categoriaId: 12, activo: false });
  });
});
