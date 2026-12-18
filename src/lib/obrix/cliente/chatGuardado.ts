// El chat de la Consola en curso, guardado en la pestaña (sessionStorage): sobrevive al registro, al ingreso y a
// una recarga, y desaparece al cerrar la pestaña. Hay uno solo: el de la portada y el de /cliente/proyecto son el mismo.

const CHAT_KEY = "obrix:chat";
const CONTINUAR_KEY = "obrix:chat:continuar";
const VERSION = 1;

/** Adónde vuelve quien se registra o ingresa con un chat en curso: la pantalla de proyecto del cliente. */
export const VOLVER_A_CONSOLA = "/cliente/proyecto";

/** Lo que exporta el motor (flujoV2.exportar). Acá solo se miran los turnos y la fase. */
export interface AvanceChat {
  turnos: Array<[string, string]>;
  fase: string;
  [campo: string]: unknown;
}

export interface ChatGuardado {
  /** Usuario dueño del chat; null = todavía sin cuenta (lo adopta quien ingresa o se registra). */
  de: string | null;
  /** Catálogo con el que se recomendó: si cambió, hay que volver a recomendar. */
  firma: string;
  clave: string;
  enviado: string;
  avance: AvanceChat;
}

export function leerChat(): ChatGuardado | null {
  try {
    const c = JSON.parse(window.sessionStorage.getItem(CHAT_KEY) ?? "null");
    if (c?.v !== VERSION || typeof c.clave !== "string" || typeof c.firma !== "string" || !Array.isArray(c.avance?.turnos)) return null;
    return { de: typeof c.de === "string" ? c.de : null, firma: c.firma, clave: c.clave, enviado: String(c.enviado ?? ""), avance: c.avance };
  } catch {
    return null;
  }
}

export function guardarChat(chat: ChatGuardado): void {
  try {
    window.sessionStorage.setItem(CHAT_KEY, JSON.stringify({ v: VERSION, ...chat }));
  } catch {
    /* sin almacenamiento: el chat sigue en memoria */
  }
}

export function borrarChat(): void {
  try {
    window.sessionStorage.removeItem(CHAT_KEY);
    window.sessionStorage.removeItem(CONTINUAR_KEY);
  } catch {
    /* nada que borrar */
  }
}

/** Un chat sin dueño solo se adopta; uno con dueño no lo ve nadie más (por ejemplo, después de salir de la cuenta). */
export const puedeVerChat = (de: string | null, usuario: string | null): boolean => de === null || de === usuario;

/** ¿Hay un chat sin cuenta en el que la persona ya escribió algo? Quien ingresa o se registra vuelve a ese chat. */
export function hayChatParaContinuar(): boolean {
  const c = leerChat();
  return !!c && c.de === null && c.avance.turnos.some(([rol]) => rol === "cli");
}

/** Recién registrado con la lista cerrada: al volver, la Consola recomienda sin pedir otra confirmación. */
export function marcarContinuar(): void {
  if (!hayChatParaContinuar() || leerChat()?.avance.fase !== "confirmar") return;
  try {
    window.sessionStorage.setItem(CONTINUAR_KEY, "1");
  } catch {
    /* sin marca: aparece la tarjeta de confirmar */
  }
}

export function hayQueContinuar(): boolean {
  try {
    return window.sessionStorage.getItem(CONTINUAR_KEY) === "1";
  } catch {
    return false;
  }
}

export function olvidarContinuar(): void {
  try {
    window.sessionStorage.removeItem(CONTINUAR_KEY);
  } catch {
    /* nada que borrar */
  }
}
