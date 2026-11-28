import { describe, it, expect } from "vitest";
import {
  CATEGORIAS,
  linkCategoria,
  linkSubcategoria,
  subcategoriasDe,
} from "@/lib/catalogo/categorias";

describe("links de categorías", () => {
  it("linkCategoria codifica el nombre para la página de ofertas", () => {
    expect(linkCategoria("Pinturerías")).toBe(
      "/ofertas?categoria=Pinturer%C3%ADas",
    );
    expect(linkCategoria("Aberturas y vidrierías")).toBe(
      "/ofertas?categoria=Aberturas%20y%20vidrier%C3%ADas",
    );
  });

  it("linkSubcategoria agrega la subcategoría a la query", () => {
    expect(linkSubcategoria("Aberturas y vidrierías", "Espejos")).toBe(
      "/ofertas?categoria=Aberturas%20y%20vidrier%C3%ADas&subcategoria=Espejos",
    );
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
