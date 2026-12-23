import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorIA, extraerJson, pedirJson } from "@/lib/obrix/servidor/ia";

beforeEach(() => {
  for (const v of ["ANTHROPIC_API_KEY", "GOOGLE_API_KEY", "OPENROUTER_API_KEY", "OBRIX_IA_PROVIDER"]) vi.stubEnv(v, "");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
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

describe("pedirJson con Claude", () => {
  const mensaje = (texto: string, stop_reason = "end_turn") => ({
    id: "msg_1", type: "message", role: "assistant", model: "claude-sonnet-5-6", stop_reason, stop_sequence: null,
    content: [{ type: "text", text: texto }], usage: { input_tokens: 1, output_tokens: 1 },
  });
  const simular = (cuerpo: unknown, status = 200) => {
    const f = vi.fn(async (..._args: [input: unknown, init?: RequestInit]) =>
      new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json", "x-should-retry": "false" } }));
    vi.stubGlobal("fetch", f);
    return f;
  };

  it("con su clave es el proveedor por defecto y usa Sonnet", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    vi.stubEnv("GOOGLE_API_KEY", "g");
    const f = simular(mensaje('{"ok":true}'));
    await expect(pedirJson("x")).resolves.toEqual({ ok: true });
    expect(String(f.mock.calls[0][0])).toContain("api.anthropic.com");
    expect(JSON.parse(String(f.mock.calls[0][1]?.body)).model).toBe("claude-sonnet-5-6");
  });
  it("OBRIX_IA_PROVIDER=google vuelve a Google aunque esté la clave de Claude", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    vi.stubEnv("GOOGLE_API_KEY", "g");
    vi.stubEnv("OBRIX_IA_PROVIDER", "google");
    const f = simular({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] });
    await expect(pedirJson("x")).resolves.toEqual({ ok: true });
    expect(String(f.mock.calls[0][0])).toContain("googleapis.com");
  });
  it("respuesta cortada → ia_invalida", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    vi.spyOn(console, "error").mockImplementation(() => {});
    simular(mensaje('{"a":1}', "max_tokens"));
    await expect(pedirJson("x")).rejects.toMatchObject({ code: "ia_invalida" });
  });
  it("429 → rate_limited; clave inválida → ia_caida", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    vi.spyOn(console, "error").mockImplementation(() => {});
    simular({ type: "error", error: { type: "rate_limit_error", message: "x" } }, 429);
    await expect(pedirJson("x")).rejects.toMatchObject({ code: "rate_limited", status: 429 });
    simular({ type: "error", error: { type: "authentication_error", message: "x" } }, 401);
    await expect(pedirJson("x")).rejects.toMatchObject({ code: "ia_caida", status: 502 });
  });

  const sinCredito = { type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low" } };
  /** Claude contesta sin crédito; Google, con `google`. */
  const claudeSinCredito = (google: Response) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const f = vi.fn(async (input: unknown) =>
      String(input).includes("anthropic") ? new Response(JSON.stringify(sinCredito), { status: 400, headers: { "content-type": "application/json" } }) : google);
    vi.stubGlobal("fetch", f);
    return f;
  };

  it("sin crédito sigue con Google", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    vi.stubEnv("GOOGLE_API_KEY", "g");
    const f = claudeSinCredito(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] })));
    await expect(pedirJson("x")).resolves.toEqual({ ok: true });
    expect(f.mock.calls.map(([u]) => new URL(String(u)).host)).toEqual(["api.anthropic.com", "generativelanguage.googleapis.com"]);
  });
  it("si el respaldo también falla, devuelve el error", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    vi.stubEnv("GOOGLE_API_KEY", "g");
    claudeSinCredito(new Response("{}", { status: 500 }));
    await expect(pedirJson("x")).rejects.toMatchObject({ code: "ia_caida", status: 502 });
  });
  it("con OBRIX_IA_PROVIDER=anthropic no hay respaldo", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    vi.stubEnv("GOOGLE_API_KEY", "g");
    vi.stubEnv("OBRIX_IA_PROVIDER", "anthropic");
    const f = claudeSinCredito(new Response("{}"));
    await expect(pedirJson("x")).rejects.toMatchObject({ code: "ia_caida" });
    expect(f).toHaveBeenCalledTimes(1);
  });
});
