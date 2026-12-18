import { describe, it, expect } from "vitest";
import { ocultarChromePublico, ocultarPiePublico } from "@/lib/ui/chrome";

describe("chrome — visibilidad del chrome público", () => {
  it("no oculta el chrome fuera del panel de comercio", () => {
    expect(ocultarChromePublico("/")).toBe(false);
    expect(ocultarChromePublico("/ofertas")).toBe(false);
    expect(ocultarChromePublico("/comercios")).toBe(false);
    expect(ocultarChromePublico("/comercios/abc")).toBe(false);
    expect(ocultarChromePublico(null)).toBe(false);
    expect(ocultarChromePublico(undefined)).toBe(false);
  });

  it("oculta el chrome en el panel de comercio y sus subrutas", () => {
    expect(ocultarChromePublico("/comercio")).toBe(true);
    expect(ocultarChromePublico("/comercio/ofertas")).toBe(true);
    expect(ocultarChromePublico("/comercio/pedidos")).toBe(true);
    expect(ocultarChromePublico("/comercio/perfil")).toBe(true);
  });

  it("el chat y los proyectos del cliente van sin pie, pero con barra", () => {
    for (const ruta of ["/cliente/proyecto", "/cliente/proyectos", "/cliente/proyectos/abc"]) {
      expect(ocultarPiePublico(ruta)).toBe(true);
      expect(ocultarChromePublico(ruta)).toBe(false);
    }
    expect(ocultarPiePublico("/cliente")).toBe(false);
    expect(ocultarPiePublico("/")).toBe(false);
    expect(ocultarPiePublico("/comercio/ofertas")).toBe(true);
  });

  it("mantiene el chrome en la solicitud de alta de comercio", () => {
    expect(ocultarChromePublico("/comercio/solicitud")).toBe(false);
    expect(ocultarChromePublico("/comercio/solicitud/editar")).toBe(false);
  });
});
