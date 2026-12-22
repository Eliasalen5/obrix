import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorIA, extraerJson, pedirJson } from "@/lib/obrix/servidor/ia";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("extraerJson", () => {
  it("lee JSON limpio, con cercas ``` y con texto alrededor", () => {
    expect(extraerJson('{"a":1}')).toEqual({ a: 1 });
    expect(extraerJson('```json\n{"a":2}\n```')).toEqual({ a: 2 });
    expect(extraerJson('Acá va: {"a":3} listo')).toEqual({ a: 3 });
  });
  it("lanza ia_invalida si no hay JSON", () => {
    expect(() => extraerJson("nada")).toThrowError(ErrorIA);
  });
});

describe("pedirJson", () => {
  it("sin clave configurada responde sin_ia", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    await expect(pedirJson("x")).rejects.toMatchObject({ code: "sin_ia", status: 503 });
  });
  it("devuelve el JSON de la respuesta", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "k");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }), { status: 200 })));
    await expect(pedirJson("x")).resolves.toEqual({ ok: true });
  });
  it("texto que no es JSON → ia_invalida", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "k");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: "hola" } }] }), { status: 200 })));
    const e = (await pedirJson("x").catch((x) => x)) as ErrorIA;
    expect(e).toBeInstanceOf(ErrorIA);
    expect(e.code).toBe("ia_invalida");
  });
});
