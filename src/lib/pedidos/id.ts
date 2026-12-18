/** Número de pedido que viene en la URL; null si no es un número válido. */
export const idPedido = (texto: string): number | null => (/^[1-9]\d{0,8}$/.test(texto) ? Number(texto) : null);
