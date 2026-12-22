/** GTIN-8, 12, 13 o 14 con dígito verificador válido (algoritmo GS1 módulo 10). */
export function gtinValido(codigo: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(codigo)) return false;
  const digitos = codigo.split('').map(Number);
  const verificador = digitos.pop()!;
  let suma = 0;
  // Desde la derecha, alternando peso 3 y 1
  for (let i = digitos.length - 1, peso = 3; i >= 0; i--, peso = peso === 3 ? 1 : 3) {
    suma += digitos[i] * peso;
  }
  return (10 - (suma % 10)) % 10 === verificador;
}

/** Agrega el dígito verificador a un código sin él (sirve para armar datos de prueba). */
export function completarGtin(sinVerificador: string): string {
  const digitos = sinVerificador.split('').map(Number);
  let suma = 0;
  for (let i = digitos.length - 1, peso = 3; i >= 0; i--, peso = peso === 3 ? 1 : 3) suma += digitos[i] * peso;
  return sinVerificador + ((10 - (suma % 10)) % 10);
}

/** Limpia lo que viene de un Excel: quita espacios y el ".0" de los números. */
export function limpiarGtin(valor: string | null | undefined): string | null {
  if (valor === null || valor === undefined) return null;
  const t = String(valor).trim().replace(/\.0+$/, '').replace(/\s+/g, '');
  return t === '' ? null : t;
}
