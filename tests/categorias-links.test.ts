import { describe, it, expect } from "vitest";
import {
  CATEGORIAS,
  linkCategoria,
  linkSubcategoria,
  subcategoriasDe,
} from "@/lib/catalogo/categorias";
import { crearIndice, leerUrl } from "@/lib/ofertas/url";
import { leerQueryOfertas } from "@/lib/validators/ofertas";
import semilla from "../prisma/semilla.json";

describe("links de categorías", () => {
  it("una entrada del menú lleva a su categoría del catálogo, o a una búsqueda si no tiene", () => {
    expect(linkCategoria("Pinturerías")).toBe("/ofertas/pintureria");
    expect(linkCategoria("Aberturas y vidrierías")).toBe("/ofertas?q=vidrio");
    expect(linkSubcategoria("Pinturerías", "Esmaltes y barnices")).toBe("/ofertas/pintureria/pinturas/esmaltes");
    expect(linkSubcategoria("Aberturas y vidrierías", "Espejos")).toBe("/ofertas?q=espejo");
  });

  it("un nombre desconocido cae en una búsqueda o en su categoría", () => {
    expect(linkCategoria("Jardín & riego")).toBe("/ofertas?q=Jard%C3%ADn%20%26%20riego");
    expect(linkSubcategoria("Pinturerías", "No existe")).toBe("/ofertas/pintureria");
  });

  it("todas las entradas del menú tienen un destino que existe en el catálogo", () => {
    const indice = crearIndice({ categorias: semilla.categorias, locales: [], marcas: [] });
    const links = CATEGORIAS.flatMap((c) => [linkCategoria(c.nombre), ...c.subcategorias.map((s) => linkSubcategoria(c.nombre, s))]);
    for (const link of links) {
      const url = new URL(link, "http://x");
      const { completa } = leerUrl(url.pathname.split("/").slice(2), leerQueryOfertas({}), indice);
      expect(completa, link).toBe(true);
    }
    const nombres = CATEGORIAS.flatMap((c) => [c.nombre, ...c.subcategorias]);
    expect(new Set(nombres).size).toBe(nombres.length);
  });

  it("la taxonomía usa el nombre nuevo y ya no expone Vidrierías", () => {
    const nombres = CATEGORIAS.map((categoria) => categoria.nombre);
    expect(nombres).toContain("Aberturas y vidrierías");
    expect(nombres).not.toContain("Vidrierías");

    const categoria = CATEGORIAS.find(
      (c) => c.nombre === "Aberturas y vidrierías",
    );
    expect(categoria?.slug).toBe("aberturas-y-vidrierias");
    expect(categoria?.img).toBe("/aberturas-y-vidrierias.jpg");
    expect(subcategoriasDe("Aberturas y vidrierías")).toContain("Espejos");
  });
});
