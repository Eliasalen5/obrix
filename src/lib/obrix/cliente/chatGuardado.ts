// El chat de la Consola en curso, guardado en la pestaña (sessionStorage): sobrevive al registro, al ingreso y a
// una recarga, y desaparece al cerrar la pestaña. Hay uno solo: el de la portada y el de /cliente/proyecto son el mismo.

import { conMayuscula } from "@/lib/proyectos/formato";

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
  /** Pedido ya hecho desde este chat: de qué recomendación (contenidoDe) y sus números. */
  pedido?: { de: string; ids: number[] } | null;
  avance: AvanceChat;
}

const oyentes = new Set<() => void>();
const avisarCambio = () => oyentes.forEach((f) => f());

/** Avisa cada vez que el chat guardado cambia (para el panel de proyectos). */
export function suscribirChat(f: () => void): () => void {
  oyentes.add(f);
  return () => void oyentes.delete(f);
}

export interface ResumenChat {
  de: string | null;
  clave: string;
  titulo: string;
}

/** El chat en curso, resumido como texto JSON (se puede comparar); null si la persona todavía no escribió nada. */
export function resumenChat(): string | null {
  const c = leerChat();
  const primero = c?.avance.turnos.find(([rol]) => rol === "cli")?.[1];
  if (!c || !primero) return null;
  const trabajo = (c.avance.estado as { trabajo?: unknown } | undefined)?.trabajo;
  const titulo = (typeof trabajo === "string" && trabajo.trim()) || primero;
  return JSON.stringify({ de: c.de, clave: c.clave, titulo: conMayuscula(titulo.slice(0, 120)) } satisfies ResumenChat);
}

/** Cómo vaciar el chat que está en memoria: lo registra la Consola cuando se carga. */
let vaciarMemoria: () => void = () => {};
export function alPedirChatNuevo(f: () => void): void {
  vaciarMemoria = f;
}

/** Descarta el chat en curso, esté o no la Consola en pantalla. */
export function pedirChatNuevo(): void {
  borrarChat();
  vaciarMemoria();
}

export function leerChat(): ChatGuardado | null {
  try {
    const c = JSON.parse(window.sessionStorage.getItem(CHAT_KEY) ?? "null");
    if (c?.v !== VERSION || typeof c.clave !== "string" || typeof c.firma !== "string" || !Array.isArray(c.avance?.turnos)) return null;
    const pedido = typeof c.pedido?.de === "string" && Array.isArray(c.pedido.ids) ? { de: c.pedido.de, ids: c.pedido.ids.map(Number) } : null;
    return { de: typeof c.de === "string" ? c.de : null, firma: c.firma, clave: c.clave, enviado: String(c.enviado ?? ""), ...(pedido ? { pedido } : {}), avance: c.avance };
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
  avisarCambio();
}

export function borrarChat(): void {
  try {
    window.sessionStorage.removeItem(CHAT_KEY);
    window.sessionStorage.removeItem(CONTINUAR_KEY);
  } catch {
    /* nada que borrar */
  }
  avisarCambio();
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
