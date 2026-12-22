import "dotenv/config";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Prisma, PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? "obrix1234";

// Usuarios demo para probar el login con cada rol.
const USUARIOS_DEMO = [
  { email: "admin@obrix.local", nombre: "Admin Obrix", rol: "ADMIN" },
  { email: "cliente@obrix.local", nombre: "Cliente Demo", rol: "CLIENTE" },
  { email: "comercio@obrix.local", nombre: "Comercio Demo", rol: "COMERCIO" },
] as const;

// Datos de prueba de Obrix (prisma/semilla.json, de obrix-db):
//   npx prisma db seed                  carga si las tablas de Obrix están vacías
//   npx prisma db seed -- --reiniciar   vacía SOLO las tablas obrix_* y vuelve a cargar
// Se insertan con sus ids originales y después se ajustan las secuencias.
type Fila = Record<string, any>;
interface Semilla {
  unidades: Fila[];
  locales: Fila[];
  marcas: Fila[];
  categorias: Fila[];
  atributos: Fila[];
  tipos: Fila[];
  productos: Fila[];
  ofertas: Fila[];
  importaciones: Fila[];
  filasImportacion: Fila[];
  sinonimos: Fila[];
  sugerencias: Fila[];
}

// Tablas de Obrix en orden de carga (las que dependen de otras van después).
const TABLAS = [
  'obrix_unidades',
  'obrix_locales',
  'obrix_marcas',
  'obrix_categorias',
  'obrix_atributos',
  'obrix_tipos',
  'obrix_productos',
  'obrix_importaciones',
  'obrix_ofertas',
  'obrix_filas_importacion',
  'obrix_sinonimos',
  'obrix_sugerencias',
] as const;
const CON_SECUENCIA = TABLAS.filter((t) => t !== 'obrix_unidades' && t !== 'obrix_tipos');

const fecha = (v: string | null | undefined) => (v ? new Date(v) : null);
const jsonONull = (v: unknown) => (v == null ? Prisma.DbNull : (v as Prisma.InputJsonValue));

async function cargarObrix(prisma: PrismaClient) {
  const reiniciar = process.argv.includes('--reiniciar');
  const s: Semilla = JSON.parse(readFileSync(join(process.cwd(), 'prisma', 'semilla.json'), 'utf8'));

  try {
    const [{ filas }] = await prisma.$queryRaw<{ filas: bigint }[]>`
      SELECT (SELECT count(*) FROM obrix_unidades) + (SELECT count(*) FROM obrix_productos) + (SELECT count(*) FROM obrix_ofertas) AS filas`;
    if (Number(filas) > 0 && !reiniciar) {
      console.log('Las tablas de Obrix ya tienen datos: no se cargó nada. Para vaciarlas y volver a cargar: npx prisma db seed -- --reiniciar');
      return;
    }

    await prisma.$transaction(
      async (tx) => {
        if (reiniciar) await tx.$executeRawUnsafe(`TRUNCATE ${TABLAS.join(', ')} RESTART IDENTITY`);

        await tx.unidad.createMany({ data: s.unidades.map((u) => ({ ...u })) as Prisma.UnidadCreateManyInput[] });
        await tx.local.createMany({
          data: s.locales.map((l) => ({ ...l, mapeoExcel: jsonONull(l.mapeoExcel) })) as Prisma.LocalCreateManyInput[],
        });
        await tx.marca.createMany({ data: s.marcas as Prisma.MarcaCreateManyInput[] });
        await tx.categoria.createMany({
          data: [...s.categorias].sort((a, b) => a.nivel - b.nivel || a.id - b.id) as Prisma.CategoriaCreateManyInput[],
        });
        await tx.atributo.createMany({
          data: s.atributos.map((a) => ({ ...a, valores: a.valores ?? [] })) as Prisma.AtributoCreateManyInput[],
        });
        await tx.tipo.createMany({ data: s.tipos as Prisma.TipoCreateManyInput[] });
        await tx.producto.createMany({
          data: s.productos.map((p) => ({
            ...p,
            createdAt: fecha(p.createdAt)!,
            revisadoAt: fecha(p.revisadoAt),
          })) as Prisma.ProductoCreateManyInput[],
        });
        await tx.importacion.createMany({
          data: s.importaciones.map((i) => ({ ...i, createdAt: fecha(i.createdAt)! })) as Prisma.ImportacionCreateManyInput[],
        });
        await tx.oferta.createMany({
          data: s.ofertas.map((o) => ({
            ...o,
            avisosAceptados: o.avisosAceptados ?? [],
            actualizadoAt: fecha(o.actualizadoAt)!,
            createdAt: fecha(o.createdAt)!,
          })) as Prisma.OfertaCreateManyInput[],
        });
        await tx.filaImportacion.createMany({ data: s.filasImportacion as Prisma.FilaImportacionCreateManyInput[] });
        await tx.sinonimo.createMany({ data: s.sinonimos as Prisma.SinonimoCreateManyInput[] });
        await tx.sugerencia.createMany({
          data: s.sugerencias.map((g) => ({
            ...g,
            revisadoAt: fecha(g.revisadoAt),
            createdAt: fecha(g.createdAt)!,
          })) as Prisma.SugerenciaCreateManyInput[],
        });

        // Los ids se insertaron a mano: la próxima fila nueva sigue desde el último.
        for (const tabla of CON_SECUENCIA) {
          await tx.$executeRawUnsafe(
            `SELECT setval(pg_get_serial_sequence('${tabla}', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM ${tabla}`,
          );
        }
      },
      { timeout: 120_000 },
    );

    const resumen = Object.entries(s)
      .filter(([, filas]) => Array.isArray(filas))
      .map(([tabla, filas]) => `${tabla}: ${(filas as unknown[]).length}`)
      .join(', ');
    console.log(`Datos de prueba cargados. ${resumen}`);
  } finally {
    // la conexión la cierra main()
  }
}


async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL (copiá .env.example a .env).");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

  try {
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
    for (const u of USUARIOS_DEMO) {
      await prisma.usuario.upsert({
        where: { email: u.email },
        create: { ...u, passwordHash },
        update: { nombre: u.nombre, rol: u.rol, passwordHash },
      });
    }

    await cargarObrix(prisma);

    // El comercio demo gestiona el primer local de la semilla.
    const local = await prisma.local.findFirst({ orderBy: { id: "asc" } });
    if (local) {
      await prisma.usuario.update({
        where: { email: "comercio@obrix.local" },
        data: { localId: local.id },
      });
    }

    console.log(`Seed OK: ${USUARIOS_DEMO.length} usuarios demo`);
    console.log(
      `Login demo (password: ${DEMO_PASSWORD}): ${USUARIOS_DEMO.map((u) => u.email).join(" | ")}`,
    );
    if (local) console.log(`comercio@obrix.local → local "${local.nombre}" (id ${local.id})`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
