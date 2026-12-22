import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { obrixAdminApi } from "@/lib/api/obrixAdminClient";

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(new Response(JSON.stringify({ data: {} }), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const llamada = (i = 0) => ({ url: fetchMock.mock.calls[i][0], init: fetchMock.mock.calls[i][1] });

describe("obrixAdminApi", () => {
  it("guardar con id nulo es POST a la colección; con id, PUT al recurso", async () => {
    await obrixAdminApi.guardarMarca(null, { nombre: "M", alias: [] });
    await obrixAdminApi.guardarMarca(3, { nombre: "M", alias: ["m"] });
    expect(llamada(0).url).toBe("/api/v1/obrix/admin/marcas");
    expect(llamada(0).init.method).toBe("POST");
    expect(llamada(1).url).toBe("/api/v1/obrix/admin/marcas/3");
    expect(llamada(1).init.method).toBe("PUT");
    expect(JSON.parse(llamada(1).init.body)).toEqual({ nombre: "M", alias: ["m"] });
  });

  it("borrar es DELETE y acepta 204", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    const res = await obrixAdminApi.eliminarProducto(8);
    expect(res).toEqual({ ok: true, data: undefined });
    expect(llamada().url).toBe("/api/v1/obrix/admin/productos/8");
    expect(llamada().init.method).toBe("DELETE");
  });

  it("listar productos arma la query solo con lo que hay", async () => {
    await obrixAdminApi.listarProductos();
    await obrixAdminApi.listarProductos({ texto: " latex ", categoriaId: 4, estado: "provisorio" });
    expect(llamada(0).url).toBe("/api/v1/obrix/admin/productos");
    expect(new URLSearchParams(llamada(1).url.split("?")[1]).toString()).toBe("texto=latex&categoriaId=4&estado=provisorio");
  });

  it("tipos: guardar y sugerir", async () => {
    await obrixAdminApi.guardarTipo("hierro_8", { activo: false });
    await obrixAdminApi.sugerirTipo("látex 20 l");
    expect(llamada(0).url).toBe("/api/v1/obrix/admin/tipos/hierro_8");
    expect(llamada(1).url).toBe("/api/v1/obrix/admin/tipos/sugerir?texto=l%C3%A1tex%2020%20l");
  });

  it("propaga el mensaje del servidor", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: "La usan 3 producto(s)." }), { status: 400 }));
    expect(await obrixAdminApi.eliminarMarca(1)).toMatchObject({ ok: false, status: 400, error: "La usan 3 producto(s)." });
  });
});
