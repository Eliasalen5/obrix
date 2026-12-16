// Prueba rápida del esquema contra una base ya migrada y con la semilla cargada:
//   npm run prueba
// Hace las consultas que usa Obrix (búsqueda por similitud, comparación por precio por unidad,
// cola de revisión, qué le llega a la Consola) y comprueba que las reglas de la base frenan datos malos.
// No deja cambios: lo que escribe lo deshace.
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
let fallas = 0;
const ok = (cond: boolean, texto: string) => {
  console.log(`${cond ? 'OK   ' : 'FALLA'} ${texto}`);
  if (!cond) fallas++;
};

async function main() {
  // 1. Cantidades
  const [productos, ofertas, pendientes] = await Promise.all([
    prisma.producto.count(),
    prisma.oferta.count(),
    prisma.sugerencia.count({ where: { estado: 'pendiente' } }),
  ]);
  ok(productos > 0 && ofertas > 0, `semilla cargada: ${productos} productos, ${ofertas} ofertas, ${pendientes} sugerencias pendientes`);

  // 2. Búsqueda por similitud (pg_trgm sobre texto_busqueda, con el índice GIN)
  const busqueda = await prisma.$queryRaw<{ id: number; nombre: string; parecido: number }[]>`
    SELECT id, nombre, round(word_similarity('tarugo 8', texto_busqueda)::numeric, 2)::float AS parecido
    FROM obrix_productos
    WHERE 'tarugo 8' <% texto_busqueda
    ORDER BY word_similarity('tarugo 8', texto_busqueda) DESC, nombre
    LIMIT 3`;
  ok(busqueda.length > 0 && /tarugo/i.test(busqueda[0].nombre), `buscar "tarugo 8": ${busqueda.map((b) => `${b.nombre} (${b.parecido})`).join(' | ')}`);

  // 3. Comparación: el mismo producto en cada local, ordenado por precio por unidad base
  const latex = await prisma.producto.findFirst({
    where: { nombre: 'Látex interior mate blanco 20 L' },
    include: {
      marca: true,
      ofertas: { where: { enUltimaLista: true }, include: { local: true }, orderBy: { precioUnidadBase: 'asc' } },
    },
  });
  ok((latex?.ofertas.length ?? 0) >= 3, `comparar "${latex?.nombre}" (${latex?.marca?.nombre}): ${latex?.ofertas.map((o) => `${o.local.nombre} $${o.precio}`).join(' | ')}`);

  // 4. Cola de revisión
  const cola = await prisma.sugerencia.findMany({
    where: { estado: 'pendiente' },
    include: { oferta: { include: { local: true } } },
    orderBy: { confianza: 'desc' },
    take: 3,
  });
  ok(cola.length > 0, `cola de revisión: ${cola.map((c) => `"${c.oferta.nombreOriginal}" (${c.oferta.local.nombre}, ${c.tipo}, ${c.origen})`).join(' | ')}`);

  // 5. Lo que le llega a la Consola: última lista, producto aprobado con tipo activo
  const consola = await prisma.oferta.groupBy({
    by: ['localId'],
    where: { enUltimaLista: true, producto: { estado: 'aprobado', tipo: { activo: true } } },
    _count: true,
  });
  ok(consola.length > 0, `ofertas que llegan a la Consola: ${consola.reduce((n, g) => n + g._count, 0)} en ${consola.length} locales`);

  // 6. Atributos en JSON: filtrar por un atributo
  const conColor = await prisma.producto.count({ where: { atributos: { path: ['color'], equals: 'blanco' } } });
  ok(conColor > 0, `productos con atributo color = blanco: ${conColor}`);

  // 7. Reglas de la base: escribe dentro de una transacción que siempre se deshace
  const deshacer = new Error('deshacer');
  const rechaza = async (texto: string, fn: (tx: any) => Promise<unknown>) => {
    try {
      await prisma.$transaction(async (tx) => {
        await fn(tx);
        throw deshacer;
      });
      ok(false, `${texto} (no lo frenó)`);
    } catch (e) {
      ok(e !== deshacer, texto);
    }
  };
  const local = await prisma.local.findFirstOrThrow({ orderBy: { id: 'asc' } });
  const base = { localId: local.id, nombreOriginal: 'PRUEBA', cantidad: 1, unidadCodigo: 'C62', precioUnidadBase: 1 };
  await rechaza('frena una oferta con precio 0', (tx) => tx.oferta.create({ data: { ...base, codigoLocal: 'PRB-1', precio: 0 } }));
  await rechaza('frena un código repetido en el mismo local', async (tx) => {
    const existente = await tx.oferta.findFirstOrThrow({ where: { localId: local.id } });
    await tx.oferta.create({ data: { ...base, codigoLocal: existente.codigoLocal, precio: 10 } });
  });
  await rechaza('frena un GTIN mal formado', (tx) =>
    tx.producto.create({ data: { nombre: 'X', categoriaId: 1, contenido: 1, unidadCodigo: 'C62', gtin: '123' } }),
  );

  // 8. Las secuencias siguen después de los ids de la semilla
  try {
    await prisma.$transaction(async (tx) => {
      const nueva = await tx.oferta.create({ data: { ...base, codigoLocal: 'PRB-2', precio: 10 } });
      const max = await tx.oferta.aggregate({ _max: { id: true } });
      ok(nueva.id === max._max.id && nueva.id > ofertas, `una oferta nueva toma el id ${nueva.id}, después de los de la semilla`);
      throw deshacer;
    });
  } catch (e) {
    if (e !== deshacer) throw e;
  }
}

main()
  .catch((e) => {
    console.error(e);
    fallas++;
  })
  .finally(async () => {
    await prisma.$disconnect();
    console.log(fallas ? `\n${fallas} pruebas fallaron` : '\nTodo bien');
    process.exit(fallas ? 1 : 0);
  });
