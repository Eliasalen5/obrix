export const pesos = (x: number) => `$ ${Math.round(x).toLocaleString("es-AR")}`;
export const numero = (x: number) => (Math.round(x * 100) / 100).toLocaleString("es-AR");
export const fecha = (d: Date) =>
  d.toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Argentina/Buenos_Aires" });
