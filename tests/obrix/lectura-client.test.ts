import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { armarQueryBusqueda, obrixLecturaApi } from "@/lib/api/obrixLecturaClient";

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const ok = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200 });

describe("armarQueryBusqueda", () => {
  it("sin filtros no agrega query", () => {
    expect(armarQueryBusqueda({})).toBe("");
    expect(armarQueryBusqueda({ texto: "  ", marcaIds: [], atributos: { color: [] } })).toBe("");
  });

  it("junta ids con coma y manda los atributos en JSON", () => {
    const qs = armarQueryBusqueda({
      texto: "tarugo",
      categoriaId: 5,
      marcaIds: [1, 2],
      localIds: [3],
      precioMin: 10,
      precioMax: 99,
      atributos: { color: ["blanco"], vacio: [] },
    });
    const q = new URLSearchParams(qs);
    expect(q.get("texto")).toBe("tarugo");
    expect(q.get("categoriaId")).toBe("5");
    expect(q.get("marcaIds")).toBe("1,2");
    expect(q.get("localIds")).toBe("3");
    expect(q.get("precioMin")).toBe("10");
    expect(q.get("precioMax")).toBe("99");
    expect(JSON.parse(q.get("atributos")!)).toEqual({ color: ["blanco"] });
  });
});

describe("obrixLecturaApi", () => {
  it("buscar llama a /buscar con la query", async () => {
    fetchMock.mockResolvedValue(ok({ resultados: [] }));
    const res = await obrixLecturaApi.buscar({ texto: "latex" });
    expect(res).toEqual({ ok: true, data: { resultados: [] } });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/obrix/buscar?texto=latex");
  });

  it("ficha, alternativas, fichas y catálogo de la Consola usan sus rutas", async () => {
    fetchMock.mockResolvedValue(ok({}));
    await obrixLecturaApi.obtenerFicha(7);
    await obrixLecturaApi.obtenerAlternativas(7);
    await obrixLecturaApi.obtenerFichas([1, 2]);
    await obrixLecturaApi.obtenerCatalogoConsola();
    await obrixLecturaApi.referencias();
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
      "/api/v1/obrix/productos/7",
      "/api/v1/obrix/productos/7/alternativas",
      "/api/v1/obrix/fichas?ids=1,2",
      "/api/v1/obrix/consola/catalogo",
      "/api/v1/obrix/referencias",
    ]);
  });

  it("propaga el error del servidor", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: "El producto no existe" }), { status: 404 }));
    expect(await obrixLecturaApi.obtenerFicha(99)).toMatchObject({ ok: false, status: 404, error: "El producto no existe" });
  });
});
