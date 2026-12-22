const ZONA_HORARIA = "America/Argentina/Buenos_Aires";

/** La IA a veces nombra el trabajo en minúscula. */
export const conMayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const pesos = (x: number) => `$ ${Math.round(x).toLocaleString("es-AR")}`;
export const numero = (x: number) => (Math.round(x * 100) / 100).toLocaleString("es-AR");
export const fecha = (d: Date) =>
  d.toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric", timeZone: ZONA_HORARIA });
export const fechaHora = (d: Date) =>
  d.toLocaleString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: ZONA_HORARIA });

/** Número de día en Argentina, para comparar fechas sin la hora. */
const dia = (d: Date) => Date.parse(d.toLocaleDateString("en-CA", { timeZone: ZONA_HORARIA })) / 86_400_000;

/** Título del grupo del historial: de lo más nuevo a lo más viejo. */
export function grupoPorFecha(d: Date, ahora: Date): string {
  const dias = dia(ahora) - dia(d);
  if (dias <= 0) return "Hoy";
  if (dias === 1) return "Ayer";
  if (dias < 7) return "Últimos 7 días";
  if (dias < 30) return "Últimos 30 días";
  return "Más antiguos";
}
