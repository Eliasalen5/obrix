import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  borrarChat, guardarChat, hayChatParaContinuar, hayQueContinuar, leerChat, marcarContinuar, olvidarContinuar, puedeVerChat,
  type ChatGuardado,
} from "@/lib/obrix/cliente/chatGuardado";

const chat = (cambios: Partial<ChatGuardado> = {}, fase = "confirmar"): ChatGuardado => ({
  de: null, firma: "f", clave: "abc12345", enviado: "",
  avance: { turnos: [["hola", "Hola"], ["cli", "Quiero pintar"]], fase },
  ...cambios,
});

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

describe("chat guardado en la pestaña", () => {
  it("se guarda, se lee igual y se borra", () => {
    guardarChat(chat());
    expect(leerChat()).toEqual(chat());
    borrarChat();
    expect(leerChat()).toBeNull();
  });

  it("un contenido roto o de otra versión se ignora", () => {
    for (const x of ["{", "null", "[]", JSON.stringify({ ...chat(), v: 99 })]) {
      datos.set("obrix:chat", x);
      expect(leerChat()).toBeNull();
    }
  });

  it("sin dueño lo adopta cualquiera; con dueño no lo ve otro usuario ni alguien sin sesión", () => {
    expect(puedeVerChat(null, "u1")).toBe(true);
    expect(puedeVerChat("u1", "u1")).toBe(true);
    expect(puedeVerChat("u1", "u2")).toBe(false);
    expect(puedeVerChat("u1", null)).toBe(false);
  });

  it("solo se vuelve a un chat sin cuenta en el que ya se escribió", () => {
    expect(hayChatParaContinuar()).toBe(false);
    guardarChat(chat({ avance: { turnos: [["hola", "Hola"]], fase: "charla" } }));
    expect(hayChatParaContinuar()).toBe(false);
    guardarChat(chat({ de: "u1" }));
    expect(hayChatParaContinuar()).toBe(false);
    guardarChat(chat());
    expect(hayChatParaContinuar()).toBe(true);
  });

  it("al registrarse sigue directo a la recomendación solo si la lista estaba cerrada", () => {
    guardarChat(chat({}, "charla"));
    marcarContinuar();
    expect(hayQueContinuar()).toBe(false);
    guardarChat(chat());
    marcarContinuar();
    expect(hayQueContinuar()).toBe(true);
    olvidarContinuar();
    expect(hayQueContinuar()).toBe(false);
  });

  it("sin almacenamiento no rompe", () => {
    vi.stubGlobal("window", { get sessionStorage() { throw new Error("bloqueado"); } });
    expect(() => { guardarChat(chat()); marcarContinuar(); borrarChat(); olvidarContinuar(); }).not.toThrow();
    expect(leerChat()).toBeNull();
    expect(hayQueContinuar()).toBe(false);
  });
});
