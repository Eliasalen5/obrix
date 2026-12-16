import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { obrixLocalApi } from "@/lib/api/obrixLocalClient";

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(new Response(JSON.stringify({ data: {} }), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());
const llamada = (i = 0) => ({ url: fetchMock.mock.calls[i][0] as string, init: fetchMock.mock.calls[i][1] });

describe("obrixLocalApi", () => {
  it("un comercio no manda localId", async () => {
    const api = obrixLocalApi();
    await api.ofertasDelLocal();
    await api.buscarParecidos("tarugo 8");
    expect(llamada(0).url).toBe("/api/v1/obrix/local/ofertas");
    expect(llamada(1).url).toBe("/api/v1/obrix/local/parecidos?texto=tarugo+8");
  });

  it("un admin indica el local", async () => {
    const api = obrixLocalApi(3);
    await api.ofertasDelLocal();
    await api.buscarParecidos("x");
    expect(llamada(0).url).toBe("/api/v1/obrix/local/ofertas?localId=3");
    expect(llamada(1).url).toBe("/api/v1/obrix/local/parecidos?texto=x&localId=3");
  });

  it("crear, actualizar y borrar ofertas", async () => {
    const api = obrixLocalApi();
    const o = { codigoLocal: "A", nombreOriginal: "N", precio: 1, cantidad: 1, unidadCodigo: "C62" };
    await api.crearOferta(4, o);
    await api.actualizarOferta(9, { precio: 2 });
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    expect(await api.eliminarOferta(9)).toEqual({ ok: true, data: undefined });
    expect(llamada(0).init.method).toBe("POST");
    expect(JSON.parse(llamada(0).init.body)).toEqual({ productoId: 4, oferta: o });
    expect(llamada(1)).toMatchObject({ url: "/api/v1/obrix/local/ofertas/9", init: { method: "PUT" } });
    expect(llamada(2).init.method).toBe("DELETE");
  });

  it("importar manda archivo, mapeo y filas crudas", async () => {
    await obrixLocalApi().confirmarImportacion("l.csv", { nombre: "N" }, [{ N: "x" }]);
    expect(llamada().url).toBe("/api/v1/obrix/local/importaciones");
    expect(JSON.parse(llamada().init.body)).toEqual({ archivoNombre: "l.csv", mapeo: { nombre: "N" }, filas: [{ N: "x" }] });
  });

  it("propaga el mensaje del servidor", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: "La oferta ya no existe." }), { status: 400 }));
    expect(await obrixLocalApi().eliminarOferta(1)).toMatchObject({ ok: false, status: 400, error: "La oferta ya no existe." });
  });
});
