import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { htmlInicial, queEspera } from "@/components/obrix/consola/montarConsola";
import { guardarChat } from "@/lib/obrix/cliente/chatGuardado";
import { motor } from "@/lib/obrix/motor";

let datos: Map<string, string>;
beforeEach(() => {
  datos = new Map();
  vi.stubGlobal("window", {
    sessionStorage: {
      getItem: (k: string) => datos.get(k) ?? null,
      setItem: (k: string, v: string) => void datos.set(k, v),
      removeItem: (k: string) => void datos.delete(k),
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

const guardar = (de: string | null, fase: string, turnos: Array<[string, string]> = [["hola", "Hola"], ["cli", "Quiero pintar"]]) =>
  guardarChat({ de, firma: "f", clave: "abc12345", enviado: "", avance: { turnos, fase } });

describe("abrir la Consola", () => {
  it("la página ya trae el saludo, los ejemplos y el cuadro de texto", () => {
    const html = htmlInicial();
    const { SALUDO, INICIOS } = motor().conversacionV2;
    expect(html).toContain(SALUDO);
    for (const x of INICIOS) expect(html).toContain(x);
    expect(html).toContain("placeholder=");
  });

  it("un chat sin empezar no espera nada", () => {
    expect(queEspera(null, false, false)).toBeNull();
    guardar("u1", "charla", [["hola", "Hola"]]);
    expect(queEspera(null, false, false)).toBeNull();
  });

  it("uno con dueño espera la sesión y no se le muestra a otro", () => {
    guardar("u1", "charla");
    expect(queEspera(null, false, true)).toBe("sesion");
    expect(queEspera("u1", true, false)).toBeNull();
    guardar(null, "confirmar");
    expect(queEspera(null, false, false)).toBeNull();
  });

  it("solo una recomendación hecha espera el catálogo", () => {
    guardar("u1", "recomendado");
    expect(queEspera("u1", true, false)).toBe("catalogo");
    expect(queEspera("u1", true, true)).toBeNull();
  });
});
