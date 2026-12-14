import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ofertasPublicasApi } from "@/lib/api/ofertasPublicasClient";
import { configureHttp, resetHttp } from "@/lib/api/httpClient";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  configureHttp({ baseUrl: "http://api.local" });
});

afterEach(() => {
  resetHttp();
  vi.unstubAllGlobals();
});

describe("cliente API ofertas públicas", () => {
  it("arma la URL con categoría y subcategoría codificadas", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: [{ id: "o1" }] }), { status: 200 }),
    );

    const res = await ofertasPublicasApi.list({
      categoria: "Aberturas y vidrierías",
      subcategoria: "Espejos",
    });

    expect(res).toEqual({ ok: true, data: [{ id: "o1" }] });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://api.local/api/v1/public/ofertas?categoria=Aberturas+y+vidrier%C3%ADas&subcategoria=Espejos",
      expect.anything(),
    );
  });

  it("sin filtros pega al endpoint base", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: [] }), { status: 200 }),
    );

    await ofertasPublicasApi.list();

    expect(fetchMock).toHaveBeenCalledWith(
      "http://api.local/api/v1/public/ofertas",
      expect.anything(),
    );
  });

  it("propaga errores del servidor", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: "Datos inválidos" }), {
        status: 400,
      }),
    );

    const res = await ofertasPublicasApi.list({ take: 999 });

    expect(res).toEqual({
      ok: false,
      status: 400,
      error: "Datos inválidos",
      details: undefined,
    });
  });
});
