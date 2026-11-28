import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";
import * as route from "@/app/api/v1/public/ofertas/route";

const mocks = vi.hoisted(() => ({
  buscarOfertasPublicas: vi.fn(),
}));

vi.mock("@/lib/ofertas/buscarOfertas", () => ({
  buscarOfertasPublicas: mocks.buscarOfertasPublicas,
}));

function req(query = "") {
  return new Request(
    `http://localhost/api/v1/public/ofertas${query}`,
  ) as unknown as NextRequest;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.buscarOfertasPublicas.mockResolvedValue([{ id: "o1" }]);
});

describe("ofertas públicas — validación", () => {
  it("éxito → 200 y pasa los filtros al servicio", async () => {
    const res = await route.GET(
      req("?categoria=Pinturer%C3%ADas&subcategoria=L%C3%A1tex&take=10"),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toEqual([{ id: "o1" }]);
    expect(mocks.buscarOfertasPublicas).toHaveBeenCalledWith({
      q: "",
      categoria: "Pinturerías",
      subcategoria: "Látex",
      comercioId: "",
      take: 10,
    });
  });

  it("sin filtros usa los valores por defecto", async () => {
    const res = await route.GET(req());
    expect(res.status).toBe(200);
    expect(mocks.buscarOfertasPublicas).toHaveBeenCalledWith({
      q: "",
      categoria: "",
      subcategoria: "",
      comercioId: "",
      take: 60,
    });
  });

  it("take fuera de rango → 400", async () => {
    expect((await route.GET(req("?take=0"))).status).toBe(400);
    expect((await route.GET(req("?take=999"))).status).toBe(400);
  });

  it("categoría demasiado larga → 400", async () => {
    const larga = "x".repeat(121);
    const res = await route.GET(req(`?categoria=${larga}`));
    expect(res.status).toBe(400);
    expect(mocks.buscarOfertasPublicas).not.toHaveBeenCalled();
  });
});

describe("ofertas públicas — errores", () => {
  it("error inesperado → 500", async () => {
    mocks.buscarOfertasPublicas.mockRejectedValue(new Error("boom"));
    const res = await route.GET(req());
    expect(res.status).toBe(500);
  });

  it("error Prisma P2025 → 404", async () => {
    mocks.buscarOfertasPublicas.mockRejectedValue({ code: "P2025" });
    const res = await route.GET(req());
    expect(res.status).toBe(404);
  });
});
