// Mide cuánto tarda importar archivos grandes contra la base de DATABASE_URL.
// Crea un local de prueba, importa 1000 y 5000 filas (y reimporta para medir actualizaciones)
// y al terminar borra el local y todo lo que colgaba de él. NO correrlo contra una base con datos reales.
//   npx tsx scripts/obrix-medir-importacion.ts
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import { importarArchivo } from "@/lib/obrix/servidor/importar";
import { escribirObrix } from "@/lib/obrix/servidor/persistencia";

const MAPEO = { codigo_local: "Código", nombre: "Producto", precio: "Precio", marca: "Marca", stock: "Stock" };
const MARCAS = ["Sika", "Plavicon", "Loma Negra", "Tacsa", "Sinteplast", "Alba"];
const COSAS = ["Tarugo nylon", "Latex interior", "Cemento portland", "Pegamento", "Cinta aisladora", "Tornillo fix", "Pintura sintética", "Lija al agua"];

function filas(n: number, precio = 1000) {
  return Array.from({ length: n }, (_, i) => ({
    Código: `MED-${i + 1}`,
    Producto: `${COSAS[i % COSAS.length]} ${6 + (i % 10)} mm x ${[1, 20, 100][i % 3]} u modelo ${i}`,
    Precio: String(precio + (i % 50)),
    Marca: MARCAS[i % MARCAS.length],
    Stock: i % 2 ? "si" : "no",
  }));
}

async function medir(nombre: string, localId: number, n: number, precio: number) {
  const t = Date.now();
  const r = await escribirObrix(() => importarArchivo(localId, `${nombre}.csv`, MAPEO, filas(n, precio)), { revisor: "medición" });
  console.log(`${nombre}: ${n} filas en ${((Date.now() - t) / 1000).toFixed(1)} s → nuevas ${r.ofertasNuevas}, actualizadas ${r.ofertasActualizadas}, errores ${r.filasError}`);
}

async function main() {
  const local = await prisma.local.create({ data: { nombre: "ZZ local de medición", direccion: "-", telefono: "-" } as never });
  console.log("local de prueba", local.id);
  try {
    await medir("1000 nuevas", local.id, 1000, 1000);
    await medir("1000 actualizadas", local.id, 1000, 2000);
    await medir("5000 (1000 viejas + 4000 nuevas)", local.id, 5000, 3000);
    
    
  } finally {
    await prisma.local.delete({ where: { id: local.id } }); // borra ofertas, importaciones y filas en cascada
    // Productos o marcas creados por la importación (si los hubo) quedan: se cuentan para avisar
    const huerfanas = await prisma.oferta.count({ where: { localId: local.id } });
    console.log("ofertas que quedaron del local de prueba:", huerfanas);
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
