// Cliente de la IA de la Consola: Claude (ANTHROPIC_API_KEY), Google AI Studio (GOOGLE_API_KEY) u OpenRouter (OPENROUTER_API_KEY).
// Solo corre en el servidor: la clave nunca llega al navegador. El motor arma el prompt y espera de vuelta un objeto JSON.
import Anthropic from "@anthropic-ai/sdk";

export class ErrorIA extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: "sin_ia" | "rate_limited" | "ia_invalida" | "ia_caida",
  ) {
    super(message);
    this.name = "ErrorIA";
  }
}

const URL_OPENROUTER = "https://openrouter.ai/api/v1/chat/completions";
export const MODELO_POR_DEFECTO = "google/gemma-4-31b-it:free";
/** El modelo de Claude se elige acá, no por variable de entorno. */
export const MODELO_CLAUDE = "claude-sonnet-5-6";
export const MODELO_GOOGLE_POR_DEFECTO = "gemini-3.1-flash-lite";
const URL_GOOGLE = "https://generativelanguage.googleapis.com/v1beta/models";

const INSTRUCCION_JSON =
  "\n\nRespondé únicamente con un objeto JSON válido. Sin texto antes ni después y sin bloques de código.";

/** Saca el objeto JSON de la respuesta del modelo, que a veces lo envuelve en ```json o le agrega texto. */
export function extraerJson(texto: string): unknown {
  const limpio = texto.replace(/```(?:json)?/gi, "").trim();
  const candidatos = [limpio];
  const ini = limpio.indexOf("{");
  const fin = limpio.lastIndexOf("}");
  if (ini >= 0 && fin > ini) candidatos.push(limpio.slice(ini, fin + 1));
  for (const c of candidatos) {
    try {
      const v = JSON.parse(c);
      if (v && typeof v === "object" && !Array.isArray(v)) return v;
    } catch {
      /* se prueba el siguiente */
    }
  }
  throw new ErrorIA(
    "La IA no devolvió una respuesta válida. Probá de nuevo.",
    502,
    "ia_invalida",
  );
}

function textoDeLaRespuesta(cuerpo: unknown): string {
  const contenido = (
    cuerpo as { choices?: Array<{ message?: { content?: unknown } }> }
  )?.choices?.[0]?.message?.content;
  if (typeof contenido === "string") return contenido;
  if (Array.isArray(contenido)) {
    return contenido
      .map((p) =>
        typeof p === "string" ? p : typeof p?.text === "string" ? p.text : "",
      )
      .join("");
  }
  return "";
}

function textoDeGoogle(cuerpo: unknown): string {
  const partes = (
    cuerpo as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: unknown; thought?: unknown }> };
      }>;
    }
  )?.candidates?.[0]?.content?.parts;
  return (partes ?? [])
    .filter((p) => !p?.thought && typeof p?.text === "string")
    .map((p) => p.text as string)
    .join("");
}

type TipoProveedor = "anthropic" | "google" | "openrouter";
type Proveedor = { tipo: TipoProveedor; clave: string };

/**
 * Proveedores con clave, en orden de uso: el primero es el principal y los demás, el respaldo si falla.
 * Con OBRIX_IA_PROVIDER ("anthropic" | "google" | "openrouter") se usa solo ese, sin respaldo.
 */
function proveedores(): Proveedor[] {
  const claves: Record<TipoProveedor, string | undefined> = {
    anthropic: process.env.ANTHROPIC_API_KEY?.trim(),
    google: process.env.GOOGLE_API_KEY?.trim(),
    openrouter: process.env.OPENROUTER_API_KEY?.trim(),
  };
  const orden: TipoProveedor[] = ["anthropic", "google", "openrouter"];
  const pedido = process.env.OBRIX_IA_PROVIDER?.trim().toLowerCase();
  const forzado = orden.find((tipo) => tipo === pedido);
  return (forzado ? [forzado] : orden).flatMap((tipo) => {
    const clave = claves[tipo];
    return clave ? [{ tipo, clave }] : [];
  });
}

/** Llama a Claude con el SDK oficial (que ya reintenta los 429 y las caídas) y devuelve el texto de la respuesta. */
async function textoDeClaude(
  prompt: string,
  clave: string,
  signal: AbortSignal | undefined,
  tiempo: AbortSignal,
): Promise<string> {
  let respuesta: Anthropic.Message;
  try {
    respuesta = await new Anthropic({ apiKey: clave }).messages.create(
      {
        model: MODELO_CLAUDE,
        max_tokens: 16_000,
        messages: [{ role: "user", content: prompt + INSTRUCCION_JSON }],
      },
      { signal: signal ? AbortSignal.any([signal, tiempo]) : tiempo },
    );
  } catch (e) {
    if (signal?.aborted) throw e;
    if (e instanceof Anthropic.RateLimitError)
      throw new ErrorIA(
        "La IA está con muchos pedidos: esperá un momento.",
        429,
        "rate_limited",
      );
    if (tiempo.aborted || e instanceof Anthropic.APIConnectionError)
      throw new ErrorIA(
        "La IA tardó demasiado o no está disponible. Probá de nuevo.",
        504,
        "ia_caida",
      );
    // El detalle (clave inválida, sin crédito, modelo inexistente) va al log del servidor, no al cliente.
    console.error(
      `[obrix-ia] Claude falló (modelo ${MODELO_CLAUDE})`,
      e instanceof Error ? e.message : e,
    );
    throw new ErrorIA(
      "La IA no está disponible en este momento.",
      502,
      "ia_caida",
    );
  }
  // Cortada por largo o rechazada: el texto no sirve, aunque traiga algo.
  if (respuesta.stop_reason !== "end_turn") {
    console.error(
      `[obrix-ia] Claude terminó con ${respuesta.stop_reason} (modelo ${MODELO_CLAUDE})`,
    );
    return "";
  }
  return respuesta.content
    .map((b) => (b.type === "text" ? b.text : ""))
    .join("");
}

/**
 * Le manda el prompt a la IA y devuelve el objeto JSON que contesta. Si el proveedor falla (sin crédito, clave
 * inválida, caído o con muchos pedidos), prueba con el siguiente mientras quede tiempo.
 */
export async function pedirJson(
  prompt: string,
  signal?: AbortSignal,
): Promise<unknown> {
  const disponibles = proveedores();
  if (!disponibles.length)
    throw new ErrorIA(
      "La IA de la Consola no está configurada.",
      503,
      "sin_ia",
    );
  const espera = Number(process.env.OBRIX_IA_TIMEOUT_MS);
  const limiteMs = Number.isFinite(espera) && espera > 0 ? espera : 90_000;
  const tiempo = AbortSignal.timeout(limiteMs);

  for (const [i, prov] of disponibles.entries()) {
    try {
      return await pedirA(prov, prompt, signal, tiempo);
    } catch (e) {
      const siguiente = disponibles[i + 1];
      const caido =
        e instanceof ErrorIA &&
        (e.code === "ia_caida" || e.code === "rate_limited");
      if (!siguiente || !caido || tiempo.aborted || signal?.aborted) throw e;
      console.warn(
        `[obrix-ia] ${prov.tipo} no respondió (${e.code}): se usa ${siguiente.tipo}`,
      );
    }
  }
}

/** Un pedido a un proveedor puntual. */
async function pedirA(
  prov: Proveedor,
  prompt: string,
  signal: AbortSignal | undefined,
  tiempo: AbortSignal,
): Promise<unknown> {
  const { clave } = prov;
  if (prov.tipo === "anthropic")
    return extraerJson(await textoDeClaude(prompt, clave, signal, tiempo));

  const google = prov.tipo === "google";
  const modelo = google
    ? process.env.GOOGLE_MODEL?.trim() || MODELO_GOOGLE_POR_DEFECTO
    : process.env.OPENROUTER_MODEL?.trim() || MODELO_POR_DEFECTO;

  const llamar = () =>
    google
      ? fetch(`${URL_GOOGLE}/${encodeURIComponent(modelo)}:generateContent`, {
          method: "POST",
          headers: {
            "x-goog-api-key": clave,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            contents: [
              { role: "user", parts: [{ text: prompt + INSTRUCCION_JSON }] },
            ],
            generationConfig: { temperature: 0.2 },
          }),
          signal: signal ? AbortSignal.any([signal, tiempo]) : tiempo,
          cache: "no-store",
        })
      : fetch(URL_OPENROUTER, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${clave}`,
            "Content-Type": "application/json",
            "X-Title": "Obrix",
            ...(process.env.NEXTAUTH_URL
              ? { "HTTP-Referer": process.env.NEXTAUTH_URL }
              : {}),
          },
          body: JSON.stringify({
            model: modelo,
            messages: [{ role: "user", content: prompt + INSTRUCCION_JSON }],
            temperature: 0.2,
          }),
          signal: signal ? AbortSignal.any([signal, tiempo]) : tiempo,
          cache: "no-store",
        });

  // Los modelos gratuitos comparten un cupo y a veces devuelven 429: se reintenta un par de veces.
  let respuesta: Response;
  try {
    respuesta = await llamar();
    for (const pausa of [2500, 5000]) {
      if (respuesta.status !== 429) break;
      await new Promise((r) => setTimeout(r, pausa));
      respuesta = await llamar();
    }
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new ErrorIA(
      "La IA tardó demasiado o no está disponible. Probá de nuevo.",
      504,
      "ia_caida",
    );
  }

  if (respuesta.status === 429)
    throw new ErrorIA(
      "La IA está con muchos pedidos: esperá un momento.",
      429,
      "rate_limited",
    );
  if (!respuesta.ok) {
    // El detalle va al log del servidor, no al cliente.
    console.error(
      `[obrix-ia] ${google ? "Google" : "OpenRouter"} respondió ${respuesta.status} (modelo ${modelo})`,
    );
    throw new ErrorIA(
      "La IA no está disponible en este momento.",
      502,
      "ia_caida",
    );
  }

  let cuerpo: unknown;
  try {
    cuerpo = await respuesta.json();
  } catch {
    throw new ErrorIA(
      "La IA no devolvió una respuesta válida. Probá de nuevo.",
      502,
      "ia_invalida",
    );
  }
  const texto = google ? textoDeGoogle(cuerpo) : textoDeLaRespuesta(cuerpo);
  if (!texto.trim())
    throw new ErrorIA(
      "La IA no devolvió una respuesta válida. Probá de nuevo.",
      502,
      "ia_invalida",
    );
  return extraerJson(texto);
}
