import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const { resolveIdentity, findUnique, api, pruebas, escribirObrix, leerObrix } = vi.hoisted(() => ({
  resolveIdentity: vi.fn(),
  findUnique: vi.fn(),
  escribirObrix: vi.fn(),
  leerObrix: vi.fn(),
  api: {
    obtenerSugerencias: vi.fn(), resolverSugerencia: vi.fn(), rechazarSugerencia: vi.fn(), aceptarEnLote: vi.fn(),
    metricaRevision: vi.fn(), actualizarOferta: vi.fn(), aceptarAvisos: vi.fn(), guardarUbicacionLocal: vi.fn(),
  },
  pruebas: {
    ESCENARIOS: [{ codigo: "PRB-001", grupo: "bien", prueba: "x" }],
    ETAPAS: {}, GRUPOS: {}, NOMBRE_LOCAL_PRUEBAS: "Local de pruebas",
    cargarPruebas: vi.fn(), claveEscenario: () => "bien:PRB-001:x", informePruebas: vi.fn(),
    leerLineasPropias: vi.fn(), localDePruebas: vi.fn(), quitarLocalDePruebas: vi.fn(),
  },
}));

vi.mock("@/lib/auth/token", () => ({ resolveIdentity: () => resolveIdentity() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { usuario: { findUnique: (a: unknown) => findUnique(a) }, local: { findUnique: async () => ({ estado: "activo" }) } },
}));
vi.mock("@/lib/obrix/servidor/persistencia", () => ({
  leerObrix: (fn: () => Promise<unknown>, o: unknown) => leerObrix(fn, o),
  escribirObrix: (fn: () => Promise<unknown>, o: unknown) => escribirObrix(fn, o),
}));
vi.mock("@/lib/obrix/servidor/api", () => ({ ErrorDeDatos: class ErrorDeDatos extends Error {}, ...api }));
vi.mock("@/lib/obrix/servidor/pruebas", () => pruebas);

import * as sugerencias from "@/app/api/v1/obrix/admin/revision/sugerencias/route";
import * as resolver from "@/app/api/v1/obrix/admin/revision/sugerencias/[id]/resolver/route";
import * as rechazar from "@/app/api/v1/obrix/admin/revision/sugerencias/[id]/rechazar/route";
import * as lote from "@/app/api/v1/obrix/admin/revision/aceptar-lote/route";
import * as metrica from "@/app/api/v1/obrix/admin/revision/metrica/route";
import * as ofertaAdmin from "@/app/api/v1/obrix/admin/ofertas/[id]/route";
import * as avisos from "@/app/api/v1/obrix/admin/ofertas/[id]/avisos/route";
import * as pruebasRuta from "@/app/api/v1/obrix/admin/pruebas/route";
import * as ubicacion from "@/app/api/v1/obrix/local/ubicacion/route";

const req = (url: string, method = "GET", body?: unknown) =>
  new NextRequest(`http://localhost${url}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
  });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const como = (role: string, localId: number | null = null) => {
  resolveIdentity.mockResolvedValue({ userId: "u", role });
  findUnique.mockResolvedValue({ nombre: "Ana Admin", localId });
};

const PRODUCTO = { nombre: "Tarugo", categoriaId: 5, contenido: 100, unidadCodigo: "C62" };

beforeEach(() => {
  resolveIdentity.mockReset();
  findUnique.mockReset();
  escribirObrix.mockReset().mockImplementation((fn: () => Promise<unknown>) => fn());
  leerObrix.mockReset().mockImplementation((fn: () => Promise<unknown>) => fn());
  Object.values(api).forEach((f) => f.mockReset());
  pruebas.informePruebas.mockReset().mockResolvedValue([]);
  pruebas.localDePruebas.mockReset().mockReturnValue(undefined);
  pruebas.cargarPruebas.mockReset().mockResolvedValue({ localId: 99, lineas: 1, rechazadasAMano: [] });
  pruebas.quitarLocalDePruebas.mockReset().mockResolvedValue(undefined);
  pruebas.leerLineasPropias.mockReset().mockReturnValue([]);
});

const SOLO_ADMIN: Array<[string, () => Promise<Response>]> = [
  ["GET sugerencias", () => sugerencias.GET(req("/x"))],
  ["POST resolver", () => resolver.POST(req("/x", "POST", { tipo: "emparejar", productoId: 1 }), ctx("1"))],
  ["POST rechazar", () => rechazar.POST(req("/x", "POST"), ctx("1"))],
  ["POST aceptar-lote", () => lote.POST(req("/x", "POST", { ids: [1] }))],
  ["GET metrica", () => metrica.GET()],
  ["PUT oferta (admin)", () => ofertaAdmin.PUT(req("/x", "PUT", { precio: 5 }), ctx("1"))],
  ["POST avisos", () => avisos.POST(req("/x", "POST", { textos: ["a"] }), ctx("1"))],
  ["GET pruebas", () => pruebasRuta.GET()],
  ["POST pruebas", () => pruebasRuta.POST(req("/x", "POST", { codigos: [] }))],
  ["DELETE pruebas", () => pruebasRuta.DELETE()],
];

describe("🔒 revisión y pruebas: solo ADMIN", () => {
  it.each(SOLO_ADMIN)("%s: sin sesión → 401", async (_n, llamar) => {
    resolveIdentity.mockResolvedValue(null);
    expect((await llamar()).status).toBe(401);
  });

  it.each(SOLO_ADMIN)("%s: CLIENTE y COMERCIO → 403, sin tocar nada", async (_n, llamar) => {
    for (const role of ["CLIENTE", "COMERCIO"]) {
      como(role, 1);
      expect((await llamar()).status).toBe(403);
    }
    expect(escribirObrix).not.toHaveBeenCalled();
    expect(leerObrix).not.toHaveBeenCalled();
    for (const f of [...Object.values(api), pruebas.cargarPruebas, pruebas.quitarLocalDePruebas]) expect(f).not.toHaveBeenCalled();
  });
});

describe("cola de revisión", () => {
  beforeEach(() => como("ADMIN"));

  it("lista pendientes por defecto y valida el estado", async () => {
    api.obtenerSugerencias.mockResolvedValue([]);
    await sugerencias.GET(req("/x"));
    expect(api.obtenerSugerencias).toHaveBeenLastCalledWith("pendiente");
    await sugerencias.GET(req("/x?estado=revisadas"));
    expect(api.obtenerSugerencias).toHaveBeenLastCalledWith("revisadas");
    expect((await sugerencias.GET(req("/x?estado=otra"))).status).toBe(400);
  });

  it("resolver: emparejar o crear producto, con el revisor de la sesión", async () => {
    api.resolverSugerencia.mockResolvedValue(undefined);
    expect((await resolver.POST(req("/x", "POST", { tipo: "emparejar", productoId: 7 }), ctx("3"))).status).toBe(200);
    expect(api.resolverSugerencia).toHaveBeenLastCalledWith(3, { tipo: "emparejar", productoId: 7 });
    expect(escribirObrix).toHaveBeenLastCalledWith(expect.any(Function), { revisor: "Ana Admin" });

    await resolver.POST(req("/x", "POST", { tipo: "nuevo", producto: PRODUCTO }), ctx("3"));
    expect(api.resolverSugerencia.mock.calls[1][1].tipo).toBe("nuevo");
  });

  it("resolver: decisiones mal formadas → 400 sin escribir", async () => {
    const malas = [{}, { tipo: "borrar" }, { tipo: "emparejar" }, { tipo: "nuevo", producto: { nombre: "" } }];
    for (const b of malas) expect((await resolver.POST(req("/x", "POST", b), ctx("3"))).status).toBe(400);
    expect((await resolver.POST(req("/x", "POST", { tipo: "emparejar", productoId: 1 }), ctx("abc"))).status).toBe(400);
    expect(escribirObrix).not.toHaveBeenCalled();
  });

  it("una propuesta ya revisada → 400 con el mensaje de la regla", async () => {
    const { ErrorDeDatos } = await import("@/lib/obrix/servidor/api");
    api.rechazarSugerencia.mockRejectedValue(new ErrorDeDatos("Esta propuesta ya fue revisada."));
    const res = await rechazar.POST(req("/x", "POST"), ctx("3"));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Esta propuesta ya fue revisada.");
  });

  it("rechazar responde 204", async () => {
    api.rechazarSugerencia.mockResolvedValue(undefined);
    expect((await rechazar.POST(req("/x", "POST"), ctx("3"))).status).toBe(204);
  });

  it("aceptar en lote: devuelve aceptadas y salteadas; valida el tamaño", async () => {
    api.aceptarEnLote.mockResolvedValue({ aceptadas: 2, salteadas: [{ id: 3, motivo: "Falta elegir la categoría." }] });
    const res = await lote.POST(req("/x", "POST", { ids: [1, 2, 3] }));
    expect((await res.json()).data.aceptadas).toBe(2);
    expect((await lote.POST(req("/x", "POST", { ids: [] }))).status).toBe(400);
    expect((await lote.POST(req("/x", "POST", { ids: Array.from({ length: 501 }, (_, i) => i + 1) }))).status).toBe(400);
  });

  it("avisos: exige textos", async () => {
    api.aceptarAvisos.mockResolvedValue({ id: 1 });
    expect((await avisos.POST(req("/x", "POST", { textos: ["Precio alto"] }), ctx("1"))).status).toBe(200);
    expect(api.aceptarAvisos).toHaveBeenCalledWith(1, ["Precio alto"]);
    expect((await avisos.POST(req("/x", "POST", { textos: [] }), ctx("1"))).status).toBe(400);
  });
});

describe("entorno de pruebas", () => {
  beforeEach(() => como("ADMIN"));

  it("GET: casos, grupos e informe (cargando las filas de la importación)", async () => {
    const res = await pruebasRuta.GET();
    const d = (await res.json()).data;
    expect(d.escenarios[0].clave).toBe("bien:PRB-001:x");
    expect(d.localId).toBeNull();
    expect(leerObrix).toHaveBeenCalledWith(expect.any(Function), expect.objectContaining({ filas: true }));
  });

  it("POST carga los casos elegidos y las líneas propias; DELETE quita el local", async () => {
    pruebas.leerLineasPropias.mockReturnValue([{ nombre: "x" }]);
    const res = await pruebasRuta.POST(req("/x", "POST", { codigos: ["bien:PRB-001:x"], propias: "Caño; 100" }));
    expect(res.status).toBe(201);
    expect(pruebas.leerLineasPropias).toHaveBeenCalledWith("Caño; 100");
    expect(pruebas.cargarPruebas).toHaveBeenCalledWith(["bien:PRB-001:x"], [{ nombre: "x" }]);
    expect((await pruebasRuta.DELETE()).status).toBe(204);
    expect((await pruebasRuta.POST(req("/x", "POST", { codigos: "no" }))).status).toBe(400);
  });
});

describe("ubicación del local", () => {
  it("un COMERCIO guarda la de SU local; un ADMIN elige el local", async () => {
    api.guardarUbicacionLocal.mockResolvedValue({ id: 1 });
    como("COMERCIO", 1);
    expect((await ubicacion.PUT(req("/x?localId=2", "PUT", { lat: -34.6, lng: -58.4 }))).status).toBe(200);
    expect(api.guardarUbicacionLocal).toHaveBeenLastCalledWith(1, -34.6, -58.4);

    como("ADMIN");
    expect((await ubicacion.PUT(req("/x", "PUT", { lat: null, lng: null }))).status).toBe(400); // sin local
    await ubicacion.PUT(req("/x?localId=2", "PUT", { lat: null, lng: null }));
    expect(api.guardarUbicacionLocal).toHaveBeenLastCalledWith(2, null, null);
  });

  it("rechaza coordenadas que no son números; CLIENTE no entra", async () => {
    como("COMERCIO", 1);
    expect((await ubicacion.PUT(req("/x", "PUT", { lat: "a", lng: 1 }))).status).toBe(400);
    expect((await ubicacion.PUT(req("/x", "PUT", { lat: 1 }))).status).toBe(400);
    como("CLIENTE");
    expect((await ubicacion.PUT(req("/x", "PUT", { lat: 1, lng: 1 }))).status).toBe(403);
  });
});
