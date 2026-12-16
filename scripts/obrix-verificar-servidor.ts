// Verifica la capa de servidor de Obrix contra la base de DATABASE_URL:
// lectura con las reglas, escritura transaccional, rollback, ids y textoBusqueda.
// Escribe datos de prueba y los deshace al terminar: NO correrlo contra una base con usuarios reales.
//   npm run db:verificar-servidor
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import * as api from "@/lib/obrix/servidor/api";
import { escribirObrix, leerObrix } from "@/lib/obrix/servidor/persistencia";

let fallas = 0;
const ok = (c: boolean, t: string) => { console.log(`${c ? "OK   " : "FALLA"} ${t}`); if (!c) fallas++; };

async function main() {
  // 1. lectura con las reglas de siempre
  const r = await leerObrix(() => api.buscar({ texto: "tarugo 8" }));
  ok(r.resultados.length > 0 && /tarugo/i.test(r.resultados[0].producto.nombre), `buscar "tarugo 8": ${r.resultados[0]?.producto.nombre}`);
  const consola = await leerObrix(() => api.obtenerCatalogoConsola());
  ok(JSON.stringify(consola).length > 1000, "catálogo de la Consola armado desde la base");

  // 2. escritura: cambiar un precio
  const orig = await prisma.oferta.findFirstOrThrow({ orderBy: { id: "asc" } });
  const P = Number(orig.precio);
  await escribirObrix(() => api.actualizarOferta(orig.id, { precio: P + 1 }));
  const tras = await prisma.oferta.findUniqueOrThrow({ where: { id: orig.id } });
  ok(Number(tras.precio) === P + 1 && Number(tras.precioAnterior) === P, `actualizarOferta guarda precio ${P} → ${P + 1} y el anterior`);
  ok(Number(tras.precioUnidadBase) !== Number(orig.precioUnidadBase), "precioUnidadBase recalculado");

  // 3. error a mitad de camino: no queda nada
  await escribirObrix(async () => { await api.actualizarOferta(orig.id, { precio: P + 5 }); throw new Error("corte"); }).catch(() => {});
  const tras2 = await prisma.oferta.findUniqueOrThrow({ where: { id: orig.id } });
  ok(Number(tras2.precio) === P + 1, "si falla a mitad de camino, la transacción no guarda nada");

  // 4. regla de negocio frena el cambio
  const frenado = await escribirObrix(() => api.actualizarOferta(orig.id, { precio: -3 })).then(() => false, (e) => e instanceof api.ErrorDeDatos);
  ok(frenado, "una regla (precio ≤ 0) frena la escritura con ErrorDeDatos");

  // 5. alta y baja de producto: ids y secuencia
  const modelo = await prisma.producto.findFirstOrThrow({ orderBy: { id: "asc" } });
  const antesMax = (await prisma.producto.aggregate({ _max: { id: true } }))._max.id!;
  const nuevo = await escribirObrix(() =>
    api.guardarProducto(null, {
      nombre: "Producto de prueba de integración", marcaId: modelo.marcaId, marcaNueva: null,
      categoriaId: modelo.categoriaId, modelo: null, gtin: null, atributos: {}, contenido: 1, unidadCodigo: modelo.unidadCodigo,
    }),
  );
  ok(nuevo.id === antesMax + 1, `alta de producto toma el id ${nuevo.id}`);
  const fila = await prisma.$queryRaw<{ texto_busqueda: string }[]>`SELECT texto_busqueda FROM obrix_productos WHERE id = ${nuevo.id}`;
  ok(fila[0]?.texto_busqueda.includes("prueba de integracion"), "textoBusqueda calculado al guardar");
  await escribirObrix(() => api.eliminarProducto(nuevo.id));
  ok((await prisma.producto.count({ where: { id: nuevo.id } })) === 0, "baja de producto");
  const seg = await prisma.producto.create({
    data: { nombre: "tmp", categoriaId: modelo.categoriaId, contenido: 1, unidadCodigo: modelo.unidadCodigo },
  });
  ok(seg.id > nuevo.id, `la secuencia siguió: el próximo id automático es ${seg.id}`);
  await prisma.producto.delete({ where: { id: seg.id } });

  // restaurar la oferta original
  await prisma.oferta.update({ where: { id: orig.id }, data: { precio: orig.precio, precioAnterior: orig.precioAnterior, precioUnidadBase: orig.precioUnidadBase, actualizadoAt: orig.actualizadoAt } });
  console.log(fallas ? `\n${fallas} FALLAS` : "\nTodo bien (datos restaurados)");
  await prisma.$disconnect();
  process.exit(fallas ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
