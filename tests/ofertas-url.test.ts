import { describe, expect, it, vi } from "vitest";
import { armarUrl, conCambios, crearIndice, leerUrl, paginasVisibles, VISTA_INICIAL, type Vista } from "@/lib/ofertas/url";
import { leerQueryOfertas } from "@/lib/validators/ofertas";
import { correrEnContexto } from "@/lib/obrix/servidor/contexto";
import { detalleDeProducto, explorarOfertas, PRODUCTOS_POR_PAGINA } from "@/lib/obrix/servidor/ofertas";
import { crearDatosSemilla } from "@/lib/obrix/semilla";
import type { Datos } from "@/lib/obrix/dominio/tipos";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const indice = crearIndice({
  categorias: [
    { id: 1, nombre: "Ferretería", padreId: null },
    { id: 2, nombre: "Herramientas manuales", padreId: 1 },
    { id: 3, nombre: "Pinturería", padreId: null },
    { id: 4, nombre: "Local", padreId: null },
  ],
  locales: [
    { id: 1, nombre: "El Tornillo" },
    { id: 2, nombre: "Pinturería Color Sur" },
    { id: 9, nombre: "el tornillo" },
  ],
  marcas: [
    { id: 5, nombre: "Black+Decker" },
    { id: 6, nombre: "Alba" },
  ],
});

const leer = (url: string) => {
  const u = new URL(url, "http://x");
  const query: Record<string, string | string[]> = {};
  for (const k of new Set(u.searchParams.keys())) {
    const v = u.searchParams.getAll(k);
    query[k] = v.length > 1 ? v : v[0];
  }
  return leerUrl(u.pathname.split("/").slice(2), leerQueryOfertas(query), indice);
};

describe("direcciones de Comercios y ofertas", () => {
  const vista: Vista = {
    texto: "taladro 1/2 & más",
    categoriaId: 2,
    localIds: [1, 2],
    marcaIds: [5],
    precioMin: 1000,
    precioMax: null,
    atributos: { color: ["Blanco", "Gris, claro"] },
    orden: "precio",
    pagina: 3,
  };

  it("ida y vuelta: la dirección guarda toda la vista", () => {
    const url = armarUrl(vista, indice);
    expect(url.split("?")[0]).toBe("/ofertas/ferreteria/herramientas-manuales/local/el-tornillo,pintureria-color-sur/marca/black-decker/pagina/3");
    expect(leer(url)).toEqual({ vista, completa: true });
  });

  it("una misma vista tiene una sola dirección, sin importar el orden en que se eligió", () => {
    expect(armarUrl({ ...vista, localIds: [2, 1] }, indice)).toBe(armarUrl(vista, indice));
    expect(armarUrl(VISTA_INICIAL, indice)).toBe("/ofertas");
  });

  it("cambiar un filtro vuelve a la página 1", () => {
    expect(conCambios({ ...VISTA_INICIAL, pagina: 4 }, { marcaIds: [6] }, indice)).toBe("/ofertas/marca/alba");
  });

  it("nombres repetidos o reservados no chocan", () => {
    expect(leer("/ofertas/local/el-tornillo-9").vista.localIds).toEqual([9]);
    expect(armarUrl({ ...VISTA_INICIAL, categoriaId: 4 }, indice)).toBe("/ofertas/local-4");
  });

  it("lo que no existe se saltea y avisa, sin romper el resto", () => {
    expect(leer("/ofertas/ferreteria/nada/local/cerrado,el-tornillo")).toEqual({
      vista: { ...VISTA_INICIAL, categoriaId: 1, localIds: [1] },
      completa: false,
    });
    for (const url of ["/ofertas/pagina/0", "/ofertas/pagina/x", "/ofertas/local", "/ofertas/ferreteria/%E0%A4%A"]) {
      expect(leer(url).completa, url).toBe(false);
    }
  });

  it("parámetros inválidos se ignoran", () => {
    expect(leer("/ofertas?orden=DROP&precio=abc&f_=x&f_Color=y&otro=1").vista).toEqual(VISTA_INICIAL);
    expect(leer("/ofertas?precio=-500").vista).toMatchObject({ precioMin: null, precioMax: 500 });
  });

  it("páginas visibles con saltos", () => {
    expect(paginasVisibles(1, 1)).toEqual([1]);
    expect(paginasVisibles(6, 12)).toEqual([1, null, 5, 6, 7, null, 12]);
    expect(paginasVisibles(4, 5)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("datos de la pantalla", () => {
  const datos: Datos = crearDatosSemilla();
  const explorar = (segmentos: string[], query: Record<string, string> = {}, d = datos) =>
    correrEnContexto({ datos: d, revisor: "x" }, () => explorarOfertas(segmentos, leerQueryOfertas(query)));

  it("reparte todos los productos en páginas, sin repetir", async () => {
    const primera = await explorar([]);
    const ids: number[] = [];
    for (let n = 1; n <= primera.datos.paginas; n++) {
      const { datos: p } = await explorar(n === 1 ? [] : ["pagina", String(n)], { orden: "precio" });
      expect(p.productos.length).toBeLessThanOrEqual(PRODUCTOS_POR_PAGINA);
      ids.push(...p.productos.map((x) => x.id));
    }
    expect(primera.datos.paginas).toBeGreaterThan(1);
    expect(new Set(ids).size).toBe(primera.datos.total);
    expect(ids.length).toBe(primera.datos.total);
  });

  it("una página que no existe lleva a la última", async () => {
    const r = await explorar(["pagina", "999"]);
    expect(r.completa).toBe(false);
    expect(r.datos.vista.pagina).toBe(r.datos.paginas);
  });

  it("filtra por comercio: el precio y el local de la tarjeta son los suyos", async () => {
    const { datos: todo } = await explorar([]);
    const c = todo.comercios[0];
    const slug = todo.indice.locales.find((l) => l.id === c.id)!.slug;
    const r = await explorar(["local", slug]);
    expect(r.datos.total).toBe(c.productos);
    expect(r.datos.productos.every((p) => p.local.nombre === c.nombre && p.otrosLocales === 0)).toBe(true);
  });

  it("un local suspendido no aparece, y su dirección lleva a la pantalla sin ese filtro", async () => {
    const [uno, ...resto] = datos.locales;
    const r = await explorar(["local", "ferreteria-el-tornillo"], {}, { ...datos, locales: [{ ...uno, estado: "suspendido" }, ...resto] });
    expect(uno.nombre).toBe("Ferretería El Tornillo");
    expect(r.completa).toBe(false);
    expect(r.datos.vista.localIds).toEqual([]);
    expect(r.datos.comercios.some((c) => c.id === uno.id)).toBe(false);
  });

  it("las características solo filtran dentro de su categoría", async () => {
    expect((await explorar([], { f_color: "Blanco" })).datos.vista.atributos).toEqual({});
  });

  it("el detalle no expone datos internos del comercio", async () => {
    const { datos: todo } = await explorar([]);
    const p = await correrEnContexto({ datos, revisor: "x" }, () => detalleDeProducto(todo.productos[0].id));
    expect(p!.ofertas.length).toBeGreaterThan(0);
    expect(JSON.stringify([p, todo])).not.toMatch(/mapeoExcel|codigoLocal|"estado":"activo"/);
    expect(await correrEnContexto({ datos, revisor: "x" }, () => detalleDeProducto(999999))).toBeNull();
  });
});
