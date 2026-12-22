import { describe, it, expect } from "vitest";
import { busquedaQuerySchema, fichasQuerySchema, idProductoSchema } from "@/lib/validators/obrix";

describe("busquedaQuerySchema", () => {
  it("acepta una consulta vacía", () => {
    expect(busquedaQuerySchema.parse({})).toEqual({});
  });

  it("convierte ids, precios y atributos", () => {
    const r = busquedaQuerySchema.parse({
      texto: " tarugo 8 ",
      categoriaId: "12",
      marcaIds: "1,2,3",
      localIds: "4",
      precioMin: "100",
      precioMax: "5000.5",
      atributos: JSON.stringify({ color: ["blanco", "negro"] }),
    });
    expect(r).toEqual({
      texto: "tarugo 8",
      categoriaId: 12,
      marcaIds: [1, 2, 3],
      localIds: [4],
      precioMin: 100,
      precioMax: 5000.5,
      atributos: { color: ["blanco", "negro"] },
    });
  });

  it("rechaza ids mal formados, negativos o demasiados", () => {
    expect(busquedaQuerySchema.safeParse({ marcaIds: "1,a" }).success).toBe(false);
    expect(busquedaQuerySchema.safeParse({ marcaIds: "1,-2" }).success).toBe(false);
    expect(busquedaQuerySchema.safeParse({ localIds: Array.from({ length: 51 }, (_, i) => i + 1).join(",") }).success).toBe(false);
    expect(busquedaQuerySchema.safeParse({ categoriaId: "0" }).success).toBe(false);
  });

  it("rechaza precios negativos o no numéricos", () => {
    expect(busquedaQuerySchema.safeParse({ precioMin: "-1" }).success).toBe(false);
    expect(busquedaQuerySchema.safeParse({ precioMax: "mucho" }).success).toBe(false);
  });

  it("rechaza atributos que no son JSON o tienen otra forma", () => {
    expect(busquedaQuerySchema.safeParse({ atributos: "{no" }).success).toBe(false);
    expect(busquedaQuerySchema.safeParse({ atributos: JSON.stringify({ color: "blanco" }) }).success).toBe(false);
  });

  it("rechaza un texto demasiado largo", () => {
    expect(busquedaQuerySchema.safeParse({ texto: "a".repeat(201) }).success).toBe(false);
  });
});

describe("fichasQuerySchema", () => {
  it("acepta de 1 a 4 ids", () => {
    expect(fichasQuerySchema.parse({ ids: "1,2,3,4" }).ids).toEqual([1, 2, 3, 4]);
    expect(fichasQuerySchema.parse({ ids: "7" }).ids).toEqual([7]);
  });

  it("rechaza 5 ids, vacío o no numéricos", () => {
    expect(fichasQuerySchema.safeParse({ ids: "1,2,3,4,5" }).success).toBe(false);
    expect(fichasQuerySchema.safeParse({ ids: "" }).success).toBe(false);
    expect(fichasQuerySchema.safeParse({ ids: "1,x" }).success).toBe(false);
    expect(fichasQuerySchema.safeParse({}).success).toBe(false);
  });
});

describe("idProductoSchema", () => {
  it("acepta enteros positivos", () => {
    expect(idProductoSchema.parse("15")).toBe(15);
  });
  it("rechaza lo demás", () => {
    for (const v of ["0", "-1", "1.5", "abc", ""]) expect(idProductoSchema.safeParse(v).success).toBe(false);
  });
});
