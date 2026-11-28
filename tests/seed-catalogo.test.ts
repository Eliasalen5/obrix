import { describe, it, expect } from "vitest";
import { normalizarTexto } from "@/lib/services/cotizador.service";
import {
  categorias,
  comerciosDemo,
  productosBase,
  subcategorias,
} from "../prisma/catalogo.seed-data";

const SKU_RE = /^OBR-\d{3}$/;

const CATEGORIAS_ESPERADAS = [
  "Ferreterías",
  "Corralones y materiales de construcción",
  "Pinturerías",
  "Casas de electricidad",
  "Sanitarios, plomería y gas",
  "Madereras y carpintería",
  "Cerámicas, pisos y revestimientos",
  "Techos y zinguería",
  "Aberturas y vidrierías",
  "Máquinas, herramientas y equipos",
];

describe("catálogo semilla: categorías", () => {
  it("tiene exactamente las 10 categorías del acuerdo, en orden", () => {
    expect(categorias.map((c) => c.nombre)).toEqual(CATEGORIAS_ESPERADAS);
    expect(categorias.map((c) => c.orden)).toEqual(
      CATEGORIAS_ESPERADAS.map((_, i) => i + 1),
    );
  });

  it("no repite nombres ni órdenes y ningún nombre queda vacío", () => {
    const nombres = categorias.map((c) => c.nombre);
    const ordenes = categorias.map((c) => c.orden);

    expect(new Set(nombres).size).toBe(nombres.length);
    expect(new Set(ordenes).size).toBe(ordenes.length);
    expect(nombres.filter((n) => n.trim() === "")).toEqual([]);
  });
});

describe("catálogo semilla: subcategorías", () => {
  it("cada categoría tiene subcategorías y todas referencian una categoría válida", () => {
    const catNames = new Set(categorias.map((c) => c.nombre));
    const huerfanas = subcategorias
      .filter((s) => !catNames.has(s.categoria))
      .map((s) => `${s.categoria}: ${s.nombre}`);
    expect(huerfanas).toEqual([]);

    const sinSubcategorias = categorias
      .filter((c) => !subcategorias.some((s) => s.categoria === c.nombre))
      .map((c) => c.nombre);
    expect(sinSubcategorias).toEqual([]);
  });

  it("no repite subcategorías dentro de una misma categoría", () => {
    const claves = subcategorias.map((s) => `${s.categoria}::${s.nombre}`);
    expect(new Set(claves).size).toBe(claves.length);
  });
});

describe("catálogo semilla: productos", () => {
  it("no repite SKUs y todos respetan el formato OBR-###", () => {
    const skus = productosBase.map((p) => p.sku);
    expect(new Set(skus).size).toBe(skus.length);
    expect(skus.filter((sku) => !SKU_RE.test(sku))).toEqual([]);
  });

  it("todo producto apunta a una subcategoría de su propia categoría", () => {
    const validas = new Set(
      subcategorias.map((s) => `${s.categoria}::${s.nombre}`),
    );
    const invalidas = productosBase
      .filter((p) => !validas.has(`${p.categoria}::${p.subcategoria}`))
      .map((p) => `${p.sku}: ${p.categoria} → ${p.subcategoria}`);
    expect(invalidas).toEqual([]);
  });

  it("no deja huecos en la numeración de los SKUs", () => {
    const numeros = productosBase
      .map((p) => Number(p.sku.slice(4)))
      .sort((a, b) => a - b);

    const esperados = numeros.map((_, i) => i + 1);
    expect(numeros).toEqual(esperados);
  });

  it("no repite productos: los nombres son únicos una vez normalizados", () => {
    const porNombre = new Map<string, string[]>();
    for (const p of productosBase) {
      const clave = normalizarTexto(p.nombre);
      const lista = porNombre.get(clave) ?? [];
      lista.push(p.sku);
      porNombre.set(clave, lista);
    }

    const repetidos = [...porNombre.entries()]
      .filter(([, skus]) => skus.length > 1)
      .map(([nombre, skus]) => `${nombre} → ${skus.join(", ")}`);

    expect(repetidos).toEqual([]);
  });

  it("cada producto tiene nombre, unidad, descripción y subcategoría", () => {
    const incompletos = productosBase
      .filter(
        (p) =>
          p.nombre.trim() === "" ||
          p.unidad.trim() === "" ||
          p.descripcion.trim() === "" ||
          p.subcategoria.trim() === "",
      )
      .map((p) => p.sku);
    expect(incompletos).toEqual([]);
  });

  it("todo producto apunta a una categoría existente", () => {
    const catNames = new Set(categorias.map((c) => c.nombre));
    const huerfanos = productosBase
      .filter((p) => !catNames.has(p.categoria))
      .map((p) => `${p.sku}: ${p.categoria}`);
    expect(huerfanos).toEqual([]);
  });
});

describe("catálogo semilla: ofertas demo", () => {
  it("las ofertas demo referencian productos que existen", () => {
    const skus = new Set(productosBase.map((p) => p.sku));
    const invalidas: string[] = [];

    for (const c of comerciosDemo) {
      for (const o of c.ofertas) {
        if (!skus.has(o.sku)) invalidas.push(`${c.email}: ${o.sku}`);
        if (o.precio <= 0) invalidas.push(`${c.email}: precio ${o.sku}`);
        if (o.stock < 0) invalidas.push(`${c.email}: stock ${o.sku}`);
      }
    }

    expect(invalidas).toEqual([]);
  });

  it("los SKUs de cada comercio no se repiten entre sí", () => {
    for (const c of comerciosDemo) {
      const skus = c.ofertas.map((o) => o.sku);
      expect(new Set(skus).size, c.email).toBe(skus.length);
    }
  });
});
