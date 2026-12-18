import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const { check, api } = vi.hoisted(() => ({
  check: vi.fn(),
  api: {
    buscar: vi.fn(),
    obtenerFicha: vi.fn(),
    obtenerAlternativas: vi.fn(),
    obtenerFichas: vi.fn(),
    obtenerCatalogoConsola: vi.fn(),
    obtenerLocales: vi.fn(),
    obtenerCategorias: vi.fn(),
  },
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "1.2.3.4" }) }));
vi.mock("@/lib/rate-limit", () => ({ obrixLecturaRateLimiter: { check: (k: string) => check(k) } }));
// Las reglas se prueban aparte: acá solo importa cómo las llaman las rutas.
vi.mock("@/lib/obrix/servidor/persistencia", () => ({ leerObrix: (fn: () => Promise<unknown>) => fn() }));
vi.mock("@/lib/obrix/servidor/api", () => ({
  ErrorDeDatos: class ErrorDeDatos extends Error {},
  ...api,
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/auth/token", () => ({ resolveIdentity: vi.fn() }));

import { GET as buscar } from "@/app/api/v1/obrix/buscar/route";
import { GET as ficha } from "@/app/api/v1/obrix/productos/[id]/route";
import { GET as alternativas } from "@/app/api/v1/obrix/productos/[id]/alternativas/route";
import { GET as fichas } from "@/app/api/v1/obrix/fichas/route";
import { GET as consola } from "@/app/api/v1/obrix/consola/catalogo/route";
import { GET as referencias } from "@/app/api/v1/obrix/referencias/route";

const req = (url: string) => new NextRequest(`http://localhost${url}`);
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  check.mockReset().mockResolvedValue({ allowed: true, retryAfterMs: 0 });
  Object.values(api).forEach((f) => f.mockReset());
});

describe("rutas públicas de lectura de Obrix", () => {
  it("buscar: pasa los filtros ya convertidos a las reglas", async () => {
    api.buscar.mockResolvedValue({ resultados: [] });
    const res = await buscar(req("/api/v1/obrix/buscar?texto=tarugo&marcaIds=1,2&precioMax=500"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { resultados: [] } });
    expect(api.buscar).toHaveBeenCalledWith({ texto: "tarugo", marcaIds: [1, 2], precioMax: 500 });
  });

  it("buscar: filtros inválidos → 400 y no toca la base", async () => {
    const res = await buscar(req("/api/v1/obrix/buscar?marcaIds=1,x"));
    expect(res.status).toBe(400);
    expect(api.buscar).not.toHaveBeenCalled();
  });

  it("límite de uso → 429 con Retry-After", async () => {
    check.mockResolvedValue({ allowed: false, retryAfterMs: 4200 });
    const res = await buscar(req("/api/v1/obrix/buscar?texto=a"));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("5");
    expect(api.buscar).not.toHaveBeenCalled();
    expect(check).toHaveBeenCalledWith("obrix:lectura:1.2.3.4");
  });

  it("ficha: devuelve el producto, 404 si no existe, 400 si el id es inválido", async () => {
    api.obtenerFicha.mockResolvedValueOnce({ producto: { id: 3 } });
    expect((await (await ficha(req("/x"), ctx("3"))).json()).data).toEqual({ producto: { id: 3 } });

    api.obtenerFicha.mockResolvedValueOnce(null);
    expect((await ficha(req("/x"), ctx("999"))).status).toBe(404);

    expect((await ficha(req("/x"), ctx("abc"))).status).toBe(400);
  });

  it("alternativas: id válido y inválido", async () => {
    api.obtenerAlternativas.mockResolvedValue([]);
    expect((await alternativas(req("/x"), ctx("3"))).status).toBe(200);
    expect(api.obtenerAlternativas).toHaveBeenCalledWith(3);
    expect((await alternativas(req("/x"), ctx("0"))).status).toBe(400);
  });

  it("fichas: hasta 4 ids", async () => {
    api.obtenerFichas.mockResolvedValue([]);
    expect((await fichas(req("/api/v1/obrix/fichas?ids=1,2"))).status).toBe(200);
    expect(api.obtenerFichas).toHaveBeenCalledWith([1, 2]);
    expect((await fichas(req("/api/v1/obrix/fichas?ids=1,2,3,4,5"))).status).toBe(400);
  });

  it("consola/catalogo y referencias responden { data }", async () => {
    api.obtenerCatalogoConsola.mockResolvedValue({ tipos: [] });
    expect(await (await consola()).json()).toEqual({ data: { tipos: [] } });

    api.obtenerLocales.mockResolvedValue([{ id: 1, nombre: "L", mapeoExcel: { nombre: "Col" }, estado: "activo" }, { id: 2, nombre: "S", mapeoExcel: null, estado: "suspendido" }]);
    api.obtenerCategorias.mockResolvedValue([]);
    const r = await (await referencias()).json();
    expect(r.data.locales).toEqual([{ id: 1, nombre: "L" }]); // sin el mapeo de columnas ni el estado, y solo los activos
  });

  it("un error inesperado → 500 sin detalles internos", async () => {
    api.buscar.mockRejectedValue(new Error("password=secreto en el stack"));
    const res = await buscar(req("/api/v1/obrix/buscar?texto=a"));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secreto");
  });
});
